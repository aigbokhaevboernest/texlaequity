import { useEffect, useState } from "react";
import { displayMethod } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import WithdrawalTracker from "./WithdrawalTracker";
import {
  Dialog, DialogContent, DialogTitle, DialogHeader,
} from "@/components/ui/dialog";

type BankDetails = {
  bank_name?: string; account_name?: string; account_no?: string; swift?: string;
  flexiq_account?: string; flexiq_name?: string;
} | null;

type Row = {
  id: string; amount: number; method: string | null; status: string; created_at: string;
  wallet_address: string | null;
  bank_details: BankDetails;
  cashapp_tag: string | null;
  paypal_email: string | null;
  venmo_handle: string | null;
  // Cards: only the last 4 digits and billing name are ever fetched. The full
  // card number and CVV are deliberately NOT selected, so they can never reach
  // the browser from this screen.
  card_last4: string | null;
  card_billing_name: string | null;
  credit_at: string | null;
};

// Shortens long values (wallet addresses) with an ellipsis in the middle so the
// start and end stay recognisable and the row never overflows the dialog.
const shorten = (s: string, head = 10, tail = 8) =>
  s.length > head + tail + 1 ? `${s.slice(0, head)}…${s.slice(-tail)}` : s;

type Line = { k: string; v: string; short?: boolean };

// Builds the "what the user entered" rows for a withdrawal, per method.
function detailLines(r: Row): Line[] {
  const method = r.method ?? "";
  const b = r.bank_details ?? {};
  const lines: Line[] = [];
  const add = (k: string, v: string | null | undefined, short = false) => {
    if (v && String(v).trim()) lines.push({ k, v: String(v).trim(), short });
  };

  if (method.startsWith("Crypto")) {
    add("Coin", method.split("·")[1]?.trim());
    add("Wallet address", r.wallet_address, true);
  } else if (method === "Flexiq Verve") {
    add("Bank name", "Flexiq Verve");
    add("Account name", b.flexiq_name);
    add("Account number", b.flexiq_account);
  } else if (method === "Bank transfer") {
    add("Bank name", b.bank_name);
    add("Account name", b.account_name);
    add("Account number", b.account_no);
    add("SWIFT/BIC", b.swift);
  } else if (method === "Cash App") {
    add("Cashtag", r.cashapp_tag);
  } else if (method === "PayPal") {
    add("Email", r.paypal_email);
  } else if (method === "Venmo") {
    add("Handle", r.venmo_handle);
  } else if (method === "Credit Card") {
    add("Card", r.card_last4 ? `•••• ${r.card_last4}` : null);
    add("Billing name", r.card_billing_name);
  }
  return lines;
}

interface Props {
  refreshKey: number;
  symbol?: string;
  onResume: (txId: string, txAmount: number) => void;
}

// Light-theme tones — same status colors used in Transactions.tsx, so the
// badges look consistent wherever they appear in the app.
const STATUS_TONES: Record<string, string> = {
  pending: "bg-yellow-500/10 text-yellow-700 border border-yellow-500/20",
  awaiting_code: "bg-yellow-500/10 text-yellow-700 border border-yellow-500/20",
  approved: "bg-emerald-500/10 text-emerald-700 border border-emerald-500/20",
  completed: "bg-emerald-500/10 text-emerald-700 border border-emerald-500/20",
  rejected: "bg-red-500/10 text-red-700 border border-red-500/20",
  failed: "bg-red-500/10 text-red-700 border border-red-500/20",
  cancelled: "bg-muted text-muted-foreground border border-border",
};

function StatusPill({ status }: { status: string }) {
  const tone = STATUS_TONES[status] ?? "bg-muted text-muted-foreground border border-border";
  return (
    <span className={`text-[10px] uppercase tracking-wider px-2 py-1 rounded-full whitespace-nowrap ${tone}`}>
      {status.replace(/_/g, " ")}
    </span>
  );
}

