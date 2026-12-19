const assert = require("node:assert/strict");
const { test } = require("node:test");
const { solveHeadsUp, icmEquities } = require("../../preflop/headsUp");
const { ValidationError } = require("../errors");

const chips = (bb, extra = {}) => ({ stacks: [bb * 100, bb * 100], smallBlind: 50, bigBlind: 100, ...extra });
const at = (solution, hand, side) => solution[side][solution.hands.indexOf(hand)];

test("Heads-up chip-EV Nash at 10 BB matches published push/fold ranges", () => {
  const s = solveHeadsUp(chips(10));
  assert(Math.abs(s.pushPercent - 0.583) < 0.03, `push ${s.pushPercent}`);
  assert(Math.abs(s.callPercent - 0.373) < 0.03, `call ${s.callPercent}`);
  assert(at(s, "AA", "push") > 0.99);
  assert(at(s, "AA", "call") > 0.99);
  assert(at(s, "72o", "call") < 0.01);
  assert(s.exploitability.sb < 1 && s.exploitability.bb < 2);
});

test("Shorter stacks widen the shoving range and deeper stacks narrow it", () => {
  const widths = [4, 8, 14, 20].map((bb) => solveHeadsUp(chips(bb), { iterations: 1500 }).pushPercent);
  for (let i = 1; i < widths.length; i++) assert(widths[i] < widths[i - 1], widths.join(","));
});

test("ICM pressure tightens the big blind's calling range and the solver is deterministic", () => {
  const cash = solveHeadsUp(chips(10), { iterations: 1500 });
  const bubble = chips(10, { payouts: [50, 30, 20], outsideStacks: [300] });
  const first = solveHeadsUp(bubble, { iterations: 1500 });
  assert.deepEqual(first, solveHeadsUp(bubble, { iterations: 1500 }));
  assert.equal(first.valuation, "icm-prize-ev");
  assert(first.callPercent < cash.callPercent);
});

test("ICM equities sum to the prize pool", () => {
  const e = icmEquities([5000, 3000, 2000, 1000], [50, 30, 20]);
  assert(Math.abs(e.reduce((a, b) => a + b, 0) - 100) < 1e-9);
  assert(e[0] > e[1] && e[1] > e[2] && e[2] > e[3]);
});

test("Invalid heads-up input is rejected", () => {
  assert.throws(() => solveHeadsUp({ ...chips(10), stacks: [1000] }), ValidationError);
  assert.throws(() => solveHeadsUp({ ...chips(10), stacks: [50, 1000] }), /chips behind/);
  assert.throws(() => solveHeadsUp(chips(10), { iterations: 5 }), ValidationError);
  assert.throws(() => solveHeadsUp({ ...chips(10), payouts: [-1] }), ValidationError);
});

test("The precomputed depth library covers 2–30 BB and agrees with the live solver", () => {
  const library = require("../../data/headsUpDepth.json");
  assert.deepEqual(library.depths, Array.from({ length: 29 }, (_, i) => i + 2));
  for (const { id } of library.antes) {
    const p = (depth) => library.entries[id][depth].pushPercent;
    assert(p(4) > p(10) && p(10) > p(20) && p(20) >= p(30), id);
    assert.equal(library.entries[id][10].push.length, 169);
  }
  const live = solveHeadsUp({ stacks: [1000, 1000], smallBlind: 50, bigBlind: 100 }, { iterations: 8000 });
  assert(Math.abs(live.pushPercent - library.entries.none[10].pushPercent) < 0.005);
});

test("A big-blind ante is dead money posted by the big blind and widens both ranges", () => {
  const none = solveHeadsUp(chips(10), { iterations: 2000 });
  const live = solveHeadsUp(chips(10, { bigBlindAnte: 100 }), { iterations: 2000 });
  // The big blind has paid 100 + 100 before acting, so folding leaves 800; the small blind's fold is unchanged.
  assert.equal(live.callFoldEv, 800);
  assert.equal(live.foldEv, 950);
  assert(live.pushPercent > none.pushPercent + 0.03, `${live.pushPercent} vs ${none.pushPercent}`);
  assert(live.callPercent > none.callPercent);
  assert.throws(() => solveHeadsUp(chips(10, { bigBlindAnte: 950 })), /chips behind/);
});
