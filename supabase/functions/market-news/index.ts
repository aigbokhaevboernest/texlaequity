const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type Item = { title: string; publisher: string; link: string; time: number };

// Small in-memory cache so many users don't each hit the news source.
let cache: { at: number; items: Item[] } | null = null;
const TTL_MS = 5 * 60 * 1000;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  try {
    if (cache && Date.now() - cache.at < TTL_MS) return json({ items: cache.items });

    const res = await fetch(
      "https://query1.finance.yahoo.com/v1/finance/search?q=TSLA&newsCount=6&quotesCount=0",
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Accept": "application/json",
        },
      }
    );
    if (!res.ok) throw new Error(`News source returned ${res.status}`);

    const data = await res.json();
    const items: Item[] = (data?.news ?? [])
      .map((n: any) => ({
        title: String(n?.title ?? "").slice(0, 160),
        publisher: String(n?.publisher ?? "").slice(0, 60),
        link: String(n?.link ?? ""),
        time: Number(n?.providerPublishTime ?? 0),
      }))
      // Only plain https links are passed on to the app.
      .filter((n: Item) => n.title && n.link.startsWith("https://"))
      .slice(0, 5);

    cache = { at: Date.now(), items };
    return json({ items });
  } catch (e) {
    // The panel simply hides headlines when this fails.
    return json({ items: [], error: (e as Error).message }, 200);
  }
});
