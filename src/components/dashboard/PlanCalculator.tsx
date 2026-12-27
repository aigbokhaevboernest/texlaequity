import { useState } from "react";
import { Calculator } from "lucide-react";

export interface CalcPlan { name: string; price: number; roi: string; duration: string }

const num = (s: string) => Number(s.replace(/[^0-9.]/g, "")) || 0;
const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

/** "What could I earn?" — estimate from the plan's advertised ROI. Not a promise. */
export default function PlanCalculator({ plans }: { plans: CalcPlan[] }) {
  const [idx, setIdx] = useState(0);
  const p = plans[idx];
  const pct = num(p.roi);
  const days = num(p.duration) || 1;
  const profit = (p.price * pct) / 100;

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center gap-2 mb-4">
        <span className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center"><Calculator className="w-4 h-4" /></span>
        <div>
          <p className="font-display text-lg font-medium leading-tight">What could I earn?</p>
          <p className="text-[12px] text-muted-foreground">Pick a plan to see an estimate.</p>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1">
        {plans.map((pl, i) => (
          <button
            key={pl.name}
            onClick={() => setIdx(i)}
            className={`shrink-0 px-3.5 py-1.5 rounded-full text-[13px] font-medium border transition-colors ${
              i === idx ? "bg-foreground text-background border-foreground" : "border-border text-muted-foreground hover:text-foreground hover:bg-muted"
            }`}
          >
            {pl.name}
          </button>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Stat label="Plan amount" value={usd(p.price)} />
        <Stat label={`Estimated profit (${p.roi})`} value={`+${usd(profit)}`} tone="text-emerald-600" />
        <Stat label="Total after plan" value={usd(p.price + profit)} />
        <Stat label="Averages per day" value={`${usd(profit / days)}`} sub={`over ${p.duration}`} />
      </div>

      <p className="mt-3 text-[11px] text-muted-foreground">
        Estimate only, based on the plan's advertised return. Actual results can differ and are not guaranteed.
      </p>
    </section>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="rounded-xl bg-muted/50 px-3 py-2.5">
      <p className="text-[10px] text-muted-foreground uppercase tracking-wider">{label}</p>
      <p className={`font-display text-lg font-medium ${tone ?? ""}`}>{value}</p>
      {sub && <p className="text-[10px] text-muted-foreground">{sub}</p>}
    </div>
  );
}
