const express = require("express");
const { LEVELS } = require("./coaching");

const idPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const upload = express.json({ limit: "8mb", inflate: false });

function publicJob(record) {
  const { _id: id, status, title, handCount, createdAt, updatedAt, error } = record;
  return { id, status, title, handCount, createdAt, updatedAt, error };
}

function tournamentReviewRoutes(store, enabled, coaching) {
  const router = express.Router();
  router.use((req, res, next) => {
    if (!store || !enabled) return res.status(403).json({ success: false, error: "Ultra is unavailable for this account." });
    next();
  });
  const missing = (res) => res.status(404).json({ success: false, error: "Tournament review not found." });
  router.param("id", (req, res, next, id) => idPattern.test(id) ? next() : missing(res));

  router.post("/", upload, async (req, res) => {
    if (typeof req.body?.source !== "string") {
      return res.status(400).json({ success: false, error: "Send a text hand history." });
    }
    if (Buffer.byteLength(req.body.source) > 4 * 1024 * 1024) {
      return res.status(413).json({ success: false, error: "The hand history is too large." });
    }
    const source = req.body.source.replace(/\r\n?/g, "\n").trim();
    if (!source.startsWith("Poker Hand #")) {
      return res.status(400).json({ success: false, error: "The file does not start with a GGPoker hand." });
    }
    const job = await store.submit(req.user.id, source);
    if (!job) return res.status(409).json({ success: false, error: "Another tournament review is already running.", code: "REVIEW_ACTIVE" });
    res.status(job.status === "completed" ? 200 : 202).json({ success: true, job: publicJob(job) });
  });
  router.get("/", async (req, res) => {
    const { before } = req.query;
    if (before !== undefined && (typeof before !== "string" || !idPattern.test(before))) return missing(res);
    const page = await store.list(req.user.id, before);
    if (!page) return missing(res);
    res.json({ success: true, jobs: page.jobs.map(publicJob), next: page.next });
  });
  router.get("/:id", async (req, res) => {
    const job = await store.get(req.user.id, req.params.id);
    if (!job) return missing(res);
    res.json({ success: true, job: publicJob(job), result: job.result });
  });
  router.post("/:id/coaching", express.json({ limit: "1kb", inflate: false }), async (req, res) => {
    if (!coaching) return res.status(403).json({ success: false, error: "Tournament coaching is unavailable." });
    const level = req.body?.level;
    if (!LEVELS.includes(level)) return res.status(400).json({ success: false, error: "Choose a coaching level." });
    const guidance = await coaching(store, req.user.id, req.params.id, level);
    if (!guidance) return missing(res);
    res.json({ success: true, guidance });
  });
  router.post("/:id/cancel", async (req, res) => {
    const job = await store.cancel(req.user.id, req.params.id);
    if (!job) return missing(res);
    res.json({ success: true, job: publicJob(job) });
  });
  router.delete("/:id", async (req, res) => {
    if (!await store.remove(req.user.id, req.params.id)) return missing(res);
    res.json({ success: true });
  });
  router.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const status = [400, 413, 415].includes(error.status) ? error.status : 503;
    res.status(status).json({
      success: false,
      error: status === 413 ? "The hand history is too large." :
        status === 415 ? "Send an uncompressed JSON request." :
          status === 400 ? "The review request is invalid." : "Tournament Review is temporarily unavailable.",
    });
  });
  return router;
}
module.exports = { tournamentReviewRoutes };
