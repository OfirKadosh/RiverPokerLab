const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const express = require("express");
const { executeTask } = require("../../compute/tasks");
const { makeRiverSpot, riverDecision } = require("../../practice/river");
const { ledgerConfig, calculationSettings } = require("../analysis");
const { replayBetting } = require("../betting");
const { validateTournament } = require("../tournament");
const { practiceRoutes } = require("../../practice/routes");
const { memoryPracticeSpots } = require("../../practice/spotStore");
const { memoryPracticeProgress } = require("../../practice/progress");

test("Every starter template grades legal river actions using the correct EV unit", () => {
  const expected = { cash: [["fold"], ["call"], ["fold", "call"], ["fold"]], tournament: [["fold"], ["fold"], ["call"], ["fold"]] };
  for (const mode of Object.keys(expected)) {
    for (const [index, accepted] of expected[mode].entries()) {
      for (let suit = 0; suit < 4; suit += 1) {
        let first = true;
        const { kind, input } = makeRiverSpot(mode, () => {
          if (!first) return suit;
          first = false;
          return index;
        });
        const graded = riverDecision(mode, executeTask(kind, input));
        assert.deepEqual(graded.accepted, accepted);
        if (mode === "tournament" && index === 1) {
          const [fold, call] = graded.actions;
          assert.ok(call.chipEv > fold.chipEv && call.prizeEv < fold.prizeEv);
        }
      }
    }
  }
});

