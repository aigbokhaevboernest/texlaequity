import { createClient } from "npm:@supabase/supabase-js@2";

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
const SERVICE_KEY = apiKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");

// Checks the 6 digit code. All counting happens in the database under a row
// lock (check_email_code), so wrong guesses cannot be raced past the limit.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

const sha256 = async (s: string) => {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const asUser = createClient(url, ANON_KEY, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: u } = await asUser.auth.getUser();
    if (!u?.user) return json({ ok: false, error: "Please sign in again." }, 401);

    const { code } = await req.json().catch(() => ({}));
    const clean = String(code ?? "").trim();
    if (!/^\d{6}$/.test(clean)) return json({ ok: false, error: "Enter the 6 digit code." });

    const admin = createClient(url, SERVICE_KEY);
    const { data, error } = await admin.rpc("check_email_code", {
      _user: u.user.id,
      _hash: await sha256(`${u.user.id}:${clean}`),
    });
    if (error) return json({ ok: false, error: "Could not check the code. Please try again." }, 500);
    if (data?.ok) return json({ ok: true });

    const msg: Record<string, string> = {
      wrong: `Incorrect code. ${data?.attempts_left ?? 0} ${data?.attempts_left === 1 ? "try" : "tries"} left.`,
      expired: "This code has expired. Request a new one.",
      locked: "Too many wrong attempts. Request a new code.",
      none: "No code was sent yet. Request a new one.",
    };
    return json({ ok: false, code: data?.code, error: msg[data?.code] ?? "Incorrect code." });
  } catch (e) {
    console.error("verify-email-code", (e as Error).message);
    return json({ ok: false, error: "Something went wrong. Please try again." }, 500);
  }
});
