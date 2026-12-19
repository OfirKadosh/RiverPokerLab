// Exact heads-up push/fold Nash solver on a precomputed 169x169 equity matrix.
// SB (button) either shoves or folds; BB either calls or folds. Utilities are chip-EV or
// ICM prize equity (including stacks at other tables), evaluated at the final stacks.
const equityData = require("../data/preflopEquity.json");
const { ValidationError } = require("../engine/errors");

const HANDS = equityData.hands;
const N = HANDS.length;
const EQUITY = equityData.equity.map((row) => Float64Array.from(row));
const WEIGHT = equityData.weights.map((row) => Float64Array.from(row));
const COMBOS = new Float64Array(N);
// Combos per class (diagonal pair counts are not combos, so derive from labels).
for (let i = 0; i < N; i++) {
  const label = HANDS[i];
  COMBOS[i] = label.length === 2 ? 6 : label.endsWith("s") ? 4 : 12;
}
const TOTAL_COMBOS = COMBOS.reduce((a, b) => a + b, 0);

const LIMITS = Object.freeze({ maxIterations: 20000, maxPlayers: 9 });

// Malmuth-Harville equity for every player.
function icmEquities(stacks, payouts) {
  const n = stacks.length;
  const prizes = [...payouts, ...Array(Math.max(0, n - payouts.length)).fill(0)];
  const mass = new Float64Array(1 << n);
  const out = new Float64Array(n);
  mass[0] = 1;
  for (let mask = 0; mask < (1 << n) - 1; mask++) {
    if (!mass[mask]) continue;
    let place = 0, remaining = 0;
    for (let i = 0; i < n; i++) (mask & (1 << i)) ? place++ : (remaining += stacks[i]);
    if (remaining <= 0) continue;
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i) || stacks[i] <= 0) continue;
      const p = mass[mask] * stacks[i] / remaining;
      out[i] += p * prizes[place];
      mass[mask | (1 << i)] += p;
    }
  }
  return out;
}

function prepare(input) {
  const { stacks, smallBlind, bigBlind, ante = 0, bigBlindAnte = 0, payouts, outsideStacks = [] } = input ?? {};
  const whole = (v, min) => Number.isSafeInteger(v) && v >= min;
  if (!Array.isArray(stacks) || stacks.length !== 2 || !stacks.every((s) => whole(s, 1)))
    throw new ValidationError("Enter two positive whole-chip stacks: small blind (button) then big blind.");
  if (!whole(smallBlind, 1) || !whole(bigBlind, smallBlind) || !whole(ante, 0) || !whole(bigBlindAnte, 0))
    throw new ValidationError("Enter whole-chip blinds (big blind at least the small blind) and non-negative antes.");
  if (!Array.isArray(outsideStacks) || !outsideStacks.every((s) => whole(s, 1)) ||
      outsideStacks.length + 2 > LIMITS.maxPlayers)
    throw new ValidationError("Outside stacks must be positive whole chips, nine players in total at most.");
  if (stacks[0] <= ante + smallBlind || stacks[1] <= ante + bigBlindAnte + bigBlind)
    throw new ValidationError("Each player needs chips behind after posting ante and blind.");
  const chip = payouts === undefined || payouts === null;
  const prizes = chip ? null : payouts;
  if (!chip && (!Array.isArray(prizes) || prizes.length < 1 || prizes.length > 2 + outsideStacks.length ||
      !prizes.every((p) => Number.isFinite(p) && p >= 0) || prizes.reduce((a, b) => a + b, 0) <= 0))
    throw new ValidationError("Payouts must be non-negative numbers, at most one per remaining player, with a positive total.");
  return { stacks, smallBlind, bigBlind, ante, bigBlindAnte, prizes, outsideStacks };
}

function outcomes(config) {
  const { stacks: [s1, s2], smallBlind, bigBlind, ante, bigBlindAnte: bba, prizes, outsideStacks } = config;
  const value = prizes
    ? (a, b) => { const e = icmEquities([a, b, ...outsideStacks], prizes); return [e[0], e[1]]; }
    : (a, b) => [a, b];
  // The big-blind ante is dead money posted by the big blind alone and awarded to the winner.
  const m = Math.min(s1 - ante, s2 - ante - bba);
  const prizePool = prizes ? prizes.reduce((x, y) => x + y, 0) : s1 + s2;
  return {
    sbFold: value(s1 - ante - smallBlind, s2 + ante + smallBlind),
    bbFold: value(s1 + ante + bigBlind + bba, s2 - ante - bigBlind - bba),
    sbWins: value(s1 + ante + m + bba, s2 - ante - bba - m),
    bbWins: value(s1 - ante - m, s2 + ante + m),
    prizePool, effective: m + ante,
  };
}

