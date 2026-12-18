import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { HeadsUpLibrary, HeadsUpNashSolution } from "@river-poker-lab/core";
import { LoadingIndicator, apiClient } from "@river-poker-lab/web-kit";
import { startingHandMatrix } from "./PushFoldSolutionView";

const { format } = new Intl.NumberFormat("en", { maximumFractionDigits: 3 });
const { format: percent } = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });
const list = (text: string) => text.trim() ? text.split(",").map((part) => part.trim() ? Number(part) : NaN) : [];

type Side = "push" | "call";

function NashMatrix({ hands, values, selected, onSelect }: {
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

function DepthLibrary() {
  const [library, setLibrary] = useState<HeadsUpLibrary>();
  const [error, setError] = useState("");
  const [depth, setDepth] = useState(10);
  const [ante, setAnte] = useState("none");
  const [side, setSide] = useState<Side>("push");
  const [selected, setSelected] = useState("AA");
  useEffect(() => {
    const controller = new AbortController();
    apiClient.getHeadsUpLibrary({ signal: controller.signal }).then(({ library: data }) => {
      if (!controller.signal.aborted) setLibrary(data);
    }).catch((caught: Error) => { if (!controller.signal.aborted) setError(caught.message); });
    return () => controller.abort();
  }, []);
  if (error) return <p role="alert" className="validation-note">{error}</p>;
  if (!library) return <LoadingIndicator label="Loading ranges…" />;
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
            {library.antes.map(({ id, ante: chips }) => <option key={id} value={id}>{chips ? `${chips / library.bigBlind} BB per player` : "No ante"}</option>)}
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


export function HeadsUpNashPanel() {
  const [view, setView] = useState<"library" | "custom">("library");
  const [stacks, setStacks] = useState(["1000", "1000"]);
  const [smallBlind, setSmallBlind] = useState("50");
  const [bigBlind, setBigBlind] = useState("100");
  const [ante, setAnte] = useState("0");
  const [payouts, setPayouts] = useState("");
  const [outside, setOutside] = useState("");
  const [solution, setSolution] = useState<HeadsUpNashSolution>();
  const [side, setSide] = useState<Side>("push");
  const [selectedHand, setSelectedHand] = useState("AA");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const controller = useRef<AbortController>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    controller.current?.abort();
    const next = new AbortController();
    controller.current = next;
    setBusy(true); setError("");
    try {
      const prizes = list(payouts);
      const { analysis } = await apiClient.solveHeadsUpNash({
        stacks: [Number(stacks[0]), Number(stacks[1])], smallBlind: Number(smallBlind),
        bigBlind: Number(bigBlind), ante: Number(ante),
        ...(prizes.length ? { payouts: prizes, outsideStacks: list(outside) } : {}),
      }, { signal: next.signal });
      if (!next.signal.aborted) setSolution(analysis);
    } catch (caught) {
      if (!next.signal.aborted) setError((caught as Error).message);
    } finally {
      if (!next.signal.aborted) setBusy(false);
    }
  }

  const index = solution ? solution.hands.indexOf(selectedHand) : -1;
  const strategy = solution?.[side];
  const frequency = strategy?.[index] ?? null;
  const unit = solution?.valuation === "chip-ev" ? "chips" : "prize units";

  return (
    <section className="sidebar-section push-fold-panel" aria-label="Heads-up push/fold Nash solver">
      <div role="group" aria-label="Mode" className="river-settings">
        <button type="button" aria-pressed={view === "library"} className="secondary-button" onClick={() => setView("library")}>Ranges by depth</button>
        <button type="button" aria-pressed={view === "custom"} className="secondary-button" onClick={() => setView("custom")}>Custom spot · ICM</button>
      </div>
      {view === "library" ? <DepthLibrary /> : <>
      <p className="field-help">Exact heads-up equilibrium: the button shoves or folds, the big blind calls or folds.
        Solved on a precomputed 169×169 equity table. Leave payouts empty for chip EV, or enter prizes (and other tables’ stacks) for ICM.</p>
      <form onSubmit={submit}>
        <div className="river-settings">
          <label className="field-label">Button / SB stack
            <input inputMode="numeric" value={stacks[0]} onChange={(e) => setStacks([e.target.value, stacks[1]])} /></label>
          <label className="field-label">Big blind stack
            <input inputMode="numeric" value={stacks[1]} onChange={(e) => setStacks([stacks[0], e.target.value])} /></label>
          <label className="field-label">Small blind
            <input inputMode="numeric" value={smallBlind} onChange={(e) => setSmallBlind(e.target.value)} /></label>
          <label className="field-label">Big blind
            <input inputMode="numeric" value={bigBlind} onChange={(e) => setBigBlind(e.target.value)} /></label>
          <label className="field-label">Ante per player
            <input inputMode="numeric" value={ante} onChange={(e) => setAnte(e.target.value)} /></label>
          <label className="field-label">Remaining prizes (optional)
            <input value={payouts} placeholder="e.g. 50, 30, 20" onChange={(e) => setPayouts(e.target.value)} /></label>
          <label className="field-label">Other tables’ stacks
            <input value={outside} placeholder="e.g. 1500, 700" onChange={(e) => setOutside(e.target.value)} /></label>
        </div>
        <button type="submit" className="primary-button" disabled={busy}>Solve</button>
      </form>
      {busy && <LoadingIndicator label="Solving the equilibrium…" />}
      {error && <p role="alert" className="validation-note">{error}</p>}
      {solution && !busy && (
        <section aria-label="Nash ranges">
          <div className="inline-note">
            <strong>Button shoves {percent(solution.pushPercent)} · Big blind calls {percent(solution.callPercent)}</strong>
            <p>{solution.valuation === "chip-ev" ? "Chip EV" : "ICM prize EV"} · {format(solution.iterations)} iterations ·
              remaining edge of a best response: {format(solution.exploitability.sb)} / {format(solution.exploitability.bb)} {unit} (button / big blind).</p>
          </div>
          <div role="group" aria-label="Range to display" className="river-settings">
            <button type="button" aria-pressed={side === "push"} className="secondary-button" onClick={() => setSide("push")}>Button shove</button>
            <button type="button" aria-pressed={side === "call"} className="secondary-button" onClick={() => setSide("call")}>Big blind call</button>
          </div>
          <NashMatrix hands={solution.hands} values={solution[side]} selected={selectedHand} onSelect={setSelectedHand} />
          <div className="inline-note" aria-live="polite">
            <strong>{selectedHand} · {frequency === null ? "Never reached" : `${side === "push" ? "Shove" : "Call"} ${percent(frequency)}`}</strong>
            {side === "push"
              ? <p>Shove {format(solution.pushEv[index])} vs fold {format(solution.foldEv)} {unit}</p>
              : <p>Call {solution.callEv[index] === null ? "–" : format(solution.callEv[index]!)} vs fold {format(solution.callFoldEv)} {unit}</p>}
          </div>
        </section>
      )}
      </>}
    </section>
  );
}
