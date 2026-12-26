import { useMemo, useState } from "react";
import { TrendingUp, TrendingDown } from "lucide-react";
import { useCurrency } from "@/hooks/useCurrency";
import type { HistoryRow } from "./PortfolioChart";

const PAGE = 6;

/** Profit credits (and corrections) pulled from the balance history, newest first. */
const EarningsHistory = ({ history }: { history: HistoryRow[] | null }) => {
  const { format, ready } = useCurrency();
  const [shown, setShown] = useState(PAGE);

  const { items, thisMonth, total } = useMemo(() => {
    const list = (history ?? []).filter((r) => r.profit_delta !== 0).slice().reverse();
    const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
    const credits = list.filter((r) => r.profit_delta > 0);
    return {
      items: list,
      thisMonth: credits.filter((r) => new Date(r.created_at) >= monthStart).reduce((s, r) => s + r.profit_delta, 0),
      total: credits.reduce((s, r) => s + r.profit_delta, 0),
    };
  }, [history]);

  return (
    <section>
      <div className="flex items-end justify-between mb-4">
        <h2 className="font-display text-xl font-medium">Earnings history</h2>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-3">
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-[11px] text-muted-foreground uppercase tracking-wider mb-1">This month</p>
          <p className="font-display text-xl font-medium text-emerald-600">{ready ? `+${format(thisMonth)}` : "—"}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-[11px] text-muted-foreground uppercase tracking-wider mb-1">Tracked earnings</p>
          <p className="font-display text-xl font-medium">{ready ? format(total) : "—"}</p>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card overflow-hidden">
        {history === null ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Loading…</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            No earnings recorded yet. Profit credited to your account will be listed here.
          </div>
        ) : (
          <>
            {items.slice(0, shown).map((r) => {
              const gain = r.profit_delta > 0;
              return (
                <div key={r.id} className="flex items-center justify-between p-4 border-b border-border last:border-0 animate-in fade-in duration-300">
                  <div className="flex items-center gap-3">
                    <div className={`w-9 h-9 rounded-full flex items-center justify-center ${gain ? "bg-emerald-500/10" : "bg-red-500/10"}`}>
                      {gain ? <TrendingUp className="w-4 h-4 text-emerald-600" /> : <TrendingDown className="w-4 h-4 text-red-600" />}
                    </div>
                    <div>
                      <p className="font-medium text-[14px]">{gain ? "Profit credited" : "Profit adjustment"}</p>
                      <p className="text-[11px] text-muted-foreground">{new Date(r.created_at).toLocaleString()}</p>
                    </div>
                  </div>
                  <span className={`font-display font-medium text-[14px] ${gain ? "text-emerald-600" : "text-red-600"}`}>
                    {gain ? "+" : "-"}{format(Math.abs(r.profit_delta))}
                  </span>
                </div>
              );
            })}
            {items.length > shown && (
              <button onClick={() => setShown((n) => n + PAGE)} className="w-full py-3 text-[13px] text-primary hover:bg-muted/50 transition-colors">
                Show more
              </button>
            )}
          </>
        )}
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">Earnings are tracked from the day this feature launched.</p>
    </section>
  );
};

export default EarningsHistory;
