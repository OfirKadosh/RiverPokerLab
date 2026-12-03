import { useEffect, useState } from "react";
import type { TournamentReviewJob, TournamentReviewResult } from "@river-poker-lab/core";
import { apiClient } from "../lib/api";

const STATUS = {
  queued: "ממתין לעיבוד",
  running: "מעבד את הטורניר",
  completed: "הדוח מוכן",
  failed: "העיבוד נכשל",
  cancelled: "בוטל",
};
const ERRORS = {
  invalid_history: "לא נמצאו ידיים תקינות בקובץ או שהקובץ כולל יותר מטורניר אחד.",
  result_too_large: "הדוח חורג מהגודל הנתמך. אפשר לנסות עם ייצוא קטן יותר.",
  processing_failed: "העיבוד לא הושלם. אפשר לבחור שוב את הקובץ ולשלוח מחדש.",
};
const active = ({ status }: TournamentReviewJob) => status === "queued" || status === "running";
const dateFormat = new Intl.DateTimeFormat("he-IL", { dateStyle: "short", timeStyle: "short" });

export function TournamentReviewJobs({ source, setResult }: {
  source: string | null;
  setResult: (result: TournamentReviewResult | null, id?: string) => void;
}) {
  const [page, setPage] = useState<{ jobs: TournamentReviewJob[]; next?: string }>();
  const [cursor, setCursor] = useState<string>();
  const [revision, setRevision] = useState(0);
  const [listError, setListError] = useState(false);
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState<string>();

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const data = await apiClient.listTournamentReviews(cursor, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setPage(data);
        setListError(false);
        if (data.jobs.some(active)) timer = setTimeout(refresh, 2500);
      } catch {
        if (controller.signal.aborted) return;
        setListError(true);
        timer = setTimeout(refresh, 7500);
      }
    }
    void refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [cursor, revision]);

  function showPage(next?: string) {
    setCursor(next);
    setRevision((value) => value + 1);
  }
  async function act(operation: () => Promise<void>, message: string) {
    setBusy(true);
    setActionError("");
    try {
      await operation();
    } catch {
      setActionError(message);
    } finally {
      setBusy(false);
    }
  }
  async function open(id: string) {
    const { result } = await apiClient.getTournamentReview(id);
    if (!result) throw Error("Tournament review result missing.");
    setOpened(id);
    setResult(result, id);
  }
  async function submit() {
    if (source === null) return;
    const { job } = await apiClient.createTournamentReview(source);
    showPage();
    if (job.status === "completed") await open(job.id);
  }
  async function cancel(id: string) {
    await apiClient.cancelTournamentReview(id);
    setRevision((value) => value + 1);
  }
  async function remove(id: string) {
    await apiClient.deleteTournamentReview(id);
    if (id === opened) {
      setOpened(undefined);
      setResult(null);
    }
    setRevision((value) => value + 1);
  }

  return (
    <section className="review-job-panel" aria-label="דוחות הטורניר שלי">
      {source !== null && (
        <>
          <button type="button" className="review-control" disabled={busy}
            onClick={() => void act(submit, "לא ניתן להתחיל ניתוח. בדוק אם יש עבודה פעילה ונסה שוב.")}>
            נתח טורניר ושמור דוח
          </button>
          <p className="review-muted">בלחיצה היסטוריית הידיים נשלחת לעיבוד. הדוח ומציג הידיים נשמרים בחשבון עד למחיקה.</p>
        </>
      )}
      <h2>הדוחות שלי</h2>
      {listError && <p role="status">ההיסטוריה אינה זמינה כרגע. מנסה שוב…</p>}
      {actionError && <p role="alert">{actionError}</p>}
      {!page && !listError && <p role="status">טוען דוחות…</p>}
      {page?.jobs.length === 0 && <p className="review-muted">אין דוחות בעמוד הזה.</p>}
      {!!page?.jobs.length && <ul className="review-job-list">
        {page.jobs.map((job) => (
          <li key={job.id}>
            <div>
              <strong><bdi>{job.title ?? "ניתוח טורניר"}</bdi></strong>
              <p>
                <bdi>{dateFormat.format(new Date(job.createdAt))}</bdi> · {STATUS[job.status]}
                {job.handCount !== undefined && ` · ${job.handCount} ידיים`}
              </p>
              {job.error && <p className="review-muted">{ERRORS[job.error]}</p>}
            </div>
            <div className="review-job-controls">
              {job.status === "completed" && <button type="button" className="review-control" disabled={busy}
                onClick={() => void act(() => open(job.id), "לא ניתן לפתוח את הדוח כרגע.")}>פתח דוח</button>}
              {active(job) ? <button type="button" className="review-control" disabled={busy}
                onClick={() => void act(() => cancel(job.id), "לא ניתן לבטל את הניתוח כרגע.")}>בטל</button>
                : <button type="button" className="review-control" disabled={busy} onClick={() => {
                  if (window.confirm("למחוק את הדוח מהחשבון?"))
                    void act(() => remove(job.id), "לא ניתן למחוק את הדוח כרגע.");
                }}>מחק</button>}
            </div>
          </li>
        ))}
      </ul>}
      <div className="review-job-controls">
        {page?.next && <button type="button" className="review-control" onClick={() => showPage(page.next)}>דוחות קודמים</button>}
        {cursor && <button type="button" className="review-control" onClick={() => showPage()}>לדוחות האחרונים</button>}
      </div>
    </section>
  );
}
