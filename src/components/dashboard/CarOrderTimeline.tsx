export type CarOrderEvent = { order_id: string; status: string; created_at: string };

const formatTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export default function CarOrderTimeline({
  status, placedAt, events,
}: { status: string; placedAt: string; events: CarOrderEvent[] }) {
  const decided = status === "approved" || status === "rejected";
  // Latest time the order entered a status.
  const timeOf = (s: string) => [...events].reverse().find((e) => e.status === s)?.created_at;

  const steps = [
    { label: "Order placed", done: true, at: placedAt },
    { label: "Processing", done: status === "processing" || decided, at: timeOf("processing") },
    {
      label: status === "rejected" ? "Not approved" : status === "approved" ? "Approved" : "Approved or not approved",
      done: decided,
      at: decided ? timeOf(status) : undefined,
    },
  ];

  return (
    <ol className="px-4 pb-4 pt-1">
      {steps.map((s, i) => (
        <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
          {i < steps.length - 1 && <span className="absolute left-[5px] top-4 bottom-0 w-px bg-border" />}
          <span
            className={`mt-1 h-[11px] w-[11px] shrink-0 rounded-full border ${
              !s.done ? "border-border bg-card"
                : s.label === "Not approved" ? "border-destructive bg-destructive"
                : "border-foreground bg-foreground"
            }`}
          />
          <div className="text-[12px]">
            <p className={s.done ? "font-medium text-foreground" : "text-muted-foreground"}>{s.label}</p>
            {s.done && <p className="text-muted-foreground">{s.at ? formatTime(s.at) : "Time not recorded"}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
