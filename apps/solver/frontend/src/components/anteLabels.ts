/** Describes a library ante option, e.g. "No ante", "0.12 BB per player" or the live big-blind ante. */
export function anteLabel({ ante, bigBlindAnte }: { ante: number; bigBlindAnte: number }, bigBlind: number): string {
  if (bigBlindAnte) return `Big blind ante · ${bigBlindAnte / bigBlind} BB (live tournaments)`;
  return ante ? `${ante / bigBlind} BB per player` : "No ante";
}

export const ANTE_MODES = [
  { id: "none", label: "No ante" },
  { id: "each", label: "Ante per player" },
  { id: "bb", label: "Big blind ante (live)" },
] as const;
export type AnteMode = (typeof ANTE_MODES)[number]["id"];

/** Request fields for the chosen mode. In big-blind-ante mode the amount is posted by the big blind alone. */
export function anteFields(mode: AnteMode, amount: number): { ante: number; bigBlindAnte: number } {
  if (mode === "none") return { ante: 0, bigBlindAnte: 0 };
  return mode === "bb" ? { ante: 0, bigBlindAnte: amount } : { ante: amount, bigBlindAnte: 0 };
}
