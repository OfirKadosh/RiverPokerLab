// Text notation for opening ranges, e.g. "22+, A2s+, KTs+, ATo+, A5s@50%". Frequencies are written
// `@50%` (the same syntax as the Ranges tool) and also read as `:0.5` or `:50%`. Pure functions, no I/O.
const { ContractError } = require('./contracts');

const HIGH_FIRST = [...'AKQJT98765432'];
const VALUE = Object.fromEntries(HIGH_FIRST.map((rank, i) => [rank, 12 - i]));
const ALL_HANDS = HIGH_FIRST.flatMap((r1, row) => HIGH_FIRST.map((r2, col) =>
  row === col ? r1 + r2 : row < col ? r1 + r2 + 's' : r2 + r1 + 'o'));
const HAND_SET = new Set(ALL_HANDS);
const MAX_LENGTH = 8192;

const fail = (message) => { throw new ContractError(message, 'range'); };
const roundFrequency = (value) => Math.round(value * 20) / 20;

function parseCombo(text, token) {
  const match = /^([2-9TJQKA])([2-9TJQKA])([so]?)$/.exec(text.toUpperCase().replace(/([SO])$/, (c) => c.toLowerCase()));
  if (!match) fail(`"${token}" is not a hand. Use forms like 77, AKs, T9o, 22+, A5s-A2s or KQo@50%.`);
  let [, a, b, suffix] = match;
  if (VALUE[a] < VALUE[b]) [a, b] = [b, a];
  if (a === b && suffix) fail(`"${token}": pairs have no suited or offsuit suffix.`);
  return { high: a, low: b, suffix };
}

function expandBody(body, token) {
  const plus = body.endsWith('+');
  const parts = (plus ? body.slice(0, -1) : body).split('-');
  if (parts.length > 2 || (plus && parts.length === 2)) fail(`"${token}" mixes "+" and "-".`);
  const labels = (high, low, suffix) =>
    high === low ? [high + low] : suffix ? [high + low + suffix] : [high + low + 's', high + low + 'o'];
  const first = parseCombo(parts[0], token);
  if (parts.length === 1) {
    if (!plus) return labels(first.high, first.low, first.suffix);
    const out = [];
    if (first.high === first.low) {
      for (let v = VALUE[first.high]; v <= 12; v++) out.push(HIGH_FIRST[12 - v] + HIGH_FIRST[12 - v]);
    } else {
      for (let v = VALUE[first.low]; v < VALUE[first.high]; v++) out.push(...labels(first.high, HIGH_FIRST[12 - v], first.suffix));
    }
    return out;
  }
  const second = parseCombo(parts[1], token);
  if (first.suffix !== second.suffix) fail(`"${token}": both ends of a range need the same suited/offsuit suffix.`);
  const out = [];
  if (first.high === first.low || second.high === second.low) {
    if (first.high !== first.low || second.high !== second.low) fail(`"${token}": a pair range needs pairs at both ends.`);
    const [lo, hi] = [VALUE[first.high], VALUE[second.high]].sort((x, y) => x - y);
    for (let v = lo; v <= hi; v++) out.push(HIGH_FIRST[12 - v] + HIGH_FIRST[12 - v]);
    return out;
  }
  if (first.high === second.high) {
    const [lo, hi] = [VALUE[first.low], VALUE[second.low]].sort((x, y) => x - y);
    for (let v = lo; v <= hi; v++) out.push(...labels(first.high, HIGH_FIRST[12 - v], first.suffix));
    return out;
  }
  const gap = VALUE[first.high] - VALUE[first.low];
  if (gap !== VALUE[second.high] - VALUE[second.low]) fail(`"${token}": a range between different high cards needs the same gap at both ends (for example T9s-65s).`);
  const [lo, hi] = [VALUE[first.high], VALUE[second.high]].sort((x, y) => x - y);
  for (let v = lo; v <= hi; v++) out.push(...labels(HIGH_FIRST[12 - v], HIGH_FIRST[12 - (v - gap)], first.suffix));
  return out;
}

/** Parses range text into { hand: frequency } with frequencies in 5% steps. Later entries override earlier ones. */
function parseRangeNotation(text) {
  if (typeof text !== 'string') fail('Range must be text.');
  if (text.length > MAX_LENGTH) fail('Range text is too long.');
  const hands = {};
  for (const token of text.trim().split(/[\s,;]+/).filter(Boolean)) {
    const match = /^([^@:]+?)(?:@(\d+(?:\.\d+)?)%|:(\d*\.?\d+)(%?))?$/.exec(token);
    if (!match) fail(`"${token}" is not valid. Write a frequency as @50% (or :0.5).`);
    let frequency = 1;
    if (match[2] !== undefined) frequency = Number(match[2]) / 100;
    else if (match[3] !== undefined) {
      frequency = match[4] ? Number(match[3]) / 100 : Number(match[3]);
      if (!match[4] && frequency > 1) fail(`"${token}": write the frequency as 0.5 or 50%.`);
    }
    if (frequency < 0 || frequency > 1) fail(`"${token}": frequencies run from 0% to 100%.`);
    for (const hand of expandBody(match[1], token)) {
      if (!HAND_SET.has(hand)) fail(`"${token}" is not a hand.`);
      const rounded = roundFrequency(frequency);
      if (rounded > 0) hands[hand] = rounded; else delete hands[hand];
    }
  }
  return hands;
}

function runs(values) {
  // values: descending integers. Returns [[first, last], ...] of consecutive stretches.
  const out = [];
  for (const v of values) {
    const last = out[out.length - 1];
    if (last && last[1] === v + 1) last[1] = v; else out.push([v, v]);
  }
  return out;
}

function compress(labels) {
  const set = new Set(labels);
  const tokens = [];
  const pairValues = HIGH_FIRST.filter((r) => set.has(r + r)).map((r) => VALUE[r]);
  for (const [hi, lo] of runs(pairValues)) {
    const a = HIGH_FIRST[12 - hi], b = HIGH_FIRST[12 - lo];
    tokens.push(hi === lo ? a + a : hi === 12 ? b + b + '+' : a + a + '-' + b + b);
  }
  for (const suffix of ['s', 'o']) {
    for (const high of HIGH_FIRST.slice(0, 12)) {
      const lows = HIGH_FIRST.filter((r) => VALUE[r] < VALUE[high] && set.has(high + r + suffix)).map((r) => VALUE[r]);
      for (const [hi, lo] of runs(lows)) {
        const a = HIGH_FIRST[12 - hi], b = HIGH_FIRST[12 - lo];
        if (hi === lo) tokens.push(high + a + suffix);
        else if (hi === VALUE[high] - 1) tokens.push(high + b + suffix + '+');
        else tokens.push(high + a + suffix + '-' + high + b + suffix);
      }
    }
  }
  return tokens;
}

/** Writes { hand: frequency } as compact range text. An empty range is an empty string. */
function formatRangeNotation(hands) {
  const byFrequency = new Map();
  for (const hand of ALL_HANDS) {
    const value = roundFrequency(hands?.[hand] ?? 0);
    if (value > 0) (byFrequency.get(value) ?? byFrequency.set(value, []).get(value)).push(hand);
  }
  return [...byFrequency.entries()].sort((x, y) => y[0] - x[0]).flatMap(([frequency, labels]) =>
    compress(labels).map((token) => frequency === 1 ? token : `${token}@${Math.round(frequency * 100)}%`)).join(', ');
}

module.exports = { parseRangeNotation, formatRangeNotation, ALL_HANDS };