test("Practice withholds feedback, scopes spots to the account, and grades only the first answer", async (t) => {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => { req.user = { id: req.get("X-Test-User") }; next(); });
  const savedId = "a".repeat(24);
  const board = ["2s", "3d", "7h", "8c", "9s"];
  const players = [{ type: "range", range: "AhAc@40%, ThTc@60%" }, ["Qh", "Qc"]];
  const checkRound = [{ type: "check", seatId: 4 }, { type: "check", seatId: 1 }, { type: "advance" }];
  const tableState = {
    heroSeatId: 4, bigBlind: 2, handSetup: { dealerSeatId: 1, smallBlind: 1 },
    seats: [
      { id: 1, name: "Opponent", startingStack: 10, stack: 0, mode: "range", cards: [], range: players[0].range },
      { id: 4, name: "Hero", startingStack: 10, stack: 8, mode: "hand", cards: players[1] },
    ],
    betting: { actions: [
      { type: "call", seatId: 1 }, { type: "check", seatId: 4 }, { type: "advance" },
      ...checkRound, ...checkRound, { type: "check", seatId: 4 }, { type: "allin", seatId: 1 },
    ] },
  };
  const bettingState = replayBetting(ledgerConfig(tableState, "holdem"), tableState.betting.actions, 5);
  const decisionInput = { gameType: "holdem", board, players, tableState, bettingState, iterations: 1000,
    settings: calculationSettings({ calculationMethod: "exact", chipUnit: 1 }) };
  const saved = {
    gameType: "holdem", gameMode: "cash", board, potSize: bettingState.pot, chipUnit: 1,
    players: [[], players[1]], playerInputs: [players[0], { type: "hand", cards: players[1] }], tableState,
    decisionAnalysis: executeTask("decision", { ...decisionInput, gameMode: "cash" }),
  };
  app.use("/practice", practiceRoutes(
    (req, res, kind, input) => executeTask(kind, input), memoryPracticeProgress(),
    async (owner, id) => owner === "alice" && id === savedId ? saved : null,
    memoryPracticeSpots(),
  ));
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  async function post(path, body, user = "alice") {
    const r = await fetch(`http://127.0.0.1:${server.address().port}/practice${path}`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-Test-User": user },
      body: JSON.stringify(body),
    });
    return { status: r.status, body: await r.json() };
  }
  const generated = await post("/spots", { mode: "tournament" });
  assert.equal(generated.status, 201);
  const { spot } = generated.body;
  assert.deepEqual(spot.actions, ["fold", "call"]);
  for (const hidden of ["accepted", "correct", "result", "chipEv", "prizeEv", "decision"]) {
    assert.equal(JSON.stringify(generated.body).includes(`"${hidden}"`), false);
  }
  const path = `/spots/${spot.id}/answer`;
  assert.equal((await post(path, { action: "call" }, "bob")).status, 404);
  const first = await post(path, { action: "call" });
  assert.equal(first.status, 200);
  assert.equal(first.body.result.selected, "call");
  assert.equal(first.body.progress.answered, 1);
  assert.deepEqual((await post(path, { action: "fold" })).body, first.body);
  const base = `http://127.0.0.1:${server.address().port}/practice/progress`;
  const reload = await fetch(base, { headers: { "X-Test-User": "alice" } });
  assert.deepEqual((await reload.json()).progress, first.body.progress);
  const other = await fetch(base, { headers: { "X-Test-User": "bob" } });
  assert.equal((await other.json()).progress.answered, 0);

  const guided = (await post("/spots", { source: "guided" })).body.spot;
  const followup = { source: "guided-followup", previousId: guided.id };
  assert.equal((await post("/spots", followup)).status, 404);
  const guideAnswer = await post(`/spots/${guided.id}/answer`, { action: "fold" });
  assert.deepEqual(guideAnswer.body.result.accepted, ["fold"]);
  assert.equal((await post("/spots", followup, "bob")).status, 404);
  const variation = (await post("/spots", followup)).body.spot;
  for (const key of ["pot", "toCall", "board", "hand"]) assert.deepEqual(guided[key], variation[key]);
  assert.notDeepEqual(guided.range, variation.range);
  const variantAnswer = await post(`/spots/${variation.id}/answer`, { action: "call" });
  assert.deepEqual(variantAnswer.body.result.accepted, ["call"]);

  const openSaved = { source: "saved", savedSpotId: savedId };
  assert.equal((await post("/spots", openSaved, "bob")).status, 404);
  const savedExercise = await post("/spots", openSaved);
  assert.equal(savedExercise.status, 201);
  assert.deepEqual(savedExercise.body.spot.hand, ["Qh", "Qc"]);
  assert.equal(savedExercise.body.spot.rangeText, saved.playerInputs[0].range);
  assert.equal(JSON.stringify(savedExercise.body).includes("chipEv"), false);
  const variationInput = { source: "saved-variation", previousId: savedExercise.body.spot.id, range: "AhAc" };
  assert.equal((await post("/spots", variationInput)).status, 404);
  const savedAnswer = await post(`/spots/${savedExercise.body.spot.id}/answer`, { action: "fold" });
  assert.equal(savedAnswer.body.result.correct, false);
  assert.equal(savedAnswer.body.result.actions[1].chipEv, 4);
  assert.equal((await post("/spots", variationInput, "bob")).status, 404);
  assert.equal((await post("/spots", { ...variationInput, range: "QhQc" })).status, 400);
  const newRange = await post("/spots", variationInput);
  assert.equal(newRange.status, 201, newRange.body.error);
  for (const key of ["pot", "toCall", "board", "hand"]) assert.deepEqual(newRange.body.spot[key], savedExercise.body.spot[key]);
  assert.equal(newRange.body.spot.rangeText, "AhAc");
  assert.equal(JSON.stringify(newRange.body).includes("originalActions"), false);
  const newRangeAnswer = await post(`/spots/${newRange.body.spot.id}/answer`, { action: "fold" });
  assert.equal(newRangeAnswer.body.result.correct, true);
  assert.equal(newRangeAnswer.body.result.actions[1].chipEv, -8);
  assert.equal(newRangeAnswer.body.result.originalActions[1].chipEv, 4);

  saved.gameMode = "tournament";
  saved.tournament = validateTournament({
    fieldConfirmed: true, eliminationRule: "starting-stack-split", tableSeats: [
      { seatId: 1, startingStack: 10 }, { seatId: 4, startingStack: 10 },
    ], otherPlayers: [{ name: "Other player", stack: 10 }], payouts: [50, 50, 0],
  }, tableState, "tournament");
  saved.decisionAnalysis = executeTask("decision", { ...decisionInput, gameMode: "tournament", tournament: saved.tournament });
  const tournament = (await post("/spots", openSaved)).body.spot;
  await post(`/spots/${tournament.id}/answer`, { action: "fold" });
  const tournamentVariation = await post("/spots", { ...variationInput, previousId: tournament.id });
  assert.equal(tournamentVariation.status, 201, tournamentVariation.body.error);
  assert.deepEqual(tournamentVariation.body.spot.payouts, tournament.payouts);
  assert.deepEqual(tournamentVariation.body.spot.fieldStacks, tournament.fieldStacks);
  const tournamentAnswer = await post(`/spots/${tournamentVariation.body.spot.id}/answer`, { action: "fold" });
  assert.equal(tournamentAnswer.body.result.actions[1].prizeEv, 0);
  assert.ok(tournamentAnswer.body.result.originalActions[1].prizeEv > 0);
  saved.decisionAnalysis.method = "monteCarlo";
  assert.equal((await post("/spots", openSaved)).status, 422);

});

