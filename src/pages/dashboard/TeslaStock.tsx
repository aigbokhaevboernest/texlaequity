import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useCurrency } from "@/hooks/useCurrency";
import { useLiveFxRate } from "@/hooks/useLiveFxRate";
import { toast } from "sonner";
import { TrendingUp, TrendingDown, Loader2 } from "lucide-react";

const FEE_RATE = 0.00; // no platform fee
const ADMIN_EMAIL = "support@teslagrowthequity.com";

// Tesla trades in USD on NASDAQ, regardless of the investor's account currency —
// so price/fees/total are always shown in dollars here, never converted.
const formatUSD = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD" });

// Real conversion for the "≈ in your currency" display only — this page is
// the one place a genuine USD→local conversion is needed (see
// useLiveFxRate.ts). Deliberately separate from useCurrency()'s format(),
// which must stay conversion-free for balances/deposits elsewhere.
const CONVERTED_SYMBOLS: Record<string, string> = {
  USD: "$", EUR: "€", GBP: "£", AUD: "A$", CAD: "C$", JPY: "¥",
  SGD: "S$", AED: "AED ", NGN: "₦", BRL: "R$", INR: "₹",
};
const formatConverted = (usdAmount: number, currency: string, rate: number | null) => {
  if (rate === null) return null; // caller should fall back to something else
  const converted = usdAmount * rate;
  const sym = CONVERTED_SYMBOLS[currency] ?? "";
  const noDecimals = ["JPY", "NGN", "INR"].includes(currency) || Math.abs(converted) >= 1000;
  const formatted = converted.toLocaleString("en-US", {
    maximumFractionDigits: noDecimals ? 0 : 2,
    minimumFractionDigits: 0,
  });
  return sym ? `${sym}${formatted}` : `${currency} ${formatted}`;
};

type Quote = {
  price: number;
  change: number;
  changePercent: number;
  previousClose: number;
  marketOpen: boolean;
};

type StockOrder = {
  id: string;
  shares: number;
  price_per_share: number;
  fees: number;
  total_cost: number;
  status: string;
  created_at: string;
};

