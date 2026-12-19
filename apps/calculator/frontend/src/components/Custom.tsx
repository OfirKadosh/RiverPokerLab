import { useRef, useState } from "react";
import type { FormEvent } from "react";
import type { HeadsUpNashSolution } from "@river-poker-lab/core";
import { ANTE_MODES, LoadingIndicator, NashMatrix, anteFields } from "@river-poker-lab/web-kit";
import type { AnteMode } from "@river-poker-lab/web-kit";
import { checkList, parseNumbers } from "../lib/numbers";
import { solveInBrowser } from "../lib/solveInBrowser";

const { format } = new Intl.NumberFormat("en", { maximumFractionDigits: 3 });
const { format: percent } = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });
type Side = "push" | "call";

/** Heads-up spot with any stacks, blinds, ante, ICM prizes and bounties, solved in the browser. */
export function Custom() {
  const [stacks, setStacks] = useState(["1000", "1000"]);
  const [smallBlind, setSmallBlind] = useState("50");
  const [bigBlind, setBigBlind] = useState("100");
  const [anteMode, setAnteMode] = useState<AnteMode>("none");
  const [ante, setAnte] = useState("0");
  const [payouts, setPayouts] = useState("");
  const [outside, setOutside] = useState("");
  const [bounties, setBounties] = useState("");
  const [cashShare, setCashShare] = useState("0.5");
  const [solution, setSolution] = useState<HeadsUpNashSolution>();
  const [side, setSide] = useState<Side>("push");
  const [selected, setSelected] = useState("AA");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = useRef(0);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const mine = ++run.current;
    const prizes = parseNumbers(payouts), others = parseNumbers(outside), bounty = parseNumbers(bounties);
    const problem = (payouts.trim() && checkList(prizes, "prizes", { max: 9 })) || (outside.trim() && checkList(others, "other stacks", { max: 7 })) ||
      (bounties.trim() && (checkList(bounty, "bounties", { max: 9 }) || (!payouts.trim() ? "Bounties need prizes (use 100 for a chip-like value)." : "")));
    if (problem) { setError(problem); return; }
    setBusy(true); setError("");
    try {
      const solved = await solveInBrowser<HeadsUpNashSolution>({
        stacks: [Number(stacks[0]), Number(stacks[1])], smallBlind: Number(smallBlind), bigBlind: Number(bigBlind),
        ...anteFields(anteMode, Number(ante)),
        ...(prizes.length ? { payouts: prizes, outsideStacks: others } : {}),
        ...(bounty.length ? { bounties: bounty, bountyCashShare: Number(cashShare) } : {}),
      });
      if (mine === run.current) setSolution(solved);
    } catch (caught) {
      if (mine === run.current) setError((caught as Error).message);
    } finally {
      if (mine === run.current) setBusy(false);
    }
  }

  const index = solution ? solution.hands.indexOf(selected) : -1;
  const frequency = solution?.[side][index] ?? null;
  const unit = solution?.valuation === "chip-ev" ? "chips" : "prize units";
  return (
    <section aria-label="Custom heads-up spot">
      <p className="field-help">Exact heads-up equilibrium for your own spot. Leave prizes empty for chip EV, or add prizes (and other tables’ stacks) for ICM. Add bounties for a knockout tournament.</p>
      <form onSubmit={submit}>
        <div className="river-settings">
          <label className="field-label">Button / SB stack<input inputMode="numeric" value={stacks[0]} onChange={(e) => setStacks([e.target.value, stacks[1]])} /></label>
          <label className="field-label">Big blind stack<input inputMode="numeric" value={stacks[1]} onChange={(e) => setStacks([stacks[0], e.target.value])} /></label>
          <label className="field-label">Small blind<input inputMode="numeric" value={smallBlind} onChange={(e) => setSmallBlind(e.target.value)} /></label>
          <label className="field-label">Big blind<input inputMode="numeric" value={bigBlind} onChange={(e) => setBigBlind(e.target.value)} /></label>
          <label className="field-label">Ante type
            <select value={anteMode} onChange={(e) => { const mode = e.target.value as AnteMode; setAnteMode(mode); if (mode === "bb") setAnte(bigBlind); }}>
              {ANTE_MODES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select></label>
          {anteMode !== "none" && <label className="field-label">{anteMode === "bb" ? "Big blind ante (chips)" : "Ante per player (chips)"}
            <input inputMode="numeric" value={ante} onChange={(e) => setAnte(e.target.value)} /></label>}
          <label className="field-label">Remaining prizes (optional)<input value={payouts} placeholder="e.g. 50, 30, 20" onChange={(e) => setPayouts(e.target.value)} /></label>
          <label className="field-label">Other tables’ stacks<input value={outside} placeholder="e.g. 1500, 700" onChange={(e) => setOutside(e.target.value)} /></label>
          <label className="field-label">Bounties (optional, needs prizes)<input value={bounties} placeholder="one per player, then other tables" onChange={(e) => setBounties(e.target.value)} /></label>
          {bounties.trim() && <label className="field-label">Paid in cash on a knockout
            <select value={cashShare} onChange={(e) => setCashShare(e.target.value)}>
              <option value="0.5">50% (progressive knockout)</option><option value="1">100% (regular knockout)</option>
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
            <p>{solution.valuation === "chip-ev" ? "Chip EV" : "ICM prize EV"} · {format(solution.iterations)} iterations</p>
          </div>
          <div role="group" aria-label="Range to display" className="river-settings">
            <button type="button" aria-pressed={side === "push"} className="secondary-button" onClick={() => setSide("push")}>Button shove</button>
            <button type="button" aria-pressed={side === "call"} className="secondary-button" onClick={() => setSide("call")}>Big blind call</button>
          </div>
          <NashMatrix hands={solution.hands} values={solution[side]} selected={selected} onSelect={setSelected} />
          <div className="inline-note" aria-live="polite">
            <strong>{selected} · {frequency === null ? "Never reached" : `${side === "push" ? "Shove" : "Call"} ${percent(frequency)}`}</strong>
            {side === "push"
              ? <p>Shove {format(solution.pushEv[index])} vs fold {format(solution.foldEv)} {unit}</p>
              : <p>Call {solution.callEv[index] === null ? "–" : format(solution.callEv[index]!)} vs fold {format(solution.callFoldEv)} {unit}</p>}
          </div>
        </section>
      )}
    </section>
  );
}
