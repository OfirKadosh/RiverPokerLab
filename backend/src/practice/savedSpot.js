function savedRiverExercise(spot) {
  const { board, gameType, gameMode: mode, decisionAnalysis: analysis, tableState, tournament } = spot;
  if (gameType !== "holdem" || board?.length !== 5 || !["cash", "tournament"].includes(mode) ||
      tableState?.seats?.length !== 2 || !tableState.betting || !analysis?.available ||
      analysis.scope !== "closing-all-in-call" || analysis.method !== "exact") return null;
  const hero = tableState.seats.findIndex((seat) => seat.id === analysis.heroSeatId);
  const inputs = spot.playerInputs ?? spot.players.map((cards) => ({ type: "hand", cards }));
  const hand = inputs[hero], opponent = inputs[1 - hero];
  if (hand?.type !== "hand" || hand.cards?.length !== 2 || !opponent ||
      !Number.isFinite(analysis.callCost) || analysis.callCost <= 0 ||
      !Number.isFinite(spot.potSize) || spot.potSize <= 0) return null;

  const actions = [
    { type: "fold", chipEv: analysis.foldEV },
    { type: "call", chipEv: analysis.callEV },
  ];
  const question = {
    mode, source: "saved", board, hand: hand.cards, pot: spot.potSize, toCall: analysis.callCost,
    ...(opponent.type === "hand" ? { range: [{ cards: opponent.cards, percent: 100 }] } :
      { rangeText: opponent.range, rangeAction: opponent.rangeAction, actionRangeText: opponent.actionRanges?.[opponent.rangeAction] }),
  };
  if (mode === "tournament") {
    if (!analysis.icm?.available || analysis.icm.method !== "exact" || !tournament) return null;
    actions[0].prizeEv = analysis.icm.expectedFoldPrize;
    actions[1].prizeEv = analysis.icm.expectedCallPrize;
    const orderedSeats = [tableState.seats[hero], tableState.seats[1 - hero]];
    question.fieldStacks = [
      ...orderedSeats.map(seat => tournament.tableSeats.find(row => row.seatId === seat.id)?.startingStack),
      ...tournament.otherPlayers.map(player => player.stack),
    ];
    question.payouts = tournament.payouts;
  }
  const measure = mode === "cash" ? "chipEv" : "prizeEv";
  if (actions.some(action => !Number.isFinite(action.chipEv) || !Number.isFinite(action[measure]))) return null;
  const best = Math.max(...actions.map(action => action[measure]));
  const tolerance = 0.01;
  return { question, decision: { actions, tolerance, accepted: actions.filter(action => best - action[measure] <= tolerance).map(action => action.type) } };
}
module.exports = { savedRiverExercise };
