import { useEffect, useMemo, useState } from "react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useCurrency } from "@/hooks/useCurrency";
import { useProfile } from "@/contexts/ProfileContext";

export interface HistoryRow {
  id: number;
  total_balance: number;
  profit: number;
  deposit: number;
  balance_delta: number;
  profit_delta: number;
  created_at: string;
}

const RANGES = [
  { key: "1D", ms: 24 * 3600e3 },
  { key: "1W", ms: 7 * 24 * 3600e3 },
  { key: "1M", ms: 30 * 24 * 3600e3 },
  { key: "All", ms: Infinity },
] as const;

/** Loads the signed-in user's balance history (oldest first) and keeps it fresh. */
export function useBalanceHistory() {
  const { user } = useAuth();
  const [rows, setRows] = useState<HistoryRow[] | null>(null);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    const load = async () => {
      const { data, error } = await (supabase as any)
        .from("balance_history")
        .select("id, total_balance, profit, deposit, balance_delta, profit_delta, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true })
        .limit(2000);
      if (!alive) return;
      if (error) { console.warn("[portfolio] history error:", error.message); setRows([]); return; }
      setRows(((data ?? []) as any[]).map((r) => ({
        ...r,
        total_balance: Number(r.total_balance),
        profit: Number(r.profit),
        deposit: Number(r.deposit),
        balance_delta: Number(r.balance_delta),
        profit_delta: Number(r.profit_delta),
      })));
    };
    void load();
    const ch = supabase
      .channel(`balance-history-${user.id}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "balance_history", filter: `user_id=eq.${user.id}` }, () => void load())
      .subscribe();
    return () => { alive = false; supabase.removeChannel(ch); };
  }, [user?.id]);

  return rows;
}

const PortfolioChart = ({ history, bento = false, actions, children }: { history: HistoryRow[] | null; bento?: boolean; actions?: React.ReactNode; children?: React.ReactNode }) => {
  const { format, ready } = useCurrency();
  const { profile } = useProfile();
  const [range, setRange] = useState<(typeof RANGES)[number]["key"]>("1M");

  const current = Number(profile?.total_balance ?? 0);

  const { points, change, pct } = useMemo(() => {
    const now = Date.now();
    const def = RANGES.find((r) => r.key === range)!;
    const start = def.ms === Infinity ? 0 : now - def.ms;
    const rows = history ?? [];

    // Balance at the start of the window = last known value before it.
    let startValue: number | null = null;
    const inside: { t: number; v: number }[] = [];
    for (const r of rows) {
      const t = new Date(r.created_at).getTime();
      if (t < start) startValue = r.total_balance;
      else inside.push({ t, v: r.total_balance });
    }
    const pts: { t: number; v: number }[] = [];
    if (startValue !== null) pts.push({ t: start, v: startValue });
    pts.push(...inside);
    if (pts.length === 0) pts.push({ t: now - 3600e3, v: current });
    // Always end on the live balance so the chart matches the number shown.
    pts.push({ t: now, v: current });
    if (pts.length === 2 && pts[0].t === pts[1].t) pts.shift();

    const first = pts[0].v;
    const diff = current - first;
    return { points: pts, change: diff, pct: first > 0 ? (diff / first) * 100 : 0 };
  }, [history, range, current]);

  const up = change >= 0;
  const stroke = up ? "hsl(152 60% 38%)" : "hsl(0 72% 50%)";
  const fmtTick = (t: number) => {
    const d = new Date(t);
    return range === "1D"
      ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      : d.toLocaleDateString([], { day: "numeric", month: "short" });
  };
  const flat = points.every((p) => p.v === points[0].v);
  const sparse = (history?.length ?? 0) <= 1;
  // Nothing to plot yet: a new account with no money and no history.
  const empty = current === 0 && sparse;

  const ranges = !empty && (
    <div className="flex rounded-full bg-muted p-1">
      {RANGES.map((r) => (
        <button
          key={r.key}
          onClick={() => setRange(r.key)}
          className={`px-3 py-1 text-[12px] font-medium rounded-full transition-all ${
            range === r.key ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {r.key}
        </button>
      ))}
    </div>
  );

  const chart = !empty && (
    <div className="mt-4 h-52 -mx-2">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
          <defs>
            <linearGradient id="pfFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={stroke} stopOpacity={0.25} />
              <stop offset="100%" stopColor={stroke} stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]}
            tickFormatter={fmtTick} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={40} />
          <YAxis hide domain={flat ? [(d: number) => d * 0.9, (d: number) => d * 1.1 || 1] : ["dataMin", "dataMax"]} />
          <Tooltip
            cursor={{ stroke: "hsl(var(--border))" }}
            contentStyle={{ borderRadius: 12, border: "1px solid hsl(var(--border))", fontSize: 12 }}
            labelFormatter={(t) => new Date(Number(t)).toLocaleString()}
            formatter={(v: number) => [format(v), "Balance"]}
          />
          <Area type="stepAfter" dataKey="v" stroke={stroke} strokeWidth={2} fill="url(#pfFill)" isAnimationActive animationDuration={700} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );

  const sparseNote = sparse && (
    <p className="mt-2 text-[12px] text-muted-foreground">
      Your chart builds up as your balance changes — new deposits, profits and withdrawals will appear here.
    </p>
  );

  if (bento) {
    const skel = <span className="inline-block h-9 w-36 rounded bg-white/20 animate-pulse" />;
    return (
      <div className="space-y-3">
        <div className="rounded-3xl bg-primary text-primary-foreground p-5 shadow-lg shadow-primary/20">
          <p className="text-[11px] uppercase tracking-wider text-primary-foreground/70">Total balance</p>
          <p className="font-display text-4xl sm:text-5xl font-semibold tracking-tight mt-1">{ready ? format(current) : skel}</p>
          {ready && !empty && (
            <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1 text-[12px] font-semibold">
              {up ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
              {up ? "+" : "-"}{format(Math.abs(change))}{pts_pct(pct)}
              <span className="font-normal opacity-80">· {range === "All" ? "all time" : `past ${range}`}</span>
            </span>
          )}
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-[13px]">
            <span className="text-primary-foreground/70">Profit <b className="text-primary-foreground font-semibold">{ready ? format(Number(profile?.profit ?? 0)) : "—"}</b></span>
            <span className="text-primary-foreground/70">Deposit <b className="text-primary-foreground font-semibold">{ready ? format(Number(profile?.deposit ?? 0)) : "—"}</b></span>
          </div>
          {actions && <div className="mt-4">{actions}</div>}
        </div>
        {children}
        {!empty && (
          <div className="rounded-3xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="font-medium text-[14px]">Portfolio</p>
              <select
                value={range}
                onChange={(e) => setRange(e.target.value as typeof range)}
                aria-label="Chart range"
                className="rounded-full bg-muted px-3 py-1 text-[12px] font-medium text-foreground border-0 outline-none cursor-pointer"
              >
                {RANGES.map((r) => <option key={r.key} value={r.key}>{r.key === "All" ? "All time" : `Past ${r.key}`}</option>)}
              </select>
            </div>
            {chart}
            {sparseNote}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] text-muted-foreground uppercase tracking-wider mb-1">Total balance</p>
          <p className="font-display text-4xl font-medium tracking-tight">
            {ready ? format(current) : <span className="inline-block h-8 w-32 rounded bg-muted animate-pulse" />}
          </p>
          {ready && !empty && (
            <p className={`mt-1 inline-flex items-center gap-1 text-[13px] font-medium ${up ? "text-emerald-600" : "text-red-600"}`}>
              {up ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownRight className="w-4 h-4" />}
              {up ? "+" : "-"}{format(Math.abs(change))}
              {pts_pct(pct)}
              <span className="text-muted-foreground font-normal">· {range === "All" ? "all time" : `past ${range}`}</span>
            </p>
          )}
        </div>
        {!empty && <div className="flex rounded-full bg-muted p-1">
          {RANGES.map((r) => (
            <button
              key={r.key}
              onClick={() => setRange(r.key)}
              className={`px-3 py-1 text-[12px] font-medium rounded-full transition-all ${
                range === r.key ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {r.key}
            </button>
          ))}
        </div>}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 text-[13px]">
        <div>
          <p className="text-[11px] text-muted-foreground uppercase tracking-wider">Profit</p>
          <p className="font-medium text-emerald-600">{ready ? format(Number(profile?.profit ?? 0)) : "—"}</p>
        </div>
        <div>
          <p className="text-[11px] text-muted-foreground uppercase tracking-wider">Deposit</p>
          <p className="font-medium">{ready ? format(Number(profile?.deposit ?? 0)) : "—"}</p>
        </div>
      </div>

      {!empty && <div className="mt-4 h-52 -mx-2">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={points} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
            <defs>
              <linearGradient id="pfFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={stroke} stopOpacity={0.25} />
                <stop offset="100%" stopColor={stroke} stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]}
              tickFormatter={fmtTick} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={40} />
            <YAxis hide domain={flat ? [(d: number) => d * 0.9, (d: number) => d * 1.1 || 1] : ["dataMin", "dataMax"]} />
            <Tooltip
              cursor={{ stroke: "hsl(var(--border))" }}
              contentStyle={{ borderRadius: 12, border: "1px solid hsl(var(--border))", fontSize: 12 }}
              labelFormatter={(t) => new Date(Number(t)).toLocaleString()}
              formatter={(v: number) => [format(v), "Balance"]}
            />
            <Area type="stepAfter" dataKey="v" stroke={stroke} strokeWidth={2} fill="url(#pfFill)" isAnimationActive animationDuration={700} />
          </AreaChart>
        </ResponsiveContainer>
      </div>}

      {sparse && (
        <p className="mt-2 text-[12px] text-muted-foreground">
          Your chart builds up as your balance changes — new deposits, profits and withdrawals will appear here.
        </p>
      )}
    </div>
  );
};

function pts_pct(p: number) {
  return Number.isFinite(p) && p !== 0 ? ` (${Math.abs(p).toFixed(2)}%)` : "";
}

export default PortfolioChart;
