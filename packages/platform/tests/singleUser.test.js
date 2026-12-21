const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const express = require("express");
const { createAuth, authConfig } = require("../src/auth");
const { createBaseApp } = require("../src/server-kit");
const { DEFAULT_LOCAL_USER_ID } = require("../src/auth/singleUser");

test("Accounts are off unless ACCOUNTS_ENABLED is true", () => {
  assert.equal(authConfig({}).accountsEnabled, false);
  assert.equal(authConfig({ ACCOUNTS_ENABLED: "true", AUTH_SECRET: "x".repeat(40) }).accountsEnabled, true);
  assert.throws(() => authConfig({ ACCOUNTS_ENABLED: "true" }), /AUTH_SECRET/);
});

test("With accounts off every request is served as one fixed local user and account routes are inert", async (context) => {
  const auth = createAuth({ config: authConfig({}) });
  const app = createBaseApp({
    auth, databaseReady: () => true,
    routes(app) { app.get("/api/whoami", (req, res) => res.json({ id: req.user.id })); },
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  context.after(async () => { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const me = await (await fetch(`${base}/auth/me`)).json();
  assert.deepEqual([me.success, me.accountsDisabled, me.user.id], [true, true, DEFAULT_LOCAL_USER_ID]);
  assert.equal((await (await fetch(`${base}/whoami`)).json()).id, DEFAULT_LOCAL_USER_ID);
  const login = await fetch(`${base}/auth/login`, {
    method: "POST", headers: { "Content-Type": "application/json", "X-Requested-With": "RiverPokerLab" },
    body: JSON.stringify({ identifier: "a", password: "b" }),
  });
  assert.equal(login.status, 404);
  // Origin and JSON-client checks still protect state-changing requests.
  const blocked = await fetch(`${base}/whoami`, { method: "POST", headers: { "Content-Type": "text/plain" }, body: "x" });
  assert.equal(blocked.status, 403);
});
