import BrandLogo from "@/components/BrandLogo";
import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import ForgotPasswordModal from "@/components/ForgotPasswordModal";
import { useAuth } from "@/hooks/useAuth";
import { LiveEarningsPopup } from "@/components/LiveEarningsPopup";
import { AFTER_LOGOUT } from "@/lib/logoutFlag";
const REMEMBER_KEY = "tv_remember_email";

const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Enter your username or email").max(255),
  password: z.string().min(1, "Enter your password").max(72),
});

// Same field look as Signup. 16px at every width stops iPhones and iPads zooming in.
const fieldClass =
  "h-[52px] w-full min-w-0 touch-manipulation rounded-2xl border border-transparent bg-white/[0.08] px-4 text-[16px] md:text-[16px] text-white placeholder:text-white/65 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d1343f] focus-visible:ring-offset-0";

const Login = () => {
  const { user, loading: authLoading, roleLoading } = useAuth();
  const nav = useNavigate();
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState("");
  const [forgotOpen, setForgotOpen] = useState(false);
  const [email, setEmail] = useState(
    typeof window !== "undefined" ? localStorage.getItem(REMEMBER_KEY) ?? "" : ""
  );
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [remember, setRemember] = useState<boolean>(
    typeof window !== "undefined" ? !!localStorage.getItem(REMEMBER_KEY) : false
  );

  useEffect(() => {
    if (authLoading || roleLoading || !user) return;
    nav("/dashboard", { replace: true });
  }, [user, authLoading, roleLoading, nav]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const identifier = email.trim();
    setFormError("");
    const parsed = loginSchema.safeParse({ identifier: identifier.toLowerCase(), password });
    if (!parsed.success) {
      setFormError(parsed.error.errors[0].message);
      return;
    }
    setLoading(true);

    let loginEmail = parsed.data.identifier;
    if (!loginEmail.includes("@")) {
      // Resolve username -> email via a security-definer RPC so we never
      // expose profiles.email through a direct, publicly-readable select.
      const { data: found, error: rpcError } = await supabase.rpc(
        "get_email_for_username",
        { uname: identifier }
      );

      if (rpcError || !found) {
        setLoading(false);
        setFormError("Wrong username/email or password.");
        return;
      }
      loginEmail = found as string;
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: loginEmail,
      password: parsed.data.password,
    });
    if (error) setLoading(false);
    if (error) {
      const msg = /invalid login credentials/i.test(error.message)
        ? "Wrong username/email or password."
        : /email not confirmed/i.test(error.message)
        ? "Please confirm your email first — check your inbox"
        : /network|fetch|failed to/i.test(error.message)
        ? "Can't reach the server. Check your connection and try again."
        : error.message;
      setFormError(msg);
      return;
    }

    const { data: { user: loggedUser } } = await supabase.auth.getUser();
    const { data: profile } = await supabase
      .from("profiles")
      .select("status")
      .eq("user_id", loggedUser?.id!)
      .maybeSingle();

    if (profile?.status === "blocked") {
      await supabase.auth.signOut();
      setLoading(false);
      setFormError("Your account has been restricted. Please contact support.");
      return;
    }

    if (remember) localStorage.setItem(REMEMBER_KEY, identifier);
    else localStorage.removeItem(REMEMBER_KEY);
    toast.success("Welcome back");
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#0e0b10] text-white lg:grid lg:grid-cols-[5fr_6fr]">
      {/* Red glow */}
      <div className="pointer-events-none absolute -bottom-40 -left-40 h-[560px] w-[560px] rounded-full bg-[radial-gradient(circle,rgba(227,25,55,0.35),transparent_70%)]" />
      <div className="absolute -top-40 -right-40 w-[500px] h-[500px] blob opacity-20 pointer-events-none" />

      {/* Desktop brand panel */}
      <aside className="relative hidden flex-col p-12 lg:flex xl:p-16">
        <Link to="/" className="self-start">
          <BrandLogo className="h-5 w-auto" />
        </Link>
        <div className="my-auto">
          <h2 className="font-display text-5xl font-bold leading-tight xl:text-6xl">
            Own the<br />next move.
          </h2>
          <p className="mt-5 max-w-xs text-lg text-white/65">Invest, trade and copy from one account.</p>
          <svg viewBox="0 0 300 100" className="mt-10 w-full max-w-md" fill="none" aria-hidden>
            <path d="M2 92 C60 74 80 36 130 52 S215 34 292 8" stroke="#e31937" strokeWidth="3" strokeLinecap="round" />
            <circle cx="292" cy="8" r="6" fill="#fff" />
          </svg>
        </div>
      </aside>

      <main className="relative flex min-h-screen flex-col items-center justify-center px-6 pb-44 pt-12 sm:px-8 lg:py-20">
        <Link to="/" className="mb-8 flex items-center justify-center lg:hidden">
          <BrandLogo className="h-4 w-auto" />
        </Link>

        <motion.div
          initial={AFTER_LOGOUT ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-lg rounded-[28px] border border-white/[0.14] bg-white/[0.06] p-5 shadow-2xl backdrop-blur-xl sm:p-8"
        >
          <h1 className="font-display text-2xl font-bold sm:text-3xl">Welcome back</h1>
          <p className="mb-5 mt-1 text-sm text-white/60">Log in to continue investing.</p>

          <form onSubmit={submit} className="space-y-3 sm:space-y-4" noValidate>
            {formError && (
              <div role="alert" className="rounded-2xl border border-red-500/50 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                {formError}
              </div>
            )}
            <div>
              <Label htmlFor="email" className="sr-only">Username or email</Label>
              <Input
                id="email"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Username or email"
                className={fieldClass}
                required
              />
            </div>

            <div>
              <Label htmlFor="password" className="sr-only">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPwd ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  className={`${fieldClass} pr-11`}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-white/60 hover:text-white"
                  aria-label={showPwd ? "Hide password" : "Show password"}
                >
                  {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 px-1 py-1 text-sm text-white/65">
              <label className="flex cursor-pointer select-none items-center gap-2">
                <Checkbox
                  checked={remember}
                  onCheckedChange={(v) => setRemember(!!v)}
                  className="border-white/50 data-[state=checked]:border-[#d1343f] data-[state=checked]:bg-[#d1343f]"
                />
                Remember me
              </label>
              <button type="button" onClick={() => setForgotOpen(true)} className="font-medium text-white hover:underline">
                Forgot password?
              </button>
            </div>

            <Button
              type="submit"
              className="h-14 w-full rounded-full bg-[#d1343f] text-base font-semibold text-white hover:bg-[#e0404b]"
              disabled={loading}
            >
              {loading ? (<><Loader2 className="w-4 h-4 animate-spin mr-2" />Logging in…</>) : "Log in"}
            </Button>
          </form>

          <p className="mt-4 text-center text-sm text-white/65">
            Don't have an account?{" "}
            <Link to="/signup" className="font-medium text-white hover:underline">
              Sign up
            </Link>
          </p>
        </motion.div>
      </main>

      <ForgotPasswordModal open={forgotOpen} onClose={() => setForgotOpen(false)} />
      <LiveEarningsPopup />
    </div>
  );
};

export default Login;
