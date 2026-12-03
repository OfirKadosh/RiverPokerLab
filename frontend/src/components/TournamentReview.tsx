import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, CSSProperties } from "react";
import type { TournamentReviewResult } from "@river-poker-lab/core";
import { apiFetch } from "../lib/api";
import { readHistoryFile } from "../lib/tournamentReview/file";
import { boardAt, handState, lastStreet, parseTournamentHistory, potLayers, STREETS } from "@river-poker-lab/core/tournament-review/history";
import type { Hand, Street } from "@river-poker-lab/core/tournament-review/history";
import { buildTournamentReport } from "@river-poker-lab/core/tournament-review/report";
import type { Decision } from "@river-poker-lab/core/tournament-review/report";
import { Card } from "./Card";
import { DECIMAL, formatAction, formatAmount, STREET_LABELS, TournamentReport } from "./TournamentReport";
import type { Unit } from "./TournamentReport";
import { TournamentReviewJobs } from "./TournamentReviewJobs";
import { TournamentCoaching } from "./TournamentCoaching";
import "./TournamentReview.css";

const NUMBER = new Intl.NumberFormat("en-US");
type Equity = { results: { playerIndex: number; equity: number }[]; method: string };
type EquityState = { data?: Equity; error?: string };

function useShowdownEquity(api: string, hand: Hand, street: Street) {
  const [state, setState] = useState<EquityState>({});
  useEffect(() => {
    const players = hand.players.flatMap(({cards}) => cards ? [cards] : []);
    if (street === "blinds" || players.length < 2) return;
    const controller = new AbortController();
    async function calculate() {
      try {
        const response = await apiFetch(`${api}/calculate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            gameType: "holdem",
            gameMode: "tournament",
            playerInputs: players.map((cards) => ({ type: "hand", cards })),
            board: boardAt(hand, street),
            potSize: 0,
            callAmount: 0,
            calculationMethod: "auto",
            iterations: 10000,
            saveSpot: false,
          }),
        });
        const data = await response.json();
        if (!response.ok || !data.success) throw Error("Equity is temporarily unavailable.");
        if (!controller.signal.aborted) setState({ data: { results: data.results, method: data.method } });
      } catch {
        if (!controller.signal.aborted) setState({ error: "לא ניתן לחשב אקוויטי כרגע. אפשר לעבור רחוב ולנסות שוב." });
      }
    }
    void calculate();
    return () => controller.abort();
  }, [api, hand, street]);
  return state;
}

function ShowdownEquity({ api, hand, street }: { api: string; hand: Hand; street: Street }) {
  const { data, error } = useShowdownEquity(api, hand, street);
  const shown = hand.players.filter(({cards}) => cards);
  if (street === "blinds") return null;
  if (shown.length < 2) return <p className="review-muted">לחישוב אקוויטי נדרשות לפחות שתי ידיים גלויות.</p>;
  return (
    <div className="review-equity">
      <h3>אקוויטי בשואודאון · {STREET_LABELS[street]}</h3>
      <p className="review-muted">חלק יחסי צפוי בקופה בין הידיים שנחשפו, כולל חלוקות. זכאות לקופות צדדיות וקלפים מוסתרים אינם חלק מהחישוב.</p>
      {error ? <p role="status">{error}</p> : data ? (
        <>
          <ul>
            {data.results.map(({playerIndex, equity}) => (
              <li key={shown[playerIndex].seat}>
                <bdi>{shown[playerIndex].name}</bdi><bdi><strong>{DECIMAL.format(equity)}%</strong></bdi>
              </li>
            ))}
          </ul>
          <p className="review-muted">{data.method === "exact" ? "חישוב מדויק" : "אומדן מונטה קרלו"}</p>
        </>
      ) : <p role="status">מחשב אקוויטי…</p>}
    </div>
  );
}

function ReviewHand({ hand, api, unit, setUnit, decision }: {
  hand: Hand; api: string; unit: Unit; setUnit: (unit: Unit) => void; decision?: Decision;
}) {
  const [street, setStreet] = useState<Street>(() => decision?.street ?? lastStreet(hand));
  const [showResult, setShowResult] = useState(!decision);
  const highlightedAction = useRef<HTMLLIElement>(null);
  const actionsPane = useRef<HTMLDivElement>(null);
  const final = lastStreet(hand);
  const decisionIndex = !showResult && decision?.street === street ? decision.actionIndex : undefined;
  const state = handState(hand, street, { stopBeforeIndex: decisionIndex });
  const format = (value: number) => formatAmount(value, hand.bigBlind, unit);
  const awards = showResult && street === final ? hand.awards : [];
  const pots = awards.length && hand.players.length - state.folded.size > 1 ? potLayers(state) : [];
  const heroSeat = hand.hero?.seat ?? hand.players.find(({ name }) => name === "Hero")?.seat;
  const seatOffset = (seat: number) => (seat - (heroSeat ?? 1) + hand.maxSeats) % hand.maxSeats;
  const tablePlayers = [...hand.players].sort((a, b) => seatOffset(a.seat) - seatOffset(b.seat));
  const names = new Map(hand.players.map(({ seat, name }) => [seat, name]));
  const board = boardAt(hand, street);
  useEffect(() => {
    const pane = actionsPane.current;
    const action = highlightedAction.current;
    if (pane && action) pane.scrollTop = Math.max(0, action.offsetTop - 24);
  }, [street]);
  function chooseStreet(next: Street) {
    setStreet(next);
    if (actionsPane.current) actionsPane.current.scrollTop = 0;
  }
  return (
    <div className={`review-replay${!showResult ? " review-replay-decision" : ""}`} dir="ltr">
      <div className="review-hand-meta">
        <div><strong>{hand.id}</strong><span>{hand.timestamp} · רמה {hand.level}</span></div>
        <div className="review-toggle" role="group" aria-label="יחידות תצוגה">
          <button type="button" aria-pressed={unit === "chips"} onClick={() => setUnit("chips")}>צ׳יפים</button>
          <button type="button" aria-pressed={unit === "bb"} onClick={() => setUnit("bb")}>BB</button>
        </div>
      </div>
      <div className="review-table" aria-label="שולחן פוקר">
        <div className="review-felt">
          <div className="review-board" aria-label="קלפי הלוח">
            {[0, 1, 2, 3, 4].map((i) => board[i]
              ? <Card key={i} value={board[i]} small />
              : <span key={i} className="review-board-slot" aria-hidden="true" />)}
          </div>
          <span className="review-pot"><strong>{format(state.pot)}</strong> · קופה</span>
        </div>
        {tablePlayers.map((player) => {
          const angle = seatOffset(player.seat) * Math.PI * 2 / hand.maxSeats;
          const orientation = heroSeat === undefined ? 1 : -1;
          const won = awards.filter(({seat}) => seat === player.seat).reduce((sum, award) => sum + award.amount, 0);
          return (
            <div key={player.seat}
              style={{ "--x": `${50 + orientation * 38 * Math.sin(angle)}%`, "--y": `${50 - orientation * 35 * Math.cos(angle)}%` } as CSSProperties}
              className={`review-seat ${state.folded.has(player.seat) ? "review-folded" : ""} ${won ? "review-winner" : ""}`}>
              <div className="review-hole">
                {(showResult ? player.cards : player.seat === hand.hero?.seat ? hand.hero?.cards : undefined)?.map((card) => <Card key={card} value={card} small />) ??
                  <span className="review-hidden" role="img" aria-label="שני קלפים הפוכים"><i /><i /></span>}
              </div>
              <strong title={player.name}>{player.name}</strong>
              <span>{format(state.stacks.get(player.seat)!)}{won > 0 && ` + ${format(won)}`}</span>
              {player.seat === hand.button && <abbr className="review-button-marker" title="כפתור הדילר">D</abbr>}
            </div>
          );
        })}
      </div>
      {!showResult && <button type="button" className="review-control review-reveal" onClick={() => setShowResult(true)}>הצג את המשך היד והתוצאה</button>}
      <nav className="review-streets" aria-label="רחובות ההימור">
        {STREETS.map((item) => (
          <button type="button" key={item} aria-pressed={item === street}
            disabled={STREETS.indexOf(item) > STREETS.indexOf(!showResult && decision ? decision.street : final)}
            onClick={() => chooseStreet(item)}>
            {STREET_LABELS[item]}
          </button>
        ))}
      </nav>
      <div className="review-action-pane" ref={actionsPane} dir="rtl" tabIndex={0} aria-label={`פעולות ${STREET_LABELS[street]}`}>

        {hand.actions[street].length ? (
          <ol className="review-actions">
            {hand.actions[street].slice(0, decisionIndex === undefined ? undefined : decisionIndex + 1).map((action, i) => {
              const highlighted = decision?.street === street && decision.actionIndex === i;
              const className = [
                action.seat === heroSeat ? "review-hero-action" : "",
                highlighted ? "review-highlighted-action" : "",
              ].filter(Boolean).join(" ");
              return (
                <li key={i} ref={highlighted ? highlightedAction : undefined} className={className || undefined}>
                  <strong><bdi>{names.get(action.seat)}</bdi></strong>
                  <span>{formatAction(action, hand.bigBlind, unit)}</span>
                </li>
              );
            })}
          </ol>
        ) : <p className="review-muted">אין פעולות הימור ברחוב הזה.</p>}
        {showResult && <ShowdownEquity key={street} api={api} hand={hand} street={street} />}
        {awards.length > 0 && (
          <div className="review-awards">
            {pots.length > 1 && <>
              <h3>זכאות לקופות לפי ההשקעה ביד</h3>
              {pots.map(({ amount, seats }, i) => (
                <p key={i}>{i ? `קופה צדדית ${i}` : "קופה ראשית"} · <bdi>{format(amount)}</bdi> · {seats.map((seat) => <bdi key={seat} className="review-opponent">{names.get(seat)}</bdi>)}</p>
              ))}
            </>}
            <h3>חלוקת הקופה לפי הקובץ</h3>
            {awards.map(({seat, amount}, i) => (
              <p key={i}><strong><bdi>{names.get(seat)}</bdi></strong> קיבל <bdi>{format(amount)}</bdi></p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function TournamentReview({ api, preview = false, coaching = false, coachingAi = false }: {
  api: string; preview?: boolean; coaching?: boolean; coachingAi?: boolean;
}) {
  const [imported, setImported] = useState<TournamentReviewResult | null>(null);
  const [reportId, setReportId] = useState<string>();
  const [draft, setDraft] = useState<{ source: string; title: string; hands: number } | null>(null);
  const history = imported?.history;
  const [decision, setDecision] = useState<Decision>();
  const replay = useRef<HTMLDivElement>(null);
  const reportTop = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [unit, setUnit] = useState<Unit>("chips");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (imported && !preview) reportTop.current?.scrollIntoView({ block: "start" });
  }, [imported, preview]);
  async function importHistory(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setBusy(true);
    setError("");
    setDraft(null);
    try {
      const source = await readHistoryFile(file);
      const history = parseTournamentHistory(source);
      if (preview) showReport({ history, report: buildTournamentReport(history) });
      else setDraft({ source, title: history.hands[0].title, hands: history.hands.length });
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not import this file.");
    } finally {
      setBusy(false);
    }
  }
  function showReport(result: TournamentReviewResult | null, id?: string) {
    setReportId(id);
    selectHand(0);
    setImported(result);
  }
  function selectHand(next: number) {
    setIndex(next);
    setDecision(undefined);
  }
  function openDecision(next: Decision) {
    setIndex(next.handIndex);
    setDecision(next);
    replay.current?.focus({ preventScroll: true });
    replay.current?.scrollIntoView({ block: "start" });
  }
  return (
    <section className="review-section" dir="rtl" aria-label="היסטוריית ידיים בטורניר">
      <div className="review-import">
        <label htmlFor="tournament-file">היסטוריית טורניר מ־GGPoker</label>
        <input id="tournament-file" type="file" accept=".txt,.zip" disabled={busy}
          onChange={(event) => void importHistory(event)} />
        <p className="review-muted">טורניר No-Limit Hold’em · קובץ TXT או ZIP עם קובץ TXT אחד.</p>
        {draft && <p role="status"><bdi>{draft.title}</bdi> · {NUMBER.format(draft.hands)} ידיים מוכנות לניתוח</p>}
        {busy && <p role="status">קורא את קובץ הטורניר…</p>}
        {error && <p role="alert">{error}</p>}
      </div>
      {!preview && <TournamentReviewJobs source={draft?.source ?? null} setResult={showReport} />}
      {history && (
        <>
          <div ref={reportTop} className="review-import-result" role="status">
            <strong><bdi>{history.hands[0].title}</bdi></strong>
            <p>{NUMBER.format(history.hands.length)} ידיים נקלטו
              {history.duplicates > 0 && ` · ${history.duplicates} כפילויות הוסרו`}
              {history.skipped > 0 && ` · ${history.skipped} ידיים חלקיות או לא נתמכות דולגו`}
            </p>
            <p className="review-muted">טווח הייצוא <bdi>{history.hands[0].timestamp} – {history.hands[history.hands.length - 1].timestamp}</bdi> · רמות <bdi>{history.hands[0].level}–{history.hands[history.hands.length - 1].level}</bdi></p>
            {history.hands[0].level > 1 && <p className="review-muted">היד הראשונה בייצוא היא מרמה {history.hands[0].level}.</p>}
          </div>
          {coaching && reportId && <TournamentCoaching key={reportId} id={reportId} aiAvailable={coachingAi}
            decisions={imported.report.decisions} open={openDecision} />}
          <TournamentReport report={imported.report} hands={history.hands} unit={unit} setUnit={setUnit} open={openDecision} />
          <div ref={replay} className="review-replay-anchor" tabIndex={-1} aria-label="מציג הידיים">
            <h2>מציג הידיים</h2>
            <ReviewHand key={`${history.hands[index].id}:${decision?.actionIndex ?? "full"}`} api={api}
              hand={history.hands[index]} unit={unit} setUnit={setUnit} decision={decision} />
          </div>
          <div className="review-seek" dir="ltr" role="group" aria-label="מעבר בין ידיים">
            <button type="button" disabled={index === 0} onClick={() => selectHand(index - 1)} aria-label="היד הקודמת">‹</button>
            <label>יד {index + 1} מתוך {history.hands.length}
              <input type="range" aria-label="מספר יד" min={1} max={history.hands.length} value={index + 1}
                disabled={history.hands.length < 2}
                onChange={(event) => selectHand(Number(event.currentTarget.value) - 1)} />
            </label>
            <button type="button" disabled={index + 1 === history.hands.length} onClick={() => selectHand(index + 1)} aria-label="היד הבאה">›</button>
          </div>
        </>
      )}
    </section>
  );
}