export default function TeslaStock() {
  const { user } = useAuth();
  const { currency, format } = useCurrency(); // format() is raw-only now; used for nothing here besides currency code
  const fxRate = useLiveFxRate(currency);
  const navigate = useNavigate();

  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(true);
  const [orders, setOrders] = useState<StockOrder[]>([]);
  const [buyOpen, setBuyOpen] = useState(false);
  const [convertOpen, setConvertOpen] = useState(false);
  const [shares, setShares] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const loadQuote = async () => {
      const { data, error } = await supabase.functions.invoke("stock-price");
      if (!error && data && !data.error) setQuote(data as Quote);
      setQuoteLoading(false);
    };
    loadQuote();
    const interval = setInterval(loadQuote, 30000); // refresh every 30s
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("stock_orders")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .then(({ data }) => setOrders((data as StockOrder[] | null) ?? []));
  }, [user]);

  const price = quote?.price ?? 0;
  const shareCount = Number(shares) || 0;
  const subtotal = shareCount * price;
  const fees = subtotal * FEE_RATE;
  const total = subtotal + fees;

  const openBuy = () => {
    setShares("");
    setBuyOpen(true);
  };

  // Step 1: user reviews shares/price in USD, then asks to proceed —
  // show the currency-conversion modal instead of submitting right away.
  const proceedToConversion = () => {
    if (!shareCount) {
      toast.warning("Enter the number of shares you want to buy");
      return;
    }
    setBuyOpen(false);
    setConvertOpen(true);
  };

  // Step 2: user confirms on the conversion modal — this actually submits the order.
  const confirmPurchase = async () => {
    if (!user || !shareCount) {
      toast.warning("Enter the number of shares you want to buy");
      return;
    }
    setSubmitting(true);

    const { error } = await supabase.from("stock_orders").insert({
      user_id: user.id,
      symbol: "TSLA",
      shares: shareCount,
      price_per_share: price,
      fees,
      total_cost: total,
      status: "pending",
    });

    if (error) {
      setSubmitting(false);
      toast.error(error.message);
      return;
    }

    // Also insert into "transactions" so this order shows up in the admin
    // Deposits queue and, once approved there, credits profiles.total_balance
    // through the exact same pipeline Deposit.tsx uses. bank_fields is reused
    // here purely as a display list — DepositsPage's getDetails() already
    // renders it as "label: value" pairs with no schema changes needed.
    const { error: txError } = await supabase.from("transactions").insert({
      user_id: user.id,
      type: "deposit",
      method: `Stock Purchase - ${shareCount} TSLA`,
      amount_usd: total,
      status: "pending",
      bank_fields: [
        { label: "Shares", value: `${shareCount} TSLA` },
        { label: "Price/share", value: formatUSD(price) },
      ],
    });
    if (txError) {
      // Don't block the purchase flow over this — but surface it, since a
      // failure here means the order won't reach admin approval / balance.
      console.error("Failed to create deposit record for stock order:", txError.message);
    }

    const userEmail = user.email ?? "";

    // Look up first name for a personalized greeting (edge function defaults
    // to "" if omitted, but every other email in this app includes it).
    const { data: prof } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("user_id", user.id)
      .maybeSingle();
    const firstName = (prof as any)?.full_name ?? "";
     
    const converted = formatConverted(total, currency, fxRate);
const convertedHtml = converted && currency !== "USD"
  ? ` (≈ <strong>${converted}</strong>)`
  : "";
    
    void supabase.functions.invoke("send-email", {
      body: {
        to: userEmail,
        full_name: firstName,
    subject: "Tesla Share Purchase — Deposit Required",
    message: `<p style="margin:0 0 8px 0;">You have requested to buy Tesla shares. Continue with deposit to complete your purchase.</p>
<p style="margin:0;"><strong>${shareCount} TSLA shares</strong> at ${formatUSD(price)}/share — total due: <strong>${formatUSD(total)}</strong>${convertedHtml}.</p>`,
  },
}).catch(() => {});

    void supabase.functions.invoke("send-email", {
      body: {
        to: ADMIN_EMAIL,
        first_name: "Admin",
        subject: `Stock order from ${userEmail || "user"}`,
        message: `<p style="margin:0;">${userEmail || "A user"} requested ${shareCount} TSLA shares at ${formatUSD(price)}/share — total ${formatUSD(total)}. Awaiting deposit + approval.</p>`,
      },
    }).catch(() => {});

    setSubmitting(false);
    setConvertOpen(false);
    toast("You have requested to buy Tesla shares. Continue with deposit.", {
      style: { background: "#2563eb", color: "#ffffff", border: "none" },
    });

    navigate(`/dashboard/deposit?amount=${total.toFixed(2)}`);
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="label-mono text-muted-foreground mb-2">Invest in Tesla</p>
        <h1 className="font-display text-3xl font-light tracking-[-0.03em]">Tesla Stock</h1>
        <p className="text-muted-foreground text-[14px] mt-1">
          Buy shares of Tesla Inc. directly from your dashboard.
        </p>
      </div>

      <Card className="rounded-2xl border-border p-6 max-w-2xl">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
          <div className="flex items-center gap-3">
           <div className="w-12 h-12 rounded-xl bg-white border border-border flex items-center justify-center shrink-0 overflow-hidden">
  <img loading="lazy" decoding="async" src="/tesla-icon.png" alt="Tesla" className="w-8 h-8 object-contain" />
</div>

            <div>
              <p className="font-display text-lg font-medium text-foreground">Tesla Inc.</p>
              <p className="text-[12px] text-muted-foreground">TSLA · NASDAQ</p>
            </div>
          </div>

          <div className="text-right">
            {quoteLoading ? (
              <Loader2 className="w-5 h-5 animate-spin text-muted-foreground ml-auto" />
            ) : quote ? (
              <>
                <p className="font-display text-2xl font-medium">{formatUSD(price)}</p>
                <div className={`flex items-center justify-end gap-1 text-[12px] font-medium ${quote.change >= 0 ? "text-emerald-600" : "text-destructive"}`}>
                  {quote.change >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                  {quote.change >= 0 ? "+" : ""}{quote.change?.toFixed(2)} ({quote.changePercent?.toFixed(2)}%)
                </div>
                {/* Always shown as open — market-hours check removed per request */}
                <span className="inline-block mt-1 text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700">
                  Market Open
                </span>
              </>
            ) : (
              <p className="text-[12px] text-muted-foreground">Price unavailable</p>
            )}
          </div>
        </div>

        <p className="text-[13px] text-muted-foreground leading-relaxed mb-4">
          Tesla, Inc. designs, manufactures, and sells electric vehicles, energy storage, and solar
          products. Headquartered in Austin, Texas, Tesla is a leader in sustainable transportation
          and clean energy.
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[12px] mb-5">
          <div>
            <p className="text-muted-foreground">CEO</p>
            <p className="font-medium text-foreground">Elon Musk</p>
          </div>
          <div>
            <p className="text-muted-foreground">Exchange</p>
            <p className="font-medium text-foreground">NASDAQ</p>
          </div>
          <div>
            <p className="text-muted-foreground">Ticker</p>
            <p className="font-medium text-foreground">TSLA</p>
          </div>
          <div>
            <p className="text-muted-foreground">Prev. Close</p>
            <p className="font-medium text-foreground">{quote ? formatUSD(quote.previousClose) : "—"}</p>
          </div>
        </div>

        <Button className="w-full" onClick={openBuy} disabled={quoteLoading || !quote}>
          <TrendingUp className="w-4 h-4" />
          Buy Tesla Shares
        </Button>
      </Card>

      <Card className="rounded-2xl border-border overflow-hidden max-w-2xl">
        <div className="p-6 pb-0">
          <h2 className="font-display text-lg font-medium mb-4">Transaction History</h2>
        </div>
        {orders.length === 0 ? (
          <p className="text-[13px] text-muted-foreground px-6 pb-6">No transactions yet.</p>
        ) : (
          <div className="divide-y divide-border">
            {orders.map((o) => (
              <div key={o.id} className="flex items-center justify-between p-4 text-[12px]">
                <div>
                  <p className="font-medium text-foreground">Tesla Inc. (TSLA)</p>
                  <p className="text-muted-foreground">{new Date(o.created_at).toLocaleDateString()}</p>
                </div>
                <div className="text-right">
                  <p className="font-medium">{o.shares} shares @ {formatUSD(o.price_per_share)}</p>
                  <p className="text-muted-foreground">{formatUSD(o.total_cost)} total</p>
                </div>
                <span className={`text-[10px] px-2 py-1 rounded-full font-medium ${
                  o.status === "approved" ? "bg-emerald-500/10 text-emerald-700"
                  : o.status === "rejected" ? "bg-destructive/10 text-destructive"
                  : "bg-muted text-muted-foreground"
                }`}>
                  {o.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Step 1: choose share count — everything shown here is USD, plus an account-currency estimate */}
      <Dialog open={buyOpen} onOpenChange={(o) => !submitting && setBuyOpen(o)}>
        <DialogContent className="bg-background text-foreground rounded-2xl border-0 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-foreground">Buy Tesla Shares</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Enter the number of shares you'd like to buy.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-[13px]">
            <div className="flex justify-between"><span className="text-muted-foreground">Company</span><span className="font-medium">Tesla Inc.</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Ticker</span><span className="font-medium">TSLA</span></div>

            <div className="space-y-1.5 pt-2">
              <Label className="text-foreground/80 text-sm">Amount to buy (shares)</Label>
              <Input
                type="number" inputMode="decimal"
                min="0"
                step="any"
                value={shares}
                onChange={(e) => setShares(e.target.value)}
                placeholder="e.g. 5"
              />
            </div>

            <div className="flex justify-between pt-2"><span className="text-muted-foreground">Price per share</span><span className="font-medium">{formatUSD(price)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Estimated fees</span><span className="font-medium">{formatUSD(fees)}</span></div>
            <div className="flex justify-between pt-2 border-t border-border text-[14px]">
              <span className="font-medium">Total cost (USD)</span>
              <span className="font-semibold">{formatUSD(total)}</span>
            </div>
            <div className="flex justify-between text-[12px] text-muted-foreground">
              <span>≈ in your account currency</span>
              <span className="font-medium">
                {formatConverted(total, currency, fxRate) ?? "Loading rate…"}
              </span>
            </div>
          </div>

          <DialogFooter className="flex-row gap-2 sm:gap-2">
            <Button variant="outline" onClick={() => setBuyOpen(false)} disabled={submitting}
              className="flex-1 border-border text-foreground/80 hover:bg-muted">
              Cancel
            </Button>
            <Button onClick={proceedToConversion} disabled={submitting || !shareCount} className="flex-1">
              Continue
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Step 2: show the USD total converted to the investor's account currency, then confirm */}
      <Dialog open={convertOpen} onOpenChange={(o) => !submitting && setConvertOpen(o)}>
        <DialogContent className="bg-background text-foreground rounded-2xl border-0 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-foreground">Confirm Purchase</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Tesla shares are priced in US dollars. Here's what this order costs in your account
              currency.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-[13px]">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Shares</span>
              <span className="font-medium">{shareCount} TSLA</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total (USD)</span>
              <span className="font-medium">{formatUSD(total)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-border text-[14px]">
              <span className="font-medium">Total (your account currency)</span>
              <span className="font-semibold">{formatConverted(total, currency, fxRate) ?? "Loading rate…"}</span>
            </div>
          </div>

          <DialogFooter className="flex-row gap-2 sm:gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setConvertOpen(false);
                setBuyOpen(true);
              }}
              disabled={submitting}
              className="flex-1 border-border text-foreground/80 hover:bg-muted"
            >
              Back
            </Button>
            <Button onClick={confirmPurchase} disabled={submitting} className="flex-1">
              {submitting && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
              Confirm Purchase
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
