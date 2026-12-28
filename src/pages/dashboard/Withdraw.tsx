import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import SavedAccounts, { type Savable, type SavedAccount } from "@/components/dashboard/SavedAccounts";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { sendEmail } from "@/lib/sendEmail";
import { SUPPORT_EMAIL, COMPANY_NAME } from "@/lib/siteConfig";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "sonner";
import { AnimatePresence, motion } from "framer-motion";
import { EASE } from "@/lib/motion";
import { Check, Loader2, Bitcoin, Landmark, ShieldAlert, ShieldCheck, Percent, Receipt, Wallet } from "lucide-react";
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

// Withdrawal limits set by admin on the user's profile. null = no limit.
interface WithdrawalLimits {
  min: number | null;
  max: number | null;
  daily: number | null;
}
const NO_LIMITS: WithdrawalLimits = { min: null, max: null, daily: null };

const toLimit = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

// Statuses that do NOT count toward the daily limit (money never left / was returned).
const NON_COUNTING_STATUSES = "(awaiting_code,cancelled,canceled,failed,rejected)";

// Details carried from the initial "withdrawal requested" step through to the
// "withdrawal successful" email sent once verification completes.
interface PendingWithdrawalInfo {
  amount: number;
  method: string;
  detailsText: string;
}

// Builds a single, human-readable line describing where the funds are being
// sent, tailored per method. Bank/crypto/other handles show in full; card
// numbers are masked to the last 4 digits.
const buildMethodDetails = (method: string, body: Record<string, unknown>): string => {
  if (method.startsWith("Crypto")) {
    return `${method} withdrawal to wallet address: ${body.wallet_address ?? ""}`;
  }
  if (method === "Bank transfer") {
    const b = (body.bank_details ?? {}) as { bank_name?: string; account_name?: string; account_no?: string; swift?: string };
    const swiftPart = b.swift ? `, SWIFT/IBAN: ${b.swift}` : "";
    return `Bank transfer to ${b.bank_name ?? ""}, Account name: ${b.account_name ?? ""}, Account number: ${b.account_no ?? ""}${swiftPart}`;
  }
  if (method === "Flexiq Verve") {
    const b = (body.bank_details ?? {}) as { flexiq_account?: string; flexiq_name?: string };
    return `Bank payment to account ${b.flexiq_account ?? ""}${b.flexiq_name ? ` (${b.flexiq_name})` : ""}. It is credited to the account automatically after verification.`;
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

// Wraps content whose height changes (the account-check card appearing, swapping
// or leaving). The height glides to the new value instead of snapping, so the
// fields and button below move smoothly instead of jumping.
function SmoothHeight({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setH(el.offsetHeight);
    const ro = new ResizeObserver(() => setH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <motion.div initial={false} animate={{ height: h }} transition={{ duration: 0.4, ease: EASE }}
      className="-m-1 overflow-hidden">
      <div ref={ref} className="relative p-1">{children}</div>
    </motion.div>
  );
}

export default function Withdraw() {
const { user } = useAuth();
const { format, currency, ready: currencyReady } = useCurrency();
const [submitting, setSubmitting] = useState(false);
const [defaultCode, setDefaultCode] = useState<string | null>(null);
const [firstName, setFirstName] = useState<string>("");
const [limits, setLimits] = useState<WithdrawalLimits>(NO_LIMITS);

// Bumped after a withdrawal is created/verified so WithdrawalHistory reloads
// immediately instead of waiting on its own realtime subscription.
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

// Fetches the latest admin-set limits straight from the profile. Returns null
// if the lookup fails so callers can fail closed instead of skipping the check.
const fetchLimits = async (): Promise<WithdrawalLimits | null> => {
  if (!user) return null;
  const { data, error } = await (supabase as any)
    .from("profiles")
    .select("withdraw_min_amount, withdraw_max_amount, withdraw_daily_limit")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) return null;
  return {
    min: toLimit(data?.withdraw_min_amount),
    max: toLimit(data?.withdraw_max_amount),
    daily: toLimit(data?.withdraw_daily_limit),
  };
};

// Validates an amount against the user's limits using FRESH data (admin may
// have changed them since the page loaded). Returns an error message, or null
// when the withdrawal is allowed. `excludeTxId` keeps the withdrawal being
// verified from counting against its own daily total.
const checkLimits = async (amt: number, excludeTxId?: string): Promise<string | null> => {
  if (!user) return "Not signed in.";
  const l = await fetchLimits();
  if (!l) return "Couldn't verify your withdrawal limits. Please try again.";
  setLimits(l);

  if (l.min !== null && amt < l.min) {
    return `The minimum withdrawal amount is ${format(l.min)}.`;
  }
  if (l.max !== null && amt > l.max) {
    return `The maximum amount per withdrawal is ${format(l.max)}.`;
  }
  if (l.daily !== null) {
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);

    let q = (supabase as any)
      .from("transactions")
      .select("amount_usd")
      .eq("user_id", user.id)
      .eq("type", "withdrawal")
      .gte("created_at", startOfDay.toISOString())
      .not("status", "in", NON_COUNTING_STATUSES);
    if (excludeTxId) q = q.neq("id", excludeTxId);

    const { data: rows, error } = await q;
    if (error) return "Couldn't verify your daily withdrawal limit. Please try again.";

    const usedToday = ((rows as any[]) ?? []).reduce((s, r) => s + Math.abs(Number(r.amount_usd) || 0), 0);
    if (usedToday + amt > l.daily + 0.000001) {
      const remaining = Math.max(0, l.daily - usedToday);
      return remaining > 0
        ? `Daily withdrawal limit exceeded. You can withdraw up to ${format(remaining)} more today.`
        : `You've reached your daily withdrawal limit of ${format(l.daily)}. Please try again tomorrow.`;
    }
  }
  return null;
};

// Load default verification code once per user (separate from balance fetcher
// so input doesn't re-render whenever balance refreshes).
useEffect(() => {
  if (!user) return;
  let active = true;
  supabase.from("profiles").select("default_verification_code").eq("user_id", user.id).maybeSingle()
    .then(({ data }) => {
      if (active && data?.default_verification_code) setDefaultCode(data.default_verification_code);
    });
  return () => { active = false; };
}, [user?.id]);

// Load withdrawal limits for display (they are re-checked fresh on submit/verify).
useEffect(() => {
  if (!user) return;
  let active = true;
  fetchLimits().then((l) => { if (active && l) setLimits(l); });
  return () => { active = false; };
}, [user?.id]);

// Load first name for personalized email greetings.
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

// refreshBalance is a new function on every render; keep the latest one in a
// ref so the effects below don't tear down and re-create their subscriptions
// (and miss events) each time the balance changes.
const refreshBalanceRef = useRef(refreshBalance);
refreshBalanceRef.current = refreshBalance;

// Realtime: reflect balance / limit changes from admin or anywhere else.
useEffect(() => {
  if (!user) return;
  const ch = supabase
    .channel(`withdraw-balance-${user.id}`)
    .on("postgres_changes",
      { event: "UPDATE", schema: "public", table: "profiles", filter: `user_id=eq.${user.id}` },
      () => {
        refreshBalanceRef.current();
        fetchLimits().then((l) => { if (l) setLimits(l); });
      })
    .subscribe();
  return () => { supabase.removeChannel(ch); };
}, [user?.id]);

// The balance is cached in localStorage for instant paint and nothing polls, so
// re-fetch whenever the tab comes back into view. A missed realtime event or an
// admin change made while the tab was in the background can't leave a stale
// "Available balance" on screen.
useEffect(() => {
  if (!user) return;
  const onVisible = () => {
    if (document.visibilityState === "visible") refreshBalanceRef.current();
  };
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("focus", onVisible);
  return () => {
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("focus", onVisible);
  };
}, [user?.id]);


const [tab, setTab] = useState("crypto");
const [crypto, setCrypto] = useState({ coin: "BTC", amount: "", address: "" });
const [fxChecking, setFxChecking] = useState(false);
const fxDismissed = useRef<string>("");
const [fxCandidate, setFxCandidate] = useState<{ name: string; email: string; avatar_url: string | null } | null>(null);
const [fxConfirmed, setFxConfirmed] = useState<{ account: string; name: string; email: string; avatar_url: string | null } | null>(null);
const [fxPopup, setFxPopup] = useState(false);
const [fxNote, setFxNote] = useState<string>("");
const fxReq = useRef(0);
const fxAutofilled = useRef(false);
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

// always include auth as first step, then any additional codes assigned
const activeSteps = useMemo<CodeType[]>(() => {
const steps: CodeType[] = ["auth"]; // auth always required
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


// Typing an account number in the Bank tab quietly checks whether it is a
// Flexiq Verve account. If it is, a popup asks the user to confirm the person.
const bankAcct = bank.account_no.replace(/\D/g, "");
useEffect(() => {
  if (fxConfirmed && fxConfirmed.account !== bankAcct) {
    setFxConfirmed(null);
    // The number changed after confirming: take back the details we filled in.
    if (fxAutofilled.current) {
      fxAutofilled.current = false;
      setBank((b) => ({ ...b, bank_name: "", account_name: "" }));
    }
  }
  setFxNote("");
  if (bankAcct.length < 10 || bankAcct.length > 20) { fxReq.current++; setFxChecking(false); setFxPopup(false); return; }
  if (fxConfirmed?.account === bankAcct || fxDismissed.current === bankAcct) return;

  // Open the popup straight away (loading state) and fill it in when the
  // answer arrives. `req` ignores answers for an account number the user
  // has already typed over.
  const req = ++fxReq.current;
  setFxCandidate(null);
  setFxChecking(true);
  setFxPopup(true);
  (async () => {
    let data: any = null;
    try {
      const res = await supabase.functions.invoke("flexiq-lookup", { body: { account_number: bankAcct } });
      data = res.data;
    } catch { /* handled below */ }
    if (req !== fxReq.current) return;
    setFxChecking(false);
    if (data?.ok) {
      setFxCandidate({ name: data.name, email: data.email, avatar_url: data.avatar_url ?? null });
    } else {
      setFxPopup(false);
      fxDismissed.current = bankAcct;
      setFxNote(
        data?.code === "not_found" ? ""
        : data?.code === "frozen" ? "This account cannot receive funds right now."
        : "Couldn't verify this account. Check your connection and re-enter the number to try again."
      );
    }
  })();
}, [bankAcct]);

const submit = async (method: string, body: Record<string, unknown>, amt: string) => {
if (!user) return;
const a = amountSchema.safeParse(amt);
if (!a.success) { toast.error(a.error.errors[0].message); return; }
if (a.data > balance) { toast.error("Insufficient balance"); return; }
setSubmitting(true);

// Admin-set limits (min / max per withdrawal, daily total) — checked against fresh data.
const limitError = await checkLimits(a.data);
if (limitError) {
  setSubmitting(false);
  toast.error(limitError);
  return;
}

const { data, error } = await supabase.from("transactions").insert({
user_id: user.id, type: "withdrawal", method, amount_usd: a.data, status: "awaiting_code", ...body,
} as never).select("id").maybeSingle();
setSubmitting(false);
if (error || !data) { toast.error(error?.message ?? "Failed"); return; }

// Stash amount + method details now, to use in the "withdrawal successful"
// email once verification completes.
setPendingWithdrawalInfo({
  amount: a.data,
  method,
  detailsText: buildMethodDetails(method, body),
});

// Fire-and-forget: a failed email must never block the withdrawal flow.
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

// Resume an existing "cancelled" / "awaiting_code" withdrawal from the
// history list instead of creating a new transaction. Also re-fetches the
// full row so pendingWithdrawalInfo is populated — otherwise the "withdrawal
// successful" email in verify() has nothing to send, since that state is
// normally only set inside submit() for brand-new withdrawals.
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

// Empties every withdraw form (and the Flexiq lookup) once a request is done.
const clearForms = () => {
  setCrypto({ coin: "BTC", amount: "", address: "" });
  setBank({ amount: "", account_name: "", account_no: "", bank_name: "", swift: "" });
  setOther((o) => ({
    method: o.method, amount: "",
    cashapp_tag: "", paypal_email: "", venmo_handle: "",
    card_number: "", card_exp: "", card_cvv: "", card_billing_name: "",
  }));
  fxReq.current++;
  fxDismissed.current = "";
  fxAutofilled.current = false;
  setFxChecking(false);
  setFxCandidate(null);
  setFxConfirmed(null);
  setFxPopup(false);
  setFxNote("");
};

const verify = async () => {
if (!user || !currentType) return;
const entered = input.trim().toUpperCase();
if (entered.length < 4) { toast.error("Enter the code"); return; }

// For auth step: check account_withdrawal_codes first, fallback to default_verification_code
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
  // cot / tax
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
  if (!pendingWithdrawalInfo || !pendingTxId) {
    setVerifying(false);
    toast.error("Couldn't confirm your withdrawal. Please try again or contact support.");
    return;
  }

  // Re-check admin limits: they may have changed while the code steps were
  // open, and a resumed withdrawal never went through submit()'s check.
  const limitError = await checkLimits(pendingWithdrawalInfo.amount, pendingTxId);
  if (limitError) {
    setVerifying(false);
    toast.error(limitError);
    return;
  }

  // Debit and move the withdrawal to "pending" in ONE atomic database call.
  // The server locks the balance row, checks the balance, and debits at most
  // once per withdrawal (a resumed withdrawal that already holds a debit is not
  // debited again). If an admin later rejects/fails/cancels it, the admin
  // panel refunds it exactly once; Approve does not debit again.
  const { error: debitErr } = await (supabase as any).rpc("complete_withdrawal_verification", {
    _tx_id: pendingTxId,
  });

  if (debitErr) {
    setVerifying(false);
    const msg = String(debitErr.message ?? "");
    if (msg.includes("Insufficient balance")) {
      toast.error("Insufficient balance to complete this withdrawal.");
    } else if (msg.includes("no longer awaiting verification")) {
      toast.error("This withdrawal has already been processed.");
      setAuthOpen(false);
      setPendingTxId(null);
      setPendingWithdrawalInfo(null);
      refreshBalance();
      setHistoryRefreshKey((k) => k + 1);
    } else {
      console.error("complete_withdrawal_verification failed:", debitErr);
      toast.error("Couldn't complete your withdrawal. Please try again or contact support.");
    }
    return;
  }

  setVerifying(false);
  setAuthOpen(false);

  // Fire-and-forget: a failed email must never block the withdrawal flow.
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
  clearForms();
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
const cardDigits = other.card_number.replace(/\s/g, "");
body.card_exp = other.card_exp.trim();
body.card_billing_name = other.card_billing_name.trim();
body.card_last4 = cardDigits.slice(-4);
label = "Credit Card";
}
submit(label, body, other.amount);
};

// ---- Saved accounts: what can be saved from the current form, and how to fill it back in ----
const currentSavable = (): Savable | null => {
  if (tab === "crypto") {
    const address = crypto.address.trim();
    return address ? { method: "crypto", details: { coin: crypto.coin, address }, hint: `${crypto.coin} wallet` } : null;
  }
  if (tab === "bank") {
    if (fxConfirmed) return { method: "flexiq", details: { account: fxConfirmed.account, name: fxConfirmed.name }, hint: fxConfirmed.name };
    if (bank.account_no.trim() && bank.bank_name.trim()) {
      return { method: "bank", hint: bank.bank_name.trim(), details: {
        bank_name: bank.bank_name.trim(), account_name: bank.account_name.trim(), account_no: bank.account_no.trim(), swift: bank.swift.trim(),
      } };
    }
    return null;
  }
  if (other.method === "cashapp" && other.cashapp_tag.trim()) return { method: "cashapp", details: { cashapp_tag: other.cashapp_tag.trim() }, hint: "Cash App" };
  if (other.method === "paypal" && other.paypal_email.trim()) return { method: "paypal", details: { paypal_email: other.paypal_email.trim() }, hint: "PayPal" };
  if (other.method === "venmo" && other.venmo_handle.trim()) return { method: "venmo", details: { venmo_handle: other.venmo_handle.trim() }, hint: "Venmo" };
  return null;
};

const applySavedAccount = (a: SavedAccount) => {
  const d = a.details ?? {};
  if (a.method === "crypto") {
    setTab("crypto");
    setCrypto((c) => ({ ...c, coin: d.coin || "BTC", address: d.address || "" }));
  } else if (a.method === "bank") {
    setTab("bank");
    setBank((b) => ({ ...b, bank_name: d.bank_name || "", account_name: d.account_name || "", account_no: d.account_no || "", swift: d.swift || "" }));
  } else if (a.method === "flexiq") {
    // Re-run the normal lookup so the name is confirmed again before sending.
    setTab("bank");
    fxDismissed.current = "";
    setFxConfirmed(null);
    const acct = d.account || "";
    // Blank first, then set, so the lookup reruns even if the same number is already typed.
    setBank((b) => ({ ...b, account_no: "" }));
    setTimeout(() => setBank((b) => ({ ...b, account_no: acct })), 0);
  } else {
    setTab("others");
    setOther((o) => ({
      ...o, method: a.method as OtherMethod,
      cashapp_tag: a.method === "cashapp" ? d.cashapp_tag || "" : o.cashapp_tag,
      paypal_email: a.method === "paypal" ? d.paypal_email || "" : o.paypal_email,
      venmo_handle: a.method === "venmo" ? d.venmo_handle || "" : o.venmo_handle,
    }));
  }
  toast.success(`Filled in “${a.label}”`);
};

const hasLimits = limits.min !== null || limits.max !== null || limits.daily !== null;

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
{hasLimits && currencyReady && (
  <p className="text-muted-foreground text-[12px] mt-1">
    Withdrawal limits:{" "}
    {[
      limits.min !== null ? `min ${format(limits.min)}` : null,
      limits.max !== null ? `max ${format(limits.max)} per withdrawal` : null,
      limits.daily !== null ? `${format(limits.daily)} per day` : null,
    ].filter(Boolean).join(" · ")}
  </p>
)}
</div>

  <SavedAccounts current={currentSavable} onUse={applySavedAccount} />

  <Tabs value={tab} onValueChange={setTab}>
    <TabsList className="grid w-full max-w-2xl grid-cols-3">
      <TabsTrigger value="crypto"><Bitcoin className="w-3.5 h-3.5 mr-1.5" /> Crypto</TabsTrigger>
      <TabsTrigger value="bank"><Landmark className="w-3.5 h-3.5 mr-1.5" /> Bank</TabsTrigger>
      <TabsTrigger value="others"><Wallet className="w-3.5 h-3.5 mr-1.5" /> Others</TabsTrigger>
    </TabsList>

    <TabsContent value="crypto" className="mt-6 data-[state=active]:animate-in data-[state=active]:fade-in-0 data-[state=active]:slide-in-from-bottom-1 data-[state=active]:duration-300">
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
            <Input id="w-amount-crypto" type="number" inputMode="decimal" min={0} step="0.01" value={crypto.amount}
              onChange={(e) => setCrypto({ ...crypto, amount: e.target.value })} placeholder="0.00" />
          </div>
        </div>
        <div>
          <Label>Your wallet address</Label>
          <Input value={crypto.address} onChange={(e) => setCrypto({ ...crypto, address: e.target.value })}
            placeholder="Paste destination wallet address" className="font-mono text-sm" />
        </div>
        <Button className="w-full sm:w-auto" disabled={submitting} onClick={() => {
          if (!crypto.address.trim()) return toast.error("Enter wallet address");
          submit(`Crypto · ${crypto.coin}`, { wallet_address: crypto.address.trim() }, crypto.amount);
        }}>
          {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
          Request withdrawal
        </Button>
      </div>
    </TabsContent>

    <TabsContent value="bank" className="mt-6 data-[state=active]:animate-in data-[state=active]:fade-in-0 data-[state=active]:slide-in-from-bottom-1 data-[state=active]:duration-300">
      <div className="rounded-2xl border border-border bg-card p-6 max-w-2xl space-y-5">
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <Label>Amount</Label>
            <Input type="number" inputMode="decimal" min={0} step="0.01" value={bank.amount}
              onChange={(e) => setBank({ ...bank, amount: e.target.value })} placeholder="0.00" />
          </div>
          <div className="sm:col-span-2">
            <Label>Account number / IBAN</Label>
            <Input value={bank.account_no} autoComplete="off" onChange={(e) => setBank({ ...bank, account_no: e.target.value })} />
            <AnimatePresence initial={false}>
              {fxNote && !fxChecking && (
                <motion.p key="fxnote" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.3, ease: EASE }} className="text-xs text-muted-foreground overflow-hidden">
                  <span className="block pt-1">{fxNote}</span>
                </motion.p>
              )}
            </AnimatePresence>
          </div>
          <div className="sm:col-span-2 -mt-2">
            <SmoothHeight>
            <AnimatePresence initial={false} mode="popLayout">
              {fxPopup && !fxCandidate && fxChecking && (
                <motion.div key="checking" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  transition={{ duration: 0.3, ease: EASE }}
                  className="flex items-center gap-3 rounded-2xl border border-border bg-muted/40 p-3">
                  <div className="h-11 w-11 rounded-full bg-muted animate-pulse" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-32 rounded-full bg-muted animate-pulse" />
                    <div className="h-3 w-24 rounded-full bg-muted animate-pulse" />
                  </div>
                </motion.div>
              )}
              {fxPopup && fxCandidate && !fxConfirmed && (
                <motion.div key="candidate" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  transition={{ duration: 0.3, ease: EASE }}
                  className="rounded-2xl border border-border bg-card p-3 shadow-sm">
                  <div className="flex items-center gap-3">
                    <Avatar className="h-11 w-11">
                      {fxCandidate.avatar_url ? <AvatarImage src={fxCandidate.avatar_url} alt="" /> : null}
                      <AvatarFallback>{fxCandidate.name.slice(0, 1).toUpperCase() || "F"}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold truncate">{fxCandidate.name}</p>
                      <p className="text-xs text-muted-foreground truncate">Flexiq Verve · {fxCandidate.email}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <Button type="button" variant="outline" size="sm" className="flex-1 rounded-full"
                      onClick={() => { fxReq.current++; setFxChecking(false); fxDismissed.current = bankAcct; setFxPopup(false); setFxCandidate(null); }}>
                      Dismiss
                    </Button>
                    <Button type="button" size="sm" className="flex-1 rounded-full"
                      onClick={() => {
                        setFxConfirmed({ account: bankAcct, ...fxCandidate });
                        fxAutofilled.current = true;
                        setBank((b) => ({ ...b, bank_name: "Flexiq Verve", account_name: fxCandidate.name }));
                        setFxPopup(false);
                      }}>
                      Yes, that's right
                    </Button>
                  </div>
                </motion.div>
              )}
              {fxConfirmed && (
                <motion.div key="confirmed" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  transition={{ duration: 0.3, ease: EASE }}
                  className="flex items-center gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-3">
                  <Avatar className="h-11 w-11">
                    {fxConfirmed.avatar_url ? <AvatarImage src={fxConfirmed.avatar_url} alt="" /> : null}
                    <AvatarFallback>{fxConfirmed.name.slice(0, 1).toUpperCase() || "F"}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate">{fxConfirmed.name} · Flexiq Verve</p>
                    <p className="text-xs text-muted-foreground">Funds arrive in about a minute.</p>
                  </div>
                  <Check className="h-5 w-5 text-emerald-500 shrink-0" />
                </motion.div>
              )}
            </AnimatePresence>
            </SmoothHeight>
          </div>
          <div>
            <Label>Bank name</Label>
            <Input value={bank.bank_name} onChange={(e) => setBank({ ...bank, bank_name: e.target.value })} />
          </div>
          <div>
            <Label>Account name</Label>
            <Input value={bank.account_name} onChange={(e) => setBank({ ...bank, account_name: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <Label>Swift / BIC</Label>
            <Input value={bank.swift} onChange={(e) => setBank({ ...bank, swift: e.target.value })} />
          </div>
        </div>
        <Button className="w-full sm:w-auto" disabled={submitting} onClick={async () => {
          if (fxConfirmed && fxConfirmed.account === bankAcct) {
            return submit("Flexiq Verve", {
              bank_details: { flexiq_account: fxConfirmed.account, flexiq_name: fxConfirmed.name },
            }, bank.amount);
          }
          // Not confirmed in the popup (ignored it, or typed everything by hand):
          // quietly look the number up now. A valid Flexiq Verve account follows the
          // same automatic flow as a confirmed one; anything else is a normal bank
          // transfer.
          if (bankAcct.length >= 10 && bankAcct.length <= 20) {
            setSubmitting(true);
            let found: { name: string } | null = null;
            try {
              const res = await supabase.functions.invoke("flexiq-lookup", { body: { account_number: bankAcct } });
              if (res.data?.ok && res.data?.name) found = { name: res.data.name };
            } catch { /* treat as a normal bank transfer */ }
            setSubmitting(false);
            if (found) {
              return submit("Flexiq Verve", {
                bank_details: { flexiq_account: bankAcct, flexiq_name: found.name },
              }, bank.amount);
            }
          }
          if (!bank.bank_name.trim() || !bank.account_name.trim() || !bank.account_no.trim()) {
            return toast.error("Fill bank name, account name and account number");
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
          {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
          Request withdrawal
        </Button>
      </div>
    </TabsContent>

    <TabsContent value="others" className="mt-6 data-[state=active]:animate-in data-[state=active]:fade-in-0 data-[state=active]:slide-in-from-bottom-1 data-[state=active]:duration-300">
      <div className="rounded-2xl border border-border bg-card p-6 max-w-2xl space-y-5">
        <div className="flex flex-wrap gap-2">
          {(["cashapp", "paypal", "venmo", "card"] as OtherMethod[]).map((m) => (
            <Button key={m} type="button" size="sm" variant={other.method === m ? "default" : "outline"}
              onClick={() => setOther({ ...other, method: m })} className="capitalize">
              {m === "cashapp" ? "Cash App" : m === "paypal" ? "PayPal" : m === "venmo" ? "Venmo" : "Card"}
            </Button>
          ))}
        </div>
        <div>
          <Label>Amount</Label>
          <Input type="number" inputMode="decimal" min={0} step="0.01" value={other.amount}
            onChange={(e) => setOther({ ...other, amount: e.target.value })} placeholder="0.00" />
        </div>
        {other.method === "cashapp" && (
          <div>
            <Label>Cash App tag</Label>
            <Input value={other.cashapp_tag} onChange={(e) => setOther({ ...other, cashapp_tag: e.target.value })} placeholder="$yourtag" />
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
            <Input value={other.venmo_handle} onChange={(e) => setOther({ ...other, venmo_handle: e.target.value })} placeholder="@handle" />
          </div>
        )}
        {other.method === "card" && (
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <Label>Card number</Label>
              <Input value={other.card_number} onChange={(e) => setOther({ ...other, card_number: e.target.value })} />
            </div>
            <div>
              <Label>Expiration (MM/YY)</Label>
              <Input value={other.card_exp} onChange={(e) => setOther({ ...other, card_exp: e.target.value })} placeholder="MM/YY" />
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
        <Button className="w-full sm:w-auto" disabled={submitting} onClick={submitOther}>
          {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
          Request withdrawal
        </Button>
      </div>
    </TabsContent>
  </Tabs>

  <WithdrawalHistory refreshKey={historyRefreshKey} onResume={handleResume} />

  <Dialog open={authOpen} onOpenChange={(o) => { if (!o) cancelRequest(); }}>
    <DialogContent className="sm:max-w-md p-0 overflow-hidden gap-0" style={{ borderRadius: 16 }}>
      <div className="px-6 pt-6 pb-4 border-b border-border bg-gradient-to-b from-muted/40 to-transparent">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
            <StepIcon className="w-5 h-5 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <DialogTitle className="text-[15px] font-semibold leading-tight">
              {currentType ? STEP_META[currentType].title : "Authorization required"}
            </DialogTitle>
          </div>
        </div>

        {activeSteps.length > 1 && (
          <div className="flex items-center gap-1.5">
            {activeSteps.map((t, i) => {
              const done = i < stepIndex;
              const active = i === stepIndex;
              return (
                <div key={t} className={`h-1 flex-1 rounded-full transition-colors ${done ? "bg-emerald-500" : active ? "bg-primary" : "bg-muted"}`} />
              );
            })}
          </div>
        )}
      </div>

      <div className="px-6 py-6 space-y-4">
        <p className="text-[13px] text-muted-foreground leading-relaxed">
          {currentType ? STEP_META[currentType].subtitle : ""}
        </p>
        <div className="space-y-1.5">
          <Label htmlFor="auth-code" className="text-[12px] font-medium">Verification code</Label>
          <Input
            id="auth-code"
            value={input}
            onChange={(e) => setInput(e.target.value.toUpperCase())}
            placeholder="ENTER CODE"
            className="font-mono tracking-[0.4em] text-center text-base h-12 rounded-xl border-2 focus-visible:ring-primary"
            maxLength={12}
            autoFocus
          />
          <p className="text-[11px] text-muted-foreground">
            Don't have this code? Contact support to receive it.
          </p>
        </div>
      </div>

      <DialogFooter className="px-6 py-4 bg-muted/30 border-t border-border gap-2 sm:gap-2">
        <Button variant="outline" onClick={cancelRequest} className="rounded-full">Cancel</Button>
        <Button disabled={verifying || input.trim().length < 4} onClick={verify} className="rounded-full min-w-[140px]">
          {verifying ? <Loader2 className="w-4 h-4 animate-spin" /> : (stepIndex + 1 === activeSteps.length ? "Verify & finish" : "Verify & continue")}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</div>


);
}