export default function WithdrawalHistory({ refreshKey, onResume }: Props) {
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [detail, setDetail] = useState<Row | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const load = () => supabase
      .from("transactions")
      // amount_usd is the actual column name on this table; aliased to `amount`
      // so the rest of this component can stay unchanged.
      .select("id, amount:amount_usd, method, status, created_at, wallet_address, bank_details, cashapp_tag, paypal_email, venmo_handle, card_last4, card_billing_name, credit_at")
      .eq("user_id", user.id)
      .eq("type", "withdrawal")
      .order("created_at", { ascending: false })
      .then(({ data }) => { if (!cancelled) setRows((data as Row[] | null) ?? []); });
    load();

    const ch = supabase
      .channel(`wd-history-${user.id}`)
      .on("postgres_changes",
        { event: "*", schema: "public", table: "transactions", filter: `user_id=eq.${user.id}` },
        () => load())
      .subscribe();
    return () => { cancelled = true; supabase.removeChannel(ch); };
  }, [user?.id, refreshKey]);

  return (
    <Card className="border-border p-0 overflow-hidden bg-card">
      <div className="px-5 py-4 border-b border-border">
        <h3 className="text-foreground font-bold text-sm">Withdrawal History</h3>
      </div>
      {rows === null && (
        <div className="divide-y divide-border">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="px-4 py-3 flex items-center gap-3">
              <div className="flex-1 space-y-1.5">
                <div className="skeleton-shimmer h-4 w-24" />
                <div className="skeleton-shimmer h-3 w-40" />
              </div>
              <div className="skeleton-shimmer h-5 w-20 rounded-full" />
              <div className="skeleton-shimmer h-8 w-20 rounded-md" />
            </div>
          ))}
        </div>
      )}
      {rows !== null && rows.length === 0 && (
        <div className="p-6 text-center text-muted-foreground text-sm">No withdrawals yet.</div>
      )}
      {rows && rows.length > 0 && (
        <div className="divide-y divide-border">
          {rows.map((r) => {
            // "cancelled"     -> user exited the verification modal before finishing -> Continue (resume same tx)
            // "awaiting_code" -> admin assigned a further code (e.g. COT/tax) -> Continue (resume same tx)
            // anything else (pending, approved, failed, rejected) -> read-only View
            const showResume = r.status === "cancelled" || r.status === "awaiting_code";
            return (
              <div key={r.id} className="px-4 py-3 flex items-center gap-3 text-sm">
                <div className="flex-1 min-w-0">
                  <div className="text-foreground font-semibold tabular-nums">
                    {Number(r.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className="text-[11px] text-muted-foreground truncate">
                    {displayMethod(r.method)} · {new Date(r.created_at).toLocaleString()}
                  </div>
                </div>
                <StatusPill status={r.status} />
                {showResume ? (
                  <Button size="sm" variant="default" onClick={() => onResume(r.id, Number(r.amount))}>
                    Continue
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" className="border-border text-foreground hover:bg-muted" onClick={() => setDetail(r)}>
                    View
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="bg-background text-foreground rounded-2xl border-0 max-w-sm">
          <DialogHeader>
            <DialogTitle>Transaction details</DialogTitle>
          </DialogHeader>
          {detail && (
            <div className="space-y-2 text-sm">
              <div className="pb-2">
                <WithdrawalTracker txId={detail.id} status={detail.status} createdAt={detail.created_at} creditAt={detail.credit_at} />
              </div>
              <DetailRow k="Amount" v={Number(detail.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })} />
              <DetailRow k="Method" v={displayMethod(detail.method)} />
              <DetailRow k="Status" v={detail.status} />
              <DetailRow k="Date" v={new Date(detail.created_at).toLocaleString()} />
              <DetailRow k="Reference" v={detail.id.slice(0, 8).toUpperCase()} />
              {detailLines(detail).map((l) => (
                <DetailRow key={l.k} k={l.k} v={l.short ? shorten(l.v) : l.v} title={l.v} plain />
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

// `plain` keeps user-entered values (emails, cashtags, addresses) exactly as
// typed instead of capitalising them. Values truncate with "…" rather than
// overflowing the dialog; `title` carries the full value for hover/long-press.
const DetailRow = ({ k, v, title, plain }: { k: string; v: string; title?: string; plain?: boolean }) => (
  <div className="flex justify-between gap-4 border-b border-border py-1.5">
    <span className="text-muted-foreground shrink-0">{k}</span>
    <span title={title} className={`font-semibold min-w-0 truncate text-right ${plain ? "" : "capitalize"}`}>{v}</span>
  </div>
);
