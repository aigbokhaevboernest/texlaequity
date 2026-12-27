import { useEffect, useState } from "react";
import { Check, X, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

interface Ev { status: string; created_at: string }

type StepState = "done" | "active" | "todo" | "failed";
interface Step { label: string; state: StepState; at?: string | null }

const fmt = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : null;

/** Builds the 4 steps from the current status plus recorded status changes. */
export function buildSteps(status: string, createdAt: string, events: Ev[], creditAt?: string | null): Step[] {
  const when = (s: string) => events.find((e) => e.status === s)?.created_at ?? null;
  const verifiedAt = when("pending");
  const sentAt = when("approved");

  const bad = ["failed", "rejected"].includes(status);
  const cancelled = status === "cancelled";
  const reachedVerified = ["pending", "approved"].includes(status) || bad && !!verifiedAt;
  const sent = status === "approved";

  const steps: Step[] = [
    { label: "Requested", state: "done", at: createdAt },
    { label: "Verified", state: reachedVerified ? "done" : status === "awaiting_code" ? "active" : "todo", at: verifiedAt },
    {
      label: "Processing",
      state: sent ? "done" : status === "pending" ? "active" : "todo",
      at: status === "pending" && creditAt ? creditAt : null,
    },
    { label: "Sent", state: sent ? "done" : "todo", at: sentAt },
  ];
  if (cancelled) steps[1] = { ...steps[1], state: "todo" };
  if (bad) steps[reachedVerified ? 2 : 1] = { ...steps[reachedVerified ? 2 : 1], label: status === "rejected" ? "Rejected" : "Failed", state: "failed" };
  return steps;
}

export default function WithdrawalTracker({
  txId, status, createdAt, creditAt,
}: { txId: string; status: string; createdAt: string; creditAt?: string | null }) {
  const [events, setEvents] = useState<Ev[] | null>(null);

  useEffect(() => {
    let alive = true;
    (supabase as any)
      .from("transaction_events")
      .select("status, created_at")
      .eq("tx_id", txId)
      .order("created_at", { ascending: true })
      .then(({ data }: any) => { if (alive) setEvents((data ?? []) as Ev[]); });
    return () => { alive = false; };
  }, [txId, status]);

  const steps = buildSteps(status, createdAt, events ?? [], creditAt);

  return (
    <ol className="space-y-0">
      {steps.map((s, i) => {
        const last = i === steps.length - 1;
        const dot =
          s.state === "done" ? "bg-emerald-500 text-white"
          : s.state === "active" ? "bg-primary text-primary-foreground"
          : s.state === "failed" ? "bg-red-500 text-white"
          : "bg-muted text-muted-foreground";
        return (
          <li key={s.label} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${dot}`}>
                {s.state === "done" ? <Check className="w-3.5 h-3.5" />
                  : s.state === "failed" ? <X className="w-3.5 h-3.5" />
                  : s.state === "active" ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  : <span className="w-1.5 h-1.5 rounded-full bg-current opacity-50" />}
              </span>
              {!last && <span className={`w-px flex-1 min-h-[22px] ${s.state === "done" ? "bg-emerald-500/60" : "bg-border"}`} />}
            </div>
            <div className="pb-4 -mt-0.5">
              <p className={`text-[13px] font-medium ${s.state === "todo" ? "text-muted-foreground" : ""}`}>{s.label}</p>
              {s.at && <p className="text-[11px] text-muted-foreground">{s.state === "active" && s.label === "Processing" ? "Expected " : ""}{fmt(s.at)}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
