const assert = require("node:assert/strict");
const { once } = require("node:events");
const { resolve } = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const { Worker } = require("node:worker_threads");
const { test } = require("node:test");
const mongoose = require("mongoose");
const { createApp } = require("../../server");
const { createAuth, authConfig } = require("../../auth");
const { hashPassword } = require("../../auth/security");
const { reviewStore } = require("../../tournamentReview/store");
const { startTournamentReviewQueue } = require("../../tournamentReview/queue");
const { MemoryAuthStore } = require("./support/authStore");

const source = [
  "Poker Hand #TM22: Tournament #102, Sample Hold'em No Limit - Level1(25/50(5)) - 2026/11/01 09:59:45",
  "Table '12' 2-max Seat #1 is the button",
  "Seat 1: Hero (1,000 in chips)", "Seat 2: Opponent (900 in chips)",
  "Hero: posts the ante 5", "Opponent: posts the ante 5",
  "Hero: posts small blind 25", "Opponent: posts big blind 50",
  "*** HOLE CARDS ***", "Dealt to Hero [Ah Ad]", "Hero: folds",
  "Uncalled bet (25) returned to Opponent", "Opponent collected 60 from pot",
  "*** SUMMARY ***", "Total pot 60 | Rake 0",
].join("\n");

test("The report worker parses a hand history and computes the replay and report", async () => {
  const worker = new Worker(resolve(__dirname, "../../tournamentReview/worker.js"), { workerData: source });
  const [value] = await once(worker, "message");
  assert.equal(value.result.history.hands[0].id, "TM22");
  assert.equal(value.result.report.sample, 1);
});

test("Durable Ultra jobs are private, deduplicated and safe to recover", {
  skip: !process.env.RPL_TEST_MONGO_URI,
}, async (t) => {
  const connection = await mongoose.createConnection(process.env.RPL_TEST_MONGO_URI, { dbName: "river_review_test" }).asPromise();
  const collection = connection.collection("reviews_" + process.pid);
  t.after(async () => {
    await collection.drop();
    await connection.close();
  });
  const store = reviewStore(collection);
  await store.init();
  const accounts = new MemoryAuthStore();
  const password = "test-only-ultra-password-123";
  const passwordHash = await hashPassword(password);
  const { _id: firstId } = await accounts.createUser({
    username: "reviewer-a", usernameKey: "reviewer-a", accountApprovedAt: new Date(), role: "user",
    phone: "+15550000001", email: "a@example.invalid", passwordHash,
  });
  await accounts.createUser({
    username: "reviewer-b", usernameKey: "reviewer-b", accountApprovedAt: new Date(), role: "user",
    phone: "+15550000002", email: "b@example.invalid", passwordHash,
  });
  const auth = createAuth({
    config: authConfig({ RPL_STAGING: "true", AUTH_SECRET: "test-only-secret-never-used-in-production" }),
    store: accounts, delivery: { config: { channels: [] } },
  });
  const server = createApp({ auth, tournamentReviews: store }).listen(0, "127.0.0.1");
  t.after(() => new Promise((done) => server.close(done)));
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}/api`;
  async function login(identifier) {
    const response = await fetch(base + "/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Requested-With": "RiverPokerLab" },
      body: JSON.stringify({ identifier, password }),
    });
    assert.equal(response.status, 200);
    return response.headers.get("set-cookie").split(";")[0];
  }
  const a = await login("reviewer-a");
  const b = await login("reviewer-b");
  const request = (path, cookie, method = "GET", body) => fetch(base + "/tournament-reviews" + path, {
    method, body: method === "GET" ? undefined : JSON.stringify(body ? { source: body } : {}), headers: {
      "X-Requested-With": "RiverPokerLab",
      ...(cookie ? { Cookie: cookie } : {}),
      ...(method !== "GET" ? { "Content-Type": "application/json" } : {}),
    },
  });
  assert.equal((await request("")).status, 401);
  const submissions = await Promise.all([request("", a, "POST", source), request("", a, "POST", source)]);
  const [{ job }, { job: duplicate }] = await Promise.all(submissions.map((response) => {
    assert.equal(response.status, 202);
    return response.json();
  }));
  assert.equal(duplicate.id, job.id);
  assert.equal(job.source, undefined);
  assert.equal((await request("", a, "POST", source.replace("TM22", "TM23"))).status, 409);
  assert.deepEqual((await (await request("", b)).json()).jobs, []);
  for (const [method, path] of [["GET", ""], ["DELETE", ""], ["POST", "/cancel"]]) {
    assert.equal((await request("/" + job.id + path, b, method)).status, 404);
  }

  const originalLease = await store.claim();
  const recoveredStore = reviewStore(collection);
  assert.equal(await recoveredStore.claim(), null);
  const recovered = await recoveredStore.claim(new Date(Date.now() + 61_000));
  assert.equal(recovered._id, job.id);
  assert.notEqual(recovered.lease, originalLease.lease);
  await store.finish(originalLease, { error: "processing_failed" });
  assert.equal((await recoveredStore.get(firstId, job.id)).status, "running");
  await recoveredStore.finish(recovered, { error: "processing_failed" });
  assert.equal((await collection.findOne({ _id: job.id })).source, undefined);
  const retried = await (await request("", a, "POST", source)).json();
  assert.equal(retried.job.id, job.id);
  assert.equal(retried.job.status, "queued");

  const stop = startTournamentReviewQueue(recoveredStore);
  try {
    let detail;
    for (let i = 0; i < 35; i++) {
      detail = await (await request("/" + job.id, a)).json();
      if (detail.job.status === "completed") break;
      await delay(200);
    }
    assert.equal(detail.job.status, "completed");
    assert.equal(detail.result.history.hands[0].id, "TM22");
    assert.equal((await collection.findOne({ _id: job.id })).source, undefined);
    assert.equal((await request("/" + job.id, b)).status, 404);
    assert.equal(await recoveredStore.getCoaching("foreign-owner", job.id, "basic"), null);
    const leases = ["lease-1", "lease-2"];
    const claims = await Promise.all(leases.map((lease) => recoveredStore.claimCoaching(firstId, job.id, "basic", 1, lease)));
    assert.equal(claims.filter(Boolean).length, 1);
    const selection = { strength: "strength-null-observed", review: "review-null-observed", drill: "drill-null-observed" };
    await recoveredStore.saveCoaching(firstId, job.id, "basic", "no-lease", 1, selection);
    assert.equal((await recoveredStore.getCoaching(firstId, job.id, "basic")).coaching.basic.selection, undefined);
    await recoveredStore.saveCoaching(firstId, job.id, "basic", leases[claims.indexOf(true)], 1, selection);
    assert.deepEqual((await recoveredStore.getCoaching(firstId, job.id, "basic")).coaching.basic.selection, selection);
    assert.equal(await recoveredStore.claimCoaching(firstId, job.id, "basic", 1, "another-lease"), false);
    assert.equal((await request("/" + job.id, a, "DELETE")).status, 200);
  } finally {
    await stop();
  }
  const pending = (await (await request("", a, "POST", source)).json()).job;
  const cancelled = (await (await request("/" + pending.id + "/cancel", a, "POST")).json()).job;
  assert.equal(cancelled.status, "cancelled");
  assert.equal((await collection.findOne({ _id: pending.id })).source, undefined);
});
