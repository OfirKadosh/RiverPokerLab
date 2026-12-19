import { startingHandMatrix } from "./PushFoldSolutionView";

const { format: percent } = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });

export function NashMatrix({ hands, values, selected, onSelect, onPaint, fill }: {
  hands: string[]; values: (number | null)[]; selected?: string; onSelect?: (hand: string) => void;
  /** Called for every cell pressed or dragged over while the pointer is down. */
  onPaint?: (hand: string) => void;
  /** Shade each cell from the left in proportion to its value. */
  fill?: boolean;
}) {
  return (
    <div className="push-fold-matrix-scroll">
      <div className="push-fold-matrix push-fold-solved-matrix" role="group" aria-label="Equilibrium hand matrix"
        style={onPaint ? { touchAction: "none" } : undefined}
        onPointerMove={onPaint ? (event) => {
          if (event.buttons !== 1) return;
          const cell = document.elementFromPoint(event.clientX, event.clientY)?.closest("button[data-hand]");
          const hand = cell?.getAttribute("data-hand");
          if (hand) onPaint(hand);
        } : undefined}>
        {startingHandMatrix.map((hand) => {
          const value = values[hands.indexOf(hand)];
          return (
            <button type="button" key={hand} aria-pressed={selected === hand}
              aria-label={`${hand}: ${value === null ? "never reached" : percent(value)}`}
              className={value === null ? "unsampled" : value >= 0.5 ? "value-positive" : undefined}
              data-hand={hand}
              style={fill && value ? { backgroundImage: `linear-gradient(90deg, rgba(127,203,90,.55) ${value * 100}%, transparent ${value * 100}%)` } : undefined}
              onPointerDown={onPaint ? (event) => { event.preventDefault(); onPaint(hand); } : undefined}
              onClick={onPaint ? undefined : () => onSelect?.(hand)}>
              <span>{hand}</span><span>{value === null ? "–" : Math.round(value * 100)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
