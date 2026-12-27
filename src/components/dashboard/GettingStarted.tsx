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
      const [kyc, dep, stock, cyber, copy] = await Promise.all([
        db.from("kyc_submissions").select("status").eq("user_id", user.id),
        db.from("transactions").select("status").eq("user_id", user.id).eq("type", "deposit").limit(50),
        db.from("stock_orders").select("id", { count: "exact", head: true }).eq("user_id", user.id),
        db.from("cybercab_investments").select("id", { count: "exact", head: true }).eq("user_id", user.id),
        db.from("copy_subscriptions").select("id", { count: "exact", head: true }).eq("user_id", user.id),
      ]);
      if (!alive) return;

      const kycRows: { status: string }[] = kyc.data ?? [];
      const kycState: State = kycRows.some((r) => r.status === "approved") ? "done" : kycRows.length ? "progress" : "todo";

      const depRows: { status: string }[] = dep.data ?? [];
      const depState: State = depRows.some((r) => r.status === "approved") ? "done" : depRows.some((r) => r.status === "pending") ? "progress" : "todo";

      const invested = (stock.count ?? 0) + (cyber.count ?? 0) + (copy.count ?? 0) > 0 || (profile?.account_level && profile.account_level !== "Basic");
      const invState: State = invested ? "done" : "todo";

      setSteps([
        { key: "account", title: "Create your account", hint: "Done — welcome aboard.", to: "/dashboard", state: "done" },
        { key: "kyc", title: "Verify your identity", hint: kycState === "progress" ? "Submitted — under review" : "Complete AML / KYC", to: "/dashboard/kyc", state: kycState },
        { key: "deposit", title: "Make your first deposit", hint: depState === "progress" ? "Pending confirmation" : "Fund your account", to: "/dashboard/deposit", state: depState },
        { key: "invest", title: "Start investing", hint: "Pick a plan, copy an expert or buy Tesla stock", to: "/dashboard/plans", state: invState },
      ]);
    })();
    return () => { alive = false; };
  }, [user?.id, profile?.account_level]);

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
    <section className="rounded-2xl border border-border bg-card p-5 animate-in fade-in duration-300">
      <div className="flex items-start gap-4">
        <div className="relative w-14 h-14 shrink-0">
          <svg viewBox="0 0 52 52" className="w-14 h-14 -rotate-90">
            <circle cx="26" cy="26" r={R} fill="none" strokeWidth="5" className="stroke-muted" />
            <circle cx="26" cy="26" r={R} fill="none" strokeWidth="5" strokeLinecap="round"
              className="stroke-primary transition-all duration-700"
              strokeDasharray={C} strokeDashoffset={C * (1 - pct)} />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-[12px] font-semibold">{doneCount}/{steps.length}</span>
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-display text-lg font-medium">Get started</p>
          <p className="text-[13px] text-muted-foreground">
            {next ? `Next: ${next.title.toLowerCase()}.` : "All set!"}
          </p>
        </div>
        <button onClick={dismiss} aria-label="Hide checklist" className="p-1 -m-1 text-muted-foreground hover:text-foreground">
          <X className="w-4 h-4" />
        </button>
      </div>

      <ul className="mt-4 divide-y divide-border rounded-xl border border-border overflow-hidden">
        {steps.map((s) => (
          <li key={s.key}>
            <Link to={s.to} className="flex items-center gap-3 px-3 py-3 hover:bg-muted/50 transition-colors">
              <span className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                s.state === "done" ? "bg-emerald-500 text-white" : s.state === "progress" ? "bg-amber-500/15 text-amber-600 border border-amber-500/30" : "border border-border text-transparent"
              }`}>
                {s.state === "done" ? <Check className="w-3.5 h-3.5" /> : s.state === "progress" ? <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> : null}
              </span>
              <span className="flex-1 min-w-0">
                <span className={`block text-[13px] font-medium ${s.state === "done" ? "text-muted-foreground line-through" : ""}`}>{s.title}</span>
                <span className="block text-[11px] text-muted-foreground truncate">{s.hint}</span>
              </span>
              {s.state !== "done" && <ChevronRight className="w-4 h-4 text-muted-foreground" />}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
