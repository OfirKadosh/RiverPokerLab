const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const express = require("express");
const { executeTask } = require("../../compute/tasks");
const { practiceRoutes } = require("../../practice/routes");
const { memoryPracticeSpots, mongoPracticeSpots, perOwnerLimit } = require("../../practice/spotStore");
const { memoryPracticeProgress } = require("../../practice/progress");

const decision = { actions: [{ type: "fold", chipEv: 0 }, { type: "call", chipEv: 1 }], accepted: ["call"], tolerance: 0.01 };
const spot = (id, owner, expiresAt, extra = {}) => ({ id, owner, expiresAt, decision, ...extra });

test("Open questions are private to their owner, expire, and remember the first answer", async () => {
  let now = 1_000;
  const store = memoryPracticeSpots({ now: () => now });
  await store.create(spot("a", "alice", 2_000, { source: "saved", savedSpotId: "s1" }));
  assert.equal((await store.find("alice", "a")).savedSpotId, "s1");
  assert.equal(await store.find("bob", "a"), undefined);
  assert.equal((await store.find("alice", "a")).answered, undefined);
  await store.markAnswered("bob", "a");
  assert.equal((await store.find("alice", "a")).answered, undefined);
  await store.markAnswered("alice", "a");
  assert.equal((await store.find("alice", "a")).answered, true);
  now = 2_000;
  assert.equal(await store.find("alice", "a"), undefined);
});

test("The in-memory store stays bounded", async () => {
  const store = memoryPracticeSpots({ limit: 3, now: () => 0 });
  for (const id of ["1", "2", "3", "4"]) await store.create(spot(id, "alice", 10));
  assert.equal(await store.find("alice", "1"), undefined);
  assert.ok(await store.find("alice", "4"));
});

test("The MongoDB store queries only the owner's unexpired question, converts dates and trims old questions", async () => {
  const calls = [];
  const rows = Array.from({ length: 3 }, (_, index) => ({ _id: `old-${index}` }));
  const model = {
    find(filter) {
      calls.push(["find", filter]);
      const chain = { sort: (sort) => (calls.push(["sort", sort]), chain), skip: (n) => (calls.push(["skip", n]), chain),
        select: () => chain, lean: async () => rows };
      return chain;
    },
    async deleteMany(filter) { calls.push(["deleteMany", filter]); },
    async create(row) { calls.push(["create", row]); },
    findOne(filter) {
      calls.push(["findOne", filter]);
      return { lean: async () => ({ _id: "a", owner: "alice", expiresAt: new Date(5_000), decision, answered: true }) };
    },
    async updateOne(filter, update) { calls.push(["updateOne", filter, update]); },
  };
  const store = mongoPracticeSpots({ model, now: () => 1_000 });
  await store.create(spot("new", "alice", 9_000, { source: "guided" }));
  assert.deepEqual(calls.find(([name]) => name === "find")[1], { owner: "alice" });
  assert.equal(calls.find(([name]) => name === "skip")[1], perOwnerLimit - 1);
  assert.deepEqual(calls.find(([name]) => name === "deleteMany")[1], { _id: { $in: ["old-0", "old-1", "old-2"] } });
  const created = calls.find(([name]) => name === "create")[1];
  assert.equal(created._id, "new");
  assert.ok(created.expiresAt instanceof Date && created.expiresAt.getTime() === 9_000);
  const found = await store.find("alice", "a");
  assert.deepEqual(calls.find(([name]) => name === "findOne")[1], { _id: "a", owner: "alice", expiresAt: { $gt: new Date(1_000) } });
  assert.equal(found.expiresAt, 5_000);
  assert.equal(found.answered, true);
  await store.markAnswered("alice", "a");
  assert.deepEqual(calls.find(([name]) => name === "updateOne").slice(1), [{ _id: "a", owner: "alice" }, { $set: { answered: true } }]);
});

test("A question created before a server restart can be answered by the restarted server", async (t) => {
  const shared = memoryPracticeSpots();
  const progress = memoryPracticeProgress();
  async function boot() {
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => { req.user = { id: req.get("X-Test-User") }; next(); });
    app.use("/practice", practiceRoutes((req, res, kind, input) => executeTask(kind, input), progress, async () => null, shared));
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => new Promise((resolve) => server.close(resolve)));
    return (path, body, user = "alice") => fetch(`http://127.0.0.1:${server.address().port}/practice${path}`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-Test-User": user }, body: JSON.stringify(body),
    }).then(async (r) => ({ status: r.status, body: await r.json() }));
  }
  const before = await boot();
  const created = await before("/spots", { mode: "cash" });
  assert.equal(created.status, 201);
  const after = await boot();
  assert.equal((await after(`/spots/${created.body.spot.id}/answer`, { action: "call" }, "bob")).status, 404);
  const answered = await after(`/spots/${created.body.spot.id}/answer`, { action: "call" });
  assert.equal(answered.status, 200);
  assert.equal(answered.body.progress.answered, 1);
});
