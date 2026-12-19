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

test("Busted players take the lowest prizes rather than nothing", () => {
  const heads = icmEquities([1500, 0], [65, 35]);
  assert.deepEqual(Array.from(heads), [65, 35]);
  const three = icmEquities([900, 600, 0], [50, 30, 20]);
  assert(Math.abs(three[2] - 20) < 1e-9 && Math.abs(three[0] + three[1] - 80) < 1e-9);
  const both = icmEquities([1000, 0, 0], [50, 30, 20]);
  assert.deepEqual(Array.from(both), [50, 25, 25]);
});

test("Knockout bounties are paid to the players who win the eliminated seat's chips", () => {
  const { createValuer, prepareBounties } = require("../../preflop/valuation");
  const bounty = prepareBounties({ bounties: [30, 40], bountyCashShare: 0.5, payouts: [100, 0] }, 2);
  const value = createValuer({ stacks: [1000, 1000], prizes: [100, 0], outsideStacks: [], bounty });
  // Seat 0 wins everything: 100 of prize, 20 in cash now and the 50 still in play, i.e. all 70 of bounty money.
  const winner = value([2000, 0], [[1000, 1000], [0, 0]]);
  assert(Math.abs(winner[0] - 170) < 1e-9 && Math.abs(winner[1]) < 1e-9);
  // Nobody busted: bounty money is shared by chip share, so even stacks split the pool.
  const even = value([1000, 1000], [[0, 0], [0, 0]]);
  assert(Math.abs(even[0] - (50 + 35)) < 1e-9);
});

test("Bounties widen calling ranges and need prizes, one value per player", () => {
  const field = { payouts: [50, 30, 20], outsideStacks: [1500, 1500] };
  const plain = solveHeadsUp(chips(10, field), { iterations: 2000 });
  const pko = solveHeadsUp(chips(10, { ...field, bounties: [50, 50, 50, 50] }), { iterations: 2000 });
  assert(pko.callPercent > plain.callPercent + 0.03, `${pko.callPercent} vs ${plain.callPercent}`);
  // A big blind that calls more often makes shoving less attractive, so the shoving range does not simply widen.
  assert(pko.pushPercent !== plain.pushPercent);
  const knockout = solveHeadsUp(chips(10, { ...field, bounties: [50, 50, 50, 50], bountyCashShare: 1 }), { iterations: 2000 });
  assert(knockout.callPercent > pko.callPercent);
  // With only two players left the winner collects all bounty money anyway, so bounties change nothing.
  const heads = solveHeadsUp(chips(10, { payouts: [100] }), { iterations: 1000 });
  const headsPko = solveHeadsUp(chips(10, { payouts: [100], bounties: [50, 50] }), { iterations: 1000 });
  assert(Math.abs(heads.callPercent - headsPko.callPercent) < 1e-9);
  assert.throws(() => solveHeadsUp(chips(10, { bounties: [50, 50] })), /prize pool/);
  assert.throws(() => solveHeadsUp(chips(10, { payouts: [100], bounties: [50] })), /one bounty per player/);
  assert.throws(() => solveHeadsUp(chips(10, { payouts: [100], bounties: [50, -1] })), ValidationError);
  assert.throws(() => solveHeadsUp(chips(10, { payouts: [100], bounties: [50, 50], bountyCashShare: 2 })), /between 0 and 1/);
});
