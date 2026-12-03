import type { Hand, Street } from "@river-poker-lab/core/tournament-review/history";
import type { buildTournamentReport, Decision } from "@river-poker-lab/core/tournament-review/report";
import { Card } from "./Card";

const INTEGER = new Intl.NumberFormat("en-US");
export const DECIMAL = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
export const STREET_LABELS: Record<Street, string> = {
  blinds: "בליינדים", preflop: "פריפלופ", flop: "פלופ", turn: "טרן", river: "ריבר",
};
export const ACTION_LABELS = {
  ante: "אנטה", "small blind": "סמול בליינד", "big blind": "ביג בליינד",
  fold: "פולד", check: "צ׳ק", call: "קול", bet: "הימור", raise: "רייז", return: "החזר",
} as const;
const REASONS = {
  "all-in": "החלטת אול־אין",
  multiway: "כמה יריבים מול העלאה",
  pressure: "חלק משמעותי מהערימה בהחלטה",
  wager: "החלטה מול הימור או על גודל ההימור",
  opening: "החלטת פתיחה בפריפלופ",
} as const;

export type Unit = "chips" | "bb";
export function formatAmount(amount: number, bigBlind: number, unit: Unit) {
  return unit === "bb" ? `${DECIMAL.format(amount / bigBlind)} BB` : INTEGER.format(amount);
}
export function formatAction(action: Decision["action"], bigBlind: number, unit: Unit) {
  const amount = action.to ?? action.amount;
  return [
    ACTION_LABELS[action.kind],
    amount !== undefined && `${action.to !== undefined ? "ל־" : ""}${formatAmount(amount, bigBlind, unit)}`,
    action.allIn && "אול־אין",
  ].filter((value) => value !== false && value !== undefined).join(" ");
}

type Report = ReturnType<typeof buildTournamentReport>;

function StackPath({ points, handCount }: { points: Report["stackPath"]; handCount: number }) {
  const pointsBB = points.map(({ handIndex, stack, bigBlind }) => ({ handIndex, bb: stack / bigBlind }));
  const max = Math.max(...pointsBB.map(({ bb }) => bb), 1);
  const x = (index: number) => 8 + 584 * index / Math.max(1, handCount - 1);
  const y = (bb: number) => 94 - 86 * bb / max;
  const segments: string[] = [];
  pointsBB.forEach(({ handIndex, bb }, i) => {
    const command = pointsBB[i - 1]?.handIndex === handIndex - 1 ? "L" : "M";
    segments.push(`${command}${x(handIndex)},${y(bb)}`);
  });
  const first = pointsBB[0];
  const last = pointsBB[pointsBB.length - 1];
  return (
    <figure className="review-stack-path">
      <figcaption>ערימה בתחילת כל יד ב־BB</figcaption>
      <svg viewBox="0 0 600 102" role="img" aria-label={`ערימה מתחילה ב-${DECIMAL.format(first.bb)} BB ומסתיימת ב-${DECIMAL.format(last.bb)} BB`}>
        <path d="M8,94 H592 M8,51 H592 M8,8 H592" className="review-chart-grid" />
        <path d={segments.join(" ")} className="review-chart-line" />
        <circle cx={x(first.handIndex)} cy={y(first.bb)} r="4" />
        <circle cx={x(last.handIndex)} cy={y(last.bb)} r="4" />
      </svg>
      <div dir="ltr">
        <span>#{first.handIndex + 1} · {DECIMAL.format(first.bb)} BB</span>
        <span>#{last.handIndex + 1} · {DECIMAL.format(last.bb)} BB</span>
      </div>
    </figure>
  );
}

