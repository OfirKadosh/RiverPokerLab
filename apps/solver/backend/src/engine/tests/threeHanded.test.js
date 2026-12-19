const assert = require("node:assert/strict");
const { test } = require("node:test");
const { solveThreeHanded } = require("../../preflop/threeHanded");
const { ValidationError } = require("../errors");

const base = (bb, extra = {}) => ({ stacks: [bb * 100, bb * 100, bb * 100], smallBlind: 50, bigBlind: 100, ...extra });
const fast = { samples: 300000, iterations: 120 };
const pct = (solution, id) => solution.contexts.find((c) => c.id === id).percent;
const freq = (solution, id, hand) => solution.contexts.find((c) => c.id === id).frequencies[solution.hands.indexOf(hand)];

test("Three-handed 10 BB chip-EV equilibrium has sensible structure", () => {
  const s = solveThreeHanded(base(10), fast);
  assert(pct(s, "btnPush") > 0.25 && pct(s, "btnPush") < 0.42, `button ${pct(s, "btnPush")}`);
  // The small blind shoves wider when the button folds, and the button's range is tighter than a heads-up shove.
  assert(pct(s, "sbPush") > pct(s, "btnPush"));
  // Calling ranges tighten as more players are involved.
  assert(pct(s, "bbCallBoth") < pct(s, "bbCallBtn") && pct(s, "bbCallBtn") < pct(s, "bbCallSb"));
  assert(freq(s, "btnPush", "AA") > 0.99 && freq(s, "bbCallBoth", "AA") > 0.99);
  assert(freq(s, "btnPush", "72o") < 0.05);
  assert.equal(s.valuation, "chip-ev");
});

test("Deeper stacks shove tighter and results are deterministic", () => {
  const short = solveThreeHanded(base(6), fast), deep = solveThreeHanded(base(14), fast);
  assert(pct(short, "btnPush") > pct(deep, "btnPush"));
  assert.deepEqual(deep, solveThreeHanded(base(14), fast));
});

test("A big stack on the bubble narrows the short stacks' calls under ICM", () => {
  const chip = solveThreeHanded({ stacks: [1500, 600, 900], smallBlind: 50, bigBlind: 100 }, fast);
  const icm = solveThreeHanded({ stacks: [1500, 600, 900], smallBlind: 50, bigBlind: 100, payouts: [50, 30], outsideStacks: [700] }, fast);
  assert.equal(icm.valuation, "icm-prize-ev");
  assert(pct(icm, "bbCallBtn") < pct(chip, "bbCallBtn"));
});

test("Invalid three-handed input is rejected", () => {
  assert.throws(() => solveThreeHanded({ ...base(10), stacks: [1000, 1000] }), ValidationError);
  assert.throws(() => solveThreeHanded({ ...base(10), stacks: [1000, 90, 1000] }), /more than the ante/);
  assert.throws(() => solveThreeHanded(base(10), { samples: 10 }), ValidationError);
});

test("Every terminal outcome, including side pots and ties, conserves chips", () => {
  const { terminalTable, prepare } = require("../../preflop/threeHanded");
  const config = prepare({ stacks: [2100, 650, 1300], smallBlind: 50, bigBlind: 100, ante: 10 });
  const { table } = terminalTable(config);
  for (let i = 0; i < table.length; i += 3) {
    assert(Math.abs(table[i] + table[i + 1] + table[i + 2] - 4050) < 1e-9, `row ${i / 3}`);
  }
});

test("The precomputed three-handed library covers 3–25 BB and tightens with depth", () => {
  const library = require("../../data/threeHandedDepth.json");
  assert.deepEqual(library.depths, Array.from({ length: 23 }, (_, i) => i + 3));
  assert.deepEqual(library.contexts, ["btnPush", "sbPush", "sbCall", "bbCallSb", "bbCallBtn", "bbCallBoth"]);
  for (const { id } of library.antes) {
    const button = (depth) => library.entries[id][depth].percent[0];
    assert(button(4) > button(10) && button(10) > button(20), id);
    const entry = library.entries[id][10];
    assert.equal(entry.frequencies.length, 6);
    assert.equal(entry.frequencies[0].length, 169);
    assert(entry.exploitability < 0.01, `exploitability ${entry.exploitability}`);
  }
});

test("A big-blind ante conserves chips and widens the button's shove", () => {
  const { terminalTable, prepare } = require("../../preflop/threeHanded");
  const config = prepare({ stacks: [2100, 650, 1300], smallBlind: 50, bigBlind: 100, ante: 0, bigBlindAnte: 100 });
  const { table } = terminalTable(config);
  for (let i = 0; i < table.length; i += 3) assert(Math.abs(table[i] + table[i + 1] + table[i + 2] - 4050) < 1e-9);
  const without = solveThreeHanded(base(10), fast);
  const live = solveThreeHanded(base(10, { bigBlindAnte: 100 }), fast);
  assert(pct(live, "btnPush") > pct(without, "btnPush"));
  assert.throws(() => solveThreeHanded(base(10, { bigBlindAnte: 900 }), fast), /more than the ante/);
});

test("Bounties widen the three-handed ranges and a bounty-free solve is unchanged", () => {
  const plain = solveThreeHanded(base(10, { payouts: [100] }), fast);
  const pko = solveThreeHanded(base(10, { payouts: [100], bounties: [50, 50, 50] }), fast);
  assert(pct(pko, "bbCallBtn") > pct(plain, "bbCallBtn"));
  assert(pct(pko, "btnPush") > pct(plain, "btnPush"));
  assert.throws(() => solveThreeHanded(base(10, { payouts: [100], bounties: [50, 50] }), fast), /one bounty per player/);
  assert.throws(() => solveThreeHanded(base(10, { bounties: [50, 50, 50] }), fast), /prize pool/);
});
