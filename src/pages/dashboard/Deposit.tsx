import { useRef, useState, useEffect } from "react";
import { useSearchParams, Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

import { toast } from "sonner";
import { Loader2, Copy, Upload, X, ImageIcon, Landmark, Bitcoin, ArrowRight, CheckCircle2 } from "lucide-react";
import { z } from "zod";
import { validateFile, uploadToBucket, IMAGE_TYPES } from "@/lib/uploads";

const wallets: Record<string, string> = {
  BTC: "bc1qktwnakauyewk9s39vk7d0dr6lkmpdn3u94uwcn",
  ETH: "0x018f663B1fD13e45131B0f71CF611CDE980DC618",
  USDT: "TEbVanagXRzdnE3NVdnoWKb85XSQNEj9wL",
};

const COIN_COLORS: Record<string, { border: string; text: string }> = {
  BTC:  { border: "border-amber-500",   text: "text-amber-500" },
  ETH:  { border: "border-blue-500",    text: "text-blue-500" },
  USDT: { border: "border-emerald-500", text: "text-emerald-500" },
};

const ADMIN_EMAIL = "support@teslagrowthequity.com";

// Adjust these if your routes differ.
const TRANSACTIONS_ROUTE = "/dashboard/transactions";
const OVERVIEW_ROUTE = "/dashboard";

const qrCodeUrl = (address: string) =>
  `https://api.qrserver.com/v1/create-qr-code/?size=260x260&margin=8&data=${encodeURIComponent(address)}`;

const amountSchema = z.coerce.number().positive("Amount must be positive");

type BankField = { label: string; value: string };

type Bank = {
  id: string;
  is_active: boolean;
  fields: BankField[];
  assigned_user_ids: string[];
};

type DepositConfirmation = {
  method: string;
  amount: number;
};

export default function Deposit() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [submitting, setSubmitting] = useState(false);
  const [crypto, setCrypto] = useState({ coin: "BTC", amount: "" });
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);
  const proofRef = useRef<HTMLInputElement>(null);

  const [banks, setBanks] = useState<Bank[]>([]);
  const [banksLoading, setBanksLoading] = useState(true);
  const [selectedBankId, setSelectedBankId] = useState<string>("");
  const [bankAmount, setBankAmount] = useState("");
  const [bankProofFile, setBankProofFile] = useState<File | null>(null);
  const [bankProofPreview, setBankProofPreview] = useState<string | null>(null);
  const [uploadingBankProof, setUploadingBankProof] = useState(false);
  const bankProofRef = useRef<HTMLInputElement>(null);

  const [confirmation, setConfirmation] = useState<DepositConfirmation | null>(null);

  // Links this deposit back to a pending Cybercab investment, if the user
  // arrived here from the Cybercab "Invest" flow.
  const cybercabInvestmentId = searchParams.get("cybercab_investment_id");
  // Same for a car order started on the Cars page.
  const carOrderId = searchParams.get("car_order_id");

  useEffect(() => {
    const amountParam = searchParams.get("amount");
    if (amountParam) {
      setCrypto((c) => ({ ...c, amount: amountParam }));
      setBankAmount(amountParam);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!user) { setBanksLoading(false); return; }
    supabase
      .from("bank_deposit_info")
      .select("*")
      .eq("is_active", true)
      .filter("assigned_user_ids", "cs", `{${user.id}}`)
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (error) toast.error(error.message);
        const active = (data as Bank[] | null) ?? [];
        setBanks(active);
        if (active.length > 0) setSelectedBankId(active[0].id);
        setBanksLoading(false);
      });
  }, [user]);

  const onPickProof = (f: File | null) => {
    if (!f) { setProofFile(null); setProofPreview(null); return; }
    const err = validateFile(f, { types: IMAGE_TYPES });
    if (err) { toast.error(err); return; }
    setProofFile(f);
    setProofPreview(URL.createObjectURL(f));
  };

  const onPickBankProof = (f: File | null) => {
    if (!f) { setBankProofFile(null); setBankProofPreview(null); return; }
    const err = validateFile(f, { types: IMAGE_TYPES });
    if (err) { toast.error(err); return; }
    setBankProofFile(f);
    setBankProofPreview(URL.createObjectURL(f));
  };

  const copy = (txt: string) => { navigator.clipboard.writeText(txt); toast.success("Copied"); };

  const submit = async (method: string, amt: string, extra: Record<string, unknown>, opts?: { requireProof?: boolean; file?: File | null }) => {
    if (!user) return false;
    const a = amountSchema.safeParse(amt);
    if (!a.success) { toast.error(a.error.errors[0].message); return false; }
    const file = opts?.file ?? null;
    if (opts?.requireProof && !file) { toast.error("Please attach proof of payment"); return false; }
    setSubmitting(true);
    let proof_url: string | null = null;
    if (file) {
      setUploadingProof(true);
      const res = await uploadToBucket("deposit-proofs", user.id, file);
      setUploadingProof(false);
      if (res.error) { setSubmitting(false); toast.error(res.error); return false; }
      proof_url = res.path;
    }
    const { data: txRow, error } = await supabase.from("transactions").insert({
      user_id: user.id, type: "deposit", method, amount_usd: a.data, status: "pending",
      ...(proof_url ? { proof_url } : {}), ...extra,
    }).select("id").maybeSingle();
    setSubmitting(false);
    if (error || !txRow) { toast.error(error?.message ?? "Failed to submit deposit"); return false; }

    // Link this deposit to a pending Cybercab investment, if applicable,
    // and flag it as processing so the Cybercab page reflects the submission
    // immediately instead of waiting on admin action.
    if (cybercabInvestmentId) {
      await supabase
        .from("cybercab_investments")
        .update({ transaction_id: txRow.id, status: "processing" })
        .eq("id", cybercabInvestmentId);
    }

    // Link this deposit to the car order, which moves it to Processing. The
    // database only allows this when the deposit covers the car's price.
    if (carOrderId) {
      const { data: linked } = await supabase
        .from("car_orders")
        .update({ transaction_id: txRow.id, status: "processing" })
        .eq("id", carOrderId)
        .eq("status", "awaiting_deposit")
        .select("id");
      if (!linked?.length) {
        toast.warning("Deposit received, but it wasn't linked to your car order. Please contact support.");
      }
    }

    // Signed link to the uploaded proof of payment (the bucket isn't public,
    // so a signed URL is required rather than a plain public URL).
    let proofLink = "";
    if (proof_url) {
      const { data: signed } = await supabase.storage
        .from("deposit-proofs")
        .createSignedUrl(proof_url, 60 * 60 * 24 * 7); // valid 7 days
      if (signed?.signedUrl) proofLink = signed.signedUrl;
    }

    // Look up first name for a personalized user-facing email.
    const { data: prof } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("user_id", user.id)
      .maybeSingle();
    const firstName = ((prof as any)?.full_name || "").trim().split(" ")[0] || "";

    // Confirmation email to the user.
    // NOTE: paragraph margins match the edge function's default spacing
    // (18px) so this HTML doesn't look cramped when it passes through
    // send-email untouched (looksLikeHtml short-circuits the wrapper's
    // own paragraph spacing since this is already HTML).
    if (user.email) {
      void supabase.functions.invoke("send-email", {
        body: {
          to: user.email,
          first_name: firstName,
          subject: "Deposit Request Submitted",
          message: `<p style="margin:0 0 18px 0;">You have submitted a deposit request of <strong>${a.data.toFixed(2)}</strong> via ${method}. Your request is now awaiting admin approval.</p>
<p style="margin:0;">Once approved, the funds will be added to your balance to cover the service you requested.</p>`,
        },
      }).catch(() => {});
    }

    // Notify admin — works for both the crypto and bank tabs since both
    // funnel through this shared submit().
    void supabase.functions.invoke("send-email", {
      body: {
        to: ADMIN_EMAIL,
        first_name: "Admin",
        subject: `Deposit request — ${method}`,
        message: `<p style="margin:0 0 18px 0;">${user.email ?? "A user"} submitted a deposit request.</p>
<p style="margin:0 0 18px 0;">Method: <strong>${method}</strong><br/>Amount: <strong>${a.data.toFixed(2)}</strong></p>
${proofLink ? `<p style="margin:0;">Proof of payment: <a href="${proofLink}">${proofLink}</a></p>` : `<p style="margin:0;">No proof of payment attached.</p>`}`,
      },
    }).catch(() => {});

    setConfirmation({ method, amount: a.data });
    return true;
  };

  const submitCrypto = async () => {
    const ok = await submit(`Crypto ${crypto.coin}`, crypto.amount, { wallet_address: wallets[crypto.coin] }, { requireProof: true, file: proofFile });
    if (ok) {
      setCrypto({ coin: "BTC", amount: "" });
      setProofFile(null); setProofPreview(null);
    }
  };

  const submitBank = async () => {
    const bank = banks.find((b) => b.id === selectedBankId);
    if (!bank) { toast.error("Select a bank"); return; }
    const bankName = bank.fields[0]?.value ?? "Bank";
    const extra: Record<string, unknown> = { bank_fields: bank.fields };
    const ok = await submit(`Bank Transfer - ${bankName}`, bankAmount, extra, { requireProof: true, file: bankProofFile });
    if (ok) {
      setBankAmount("");
      setBankProofFile(null); setBankProofPreview(null);
    }
  };

  const ProofUploader = ({
    required, preview, fileName, fileSize, inputRef, onPick,
  }: {
    required?: boolean;
    preview: string | null;
    fileName?: string;
    fileSize?: number;
    inputRef: React.RefObject<HTMLInputElement>;
    onPick: (f: File | null) => void;
  }) => (
    <div>
      <Label>Proof of payment {required && <span className="text-primary">*</span>}</Label>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => onPick(e.target.files?.[0] ?? null)}
      />
      {preview ? (
        <div className="mt-1.5 relative rounded-xl border border-border overflow-hidden bg-muted">
          <img loading="lazy" decoding="async" src={preview} alt="Proof preview" className="w-full max-h-64 object-contain" />
          <button
            type="button"
            onClick={() => onPick(null)}
            className="absolute top-2 right-2 bg-background/90 backdrop-blur rounded-full p-1.5 hover:bg-background"
          >
            <X className="w-3.5 h-3.5" />
          </button>
          <div className="px-3 py-2 text-[12px] text-muted-foreground bg-background/60 backdrop-blur flex items-center gap-2">
            <ImageIcon className="w-3.5 h-3.5" />
            <span className="truncate">{fileName}</span>
            <span className="ml-auto">{((fileSize ?? 0) / 1024).toFixed(0)} KB</span>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="mt-1 w-full flex items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card py-4 text-[13px] text-muted-foreground hover:border-foreground/40 hover:text-foreground transition"
        >
          <Upload className="w-4 h-4" />
          Upload screenshot or receipt (JPG/PNG)
        </button>
      )}
    </div>
  );

  const selectedBank = banks.find((b) => b.id === selectedBankId);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-light tracking-[-0.03em]">Deposit</h1>
        <p className="text-muted-foreground text-[13px] mt-0.5">Choose a method. Funds reflect after confirmation.</p>
      </div>

      <Tabs defaultValue="crypto">
        <TabsList className="grid w-full max-w-2xl grid-cols-2">
          <TabsTrigger value="crypto"><Bitcoin className="w-3.5 h-3.5 mr-1.5" /> Crypto</TabsTrigger>
          <TabsTrigger value="bank"><Landmark className="w-3.5 h-3.5 mr-1.5" /> Bank</TabsTrigger>
        </TabsList>

        <TabsContent value="crypto" className="mt-4">
          <div className="rounded-2xl border border-border bg-card p-4 max-w-2xl space-y-4">
            <Link
              to="/dashboard/buy-crypto"
              className="flex items-center justify-between rounded-xl border border-primary/30 bg-primary/5 px-3.5 py-2.5 text-[13px] hover:bg-primary/10 transition"
            >
              <span>
                Don't have crypto yet? <span className="font-medium text-primary">Buy</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-primary" />
            </Link>

            <div>
              <Label htmlFor="coin">Coin</Label>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {(Object.keys(wallets) as Array<keyof typeof wallets>).map((c) => {
                  const isSelected = crypto.coin === c;
                  const colors = COIN_COLORS[c];
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCrypto({ ...crypto, coin: c })}
                      className={`rounded-full border py-1.5 text-[13px] font-medium transition ${
                        isSelected
                          ? `border-2 ${colors.border} ${colors.text} bg-transparent`
                          : "border-border text-muted-foreground hover:border-foreground/30"
                      }`}
                    >
                      {c}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl bg-muted/40 p-3 flex flex-col items-center gap-3">
              <img loading="lazy" decoding="async"
                src={qrCodeUrl(wallets[crypto.coin])}
                alt={`${crypto.coin} wallet QR code`}
                className="w-36 h-36 rounded-lg bg-white p-2"
                width={144}
                height={144}
              />
              <div className="w-full">
                <Label className="text-[11px] tracking-wide text-muted-foreground">
                  {crypto.coin} WALLET ADDRESS
                </Label>
                <div className="flex gap-2 mt-1">
                  <Input readOnly value={wallets[crypto.coin]} className="font-mono text-xs" />
                  <Button type="button" variant="outline" size="icon" onClick={() => copy(wallets[crypto.coin])}>
                    <Copy className="w-3.5 h-3.5" />
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground mt-1.5">
                  Network: {crypto.coin === "USDT" ? "TRC-20" : crypto.coin}.
                </p>
              </div>
            </div>

            <div>
              <Label>Amount</Label>
              <Input inputMode="decimal" value={crypto.amount} onChange={(e) => setCrypto({ ...crypto, amount: e.target.value })} placeholder="0.00" />
            </div>

            <ProofUploader
              required
              preview={proofPreview}
              fileName={proofFile?.name}
              fileSize={proofFile?.size}
              inputRef={proofRef}
              onPick={onPickProof}
            />
            <Button disabled={submitting || uploadingProof} onClick={submitCrypto} className="w-full">
              {submitting || uploadingProof ? <Loader2 className="w-4 h-4 animate-spin" /> : "I've sent the deposit"}
            </Button>
          </div>
        </TabsContent>

        <TabsContent value="bank" className="mt-4">
          <div className="rounded-2xl border border-border bg-card p-4 max-w-2xl space-y-4">
            {banksLoading ? (
              <p className="text-sm text-muted-foreground py-6 text-center">Loading…</p>
            ) : !selectedBank ? (
              <div className="py-10 text-center space-y-1">
                <Landmark className="w-6 h-6 mx-auto text-muted-foreground" />
                <p className="text-sm font-medium">No account details available</p>
                <p className="text-xs text-muted-foreground">Contact support if you'd like to deposit by bank transfer.</p>
              </div>
            ) : (
              <>
                {banks.length > 1 && (
                  <div>
                    <Label htmlFor="bank-select">Bank</Label>
                    <select
                      id="bank-select"
                      value={selectedBankId}
                      onChange={(e) => setSelectedBankId(e.target.value)}
                      className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      {banks.map((b) => (
                        <option key={b.id} value={b.id}>{b.fields[0]?.value ?? "Bank"}</option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <Label>Amount</Label>
                  <Input inputMode="decimal" value={bankAmount} onChange={(e) => setBankAmount(e.target.value)} placeholder="" />
                </div>

                <div className="rounded-xl bg-muted/40 p-4 space-y-2.5 text-[13px]">
                  {selectedBank.fields.map((f, i) => (
                    <div key={i} className="flex justify-between items-center">
                      <span className="text-muted-foreground">{f.label}</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium font-mono">{f.value}</span>
                        <button type="button" onClick={() => copy(f.value)}>
                          <Copy className="w-3 h-3 text-muted-foreground" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <ProofUploader
                  required
                  preview={bankProofPreview}
                  fileName={bankProofFile?.name}
                  fileSize={bankProofFile?.size}
                  inputRef={bankProofRef}
                  onPick={onPickBankProof}
                />
                <Button disabled={submitting || uploadingBankProof} onClick={submitBank} className="w-full">
                  {submitting || uploadingBankProof ? <Loader2 className="w-4 h-4 animate-spin" /> : "I've sent the deposit"}
                </Button>
              </>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={!!confirmation} onOpenChange={(open) => { if (!open) setConfirmation(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="mx-auto flex items-center justify-center w-12 h-12 rounded-full bg-primary/10 mb-2">
              <CheckCircle2 className="w-6 h-6 text-primary" />
            </div>
            <DialogTitle className="text-center">Deposit Submitted</DialogTitle>
            <DialogDescription className="text-center">
              Your deposit request has been received and is awaiting admin approval. Funds will reflect in your balance once confirmed.
            </DialogDescription>
          </DialogHeader>

          {confirmation && (
            <div className="rounded-xl bg-muted/40 p-4 space-y-2 text-[13px]">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Method</span>
                <span className="font-medium">{confirmation.method}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Amount</span>
                <span className="font-medium">${confirmation.amount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Status</span>
                <span className="font-medium">Pending approval</span>
              </div>
            </div>
          )}

          <DialogFooter className="sm:grid sm:grid-cols-2 gap-2">
            <Button
              variant="outline"
              onClick={() => { setConfirmation(null); navigate(TRANSACTIONS_ROUTE); }}
            >
              View Transaction
            </Button>
            <Button
              onClick={() => { setConfirmation(null); navigate(OVERVIEW_ROUTE); }}
            >
              Go Home
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
