import { useState } from "react";
import { Custom } from "./Custom";
import { Icm } from "./Icm";
import { Ranges } from "./Ranges";
import { Waitlist } from "./Waitlist";

const TABS = [
  { id: "ranges", label: "Push/fold ranges" },
  { id: "custom", label: "Custom spot · ICM · bounties" },
  { id: "icm", label: "ICM calculator" },
] as const;

export function Calculator() {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("ranges");
  return (
    <main className="page">
      <h1>Free push/fold &amp; ICM calculator</h1>
      <div role="group" aria-label="Calculator" className="river-settings tabs">
        {TABS.map(({ id, label }) => <button key={id} type="button" className="secondary-button" aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>)}
      </div>
      {tab === "ranges" && <Ranges />}
      {tab === "custom" && <Custom />}
      {tab === "icm" && <Icm />}
      <aside className="cta">
        <h2>Want more?</h2>
        <p>A full solver with post-flop spots and practice is planned. Tell us if you’d use it.</p>
        <Waitlist source="calculator" />
      </aside>
    </main>
  );
}
