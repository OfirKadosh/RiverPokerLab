import { useState } from "react";
import type { ThreeHandedLibrary } from "@river-poker-lab/core";
import { NashMatrix } from "./NashMatrix";
import { anteLabel } from "./anteLabels";

const { format: percent } = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });

export const THREE_HANDED_LABELS: Record<string, string> = {
  btnPush: "Button · open shove",
  sbPush: "Small blind · shove after the button folds",
  sbCall: "Small blind · call the button’s shove",
  bbCallSb: "Big blind · call the small blind (button folded)",
  bbCallBtn: "Big blind · call the button (small blind folded)",
  bbCallBoth: "Big blind · call vs button shove and small blind call",
};
const LABELS = THREE_HANDED_LABELS;

/** Instant three-handed ranges (equal stacks) from the precomputed library. */
export function ThreeHandedDepthView({ library }: { library: ThreeHandedLibrary }) {
  const [depth, setDepth] = useState(10);
  const [ante, setAnte] = useState("none");
  const [contextIndex, setContextIndex] = useState(0);
  const [hand, setHand] = useState("AA");
  const entry = library.entries[ante]?.[String(depth)];
  return (
    <section aria-label="Three-handed ranges by stack depth">
      <p className="field-help">Instant chip-EV equilibrium for three players with equal stacks, in big blinds. Blinds 0.5 / 1 BB.
        Precomputed on {library.samples.toLocaleString("en")} sampled deals; an approximation.</p>
      <div className="river-settings">
        <label className="field-label">Effective stack · {depth} BB
          <input type="range" min={library.depths[0]} max={library.depths[library.depths.length - 1]} value={depth}
            onChange={(e) => setDepth(Number(e.target.value))} /></label>
        <label className="field-label">Ante
          <select value={ante} onChange={(e) => setAnte(e.target.value)}>
            {library.antes.filter(({ id }) => library.entries[id]).map((option) => <option key={option.id} value={option.id}>{anteLabel(option, library.bigBlind)}</option>)}
          </select></label>
      </div>
      {entry && (
        <>
          <div className="inline-note">
            <strong>Button shoves {percent(entry.percent[0])} · Small blind {percent(entry.percent[1])} when folded to</strong>
          </div>
          <label className="field-label">Decision
            <select value={contextIndex} onChange={(e) => setContextIndex(Number(e.target.value))}>
              {library.contexts.map((id, i) => <option key={id} value={i}>{LABELS[id]} · {percent(entry.percent[i])}</option>)}
            </select>
          </label>
          <NashMatrix hands={library.hands} values={entry.frequencies[contextIndex]} selected={hand} onSelect={setHand} />
          <div className="inline-note" aria-live="polite">
            <strong>{hand} · {(() => { const v = entry.frequencies[contextIndex][library.hands.indexOf(hand)]; return v === null ? "Rarely reached" : percent(v); })()}</strong>
          </div>
        </>
      )}
    </section>
  );
}

