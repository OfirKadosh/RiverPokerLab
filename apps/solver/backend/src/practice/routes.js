const express = require("express");
const { randomUUID } = require("node:crypto");
const { makeRiverSpot, riverDecision } = require("./river");
const { savedRiverExercise, savedRangeVariation, gradeSavedVariation } = require("./savedSpot");
const { ValidationError } = require("../engine/errors");
const { ComputeError } = require("../compute/pool");
const Spot = require("../models/Spot");
const { ProgressError, mongoPracticeProgress } = require("./progress");
const { mongoPracticeSpots } = require("./spotStore");

const lifetime = 30 * 60 * 1000;

function practiceRoutes(compute, progress = mongoPracticeProgress(),
  findSavedSpot = (ownerId, id) => Spot.findOne({ _id: id, ownerId }).lean(),
  spots = mongoPracticeSpots(), { localData = false } = {}) {
  const router = express.Router();
  const fail = (res, status, error) => res.status(status).json({ success: false, error });

  router.get("/progress", async (req, res) => {
    if (localData) return fail(res, 403, "Practice progress is stored in this browser.");
    try {
      res.json({ success: true, progress: await progress.get(req.user.id) });
    } catch {
      fail(res, 503, "Practice progress is temporarily unavailable.");
    }
  });

  async function createSpot(req, res, question, decision, savedSpotId) {
    if (res.destroyed) return;
    const id = randomUUID();
    await spots.create({ id, owner: req.user.id, expiresAt: Date.now() + lifetime, decision, source: question.source, savedSpotId });
    return res.status(201).json({ success: true, spot: { id, ...question, actions: decision.actions.map(({ type }) => type) } });
  }

  const ownedSpot = (req, id) => spots.find(req.user.id, id);
  const loadSavedSpot = (req, id) => localData
    ? (req.body?.localSavedSpot?._id === id ? req.body.localSavedSpot : null)
    : findSavedSpot(req.user.id, id);

  router.post("/spots", async (req, res) => {
    const { mode, source, previousId, savedSpotId, range } = req.body || {};
    if (!["cash", "tournament"].includes(mode) && !source) return fail(res, 400, "Choose Cash or Tournament.");
    try {
      if (source === "saved") {
        if (typeof savedSpotId !== "string" || !/^[0-9a-f]{24}$/i.test(savedSpotId))
          return fail(res, 400, "Choose a saved hand.");
        const saved = await loadSavedSpot(req, savedSpotId);
        if (!saved) return fail(res, 404, "Saved hand unavailable.");
        const exercise = savedRiverExercise(saved);
        if (!exercise) return fail(res, 422, "Practice requires a saved heads-up Hold'em river with an exact closing-call analysis.");
        return await createSpot(req, res, exercise.question, exercise.decision, savedSpotId);
      }

      if (source === "saved-variation") {
        const previous = await ownedSpot(req, previousId);
        if (!previous?.savedSpotId || !previous.answered)
          return fail(res, 404, "Answer the saved hand before opening a variation.");
        const saved = await loadSavedSpot(req, previous.savedSpotId);
        if (!saved) return fail(res, 404, "Saved hand unavailable.");
        const { original, input } = savedRangeVariation(saved, range);
        const { question, decision } = gradeSavedVariation(saved,
          input.players.find(player => !Array.isArray(player)), await compute(req, res, "decision", input), original);
        return await createSpot(req, res, question, decision, previous.savedSpotId);
      }

      if (source === "guided-followup") {
        const original = await ownedSpot(req, previousId);
        if (original?.source !== "guided" || !original.answered)
          return fail(res, 404, "Answer the guided example before opening its variation.");
      } else if (source !== undefined && source !== "guided") {
        return fail(res, 400, "Unknown practice source.");
      }
      const guided = source === "guided" || source === "guided-followup";
      const spotMode = guided ? "cash" : mode;
      const { kind, input, question } = makeRiverSpot(spotMode,
        guided ? () => 0 : undefined,
        source === "guided-followup" ? 1 : guided ? 0 : undefined);
      const decision = riverDecision(spotMode, await compute(req, res, kind, input));
      return await createSpot(req, res, { ...question, ...(guided ? { source } : {}) }, decision);
    } catch (error) {
      if (res.destroyed) return;
      if (error instanceof ValidationError) return fail(res, 400, error.message);
      if (error instanceof ComputeError) return fail(res, error.status, error.message);
      return fail(res, 503, "Practice spot unavailable. Try again.");
    }
  });

  router.post("/spots/:id/answer", async (req, res) => {
    const { action, timeZone } = req.body || {};
    if (action !== "fold" && action !== "call") return fail(res, 400, "Choose Fold or Call.");
    try {
      const spot = await ownedSpot(req, req.params.id);
      if (!spot) return fail(res, 404, "Practice spot unavailable. Start a new spot.");
      if (localData) {
        const selected = spot.selected ?? action;
        await spots.markAnswered(req.user.id, req.params.id, selected);
        return res.json({ success: true, result: { ...spot.decision, selected, correct: spot.decision.accepted.includes(selected) } });
      }
      const { selected, progress: stats, unlockedMilestones } = await progress.record(req.user.id, {
        id: req.params.id, action, correct: spot.decision.accepted.includes(action), expiresAt: spot.expiresAt, timeZone,
      });
      await spots.markAnswered(req.user.id, req.params.id);
      const result = { ...spot.decision, selected, correct: spot.decision.accepted.includes(selected) };
      return res.json({ success: true, result, progress: stats, unlockedMilestones });
    } catch (error) {
      return error instanceof ProgressError ? fail(res, error.status, error.message)
        : fail(res, 503, "Could not save practice progress. Retry your answer.");
    }
  });

  return router;
}

module.exports = { practiceRoutes };
