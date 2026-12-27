import { useEffect, useState } from "react";
import { Check, X, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

interface Ev { status: string; created_at: string }
type S = "done" | "active" | "todo" | "failed";

const fmt = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : null;

/** Order placed -> Processing -> Approved, using the real status changes recorded for the order. */
export default function CarOrderTimeline({ orderId, status, createdAt }: { orderId: string; status: string; createdAt: string }) {
  const [events, setEvents] = useState<Ev[]>([]);

  useEffect(() => {
    let alive = true;
    (supabase as any)
      .from("car_order_events").select("status, created_at").eq("order_id", orderId).order("created_at", { ascending: true })
      .then(({ data }: any) => { if (alive) setEvents((data ?? []) as Ev[]); });
    return () => { alive = false; };
  }, [orderId, status]);

  const at = (s: string) => events.find((e) => e.status === s)?.created_at ?? null;
  const rejected = status === "rejected";
  const approved = status === "approved";
  const processed = status === "processing" || approved || (rejected && !!at("processing"));

  const steps: { label: string; state: S; at: string | null; note?: string }[] = [
    { label: "Order placed", state: "done", at: createdAt, note: status === "awaiting_deposit" ? "Waiting for your deposit" : undefined },
    { label: "Processing", state: processed ? (status === "processing" ? "active" : "done") : "todo", at: at("processing") },
    rejected
      ? { label: "Not approved", state: "failed", at: at("rejected") }
      : { label: "Approved", state: approved ? "done" : "todo", at: at("approved") },
  ];

  return (
    <ol className="px-4 pb-4 pt-1">
      {steps.map((s, i) => (
        <li key={s.label} className="flex gap-3">
          <div className="flex flex-col items-center">
            <span className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
              s.state === "done" ? "bg-emerald-500 text-white" : s.state === "active" ? "bg-primary text-primary-foreground"
              : s.state === "failed" ? "bg-red-500 text-white" : "bg-muted text-muted-foreground"}`}>
              {s.state === "done" ? <Check className="w-3 h-3" /> : s.state === "failed" ? <X className="w-3 h-3" />
                : s.state === "active" ? <Loader2 className="w-3 h-3 animate-spin" /> : <span className="w-1.5 h-1.5 rounded-full bg-current opacity-50" />}
            </span>
            {i < steps.length - 1 && <span className={`w-px flex-1 min-h-[18px] ${s.state === "done" ? "bg-emerald-500/60" : "bg-border"}`} />}
          </div>
          <div className="pb-3 -mt-0.5">
            <p className={`text-[12px] font-medium ${s.state === "todo" ? "text-muted-foreground" : ""}`}>{s.label}</p>
            {(s.at || s.note) && <p className="text-[11px] text-muted-foreground">{s.note ?? fmt(s.at)}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
