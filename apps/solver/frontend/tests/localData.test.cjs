const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const { once } = require("node:events");
const { randomUUID } = require("node:crypto");
const { SolverJobs } = require("../../backend/src/compute/solverJobs");
const { createApp } = require("../../backend/src/server");
const { executeTask } = require("../../backend/src/compute/tasks");
const { createAuth } = require("@river-poker-lab/platform");
const Spot = require("../../backend/src/models/Spot");

const source = fs.readFileSync(path.join(__dirname, "../src/lib/localData.ts"), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const load = import("data:text/javascript;base64," + Buffer.from(compiled).toString("base64"));
const memoryStorage = () => {
  const map = new Map();
  return { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) };
};
const args = body => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
test("isolated browser save/history/ranges/practice via the real local-mode HTTP server", async t => {
  t.mock.method(Spot, "find", () => { throw Error("must not query old history"); });
  t.mock.method(Spot.prototype, "save", async () => { throw Error("must not write Mongo history"); });
  t.mock.method(Spot, "findOne", () => { throw Error("must not query saved Mongo hand"); });
  const auth = createAuth({ config: { accountsEnabled: false, origins: [], secure: false } });
  const jobs = new SolverJobs({ pool: { run(kind, input, options) {
    return new Promise((resolve, reject) => options.signal.addEventListener("abort", () => reject(Object.assign(Error("Cancelled"), { name: "AbortError" })), { once: true }));
  } } });
  const server = createApp({
    auth, localData: true, jobs,
    compute: (req, res, kind, input) => executeTask(kind, input),
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    jobs.close();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  });
  const base = "http://127.0.0.1:" + server.address().port + "/api";
  const network = (relative, init) => fetch(base + relative, init);
  const { createSolverLocalHandler } = await load;
  const aStore = memoryStorage(), bStore = memoryStorage();
  const make = store => createSolverLocalHandler({ storage: () => store, network });
  const a = make(aStore), b = make(bStore);
  const request = async (handler, route, init = {}) => {
    const response = await handler(route, init);
    const data = await response.json();
    assert.equal(response.ok, true, data.error);
    return data;
  };
  const call = (handler, route, payload) => request(handler, route, args(payload));

  for (const route of ["/spots", "/range-book", "/practice/progress", "/river-jobs", "/PRACTICE/progress", "/RIVER-JOBS"]) {
    const unkeyed = await network(route, {});
    assert.ok([400, 403].includes(unkeyed.status), route + ": " + unkeyed.status);
  }
  const input = { players: [["Ah", "Ac"], ["Kh", "Kc"]], board: ["2s", "3d", "7h", "8c", "9s"], potSize: 100, callAmount: 0, iterations: 1, saveSpot: true };
  const calculated = await call(a, "/calculate", input);
  assert.ok(calculated.savedSpotId);
  assert.equal((await request(a, "/spots")).spots[0]._id, calculated.savedSpotId);
  assert.deepEqual((await request(b, "/spots")).spots, []);
  assert.equal((await request(make(aStore), "/spots")).spots[0]._id, calculated.savedSpotId);

  await request(a, "/range-book");
  const put = { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hands: { AA: 0.5 } }) };
  await request(a, "/range-book/6max/btn", put);
  assert.deepEqual((await request(make(aStore), "/range-book")).custom["6max"].btn, { AA: 0.5 });
  assert.deepEqual((await request(b, "/range-book")).custom, {});
  await request(a, "/range-book/6max/btn", { method: "DELETE" });
  assert.equal((await request(a, "/range-book")).custom["6max"].btn, undefined);
  assert.equal((await network("/range-book/6max/btn", { ...put, headers: { ...put.headers, "X-Requested-With": "RiverPokerLab" } })).status, 403);

  const practice = await call(a, "/practice/spots", { source: "guided" });
  const answerRoute = "/practice/spots/" + practice.spot.id + "/answer";
  const attempted = await b(answerRoute, args({ action: "fold" }));
  assert.equal(attempted.status, 404);
  const first = await call(a, answerRoute, { action: "fold", timeZone: "Asia/Jerusalem" });
  assert.equal(first.progress.answered, 1);
  assert.equal(first.progress.correct, 1);
  const retry = await call(a, answerRoute, { action: "call" });
  assert.equal(retry.progress.answered, 1);
  assert.equal(retry.result.selected, "fold");
  assert.equal((await request(make(aStore), "/practice/progress")).progress.answered, 1);
  assert.equal((await request(b, "/practice/progress")).progress.answered, 0);
  assert.ok((await call(a, "/practice/spots", { source: "guided-followup", previousId: practice.spot.id })).spot.id);

  const solve = { players: [{ name: "OOP", stack: 1, input: { type: "range", range: "2h2c,3h3c,4h4c" } }, { name: "IP", stack: 1, input: { type: "range", range: "2h2c,3h3c,4h4c" } }],
    board: ["As", "Ks", "Qh", "9d", "7c"], potSize: 2, minBet: 1, chipUnit: 1, betSizes: [.5], raiseSizes: [], maxRaises: 0, includeAllIn: false, solver: { maxIterations: 100, targetPotPct: 0 } };
  const job = (await call(a, "/river-jobs", { input: solve, requestId: randomUUID() })).job;
  assert.equal((await request(a, "/river-jobs")).jobs[0].id, job.id);
  assert.equal((await request(make(aStore), "/river-jobs")).jobs[0].id, job.id);
  assert.deepEqual((await request(b, "/river-jobs")).jobs, []);
  assert.equal((await b("/river-jobs/" + job.id, {})).status, 404);
  assert.equal((await b("/river-jobs/" + job.id, { ...args({}), method: "DELETE" })).status, 404);
  assert.equal((await request(a, "/river-jobs/" + job.id, { ...args({}), method: "DELETE" })).job.status, "cancelled");
});
