import type {TransportInit} from './transport';
import type {ChipValuation,IcmActionValuation} from './index';
export type BettingAction =
  | {
      type: "fold" | "check" | "call" | "bet" | "raise" | "allin";
      seatId: number;
      amount?: number;
    }
  | { type: "advance" };
export type GameType = "holdem" | "omaha";
export type GameMode = "cash" | "tournament";
export type RangeAction =
  "base" | "fold" | "check" | "call" | "bet" | "raise" | "allin";
export interface RangeConfig {
  range: string;
  actionRanges?: Partial<Record<Exclude<RangeAction, "base">, string>>;
  rangeAction?: RangeAction;
}
export interface RangeDraft {
  range: string;
  actionRanges: Partial<Record<Exclude<RangeAction, "base">, string>>;
  rangeAction: RangeAction;
}
export interface TableState {
  seats: {
    id: number;
    name: string;
    stack: number;
    startingStack?: number;
    cards: string[];
    mode?: "hand" | "range";
    range?: string;
    actionRanges?: RangeConfig["actionRanges"];
    rangeAction?: RangeAction;
  }[];
  heroSeatId: number;
  bigBlind: number;
  betting?: { actions: BettingAction[] };
  handSetup?: { dealerSeatId: number; smallBlind: number };
}
export type PlayerInput =
  { type: "hand"; cards: string[] } | ({ type: "range" } & RangeConfig);
export interface EquityResult {
  playerIndex: number;
  equity: number;
}
export type CalculationMethod = "auto" | "exact" | "monteCarlo";
export interface PotResult {
  potIndex: number;
  amount: number;
  eligibleIndices: number[];
  expectedPayouts?: number[];
  shares?: { playerIndex: number; amount: number; oddChip: boolean }[];
}
export interface TournamentSettings {
  fieldConfirmed: true;
  eliminationRule: "starting-stack-split";
  tableSeats: { seatId: number; startingStack: number }[];
  otherPlayers: { name: string; stack: number }[];
  payouts: number[];
}
export interface IcmDecision {
  valuation?:IcmActionValuation;
  available: boolean;
  reason?: string;
  decision?: string;
  expectedCallPrize?: number;
  expectedFoldPrize?: number;
  deltaCallVsFold?: number;
  standardError?: number;
  confidence95?: [number, number] | null;
  totalPrize?: number;
  outcomeCount?: number;
  outcomesTruncated?: boolean;
  players?: {
    playerIndex: number;
    name: string;
    seatId?: number;
    expectedCallPrize: number;
    expectedFoldPrize: number;
  }[];
  outcomes?: {
    probability: number;
    callStacks: number[];
    foldStacks: number[];
    heroCallValue: number;
    heroFoldValue: number;
    callEliminations: {
      playerIndex: number;
      firstPlace: number;
      lastPlace: number;
      prize: number;
    }[];
    foldEliminations: {
      playerIndex: number;
      firstPlace: number;
      lastPlace: number;
      prize: number;
    }[];
  }[];
  assumptions?: string[];
}
export interface DecisionAnalysis {
  scope?: "closing-all-in-call";
  icm?: IcmDecision;
  available: boolean;
  reason?: string;
  heroSeatId?: number;
  callCost?: number;
  callEV?: number;
  foldEV?: number;
  expectedStackAfterCall?: number;
  stackAfterFold?: number;
  decision?: string;
  standardError?: number;
  confidence95?: [number, number] | null;
  method?: "exact" | "monteCarlo";
  samples?: number;
  assumptions?: string[];
}
export interface PayoutSummary {
  kind: "unavailable" | "uncontested" | "final" | "expectation";
  reason?: string;
  winnerSeatId?: number;
  award?: number;
  endingStacks?: { seatId: number; stack: number }[];
  pots: PotResult[];
}
export interface Calculation {
  success: boolean;
  error?: string;
  results: EquityResult[];
  iterations: number;
  method?: "exact" | "monteCarlo";
  samples?: number;
  enumeration?: { available: boolean; reason?: string };
  payoutSummary?: PayoutSummary;
  decisionAnalysis?: DecisionAnalysis;
  tournament?: TournamentSettings;
  savedSpotId?: string;
  rangeStats?: {
    observedAction?: RangeAction;
    totalMass?: number;
    availableMass?: number;
    playerIndex: number;
    totalCombos: number;
    availableCombos: number;
    blockedCombos: number;
  }[];
}
export interface SavedSpot {
  _id: string;
  gameType: GameType;
  gameMode?: GameMode;
  players: string[][];
  playerInputs?: PlayerInput[];
  board: string[];
  potSize: number;
  callAmount: number;
  createdAt: string;
  calculationMethod?: CalculationMethod;
  chipUnit?: number;
  decisionAnalysis?: DecisionAnalysis;
  tournament?: TournamentSettings;
  tableState?: TableState;
}

