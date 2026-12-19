// Malmuth-Harville equity for every player. Players with no chips left finish below everyone who
// still has chips; several busted players share the remaining places equally.
function icmEquities(stacks, payouts) {
  const n = stacks.length;
  const prizes = [...payouts, ...Array(Math.max(0, n - payouts.length)).fill(0)];
  const alive = stacks.map((stack, i) => stack > 0 ? i : -1).filter((i) => i >= 0);
  const out = new Float64Array(n);
  const k = alive.length;
  const mass = new Float64Array(1 << k);
  mass[0] = 1;
  for (let mask = 0; mask < (1 << k) - 1; mask++) {
    if (!mass[mask]) continue;
    let place = 0, remaining = 0;
    for (let a = 0; a < k; a++) (mask & (1 << a)) ? place++ : (remaining += stacks[alive[a]]);
    for (let a = 0; a < k; a++) {
      if (mask & (1 << a)) continue;
      const p = mass[mask] * stacks[alive[a]] / remaining;
      out[alive[a]] += p * prizes[place];
      mass[mask | (1 << a)] += p;
    }
  }
  if (k < n) {
    const tail = prizes.slice(k).reduce((x, y) => x + y, 0) / (n - k);
    for (let i = 0; i < n; i++) if (stacks[i] <= 0) out[i] = tail;
  }
  return out;
}

module.exports = { icmEquities };
