// Three-handed push/fold Nash approximation (button, small blind, big blind).
// A fixed deal sample (hands + boards, ranked once) is shared by every iteration, so strategies are
// compared on identical runouts. Each seat's decision is improved by best responses to the others'
// average strategy (fictitious play). Utilities are chip EV or ICM prize equity with side pots.
const { HAND_CLASSES } = require("../engine/pushFold");
const { evaluate7 } = require("./fastEval");
const { icmEquities } = require("./headsUp");
const { ValidationError } = require("../engine/errors");

const N = HAND_CLASSES.length;
const CLASS_OF = new Uint8Array(52 * 52);
for (const [index, { combos }] of HAND_CLASSES.entries()) {
  for (const [a, b] of combos) { CLASS_OF[a * 52 + b] = index; CLASS_OF[b * 52 + a] = index; }
}
const COMBOS = HAND_CLASSES.map(({ combos }) => combos.length);
const TOTAL_COMBOS = COMBOS.reduce((a, b) => a + b, 0);
const LIMITS = Object.freeze({ minSamples: 200000, maxSamples: 12000000, maxIterations: 2000 });
const CONTEXTS = ["btnPush", "sbPush", "sbCall", "bbCallSb", "bbCallBtn", "bbCallBoth"];

const sampleCache = new Map();
function dealSamples(count, seed) {
  const key = `${count}:${seed}`;
  if (sampleCache.has(key)) return sampleCache.get(key);
  if (sampleCache.size > 2) sampleCache.delete(sampleCache.keys().next().value);
  let s = seed >>> 0;
  const random = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const cls = [new Uint8Array(count), new Uint8Array(count), new Uint8Array(count)];
  const code = new Uint8Array(count);
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let n = 0; n < count; n++) {
    for (let k = 0; k < 11; k++) {
      const pick = k + Math.floor(random() * (52 - k));
      const tmp = deck[k]; deck[k] = deck[pick]; deck[pick] = tmp;
    }
    const b0 = deck[6], b1 = deck[7], b2 = deck[8], b3 = deck[9], b4 = deck[10];
    const sc0 = evaluate7(deck[0], deck[1], b0, b1, b2, b3, b4);
    const sc1 = evaluate7(deck[2], deck[3], b0, b1, b2, b3, b4);
    const sc2 = evaluate7(deck[4], deck[5], b0, b1, b2, b3, b4);
    cls[0][n] = CLASS_OF[deck[0] * 52 + deck[1]];
    cls[1][n] = CLASS_OF[deck[2] * 52 + deck[3]];
    cls[2][n] = CLASS_OF[deck[4] * 52 + deck[5]];
    code[n] = rankCode(sc0, sc1, sc2);
  }
  const result = { cls, code };
  sampleCache.set(key, result);
  return result;
}
// Dense ranks 0..2 (equal scores share a rank), packed as r0*9 + r1*3 + r2.
function rankCode(a, b, c) {
  const ranks = [a, b, c].map((x) => new Set([a, b, c].filter((y) => y < x)).size);
  return ranks[0] * 9 + ranks[1] * 3 + ranks[2];
}

function prepare(input) {
  const { stacks, smallBlind, bigBlind, ante = 0, bigBlindAnte = 0, payouts, outsideStacks = [] } = input ?? {};
  const whole = (v, min) => Number.isSafeInteger(v) && v >= min;
  if (!Array.isArray(stacks) || stacks.length !== 3 || !stacks.every((s) => whole(s, 1)))
    throw new ValidationError("Enter three positive whole-chip stacks: button, small blind, big blind.");
  if (!whole(smallBlind, 1) || !whole(bigBlind, smallBlind) || !whole(ante, 0) || !whole(bigBlindAnte, 0))
    throw new ValidationError("Enter whole-chip blinds (big blind at least the small blind) and non-negative antes.");
  if (!Array.isArray(outsideStacks) || !outsideStacks.every((s) => whole(s, 1)) || outsideStacks.length + 3 > 9)
    throw new ValidationError("Outside stacks must be positive whole chips, nine players in total at most.");
  if (stacks.some((s, i) => s <= ante + bigBlind + (i === 2 ? bigBlindAnte : 0)))
    throw new ValidationError("Each player needs more than the ante and big blind.");
  const chip = payouts === undefined || payouts === null;
  if (!chip && (!Array.isArray(payouts) || payouts.length < 1 || payouts.length > 3 + outsideStacks.length ||
      !payouts.every((p) => Number.isFinite(p) && p >= 0) || payouts.reduce((a, b) => a + b, 0) <= 0))
    throw new ValidationError("Payouts must be non-negative numbers, at most one per remaining player, with a positive total.");
  return { stacks, smallBlind, bigBlind, ante, bigBlindAnte, prizes: chip ? null : payouts, outsideStacks };
}

