const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const res = await fetch(
      "https://query1.finance.yahoo.com/v8/finance/chart/TSLA?interval=5m&range=1d",
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Accept": "application/json",
        },
      }
    );

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Yahoo returned ${res.status}: ${text.slice(0, 200)}`);
    }

    const json = await res.json();
    const result = json?.chart?.result?.[0];
    const meta = result?.meta;

    if (!meta) throw new Error("No data in response");

    const price = meta.regularMarketPrice;
    const previousClose = meta.previousClose ?? meta.chartPreviousClose;
    const change = price - previousClose;
    const changePercent = (change / previousClose) * 100;
    const reg = meta.currentTradingPeriod?.regular;
    const nowSec = Math.floor(Date.now() / 1000);
    const marketOpen = reg ? nowSec >= reg.start && nowSec <= reg.end : meta.marketState === "REGULAR";

    // Intraday closes for the small trend line (at most ~48 points). Optional:
    // if anything is missing the quote still works without it.
    let series: number[] = [];
    try {
      const closes: (number | null)[] = result?.indicators?.quote?.[0]?.close ?? [];
      const clean = closes.filter((c): c is number => typeof c === "number" && isFinite(c));
      const step = Math.max(1, Math.ceil(clean.length / 48));
      series = clean.filter((_, i) => i % step === 0 || i === clean.length - 1);
    } catch { /* ignore */ }

    return new Response(
      JSON.stringify({ price, change, changePercent, previousClose, marketOpen, series }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
