import { useCallback, useEffect, useRef, useState } from "react";
import { signedValueClass } from "@river-poker-lab/web-kit";
import { AchievementCelebration, PracticeAchievements } from "./PracticeAchievements";
import { apiClient } from "@river-poker-lab/web-kit";
import { Card } from "./Card";
import { LoadingIndicator } from "@river-poker-lab/web-kit";

type Mode = "cash" | "tournament";
type Action = "fold" | "call";
type Spot = {
  id: string;
  mode: Mode;
  board: string[];
  hand: string[];
  pot: number;
  toCall: number;
  range?: { cards: string[]; percent: number }[];
  rangeText?: string;
  rangeAction?: string;
  actionRangeText?: string;
  source?: "guided" | "guided-followup" | "saved" | "saved-variation";
  actions: Action[];
  fieldStacks?: number[];
  payouts?: number[];
};
type Result = {
  selected: Action;
  correct: boolean;
  accepted: Action[];
  tolerance: number;
  actions: ActionValues[];
  originalActions?: ActionValues[];
};

type ActionValues = { type: Action; chipEv: number; prizeEv?: number };

type Progress = {
  answered: number;
  correct: number;
  correctStreak: number;
  bestCorrectStreak: number;
  dayStreak: number;
  bestDayStreak: number;
  zone: string | null;
  milestones: string[];
};

const labels = { fold: "Fold", call: "Call" };
const format = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });
const displayedValue = (value: number) => Math.abs(value) < 0.005 ? 0 : value;
const number = (value: number) => format.format(displayedValue(value));
function DecisionValue({ value }: { value: number }) {
  const shown = displayedValue(value);
  return <strong className={signedValueClass(shown)}>{shown > 0 ? "+" : ""}{number(shown)}</strong>;
}

function PracticeExplanation({ spot, result }: { spot: Spot; result: Result }) {
  const fold = result.actions.find(action => action.type === "fold")!;
  const call = result.actions.find(action => action.type === "call")!;
  const tournament = spot.mode === "tournament";
  const prizeGap = (call.prizeEv ?? 0) - (fold.prizeEv ?? 0);
  const chipGap = call.chipEv - fold.chipEv;
  const gap = tournament ? prizeGap : chipGap;
  const metric = tournament ? "prize units" : "chips";
  const guided = spot.source === "guided" || spot.source === "guided-followup";
  return <div>
    <h3>Why this decision?</h3>
    {guided && <p>Calling costs {number(spot.toCall)} chips. The final pot would be {number(spot.pot + spot.toCall)} chips.
      You need {number(100 * spot.toCall / (spot.pot + spot.toCall))}% equity to break even.
      Against the shown range you have {number(100 * (call.chipEv + spot.toCall) / (spot.pot + spot.toCall))}%.</p>}
    {!guided && <p>The call costs {number(spot.toCall)} chips. With the shown holdings, calling returns an estimated {number(call.chipEv + spot.toCall)} chips from the pot on average.</p>}
    <p>{result.accepted.length === 2
      ? `The two actions are within ${number(result.tolerance)} ${metric} in expected value.`
      : `${gap > 0 ? "Call" : "Fold"} gains ${number(Math.abs(gap))} ${metric} in expected value over ${gap > 0 ? "folding" : "calling"}.`}</p>
    {tournament && <p>ICM values the remaining stacks using the payout structure. {chipGap > 0 && prizeGap < 0
      ? "Here, the call gains chips but loses expected prize value."
      : "Use the prize EV above to compare the tournament decisions."}</p>}
    {spot.source === "guided-followup" && <p>The pot, call size and cards stayed the same. The opponent shoved more often with the weaker pair, which made the call profitable in this example.</p>}
  </div>;
}

function VariationComparison({ result }: { result: Result }) {
  if (!result.originalActions) return null;
  function gap(actions: ActionValues[], key: "chipEv" | "prizeEv") {
    const call = actions.find(action => action.type === "call")?.[key];
    const fold = actions.find(action => action.type === "fold")?.[key];
    return call === undefined || fold === undefined ? undefined : call - fold;
  }
  return <div>
    <h3>Original vs. new range</h3>
    <p>Positive values favor calling. Negative values favor folding.</p>
    <div className="river-outcome-wrap"><table className="river-outcome">
      <thead><tr><th scope="col">Call EV minus Fold EV</th><th scope="col">Original</th><th scope="col">New range</th></tr></thead>
      <tbody>{(["chipEv", "prizeEv"] as const).map(key => {
        const before = gap(result.originalActions!, key);
        const after = gap(result.actions, key);
        return before === undefined || after === undefined ? null : <tr key={key}>
          <th scope="row">{key === "chipEv" ? "Chips" : "Prize units"}</th>
          <td><DecisionValue value={before} /></td><td><DecisionValue value={after} /></td>
        </tr>;
      })}</tbody>
    </table></div>
  </div>;
}