// Terminal table: utilities[(terminal*27 + code)*3 + seat].
function terminalTable(config) {
  const { stacks, smallBlind: sb, bigBlind: bb, ante, bigBlindAnte, prizes, outsideStacks } = config;
  // The big blind's dead ante is part of whatever the big blind has committed before acting.
  const blind = bb + bigBlindAnte;
  const a = stacks.map((s) => s - ante);
  const defs = [
    { c: [0, sb, blind], live: [2] },          // 0 button & SB fold
    { c: [0, a[1], blind], live: [1] },        // 1 SB shoves, BB folds
    { c: [0, a[1], a[2]], live: [1, 2] },   // 2 SB shoves, BB calls
    { c: [a[0], sb, blind], live: [0] },       // 3 button shoves, both fold
    { c: [a[0], sb, a[2]], live: [0, 2] },  // 4 button shoves, SB folds, BB calls
    { c: [a[0], a[1], blind], live: [0, 1] },  // 5 button shoves, SB calls, BB folds
    { c: [a[0], a[1], a[2]], live: [0, 1, 2] }, // 6 everyone all-in
  ];
  const value = prizes
    ? (final) => icmEquities([...final, ...outsideStacks], prizes).slice(0, 3)
    : (final) => final;
  const table = new Float64Array(defs.length * 27 * 3);
  const memo = new Map();
  defs.forEach(({ c, live }, t) => {
    const total = c.map((x) => x + ante);
    const levels = [...new Set(total)].sort((x, y) => x - y);
    for (let code = 0; code < 27; code++) {
      const rank = [Math.floor(code / 9), Math.floor(code / 3) % 3, code % 3];
      const win = [0, 0, 0];
      let previous = 0;
      for (const level of levels) {
        const contributors = total.filter((x) => x >= level).length;
        const pot = (level - previous) * contributors;
        previous = level;
        let eligible = live.filter((i) => total[i] >= level);
        if (!eligible.length) eligible = live;
        const best = Math.max(...eligible.map((i) => rank[i]));
        const winners = eligible.filter((i) => rank[i] === best);
        for (const w of winners) win[w] += pot / winners.length;
      }
      const final = stacks.map((s, i) => s - total[i] + win[i]);
      const key = final.join(",");
      if (!memo.has(key)) memo.set(key, Array.from(value(final)));
      const out = memo.get(key);
      for (let k = 0; k < 3; k++) table[(t * 27 + code) * 3 + k] = out[k];
    }
  });
  const prizePool = prizes ? prizes.reduce((x, y) => x + y, 0) : stacks.reduce((x, y) => x + y, 0) + outsideStacks.reduce((x, y) => x + y, 0);
  return { table, prizePool };
}

