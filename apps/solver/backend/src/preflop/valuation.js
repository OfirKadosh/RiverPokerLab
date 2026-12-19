// What a final set of stacks is worth to each table seat: chips, ICM prize equity, or ICM plus bounties.
const { ValidationError } = require("../engine/errors");
const { icmEquities } = require("./icm");

/**
 * Bounty model (progressive knockout). When a seat is eliminated, the players who won its chips share its
 * bounty: `cashShare` of it is paid out at once (0.5 in a PKO, 1 in a regular knockout) and the rest is added
 * to the winners' own bounties. A seat's bounty equity going forward is approximated by its chip share of
 * the bounty pool still in play, so value = ICM prize equity + cash won now + chip share x remaining pool.
 */
function prepareBounties(input, tableSize) {
  const { bounties, bountyCashShare = 0.5, payouts, outsideStacks = [] } = input;
  if (bounties === undefined || bounties === null) return null;
  if (!Array.isArray(bounties) || bounties.length !== tableSize + outsideStacks.length ||
      !bounties.every((b) => Number.isFinite(b) && b >= 0))
    throw new ValidationError(`Enter one bounty per player: ${tableSize} at this table, then ${outsideStacks.length} at other tables.`);
  if (!Number.isFinite(bountyCashShare) || bountyCashShare < 0 || bountyCashShare > 1)
    throw new ValidationError("The cash share of a bounty must be between 0 and 1.");
  if (payouts === undefined || payouts === null)
    throw new ValidationError("Bounties are valued with the prize pool: enter payouts (use 100 for a chip-like value).");
  return { bounties, cashShare: bountyCashShare };
}

function createValuer({ stacks, prizes, outsideStacks, bounty }) {
  const n = stacks.length;
  if (!prizes) return (final) => final;
  const pool = bounty ? bounty.bounties.reduce((a, b) => a + b, 0) : 0;
  return (final, from) => {
    const everyone = [...final, ...outsideStacks];
    const equity = icmEquities(everyone, prizes);
    const value = Array.from(equity.slice(0, n));
    if (!bounty) return value;
    const cash = Array(n).fill(0);
    for (let j = 0; j < n; j++) {
      if (final[j] > 1e-9) continue;
      const taken = from.map((row) => row[j]);
      const total = taken.reduce((a, b) => a + b, 0);
      if (!total) continue;
      for (let w = 0; w < n; w++) cash[w] += bounty.bounties[j] * bounty.cashShare * taken[w] / total;
    }
    const remaining = pool - cash.reduce((a, b) => a + b, 0);
    const chips = everyone.reduce((a, b) => a + b, 0);
    for (let i = 0; i < n; i++) value[i] += cash[i] + remaining * final[i] / chips;
    return value;
  };
}

module.exports = { prepareBounties, createValuer };
