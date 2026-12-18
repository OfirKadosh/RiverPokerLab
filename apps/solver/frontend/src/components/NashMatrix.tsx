import { startingHandMatrix } from "./PushFoldSolutionView";

const { format: percent } = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });

export function NashMatrix({ hands, values, selected, onSelect }: {
  hands: string[]; values: (number | null)[]; selected: string; onSelect: (hand: string) => void;
}) {
  return (
    <div className="push-fold-matrix-scroll">
      <div className="push-fold-matrix push-fold-solved-matrix" role="group" aria-label="Equilibrium hand matrix">
        {startingHandMatrix.map((hand) => {
          const value = values[hands.indexOf(hand)];
          return (
            <button type="button" key={hand} aria-pressed={selected === hand}
              aria-label={`${hand}: ${value === null ? "never reached" : percent(value)}`}
              className={value === null ? "unsampled" : value >= 0.5 ? "value-positive" : undefined}
              onClick={() => onSelect(hand)}>
              <span>{hand}</span><span>{value === null ? "–" : Math.round(value * 100)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
