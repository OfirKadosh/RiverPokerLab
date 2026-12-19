const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createAuth } = require("@river-poker-lab/platform");
const { MemoryAuthStore } = require("@river-poker-lab/platform/src/testing");
const { createApp } = require("../../server");
const { memoryWaitlist, rateLimiter, cleanEmail } = require("../../waitlist/waitlist");

test("Emails are normalised and malformed ones rejected", () => {
  assert.equal(cleanEmail("  Player@Example.COM "), "player@example.com");
  for (const bad of ["", "a@b", "a b@c.com", "<x>@c.com", "a@@c.com", 5, null, `${"a".repeat(250)}@c.com`])
    assert.equal(cleanEmail(bad), null, String(bad));
});

test("The rate limiter allows a window of attempts per key, then frees up", () => {
  let time = 0;
  const allow = rateLimiter(2, 1000, () => time);
  assert.deepEqual([allow("a"), allow("a"), allow("a"), allow("b")], [true, true, false, true]);
  time = 1500;
  assert.equal(allow("a"), true);
});

test("The public waitlist endpoint needs no login, requires consent and hides duplicates", async (context) => {
  const store = memoryWaitlist();
  const auth = createAuth({
    store: new MemoryAuthStore(),
    config: { secret: "test-only-waitlist-secret-never-production", origins: [], secure: false, cookieName: "river_session" },
    delivery: { config: { channels: ["email"] }, async send() {} },
  });
  const server = createApp({ auth, waitlist: store }).listen(0, "127.0.0.1");
  await once(server, "listening");
  context.after(async () => { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); });
  const post = async (body, headers = {}) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/waitlist`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-Requested-With": "RiverPokerLab", ...headers }, body: JSON.stringify(body),
    });
    return { status: response.status, data: await response.json() };
  };
  assert.equal((await post({ email: "a@b.com", consent: true }, { "X-Requested-With": "" })).status, 403);
  assert.equal((await post({ email: "nope", consent: true })).status, 400);
  assert.equal((await post({ email: "a@b.com" })).status, 400);
  assert.equal((await post({ email: "Ann@Example.com", consent: true, source: "landing" })).status, 201);
  assert.equal((await post({ email: "ann@example.com", consent: true })).status, 201);
  const rows = await store.list();
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].email, rows[0].source], ["ann@example.com", "landing"]);
});
