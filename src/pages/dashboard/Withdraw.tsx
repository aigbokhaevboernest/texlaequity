import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { sendEmail } from "@/lib/sendEmail";
import { SUPPORT_EMAIL, COMPANY_NAME } from "@/lib/siteConfig";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Loader2, Bitcoin, Landmark, ShieldAlert, ShieldCheck, Percent, Receipt, Wallet } from "lucide-react";
import { z } from "zod";
import { useLiveData } from "@/hooks/useLiveData";
import { useCurrency } from "@/hooks/useCurrency";
import WithdrawalHistory from "@/components/dashboard/WithdrawalHistory";

const amountSchema = z.coerce.number().positive("Amount must be positive");

type CodeType = "auth" | "cot" | "tax";
interface AccountCode { id: string; code_type: CodeType; code: string; verified: boolean; }

const STEP_ORDER: CodeType[] = ["auth", "cot", "tax"];
const STEP_META: Record<CodeType, { title: string; subtitle: string; icon: typeof ShieldCheck }> = {
auth: { title: "Authentication code", subtitle: "Enter the authentication code assigned to your account by support.", icon: ShieldCheck },
cot:  { title: "COT code", subtitle: "Enter the Cost of Transfer (COT) code assigned to your account.", icon: Percent },
tax:  { title: "Tax code", subtitle: "Enter the Tax code assigned to your account to release this withdrawal.", icon: Receipt },
};

type OtherMethod = "cashapp" | "paypal" | "venmo" | "card";

interface PendingWithdrawalInfo {
  amount: number;
  method: string;
  detailsText: string;
}

const buildMethodDetails = (method: string, body: Record<string, unknown>): string => {
  if (method.startsWith("Crypto")) {
    return `${method} withdrawal to wallet address: ${body.wallet_address ?? ""}`;
  }
  if (method === "Bank transfer") {
    const b = (body.bank_details ?? {}) as { bank_name?: string; account_name?: string; account_no?: string; swift?: string };
    const swiftPart = b.swift ? `, Swift / BIC: ${b.swift}` : "";
    return `Bank transfer to ${b.bank_name ?? ""}, Account name: ${b.account_name ?? ""}, Account number / IBAN: ${b.account_no ?? ""}${swiftPart}`;
  }
  if (method === "Cash App") {
    return `Cash App withdrawal to ${body.cashapp_tag ?? ""}`;
  }
  if (method === "PayPal") {
    return `PayPal withdrawal to ${body.paypal_email ?? ""}`;
  }
  if (method === "Venmo") {
    return `Venmo withdrawal to ${body.venmo_handle ?? ""}`;
  }
  if (method === "Credit Card") {
    return `Card withdrawal to card ending in ${body.card_last4 ?? ""}`;
  }
  return method;
};

