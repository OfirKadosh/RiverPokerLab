import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { ThreeHandedLibrary, ThreeHandedSolution } from "@river-poker-lab/core";
import { LoadingIndicator, apiClient } from "@river-poker-lab/web-kit";
import { ANTE_MODES, anteFields, anteLabel } from "./anteLabels";
import type { AnteMode } from "./anteLabels";
import { NashMatrix } from "./NashMatrix";

const { format: percent } = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });
const { format } = new Intl.NumberFormat("en", { maximumFractionDigits: 3 });
const list = (text: string) => text.trim() ? text.split(",").map((part) => part.trim() ? Number(part) : NaN) : [];

const LABELS: Record<string, string> = {
  btnPush: "Button · open shove",
  sbPush: "Small blind · shove after the button folds",
  sbCall: "Small blind · call the button’s shove",
  bbCallSb: "Big blind · call the small blind (button folded)",
  bbCallBtn: "Big blind · call the button (small blind folded)",
  bbCallBoth: "Big blind · call vs button shove and small blind call",
};

export function ThreeHandedLibraryView() {
  const [library, setLibrary] = useState<ThreeHandedLibrary>();
  const [error, setError] = useState("");
  const [depth, setDepth] = useState(10);
  const [ante, setAnte] = useState("none");
  const [contextIndex, setContextIndex] = useState(0);
  const [hand, setHand] = useState("AA");
  useEffect(() => {
    const controller = new AbortController();
    apiClient.getThreeHandedLibrary({ signal: controller.signal }).then(({ library: data }) => {
      if (!controller.signal.aborted) setLibrary(data);
    }).catch((caught: Error) => { if (!controller.signal.aborted) setError(caught.message); });
    return () => controller.abort();
  }, []);
  if (error) return <p role="alert" className="validation-note">{error}</p>;
  if (!library) return <LoadingIndicator label="Loading ranges…" />;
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

export function ThreeHandedPanel() {
  const [stacks, setStacks] = useState(["1000", "1000", "1000"]);
  const [smallBlind, setSmallBlind] = useState("50");
  const [bigBlind, setBigBlind] = useState("100");
  const [ante, setAnte] = useState("0");
  const [anteMode, setAnteMode] = useState<AnteMode>("none");
  const [payouts, setPayouts] = useState("");
  const [outside, setOutside] = useState("");
  const [bounties, setBounties] = useState("");
  const [cashShare, setCashShare] = useState("0.5");
  const [solution, setSolution] = useState<ThreeHandedSolution>();
  const [contextId, setContextId] = useState("btnPush");
  const [hand, setHand] = useState("AA");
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
      const { analysis } = await apiClient.solveThreeHanded({
        stacks: [Number(stacks[0]), Number(stacks[1]), Number(stacks[2])],
        smallBlind: Number(smallBlind), bigBlind: Number(bigBlind), ...anteFields(anteMode, Number(ante)),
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

  const context = solution?.contexts.find(({ id }) => id === contextId) ?? solution?.contexts[0];
  const value = context && solution ? context.frequencies[solution.hands.indexOf(hand)] : null;
  const unit = solution?.valuation === "chip-ev" ? "chips" : "prize units";
  const setStack = (index: number, text: string) => setStacks(stacks.map((s, i) => i === index ? text : s));

  return (
    <section aria-label="Three-handed push/fold solver">
      <p className="field-help">Button, small blind and big blind, shove or fold. Solved on a fixed sample of deals with every side pot,
        in chip EV (leave prizes empty) or ICM prizes, optionally with knockout bounties (a bounty is worth its cash share now plus a chip-proportional claim on the bounties still in play). This is an approximation: the ranges are stable but individual borderline hands can move slightly.</p>
      <form onSubmit={submit}>
        <div className="river-settings">
          <label className="field-label">Button stack<input inputMode="numeric" value={stacks[0]} onChange={(e) => setStack(0, e.target.value)} /></label>
          <label className="field-label">Small blind stack<input inputMode="numeric" value={stacks[1]} onChange={(e) => setStack(1, e.target.value)} /></label>
          <label className="field-label">Big blind stack<input inputMode="numeric" value={stacks[2]} onChange={(e) => setStack(2, e.target.value)} /></label>
          <label className="field-label">Small blind<input inputMode="numeric" value={smallBlind} onChange={(e) => setSmallBlind(e.target.value)} /></label>
          <label className="field-label">Big blind<input inputMode="numeric" value={bigBlind} onChange={(e) => setBigBlind(e.target.value)} /></label>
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
          <label className="field-label">Remaining prizes (optional)<input value={payouts} placeholder="e.g. 50, 30" onChange={(e) => setPayouts(e.target.value)} /></label>
          <label className="field-label">Other tables’ stacks<input value={outside} placeholder="e.g. 1500, 700" onChange={(e) => setOutside(e.target.value)} /></label>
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
      {busy && <LoadingIndicator label="Solving the three-handed equilibrium… this takes several seconds" />}
      {error && <p role="alert" className="validation-note">{error}</p>}
      {solution && context && !busy && (
        <section aria-label="Three-handed ranges">
          <div className="inline-note">
            <strong>Button shoves {percent(solution.contexts[0].percent)} · Small blind {percent(solution.contexts[1].percent)} when folded to</strong>
            <p>{solution.valuation === "chip-ev" ? "Chip EV" : "ICM prize EV"} · {format(solution.samples)} sampled deals · {solution.iterations} iterations ·
              remaining edge of a best response: {format(solution.exploitability.button)} / {format(solution.exploitability.smallBlind)} / {format(solution.exploitability.bigBlind)} {unit} (button / small blind / big blind).</p>
          </div>
          <label className="field-label">Decision
            <select value={context.id} onChange={(e) => setContextId(e.target.value)}>
              {solution.contexts.map(({ id, percent: p }) => <option key={id} value={id}>{LABELS[id]} · {percent(p)}</option>)}
            </select>
          </label>
          <NashMatrix hands={solution.hands} values={context.frequencies} selected={hand} onSelect={setHand} />
          <div className="inline-note" aria-live="polite">
            <strong>{hand} · {value === null ? "Rarely reached" : percent(value)}</strong>
          </div>
        </section>
      )}
    </section>
  );
}
