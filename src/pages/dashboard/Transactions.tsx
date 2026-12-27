import { useEffect, useState } from "react";
import { displayMethod } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { ArrowDownToLine, ArrowUpFromLine, Download, FileText, Rocket } from "lucide-react";
import { toast } from "sonner";
import { useProfile } from "@/contexts/ProfileContext";
import type { PdfTx } from "@/lib/pdf";
import { useLiveData } from "@/hooks/useLiveData";
import { useCurrency } from "@/hooks/useCurrency";

interface Tx {
  id: string; type: string; method: string; amount_usd: number; status: string; created_at: string;
}

const STATUS_TONES: Record<string, string> = {
  pending: "bg-yellow-500/10 text-yellow-700 border border-yellow-500/20",
  approved: "bg-emerald-500/10 text-emerald-700 border border-emerald-500/20",
  completed: "bg-emerald-500/10 text-emerald-700 border border-emerald-500/20",
  rejected: "bg-red-500/10 text-red-700 border border-red-500/20",
};

type Filter = "all" | "deposit" | "withdrawal" | "investment";
const PERIODS = [
  { key: "30", label: "Last 30 days", days: 30 },
  { key: "90", label: "Last 90 days", days: 90 },
  { key: "all", label: "All time", days: 0 },
] as const;

export default function Transactions() {
  const { user } = useAuth();
  const { profile } = useProfile();
  const { format, currency } = useCurrency() as ReturnType<typeof useCurrency> & { currency?: string };
  const [filter, setFilter] = useState<Filter>("all");
  const [investments, setInvestments] = useState<PdfTx[]>([]);
  const [period, setPeriod] = useState<(typeof PERIODS)[number]["key"]>("30");
  const [busy, setBusy] = useState<string | null>(null);

  // Investments live in their own tables; gather them so receipts and the
  // statement cover everything the user paid for, not just deposits/withdrawals.
  useEffect(() => {
    if (!user) return;
    let alive = true;
    (async () => {
      const [stock, cyber, copy] = await Promise.all([
        (supabase as any).from("stock_orders").select("id, symbol, shares, total_cost, status, created_at").eq("user_id", user.id),
        (supabase as any).from("cybercab_investments").select("id, plan_id, amount_usd, status, created_at").eq("user_id", user.id),
        (supabase as any).from("copy_subscriptions").select("id, plan_name, plan_amount, status, created_at").eq("user_id", user.id),
      ]);
      if (!alive) return;
      const rows: PdfTx[] = [
        ...((stock.data ?? []) as any[]).map((r) => ({ id: r.id, type: "stock purchase", method: `${r.symbol} x ${Number(r.shares)} shares`, amount_usd: Number(r.total_cost), status: r.status, created_at: r.created_at })),
        ...((cyber.data ?? []) as any[]).map((r) => ({ id: r.id, type: "cybercab investment", method: r.plan_id ?? "Cybercab", amount_usd: Number(r.amount_usd), status: r.status, created_at: r.created_at })),
        ...((copy.data ?? []) as any[]).map((r) => ({ id: r.id, type: "copy trading plan", method: r.plan_name ?? "Copy trading", amount_usd: Number(r.plan_amount ?? 0), status: r.status, created_at: r.created_at })),
      ];
      rows.sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
      setInvestments(rows);
    })();
    return () => { alive = false; };
  }, [user?.id]);

  const pdfUser = () => ({
    name: profile?.full_name || profile?.username || "",
    email: user?.email || profile?.email || "",
    currency: (profile as any)?.currency || currency || "USD",
  });

  const receipt = async (t: PdfTx) => {
    setBusy(t.id);
    try {
      const { downloadReceipt } = await import("@/lib/pdf");
      await downloadReceipt(t, pdfUser());
    } catch (e) {
      console.error(e);
      toast.error("Couldn't create the receipt. Please try again.");
    } finally { setBusy(null); }
  };

  const statement = async () => {
    setBusy("statement");
    try {
      const def = PERIODS.find((p) => p.key === period)!;
      const since = def.days ? Date.now() - def.days * 86400e3 : 0;
      const all = [...(txs ?? []) as PdfTx[], ...investments]
        .filter((t) => +new Date(t.created_at) >= since)
        .sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
      const { downloadStatement } = await import("@/lib/pdf");
      await downloadStatement(all, pdfUser(), def.label);
    } catch (e) {
      console.error(e);
      toast.error("Couldn't create the statement. Please try again.");
    } finally { setBusy(null); }
  };
  const { data: txs = [] } = useLiveData<Tx[]>(async () => {
    if (!user) return [];
    const { data } = await supabase.from("transactions").select("*").eq("user_id", user.id).order("created_at", { ascending: false });
    return (data as Tx[] | null) ?? [];
  }, [user?.id]);

  const list = txs ?? [];
  const filtered: PdfTx[] =
    filter === "investment" ? investments
    : filter === "all" ? [...(list as PdfTx[]), ...investments].sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at))
    : (list.filter((t) => t.type === filter) as PdfTx[]);

  return (
    <div className="space-y-6">
      <div>
        <p className="label-mono text-muted-foreground mb-2">History</p>
        <h1 className="font-display text-3xl font-light tracking-[-0.03em]">Transactions</h1>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-3">
        <FileText className="w-4 h-4 text-muted-foreground ml-1" />
        <span className="text-[13px] font-medium mr-auto">Account statement (PDF)</span>
        <select
          value={period}
          onChange={(e) => setPeriod(e.target.value as typeof period)}
          className="h-9 rounded-lg border border-border bg-background text-foreground px-2 text-[13px]"
          style={{ fontSize: 16 }}
          aria-label="Statement period"
        >
          {PERIODS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
        </select>
        <button
          onClick={statement}
          disabled={busy === "statement"}
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-foreground text-background text-[13px] font-medium disabled:opacity-60"
        >
          <Download className="w-4 h-4" /> {busy === "statement" ? "Preparing…" : "Download"}
        </button>
      </div>

      <div className="flex gap-1 border-b border-border">
        {(["all", "deposit", "withdrawal", "investment"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-4 py-2 text-[13px] font-medium capitalize border-b-2 transition-colors ${
              filter === f ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-border bg-card overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-muted-foreground text-sm">No transactions yet.</div>
        ) : (
          filtered.map((t) => (
            <div key={t.id} className="flex items-center justify-between p-4 border-b border-border last:border-0">
              <div className="flex items-center gap-3">
                <div className={`w-9 h-9 rounded-full flex items-center justify-center ${t.type === "deposit" ? "bg-emerald-500/10" : t.type === "withdrawal" ? "bg-red-500/10" : "bg-primary/10"}`}>
                  {t.type === "deposit"
                    ? <ArrowDownToLine className="w-4 h-4 text-emerald-600" />
                    : t.type === "withdrawal"
                    ? <ArrowUpFromLine className="w-4 h-4 text-red-600" />
                    : <Rocket className="w-4 h-4 text-primary" />}
                </div>
                <div>
                  <p className="font-medium text-[14px] capitalize">{t.type} · {displayMethod(t.method as any)}</p>
                  <p className="text-[11px] text-muted-foreground">{new Date(t.created_at).toLocaleString()}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => receipt(t)}
                  disabled={busy === t.id}
                  aria-label="Download receipt"
                  title="Download receipt (PDF)"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                </button>
                <span className="font-display font-medium text-[14px]">{format(Number(t.amount_usd))}</span>
                <span className={`text-[10px] uppercase tracking-wider px-2 py-1 rounded-full ${STATUS_TONES[t.status] ?? "bg-muted"}`}>
                  {t.status}
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}