function DecisionCard({ decision, hand, unit, open }: {
  decision: Decision; hand: Hand; unit: Unit; open: () => void;
}) {
  const format = (amount: number) => formatAmount(amount, hand.bigBlind, unit);
  return (
    <details className="review-decision">
      <summary>
        <span><bdi>#{decision.handIndex + 1}</bdi> · {STREET_LABELS[decision.street]} · {REASONS[decision.reason]}</span>
        <bdi>{decision.handId}</bdi>
      </summary>
      <div className="review-decision-body">
        <div className="review-decision-cards" aria-label="קלפי הגיבור והלוח בנקודת ההחלטה">
          <div>{decision.cards?.map((card) => <Card key={card} value={card} small />) ?? "קלפי הגיבור חסרים"}</div>
          {decision.board.length > 0 && <div>{decision.board.map((card) => <Card key={card} value={card} small />)}</div>}
        </div>
        <dl className="review-decision-stats">
          <div><dt>עמדה</dt><dd><bdi>{decision.position ?? "לא ידועה"}</bdi></dd></div>
          <div><dt>קופה לפני הפעולה</dt><dd><bdi>{format(decision.pot)}</bdi></dd></div>
          <div><dt>עלות קול</dt><dd><bdi>{format(decision.call)}</bdi></dd></div>
          <div><dt>ערימה מאחור</dt><dd><bdi>{format(decision.stack)}</bdi></dd></div>
          <div><dt>סכום אפקטיבי שנותר מול היריב המכסה ביותר</dt><dd><bdi>{format(decision.effectiveStack)}</bdi></dd></div>
          {decision.callEquity !== null && <div><dt>אקוויטי לאיזון לפי הקופה הנוכחית</dt><dd><bdi>{DECIMAL.format(decision.callEquity * 100)}%</bdi></dd></div>}
        </dl>
        <p>שחקנים שעדיין ביד {decision.opponents.map(({ seat, position, stack }) => (
          <bdi key={seat} className="review-opponent">{position ?? `#${seat}`} · {format(stack)}</bdi>
        ))}</p>
        <p>הפעולה שנבחרה <bdi><strong>{formatAction(decision.action, hand.bigBlind, unit)}</strong></bdi></p>
        {decision.alternatives.length > 0 && <p>חלופות זמינות {decision.alternatives.map((action) => ACTION_LABELS[action]).join(" · ")}</p>}
        <button type="button" className="review-control" onClick={open}>פתח במציג הידיים</button>
      </div>
    </details>
  );
}

export function TournamentReport({ report, hands, unit, setUnit, open }: {
  report: Report; hands: Hand[]; unit: Unit; setUnit: (unit: Unit) => void; open: (decision: Decision) => void;
}) {
  const metric = (count: number) => <bdi>{INTEGER.format(count)} / {INTEGER.format(report.sample)} · {DECIMAL.format(100 * count / report.sample)}%</bdi>;
  return (
    <section className="review-report" aria-label="דוח טורניר מחושב">
      <div className="review-report-heading">
        <h2>דוח הטורניר</h2>
        <div className="review-toggle" dir="ltr" role="group" aria-label="יחידות תצוגה">
          <button type="button" aria-pressed={unit === "chips"} onClick={() => setUnit("chips")}>צ׳יפים</button>
          <button type="button" aria-pressed={unit === "bb"} onClick={() => setUnit("bb")}>BB</button>
        </div>
      </div>
      {report.sample > 0 ? <>
        <dl className="review-metrics">
          <div><dt>ידיים עם Hero</dt><dd>{INTEGER.format(report.sample)}</dd></div>
          <div><dt>VPIP</dt><dd>{metric(report.vpip)}</dd></div>
          <div><dt>PFR</dt><dd>{metric(report.pfr)}</dd></div>
        </dl>
        <StackPath points={report.stackPath} handCount={hands.length} />
        <p className="review-muted">המדדים מחושבים מהידיים שנקלטו שבהן מופיע Hero. קפיצה בבליינדים עשויה לשנות את הערימה ב־BB גם בלי שינוי בצ׳יפים.</p>
        {report.decisions.length > 0 && <div className="review-decisions">
          <h3>החלטות לחזרה</h3>
          {report.decisions.map((decision) => <DecisionCard key={decision.handId} decision={decision}
            hand={hands[decision.handIndex]} unit={unit} open={() => open(decision)} />)}
        </div>}
      </> : <p className="review-muted">לא זוהו ידיים עם Hero בקובץ הזה.</p>}
    </section>
  );
}