export interface SolverPlayerDraft { name: string; stack: string; mode: 'hand'|'range'; cards: (string|null)[]; rangeDraft: RangeDraft }
export interface SolverDraft { players: SolverPlayerDraft[]; board: (string|null)[]; pot: string; chipUnit: string; minBet: string; bets: string; raises: string; maxRaises: string; includeAllIn: boolean; turnBets?:string; riverBets?:string }

export interface RiverAction { type: 'check'|'bet'|'raise'|'call'|'fold'; player: number; label: string; to?: number; nodeId: number }
export interface RiverNode { id:number; parentId:number|null; incoming:string|null; kind:'decision'|'terminal'; actor:number|null; pot:number; contributions:number[]; remaining:number[]; actions:RiverAction[]; toCall?:number; effectiveCap?:number; minRaiseTo?:number|null; omitted?:string[]; outcome?:{reason:'fold'|'showdown';winner:number|null;contestPot:number;refunds:number[];expectedAwards:number[];endingStacks:number[];netFromRiver:number[];interpretation:string} }
export interface SolverLimits {jointDeals:number;informationSets:number;work:number;maxIterations:number;dealNodeCells:number;typedArrayBytes:number}
export interface RiverPerformance {kernel:string;timingsMs:{setup:number;iterations:number;quality:number;report:number};resources:{jointDeals:number;publicNodes:number;informationSets:number;dealNodeCells:number;estimatedWork:number;terminalBytes:number;kernelBytes:number;strategyBytes:number;coreTypedArrayBytes:number}}
export interface RiverTree { solverLimits?:SolverLimits; rootId:number; input:{board:string[];potSize:number;chipUnit:number;players:{name:string;position:string;stack:number}[]}; chance:{jointDeals:number;totalMass:number;winProbability:number[];tieProbability:number;availableCombos:number[]}; nodes:RiverNode[]; summary:{nodes:number;decisions:number;terminals:number;effectiveStack:number}; notes:string[] }
export interface SolverCombo { cards:string[]; priorProbability:number; reachProbability:number; conditionalProbability:number|null; valueKind:string; frequencies:number[]; actionEv:(number|null)[] }
export interface SolverNode { nodeId:number; actor:number; reachProbability:number; frequencies:(number|null)[]; actionEv:(number|null)[]; combos:SolverCombo[] }
export interface TurnPublicNode {id:number;parentId:number|null;incoming:string|null;kind:"decision"|"chance"|"terminal";actor:number|null;street:string;dealStreet?:'turn'|'river';board:string[];pot:number;remaining:number[];contributions:number[];toCall?:number;actions:{type:string;label:string;nodeId:number;card?:string}[];outcome?:{reason:string}}
export interface TurnPublicTree {input:{players:{name:string}[];board:string[];potSize:number};nodes:TurnPublicNode[];privateDeals:number;scenarios:number;nodeDealVisits:number;limits:{work:number;maxIterations:number;privateDeals:number}}
export interface TurnPublicValue {nodeId:number;reachProbability:number;net:number[]|null;turnProbabilities?:{card:string;probability:number|null}[];riverProbabilities?:{card:string;probability:number|null}[]}
export interface RiverSolution { contractVersion?:1;valuation?:ChipValuation; scope?:string; flopTree?:TurnPublicTree; turnTree?:TurnPublicTree; performance?:RiverPerformance; iterationsCompleted:number; stopReason:string; targetReached:boolean; runtimeMs:number; jointDeals:number; informationSets:number; notes:string[]; metrics:{expectedNet:number[];bestResponseNet:number[];deviationGains:number[];nashConv:number;exploitability:number;exploitabilityPotPct:number;nodePolicies:SolverNode[];publicValues?:TurnPublicValue[]}; history:{iteration:number;exploitability:number;exploitabilityPotPct:number}[] }

