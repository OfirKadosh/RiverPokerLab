import { boardAt, handState, lastStreet, potLayers } from "./history.mts";
import type { Action, Hand, ReplayState, Street, TournamentHistory } from "./history.mts";

const POSITIONS = [
  [], [], ["BTN/SB", "BB"], ["BTN", "SB", "BB"],
  ["BTN", "SB", "BB", "CO"], ["BTN", "SB", "BB", "UTG", "CO"],
  ["BTN", "SB", "BB", "UTG", "HJ", "CO"],
  ["BTN", "SB", "BB", "UTG", "LJ", "HJ", "CO"],
  ["BTN", "SB", "BB", "UTG", "UTG+1", "LJ", "HJ", "CO"],
  ["BTN", "SB", "BB", "UTG", "UTG+1", "UTG+2", "LJ", "HJ", "CO"],
];

type Reason = "all-in" | "multiway" | "pressure" | "wager" | "opening";
type Alternative = "fold" | "check" | "call" | "bet" | "raise";
export type Decision = {
  handId: string;
  handIndex: number;
  street: Street;
  actionIndex: number;
  action: Action;
  cards?: [string, string];
  board: string[];
  pot: number;
  call: number;
  callEquity: number | null;
  stack: number;
  effectiveStack: number;
  position?: string;
  opponents: { seat: number; position?: string; stack: number }[];
  alternatives: Alternative[];
  reason: Reason;
};

function positionsFor(hand: Hand) {
  const offset = (seat: number) => (seat - hand.button + hand.maxSeats) % hand.maxSeats;
  const seats = hand.players.map(({ seat }) => seat).sort((a, b) => offset(a) - offset(b));
  const positions = new Map<number, string>();
  if (seats[0] === hand.button &&
      seats[seats.length === 2 ? 0 : 1] === hand.actions.blinds.find(({ kind }) => kind === "small blind")?.seat &&
      seats[seats.length === 2 ? 1 : 2] === hand.actions.blinds.find(({ kind }) => kind === "big blind")?.seat) {
    seats.forEach((seat, index) => positions.set(seat, POSITIONS[seats.length][index]));
  }
  for (const { seat, kind } of hand.actions.blinds) {
    if (kind === "small blind") positions.set(seat, seat === hand.button ? "BTN/SB" : "SB");
    if (kind === "big blind") positions.set(seat, "BB");
  }
  if (!positions.has(hand.button) && seats.includes(hand.button)) positions.set(hand.button, "BTN");
  return positions;
}