function solveThreeHanded(input, { samples = 2000000, iterations = 300, seed = 20240601 } = {}) {
  if (!Number.isSafeInteger(samples) || samples < LIMITS.minSamples || samples > LIMITS.maxSamples ||
      !Number.isSafeInteger(iterations) || iterations < 20 || iterations > LIMITS.maxIterations)
    throw new ValidationError(`Use ${LIMITS.minSamples}–${LIMITS.maxSamples} samples and 20–${LIMITS.maxIterations} iterations.`);
  const config = prepare(input);
  const { table: U, prizePool } = terminalTable(config);
  const { cls, code } = dealSamples(samples, seed);
  const [c0, c1, c2] = cls;
  const pol = CONTEXTS.map(() => new Float64Array(N).fill(0.5));
  const gain = CONTEXTS.map(() => new Float64Array(N));
  const weight = CONTEXTS.map(() => new Float64Array(N));
  const [P, Q, R, X1, X2, X3] = pol;
  const [G0, G1, G2, G3, G4, G5] = gain;
  const [W0, W1, W2, W3, W4, W5] = weight;
  const u = (t, cd, seat) => U[(t * 27 + cd) * 3 + seat];

  function sweep() {
    for (const g of gain) g.fill(0);
    for (const w of weight) w.fill(0);
    for (let n = 0; n < samples; n++) {
      const a = c0[n], b = c1[n], c = c2[n], cd = code[n];
      const p = P[a], q = Q[b], r = R[b], x1 = X1[c], x2 = X2[c], x3 = X3[c];
      const o = cd * 3, T = 81;
      const u0_0 = U[o], u0_1 = U[o + 1], u0_2 = U[o + 2];
      const b1 = T * 1 + o, b2 = T * 2 + o, b3 = T * 3 + o, b4 = T * 4 + o, b5 = T * 5 + o, b6 = T * 6 + o;
      // seat 0
      const sbPush0 = x1 * U[b2] + (1 - x1) * U[b1];
      const after0 = q * sbPush0 + (1 - q) * u0_0;
      const sbFold0 = x2 * U[b4] + (1 - x2) * U[b3];
      const sbCall0 = x3 * U[b6] + (1 - x3) * U[b5];
      const push0 = r * sbCall0 + (1 - r) * sbFold0;
      G0[a] += push0 - after0; W0[a] += 1;
      // seat 1
      const sbPush1 = x1 * U[b2 + 1] + (1 - x1) * U[b1 + 1];
      const sbFold1 = x2 * U[b4 + 1] + (1 - x2) * U[b3 + 1];
      const sbCall1 = x3 * U[b6 + 1] + (1 - x3) * U[b5 + 1];
      let w = 1 - p;
      G1[b] += w * (sbPush1 - u0_1); W1[b] += w;
      w = p;
      G2[b] += w * (sbCall1 - sbFold1); W2[b] += w;
      // seat 2
      w = (1 - p) * q;
      G3[c] += w * (U[b2 + 2] - U[b1 + 2]); W3[c] += w;
      w = p * (1 - r);
      G4[c] += w * (U[b4 + 2] - U[b3 + 2]); W4[c] += w;
      w = p * r;
      G5[c] += w * (U[b6 + 2] - U[b5 + 2]); W5[c] += w;
    }
  }

  for (let t = 1; t <= iterations; t++) {
    sweep();
    const step = 1 / (t + 1);
    for (let k = 0; k < 6; k++) {
      const policy = pol[k], g = gain[k], w = weight[k];
      for (let h = 0; h < N; h++) {
        if (w[h] < 1e-9) continue;
        policy[h] += step * ((g[h] > 0 ? 1 : 0) - policy[h]);
      }
    }
  }
  sweep();
  // Exploitability per seat: best-response gain minus current value, per dealt hand.
  const seatOf = [0, 1, 1, 2, 2, 2];
  const exploitability = [0, 0, 0];
  const minReach = samples * 0.00002;
  for (let k = 0; k < 6; k++) {
    for (let h = 0; h < N; h++) {
      if (weight[k][h] < 1e-9) continue;
      exploitability[seatOf[k]] += (Math.max(gain[k][h], 0) - pol[k][h] * gain[k][h]) / samples;
    }
  }
  const percent = (policy) => policy.reduce((sum, v, h) => sum + COMBOS[h] * v, 0) / TOTAL_COMBOS;
  const r4 = (v) => Number(v.toFixed(4));
  return {
    model: "sampled-three-handed-nash", valuation: config.prizes ? "icm-prize-ev" : "chip-ev",
    samples, iterations, seed, hands: HAND_CLASSES.map(({ label }) => label),
    contexts: CONTEXTS.map((id, k) => ({
      id, seat: seatOf[k],
      frequencies: Array.from(pol[k], (v, h) => weight[k][h] < minReach / 169 ? null : r4(v)),
      percent: percent(pol[k]),
    })),
    exploitability: { button: exploitability[0], smallBlind: exploitability[1], bigBlind: exploitability[2],
      relativeToPool: Math.max(...exploitability) / prizePool },
  };
}

module.exports = { solveThreeHanded, LIMITS, CONTEXTS, terminalTable, prepare };
