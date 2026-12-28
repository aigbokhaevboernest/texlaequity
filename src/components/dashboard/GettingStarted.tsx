import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronRight, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/contexts/ProfileContext";

type State = "done" | "progress" | "todo";
interface Step { key: string; title: string; hint: string; to: string; state: State }

/** Progress ring + checklist for new users. Hides itself once everything is done or dismissed. */
export default function GettingStarted() {
  const { user } = useAuth();
  const { profile } = useProfile();
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [hidden, setHidden] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const dismissKey = user ? `tv:gs-dismissed:${user.id}` : "";

  useEffect(() => {
    if (!dismissKey) return;
    try { setHidden(localStorage.getItem(dismissKey) === "1"); } catch { /* ignore */ }
  }, [dismissKey]);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    (async () => {
      const db = supabase as any;
      const [wd, dep, stock, cyber, copy] = await Promise.all([
        db.from("transactions").select("status").eq("user_id", user.id).eq("type", "withdrawal").limit(50),
        db.from("transactions").select("status").eq("user_id", user.id).eq("type", "deposit").limit(50),
        db.from("stock_orders").select("id", { count: "exact", head: true }).eq("user_id", user.id),
        db.from("cybercab_investments").select("id", { count: "exact", head: true }).eq("user_id", user.id),
        db.from("copy_subscriptions").select("id", { count: "exact", head: true }).eq("user_id", user.id),
      ]);
      if (!alive) return;

      const stateOf = (rows: { status: string }[]): State =>
        rows.some((r) => r.status === "approved" || r.status === "completed") ? "done"
          : rows.some((r) => r.status === "pending") ? "progress" : "todo";
      // Existing accounts may have money recorded by the team without a deposit transaction.
      const hasDeposit = Number(profile?.deposit ?? 0) > 0;
      const depState: State = hasDeposit ? "done" : stateOf(dep.data ?? []);
      const wdState = stateOf(wd.data ?? []);

      const invested = (stock.count ?? 0) + (cyber.count ?? 0) + (copy.count ?? 0) > 0 || Number(profile?.profit ?? 0) > 0 || (profile?.account_level && profile.account_level !== "Basic");

      setSteps([
        { key: "account", title: "Create your account", hint: "Done — welcome aboard.", to: "/dashboard", state: "done" },
        { key: "deposit", title: "Make your first deposit", hint: depState === "progress" ? "Pending confirmation" : "Fund your account", to: "/dashboard/deposit", state: depState },
        { key: "invest", title: "Start investing", hint: "Pick a plan, copy an expert or buy Tesla stock", to: "/dashboard/plans", state: invested ? "done" : "todo" },
        { key: "withdraw", title: "Make your first withdrawal", hint: wdState === "progress" ? "Being processed" : "Cash out your earnings", to: "/dashboard/withdraw", state: wdState },
      ]);
    })();
    return () => { alive = false; };
  }, [user?.id, profile?.account_level, profile?.deposit, profile?.profit]);

  if (hidden || !steps) return null;
  const doneCount = steps.filter((s) => s.state === "done").length;
  if (doneCount === steps.length) return null;

  const pct = doneCount / steps.length;
  const R = 22, C = 2 * Math.PI * R;
  const next = steps.find((s) => s.state !== "done");

  const dismiss = () => {
    setHidden(true);
    try { localStorage.setItem(dismissKey, "1"); } catch { /* ignore */ }
  };

  return (
    <section className="rounded-3xl bg-zinc-950 text-white p-4 animate-in fade-in duration-300 shadow-lg">
      <div className="flex items-center gap-3">
        <button onClick={() => setExpanded((v) => !v)} aria-expanded={expanded} className="flex-1 min-w-0 flex items-center gap-3 text-left">
          <div className="relative w-12 h-12 shrink-0">
            <svg viewBox="0 0 52 52" className="w-12 h-12 -rotate-90">
              <circle cx="26" cy="26" r={R} fill="none" strokeWidth="5" className="stroke-white/15" />
              <circle cx="26" cy="26" r={R} fill="none" strokeWidth="5" strokeLinecap="round"
                className="stroke-primary transition-all duration-700"
                strokeDasharray={C} strokeDashoffset={C * (1 - pct)} />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-[11px] font-bold">{doneCount}/{steps.length}</span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-[15px] leading-tight">{next ? `Next: ${next.title.toLowerCase()}` : "All set!"}</p>
            <p className="text-[12px] text-white/60 truncate">{next?.hint}</p>
          </div>
          <ChevronRight className={`w-5 h-5 text-primary shrink-0 transition-transform ${expanded ? "rotate-90" : ""}`} />
        </button>
        <button onClick={dismiss} aria-label="Hide checklist" className="p-1 text-white/40 hover:text-white shrink-0">
          <X className="w-4 h-4" />
        </button>
      </div>

      {expanded && (
        <ul className="mt-3 divide-y divide-white/10 rounded-2xl border border-white/10 overflow-hidden animate-in fade-in slide-in-from-top-1 duration-200">
          {steps.map((s) => (
            <li key={s.key}>
              <Link to={s.to} className="flex items-center gap-3 px-3 py-3 hover:bg-white/5 transition-colors">
                <span className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                  s.state === "done" ? "bg-emerald-500 text-white" : s.state === "progress" ? "bg-amber-500/20 text-amber-400 border border-amber-500/40" : "border border-white/25 text-transparent"
                }`}>
                  {s.state === "done" ? <Check className="w-3.5 h-3.5" /> : s.state === "progress" ? <span className="w-1.5 h-1.5 rounded-full bg-amber-400" /> : null}
                </span>
                <span className="flex-1 min-w-0">
                  <span className={`block text-[13px] font-medium ${s.state === "done" ? "text-white/50 line-through" : ""}`}>{s.title}</span>
                  <span className="block text-[11px] text-white/50 truncate">{s.hint}</span>
                </span>
                {s.state !== "done" && <ChevronRight className="w-4 h-4 text-white/40" />}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