function inspectDecision(
  hand: Hand,
  handIndex: number,
  positions: Map<number, string>,
  state: ReplayState,
  street: Street,
  action: Action,
  actionIndex: number,
) {
  const { seat } = action;
  const stack = state.stacks.get(seat)!;
  const committed = state.committed.get(seat) ?? 0;
  const opponents = hand.players.filter((player) => player.seat !== seat && !state.folded.has(player.seat));
  if (!stack || !opponents.length) return;
  const call = Math.min(stack, Math.max(0, state.wager - committed));
  const risk = action.kind === "raise" ? action.to! - committed : action.amount ?? 0;
  const exposure = Math.max(call, risk) / stack;
  const activeOpponents = opponents.filter((player) => state.stacks.get(player.seat)! > 0);
  const alternatives: Alternative[] = call > 0 ? ["fold", "call"] : ["check"];
  const actedAt = state.actedAt.get(seat);
  if (stack > call && activeOpponents.some((player) =>
    state.stacks.get(player.seat)! + (state.committed.get(player.seat) ?? 0) > state.wager,
  ) && (actedAt === undefined || state.wager - actedAt >= state.lastFullRaise)) {
    alternatives.push(state.wager ? "raise" : "bet");
  }
  const effectiveStack = Math.min(stack, Math.max(0, ...opponents.map((player) =>
    state.stacks.get(player.seat)! + (state.committed.get(player.seat) ?? 0) - committed,
  )));
  const multiwayPressure = opponents.length >= 2 && activeOpponents.length > 0 && call >= hand.bigBlind * 2;
  const reason: Reason = multiwayPressure ? "multiway"
    : action.allIn || call === stack ? "all-in"
      : exposure >= .2 ? "pressure"
        : street === "preflop" && state.wager <= hand.bigBlind ? "opening" : "wager";
  const score = exposure * 10 + (action.allIn || call === stack ? 5 : 0) + (multiwayPressure ? 2 : 0) +
    Math.min(call / hand.bigBlind, 8) / 2 + (street !== "preflop" ? 1 : 0);
  let callEquity: number | null = null;
  if (call > 0 && !activeOpponents.length) {
    const contributions = new Map(state.contributions);
    contributions.set(seat, (contributions.get(seat) ?? 0) + call);
    const matched = potLayers({ contributions, folded: state.folded }).filter((pot) => pot.seats.includes(seat));
    const eligibleAfterCall = matched.reduce((sum, pot) => sum + pot.amount, 0);
    if (eligibleAfterCall >= call) callEquity = call / eligibleAfterCall;
  } else if (call > 0 && call < stack && canContestEntirePotAfterCall(state, opponents, seat, call)) {
    callEquity = call / (state.pot + call);
  }
  const decision: Decision = {
    handId: hand.id, handIndex, street, actionIndex, action, cards: hand.hero?.cards,
    board: boardAt(hand, street), pot: state.pot, call, callEquity, stack, effectiveStack,
    position: positions.get(seat), opponents: opponents.map((player) => ({
      seat: player.seat, position: positions.get(player.seat), stack: state.stacks.get(player.seat)!,
    })), alternatives: alternatives.filter((option) => option !== action.kind), reason,
  };
  return { decision, score };
}

function canContestEntirePotAfterCall(state: ReplayState, opponents: Hand["players"], seat: number, call: number) {
  const heroAfterCall = (state.contributions.get(seat) ?? 0) + call;
  return opponents.every((player) => state.stacks.get(player.seat)! > 0) &&
    [...state.contributions.values()].every((amount) => amount <= heroAfterCall);
}

export function buildTournamentReport({ hands }: TournamentHistory) {
  const stackPath: { handIndex: number; stack: number; bigBlind: number }[] = [];
  const candidates: { decision: Decision; score: number }[] = [];
  let vpip = 0;
  let pfr = 0;
  hands.forEach((hand, handIndex) => {
    const hero = hand.players.find(({ name }) => name === "Hero");
    if (!hero) return;
    stackPath.push({ handIndex, stack: hero.stack, bigBlind: hand.bigBlind });
    const preflop = hand.actions.preflop.filter(({ seat }) => seat === hero.seat);
    if (preflop.some(({ kind }) => kind === "call" || kind === "bet" || kind === "raise")) vpip++;
    if (preflop.some(({ kind }) => kind === "raise" || kind === "bet")) pfr++;
    const positions = positionsFor(hand);
    let best: (typeof candidates)[number] | undefined;
    handState(hand, lastStreet(hand), {
      beforeAction(state, street, action, index) {
        if (street === "blinds" || action.seat !== hero.seat || action.kind === "return" ||
            action.kind === "check" ||
            (action.kind === "fold" && state.wager - (state.committed.get(hero.seat) ?? 0) < 2 * hand.bigBlind)) return;
        const candidate = inspectDecision(hand, handIndex, positions, state, street, action, index);
        if (candidate && (!best || candidate.score > best.score)) best = candidate;
      },
    });
    if (best) candidates.push(best);
  });
  candidates.sort((a, b) => b.score - a.score || a.decision.handIndex - b.decision.handIndex);
  const selected: Decision[] = [];
  const usedReasons = new Set<Reason>();
  for (const { decision } of candidates) {
    if (usedReasons.has(decision.reason)) continue;
    usedReasons.add(decision.reason);
    selected.push(decision);
  }
  for (const { decision } of candidates) {
    if (selected.length >= 6) break;
    if (!selected.includes(decision)) selected.push(decision);
  }
  return {
    vpip, pfr, sample: stackPath.length, stackPath,
    decisions: selected.sort((a, b) => a.handIndex - b.handIndex),
  };
}
