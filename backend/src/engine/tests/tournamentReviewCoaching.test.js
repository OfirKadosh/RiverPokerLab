const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const { parseTournamentHistory } = require("@river-poker-lab/core/tournament-review/history");
const { buildTournamentReport } = require("@river-poker-lab/core/tournament-review/report");
const { coachingContext, createCoaching, openAiCoaching, reserveBudget, LEVELS } = require("../../tournamentReview/coaching");
const { createApp } = require("../../server");

const oneHand = [
  "Poker Hand #TM50: Tournament #321, Private Example Hold'em No Limit - Level2(50/100(10)) - 2026/11/01 10:00:15",
  "Table '12' 2-max Seat #1 is the button",
  "Seat 1: Hero (1,000 in chips)", "Seat 2: Visitor (900 in chips)",
  "Hero: posts the ante 10", "Visitor: posts the ante 10",
  "Hero: posts small blind 50", "Visitor: posts big blind 100",
  "*** HOLE CARDS ***", "Dealt to Hero [Ah Ad]",
  "Hero: raises 200 to 300", "Visitor: calls 200",
  "*** FLOP *** [Ks 2d 3h]", "Visitor: bets 85", "Hero: folds",
  "Uncalled bet (85) returned to Visitor", "Visitor collected 620 from pot",
  "*** SUMMARY ***", "Total pot 620 | Rake 0",
].join("\n");
function fixture(size) {
  const source = Array.from({ length: size }, (_, i) => oneHand.replace("TM50", "TM" + (50 + i))).join("\n\n");
  const history = parseTournamentHistory(source);
  return { history, report: buildTournamentReport(history) };
}
function storeFor(result) {
  let coaching = {};
  return {
    getCoaching(owner) { return owner === "owner" ? { result, coaching } : null; },
    claimCoaching() { return true; },
    saveCoaching(owner, id, level, lease, version, selection) {
      coaching = { ...coaching, [level]: { version, selection } };
    },
  };
}

test("Three depths keep the computed facts and decisions unchanged across short and long exports", async () => {
  const coaching = createCoaching();
  for (const size of [1, 12, 80]) {
    const result = fixture(size);
    const original = structuredClone(result);
    assert.equal(result.report.sample, size);
    const levels = await Promise.all(LEVELS.map((level) => coaching(storeFor(result), "owner", "fixture", level)));
    for (const entry of levels) {
      assert.equal(entry.source, "report");
      assert.deepEqual(entry.notes.map(({ section }) => section), ["strength", "review", "drill"]);
      assert(entry.notes.every(({ decisionIndex }) => decisionIndex === null || result.report.decisions[decisionIndex]));
    }
    assert.equal(new Set(levels.map((entry) => entry.notes[0].text)).size, 3);
    assert.deepEqual(result, original);
  }
});

test("The provider receives bounded, anonymized facts and returns only verified topic IDs", async () => {
  const result = fixture(12);
  const env = { RPL_ULTRA_AI_ENABLED: "true", OPENAI_API_KEY: "fixture-only" };
  let calls = 0;
  let logged;
  const provider = openAiCoaching({ env, async transport(url, options) {
    calls++;
    assert.equal(url, "https://api.openai.com/v1/responses");
    const request = JSON.parse(options.body);
    assert.equal(request.store, false);
    assert.equal(request.text.format.strict, true);
    assert.equal(request.max_output_tokens, 200);
    for (const privateValue of ["Visitor", "Hero", "Private Example", "TM50", "2026/11/01", "collected", "Ah", "owner"]) {
      assert(!request.input.includes(privateValue), privateValue);
    }
    const input = JSON.parse(request.input);
    assert(input.spots.length <= 6);
    const selection = Object.fromEntries(Object.entries(input.menus).map(([section, menu]) => [section, menu[0].id]));
    return new Response(JSON.stringify({
      status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(selection) }] }],
      usage: { input_tokens: 1000, output_tokens: 55 },
    }), { status: 200 });
  } });
  const service = createCoaching({ provider, budget: async () => true, log: (...args) => { logged = args[1]; } });
  const store = storeFor(result);
  const item = await service(store, "owner", "fixture", "advanced");
  assert.equal(item.source, "ai");
  assert.equal(logged.inputTokens, 1000);
  assert.equal(logged.outputTokens, 55);
  assert(logged.estimatedUsd > 0);
  assert.deepEqual(await service(store, "owner", "fixture", "advanced"), item);
  assert.equal(await service(store, "someone-else", "fixture", "advanced"), null);
  assert.equal(calls, 1);
});

