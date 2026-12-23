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
const SERVICE_KEY = apiKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");

// Runs every minute from pg_cron. Credits Flexiq Verve for withdrawals whose
// 1 minute is up, then settles each one. Flexiq ignores a repeated reference,
// so retrying is always safe.
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

// "Withdrawal completed" email, in the same layout as the other emails (the
// page() template from the send-email function, which needs a user login).
const SUPPORT_EMAIL = "support@teslagrowthequity.com";
const SYMBOLS: Record<string, string> = {
  USD: "$", EUR: "€", GBP: "£", JPY: "¥", CNY: "¥", AUD: "A$", CAD: "C$",
  CHF: "CHF", NZD: "NZ$", INR: "₹", RUB: "₽", BRL: "R$", ZAR: "R",
  KRW: "₩", MXN: "MX$", SGD: "S$", HKD: "HK$", SEK: "kr", NOK: "kr",
  DKK: "kr", PLN: "zł", TRY: "₺", AED: "AED", SAR: "SAR", NGN: "₦",
  KES: "KSh", GHS: "GH₵", EGP: "E£", THB: "฿", IDR: "Rp", PHP: "₱",
  VND: "₫", MYR: "RM", ARS: "AR$", CLP: "CL$", COP: "CO$", PEN: "S/",
  CZK: "Kč", HUF: "Ft", RON: "lei", ILS: "₪", PKR: "₨", BDT: "৳",
};
const formatMoney = (amount: number, code?: string | null) => {
  const c = (code ?? "").toUpperCase();
  const symbol = c ? SYMBOLS[c] || c + " " : "";
  return `${symbol}${Number(amount || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
};
const esc = (s: string) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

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
      <img src="${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/app-assets/tesla-wordmark.png" width="200" alt="Tesla Equity" style="display:block;width:200px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none;">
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

// Never throws: a failed email must not affect the withdrawal itself.
async function sendApprovedEmail(db: ReturnType<typeof createClient>, id: string) {
  try {
    const key = Deno.env.get("RESEND_API_KEY");
    if (!key) { console.error("approval email skipped: RESEND_API_KEY not set"); return; }
    const { data: tx } = await db.from("transactions").select("user_id, amount_usd, status, bank_details").eq("id", id).maybeSingle();
    if (tx?.status !== "approved") return;
    const { data: u } = await db.auth.admin.getUserById(tx.user_id);
    const to = u?.user?.email;
    if (!to) { console.error("approval email skipped: no email for user", tx.user_id); return; }
    const { data: prof } = await db.from("profiles").select("full_name, currency").eq("user_id", tx.user_id).maybeSingle();
    const firstName = String(prof?.full_name ?? "").trim().split(" ")[0] || "";
    const amount = formatMoney(tx.amount_usd, prof?.currency);
    const account = String(tx.bank_details?.flexiq_account ?? "");
    const holder = String(tx.bank_details?.flexiq_name ?? "");
    const date = new Date().toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short", timeZone: "UTC" }) + " UTC";
    const subject = "Your withdrawal is completed";
    const details: [string, string][] = [
      ["Amount", amount],
      ["Method", "Flexiq Verve"],
      ["Account name", holder],
      ["Account number", account],
      ["Reference", id],
      ["Date", date],
      ["Status", "Completed"],
    ];
    const shown = details.filter(([, v]) => v);
    const rows = shown.map(([k, v]) =>
      `<tr><td style="padding:10px 12px 10px 0;border-bottom:1px solid #E5E7EB;color:#6B7280;font-size:14px;vertical-align:top;">${k}</td>` +
      `<td align="right" style="padding:10px 0;border-bottom:1px solid #E5E7EB;color:#111827;font-size:14px;font-weight:bold;">${esc(v)}</td></tr>`
    ).join("");
    const html = `<p style="margin:0 0 16px 0;">Your withdrawal of <strong>${amount}</strong> has been approved and completed. The funds have been credited to your Flexiq Verve account.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px 0;">${rows}</table>
<p style="margin:0 0 16px 0;">If you did not make this withdrawal, contact <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> immediately.</p>
<p style="margin:0;">Kind Regards,<br/>Tesla Equity Support Team</p>`;
    // Plain text copy for the admin email log.
    const body = shown.map(([k, v]) => `${k}: ${v}`).join("\n");
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: `Tesla Equity <${SUPPORT_EMAIL}>`, to: [to], subject, html: page(firstName, html) }),
    });
    if (!res.ok) console.error("approval email failed:", res.status, await res.text());
    // Show it in the admin email log, like the admin's own sends.
    const { error } = await db.from("email_log").insert({
      recipient_email: to, recipient_user_id: tx.user_id, subject, body,
      email_type: "payout_approved", status: res.ok ? "sent" : "failed",
    });
    if (error) console.error("approval email log failed:", error.message);
  } catch (e) {
    console.error("approval email error:", (e as Error).message);
  }
}

// Flexiq said no for good: refund the user. Anything else is retried next minute.
const FINAL = new Set(["not_found", "frozen", "no_rate", "bad_account"]);

Deno.serve(async (req) => {
  const secret = Deno.env.get("CRON_SECRET");
  if (!secret || req.headers.get("x-cron-secret") !== secret) return json({ error: "Forbidden" }, 403);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, SERVICE_KEY);
  const { data: rows, error } = await db.rpc("claim_due_flexiq_withdrawals");
  if (error) return json({ error: error.message }, 500);

  let done = 0, failed = 0, retried = 0;
  for (const r of rows ?? []) {
    try {
      const res = await fetch(Deno.env.get("FLEXIQ_BRIDGE_URL")!, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-bridge-secret": Deno.env.get("BRIDGE_SECRET")! },
        body: JSON.stringify({
          action: "credit",
          reference: r.id,
          account_number: r.flexiq_account,
          amount: r.amount,
          currency: r.currency,
          sender: r.sender,
        }),
      });
      const out = await res.json().catch(() => ({}));
      if (out?.ok) {
        const { error: finishErr } = await db.rpc("finish_flexiq_withdrawal", { p_id: r.id, p_ok: true });
        done++;
        if (!finishErr) await sendApprovedEmail(db, r.id);
      } else if (FINAL.has(out?.code)) {
        await db.rpc("finish_flexiq_withdrawal", { p_id: r.id, p_ok: false, p_reason: out?.error ?? out?.code });
        failed++;
      } else {
        await db.rpc("release_flexiq_withdrawal", { p_id: r.id });
        retried++;
      }
    } catch {
      await db.rpc("release_flexiq_withdrawal", { p_id: r.id });
      retried++;
    }
  }
  return json({ done, failed, retried, key: SERVICE_KEY.startsWith("sb_secret_") ? "new" : "legacy" });
});