export default function Withdraw() {
const { user } = useAuth();
const { format, currency, ready: currencyReady } = useCurrency();
const [submitting, setSubmitting] = useState(false);
const [defaultCode, setDefaultCode] = useState<string | null>(null);
const [firstName, setFirstName] = useState<string>("");
const [historyRefreshKey, setHistoryRefreshKey] = useState(0);

const { data: balanceData, refresh: refreshBalance } = useLiveData(async () => {
if (!user) return { balance: 0 };
const { data } = await supabase
.from("profiles")
.select("total_balance")
.eq("user_id", user.id)
.maybeSingle();
return { balance: data ? Number(data.total_balance) : 0 };
}, [user?.id], { cacheKey: user ? `withdraw-balance:${user.id}` : undefined });
const balance = balanceData?.balance ?? 0;
const balanceReady = balanceData !== null;

useEffect(() => {
  if (!user) return;
  let active = true;
  supabase.from("profiles").select("default_verification_code").eq("user_id", user.id).maybeSingle()
    .then(({ data }) => {
      if (active && data?.default_verification_code) setDefaultCode(data.default_verification_code);
    });
  return () => { active = false; };
}, [user?.id]);

useEffect(() => {
  if (!user) return;
  let active = true;
  supabase.from("profiles").select("full_name").eq("user_id", user.id).maybeSingle()
    .then(({ data }) => {
      const name = (data as any)?.full_name?.trim();
      if (active && name) setFirstName(name.split(" ")[0]);
    });
  return () => { active = false; };
}, [user?.id]);

useEffect(() => {
  if (!user) return;
  const ch = supabase
    .channel(`withdraw-balance-${user.id}`)
    .on("postgres_changes",
      { event: "UPDATE", schema: "public", table: "profiles", filter: `user_id=eq.${user.id}` },
      () => refreshBalance())
    .subscribe();
  return () => { supabase.removeChannel(ch); };
}, [user?.id, refreshBalance]);

const [crypto, setCrypto] = useState({ coin: "BTC", amount: "", address: "" });
const [bank, setBank] = useState({ amount: "", account_name: "", account_no: "", bank_name: "", swift: "" });
const [other, setOther] = useState<{
method: OtherMethod; amount: string;
cashapp_tag: string; paypal_email: string; venmo_handle: string;
card_number: string; card_exp: string; card_cvv: string; card_billing_name: string;
}>({
method: "cashapp", amount: "",
cashapp_tag: "", paypal_email: "", venmo_handle: "",
card_number: "", card_exp: "", card_cvv: "", card_billing_name: "",
});

const [authOpen, setAuthOpen] = useState(false);
const [pendingTxId, setPendingTxId] = useState<string | null>(null);
const [pendingWithdrawalInfo, setPendingWithdrawalInfo] = useState<PendingWithdrawalInfo | null>(null);
const [codes, setCodes] = useState<AccountCode[]>([]);
const [stepIndex, setStepIndex] = useState(0);
const [input, setInput] = useState("");
const [verifying, setVerifying] = useState(false);

const activeSteps = useMemo<CodeType[]>(() => {
const steps: CodeType[] = ["auth"];
if (codes.some((c) => c.code_type === "cot")) steps.push("cot");
if (codes.some((c) => c.code_type === "tax")) steps.push("tax");
return steps;
}, [codes]);

const currentType: CodeType | null = activeSteps[stepIndex] ?? null;
const currentCode = currentType === "auth"
? codes.find((c) => c.code_type === "auth") ?? null
: currentType ? codes.find((c) => c.code_type === currentType) : null;

useEffect(() => {
if (!authOpen || !user) return;
fetchCodes();
}, [authOpen, user?.id]);

const fetchCodes = async () => {
  if (!user) return;
  const { data } = await supabase
    .from("account_withdrawal_codes")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  if (data) {
    const rows: AccountCode[] = [];
    if ((data as any).auth_code) {
      rows.push({
        id: (data as any).id,
        code_type: "auth",
        code: (data as any).auth_code,
        verified: false,
      });
    }
    if ((data as any).cot_required && (data as any).cot_code) {
      rows.push({
        id: (data as any).id,
        code_type: "cot",
        code: (data as any).cot_code,
        verified: false,
      });
    }
    if ((data as any).tax_required && (data as any).tax_code) {
      rows.push({
        id: (data as any).id,
        code_type: "tax",
        code: (data as any).tax_code,
        verified: false,
      });
    }
    setCodes(rows);
  }
};

const submit = async (method: string, body: Record<string, unknown>, amt: string) => {
if (!user) return;
const a = amountSchema.safeParse(amt);
if (!a.success) { toast.error(a.error.errors[0].message); return; }
if (a.data > balance) { toast.error("Insufficient balance"); return; }
setSubmitting(true);
// awaiting_code until the user finishes the code gate — balance is NOT debited yet
const { data, error } = await supabase.from("transactions").insert({
user_id: user.id, type: "withdrawal", method, amount_usd: a.data, status: "awaiting_code", ...body,
} as never).select("id").maybeSingle();
setSubmitting(false);
if (error || !data) { toast.error(error?.message ?? "Failed"); return; }

setPendingWithdrawalInfo({
  amount: a.data,
  method,
  detailsText: buildMethodDetails(method, body),
});

if (user.email) {
  sendEmail({
    email: user.email,
    first_name: firstName,
    subject: "Withdrawal Requested",
    message: `<p style="margin:0 0 8px 0;">You have requested to make a withdrawal of $${a.data.toFixed(2)} USD. Please complete verification below to proceed with your withdrawal.</p>
<p style="margin:0 0 8px 0;">For more information/Compliant, please contact <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> or make use of the Live Chat for Assistance.</p>
<p style="margin:0;">Kind Regards,<br/>${COMPANY_NAME} Support Team</p>`,
  }).catch(() => {});
}

setPendingTxId(data.id);
setInput("");
setStepIndex(0);
setAuthOpen(true);
setHistoryRefreshKey((k) => k + 1);
};

const handleResume = async (txId: string, _txAmount: number) => {
setPendingTxId(txId);
setInput("");
setStepIndex(0);
setAuthOpen(true);

const { data } = await supabase
  .from("transactions")
  .select("*")
  .eq("id", txId)
  .maybeSingle();

if (data) {
  const method = (data as any).method as string;
  const amount = Number((data as any).amount_usd);
  setPendingWithdrawalInfo({
    amount,
    method,
    detailsText: buildMethodDetails(method, data as Record<string, unknown>),
  });
}
};

const verify = async () => {
if (!user || !currentType) return;
const entered = input.trim().toUpperCase();
if (entered.length < 4) { toast.error("Enter the code"); return; }

if (currentType === "auth") {
  const assignedAuth = codes.find((c) => c.code_type === "auth");
  const validCode = assignedAuth
    ? assignedAuth.code.trim().toUpperCase()
    : defaultCode?.trim().toUpperCase();

  if (!validCode) {
    toast.error("No authentication code assigned. Contact support.");
    return;
  }
  if (entered !== validCode) {
    toast.error("Invalid authentication code.");
    return;
  }
  setVerifying(true);
  if (assignedAuth) {
    await supabase.from("account_withdrawal_codes").update({ verified: true }).eq("id", assignedAuth.id);
  }
} else {
  if (!currentCode) { toast.error("No code assigned for this step."); return; }
  if (entered !== currentCode.code.trim().toUpperCase()) {
    toast.error(`Invalid ${STEP_META[currentType].title.toLowerCase()}.`);
    return;
  }
  setVerifying(true);
  await supabase.from("account_withdrawal_codes").update({ verified: true }).eq("id", currentCode.id);
}

const nextIdx = stepIndex + 1;
setInput("");
if (nextIdx >= activeSteps.length) {
  const { data: freshProfile, error: balErr } = await supabase
    .from("profiles")
    .select("total_balance")
    .eq("user_id", user.id)
    .maybeSingle();

  if (balErr || !pendingWithdrawalInfo) {
    setVerifying(false);
    toast.error("Couldn't confirm your balance. Please try again or contact support.");
    return;
  }

  const freshBalance = Number(freshProfile?.total_balance || 0);
  if (pendingWithdrawalInfo.amount > freshBalance) {
    setVerifying(false);
    toast.error("Insufficient balance to complete this withdrawal.");
    return;
  }

  // Debit ONLY after full code-gate verification. Cancelled / awaiting_code never touch balance.
  const { error: debitErr } = await supabase
    .from("profiles")
    .update({ total_balance: freshBalance - pendingWithdrawalInfo.amount } as any)
    .eq("user_id", user.id);

  if (debitErr) {
    setVerifying(false);
    toast.error("Couldn't update your balance. Please try again or contact support.");
    return;
  }

  const { data: updatedTx, error: updateErr } = await supabase
    .from("transactions")
    .update({ auth_code_verified: true, status: "pending" })
    .eq("id", pendingTxId!)
    .select("id, status")
    .maybeSingle();

  if (updateErr || !updatedTx || updatedTx.status !== "pending") {
    console.error("Failed to move withdrawal to pending after verification:", updateErr, updatedTx);
    setVerifying(false);
    toast.error("Verification succeeded and your balance was debited, but we couldn't update your withdrawal status. Please contact support immediately.");
    return;
  }

  setVerifying(false);
  setAuthOpen(false);

  if (user.email && pendingWithdrawalInfo) {
    sendEmail({
      email: user.email,
      first_name: firstName,
      subject: "Withdrawal Request",
      message: `<p style="margin:0 0 8px 0;">This is to inform you that your withdrawal request of $${pendingWithdrawalInfo.amount.toFixed(2)} USD is successful, please wait while we process your request. You will receive a notification regarding the status of your request.</p>
<p style="margin:0 0 8px 0;">${pendingWithdrawalInfo.detailsText}</p>
<p style="margin:0 0 8px 0;">For more information/Compliant, please contact <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> or make use of the Live Chat for Assistance.</p>
<p style="margin:0;">Kind Regards,<br/>${COMPANY_NAME} Support Team</p>`,
    }).catch(() => {});
  }

  setPendingTxId(null);
  setPendingWithdrawalInfo(null);
  refreshBalance();
  setHistoryRefreshKey((k) => k + 1);
  toast.success("codes verified. Withdrawal is under final review.");
} else {
  setStepIndex(nextIdx);
  setVerifying(false);
  toast.success(`${STEP_META[currentType].title} accepted.`);
}
};

const cancelRequest = async () => {
// Cancel before code-gate finishes — no balance change (never debited yet)
if (pendingTxId) await supabase.from("transactions").update({ status: "cancelled" }).eq("id", pendingTxId);
setAuthOpen(false);
setPendingTxId(null);
setPendingWithdrawalInfo(null);
setHistoryRefreshKey((k) => k + 1);
};

const StepIcon = currentType ? STEP_META[currentType].icon : ShieldAlert;

const submitOther = () => {
const m = other.method;
const body: Record<string, unknown> = {};
let label = "";
if (m === "cashapp") {
if (!other.cashapp_tag.trim()) return toast.error("Enter your $cashtag");
body.cashapp_tag = other.cashapp_tag.trim();
label = "Cash App";
} else if (m === "paypal") {
if (!/^\S+@\S+.\S+$/.test(other.paypal_email)) return toast.error("Enter a valid PayPal email");
body.paypal_email = other.paypal_email.trim();
label = "PayPal";
} else if (m === "venmo") {
if (!other.venmo_handle.trim()) return toast.error("Enter your Venmo handle");
body.venmo_handle = other.venmo_handle.trim();
label = "Venmo";
} else if (m === "card") {
if (other.card_number.replace(/\s/g, "").length < 12) return toast.error("Enter a valid card number");
if (!other.card_exp.trim()) return toast.error("Enter expiration date");
if (other.card_cvv.length < 3) return toast.error("Enter CVV");
if (!other.card_billing_name.trim()) return toast.error("Enter billing name");
body.card_number = other.card_number.replace(/\s/g, "");
body.card_exp = other.card_exp.trim();
body.card_cvv = other.card_cvv.trim();
body.card_billing_name = other.card_billing_name.trim();
body.card_last4 = body.card_number.toString().slice(-4);
label = "Credit Card";
}
submit(label, body, other.amount);
};

return (
<div className="space-y-6">
<div>
<p className="label-mono text-muted-foreground mb-2">Cash out</p>
<h1 className="font-display text-3xl font-light tracking-[-0.03em]">Withdraw</h1>
<p className="text-muted-foreground text-[14px] mt-1">
Available balance: {balanceReady && currencyReady ? (
  <span className="text-foreground font-medium">{format(balance)}</span>
) : (
  <span className="inline-block align-middle h-4 w-20 rounded bg-muted animate-pulse" />
)}
</p>
</div>

  <Tabs defaultValue="crypto">
    <TabsList className="grid w-full max-w-2xl grid-cols-3">
      <TabsTrigger value="crypto"><Bitcoin className="w-3.5 h-3.5 mr-1.5" /> Crypto</TabsTrigger>
      <TabsTrigger value="bank"><Landmark className="w-3.5 h-3.5 mr-1.5" /> Bank</TabsTrigger>
      <TabsTrigger value="others"><Wallet className="w-3.5 h-3.5 mr-1.5" /> Others</TabsTrigger>
    </TabsList>

    <TabsContent value="crypto" className="mt-6">
      <div className="rounded-2xl border border-border bg-card p-6 max-w-2xl space-y-5">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <Label htmlFor="w-coin">Coin</Label>
            <select id="w-coin" value={crypto.coin} onChange={(e) => setCrypto({ ...crypto, coin: e.target.value })}
              className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring">
              <option value="BTC">Bitcoin (BTC)</option>
              <option value="ETH">Ethereum (ETH)</option>
              <option value="USDT">Tether (USDT)</option>
            </select>
          </div>
          <div>
            <Label>Amount</Label>
            <Input type="number" inputMode="decimal" placeholder="0.00" value={crypto.amount}
              onChange={(e) => setCrypto({ ...crypto, amount: e.target.value })} />
          </div>
        </div>
        <div>
          <Label>Wallet address</Label>
          <Input placeholder="Paste your wallet address" value={crypto.address}
            onChange={(e) => setCrypto({ ...crypto, address: e.target.value })} />
        </div>
        <Button disabled={submitting} onClick={() => {
          if (!crypto.address.trim()) return toast.error("Enter wallet address");
          submit(`Crypto (${crypto.coin})`, { wallet_address: crypto.address.trim() }, crypto.amount);
        }}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Request withdrawal"}
        </Button>
      </div>
    </TabsContent>

    <TabsContent value="bank" className="mt-6">
      <div className="rounded-2xl border border-border bg-card p-6 max-w-2xl space-y-5">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <Label>Amount</Label>
            <Input type="number" inputMode="decimal" placeholder="0.00" value={bank.amount}
              onChange={(e) => setBank({ ...bank, amount: e.target.value })} />
          </div>
          <div>
            <Label>Bank name</Label>
            <Input value={bank.bank_name} onChange={(e) => setBank({ ...bank, bank_name: e.target.value })} />
          </div>
          <div>
            <Label>Account name</Label>
            <Input value={bank.account_name} onChange={(e) => setBank({ ...bank, account_name: e.target.value })} />
          </div>
          <div>
            <Label>Account number / IBAN</Label>
            <Input value={bank.account_no} onChange={(e) => setBank({ ...bank, account_no: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <Label>Swift / BIC</Label>
            <Input value={bank.swift} onChange={(e) => setBank({ ...bank, swift: e.target.value })} />
          </div>
        </div>
        <Button disabled={submitting} onClick={() => {
          if (!bank.bank_name.trim() || !bank.account_name.trim() || !bank.account_no.trim()) {
            return toast.error("Fill in bank name, account name and account number / IBAN");
          }
          submit("Bank transfer", {
            bank_details: {
              bank_name: bank.bank_name.trim(),
              account_name: bank.account_name.trim(),
              account_no: bank.account_no.trim(),
              swift: bank.swift.trim() || undefined,
            },
          }, bank.amount);
        }}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Request withdrawal"}
        </Button>
      </div>
    </TabsContent>

    <TabsContent value="others" className="mt-6">
      <div className="rounded-2xl border border-border bg-card p-6 max-w-2xl space-y-5">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <Label>Method</Label>
            <select value={other.method} onChange={(e) => setOther({ ...other, method: e.target.value as OtherMethod })}
              className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring">
              <option value="cashapp">Cash App</option>
              <option value="paypal">PayPal</option>
              <option value="venmo">Venmo</option>
              <option value="card">Credit Card</option>
            </select>
          </div>
          <div>
            <Label>Amount</Label>
            <Input type="number" inputMode="decimal" placeholder="0.00" value={other.amount}
              onChange={(e) => setOther({ ...other, amount: e.target.value })} />
          </div>
        </div>
        {other.method === "cashapp" && (
          <div>
            <Label>$Cashtag</Label>
            <Input value={other.cashapp_tag} onChange={(e) => setOther({ ...other, cashapp_tag: e.target.value })} />
          </div>
        )}
        {other.method === "paypal" && (
          <div>
            <Label>PayPal email</Label>
            <Input type="email" value={other.paypal_email} onChange={(e) => setOther({ ...other, paypal_email: e.target.value })} />
          </div>
        )}
        {other.method === "venmo" && (
          <div>
            <Label>Venmo handle</Label>
            <Input value={other.venmo_handle} onChange={(e) => setOther({ ...other, venmo_handle: e.target.value })} />
          </div>
        )}
        {other.method === "card" && (
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <Label>Card number</Label>
              <Input value={other.card_number} onChange={(e) => setOther({ ...other, card_number: e.target.value })} />
            </div>
            <div>
              <Label>Expiry</Label>
              <Input placeholder="MM/YY" value={other.card_exp} onChange={(e) => setOther({ ...other, card_exp: e.target.value })} />
            </div>
            <div>
              <Label>CVV</Label>
              <Input value={other.card_cvv} onChange={(e) => setOther({ ...other, card_cvv: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <Label>Billing name</Label>
              <Input value={other.card_billing_name} onChange={(e) => setOther({ ...other, card_billing_name: e.target.value })} />
            </div>
          </div>
        )}
        <Button disabled={submitting} onClick={submitOther}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Request withdrawal"}
        </Button>
      </div>
    </TabsContent>
  </Tabs>

  <WithdrawalHistory refreshKey={historyRefreshKey} onResume={handleResume} />

  <Dialog open={authOpen} onOpenChange={(o) => { if (!o) void cancelRequest(); }}>
    <DialogContent className="max-w-md rounded-2xl">
      <DialogTitle className="flex items-center gap-2">
        <StepIcon className="h-5 w-5" />
        {currentType ? STEP_META[currentType].title : "Verification"}
      </DialogTitle>
      <p className="text-sm text-muted-foreground">
        {currentType ? STEP_META[currentType].subtitle : "Complete verification to continue."}
      </p>
      <div>
        <Label>Code</Label>
        <Input
          autoFocus
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") void verify(); }}
          placeholder="Enter code"
          className="mt-1 tracking-widest uppercase"
        />
      </div>
      <DialogFooter className="gap-2">
        <Button variant="outline" onClick={() => void cancelRequest()} disabled={verifying}>Cancel</Button>
        <Button onClick={() => void verify()} disabled={verifying}>
          {verifying ? <Loader2 className="h-4 w-4 animate-spin" /> : "Verify"}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</div>
);
}
