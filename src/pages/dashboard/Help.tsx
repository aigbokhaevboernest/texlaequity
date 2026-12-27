import { useMemo, useState } from "react";
import { Search, Mail } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

const SUPPORT = "support@teslagrowthequity.com";

const TOPICS: { topic: string; q: string; a: string }[] = [
  { topic: "Deposits", q: "How do I make a deposit?", a: "Open Deposit, choose a method, enter the amount and follow the instructions. Upload proof of payment if asked. Your deposit shows as pending until it is confirmed, and you'll get a notification when it's approved." },
  { topic: "Deposits", q: "Why is my deposit still pending?", a: "Deposits are reviewed before they are added to your balance. Check Transactions for the latest status. If it has been pending longer than you expected, contact support and quote the reference shown on the receipt." },
  { topic: "Withdrawals", q: "How do I withdraw?", a: "Open Withdraw, enter the amount and choose where to send it. You'll be asked for the verification code(s) assigned to your account. Once verified, the withdrawal moves to processing." },
  { topic: "Withdrawals", q: "How can I see where my withdrawal is?", a: "On the Withdraw page, tap View on a withdrawal. The tracker shows each step: Requested, Verified, Processing and Sent, with times." },
  { topic: "Withdrawals", q: "What does \"Continue\" on a withdrawal mean?", a: "The withdrawal isn't finished yet. It either still needs a verification code or you left the verification screen. Tap Continue to pick up where you stopped." },
  { topic: "Account", q: "How do I verify my identity (KYC)?", a: "Open AML / KYC, upload the requested documents and submit. You'll see the status on that page." },
  { topic: "Account", q: "How do I change my password?", a: "Open Settings and use the password section. If you forgot it, use \"Forgot password?\" on the login page." },
  { topic: "Account", q: "Why was I asked to confirm my email?", a: "New accounts confirm their email with a 6-digit code before using the dashboard. Check your inbox and spam folder; you can request a new code after a minute." },
  { topic: "Investing", q: "How do trading plans work?", a: "Open Trading Plans to see what's available, pick one and follow the steps. Your plan and earnings appear on your dashboard." },
  { topic: "Investing", q: "Where can I see my profit?", a: "The dashboard shows your portfolio chart and an Earnings history list. Profit credits also send you a notification." },
  { topic: "Statements", q: "How do I get a receipt or statement?", a: "Open Transactions. Tap the download icon on any row for a PDF receipt, or use Account statement to download a PDF for the last 30 days, 90 days or all time." },
  { topic: "Referrals", q: "How do referrals work?", a: "Open Referrals to copy or share your personal link. Friends who sign up with it are listed on that page." },
  { topic: "Security", q: "How do I keep my account safe?", a: "Use a strong, unique password, never share your verification codes, and log out on shared devices. Tesla Equity will never ask for your password by email or chat." },
];

export default function Help() {
  const [query, setQuery] = useState("");

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return TOPICS;
    return TOPICS.filter((t) => `${t.topic} ${t.q} ${t.a}`.toLowerCase().includes(q));
  }, [query]);

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <p className="label-mono text-muted-foreground mb-2">Support</p>
        <h1 className="font-display text-3xl font-light tracking-[-0.03em]">Help centre</h1>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search for help (e.g. withdraw, receipt, password)"
          className="w-full h-12 rounded-xl border border-border bg-card pl-10 pr-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          style={{ fontSize: 16 }}
        />
      </div>

      <div className="rounded-2xl border border-border bg-card px-4">
        {results.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            Nothing matched "{query}". Try a different word, or contact support below.
          </p>
        ) : (
          <Accordion type="single" collapsible>
            {results.map((t, i) => (
              <AccordionItem key={t.q} value={`h-${i}`} className="border-border/60 last:border-0">
                <AccordionTrigger className="text-left text-[14px] font-medium hover:no-underline">
                  <span>
                    <span className="block text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">{t.topic}</span>
                    {t.q}
                  </span>
                </AccordionTrigger>
                <AccordionContent className="text-[13px] text-muted-foreground leading-relaxed">{t.a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        )}
      </div>

      <div className="rounded-2xl border border-border bg-card p-5 flex items-center gap-3">
        <span className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0"><Mail className="w-4 h-4" /></span>
        <div className="text-[13px]">
          <p className="font-medium">Still need help?</p>
          <p className="text-muted-foreground">
            Use the live chat bubble, or email <a className="text-primary underline" href={`mailto:${SUPPORT}`}>{SUPPORT}</a>.
          </p>
        </div>
      </div>
    </div>
  );
}