export function PracticePanel({ savedSpotId }: { savedSpotId?: string }) {
  const [mode, setMode] = useState<Mode>("cash");
  const [spot, setSpot] = useState<Spot>();
  const [result, setResult] = useState<Result>();
  const [busy, setBusy] = useState(false);
  const [replacementRange, setReplacementRange] = useState("");
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<Progress>();
  const [unlocked, setUnlocked] = useState<string[]>([]);
  const [progressError, setProgressError] = useState(false);
  const pending = useRef<AbortController>();
  useEffect(() => {
    const controller = new AbortController();
    apiClient.request("/practice/progress", { signal: controller.signal }).then(
      (data) => { if (!controller.signal.aborted) setProgress((current) => current ?? data.progress as Progress); },
      () => { if (!controller.signal.aborted) setProgressError(true); },
    );
    return () => {
      controller.abort();
      pending.current?.abort();
      pending.current = undefined;
    };
  }, []);

  const request = useCallback(async (path: string, body: object, receive: (data: Record<string, unknown>) => void) => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError("");
    try {
      const data = await apiClient.request(path, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: controller.signal,
      });
      if (!controller.signal.aborted) receive(data);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Practice is temporarily unavailable.");
    } finally {
      if (pending.current === controller) {
        pending.current = undefined;
        setBusy(false);
      }
    }
  }, []);

  function receiveSpot(data: Record<string, unknown>) {
    setSpot(data.spot as Spot);
    setResult(undefined);
    setReplacementRange("");
  }

  function newSpot(source?: Spot["source"]) {
    void request("/practice/spots", { mode, source,
      ...(source === "saved" ? { savedSpotId } : {}),
      ...(source === "guided-followup" ? { previousId: spot?.id } : {}),
    }, receiveSpot);
  }

  useEffect(() => {
    if (savedSpotId) void request("/practice/spots", { source: "saved", savedSpotId }, receiveSpot);
  }, [request, savedSpotId]);

  function answer(action: Action) {
    if (!spot || result) return;
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    void request(`/practice/spots/${spot.id}/answer`, { action, timeZone }, (data) => {
      setResult(data.result as Result);
      setProgress(data.progress as Progress);
      setUnlocked((data.unlockedMilestones as string[] | undefined) ?? []);
      setProgressError(false);
    });
  }

  const foldPrizeEv = result?.actions.find((action) => action.type === "fold")?.prizeEv;

  return (
    <>
      <section className="sidebar-section">
        <div className="section-heading"><h2>River practice</h2></div>
        <p className="field-help">Heads-up Hold'em. Practice calling or folding when a river wager closes the action.</p>
        <label className="field-label">
          Game mode
          <select value={mode} disabled={busy} onChange={(event) => {
            setMode(event.target.value as Mode);
            setSpot(undefined);
            setResult(undefined);
            setError("");
          }}>
            <option value="cash">Cash</option>
            <option value="tournament">Tournament · ICM</option>
          </select>
        </label>
        <button type="button" className="primary-button" disabled={busy} onClick={() => newSpot()}>New spot</button>
        <button type="button" className="secondary-button" disabled={busy} onClick={() => newSpot("guided")}>Start guided lesson</button>
        {savedSpotId && error && <button type="button" className="secondary-button" disabled={busy} onClick={() => newSpot("saved")}>Retry saved hand</button>}
        {busy && <LoadingIndicator label="Loading practice…" />}
        {error && <p role="alert" className="validation-note">{error}</p>}
      </section>
      {spot && <section className="sidebar-section">
        <h2>{spot.source === "saved-variation" ? "What if the opponent’s range changes?" : spot.source === "saved" ? "Practice a saved hand" : spot.source === "guided" ? "Guided lesson · Pot odds" :
          spot.source === "guided-followup" ? "Try it again · One change" : "Fold or call?"}</h2>
        {spot.source === "guided" && !result && <p>Tip: Compare your chance of winning against this range with the fraction of the final pot that the call costs.</p>}
        {spot.source === "guided-followup" && <p>The opponent now shoves the weaker pair more often. Would you change your decision?</p>}
        <p className="field-help">Pot after the shove: {spot.pot} chips · To call: {spot.toCall} chips</p>
        <h3>Board</h3>
        <div className="river-board">{spot.board.map((card) => <Card key={card} value={card} small />)}</div>
        <h3>Your hand</h3>
        <div className="river-board">{spot.hand.map((card) => <Card key={card} value={card} small />)}</div>
        <p className="field-help">Opponent's assumed holdings</p>
        <ul>{spot.range?.map(({ cards, percent }) => <li key={cards.join("")}>{cards.join(" ")} · {percent}%</li>)}</ul>
        {spot.rangeText && <p>{spot.rangeText}{spot.actionRangeText && <> · {spot.rangeAction} weights {spot.actionRangeText}</>}</p>}
        {spot.mode === "tournament" && (
          <p className="field-help">
            Hand-start stacks (you, opponent, other players): {spot.fieldStacks?.join(" / ")} chips.
            Remaining prizes: {spot.payouts?.join(" / ")} prize units.
          </p>
        )}
        <div className="river-actions">
          {spot.actions.map((action) => (
            <button key={action} type="button" className="secondary-button"
              disabled={busy || !!result} onClick={() => answer(action)}>{labels[action]}</button>
          ))}
        </div>
        {result && <div className="inline-note" role="status">
          <strong>{result.correct ? "Accepted" : "Review this decision"} · You chose {labels[result.selected]}</strong>
          <p>Best within {number(result.tolerance)} {spot.mode === "cash" ? "chips" : "prize units"}: {result.accepted.map((action) => labels[action]).join(" or ")}.</p>
          <ul>{result.actions.map(({ type, chipEv, prizeEv }) => (
            <li key={type}>
              {labels[type]}: <DecisionValue value={chipEv} /> chip EV
              {prizeEv !== undefined && foldPrizeEv !== undefined && (
                <> · {number(prizeEv)} prize EV (<DecisionValue value={prizeEv - foldPrizeEv} /> vs folding)</>
              )}
            </li>
          ))}</ul>
          <PracticeExplanation spot={spot} result={result} />
          <VariationComparison result={result} />
          {spot.source === "guided" && <button type="button" className="primary-button" disabled={busy}
            onClick={() => newSpot("guided-followup")}>Try the variation</button>}
        </div>}
        {result && (spot.source === "saved" || spot.source === "saved-variation") && <form onSubmit={event => {
          event.preventDefault();
          if (!replacementRange.trim()) return;
          void request("/practice/spots", { source: "saved-variation", previousId: spot.id, range: replacementRange }, receiveSpot);
        }}>
          <h3>What if the opponent’s range changes?</h3>
          <p className="field-help">Enter the full replacement shoving range. Board, pot, stacks and payouts carry over from the saved hand.</p>
          <label className="field-label">New opponent range
            <textarea required maxLength={2000} rows={2} disabled={busy} value={replacementRange}
              placeholder="QQ+, AhKh@50%" onChange={event => setReplacementRange(event.target.value)} />
          </label>
          <button type="submit" className="secondary-button" disabled={busy || !replacementRange.trim()}>Practice new range</button>
        </form>}
      </section>}
      <section className="sidebar-section" aria-label="Practice progress">
        <h2>Practice progress</h2>
        {progress ? <>
          <div className="icm-results" aria-live="polite">
            <div className="icm-result">
              <h3>Answers</h3>
              <dl>
                <div><dt>Correct / answered</dt><dd>{progress.correct} / {progress.answered}</dd></div>
                <div><dt>Correct in a row</dt><dd>{progress.correctStreak}</dd></div>
                <div><dt>Best correct streak</dt><dd>{progress.bestCorrectStreak}</dd></div>
              </dl>
            </div>
            <div className="icm-result">
              <h3>Practice days</h3>
              <dl>
                <div><dt>Current day streak</dt><dd>{progress.dayStreak}</dd></div>
                <div><dt>Best day streak</dt><dd>{progress.bestDayStreak}</dd></div>
                <div><dt>Time zone</dt><dd>{progress.zone || "Set with your first answer"}</dd></div>
              </dl>
            </div>
          </div>
          <h3>Achievements</h3>
          <PracticeAchievements earned={progress.milestones} />
        </> : progressError ? <p className="field-help">Practice progress is temporarily unavailable.</p>
          : <LoadingIndicator label="Loading progress…" />}
      </section>
      {unlocked.length > 0 && <AchievementCelebration milestones={unlocked} onDismiss={() => setUnlocked([])} />}
    </>
  );
}
