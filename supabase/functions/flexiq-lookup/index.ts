import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

// Current API keys first; the older ones only if no current key exists.
const apiKey = (name: string, legacy: string): string => {
  try {
    const all = JSON.parse(Deno.env.get(name) ?? "{}");
    const found = [all.default, ...Object.values(all)].find((k) => typeof k === "string" && k);
    if (found) return found as string;
  } catch { /* not set */ }
  return Deno.env.get(legacy)!;
};
const ANON_KEY = apiKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");

// Signed-in Tesla Equity users look up a Flexiq Verve account number.
// The browser never talks to Flexiq directly and never sees the shared secret.
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const asUser = createClient(Deno.env.get("SUPABASE_URL")!, ANON_KEY, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: u } = await asUser.auth.getUser();
    if (!u?.user) return json({ ok: false, error: "Please sign in again." }, 401);

    const { account_number } = await req.json();
    const res = await fetch(Deno.env.get("FLEXIQ_BRIDGE_URL")!, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-bridge-secret": Deno.env.get("BRIDGE_SECRET")! },
      body: JSON.stringify({ action: "lookup", account_number }),
    });
    return json(await res.json());
  } catch (e) {
    return json({ ok: false, error: (e as Error).message }, 500);
  }
});
