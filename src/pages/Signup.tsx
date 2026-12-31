import BrandLogo from "@/components/BrandLogo";
import { useState, useEffect, useRef, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { Loader2, Eye, EyeOff, ChevronsUpDown } from "lucide-react";
import { CURRENCIES, COUNTRIES } from "@/lib/locations";
import { LiveEarningsPopup } from "@/components/LiveEarningsPopup";


const countries = COUNTRIES;
const currencies = CURRENCIES;
const genders = ["Male", "Female", "Non-binary", "Prefer not to say"];

// value = what is saved and emailed, label = what the tab shows
const ACCOUNT_TYPES = [
  { value: "Tesla Investment", label: "Tesla" },
  { value: "Crypto Trading", label: "Crypto" },
  { value: "Copy Trading", label: "Copy Trading" },
];

const RECAPTCHA_SITE_KEY = "6Lfvsm0tAAAAABVVIirzrrbjdg40WLnjtJULU7SL";

declare global {
  interface Window {
    grecaptcha?: {
      ready: (cb: () => void) => void;
      render: (
        container: string | HTMLElement,
        params: {
          sitekey: string;
          theme?: "light" | "dark";
          callback?: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
        }
      ) => number;
      getResponse: (widgetId?: number) => string;
      reset: (widgetId?: number) => void;
    };
  }
}

// Shared look for every field.
// iPhones zoom the page when a field's text is smaller than 16px, and the shared Input switches to
// 14px from the md breakpoint (iPads), so 16px is pinned at every width. touch-manipulation also
// turns off double-tap zoom on the fields.
const fieldClass =
  "h-[52px] w-full min-w-0 touch-manipulation rounded-2xl border border-transparent bg-white/[0.08] px-4 text-[16px] md:text-[16px] text-white placeholder:text-white/65 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d1343f] focus-visible:ring-offset-0";

const nativeSelectClass = `${fieldClass} appearance-none pr-11 [color-scheme:dark] [&>option]:bg-[#221a1e]`;

// Inline field error component
const FieldError = ({ msg }: { msg?: string }) =>
  msg ? <p className="text-[11px] text-red-400 mt-1 px-1">{msg}</p> : null;

// Native select with a "Select ..." placeholder and the up/down chevrons on the right
const SelectField = ({
  id,
  value,
  onChange,
  placeholder,
  invalid,
  children,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  invalid?: boolean;
  children: ReactNode;
}) => (
  <div className="relative">
    <select
      id={id}
      className={`${nativeSelectClass}${invalid ? " border-red-500" : ""} ${value ? "text-white" : "text-white/65"}`}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="" disabled hidden>{placeholder}</option>
      {children}
    </select>
    <ChevronsUpDown
      className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/70"
      aria-hidden
    />
  </div>
);

const Signup = () => {
  const { user, loading: authLoading, roleLoading } = useAuth();
  const nav = useNavigate();
  const [loading, setLoading] = useState(false);
  const [recaptchaReady, setRecaptchaReady] = useState(false);
  const [recaptchaToken, setRecaptchaToken] = useState<string | null>(null);
  const [widgetId, setWidgetId] = useState<number | null>(null);
  const [accountType, setAccountType] = useState("Tesla Investment");
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [form, setForm] = useState({
    full_name: "",
    username: "",
    email: "",
    phone: "",
    gender: "",
    country: "",
    currency: "",
    password: "",
    confirm_password: "",
  });

  // Per-field inline errors
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Scale Google's fixed-size box to the width of the fields, capped so it never gets oversized
  const captchaRef = useRef<HTMLDivElement>(null);
  const [captchaScale, setCaptchaScale] = useState(1);

  useEffect(() => {
    const el = captchaRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) =>
      setCaptchaScale(Math.min(entry.contentRect.width / 302, 1.15))
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const renderWidget = () => {
      if (!window.grecaptcha) return;
      const container = document.getElementById("recaptcha-container");
      if (!container || container.childElementCount > 0) return;
      const id = window.grecaptcha.render(container, {
        sitekey: RECAPTCHA_SITE_KEY,
        theme: "dark",
        callback: (token: string) => setRecaptchaToken(token),
        "expired-callback": () => setRecaptchaToken(null),
        "error-callback": () => setRecaptchaToken(null),
      });
      setWidgetId(id);
      setRecaptchaReady(true);
    };

    if (window.grecaptcha) {
      window.grecaptcha.ready(renderWidget);
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>('script[src*="recaptcha/api.js"]');
    if (existing) {
      existing.addEventListener("load", () => window.grecaptcha?.ready(renderWidget));
      return;
    }

    const loadScript = (src: string, onFail: () => void) => {
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.onload = () => window.grecaptcha?.ready(renderWidget);
      script.onerror = () => { script.remove(); onFail(); };
      document.head.appendChild(script);
    };

    loadScript("https://www.google.com/recaptcha/api.js?render=explicit", () => {
      loadScript("https://www.recaptcha.net/recaptcha/api.js?render=explicit", () => {
        toast.error("Security check failed to load. Please refresh and try again.");
      });
    });
  }, []);

  useEffect(() => {
    if (authLoading || roleLoading || !user) return;
    nav("/dashboard", { replace: true });
  }, [user, authLoading, roleLoading, nav]);

  // Validate a single field and return error string or ""
  const validateField = (name: string, value: string): string => {
    switch (name) {
      case "full_name":
        if (!value.trim()) return "Full name is required";
        if (value.trim().length < 2) return "Full name must be at least 2 characters";
        return "";
      case "username":
        if (!value.trim()) return "Username is required";
        if (value.trim().length < 2) return "Username must be at least 2 characters";
        return "";
      case "email":
        if (!value.trim()) return "Email is required";
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) return "Enter a valid email address";
        return "";
      case "phone":
        if (!value.trim()) return "Phone number is required";
        if (value.trim().length < 6) return "Enter a valid phone number";
        return "";
      case "gender":
        if (!value) return "Please select a gender";
        return "";
      case "country":
        if (!value) return "Please select a country";
        return "";
      case "currency":
        if (!value) return "Please select a currency";
        return "";
      case "password":
        if (!value) return "Password is required";
        if (value.length < 6) return "Password must be at least 6 characters";
        return "";
      case "confirm_password":
        if (!value) return "Please confirm your password";
        if (value !== form.password) return "Passwords do not match";
        return "";
      default:
        return "";
    }
  };

  const handleChange = (name: string, value: string) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    // Clear error on change, re-validate if field already had an error
    const err = validateField(name, value);
    setErrors((prev) => ({ ...prev, [name]: err }));
  };

  // Validate all fields, return true if valid
  const validateAll = (): boolean => {
    const newErrors: Record<string, string> = {};
    let valid = true;
    (Object.keys(form) as Array<keyof typeof form>).forEach((key) => {
      const err = validateField(key, form[key]);
      if (err) { newErrors[key] = err; valid = false; }
    });
    setErrors(newErrors);
    // Scroll to first error
    if (!valid) {
      const firstKey = Object.keys(newErrors)[0];
      const el = document.getElementById(firstKey);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    return valid;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateAll()) return;

    setLoading(true);

    if (!recaptchaReady || !recaptchaToken) {
      setLoading(false);
      toast.error("Please check the box to confirm you're not a robot.");
      return;
    }

    const { data: verifyResult, error: verifyError } = await supabase.functions.invoke(
      "verify-recaptcha",
      { body: { token: recaptchaToken } }
    );

    if (verifyError || !verifyResult?.success) {
      setLoading(false);
      if (widgetId !== null) window.grecaptcha?.reset(widgetId);
      setRecaptchaToken(null);
      toast.error("We couldn't verify you're not a bot. Please try again.");
      return;
    }

    const { data, error } = await supabase.auth.signUp({
      email: form.email.trim().toLowerCase(),
      password: form.password,
      options: {
        emailRedirectTo: `${window.location.origin}/dashboard`,
        data: {
          full_name: form.full_name,
          username: form.username,
          country: form.country,
          currency: form.currency,
          gender: form.gender,
          phone: form.phone,
        },
      },
    });

    if (error) {
      setLoading(false);
      const msg = /already registered|already exists|user already/i.test(error.message)
        ? "An account with this email already exists — try logging in"
        : error.message;
      setErrors((prev) => ({ ...prev, email: msg }));
      return;
    }

    if (data.user) {
      // Nothing goes into profiles yet. The details wait here until an admin approves.
      const { error: profileError } = await (supabase as any).from("pending_registrations").insert({
        user_id: data.user.id,
        email: form.email.trim().toLowerCase(),
        full_name: form.full_name.trim(),
        username: form.username.trim(),
        phone: form.phone.trim(),
        gender: form.gender,
        country: form.country,
        currency: form.currency,
        account_type: accountType,
      });

      if (profileError) {
        console.error("Profile creation failed:", profileError);
        toast.error("Your registration could not be submitted. Please try again or contact support.");
        setLoading(false);
        return;
      }

      // NOTE: the send-email edge function expects the recipient in the
      // "to" field (see Deposit.tsx's calls) — this previously sent
      // "email" instead, which the function doesn't read, so no email
      // was ever actually delivered on signup.
      void supabase.functions.invoke("send-email", {
        body: {
          to: form.email.trim().toLowerCase(),
          first_name: form.full_name.trim().split(" ")[0] || "",
          subject: "Welcome to Tesla Equity",
          message: `<p style="margin:0 0 12px 0;">Welcome aboard! Thank you for registering with Tesla Equity.</p>
<p style="margin:0 0 4px 0;">Here are the details you submitted:</p>
<p style="margin:0 0 2px 0;">Username: <strong>${form.username.trim()}</strong></p>
<p style="margin:0 0 2px 0;">Account Type: <strong>${accountType}</strong></p>
<p style="margin:0 0 12px 0;">Currency: <strong>${form.currency}</strong></p>
<p style="margin:0 0 12px 0;">Please keep your login details safe and do not share them with anyone.</p>
<p style="margin:0 0 12px 0;">For more information or complaints, please make use of the Live Chat on your dashboard for assistance.</p>
<p style="margin:0;">Kind Regards,<br/>Tesla Equity Support Team</p>`,
        },
      }).catch(() => {});
    }

    setLoading(false);
    toast.success("Check your email for the confirmation code.");
    nav("/verify-email", { replace: true });
  };

  const invalid = (name: string) => (errors[name] ? " border-red-500" : "");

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

      <main className="relative flex flex-col items-center justify-center px-6 pb-44 pt-12 sm:px-8 lg:py-20">
        <Link to="/" className="mb-8 flex items-center justify-center lg:hidden">
          <BrandLogo className="h-4 w-auto" />
        </Link>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-lg rounded-[28px] border border-white/[0.14] bg-white/[0.06] p-5 shadow-2xl backdrop-blur-xl sm:p-8"
        >
          <h1 className="font-display text-2xl font-bold sm:text-3xl">Create your account</h1>
          <p className="mb-5 mt-1 text-sm text-white/60">Signup to start earning.</p>

          {/* One field per line on phones, two per line from the sm breakpoint up */}
          <form onSubmit={submit} className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 sm:gap-4 [&>*]:min-w-0" noValidate>

            <div>
              <Label htmlFor="full_name" className="sr-only">Full name</Label>
              <Input
                id="full_name"
                autoComplete="name"
                value={form.full_name}
                onChange={(e) => handleChange("full_name", e.target.value)}
                placeholder="Full name"
                className={fieldClass + invalid("full_name")}
              />
              <FieldError msg={errors.full_name} />
            </div>

            <div>
              <Label htmlFor="username" className="sr-only">Username</Label>
              <Input
                id="username"
                autoComplete="username"
                value={form.username}
                onChange={(e) => handleChange("username", e.target.value)}
                placeholder="Username"
                className={fieldClass + invalid("username")}
              />
              <FieldError msg={errors.username} />
            </div>

            <div>
              <Label htmlFor="email" className="sr-only">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={(e) => handleChange("email", e.target.value)}
                placeholder="Email"
                className={fieldClass + invalid("email")}
              />
              <FieldError msg={errors.email} />
            </div>

            <div>
              <Label htmlFor="phone" className="sr-only">Phone number</Label>
              <Input
                id="phone"
                type="tel"
                autoComplete="tel"
                value={form.phone}
                onChange={(e) => handleChange("phone", e.target.value)}
                placeholder="Phone"
                className={fieldClass + invalid("phone")}
              />
              <FieldError msg={errors.phone} />
            </div>

            {/* Account type: the red pill slides to the tab you pick */}
            <div className="sm:col-span-2" role="group" aria-label="Account type">
              <div className="grid grid-cols-[1fr_1fr_1.5fr] gap-1 rounded-full bg-white/[0.08] p-1.5">
                {ACCOUNT_TYPES.map(({ value, label }) => {
                  const active = accountType === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setAccountType(value)}
                      aria-label={value}
                      aria-pressed={active}
                      className="relative h-11 touch-manipulation rounded-full text-[13px] font-medium transition-transform duration-150 active:scale-[0.97] sm:text-sm"
                    >
                      {active && (
                        <motion.span
                          layoutId="account-type-pill"
                          className="absolute inset-0 rounded-full bg-[#d1343f] shadow-[0_6px_16px_-6px_rgba(209,52,63,0.85)]"
                          transition={{ type: "spring", stiffness: 420, damping: 36 }}
                        />
                      )}
                      <span
                        className={`relative z-10 whitespace-nowrap transition-colors duration-200 ${
                          active ? "text-white" : "text-white/70"
                        }`}
                      >
                        {label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <Label htmlFor="gender" className="sr-only">Gender</Label>
              <SelectField
                id="gender"
                value={form.gender}
                onChange={(v) => handleChange("gender", v)}
                placeholder="Select Gender"
                invalid={!!errors.gender}
              >
                {genders.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </SelectField>
              <FieldError msg={errors.gender} />
            </div>

            <div>
              <Label htmlFor="country" className="sr-only">Country</Label>
              <SelectField
                id="country"
                value={form.country}
                onChange={(v) => handleChange("country", v)}
                placeholder="Select Country"
                invalid={!!errors.country}
              >
                {countries.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </SelectField>
              <FieldError msg={errors.country} />
            </div>

            <div className="sm:col-span-2">
              <Label htmlFor="currency" className="sr-only">Currency</Label>
              <SelectField
                id="currency"
                value={form.currency}
                onChange={(v) => handleChange("currency", v)}
                placeholder="Select Currency"
                invalid={!!errors.currency}
              >
                {currencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.symbol ? `${c.code} — ${c.name} (${c.symbol})` : c.code}
                  </option>
                ))}
              </SelectField>
              <FieldError msg={errors.currency} />
            </div>

            <div>
              <Label htmlFor="password" className="sr-only">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPwd ? "text" : "password"}
                  autoComplete="new-password"
                  value={form.password}
                  onChange={(e) => handleChange("password", e.target.value)}
                  placeholder="Password"
                  className={`${fieldClass} pr-11${invalid("password")}`}
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-white/60 hover:text-white"
                  aria-label={showPwd ? "Hide password" : "Show password"}
                >
                  {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <FieldError msg={errors.password} />
            </div>

            <div>
              <Label htmlFor="confirm_password" className="sr-only">Confirm password</Label>
              <div className="relative">
                <Input
                  id="confirm_password"
                  type={showConfirm ? "text" : "password"}
                  autoComplete="new-password"
                  value={form.confirm_password}
                  onChange={(e) => handleChange("confirm_password", e.target.value)}
                  placeholder="Confirm"
                  className={`${fieldClass} pr-11${invalid("confirm_password")}`}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-white/60 hover:text-white"
                  aria-label={showConfirm ? "Hide password" : "Show password"}
                >
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <FieldError msg={errors.confirm_password} />
            </div>

            {/* The 1px offset and clipping hide Google's square border behind rounded corners */}
            <div ref={captchaRef} className="flex justify-center overflow-hidden rounded-2xl bg-white/[0.08] sm:col-span-2">
              <div
                className="overflow-hidden rounded-2xl"
                style={{ width: 302 * captchaScale, height: 76 * captchaScale }}
              >
                <div
                  id="recaptcha-container"
                  style={{
                    width: 304,
                    height: 78,
                    transformOrigin: "top left",
                    transform: `scale(${captchaScale}) translate(-1px, -1px)`,
                  }}
                />
              </div>
            </div>

            <Button
              type="submit"
              className="h-14 w-full rounded-full bg-[#d1343f] text-base font-semibold text-white hover:bg-[#e0404b] sm:col-span-2"
              disabled={loading || !recaptchaToken}
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Create account"}
            </Button>
          </form>

          <p className="mt-4 text-center text-sm text-white/65">
            Already have an account?{" "}
            <Link to="/login" className="font-medium text-white hover:underline">
              Log in
            </Link>
          </p>
        </motion.div>
      </main>
      <LiveEarningsPopup />
    </div>
  );
};
export default Signup;
