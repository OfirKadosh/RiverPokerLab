import { HandMatrix } from "./HandMatrix";

const { format: percent } = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });

/** A matrix of action frequencies by hand (null means the spot is never reached with that hand). */
export function NashMatrix({ hands, values, selected, onSelect, onPaint }: {
  hands: string[]; values: (number | null)[]; selected?: string; onSelect?: (hand: string) => void;
  onPaint?: (hand: string) => void;
  /** Kept for callers that used the old shading switch; every matrix is now filled. */
  fill?: boolean;
}) {
  return (
    <HandMatrix label="Equilibrium hand matrix" selected={selected} onSelect={onSelect} onPaint={onPaint}
      cell={(hand) => {
        const value = values[hands.indexOf(hand)];
        return {
          fill: value ?? 0,
          caption: value === null ? "–" : value > 0 ? String(Math.round(value * 100)) : undefined,
          description: `${hand}: ${value === null ? "never reached" : percent(value)}`,
        };
      }} />
  );
}