test("Provider errors, unsupported topics and exhausted budget preserve report guidance", async () => {
  const result = fixture(1);
  const context = coachingContext(result, "intermediate");
  const fallback = await createCoaching()(storeFor(result), "owner", "fixture", "intermediate");
  const providers = [
    async () => { throw Error("provider timeout"); },
    async () => ({
      selection: { strength: "invented", review: context.menus.review[0].id, drill: context.menus.drill[0].id },
      metrics: {},
    }),
  ];
  for (const provider of providers) {
    const service = createCoaching({ provider, budget: async () => true, log() {} });
    assert.deepEqual(await service(storeFor(result), "owner", "fixture", "intermediate"), fallback);
  }
  const blocked = createCoaching({ provider: async () => assert.fail("should not call provider"), budget: async () => false });
  assert.deepEqual(await blocked(storeFor(result), "owner", "fixture", "intermediate"), fallback);
  assert.equal(openAiCoaching({ env: { OPENAI_API_KEY: "fixture-only" } }), null);
  const empty = structuredClone(result);
  empty.report.decisions = [];
  const response = await createCoaching({ provider: async () => assert.fail("needs decisions") })(storeFor(empty), "owner", "fixture", "advanced");
  assert(response.notes.every(({ decisionIndex }) => decisionIndex === null));
});

test("Coaching budget caps provider attempts both per account and globally", async () => {
  const counters = new Map();
  const rates = { async rate(key) {
    const count = (counters.get(key) ?? 0) + 1;
    counters.set(key, count);
    return count;
  } };
  const instant = Date.UTC(2026, 11, 3);
  for (let account = 0; account < 5; account++) {
    for (let i = 0; i < 6; i++) assert.equal(await reserveBudget("owner" + account, rates, instant), true);
  }
  assert.equal(await reserveBudget("owner0", rates, instant), false);
  assert.equal(await reserveBudget("additional-owner", rates, instant), false);
  assert.equal(await reserveBudget("owner0", rates, instant + 86400000), true);
});

test("Coaching API enforces authentication, ownership and the separate feature switch", async (t) => {
  const store = storeFor(fixture(1));
  for (const enabled of [true, false]) {
    const auth = {
      config: { tournamentReview: true, tournamentCoaching: enabled, origins: [] },
      router: require("express").Router(),
      middleware(req, res, next) {
        if (!req.get("X-Test-Owner")) return res.sendStatus(401);
        req.user = { id: req.get("X-Test-Owner") };
        next();
      },
    };
    const server = createApp({ auth, tournamentReviews: store, tournamentCoaching: createCoaching() }).listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => new Promise((done) => server.close(done)));
    const endpoint = `http://127.0.0.1:${server.address().port}/api/tournament-reviews/00000000-0000-0000-0000-000000000000/coaching`;
    const send = (owner, level = "basic") => fetch(endpoint, {
      method: "POST", headers: { "Content-Type": "application/json", ...(owner && { "X-Test-Owner": owner }) },
      body: JSON.stringify({ level }),
    });
    assert.equal((await send()).status, 401);
    assert.equal((await send("owner")).status, enabled ? 200 : 403);
    if (enabled) {
      assert.equal((await send("other")).status, 404);
      assert.equal((await send("owner", "constructor")).status, 400);
    }
  }
});
