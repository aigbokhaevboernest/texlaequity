import { useEffect, useState } from "react";
import { Copy, Share2, Users, UserCheck, Check } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

interface Referral { display_name: string; joined_at: string; has_deposit: boolean }

export default function Referrals() {
  const { user } = useAuth();
  const [code, setCode] = useState<string | null>(null);
  const [list, setList] = useState<Referral[] | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    (async () => {
      const [{ data: p }, { data: refs }] = await Promise.all([
        (supabase as any).from("profiles").select("referral_code").eq("user_id", user.id).maybeSingle(),
        (supabase as any).rpc("my_referrals"),
      ]);
      if (!alive) return;
      setCode(p?.referral_code ?? null);
      setList((refs ?? []) as Referral[]);
    })();
    return () => { alive = false; };
  }, [user?.id]);

  const link = code ? `${window.location.origin}/signup?ref=${code}` : "";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast.success("Referral link copied");
      setTimeout(() => setCopied(false), 1800);
    } catch { toast.error("Couldn't copy. Press and hold the link to copy it."); }
  };

  const share = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: "Join me on Tesla Equity", text: "Sign up with my link:", url: link }); return; } catch { /* cancelled */ }
    }
    void copy();
  };

  const deposited = (list ?? []).filter((r) => r.has_deposit).length;

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <p className="label-mono text-muted-foreground mb-2">Invite friends</p>
        <h1 className="font-display text-3xl font-light tracking-[-0.03em]">Referrals</h1>
        <p className="text-muted-foreground text-[14px] mt-1">
          Share your link. When a friend signs up with it, they show up here.
        </p>
      </div>

      <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
        <p className="text-[11px] text-muted-foreground uppercase tracking-wider">Your referral link</p>
        {code ? (
          <>
            <div className="rounded-xl border border-border bg-muted/50 px-3 py-2.5 text-[13px] break-all select-all" style={{ fontSize: 14 }}>
              {link}
            </div>
            <p className="text-[12px] text-muted-foreground">Your code: <span className="font-mono font-semibold text-foreground">{code}</span></p>
            <div className="flex gap-2">
              <button onClick={copy} className="flex-1 inline-flex items-center justify-center gap-2 h-10 rounded-xl border border-border text-[13px] font-medium hover:bg-muted transition-colors">
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />} {copied ? "Copied" : "Copy link"}
              </button>
              <button onClick={share} className="flex-1 inline-flex items-center justify-center gap-2 h-10 rounded-xl bg-primary text-primary-foreground text-[13px] font-medium hover:opacity-90 transition-opacity">
                <Share2 className="w-4 h-4" /> Share
              </button>
            </div>
          </>
        ) : (
          <div className="skeleton-shimmer h-10 w-full rounded-xl" />
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-border bg-card p-4">
          <Users className="w-4 h-4 text-muted-foreground mb-2" />
          <p className="font-display text-2xl font-medium">{list ? list.length : "—"}</p>
          <p className="text-[12px] text-muted-foreground">Friends joined</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <UserCheck className="w-4 h-4 text-muted-foreground mb-2" />
          <p className="font-display text-2xl font-medium">{list ? deposited : "—"}</p>
          <p className="text-[12px] text-muted-foreground">Made a deposit</p>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card overflow-hidden">
        <div className="px-4 py-3 border-b border-border text-[13px] font-medium">Your referrals</div>
        {list === null ? (
          <div className="p-6 text-center text-sm text-muted-foreground">Loading…</div>
        ) : list.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">No one has joined with your link yet.</div>
        ) : list.map((r, i) => (
          <div key={i} className="flex items-center justify-between px-4 py-3 border-b border-border last:border-0 text-[13px]">
            <div>
              <p className="font-medium">{r.display_name}</p>
              <p className="text-[11px] text-muted-foreground">Joined {new Date(r.joined_at).toLocaleDateString()}</p>
            </div>
            <span className={`text-[10px] uppercase tracking-wider px-2 py-1 rounded-full ${r.has_deposit ? "bg-emerald-500/10 text-emerald-700 border border-emerald-500/20" : "bg-muted text-muted-foreground border border-border"}`}>
              {r.has_deposit ? "Deposited" : "Signed up"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
