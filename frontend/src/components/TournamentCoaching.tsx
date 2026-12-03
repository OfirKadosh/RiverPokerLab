import { useEffect, useRef, useState } from "react";
import type { TournamentCoachingGuidance, TournamentCoachingLevel } from "@river-poker-lab/core";
import type { Decision } from "@river-poker-lab/core/tournament-review/report";
import { apiClient } from "../lib/api";
import { DECIMAL } from "./TournamentReport";

const LEVELS = { basic: "בסיסי", intermediate: "בינוני", advanced: "מתקדם" };
const TITLES = { strength: "מה כדאי לשמר", review: "מה כדאי לבדוק", drill: "תרגיל לטורניר הבא" };

export function TournamentCoaching({ id, aiAvailable, decisions, open }: {
  id: string; aiAvailable: boolean; decisions: Decision[]; open: (decision: Decision) => void;
}) {
  const [level, setLevel] = useState<TournamentCoachingLevel>("basic");
  const [guidance, setGuidance] = useState<TournamentCoachingGuidance>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const request = useRef<AbortController>();
  useEffect(() => () => request.current?.abort(), []);

  async function load() {
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError(false);
    try {
      const response = await apiClient.getTournamentCoaching(id, level, { signal: controller.signal });
      if (!controller.signal.aborted) setGuidance(response.guidance);
    } catch {
      if (!controller.signal.aborted) setError(true);
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return (
    <section className="review-coaching" aria-label="דגשים ללמידה">
      <h2>דגשים ללמידה</h2>
      <div className="review-job-controls">
        <label htmlFor="review-coaching-level">רמת הסבר</label>
        <select id="review-coaching-level" value={level} disabled={busy} onChange={(event) => {
          setLevel(event.currentTarget.value as TournamentCoachingLevel);
          setGuidance(undefined);
          setError(false);
        }}>
          {Object.entries(LEVELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <button type="button" className="review-control" disabled={busy} onClick={() => void load()}>הצג דגשים</button>
      </div>
      {aiAvailable && !guidance && <p className="review-muted">בלחיצה, נתוני החלטות נבחרים נשלחים ל־OpenAI ללא שמות או קובץ הטורניר.</p>}
      {busy && <p role="status">מכין דגשים…</p>}
      {error && <p role="alert">הדגשים אינם זמינים כרגע. אפשר לנסות שוב.</p>}
      {guidance && <>
        <p className="review-muted">{guidance.source === "ai" ? "הדגשים נבחרו בעזרת AI." : "הדגשים נבחרו לפי נתוני הדוח."}</p>
        <ul>
          {guidance.notes.map(({ section, decisionIndex, text }) => {
            const decision = decisionIndex === null ? undefined : decisions[decisionIndex];
            return <li key={section}>
              <h3>{TITLES[section]}</h3>
              <p>{text}</p>
              {level !== "basic" && section === "review" && decision?.callEquity != null &&
                <p className="review-muted">סף איזון מחושב לקול <bdi>{DECIMAL.format(decision.callEquity * 100)}%</bdi></p>}
              {decision && <button type="button" className="review-control" onClick={() => open(decision)}>
                פתח יד <bdi>#{decision.handIndex + 1}</bdi>
              </button>}
            </li>;
          })}
        </ul>
      </>}
    </section>
  );
}
