import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { CheckCircle2, Clock, Loader2, MailCheck } from "lucide-react";
import { toast } from "sonner";
import BrandLogo from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/contexts/ProfileContext";
import { performLogout } from "@/hooks/useAutoLogout";
import { EASE } from "@/lib/motion";

/** Shown right after sign up (and to any unverified user who logs in). */
export default function VerifyEmail() {
  const { user, loading: authLoading } = useAuth();
  const { profile, loading: profileLoading, refresh } = useProfile();
  const nav = useNavigate();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [wait, setWait] = useState(0);
  const autoSent = useRef(false);
  // People who registered but are not approved yet have no profile; their details wait in pending_registrations.
  const [reg, setReg] = useState<{ status: string; email_verified: boolean } | null>(null);
  const [regLoading, setRegLoading] = useState(true);

  const loadReg = useCallback(async () => {
    if (!user) return;
    const { data } = await (supabase as any)
      .from("pending_registrations").select("status, email_verified").eq("user_id", user.id).maybeSingle();
    setReg(data ?? null);
    setRegLoading(false);
  }, [user?.id]);

  useEffect(() => { void loadReg(); }, [loadReg]);

  // Notice the approval without a page reload: live change plus a slow check as a backup.
  useEffect(() => {
    if (!user || profile) return;
    const ch = supabase
      .channel(`reg-wait-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "pending_registrations", filter: `user_id=eq.${user.id}` }, () => { void loadReg(); void refresh(); })
      .subscribe();
    const t = window.setInterval(() => { void loadReg(); void refresh(); }, 15000);
    return () => { supabase.removeChannel(ch); window.clearInterval(t); };
  }, [user?.id, !!profile, loadReg, refresh]);

  // Count down the resend cooldown.
  useEffect(() => {
    if (wait <= 0) return;
    const t = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(t);
  }, [wait]);

  const send = useCallback(async (manual: boolean) => {
    setSending(true);
    setError("");
    try {
      const { data, error: fnErr } = await supabase.functions.invoke("send-verification-code");
      if (fnErr || !data?.ok) {
        setError(data?.error || "We couldn't send the email. Please try again.");
        return;
      }
      if (data.already_verified) {
        await refresh();
        if (profile) nav("/dashboard", { replace: true }); else await loadReg();
        return;
      }
      setWait(data.retry_after ?? 60);
      if (manual && !data.cooldown) toast.success("A new code is on its way");
    } catch {
      setError("Network problem. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }, [nav, refresh]);

  // Send one code when the page opens (the server ignores repeats within a minute).
  useEffect(() => {
    if (!user || autoSent.current) return;
    autoSent.current = true;
    void send(false);
  }, [user, send]);

  const verify = async (value: string) => {
    if (value.length !== 6 || busy) return;
    setBusy(true);
    setError("");
    try {
      const { data, error: fnErr } = await supabase.functions.invoke("verify-email-code", { body: { code: value } });
      if (fnErr || !data?.ok) {
        setError(data?.error || "We couldn't check the code. Please try again.");
        setCode("");
        return;
      }
      toast.success("Email confirmed");
      await refresh();
      if (profile) nav("/dashboard", { replace: true }); else await loadReg();
    } catch {
      setError("Network problem. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  if (authLoading || (user && profileLoading && !profile) || (user && !profile && regLoading)) {
    return <div className="min-h-screen flex items-center justify-center bg-background"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (profile?.email_verified) return <Navigate to="/dashboard" replace />;

  // Registered, not approved yet (or nothing found).
  const waiting = !profile;
  if (waiting && !reg) {
    return (
      <div className="min-h-screen bg-hero flex items-start justify-center p-6 pt-20 pb-32">
        <div className="w-full max-w-md relative">
          <Link to="/" className="flex items-center justify-center mb-8"><BrandLogo className="h-4 w-auto" /></Link>
          <div className="glass rounded-3xl p-8 shadow-elegant text-center">
            <h1 className="font-display text-2xl font-bold mb-2">No registration found</h1>
            <p className="text-sm text-muted-foreground mb-6">We couldn't find a pending registration for {user.email}. If it was declined, you can register again.</p>
            <Button className="w-full rounded-full" onClick={() => void performLogout()}>Back to sign up</Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-hero flex items-start justify-center p-6 pt-20 pb-32 relative overflow-hidden">
      <div className="w-full max-w-md relative">
        <Link to="/" className="flex items-center justify-center mb-8"><BrandLogo className="h-4 w-auto" /></Link>
        <motion.div
          initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: EASE }}
          className="glass rounded-3xl p-8 shadow-elegant text-center"
        >
          <div className="mx-auto mb-4 h-14 w-14 rounded-full bg-primary/10 flex items-center justify-center">
            <MailCheck className="h-7 w-7 text-primary" />
          </div>
          <h1 className="font-display text-2xl font-bold mb-2">{waiting ? "Registration under review" : "Confirm your email"}</h1>
          {waiting && (
            <div className="mb-5 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-left flex gap-3">
              <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <p className="text-[13px] text-foreground/80">
                We received your details. Our team will approve your account shortly. You can't use the dashboard until then, and this page opens it automatically once you're approved.
              </p>
            </div>
          )}
          {waiting && reg?.email_verified ? (
            <p className="text-sm text-emerald-600 flex items-center justify-center gap-2 mb-2"><CheckCircle2 className="w-4 h-4" /> Your email is confirmed</p>
          ) : (
            <p className="text-sm text-muted-foreground mb-6">
              We sent a 6 digit code to <span className="font-medium text-foreground">{user.email}</span>.
              It expires in 15 minutes. Check your spam folder if you can't see it.
            </p>
          )}

          {!(waiting && reg?.email_verified) && (
            <>
          <div className="flex justify-center mb-4">
            <InputOTP maxLength={6} value={code} onChange={(v) => { setCode(v.replace(/\D/g, "")); setError(""); }}
              onComplete={verify} disabled={busy} inputMode="numeric" autoComplete="one-time-code" autoFocus>
              <InputOTPGroup>
                {[0, 1, 2, 3, 4, 5].map((i) => <InputOTPSlot key={i} index={i} className="h-12 w-11 text-lg" />)}
              </InputOTPGroup>
            </InputOTP>
          </div>

          <div role="alert" className="min-h-[20px] text-sm text-destructive mb-3">{error}</div>

          <Button className="w-full rounded-full" disabled={code.length !== 6 || busy} onClick={() => verify(code)}>
            {busy ? (<><Loader2 className="w-4 h-4 animate-spin mr-2" />Checking…</>) : "Confirm email"}
          </Button>

          <div className="mt-5 text-sm text-muted-foreground">
            Didn't get it?{" "}
            <button type="button" className="font-medium text-primary disabled:opacity-50 disabled:no-underline underline-offset-4 hover:underline"
              disabled={sending || wait > 0} onClick={() => send(true)}>
              {sending ? "Sending…" : wait > 0 ? `Resend in ${wait}s` : "Resend code"}
            </button>
          </div>
            </>
          )}
          <button type="button" onClick={() => void performLogout()} className="mt-4 text-xs text-muted-foreground hover:text-foreground underline-offset-4 hover:underline">
            {waiting ? "Log out" : "Wrong email? Log out and sign up again"}
          </button>
        </motion.div>
      </div>
    </div>
  );
}
