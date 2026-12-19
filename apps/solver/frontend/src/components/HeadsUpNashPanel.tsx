import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { HeadsUpLibrary, HeadsUpNashSolution } from "@river-poker-lab/core";
import { LoadingIndicator, apiClient } from "@river-poker-lab/web-kit";
import { ANTE_MODES, anteFields, anteLabel } from "./anteLabels";
import type { AnteMode } from "./anteLabels";
import { NashMatrix } from "./NashMatrix";
import { ThreeHandedLibraryView, ThreeHandedPanel } from "./ThreeHandedPanel";

const { format } = new Intl.NumberFormat("en", { maximumFractionDigits: 3 });
const { format: percent } = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });
const list = (text: string) => text.trim() ? text.split(",").map((part) => part.trim() ? Number(part) : NaN) : [];

type Side = "push" | "call";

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


export function HeadsUpNashPanel() {
  const [view, setView] = useState<"library" | "custom">("library");
  const [players, setPlayers] = useState<"two" | "three">("two");
  const [stacks, setStacks] = useState(["1000", "1000"]);
  const [smallBlind, setSmallBlind] = useState("50");
  const [bigBlind, setBigBlind] = useState("100");
  const [ante, setAnte] = useState("0");
  const [anteMode, setAnteMode] = useState<AnteMode>("none");
  const [payouts, setPayouts] = useState("");
  const [outside, setOutside] = useState("");
  const [bounties, setBounties] = useState("");
  const [cashShare, setCashShare] = useState("0.5");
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
        bigBlind: Number(bigBlind), ...anteFields(anteMode, Number(ante)),
        ...(prizes.length ? { payouts: prizes, outsideStacks: list(outside) } : {}),
        ...(list(bounties).length ? { bounties: list(bounties), bountyCashShare: Number(cashShare) } : {}),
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
      <div role="group" aria-label="Players" className="river-settings">
        <button type="button" aria-pressed={players === "two"} className="secondary-button" onClick={() => setPlayers("two")}>Heads-up</button>
        <button type="button" aria-pressed={players === "three"} className="secondary-button" onClick={() => setPlayers("three")}>3-handed</button>
      </div>
      <div role="group" aria-label="Mode" className="river-settings">
        <button type="button" aria-pressed={view === "library"} className="secondary-button" onClick={() => setView("library")}>Ranges by depth</button>
        <button type="button" aria-pressed={view === "custom"} className="secondary-button" onClick={() => setView("custom")}>Custom spot · ICM</button>
      </div>
      {players === "three" ? (view === "library" ? <ThreeHandedLibraryView /> : <ThreeHandedPanel />) : view === "library" ? <DepthLibrary /> : <>
      <p className="field-help">Exact heads-up equilibrium: the button shoves or folds, the big blind calls or folds.
        Solved on a precomputed 169×169 equity table. Leave payouts empty for chip EV, or enter prizes (and other tables’ stacks) for ICM. Add bounties for a knockout tournament: a bounty is worth its cash share now plus a chip-proportional claim on the bounties still in play, so it only changes decisions while other players remain.</p>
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
          <label className="field-label">Ante type
            <select value={anteMode} onChange={(e) => {
              const mode = e.target.value as AnteMode;
              setAnteMode(mode);
              if (mode === "bb") setAnte(bigBlind);
            }}>
              {ANTE_MODES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select></label>
          {anteMode !== "none" && <label className="field-label">{anteMode === "bb" ? "Big blind ante (chips)" : "Ante per player (chips)"}
            <input inputMode="numeric" value={ante} onChange={(e) => setAnte(e.target.value)} /></label>}
          <label className="field-label">Remaining prizes (optional)
            <input value={payouts} placeholder="e.g. 50, 30, 20" onChange={(e) => setPayouts(e.target.value)} /></label>
          <label className="field-label">Other tables’ stacks
            <input value={outside} placeholder="e.g. 1500, 700" onChange={(e) => setOutside(e.target.value)} /></label>
          <label className="field-label">Bounties (optional, needs prizes)
            <input value={bounties} placeholder="one per player, then other tables" onChange={(e) => setBounties(e.target.value)} /></label>
          {bounties.trim() && <label className="field-label">Paid in cash on a knockout
            <select value={cashShare} onChange={(e) => setCashShare(e.target.value)}>
              <option value="0.5">50% (progressive knockout)</option>
              <option value="1">100% (regular knockout)</option>
            </select></label>}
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
