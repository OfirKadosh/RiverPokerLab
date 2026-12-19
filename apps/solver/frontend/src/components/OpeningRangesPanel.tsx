import { useEffect, useMemo, useState } from "react";
import { formatRangeNotation, parseRangeNotation } from "@river-poker-lab/core";
import type { RangeBook, RangeHands } from "@river-poker-lab/core";
import { LoadingIndicator, apiClient } from "@river-poker-lab/web-kit";
import { NashMatrix } from "@river-poker-lab/web-kit";
import { startingHandMatrix } from "./PushFoldSolutionView";

const { format: percent } = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });
const HANDS = startingHandMatrix;
const comboCount = (hand: string) => hand.length === 2 ? 6 : hand.endsWith("s") ? 4 : 12;
const share = (range: RangeHands) =>
  Object.entries(range).reduce((sum, [hand, value]) => sum + comboCount(hand) * value, 0) / 1326;
const same = (a: RangeHands, b: RangeHands) =>
  HANDS.every((hand) => (a[hand] ?? 0) === (b[hand] ?? 0));
const BRUSHES = [
  { label: "Raise", value: 1 },
  { label: "Raise 75%", value: 0.75 },
  { label: "Raise 50%", value: 0.5 },
  { label: "Raise 25%", value: 0.25 },
  { label: "Fold", value: 0 },
];

const STACKS = [100, 50, 40, 30, 25, 20, 15, 12, 10];
/** Ranges for 100 BB keep their original id; other depths are stored as "<position>-<stack>". */
const slotFor = (position: string, stack: number) => stack === 100 ? position : `${position}-${stack}`;

