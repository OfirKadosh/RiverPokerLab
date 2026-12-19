const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createAuth } = require("@river-poker-lab/platform");
const { hashPassword } = require("@river-poker-lab/platform/src/auth/security");
const { MemoryAuthStore } = require("@river-poker-lab/platform/src/testing");
const { createApp } = require("../../server");
const { defaults, HAND_LABELS } = require("../../ranges/defaults");
const { memoryRangeBook, mongoRangeBook, cleanHands, RangeError } = require("../../ranges/book");

const combos = (hand) => hand.length === 2 ? 6 : hand.endsWith("s") ? 4 : 12;
const share = (range) => Object.keys(range).reduce((sum, hand) => sum + combos(hand), 0) / 1326;

test("Standard opening ranges are valid, widen toward the button and nest sensibly", () => {
  for (const [size, table] of Object.entries(defaults)) {
    let previous = 0;
    for (const { id } of table.positions.filter(({ id }) => id !== "sb")) {
      const range = table.ranges[id];
      assert(Object.keys(range).every((hand) => HAND_LABELS.has(hand)), `${size} ${id}`);
      assert(share(range) >= previous, `${size} ${id} is narrower than the position before it`);
      previous = share(range);
    }
    assert(share(table.ranges.utg) > 0.09 && share(table.ranges.utg) < 0.2);
    assert(share(table.ranges.btn) > 0.38 && share(table.ranges.btn) < 0.55);
    for (const hand of Object.keys(table.ranges.utg)) assert.equal(table.ranges.btn[hand], 1, `${size} BTN lacks ${hand}`);
  }
});

test("Saved ranges validate hands and round frequencies to 5%", () => {
  assert.deepEqual(cleanHands({ AA: 1, KQs: 0.52, "72o": 0 }), { AA: 1, KQs: 0.5 });
  for (const bad of [{ AX: 1 }, { AA: 2 }, { AA: "1" }, [], null])
    assert.throws(() => cleanHands(bad), RangeError);
});

test("The Mongo store writes one position at a time and reads the book back", async () => {
  const calls = [];
  const model = {
    findById: () => ({ select: () => ({ lean: async () => ({ rangeBook: { "6max": { btn: { AA: 1 } } } }) }) }),
    updateOne: async (...args) => { calls.push(args); },
  };
  const store = mongoRangeBook({ model });
  assert.deepEqual(await store.get("u1"), { "6max": { btn: { AA: 1 } } });
  await store.save("u1", "9max", "utg1", { KK: 1 });
  await store.reset("u1", "6max", "btn");
  assert.deepEqual(calls[0][1], { $set: { "rangeBook.9max.utg1": { KK: 1 } } });
  assert.deepEqual(calls[1][1], { $unset: { "rangeBook.6max.btn": "" } });
});

test("Each account keeps its own ranges through the API and reset restores the standard range", async (context) => {
  const store = new MemoryAuthStore();
  const passwordHash = await hashPassword("correct horse battery staple");
  for (const [username, phone] of [["Alice", "+15550000001"], ["Bobby", "+15550000002"]])
    await store.createUser({
      username, usernameKey: username.toLowerCase(), email: `${username.toLowerCase()}@example.invalid`,
      phone, passwordHash, accountApprovedAt: new Date(),
    });
  const auth = createAuth({
    store,
    config: { secret: "test-only-range-book-secret-never-production", origins: [], secure: false, cookieName: "river_session" },
    delivery: { config: { channels: ["email"] }, async send() {} },
  });
  const server = createApp({ auth, rangeBook: memoryRangeBook() }).listen(0, "127.0.0.1");
  await once(server, "listening");
  context.after(async () => { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const call = async (path, { method = "GET", body, cookie } = {}) => {
    const response = await fetch(base + path, {
      method, headers: { "Content-Type": "application/json", "X-Requested-With": "RiverPokerLab", ...(cookie ? { Cookie: cookie } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, data: await response.json(), cookie: response.headers.get("set-cookie")?.split(";")[0] };
  };
  const login = (identifier) => call("/auth/login", { method: "POST", body: { identifier, password: "correct horse battery staple" } });
  const alice = (await login("Alice")).cookie, bob = (await login("bobby")).cookie;

  const first = await call("/range-book", { cookie: alice });
  assert.deepEqual(first.data.custom, {});
  assert.equal(first.data.defaults["6max"].ranges.btn.AA, 1);
  assert.equal((await call("/range-book")).status, 401);

  const saved = await call("/range-book/6max/btn", { method: "PUT", cookie: alice, body: { hands: { AA: 1, "72o": 0.5, KK: 0 } } });
  assert.deepEqual(saved.data.hands, { AA: 1, "72o": 0.5 });
  assert.deepEqual((await call("/range-book", { cookie: alice })).data.custom, { "6max": { btn: { AA: 1, "72o": 0.5 } } });
  assert.deepEqual((await call("/range-book", { cookie: bob })).data.custom, {});

  assert.equal((await call("/range-book/7max/btn", { method: "PUT", cookie: alice, body: { hands: {} } })).status, 400);
  assert.equal((await call("/range-book/6max/bb", { method: "PUT", cookie: alice, body: { hands: {} } })).status, 400);
  assert.equal((await call("/range-book/6max/btn", { method: "PUT", cookie: alice, body: { hands: { ZZ: 1 } } })).status, 400);

  assert.equal((await call("/range-book/6max/btn", { method: "DELETE", cookie: alice, body: {} })).status, 200);
  assert.deepEqual((await call("/range-book", { cookie: alice })).data.custom, { "6max": {} });
});

test("Every standard range survives a round trip through the text notation", () => {
  const { parseRangeNotation, formatRangeNotation } = require("@river-poker-lab/core");
  for (const table of Object.values(defaults)) {
    for (const [id, range] of Object.entries(table.ranges)) {
      assert.deepEqual(parseRangeNotation(formatRangeNotation(range)), range, id);
    }
  }
  assert.equal(formatRangeNotation(defaults["6max"].ranges.btn).split(", ")[0], "22+");
});

test("Ranges can be kept per stack depth and unknown depths are refused", () => {
  const { locate } = require("../../ranges/book");
  for (const slot of ["btn", "btn-25", "hj-10"]) assert.doesNotThrow(() => locate("6max", slot), slot);
  assert.doesNotThrow(() => locate("9max", "utg1-10"));
  for (const slot of ["btn-100", "btn-7", "btn-250", "btn-", "xx-25", "hj-1x"]) assert.throws(() => locate("6max", slot), RangeError, slot);
});
