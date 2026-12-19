// Pot settlement for all-in-or-fold hands: side pots, ties, uncalled bets, and who won chips from whom.

/**
 * @param stacks  starting stacks of the table seats
 * @param totals  chips each seat has put in at risk (ante, blinds and any shove or call), matched against others
 * @param dead    chips posted as dead money (a big-blind ante): never matched, simply awarded with the first pot
 * @param live    seats still contesting the pot
 * @param rank    showdown rank per seat (higher wins, equal ranks split)
 * @returns final stacks, and from[w][j]: chips of seat j that seat w won
 */
function settle(stacks, totals, live, rank, dead = []) {
  const n = stacks.length;
  const won = Array(n).fill(0);
  const from = Array.from({ length: n }, () => Array(n).fill(0));
  const levels = [...new Set(totals)].sort((a, b) => a - b);
  let previous = 0, firstLayer = true;
  for (const level of levels) {
    const layer = level - previous;
    previous = level;
    const contributors = totals.map((t, i) => t >= level ? i : -1).filter((i) => i >= 0);
    let eligible = live.filter((i) => totals[i] >= level);
    if (!eligible.length) eligible = live;
    const best = Math.max(...eligible.map((i) => rank[i]));
    const winners = eligible.filter((i) => rank[i] === best);
    for (const winner of winners) {
      won[winner] += layer * contributors.length / winners.length;
      for (const j of contributors) from[winner][j] += layer / winners.length;
      if (firstLayer) {
        for (let j = 0; j < n; j++) {
          const amount = dead[j] ?? 0;
          won[winner] += amount / winners.length;
          from[winner][j] += amount / winners.length;
        }
      }
    }
    firstLayer = false;
  }
  return { final: stacks.map((s, i) => s - totals[i] - (dead[i] ?? 0) + won[i]), from };
}

module.exports = { settle };