export function OpeningRangesPanel() {
  const [book, setBook] = useState<RangeBook>();
  const [error, setError] = useState("");
  const [size, setSize] = useState("6max");
  const [position, setPosition] = useState("btn");
  const [stack, setStack] = useState(100);
  const slot = (pos: string) => slotFor(pos, stack);
  const [drafts, setDrafts] = useState<Record<string, RangeHands>>({});
  const [brush, setBrush] = useState(1);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [view, setView] = useState<"edit" | "drill">("edit");

  useEffect(() => {
    const controller = new AbortController();
    apiClient.getRangeBook({ signal: controller.signal }).then(({ defaults, custom }) => {
      if (!controller.signal.aborted) setBook({ defaults, custom });
    }).catch((caught: Error) => { if (!controller.signal.aborted) setError(caught.message); });
    return () => controller.abort();
  }, []);

  const table = book?.defaults[size];
  const key = `${size}/${slot(position)}`;
  const standard = (sz: string, pos: string) => book?.defaults[sz]?.ranges[pos] ?? {};
  const stored = (sz: string, pos: string) => book?.custom[sz]?.[slot(pos)] ?? standard(sz, pos);
  const isCustom = (sz: string, pos: string) => book?.custom[sz]?.[slot(pos)] !== undefined;
  const working = drafts[key] ?? (book ? stored(size, position) : {});
  const dirty = book ? !same(working, stored(size, position)) : false;
  const values = useMemo(() => HANDS.map((hand) => working[hand] ?? 0), [working]);

  if (error) return <p role="alert" className="validation-note">{error}</p>;
  if (!book || !table) return <LoadingIndicator label="Loading your ranges…" />;

  const edit = (next: RangeHands) => setDrafts((current) => ({ ...current, [key]: next }));
  const paint = (hand: string) => {
    if ((working[hand] ?? 0) === brush) return;
    const next = { ...working };
    if (brush === 0) delete next[hand]; else next[hand] = brush;
    edit(next);
  };
  const discard = () => setDrafts(({ [key]: _removed, ...rest }) => rest);

  async function save() {
    setBusy(true); setNotice("");
    try {
      const { hands } = await apiClient.saveRange(size, slot(position), working);
      setBook((current) => current && ({ ...current, custom: { ...current.custom, [size]: { ...current.custom[size], [slot(position)]: hands } } }));
      discard();
      setNotice("Saved. This range is now yours and will be used in drills.");
    } catch (caught) {
      setNotice((caught as Error).message);
    } finally { setBusy(false); }
  }
  async function resetToStandard() {
    setBusy(true); setNotice("");
    try {
      if (isCustom(size, position)) await apiClient.resetRange(size, slot(position));
      setBook((current) => {
        if (!current) return current;
        const { [slot(position)]: _gone, ...rest } = current.custom[size] ?? {};
        return { ...current, custom: { ...current.custom, [size]: rest } };
      });
      discard();
      setNotice("Back to the standard range.");
    } catch (caught) {
      setNotice((caught as Error).message);
    } finally { setBusy(false); }
  }

  const positionLabel = table.positions.find(({ id }) => id === position)?.label ?? position;
  const diff = HANDS.filter((hand) => (working[hand] ?? 0) !== (standard(size, position)[hand] ?? 0)).length;

  return (
    <section className="sidebar-section push-fold-panel" aria-label="Opening ranges">
      <p className="field-help">Raise-first-in ranges when the action folds to you, for each stack depth. The standard ranges are 100 BB
        baselines, not solver output, and are shown at every depth until you paint and save your own version for it. Then drill it.</p>
      <div role="group" aria-label="Mode" className="chip-row">
        <button type="button" aria-pressed={view === "edit"} className="secondary-button" onClick={() => setView("edit")}>Ranges</button>
        <button type="button" aria-pressed={view === "drill"} className="secondary-button" onClick={() => setView("drill")}>Drill</button>
      </div>
      <div className="river-settings">
        <label className="field-label">Table
          <select value={size} onChange={(e) => {
            const next = e.target.value;
            setSize(next);
            if (!book.defaults[next].positions.some(({ id }) => id === position)) setPosition(book.defaults[next].positions[0].id);
          }}>
            {Object.entries(book.defaults).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}
          </select></label>
      </div>
      <div role="group" aria-label="Stack size (big blinds)" className="chip-row">
        {STACKS.map((bb) => (
          <button type="button" key={bb} aria-pressed={stack === bb} className="secondary-button"
            onClick={() => { setStack(bb); setNotice(""); }}>{bb} BB</button>
        ))}
      </div>
      <div role="group" aria-label="Position" className="chip-row">
        {table.positions.map(({ id, label }) => (
          <button type="button" key={id} aria-pressed={position === id} className="secondary-button"
            onClick={() => { setPosition(id); setNotice(""); }}>
            {label}{isCustom(size, id) ? " ★" : ""}{drafts[`${size}/${slot(id)}`] && !same(drafts[`${size}/${slot(id)}`], stored(size, id)) ? " •" : ""}
          </button>
        ))}
      </div>
      {view === "drill" ? <Drill book={book} size={size} position={position} stack={stack} drafts={drafts} /> : (
        <>
          <div className="inline-note">
            <strong>{table.label} · {positionLabel} · {stack} BB: raise {percent(share(working))} of hands</strong>
            <p>{isCustom(size, position) ? "★ Your saved range" : stack === 100 ? "Standard range" : "Standard 100 BB range (not yet adjusted for this depth)"}
              {diff ? ` · ${diff} hand${diff === 1 ? "" : "s"} differ from standard` : ""}{dirty ? " · unsaved changes" : ""}</p>
          </div>
          <div role="group" aria-label="Brush" className="chip-row">
            {BRUSHES.map(({ label, value }) => (
              <button type="button" key={value} aria-pressed={brush === value} className="secondary-button" onClick={() => setBrush(value)}>{label}</button>
            ))}
          </div>
          <p className="field-help">Tap or drag over the matrix to paint with the selected brush.</p>
          <NashMatrix hands={HANDS} values={values} onPaint={paint} fill />
          <div className="chip-row">
            <button type="button" className="primary-button" disabled={!dirty || busy} onClick={save}>Save my range</button>
            <button type="button" className="secondary-button" disabled={!dirty || busy} onClick={discard}>Undo changes</button>
            <button type="button" className="secondary-button" disabled={busy || (!isCustom(size, position) && same(working, standard(size, position)))}
              onClick={resetToStandard}>Reset to standard</button>
            <button type="button" className="secondary-button" disabled={busy || !Object.keys(working).length} onClick={() => edit({})}>Clear</button>
          </div>
          {notice && <p role="status" className="field-help">{notice}</p>}
          <RangeText hands={working} onApply={edit} />
        </>
      )}
    </section>
  );
}

const SUITS = ["♠", "♥", "♦", "♣"];
const RED = new Set(["♥", "♦"]);
function dealCards(hand: string): [string, string, string, string] {
  const [a, b] = [hand[0], hand[1]];
  const s1 = Math.floor(Math.random() * 4);
  let s2: number;
  if (hand.length === 2) { do { s2 = Math.floor(Math.random() * 4); } while (s2 === s1); }
  else if (hand.endsWith("s")) s2 = s1;
  else { do { s2 = Math.floor(Math.random() * 4); } while (s2 === s1); }
  return [a, SUITS[s1], b, SUITS[s2]];
}
function randomHand(): string {
  let pick = Math.random() * 1326;
  for (const hand of HANDS) { pick -= comboCount(hand); if (pick < 0) return hand; }
  return "AA";
}
const T = (rank: string) => rank === "T" ? "10" : rank;

