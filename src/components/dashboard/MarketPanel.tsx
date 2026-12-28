import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDownRight, ArrowUpRight, ChevronDown, ChevronRight, ExternalLink } from "lucide-react";
import { Line, LineChart, ResponsiveContainer, YAxis } from "recharts";
import { supabase } from "@/integrations/supabase/client";

interface Quote { price: number; change: number; changePercent: number; marketOpen: boolean; series?: number[] }
interface News { title: string; publisher: string; link: string; time: number }

const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function ago(sec: number) {
  if (!sec) return "";
  const s = Math.max(1, Math.floor(Date.now() / 1000 - sec));
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export default function MarketPanel({ collapsible = false, tile = false }: { collapsible?: boolean; tile?: boolean }) {
  const [open, setOpen] = useState(!collapsible);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [failed, setFailed] = useState(false);
  const [news, setNews] = useState<News[]>([]);

  useEffect(() => {
    let alive = true;
    const loadQuote = async () => {
      try {
        const { data, error } = await supabase.functions.invoke("stock-price");
        if (!alive) return;
        if (error || !data || typeof data.price !== "number") { setFailed(true); return; }
        setFailed(false);
        setQuote(data as Quote);
      } catch { if (alive) setFailed(true); }
    };
    void loadQuote();
    const t = setInterval(loadQuote, 60000);

    (async () => {
      try {
        const { data } = await supabase.functions.invoke("market-news");
        if (alive && Array.isArray(data?.items)) setNews(data.items as News[]);
      } catch { /* headlines are optional */ }
    })();
    return () => { alive = false; clearInterval(t); };
  }, []);

  if (failed && !quote) return null; // quietly hide if the price feed is down

  const up = (quote?.change ?? 0) >= 0;
  const color = up ? "hsl(152 60% 38%)" : "hsl(0 72% 50%)";
  const series = (quote?.series ?? []).map((v, i) => ({ i, v }));

  if (tile) {
    return (
      <Link to="/dashboard/tesla-stock" className="rounded-3xl border border-border bg-card p-4 block hover:border-foreground/30 transition-colors">
        <p className="text-[11px] text-muted-foreground uppercase tracking-wider">Tesla</p>
        {quote ? (
          <>
            <p className="font-display text-xl font-semibold tracking-tight mt-1">{usd(quote.price)}</p>
            <p className={`mt-1 inline-flex items-center gap-0.5 text-[12px] font-semibold ${up ? "text-emerald-600" : "text-red-600"}`}>
              {up ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
              {Math.abs(quote.changePercent).toFixed(2)}%
            </p>
          </>
        ) : <div className="skeleton-shimmer h-6 w-24 rounded mt-2" />}
      </Link>
    );
  }

  if (collapsible && !open) {
    return (
      <button onClick={() => setOpen(true)} aria-expanded="false"
        className="w-full rounded-2xl border border-border bg-card px-4 py-3 flex items-center justify-between gap-3 text-left hover:border-foreground/30 transition-colors">
        <span className="min-w-0 flex items-center gap-2 text-[14px]">
          <span className="font-medium">Tesla</span>
          {quote ? (
            <>
              <span className="font-display">{usd(quote.price)}</span>
              <span className={`inline-flex items-center text-[12px] font-medium ${up ? "text-emerald-600" : "text-red-600"}`}>
                {up ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
                {Math.abs(quote.changePercent).toFixed(2)}%
              </span>
            </>
          ) : <span className="skeleton-shimmer h-4 w-24 rounded" />}
        </span>
        <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
      </button>
    );
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      {collapsible && (
        <button onClick={() => setOpen(false)} className="mb-2 -mt-1 ml-auto flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground">
          Hide <ChevronDown className="w-3 h-3 rotate-180" />
        </button>
      )}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mb-1">
            <p className="text-[11px] text-muted-foreground uppercase tracking-wider whitespace-nowrap">Tesla · TSLA</p>
            {quote && (
              <span className={`text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded-full border whitespace-nowrap ${quote.marketOpen ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/30" : "bg-muted text-muted-foreground border-border"}`}>
                {quote.marketOpen ? "Market open" : "Market closed"}
              </span>
            )}
          </div>
          {quote ? (
            <>
              <p className="font-display text-3xl font-medium tracking-tight">{usd(quote.price)}</p>
              <p className={`mt-0.5 inline-flex items-center gap-1 text-[13px] font-medium ${up ? "text-emerald-600" : "text-red-600"}`}>
                {up ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownRight className="w-4 h-4" />}
                {up ? "+" : "-"}{usd(Math.abs(quote.change))} ({Math.abs(quote.changePercent).toFixed(2)}%)
                <span className="text-muted-foreground font-normal">today</span>
              </p>
            </>
          ) : (
            <div className="space-y-2"><div className="skeleton-shimmer h-9 w-36 rounded" /><div className="skeleton-shimmer h-4 w-28 rounded" /></div>
          )}
        </div>
        {series.length > 2 && (
          <div className="w-32 h-14 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={series}>
                <YAxis hide domain={["dataMin", "dataMax"]} />
                <Line type="monotone" dataKey="v" stroke={color} strokeWidth={2} dot={false} isAnimationActive animationDuration={700} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {news.length > 0 && (
        <ul className="mt-4 divide-y divide-border rounded-xl border border-border overflow-hidden">
          {news.map((n) => (
            <li key={n.link}>
              <a href={n.link} target="_blank" rel="noopener noreferrer" className="flex items-start gap-2 px-3 py-2.5 hover:bg-muted/50 transition-colors">
                <span className="flex-1 min-w-0">
                  <span className="block text-[13px] leading-snug">{n.title}</span>
                  <span className="block text-[11px] text-muted-foreground mt-0.5">{n.publisher}{n.time ? ` · ${ago(n.time)}` : ""}</span>
                </span>
                <ExternalLink className="w-3.5 h-3.5 mt-0.5 text-muted-foreground shrink-0" />
              </a>
            </li>
          ))}
        </ul>
      )}

      <Link to="/dashboard/tesla-stock" className="mt-3 inline-flex items-center gap-1 text-[13px] text-primary hover:underline">
        Buy Tesla shares <ChevronRight className="w-3.5 h-3.5" />
      </Link>
    </section>
  );
}