export interface JobProgress {phase:string;completedIterations:number;maxIterations:number;checkpoint?:{iteration:number;exploitabilityPotPct:number}}
export interface ServerJob {id:string;requestId:string;status:string;progress:JobProgress;error?:{message:string;status:number}|null;solution?:RiverSolution;expiresAt?:number|null}
export interface ClientJob {key:string;id:string|null;requestId:string;status:string;progress:JobProgress;error:string|null;connectionError:string|null;solution?:RiverSolution}
export type JobRequest=(path:string,init?:TransportInit)=>Promise<{job?:ServerJob;jobs?:ServerJob[]}>;

export interface CalculateRequest {players:(string[]|PlayerInput)[];board:string[];gameType:GameType;gameMode:GameMode;potSize:number;callAmount:number;iterations:number;saveSpot?:boolean;calculationMethod?:CalculationMethod;chipUnit?:number;tableState?:TableState;tournament?:TournamentSettings;includeDecisionAnalysis?:boolean}
export interface IcmSnapshotRequest {players:{name:string;stack:number}[];payouts:number[]}

export interface AccountUser {
  id: string;
  username: string;
  role?: "user" | "admin";
  email: string | null;
  phone: string | null;
  manuallyApproved?: boolean;
  restricted?: boolean;
  emailVerified: boolean;
  phoneVerified: boolean;
}
export interface VerificationState {
  manual?: boolean;
  username: string;
  channel: "email" | "sms";
  emailHint: string;
  phoneHint: string;
}
export interface AccountSession {
  expiresInMs?: number;
  expiresAt: string;
  remember: boolean;
}
export interface AccountAccess {
  source: "trial" | "admin" | "legacy";
  expiresAt: string;
  expiresInMs: number;
  expired: boolean;
}
export interface AccountIdentity {
  preview?: boolean;
  /** True when accounts are switched off and everyone is served as one local user. */
  accountsDisabled?: boolean;
  accountSwitch?: { mode: "link" | "switch" | "return" };
  user: AccountUser | null;
  access?: AccountAccess;
  verification?: VerificationState;
  session?: AccountSession;
}

export interface LoginRequest {identifier:string;password:string;remember:boolean}
export interface RegistrationRequest {email:string;username:string;phone:string;password:string;channel?:"email"|"sms"}

export interface IcmSnapshot {model:string;method:string;playerCount:number;totalChips:number;totalPrize:number;payouts:number[];results:{playerIndex:number;name:string;stack:number;chipShare:number;prizeEquity:number;prizeShare:number;proportionalPrize:number;differenceFromProportional:number;finishProbabilities:number[]}[]}

