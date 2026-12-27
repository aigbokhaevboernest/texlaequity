import { Check, ChevronRight } from "lucide-react";

const LEVELS = [
  { name: "Basic", desc: "Where every account starts" },
  { name: "Veteran Account", desc: "For consistent investors ready to grow" },
  { name: "Master Account", desc: "Advanced tools and priority support" },
  { name: "Ultimate Account", desc: "Exclusive benefits and higher returns" },
  { name: "Diamond Account", desc: "Our most prestigious membership tier" },
];

const short = (n: string) => n.replace(" Account", "");

/** Shows every level, where the user is now, and what comes next. Levels are set by the team after an upgrade request. */
export default function LevelLadder({ level, onRequest }: { level?: string | null; onRequest: () => void }) {
  const current = Math.max(0, LEVELS.findIndex((l) => l.name === (level ?? "Basic")));
  const next = LEVELS[current + 1];

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <p className="text-[11px] text-muted-foreground uppercase tracking-wider">Account level</p>
          <p className="font-display text-lg font-medium">{short(LEVELS[current].name)}</p>
        </div>
        {next && (
          <button onClick={onRequest} className="inline-flex items-center gap-1 rounded-full bg-primary/10 hover:bg-primary/20 text-primary px-3 py-1.5 text-[12px] font-semibold transition-colors">
            Request upgrade <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <ol className="flex items-start">
        {LEVELS.map((l, i) => {
          const done = i < current, here = i === current;
          return (
            <li key={l.name} className="flex-1 flex flex-col items-center text-center relative">
              {i > 0 && <span className={`absolute top-3 right-1/2 w-full h-0.5 -z-0 ${i <= current ? "bg-primary" : "bg-border"}`} />}
              <span className={`relative z-10 w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-semibold border-2 transition-colors ${
                done ? "bg-primary border-primary text-primary-foreground"
                : here ? "bg-background border-primary text-primary ring-4 ring-primary/15"
                : "bg-background border-border text-muted-foreground"
              }`}>
                {done ? <Check className="w-3 h-3" /> : i + 1}
              </span>
              <span className={`mt-2 text-[10px] leading-tight ${here ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{short(l.name)}</span>
            </li>
          );
        })}
      </ol>

      <p className="mt-4 text-[12px] text-muted-foreground">
        {next ? <>Next: <span className="text-foreground font-medium">{short(next.name)}</span> — {next.desc}.</> : "You're on our top level."}
      </p>
    </section>
  );
}
