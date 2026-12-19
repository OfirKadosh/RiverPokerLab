declare module "@river-poker-lab/preflop/src/headsUp" {
  export function solveHeadsUp(input: unknown, options?: { iterations?: number }): any;
}
declare module "@river-poker-lab/preflop/src/icm" {
  export function icmEquities(stacks: number[], payouts: number[]): Float64Array;
}
declare module "@river-poker-lab/preflop/src/errors" {
  export class ValidationError extends Error {}
}
