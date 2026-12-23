import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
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

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const LOGO = "https://vvohhdltxfengpcpbxyh.supabase.co/storage/v1/object/public/app-assets/tesla-wordmark.png";
const SUPPORT_EMAIL = "support@teslagrowthequity.com";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const esc = (s: string) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Table based layout that never gets wider than the phone screen. The logo
// file is a very wide strip (1425x113), so it is sized by WIDTH.
const page = (firstName: string, body: string) => `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
</head>
<body style="margin:0;padding:0;background-color:#f4f5f7;-webkit-text-size-adjust:100%;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f4f5f7;">
<tr><td align="center" style="padding:16px 12px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
    <tr><td align="center" bgcolor="#0A1428" style="background-color:#0A1428;padding:24px 16px;">
      <img src="${LOGO}" width="200" alt="Tesla Equity" style="display:block;width:200px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none;">
    </td></tr>
    <tr><td bgcolor="#ffffff" style="background-color:#ffffff;padding:28px 24px;font-family:Arial,Helvetica,sans-serif;word-break:break-word;overflow-wrap:anywhere;">
      <p style="margin:0 0 14px 0;font-size:16px;line-height:1.5;color:#111827;">Hello ${esc(firstName)},</p>
      <div style="font-size:15px;line-height:1.6;color:#374151;">${body}</div>
    </td></tr>
    <tr><td align="center" bgcolor="#0A1428" style="background-color:#0A1428;padding:20px 16px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.5;color:#9CA3AF;">
      Need more help? We're here to help you out &mdash;
      <a href="mailto:${SUPPORT_EMAIL}" style="color:#FF0000;text-decoration:none;">${SUPPORT_EMAIL}</a>
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    // Who is calling? (verify_jwt already rejects requests with no valid login.)
    const url = Deno.env.get("SUPABASE_URL")!;
    const asUser = createClient(url, ANON_KEY, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: u } = await asUser.auth.getUser();
    const caller = u?.user;
    if (!caller) return reply({ ok: false, error: "Please sign in again." }, 401);

    const { to, first_name = "", subject, message } = await req.json();

    const recipients: string[] = (Array.isArray(to) ? to : [to])
      .map((r) => String(r ?? "").trim().toLowerCase())
      .filter(Boolean);
    if (recipients.length === 0 || recipients.length > 5) return reply({ ok: false, error: "Invalid recipient." }, 400);
    if (String(subject ?? "").length > 200 || String(message ?? "").length > 20000) {
      return reply({ ok: false, error: "Message too long." }, 400);
    }

    // Admins may email anyone (they notify users). Everyone else may only email
    // their own address or the support inbox, so this cannot be used to send
    // messages that look like they come from the company to other people.
    const admin = createClient(url, SERVICE_KEY);
    const { data: roleRow } = await admin
      .from("user_roles").select("role").eq("user_id", caller.id).eq("role", "admin").maybeSingle();
    if (!roleRow) {
      const own = String(caller.email ?? "").toLowerCase();
      const allowed = recipients.every((r) => r === own || r === SUPPORT_EMAIL);
      if (!allowed) {
        console.error("send-email blocked: non-admin tried to email another address", caller.id);
        return reply({ ok: false, error: "Not allowed to email this address." }, 403);
      }
    }

    const html = page(first_name, message ? String(message).replace(/\n/g, "<br/>") : "");

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: "Tesla Equity <support@teslagrowthequity.com>",
        to: recipients,
        subject,
        html,
      }),
    });

    const data = await res.json();
    return reply(data);
  } catch (error) {
    return reply({ error: (error as Error).message }, 500);
  }
});
