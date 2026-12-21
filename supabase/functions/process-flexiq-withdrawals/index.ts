import { createClient } from "npm:@supabase/supabase-js@2";

// Runs every minute from pg_cron. Credits Flexiq Verve for withdrawals whose
// 1 minute is up, then settles each one. Flexiq ignores a repeated reference,
// so retrying is always safe.
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

// Flexiq said no for good: refund the user. Anything else is retried next minute.
// Tell the Tesla Equity user their Flexiq Verve withdrawal has been credited.
// Never throws: a failed email must not affect the credit itself.
async function sendCreditedEmail(db: ReturnType<typeof createClient>, r: any) {
  try {
    const key = Deno.env.get("RESEND_API_KEY");
    if (!key) { console.error("credited email skipped: RESEND_API_KEY not set"); return; }
    const { data: u } = await db.auth.admin.getUserById(r.user_id);
    const to = u?.user?.email;
    if (!to) { console.error("credited email skipped: no email for user", r.user_id); return; }
    const amount = Number(r.amount).toFixed(2);
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "support@teslagrowthequity.com",
        to: [to],
        subject: "Withdrawal Credited",
        html: `<p style="margin:0 0 8px 0;">Your withdrawal of $${amount} USD has been credited to Flexiq Verve account ${r.flexiq_account}.</p>
<p style="margin:0;">Kind Regards,<br/>Tesla Equity Support Team</p>`,
      }),
    });
    if (!res.ok) console.error("credited email failed:", res.status, await res.text());
  } catch (e) {
    console.error("credited email error:", (e as Error).message);
  }
}

const FINAL = new Set(["not_found", "frozen", "no_rate", "bad_account"]);

Deno.serve(async (req) => {
  const secret = Deno.env.get("CRON_SECRET");
  if (!secret || req.headers.get("x-cron-secret") !== secret) return json({ error: "Forbidden" }, 403);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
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
        await db.rpc("finish_flexiq_withdrawal", { p_id: r.id, p_ok: true });
        done++;
        await sendCreditedEmail(db, r);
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
  return json({ done, failed, retried });
});