/** Fixed responses are assumptions, not an equilibrium policy. Weights normalize over legal actions. */
export type ActionWeights=Partial<Record<'fold'|'check'|'call'|'bet'|'raise'|'allin',number>>;
export interface ResponseProfile {flop?:ActionWeights;turn:ActionWeights;river:ActionWeights;combos?:{cards:string[];flop?:ActionWeights;turn?:ActionWeights;river?:ActionWeights}[]}
export interface FixedResponsePolicy {confirmed:true;players:ResponseProfile[]}
export interface TournamentTreeContext {fieldConfirmed:true;eliminationRule:'starting-stack-split';handStartStacks:number[];otherPlayers:{name:string;stack:number}[];payouts:number[]}
export interface TournamentTreeRequest {analysisKind:'fixed-policy-icm';street:'flop'|'turn'|'river';spot:Omit<import('./index').RiverSpotRequest,'gameMode'>&{gameMode:'tournament'};tournament:TournamentTreeContext;responsePolicy:FixedResponsePolicy}
export type TournamentSolveRequest = Omit<TournamentTreeRequest,'analysisKind'|'responsePolicy'> & {analysisKind:'iterative-icm';iterations?:number};
export interface TournamentActionValue {index:number;type:string;label:string;frequency:number|null;prizeEv:number|null;chipNet:number|null;deltaPrize:number|null;deltaChips:number|null;expectedPrizes:(number|null)[]}
export interface TournamentNodeValue {turnProbabilities?:{card:string;probability:number|null}[];nodeId:number;reachProbability:number;expectedPrizes:(number|null)[];riverProbabilities?:{card:string;probability:number|null}[];actor?:number;referenceAction?:number;preferredActions?:number[];actions?:TournamentActionValue[];combos?:{cards:string[];reachProbability:number;conditionalProbability:number|null;valueKind:string;frequencies:number[];prizeEv:(number|null)[];chipNet:(number|null)[]}[]}
export interface TournamentTreeAnalysis {contractVersion:1;analysisKind:'fixed-policy-icm'|'iterative-icm';strategy?:{iterations:number;unilateralResponses:{player:number;profilePrize:number;bestResponsePrize:number;gain:number}[]};valuation:import('./index').IcmTreeValuation;street:'flop'|'turn'|'river';runtimeMs:number;fingerprint:string;input:{spot:unknown;tournament:TournamentTreeContext;responsePolicy?:FixedResponsePolicy};field:{players:{name:string;stack:number}[];payouts:number[];totalPrize:number};privateDeals:number;scenarios:number;nodeDealVisits:number;uniqueOutcomes:number;limits:Record<string,number>;tree:TurnPublicNode[];nodes:TournamentNodeValue[];notes:string[]}

export interface PushFoldRequest {
  players: { name: string; stack: number; pushRange?: string; callRange?: string }[];
  outsidePlayers?: { name: string; stack: number }[];
  hero: number;
  dealer: number;
  shover?: number;
  smallBlind: number;
  bigBlind: number;
  ante: number;
  payouts: number[];
  samples?: number;
  seed?: number;
  hand?: [string, string];
}
export interface PushFoldAnalysis {
  model: 'fixed-response-policy';
  method: 'monte-carlo';
  samplesPerHand: number;
  seed: number;
  action: 'push' | 'call';
  rows: {
    hand: string;
    aggressive: { chips: number; prize: number };
    fold: { chips: number; prize: number };
    prizeDelta: number;
    chipDelta: number;
    confidence95: [number, number];
    recommendation: 'push' | 'call' | 'fold' | 'close';
  }[];
  blockedHands: string[];
}