function Drill({ book, size, position, stack, drafts }: {
  book: RangeBook; size: string; position: string; stack: number; drafts: Record<string, RangeHands>;
}) {
  const [source, setSource] = useState<"mine" | "standard">("mine");
  const [scope, setScope] = useState<"position" | "all">("position");
  const [question, setQuestion] = useState<{ position: string; hand: string; cards: ReturnType<typeof dealCards> }>();
  const [answer, setAnswer] = useState<"raise" | "fold">();
  const [score, setScore] = useState({ asked: 0, correct: 0 });
  const table = book.defaults[size];
  const range = (pos: string): RangeHands =>
    source === "standard" ? table.ranges[pos] : book.custom[size]?.[slotFor(pos, stack)] ?? table.ranges[pos];

  function next() {
    const pool = scope === "all" ? table.positions.map(({ id }) => id) : [position];
    const pos = pool[Math.floor(Math.random() * pool.length)];
    const hand = randomHand();
    setQuestion({ position: pos, hand, cards: dealCards(hand) });
    setAnswer(undefined);
  }
  useEffect(next, [size, position, stack, scope]);   // eslint-disable-line react-hooks/exhaustive-deps

  if (!question) return null;
  const frequency = range(question.position)[question.hand] ?? 0;
  const mixed = frequency > 0 && frequency < 1;
  const correct = answer && (mixed || (answer === "raise") === (frequency === 1));
  const label = table.positions.find(({ id }) => id === question.position)?.label;
  const unsaved = Object.keys(drafts).some((k) => k.startsWith(`${size}/`) && (stack === 100 ? !/-\d+$/.test(k) : k.endsWith(`-${stack}`)));

  function respond(choice: "raise" | "fold") {
    if (answer) return;
    setAnswer(choice);
    const ok = frequency > 0 && frequency < 1 || (choice === "raise") === (frequency === 1);
    setScore((current) => ({ asked: current.asked + 1, correct: current.correct + (ok ? 1 : 0) }));
  }

  return (
    <section aria-label="Opening range drill">
      <div className="river-settings">
        <label className="field-label">Check against
          <select value={source} onChange={(e) => setSource(e.target.value === "standard" ? "standard" : "mine")}>
            <option value="mine">My saved ranges (standard where unchanged)</option>
            <option value="standard">Standard ranges</option>
          </select></label>
        <label className="field-label">Positions
          <select value={scope} onChange={(e) => setScope(e.target.value === "all" ? "all" : "position")}>
            <option value="position">Selected position only</option>
            <option value="all">All positions</option>
          </select></label>
      </div>
      {unsaved && source === "mine" && <p className="field-help">Drills use saved ranges. Unsaved edits are ignored.</p>}
      <div className="inline-note" aria-live="polite">
        <strong>{table.label} · you are in {label} · folded to you · 100 BB</strong>
        <p style={{ fontSize: "2rem", margin: "0.5rem 0" }}>
          {[0, 2].map((i) => (
            <span key={i} style={{ marginRight: "0.75rem", color: RED.has(question.cards[i + 1]) ? "#e0707a" : undefined }}>
              {T(question.cards[i])}{question.cards[i + 1]}
            </span>
          ))}
        </p>
      </div>
      <div className="chip-row">
        <button type="button" className="primary-button" disabled={!!answer} onClick={() => respond("raise")}>Raise</button>
        <button type="button" className="secondary-button" disabled={!!answer} onClick={() => respond("fold")}>Fold</button>
      </div>
      {answer && (
        <div className="inline-note" role="status">
          <strong>{correct ? "Correct" : "Not in your range"} · {question.hand} is {frequency === 0 ? "a fold" : frequency === 1 ? "a raise" : `a ${percent(frequency)} raise`} from {label}</strong>
          {mixed && <p>Mixed hand: both answers count.</p>}
          <button type="button" className="primary-button" onClick={next}>Next hand</button>
        </div>
      )}
      <p className="field-help">Score {score.correct} / {score.asked}{score.asked ? ` · ${Math.round(100 * score.correct / score.asked)}%` : ""}</p>
    </section>
  );
}

/** The current range as text, for copying out; edit or paste text and apply it to fill the matrix. */
function RangeText({ hands, onApply }: { hands: RangeHands; onApply: (next: RangeHands) => void }) {
  const formatted = useMemo(() => formatRangeNotation(hands), [hands]);
  const [text, setText] = useState(formatted);
  const [typed, setTyped] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => { if (!typed) setText(formatted); }, [formatted, typed]);

  function apply() {
    try {
      onApply(parseRangeNotation(text));
      setTyped(false);
      setMessage("Applied to the matrix. Save to keep it.");
    } catch (caught) {
      setMessage((caught as Error).message);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(typed ? text : formatted);
      setMessage("Copied.");
    } catch {
      setMessage("Copy is unavailable here. Select the text and copy it.");
    }
  }
  return (
    <section aria-label="Range text">
      <label className="field-label">Import / export as text
        <textarea rows={3} value={text} spellCheck={false} placeholder="e.g. 22+, A2s+, KTs+, ATo+, A5s@50%"
          onChange={(event) => { setText(event.target.value); setTyped(true); setMessage(""); }} />
      </label>
      <p className="field-help">Write frequencies as @50%. Everything not listed folds. Importing replaces the matrix.</p>
      <div className="chip-row">
        <button type="button" className="secondary-button" onClick={copy}>Copy</button>
        <button type="button" className="primary-button" disabled={!typed} onClick={apply}>Apply to matrix</button>
        <button type="button" className="secondary-button" disabled={!typed} onClick={() => { setTyped(false); setMessage(""); }}>Discard</button>
      </div>
      {message && <p role="status" className="field-help">{message}</p>}
    </section>
  );
}
