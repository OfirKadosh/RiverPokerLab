const ranks = [..."AKQJT98765432"];
export const startingHandMatrix = ranks.flatMap((high, i) => ranks.map((low, j) =>
  i === j ? high + low : i < j ? high + low + "s" : low + high + "o"));

/** What one starting-hand cell shows: a horizontal fill from the left, the hand name and a small caption. */
export interface HandCell {
  /** 0–1 share of the cell that is filled. */
  fill: number;
  /** Small text in the lower corner, usually the percentage. */
  caption?: string;
  /** Fill colour. Defaults to the main action colour. */
  tone?: "action" | "close";
  disabled?: boolean;
  /** Accessible description, e.g. "AKs: 82% raise". */
  description: string;
}

/**
 * The 13×13 starting-hand matrix. Each cell is filled left to right in proportion to how often the
 * action happens (green) over a grey base, so mixed strategies read at a glance.
 */
export function HandMatrix({ cell, selected, onSelect, onPaint, label }: {
  cell: (hand: string) => HandCell;
  selected?: string;
  onSelect?: (hand: string) => void;
  /** Called for every cell pressed or dragged over while the pointer is down (range editing). */
  onPaint?: (hand: string) => void;
  label: string;
}) {
  return (
    <div className="hand-matrix-scroll">
      <div className="hand-matrix" role="group" aria-label={label}
        style={onPaint ? { touchAction: "none" } : undefined}
        onPointerMove={onPaint ? (event) => {
          if (event.buttons !== 1) return;
          const hand = document.elementFromPoint(event.clientX, event.clientY)
            ?.closest("button[data-hand]")?.getAttribute("data-hand");
          if (hand) onPaint(hand);
        } : undefined}>
        {startingHandMatrix.map((hand) => {
          const { fill: rawFill, caption: rawCaption, tone = "action", disabled, description } = cell(hand);
          // A share that rounds to 0% is drawn as an empty cell with no caption.
          const fill = Math.round(Math.min(1, Math.max(0, rawFill)) * 100) / 100;
          const caption = rawCaption === "0" ? undefined : rawCaption;
          return (
            <button type="button" key={hand} data-hand={hand} data-tone={tone} data-empty={fill === 0 ? "" : undefined}
              disabled={disabled} aria-pressed={selected === undefined ? undefined : selected === hand} aria-label={description}
              className="hand-cell" style={{ "--fill": `${fill * 100}%` } as React.CSSProperties}
              onPointerDown={onPaint ? (event) => { event.preventDefault(); onPaint(hand); } : undefined}
              onClick={onPaint ? undefined : () => onSelect?.(hand)}>
              <span className="hand-name">{hand}</span>
              {caption && <span className="hand-caption">{caption}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
