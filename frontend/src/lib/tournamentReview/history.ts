export const STREETS = ["blinds", "preflop", "flop", "turn", "river"] as const;
export type Street = (typeof STREETS)[number];

type ActionKind = "ante" | "small blind" | "big blind" | "fold" | "check" | "call" | "bet" | "raise" | "return";
export type Action = { seat: number; kind: ActionKind; amount?: number; to?: number; allIn?: boolean };
export type Player = { seat: number; name: string; stack: number; cards?: [string, string] };
export type Hand = {
  id: string; timestamp: string; title: string; tournamentId: string;
  level: number; bigBlind: number; maxSeats: number; button: number;
  players: Player[]; board: string[]; actions: Record<Street, Action[]>;
  hero?: { seat: number; cards: [string, string] };
  totalPot: number; awards: { seat: number; amount: number }[];
};
export type TournamentHistory = {
  hands: Hand[]; duplicates: number; skipped: number;
};

export const MAX_HANDS = 3000;
const HEADER = /^Poker Hand #([\w-]+): Tournament #(\d+), (.+) Hold'em No Limit - Level(\d+)\(([\d,]+)\/([\d,]+)(?:\([\d,]+\))?\) - (\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2})(?: [A-Z]{2,5})?$/;
const CARD = /^[23456789TJQKA][cdhs]$/;
const AMOUNT = "([\\d,]+)";
const POST = new RegExp(`^posts (the ante|small blind|big blind) ${AMOUNT}( and is all-in)?$`);
const RAISE = new RegExp(`^raises ${AMOUNT} to ${AMOUNT}( and is all-in)?$`);
const BET = new RegExp(`^(calls|bets) ${AMOUNT}( and is all-in)?$`);
const RETURN = new RegExp(`^Uncalled bet \\(${AMOUNT}\\) returned to (.+)$`);
const AWARD = new RegExp(`^(.+) collected ${AMOUNT} from (?:.* )?pot$`);
const STREET_MARKERS = { FLOP: "flop", TURN: "turn", RIVER: "river" } as const;
const BOARD_SIZE = { flop: 3, turn: 4, river: 5 };

function chips(value: string) {
  const n = Number(value.replace(/,/g, ""));
  if (!Number.isSafeInteger(n) || n < 0) throw Error("Invalid chip count.");
  return n;
}

function cardsFrom(line: string) {
  const cards = Array.from(line.matchAll(/\[([^\]]+)\]/g)).flatMap((match) => match[1].split(/\s+/));
  if (!cards.every((card) => CARD.test(card))) throw Error("Invalid card.");
  return cards;
}

function parseAction(text: string, seat: number): Action | undefined {
  if (text === "folds" || text === "checks") return { seat, kind: text === "folds" ? "fold" : "check" };
  const post = POST.exec(text);
  if (post) {
    const kind = post[1] === "the ante" ? "ante" : post[1] as "small blind" | "big blind";
    return { seat, kind, amount: chips(post[2]), allIn: !!post[3] };
  }
  const raise = RAISE.exec(text);
  if (raise) return { seat, kind: "raise", amount: chips(raise[1]), to: chips(raise[2]), allIn: !!raise[3] };
  const bet = BET.exec(text);
  if (bet) return { seat, kind: bet[1] === "calls" ? "call" : "bet", amount: chips(bet[2]), allIn: !!bet[3] };
}

