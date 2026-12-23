import { createClient } from "npm:@supabase/supabase-js@2";

// Emails the signed-in user a 6 digit code to confirm their address.
// The address always comes from the login token, never from the request.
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

const COOLDOWN_S = 60;       // one email per minute
const MAX_PER_HOUR = 5;      // five emails per hour
const TTL_MS = 15 * 60_000;  // a code lives 15 minutes

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: u } = await asUser.auth.getUser();
    const user = u?.user;
    if (!user?.email) return json({ ok: false, error: "Please sign in again." }, 401);

    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: prof } = await admin
      .from("profiles").select("email_verified, full_name").eq("user_id", user.id).maybeSingle();
    if (prof?.email_verified) return json({ ok: true, already_verified: true });

    const now = Date.now();
    const { data: row } = await admin
      .from("email_verification_codes").select("*").eq("user_id", user.id).maybeSingle();

    let sendCount = 1;
    let windowStarted = new Date(now).toISOString();
    if (row) {
      const since = (now - new Date(row.last_sent_at).getTime()) / 1000;
      if (since < COOLDOWN_S) return json({ ok: true, cooldown: true, retry_after: Math.ceil(COOLDOWN_S - since) });
      const inWindow = now - new Date(row.window_started_at).getTime() < 3_600_000;
      if (inWindow) {
        if (row.send_count >= MAX_PER_HOUR) {
          return json({ ok: false, error: "Too many codes requested. Please try again in an hour." }, 429);
        }
        sendCount = row.send_count + 1;
        windowStarted = row.window_started_at;
      }
    }

    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
    const { error: saveErr } = await admin.from("email_verification_codes").upsert({
      user_id: user.id,
      code_hash: await sha256(`${user.id}:${code}`),
      expires_at: new Date(now + TTL_MS).toISOString(),
      attempts: 0,
      last_sent_at: new Date(now).toISOString(),
      window_started_at: windowStarted,
      send_count: sendCount,
    });
    if (saveErr) return json({ ok: false, error: "Could not create a code. Please try again." }, 500);

    const first = String(prof?.full_name ?? "").trim().split(" ")[0] || "";
    const html = `<!DOCTYPE html><html><body style="margin:0;padding:0;font-family:Arial,sans-serif;background-color:#f9f9f9;">
<div style="background-color:#0A1428;padding:24px;text-align:center;">
<img src="${url}/storage/v1/object/public/app-assets/tesla-wordmark.png" style="height:50px;width:auto;" alt="Tesla Equity"/></div>
<div style="background-color:#ffffff;padding:32px;max-width:600px;margin:0 auto;">
<p style="font-size:16px;color:#111827;">Hello ${first},</p>
<p style="font-size:15px;color:#374151;line-height:1.6;">Use this code to confirm your email address and finish creating your Tesla Equity account:</p>
<p style="font-size:34px;letter-spacing:10px;font-weight:bold;color:#111827;text-align:center;margin:24px 0;">${code}</p>
<p style="font-size:14px;color:#6B7280;line-height:1.6;">The code expires in 15 minutes. If you did not create an account, you can ignore this email. Never share this code with anyone.</p></div>
<div style="background-color:#0A1428;padding:20px;text-align:center;font-size:13px;color:#9CA3AF;">
Need help? <a href="mailto:support@teslagrowthequity.com" style="color:#FF0000;text-decoration:none;">support@teslagrowthequity.com</a></div>
</body></html>`;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}` },
      body: JSON.stringify({
        from: "Tesla Equity <support@teslagrowthequity.com>",
        to: user.email,
        subject: `${code} is your Tesla Equity verification code`,
        html,
      }),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || out?.statusCode >= 400 || out?.error) {
      console.error("verification email failed", res.status, JSON.stringify(out));
      return json({ ok: false, error: "We couldn't send the email. Please try again in a moment." }, 502);
    }
    return json({ ok: true, retry_after: COOLDOWN_S });
  } catch (e) {
    console.error("send-verification-code", (e as Error).message);
    return json({ ok: false, error: "Something went wrong. Please try again." }, 500);
  }
});
