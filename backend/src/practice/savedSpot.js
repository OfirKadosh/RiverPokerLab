const { calculationSettings, ledgerConfig } = require("../engine/analysis");
const { replayBetting } = require("../engine/betting");
const { validateSimulationInput, ValidationError } = require("../engine/validation");
const { validateTableState } = require("../engine/tableState");
const { validateTournament } = require("../engine/tournament");

function savedRiverExercise(spot) {
  const { board, gameType, gameMode: mode, decisionAnalysis: analysis, tableState, tournament } = spot;
  if (gameType !== "holdem" || board?.length !== 5 || !["cash", "tournament"].includes(mode) ||
      tableState?.seats?.length !== 2 || !tableState.betting || !analysis?.available ||
      analysis.scope !== "closing-all-in-call" || analysis.method !== "exact") return null;
  const hero = tableState.seats.findIndex((seat) => seat.id === analysis.heroSeatId);
  if (hero < 0 || analysis.heroSeatId !== tableState.heroSeatId) return null;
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
function savedRangeVariation(spot, range) {
  const original = savedRiverExercise(spot);
  if (!original) throw new ValidationError("The saved hand no longer supports practice.");
  if (typeof range !== "string" || !range.trim() || range.length > 2000)
    throw new ValidationError("Enter an opponent range of up to 2,000 characters.");

  const { board, gameMode, tableState } = spot;
  const hero = tableState.seats.findIndex(seat => seat.id === tableState.heroSeatId);
  const players = tableState.seats.map((seat, index) =>
    index === hero ? original.question.hand : { type: "range", range: range.trim() });
  const input = validateSimulationInput(players, board, "holdem", 1000);
  const seats = tableState.seats.map((seat, index) => ({
    id: seat.id, name: seat.name, stack: seat.stack, startingStack: seat.startingStack,
    ...(index === hero ? { mode: "hand", cards: original.question.hand } :
      { mode: "range", cards: [], range: range.trim() }),
  }));
  const table = validateTableState({ ...tableState, seats }, input.players, "holdem", input.board);
  const bettingState = replayBetting(ledgerConfig(table, "holdem"), table.betting.actions, board.length);
  if (bettingState.pot !== original.question.pot || bettingState.legal?.toCall !== original.question.toCall)
    throw new ValidationError("The saved pot and call amount must match the betting history.");
  const settings = calculationSettings({ calculationMethod: "exact", chipUnit: spot.chipUnit });
  const tournament = validateTournament(spot.tournament, table, gameMode);
  return {
    original,
    input: { ...input, gameMode, gameType: "holdem", tableState: table, bettingState, settings, tournament },
  };
}

function gradeSavedVariation(spot, opponent, analysis, original) {
  const players = spot.playerInputs ?? spot.players.map(cards => ({ type: "hand", cards }));
  const hero = spot.tableState.seats.findIndex(seat => seat.id === spot.tableState.heroSeatId);
  const variation = savedRiverExercise({
    ...spot, decisionAnalysis: analysis, playerInputs: players.map((player, index) => index === hero ? player : opponent),
  });
  if (!variation) throw new ValidationError("This range could not produce an exact closing-call comparison.");
  variation.question.source = "saved-variation";
  variation.decision.originalActions = original.decision.actions;
  return variation;
}

module.exports = { savedRiverExercise, savedRangeVariation, gradeSavedVariation };