export type PushFoldSolveRequest = Pick<PushFoldRequest, 'outsidePlayers' | 'dealer' | 'smallBlind' | 'bigBlind' | 'ante' | 'payouts' | 'seed'> & {
  players: { name: string; stack: number }[];
  rounds?: number;
};
export interface HeadsUpNashRequest {
  /** [small blind / button, big blind] stacks in whole chips. */
  stacks: [number, number];
  smallBlind: number; bigBlind: number; ante?: number;
  /** Live-tournament big-blind ante: dead chips posted by the big blind alone, on top of the blind. */
  bigBlindAnte?: number;
  /** Knockout bounties, one per player in stack order, then one per outside stack. Needs payouts. */
  bounties?: number[];
  /** Share of an eliminated player's bounty paid in cash at once: 0.5 for a PKO, 1 for a regular knockout. */
  bountyCashShare?: number;
  /** Omit for chip EV. Provide prizes for ICM, plus other tables' stacks in outsideStacks. */
  payouts?: number[]; outsideStacks?: number[];
  iterations?: number;
}
export interface HeadsUpNashSolution {
  model: 'exact-heads-up-nash'; valuation: 'chip-ev' | 'icm-prize-ev'; equityVersion: string; iterations: number;
  hands: string[];
  push: number[]; call: (number | null)[];
  pushEv: number[]; foldEv: number; callEv: (number | null)[]; callFoldEv: number;
  pushPercent: number; callPercent: number;
  exploitability: { sb: number; bb: number; relativeToPool: number };
}
export interface ThreeHandedRequest {
  /** [button, small blind, big blind] stacks in whole chips. */
  stacks: [number, number, number];
  smallBlind: number; bigBlind: number; ante?: number; bigBlindAnte?: number;
  payouts?: number[]; outsideStacks?: number[];
  bounties?: number[]; bountyCashShare?: number;
  samples?: number; iterations?: number;
}
export interface ThreeHandedSolution {
  model: 'sampled-three-handed-nash'; valuation: 'chip-ev' | 'icm-prize-ev';
  samples: number; iterations: number; seed: number; hands: string[];
  contexts: { id: 'btnPush' | 'sbPush' | 'sbCall' | 'bbCallSb' | 'bbCallBtn' | 'bbCallBoth'; seat: 0 | 1 | 2; frequencies: (number | null)[]; percent: number }[];
  exploitability: { button: number; smallBlind: number; bigBlind: number; relativeToPool: number };
}
/** Raise frequency (0–1) by hand class, e.g. { AA: 1, A5s: 0.5 }. Missing hands fold. */
export type RangeHands = Record<string, number>;
export interface RangeBook {
  defaults: Record<string, { label: string; positions: { id: string; label: string }[]; ranges: Record<string, RangeHands> }>;
  custom: Record<string, Record<string, RangeHands>>;
}
export interface ThreeHandedLibrary {
  version: string; bigBlind: number; smallBlind: number; samples: number; iterations: number;
  hands: string[]; contexts: string[]; depths: number[]; antes: { id: string; ante: number; bigBlindAnte: number }[];
  entries: Record<string, Record<string, { percent: number[]; frequencies: (number | null)[][]; exploitability: number }>>;
}
export interface HeadsUpLibrary {
  version: string; bigBlind: number; smallBlind: number; hands: string[];
  depths: number[]; antes: { id: string; ante: number; bigBlindAnte: number }[];
  entries: Record<string, Record<string, { push: number[]; call: (number | null)[]; pushPercent: number; callPercent: number }>>;
}
export interface PushFoldSolution {
  model: 'sampled-iterative-icm';
  rounds: number;
  seed: number;
  trainingDeals: number;
  evaluationDeals: number;
  hands: string[];
  seats: { seat: number; name: string; position: string }[];
  contexts: {
    id: number;
    seat: number;
    action: 'push' | 'call';
    shover: number | null;
    priorCallers: number;
    visits: number[];
    frequencies: (number | null)[];
  }[];
  deviations: { seat: number; gain: number; confidence95: [number, number] }[];
}

export interface PreflopPreset {
  id: string;
  label: string;
  mode: 'cash' | 'tournament';
  valuation: 'chip-ev' | 'icm-prize-ev';
}
export interface PreflopCatalog {
  version: string;
  presets: PreflopPreset[];
}
export interface PreflopChart extends PreflopPreset, Omit<PushFoldSolution, 'model'> {
  version: string;
  config: Pick<PushFoldSolveRequest, 'players' | 'dealer' | 'smallBlind' | 'bigBlind' | 'ante'> &
    Partial<Pick<PushFoldSolveRequest, 'payouts' | 'outsidePlayers'>>;
}

export interface MultiwayRequest {
  mode: 'cash' | 'tournament';
  board: string[];
  /** Clockwise order. Seat 1 is Hero; Seat 2 is the bettor when facing a wager. */
  players: { name: string; input: string[] | PlayerInput; behind: number; invested: number; callFrequency?: number }[];
  dealer: number;
  sizes?: number[];
  facingBet?: number;
  chipUnit?: number;
  samples?: number;
  seed?: number;
  tournament?: { confirmed: true; outsidePlayers: { name: string; stack: number }[]; payouts: number[] };
}
export interface MultiwayAnalysis {
  model: 'fixed-response-checkdown';
  mode: MultiwayRequest['mode'];
  samples: number;
  seed: number;
  board: string[];
  pot: number;
  hero: string;
  field?: { name: string; stack: number }[];
  payouts?: number[];
  rangeStats: { playerIndex: number; availableCombos: number; blockedCombos: number; totalCombos: number }[];
  actions: { type: 'check' | 'bet' | 'fold' | 'call'; amount: number; chipEv: number; prizeEv: number | null;
    delta: number; interval95: [number, number] }[];
}
