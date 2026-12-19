import { useState } from "react";
import type { HeadsUpLibrary } from "@river-poker-lab/core";
import { NashMatrix } from "./NashMatrix";
import { anteLabel } from "./anteLabels";

const { format: percent } = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });
type Side = "push" | "call";

/** Instant heads-up ranges from the precomputed library: pick an effective stack and ante. */
export function HeadsUpDepthView({ library }: { library: HeadsUpLibrary }) {
  const [depth, setDepth] = useState(10);
  const [ante, setAnte] = useState("none");
  const [side, setSide] = useState<Side>("push");
  const [selected, setSelected] = useState("AA");
  const entry = library.entries[ante]?.[String(depth)];
  const min = library.depths[0], max = library.depths[library.depths.length - 1];
  return (
    <section aria-label="Heads-up ranges by stack depth">
      <p className="field-help">Instant chip-EV equilibrium for every effective stack, in big blinds. Blinds 0.5 / 1 BB.</p>
      <div className="river-settings">
        <label className="field-label">Effective stack · {depth} BB
          <input type="range" min={min} max={max} value={depth} onChange={(e) => setDepth(Number(e.target.value))} /></label>
        <label className="field-label">Ante
          <select value={ante} onChange={(e) => setAnte(e.target.value)}>
            {library.antes.filter(({ id }) => library.entries[id]).map((option) => <option key={option.id} value={option.id}>{anteLabel(option, library.bigBlind)}</option>)}
          </select></label>
      </div>
      {entry && (
        <>
          <div className="inline-note">
            <strong>Button shoves {percent(entry.pushPercent)} · Big blind calls {percent(entry.callPercent)}</strong>
          </div>
          <div role="group" aria-label="Range to display" className="river-settings">
            <button type="button" aria-pressed={side === "push"} className="secondary-button" onClick={() => setSide("push")}>Button shove</button>
            <button type="button" aria-pressed={side === "call"} className="secondary-button" onClick={() => setSide("call")}>Big blind call</button>
          </div>
          <NashMatrix hands={library.hands} values={entry[side]} selected={selected} onSelect={setSelected} />
          <div className="inline-note" aria-live="polite">
            <strong>{selected} · {(() => { const v = entry[side][library.hands.indexOf(selected)]; return v === null ? "Never reached" : `${side === "push" ? "Shove" : "Call"} ${percent(v)}`; })()}</strong>
          </div>
        </>
      )}
    </section>
  );
}