function parseHand(lines: string[], header: RegExpExecArray): Hand {
  const table = /^Table '.+' (\d+)-max Seat #(\d+) is the button$/.exec(lines[1] ?? "");
  const maxSeats = Number(table?.[1]);
  const button = Number(table?.[2]);
  const bigBlind = chips(header[6]);
  if (!table || maxSeats < 2 || maxSeats > 9 || button < 1 || button > maxSeats || !bigBlind) throw Error("Invalid table.");
  const players: Player[] = [];
  let index = 2;
  for (; index < lines.length; index++) {
    const seat = /^Seat (\d+): (.+) \(([\d,]+) in chips\)$/.exec(lines[index]);
    if (!seat) break;
    players.push({ seat: Number(seat[1]), name: seat[2], stack: chips(seat[3]) });
  }
  const byName = new Map(players.map((player) => [player.name, player]));
  if (players.length < 2 || byName.size !== players.length ||
      new Set(players.map((player) => player.seat)).size !== players.length ||
      players.some(({seat}) => seat < 1 || seat > maxSeats)) throw Error("Invalid seats.");
  const actions: Hand["actions"] = { blinds: [], preflop: [], flop: [], turn: [], river: [] };
  const awards: Hand["awards"] = [];
  let street: Street = "blinds";
  let board: string[] = [];
  let totalPot: number | undefined;
  let dealt = false;
  let inSummary = false;
  let hero: Hand["hero"];
  for (const line of lines.slice(index)) {
    if (!line) continue;
    const marker = /^\*\*\* (FLOP|TURN|RIVER) \*\*\*/.exec(line);
    if (marker) {
      const next = STREET_MARKERS[marker[1] as keyof typeof STREET_MARKERS];
      const exposed = cardsFrom(line);
      if (!dealt || STREETS.indexOf(next) !== STREETS.indexOf(street) + 1 ||
          exposed.length !== BOARD_SIZE[next] || board.some((card, i) => card !== exposed[i])) throw Error("Invalid board.");
      board = exposed;
      street = next;
      continue;
    }
    if (line === "*** HOLE CARDS ***") { street = "preflop"; dealt = true; continue; }
    if (line.startsWith("Dealt to Hero [")) {
      const player = byName.get("Hero");
      const cards = cardsFrom(line);
      if (!dealt || !player || cards.length !== 2 || hero) throw Error("Invalid hero cards.");
      hero = { seat: player.seat, cards: [cards[0], cards[1]] };
      continue;
    }
    if (line === "*** SUMMARY ***") { inSummary = true; continue; }
    if (inSummary) {
      const total = /^Total pot ([\d,]+)(?: |$)/.exec(line);
      if (total) totalPot = chips(total[1]);
      const shown = /^Seat (\d+): .*? showed (\[[^\]]+\])/.exec(line);
      const player = players.find(({seat}) => seat === Number(shown?.[1]));
      if (player && shown) reveal(player, shown[2]);
      continue;
    }
    const returned = RETURN.exec(line);
    if (returned) {
      const player = byName.get(returned[2]);
      if (!player) throw Error("Unknown player in refund.");
      actions[street].push({ seat: player.seat, kind: "return", amount: chips(returned[1]) });
      continue;
    }
    const award = AWARD.exec(line);
    if (award) {
      const player = byName.get(award[1]);
      if (!player) throw Error("Unknown player in award.");
      awards.push({ seat: player.seat, amount: chips(award[2]) });
      continue;
    }
    const actor = /^(.+?): (.+)$/.exec(line);
    const player = actor && byName.get(actor[1]);
    if (player && actor) {
      if (actor[2].startsWith("shows [")) { reveal(player, actor[2]); continue; }
      const action = parseAction(actor[2], player.seat);
      if (action) actions[["ante", "small blind", "big blind"].includes(action.kind) ? "blinds" : street].push(action);
      else if (!/^(?:mucks|doesn't show hand|sits out)\b/.test(actor[2])) throw Error("Unsupported action.");
    }
  }
  const heroShowdown = players.find(({ seat }) => seat === hero?.seat)?.cards;
  if (hero && heroShowdown && !hero.cards.every((card) => heroShowdown.includes(card))) throw Error("Inconsistent hero cards.");
  const revealed = [...board, ...players.flatMap(({ cards }) => cards ?? []), ...(!heroShowdown ? hero?.cards ?? [] : [])];
  if (!dealt || totalPot === undefined || !awards.length || new Set(revealed).size !== revealed.length) throw Error("Incomplete hand.");
  const hand = { id: header[1], timestamp: header[7], title: header[3], tournamentId: header[2], level: Number(header[4]),
    bigBlind, maxSeats, button, players, hero, board, actions, totalPot, awards };
  const final = handState(hand, lastStreet(hand));
  if (final.pot !== totalPot ||
      awards.reduce((sum, award) => sum + award.amount, 0) !== totalPot) throw Error("Unbalanced pot.");
  const contested = players.length - final.folded.size > 1;
  for (const player of players) {
    if (!contested || final.folded.has(player.seat)) delete player.cards;
  }
  return hand;
}

function reveal(player: Player, text: string) {
  const cards = cardsFrom(text);
  if (cards.length !== 2 || (player.cards && !cards.every((card) => player.cards?.includes(card)))) throw Error("Invalid showdown cards.");
  player.cards = [cards[0], cards[1]];
}

export function parseTournamentHistory(text: string): TournamentHistory {
  const blocks = text.trimStart().replace(/\r\n?/g, "\n").split(/\n(?=Poker Hand #)/);
  if (blocks.length > MAX_HANDS) throw Error(`The preview supports up to ${MAX_HANDS.toLocaleString("en-US")} hands per file.`);
  const seen = new Map<string, string>();
  const hands: Hand[] = [];
  let tournamentId: string | undefined;
  let duplicates = 0;
  let skipped = 0;
  for (const block of blocks) {
    const source = block.trimEnd();
    const lines = source.split("\n");
    const header = HEADER.exec(lines[0]);
    if (!header) { skipped++; continue; }
    if (tournamentId && tournamentId !== header[2]) throw Error("Upload one tournament per file.");
    tournamentId = header[2];
    const previous = seen.get(header[1]);
    if (previous !== undefined && previous !== source) throw Error("The file contains conflicting copies of the same hand.");
    if (previous !== undefined) { duplicates++; continue; }
    seen.set(header[1], source);
    try { hands.push(parseHand(lines, header)); } catch { skipped++; }
  }
  if (!hands.length) throw Error("No complete GGPoker No-Limit Hold’em tournament hands were found.");
  hands.sort((a, b) => a.timestamp.localeCompare(b.timestamp) || a.id.localeCompare(b.id, "en", { numeric: true }));
  return { hands, duplicates, skipped };
}

export type ReplayState = {
  stacks: Map<number, number>;
  folded: Set<number>;
  contributions: Map<number, number>;
  committed: Map<number, number>;
  pot: number;
  wager: number;
  lastFullRaise: number;
  actedAt: Map<number, number>;
};

export function handState(
  hand: Hand,
  through: Street,
  { beforeAction, stopBeforeIndex }: {
    beforeAction?: (state: ReplayState, street: Street, action: Action, index: number) => void;
    stopBeforeIndex?: number;
  } = {},
): ReplayState {
  const state: ReplayState = {
    stacks: new Map(hand.players.map(({ seat, stack }) => [seat, stack])),
    folded: new Set(), contributions: new Map(), committed: new Map(), pot: 0,
    wager: hand.bigBlind, lastFullRaise: hand.bigBlind, actedAt: new Map(),
  };
  for (const street of STREETS) {
    if (street !== "blinds" && street !== "preflop") {
      state.committed.clear();
      state.actedAt.clear();
      state.wager = 0;
      state.lastFullRaise = hand.bigBlind;
    }
    for (const [index, action] of hand.actions[street].entries()) {
      if (street === through && index === stopBeforeIndex) return state;
      beforeAction?.(state, street, action, index);
      if (action.kind === "fold") state.folded.add(action.seat);
      const previous = state.committed.get(action.seat) ?? 0;
      const delta = action.kind === "return" ? -(action.amount ?? 0) :
        action.kind === "raise" ? action.to! - previous : action.amount ?? 0;
      const committed = previous + delta;
      if (action.kind !== "ante") state.committed.set(action.seat, committed);
      const stack = state.stacks.get(action.seat)! - delta;
      if (stack < 0 || committed < 0 || (action.kind === "raise" && delta <= 0)) throw Error("Invalid chip movement.");
      state.stacks.set(action.seat, stack);
      state.contributions.set(action.seat, (state.contributions.get(action.seat) ?? 0) + delta);
      state.pot += delta;
      if (street === "blinds" || action.kind === "return") continue;
      if (committed > state.wager) {
        const increment = committed - state.wager;
        if (increment >= state.lastFullRaise) state.lastFullRaise = increment;
        state.wager = committed;
      }
      state.actedAt.set(action.seat, state.wager);
    }
    if (street === through) break;
  }
  return state;
}

export function lastStreet(hand: Hand): Street {
  if (hand.board.length === 5) return "river";
  if (hand.board.length === 4) return "turn";
  if (hand.board.length === 3) return "flop";
  return "preflop";
}

export function potLayers({ contributions, folded }: Pick<ReplayState, "contributions" | "folded">) {
  const entries = [...contributions.entries()];
  const levels = [...new Set(contributions.values())].filter((amount) => amount > 0).sort((a, b) => a - b);
  let previous = 0;
  const pots: { amount: number; seats: number[] }[] = [];
  for (const level of levels) {
    const contributors = entries.filter(([, amount]) => amount >= level);
    const seats = contributors.flatMap(([seat]) => folded.has(seat) ? [] : [seat]).sort((a, b) => a - b);
    const amount = (level - previous) * contributors.length;
    const last = pots[pots.length - 1];
    if (last && last.seats.length === seats.length && last.seats.every((seat, index) => seat === seats[index])) {
      last.amount += amount;
    } else {
      pots.push({ amount, seats });
    }
    previous = level;
  }
  return pots;
}

export function boardAt(hand: Hand, street: Street) {
  return street === "blinds" || street === "preflop" ? [] : hand.board.slice(0, BOARD_SIZE[street]);
}
