import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

// Signed-in Tesla Equity users look up a Flexiq Verve account number.
// The browser never talks to Flexiq directly and never sees the shared secret.
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const asUser = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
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
