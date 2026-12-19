import { useState } from "react";
import type { FormEvent } from "react";

const URL = import.meta.env.VITE_WAITLIST_URL || "/api/waitlist";

/** Collects an email so we can measure interest before building the paid parts. */
export function Waitlist({ source }: { source: string }) {
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setState("sending"); setError("");
    try {
      const response = await fetch(URL, {
        method: "POST", headers: { "Content-Type": "application/json", "X-Requested-With": "RiverPokerLab" },
        body: JSON.stringify({ email, consent, source }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not save your email. Try again later.");
      setState("done");
    } catch (caught) {
      setError((caught as Error).message === "Failed to fetch" ? "Could not reach the server. Try again later." : (caught as Error).message);
      setState("idle");
    }
  }

  if (state === "done") return <p className="inline-note" role="status"><strong>You’re on the list.</strong> We’ll email you once, when the full solver opens.</p>;
  return (
    <form onSubmit={submit} className="waitlist-form" aria-label="Join the waitlist">
      <label className="field-label">Email
        <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></label>
      <label className="consent"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
        <span>Email me when the full solver opens. One-off launch notice, no newsletter, no sharing. Reply “unsubscribe” to be removed.</span></label>
      <button type="submit" className="primary-button" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Join the waitlist"}</button>
      {error && <p role="alert" className="validation-note">{error}</p>}
    </form>
  );
}