test("Progress counts each exercise once across concurrent replies and follows the account's local day", async () => {
  let now = new Date("2026-11-09T21:59:00Z");
  const store = memoryPracticeProgress(() => now);
  const entry = (id, correct = true, timeZone = "Asia/Jerusalem") => ({
    id, correct, action: correct ? "call" : "fold", expiresAt: +now + 1_800_000, timeZone,
  });

  const [first, duplicate] = await Promise.all([
    store.record("alice", entry("shared")),
    store.record("alice", entry("shared", false)),
  ]);
  assert.equal(first.selected, duplicate.selected);
  assert.equal((await store.get("alice")).answered, 1);
  assert.equal((await store.get("alice")).correctStreak, 1);

  await Promise.all([
    store.record("alice", entry("parallel-a")),
    store.record("alice", entry("parallel-b")),
  ]);
  assert.equal((await store.get("alice")).answered, 3);
  assert.equal((await store.get("alice")).dayStreak, 1);

  now = new Date("2026-11-09T22:01:00Z");
  const secondDay = await store.record("alice", entry("second-day", false, "America/New_York"));
  assert.equal(secondDay.progress.zone, "Asia/Jerusalem");
  assert.equal(secondDay.progress.dayStreak, 2);
  assert.equal(secondDay.progress.correctStreak, 0);
  assert.equal(secondDay.progress.bestCorrectStreak, 3);

  now = new Date("2026-11-10T22:01:00Z");
  const unlocked = [];
  for (let i = 0; i < 6; i += 1) {
    const result = await store.record("alice", entry(`third-day-${i}`));
    unlocked.push(result.unlockedMilestones);
  }
  assert.deepEqual(unlocked, [
    ["3 practice days in a row"], [], [], [], ["5 correct in a row"], ["10 answers"],
  ]);
  const replay = await store.record("alice", entry("third-day-5"));
  assert.deepEqual(replay.unlockedMilestones, ["10 answers"]);
  const third = await store.get("alice");
  assert.equal(third.answered, 10);
  assert.equal(third.dayStreak, 3);
  assert.equal(third.milestones.length, 3);
  assert.equal((await store.get("bob")).answered, 0);

  now = new Date("2026-11-12T22:01:00Z");
  assert.equal((await store.get("alice")).dayStreak, 0);
  assert.equal((await store.get("alice")).bestDayStreak, 3);
  assert.equal((await store.record("alice", entry("restart"))).progress.dayStreak, 1);
  await assert.rejects(() => store.record("alice", { ...entry("expired"), expiresAt: +now }), { status: 404 });
});
