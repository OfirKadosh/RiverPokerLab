// Allocation-free 7-card evaluator. Cards are 0..51 as rank*4+suit (see engine/card.js).
// Returns a comparable integer: category*2^20 + tiebreak ranks packed in base 13.
function bestStraight(mask) {
  // mask: 13-bit rank presence. Returns high rank (0..12) of best straight or -1.
  const m = mask | ((mask & (1 << 12)) ? 0 : 0);
  for (let high = 12; high >= 4; high--) {
    const need = 0b11111 << (high - 4);
    if ((mask & need) === need) return high;
  }
  // wheel A-2-3-4-5
  if ((mask & 0b1000000001111) === 0b1000000001111) return 3;
  return -1;
}
function packTop(mask, count) {
  let out = 0, n = 0;
  for (let r = 12; r >= 0 && n < count; r--) if (mask & (1 << r)) { out = out * 13 + r; n++; }
  return out;
}
const rankCount = new Int8Array(13);
const suitMask = new Int32Array(4);
const suitCount = new Int8Array(4);
function evaluate7(c0, c1, c2, c3, c4, c5, c6) {
  rankCount.fill(0); suitMask.fill(0); suitCount.fill(0);
  let all = 0;
  for (const c of [c0, c1, c2, c3, c4, c5, c6]) {
    const r = c >> 2, s = c & 3;
    rankCount[r]++; suitMask[s] |= 1 << r; suitCount[s]++; all |= 1 << r;
  }
  for (let s = 0; s < 4; s++) {
    if (suitCount[s] >= 5) {
      const sf = bestStraight(suitMask[s]);
      if (sf >= 0) return (8 << 20) + sf;
      return (5 << 20) + packTop(suitMask[s], 5);
    }
  }
  let quad = -1, trips = -1, pair1 = -1, pair2 = -1, tripsB = -1;
  for (let r = 12; r >= 0; r--) {
    const n = rankCount[r];
    if (n === 4) quad = r;
    else if (n === 3) { if (trips < 0) trips = r; else if (tripsB < 0) tripsB = r; }
    else if (n === 2) { if (pair1 < 0) pair1 = r; else if (pair2 < 0) pair2 = r; }
  }
  if (quad >= 0) {
    let kick = -1;
    for (let r = 12; r >= 0; r--) if (r !== quad && rankCount[r]) { kick = r; break; }
    return (7 << 20) + quad * 13 + kick;
  }
  if (trips >= 0 && (pair1 >= 0 || tripsB >= 0)) {
    const second = Math.max(pair1, tripsB);
    return (6 << 20) + trips * 13 + second;
  }
  const st = bestStraight(all);
  if (st >= 0) return (4 << 20) + st;
  if (trips >= 0) {
    let k = 0, n = 0;
    for (let r = 12; r >= 0 && n < 2; r--) if (r !== trips && rankCount[r]) { k = k * 13 + r; n++; }
    return (3 << 20) + trips * 169 + k;
  }
  if (pair1 >= 0 && pair2 >= 0) {
    let kick = -1;
    for (let r = 12; r >= 0; r--) if (r !== pair1 && r !== pair2 && rankCount[r]) { kick = r; break; }
    return (2 << 20) + pair1 * 169 + pair2 * 13 + kick;
  }
  if (pair1 >= 0) {
    let k = 0, n = 0;
    for (let r = 12; r >= 0 && n < 3; r--) if (r !== pair1 && rankCount[r]) { k = k * 13 + r; n++; }
    return (1 << 20) + pair1 * 2197 + k;
  }
  return packTop(all, 5);
}
module.exports = { evaluate7 };
