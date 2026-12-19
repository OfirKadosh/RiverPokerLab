import type {TransportInit,TransportResponse,FetchTransport,HeaderValues} from './transport';
import type {RiverTree,RiverSolution,SolverDraft,ClientJob,JobRequest,ServerJob,Calculation,DecisionAnalysis} from './models';
export * from './models';
export * from './transport';
export const API_CONTRACT_VERSION:1;
export const RANKS:readonly string[];
export const SUITS:readonly string[];
export const SYMBOLS:Readonly<Record<string,string>>;
export const SUIT_NAMES:Readonly<Record<string,string>>;
export function handSize(type:'holdem'|'omaha'):number;
export class ContractError extends Error {code:string;field?:string;constructor(message:string,field?:string)}
export function normalizeCard(value:unknown):string;
export interface SolverSettingsDraft {iterations:string;target:string}
export interface RiverSpotRequest {gameType:'holdem';gameMode:'cash';board:string[];players:{name:string;stack:number;input:string[]|import('./models').PlayerInput}[];potSize:number;chipUnit:number;minBet:number;betSizes:number[];raiseSizes:number[];maxRaises:number;includeAllIn:boolean;solverStreet?:'river'|'turn'|'flop';turnBetSizes?:number[];riverBetSizes?:number[]}
export interface SolverRequest extends RiverSpotRequest {solver:{maxIterations:number;targetPotPct:number}}
export function buildRiverTreeRequest(draft:SolverDraft):RiverSpotRequest;
export function buildSolverRequest(draft:SolverDraft,options:SolverSettingsDraft,street?:'river'|'turn'|'flop'):SolverRequest;
export function assertChipSolverValuation(input:unknown):void;
export interface ChipValuation {kind:'chip-ev';unit:'chips';baseline:'river-start-stack'|'turn-start-stack'|'flop-start-stack';street:'river'|'turn'|'flop';startingPot:number;expectedNet:number[]}
export interface IcmActionValuation {kind:'icm-prize-ev';unit:'prize-units';baseline:'absolute-expected-prize';model:'Malmuth-Harville ICM';expectedByAction:{call:number;fold:number};difference:{action:'call';reference:'fold';value:number}}
export interface IcmTreeValuation {kind:'icm-tree-ev';unit:'prize-units';baseline:'absolute-expected-prize';model:'Malmuth-Harville ICM';evaluation:'fixed-response-policy'|'iterative-strategy'}
export type Valuation=ChipValuation|IcmActionValuation|IcmTreeValuation;
export function icmTreeValuation(evaluation?:IcmTreeValuation['evaluation']):IcmTreeValuation;
export function buildTournamentTreeRequest(draft:SolverDraft,tournament:import('./models').TournamentTreeContext,responsePolicy:import('./models').FixedResponsePolicy,street?:'river'|'turn'|'flop'):import('./models').TournamentTreeRequest;
export function buildTournamentSolveRequest(draft:SolverDraft,tournament:import('./models').TournamentTreeContext,iterations:string|number,street?:'river'|'turn'|'flop'):import('./models').TournamentSolveRequest;
export function chipValuation(street:'river'|'turn'|'flop',expectedNet:number[],startingPot:number):ChipValuation;
export function icmActionValuation(call:number,fold:number):IcmActionValuation;
export function parseValuation(value:unknown):Valuation;
export class ApiError extends Error {status:number;code?:string;retryAfter?:string;constructor(message:string,status:number,options?:{code?:string;retryAfter?:string})}
export interface Capabilities {contractVersion:1;authentication:{mode:'cookie-session'|'local-preview';bearerTokens:false};solvers:{river:{enabled:true;valuation:'chip-ev';limits:Record<string,number>};turn:{enabled:true;valuation:'chip-ev';limits:Record<string,number>};flop?:{enabled:true;valuation:'chip-ev';limits:Record<string,number>};icmTree:{enabled:false}|{enabled:true;valuation:'icm-tree-ev';streets:('flop'|'turn'|'river')[];limits:Record<string,number>}};icm:{snapshot:true;closingCall:true;maxRemainingPlayers:9;pushFold?:{enabled:true;evaluation:"fixed-response-policy";limits:{minSamplesPerHand:number;maxSamplesPerHand:number;maxRemainingPlayers:number};solver?:{model:"sampled-iterative-icm";limits:Record<string,number>}};treeActions:{enabled:true;streets?:('flop'|'turn'|'river')[];evaluation:"fixed-response-policy";limits:Record<string,number>}};multiway?:{enabled:true;modes:('cash'|'tournament')[];model:'fixed-response-checkdown';limits:Record<string,number>};preflopCharts?:{enabled:true;version:string;modes:('cash'|'tournament')[];scope:'push-fold'};jobs:{storage:'process-memory';survivesServerRestart:false;restoresBrowserWorksheet:false};offlineSolving:false}
export interface JobResponse {success:true;job:ServerJob}
export interface ApiClient {
 raw(path:string,init?:TransportInit):Promise<TransportResponse>;
 request<T=any>(path:string,init?:TransportInit):Promise<T>;
 capabilities(init?:TransportInit):Promise<{success:true;capabilities:Capabilities}>;
 calculate(input:import('./models').CalculateRequest,init?:TransportInit):Promise<Calculation>;
 analyzeDecision(input:import('./models').CalculateRequest,init?:TransportInit):Promise<{success:true;analysis:DecisionAnalysis}>;
 calculateIcm(input:import('./models').IcmSnapshotRequest,init?:TransportInit):Promise<{success:true}&import('./models').IcmSnapshot>;
 analyzeMultiway(input:import('./models').MultiwayRequest,init?:TransportInit):Promise<{success:true;analysis:import('./models').MultiwayAnalysis}>;
 listPreflopCharts(init?:TransportInit):Promise<{success:true}&import('./models').PreflopCatalog>;
 getPreflopChart(id:string,init?:TransportInit):Promise<{success:true;chart:import('./models').PreflopChart}>;
 analyzePushFold(input:import('./models').PushFoldRequest,init?:TransportInit):Promise<{success:true;analysis:import('./models').PushFoldAnalysis}>;
 solvePushFold(input:import('./models').PushFoldSolveRequest,init?:TransportInit):Promise<{success:true;analysis:import('./models').PushFoldSolution}>;
 getRangeBook(init?:TransportInit):Promise<{success:true}&import('./models').RangeBook>;
 saveRange(size:string,position:string,hands:Record<string,number>,init?:TransportInit):Promise<{success:true;hands:Record<string,number>}>;
 resetRange(size:string,position:string,init?:TransportInit):Promise<{success:true}>;
 getThreeHandedLibrary(init?:TransportInit):Promise<{success:true;library:import('./models').ThreeHandedLibrary}>;
 getHeadsUpLibrary(init?:TransportInit):Promise<{success:true;library:import('./models').HeadsUpLibrary}>;
 solveThreeHanded(input:import('./models').ThreeHandedRequest,init?:TransportInit):Promise<{success:true;analysis:import('./models').ThreeHandedSolution}>;
 solveHeadsUpNash(input:import('./models').HeadsUpNashRequest,init?:TransportInit):Promise<{success:true;analysis:import('./models').HeadsUpNashSolution}>;
 compareTournamentTree(input:import('./models').TournamentTreeRequest,init?:TransportInit):Promise<{success:true;analysis:import('./models').TournamentTreeAnalysis}>;
 solveTournamentTree(input:import('./models').TournamentSolveRequest,init?:TransportInit):Promise<{success:true;analysis:import('./models').TournamentTreeAnalysis}>;
 buildRiverTree(input:RiverSpotRequest,init?:TransportInit):Promise<{success:true;tree:RiverTree}>;
 createSolverJob(input:SolverRequest,requestId:string,init?:TransportInit):Promise<JobResponse>;
 getSolverJob(id:string,init?:TransportInit):Promise<JobResponse>;
 listSolverJobs(init?:TransportInit):Promise<{success:true;jobs:ServerJob[]}>;
 cancelSolverJob(id:string,init?:TransportInit):Promise<JobResponse>;
 me(init?:TransportInit):Promise<{success:true}&import('./models').AccountIdentity>;
 login(input:import('./models').LoginRequest,init?:TransportInit):Promise<{success:true}&import('./models').AccountIdentity>;
 register(input:import('./models').RegistrationRequest,init?:TransportInit):Promise<{success:true;verification:import('./models').VerificationState}>;
 logout(init?:TransportInit):Promise<{success:true}>;
 history(init?:TransportInit):Promise<{success:true;spots:import('./models').SavedSpot[]}>;
}
export function createApiClient(options:{baseUrl:string;fetch?:FetchTransport;credentials?:'include'|'omit'|'same-origin';onUnauthorized?:()=>void;headers?:HeaderValues|(()=>HeaderValues|Promise<HeaderValues>);timeoutMs?:number}):ApiClient;
export function activeJob(job:ClientJob|null):boolean;
export class RiverJobClient {
 current:ClientJob|null;
 constructor(request:JobRequest,changed:(job:ClientJob|null)=>void,pollMs?:number,options?:{createRequestId?:()=>string});
 start(key:string,input:unknown,maxIterations:number):Promise<void>;
 cancel():Promise<void>;
 invalidate(key:string):void;
 dispose():void;
}

/** Range text such as "22+, A2s+, KTs+, A5s@50%" <-> { hand class: raise frequency in 5% steps }. Throws ContractError on bad text. */
export function parseRangeNotation(text:string):Record<string,number>;
export function formatRangeNotation(hands:Record<string,number>):string;
