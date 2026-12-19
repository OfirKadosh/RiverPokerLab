import { useMemo, useState } from "react";
import { icmEquities } from "@river-poker-lab/preflop/src/icm";
import { checkList, parseNumbers } from "../lib/numbers";

const { format } = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });
const { format: percent } = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });

export function Icm() {
  const [stacks, setStacks] = useState("5000, 3000, 1500, 500");
  const [payouts, setPayouts] = useState("50, 30, 20");
  const result = useMemo(() => {
    const s = parseNumbers(stacks), p = parseNumbers(payouts);
    const error = checkList(s, "stacks", { min: 2, max: 9 }) || checkList(p, "payouts", { min: 1, max: s.length }) ||
      (s.some((v) => v <= 0) ? "Stacks must be positive." : "");
    if (error) return { error };
    const equity = Array.from(icmEquities(s, p));
    const total = s.reduce((a, b) => a + b, 0);
    return { rows: s.map((stack, i) => ({ stack, share: stack / total, equity: equity[i], per: equity[i] / (p.reduce((a, b) => a + b, 0)) })) };
  }, [stacks, payouts]);
  return (
    <section aria-label="ICM calculator">
      <p className="field-help">Malmuth-Harville ICM: what each stack is worth in prize money. Enter one stack per player and the prizes for each paid place.</p>
      <div className="river-settings">
        <label className="field-label">Stacks (one per player)
          <input value={stacks} onChange={(e) => setStacks(e.target.value)} /></label>
        <label className="field-label">Prizes (1st, 2nd, …)
          <input value={payouts} onChange={(e) => setPayouts(e.target.value)} /></label>
      </div>
      {"error" in result ? <p role="alert" className="validation-note">{result.error}</p> : (
        <table className="icm-table">
          <thead><tr><th>Player</th><th>Stack</th><th>Chip share</th><th>Prize equity</th><th>Share of prize pool</th></tr></thead>
          <tbody>{result.rows.map((row, i) => (
            <tr key={i}><td>{i + 1}</td><td>{format(row.stack)}</td><td>{percent(row.share)}</td><td>{format(row.equity)}</td><td>{percent(row.per)}</td></tr>
          ))}</tbody>
        </table>
      )}
    </section>
  );
}
