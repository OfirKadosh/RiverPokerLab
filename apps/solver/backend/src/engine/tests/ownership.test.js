const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createAuth } = require("@river-poker-lab/platform");
const { hashPassword } = require("@river-poker-lab/platform/src/auth/security");
const { MemoryAuthStore } = require("@river-poker-lab/platform/src/testing");
const { createApp } = require("../../server");
const Spot = require("../../models/Spot");

const password = "correct horse battery staple";

test("New-user histories are empty and server ownership prevents spoofing, cross-user reads and legacy adoption", async (context) => {
  const rows = [{ _id: "legacy", players: [], createdAt: new Date() }];
  let lastFilter;
  context.mock.method(Spot.prototype, "save", async function () {
    rows.push(this.toObject());
    return this;
  });
  context.mock.method(Spot, "find", (filter) => {
    lastFilter = filter;
    return {
      sort: () => ({
        limit: async () => rows.filter((row) => row.ownerId && String(row.ownerId) === String(filter.ownerId)),
      }),
    };
  });
  const store = new MemoryAuthStore();
  const passwordHash = await hashPassword(password);
  for (const [username, phone] of [["Alice", "+15550000001"], ["Bobby", "+15550000002"]])
    await store.createUser({
      username, usernameKey: username.toLowerCase(), email: `${username.toLowerCase()}@example.invalid`,
      phone, passwordHash, accountApprovedAt: new Date(),
    });
  const auth = createAuth({
    store,
    config: { secret: "test-only-ownership-secret-never-production", origins: [], secure: false, cookieName: "river_session" },
    delivery: { config: { channels: ["email"] }, async send() {} },
  });
  const server = createApp({ auth }).listen(0, "127.0.0.1");
  await once(server, "listening");
  context.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const call = async (path, { body, cookie } = {}) => {
    const response = await fetch(base + path, {
      method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json", "X-Requested-With": "RiverPokerLab", ...(cookie ? { Cookie: cookie } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, data: await response.json(), cookie: response.headers.get("set-cookie")?.split(";")[0] };
  };
  const login = (identifier) => call("/auth/login", { body: { identifier, password } });
  const alice = await login("Alice");
  const bob = await login("bobby");
  assert.deepEqual((await call("/spots", { cookie: alice.cookie })).data.spots, []);
  assert.deepEqual((await call("/spots", { cookie: bob.cookie })).data.spots, []);
  const spot = {
    players: [["Ah", "Ac"], ["Kh", "Kc"]],
    board: ["2s", "3d", "7h", "8c", "9s"],
    potSize: 100, callAmount: 0, iterations: 1, saveSpot: true,
    ownerId: bob.data.user.id,
  };
  assert.equal((await call("/calculate", { body: spot, cookie: alice.cookie })).status, 200);
  assert.equal(String(rows[1].ownerId), alice.data.user.id);
  assert.equal((await call("/spots", { cookie: alice.cookie })).data.spots.length, 1);
  assert.equal(lastFilter.ownerId, alice.data.user.id);
  assert.deepEqual((await call(`/spots?ownerId=${alice.data.user.id}`, { cookie: bob.cookie })).data.spots, []);
  assert.equal(lastFilter.ownerId, bob.data.user.id);
  assert.equal((await call("/calculate", { body: spot })).status, 401);
});