function solveHeadsUp(input, { iterations = 6000 } = {}) {
  if (!Number.isSafeInteger(iterations) || iterations < 100 || iterations > LIMITS.maxIterations)
    throw new ValidationError(`Use 100–${LIMITS.maxIterations} iterations.`);
  const config = prepare(input);
  const o = outcomes(config);
  const push = new Float64Array(N).fill(0.5), call = new Float64Array(N).fill(0.5);
  const pushSum = new Float64Array(N), callSum = new Float64Array(N);
  const pushEv = new Float64Array(N), callEv = new Float64Array(N);
  const bbFoldVsPush = o.bbFold[1], sbFoldValue = o.sbFold[0];

  function evaluate(pushStrategy, callStrategy) {
    for (let i = 0; i < N; i++) {
      let num = 0, den = 0;
      for (let j = 0; j < N; j++) {
        const w = WEIGHT[i][j]; if (!w) continue;
        const e = EQUITY[i][j], c = callStrategy[j];
        const callValue = e * o.sbWins[0] + (1 - e) * o.bbWins[0];
        num += w * (c * callValue + (1 - c) * o.bbFold[0]); den += w;
      }
      pushEv[i] = num / den;
    }
    for (let j = 0; j < N; j++) {
      let num = 0, den = 0;
      for (let i = 0; i < N; i++) {
        const w = WEIGHT[i][j] * pushStrategy[i]; if (!w) continue;
        const e = EQUITY[j][i];
        num += w * (e * o.bbWins[1] + (1 - e) * o.sbWins[1]); den += w;
      }
      callEv[j] = den ? num / den : NaN;
    }
  }

  for (let t = 1; t <= iterations; t++) {
    evaluate(push, call);
    // Best responses to the current average profile; blend with the average (fictitious play).
    const step = 1 / (t + 1);
    for (let i = 0; i < N; i++) push[i] += step * ((pushEv[i] > sbFoldValue ? 1 : 0) - push[i]);
    for (let j = 0; j < N; j++) {
      const best = Number.isNaN(callEv[j]) ? call[j] : callEv[j] > bbFoldVsPush ? 1 : 0;
      call[j] += step * (best - call[j]);
    }
  }
  evaluate(push, call);

  // Exploitability: what each seat could gain by best-responding to the other's final strategy.
  let sbNow = 0, sbBest = 0, bbNow = 0, bbBest = 0, bbMass = 0;
  for (let i = 0; i < N; i++) {
    const p = COMBOS[i] / TOTAL_COMBOS;
    sbNow += p * (push[i] * pushEv[i] + (1 - push[i]) * sbFoldValue);
    sbBest += p * Math.max(pushEv[i], sbFoldValue);
  }
  for (let j = 0; j < N; j++) {
    let reach = 0;
    for (let i = 0; i < N; i++) reach += WEIGHT[i][j] * push[i];
    const p = reach; bbMass += p;
    if (!p || Number.isNaN(callEv[j])) continue;
    bbNow += p * (call[j] * callEv[j] + (1 - call[j]) * bbFoldVsPush);
    bbBest += p * Math.max(callEv[j], bbFoldVsPush);
  }
  const bbGain = bbMass ? (bbBest - bbNow) / bbMass : 0;
  const pct = (strategy) => {
    let sum = 0; for (let i = 0; i < N; i++) sum += COMBOS[i] * strategy[i]; return sum / TOTAL_COMBOS;
  };
  return {
    model: "exact-heads-up-nash", valuation: config.prizes ? "icm-prize-ev" : "chip-ev",
    equityVersion: equityData.version, iterations,
    hands: HANDS,
    push: Array.from(push, (v) => Number(v.toFixed(4))),
    call: Array.from(call, (v, j) => Number.isNaN(callEv[j]) ? null : Number(v.toFixed(4))),
    pushEv: Array.from(pushEv, Number), foldEv: sbFoldValue,
    callEv: Array.from(callEv, (v) => Number.isNaN(v) ? null : v), callFoldEv: bbFoldVsPush,
    pushPercent: pct(push), callPercent: pct(call),
    // Gains are in chips (chip EV) or prize units (ICM); relative to the pool for comparison.
    exploitability: { sb: sbBest - sbNow, bb: bbGain, relativeToPool: Math.max(sbBest - sbNow, bbGain) / o.prizePool },
  };
}

module.exports = { solveHeadsUp, icmEquities, LIMITS };
