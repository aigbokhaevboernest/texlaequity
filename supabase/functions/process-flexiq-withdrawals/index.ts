import { createClient } from "npm:@supabase/supabase-js@2";

// Runs every minute from pg_cron. Credits Flexiq Verve for withdrawals whose
// 5 minutes are up, then settles each one. Flexiq ignores a repeated reference,
// so retrying is always safe.
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

// Flexiq said no for good: refund the user. Anything else is retried next minute.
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
