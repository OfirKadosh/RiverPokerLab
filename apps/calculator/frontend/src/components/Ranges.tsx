import { useEffect, useState } from "react";
import type { HeadsUpLibrary, ThreeHandedLibrary } from "@river-poker-lab/core";
import { HeadsUpDepthView, LoadingIndicator, ThreeHandedDepthView } from "@river-poker-lab/web-kit";

/** Precomputed equilibria shipped with the site: instant, no server involved. */
export function Ranges() {
  const [players, setPlayers] = useState<"two" | "three">("two");
  const [two, setTwo] = useState<HeadsUpLibrary>();
  const [three, setThree] = useState<ThreeHandedLibrary>();
  useEffect(() => {
    if (players === "two" && !two) import("@river-poker-lab/preflop/data/headsUpDepth.json").then((m) => setTwo(m.default as unknown as HeadsUpLibrary));
    if (players === "three" && !three) import("@river-poker-lab/preflop/data/threeHandedDepth.json").then((m) => setThree(m.default as unknown as ThreeHandedLibrary));
  }, [players, two, three]);
  return (
    <section aria-label="Push/fold ranges by stack depth">
      <div role="group" aria-label="Players" className="river-settings">
        <button type="button" aria-pressed={players === "two"} className="secondary-button" onClick={() => setPlayers("two")}>Heads-up</button>
        <button type="button" aria-pressed={players === "three"} className="secondary-button" onClick={() => setPlayers("three")}>3-handed</button>
      </div>
      {players === "two" ? (two ? <HeadsUpDepthView library={two} /> : <LoadingIndicator label="Loading ranges…" />)
        : (three ? <ThreeHandedDepthView library={three} /> : <LoadingIndicator label="Loading ranges…" />)}
    </section>
  );
}
