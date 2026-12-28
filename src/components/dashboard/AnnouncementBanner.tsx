import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Info, CheckCircle2, AlertTriangle, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

interface Ann { id: string; message: string; tone: "info" | "success" | "warning"; link: string | null; expires_at: string | null }

const TONES = {
  info: { box: "bg-sky-500/10 border-sky-500/30 text-foreground", icon: Info, ic: "text-sky-600" },
  success: { box: "bg-emerald-500/10 border-emerald-500/30 text-foreground", icon: CheckCircle2, ic: "text-emerald-600" },
  warning: { box: "bg-amber-500/10 border-amber-500/30 text-foreground", icon: AlertTriangle, ic: "text-amber-600" },
};

const keyFor = (uid: string) => `tv:ann-dismissed:${uid}`;
const readDismissed = (uid: string): string[] => {
  try { return JSON.parse(localStorage.getItem(keyFor(uid)) || "[]"); } catch { return []; }
};

/** Messages posted by the team from the admin panel. Each user can close one; it stays closed for them. */
export default function AnnouncementBanner() {
  const { user } = useAuth();
  const [items, setItems] = useState<Ann[]>([]);
  const [dismissed, setDismissed] = useState<string[]>([]);
  useEffect(() => { setDismissed(user ? readDismissed(user.id) : []); }, [user?.id]);

  const load = useCallback(async () => {
    const { data, error } = await (supabase as any)
      .from("announcements")
      .select("id, message, tone, link, expires_at")
      .eq("active", true)
      .order("created_at", { ascending: false })
      .limit(5);
    if (error) return;
    const now = Date.now();
    setItems(((data ?? []) as Ann[]).filter((a) => !a.expires_at || new Date(a.expires_at).getTime() > now));
  }, []);

  useEffect(() => {
    if (!user) return;
    void load();
    const ch = supabase
      .channel(`announcements-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "announcements" }, () => void load())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user?.id, load]);

  const close = (id: string) => {
    const next = [...dismissed, id].slice(-50);
    setDismissed(next);
    try { if (user) localStorage.setItem(keyFor(user.id), JSON.stringify(next)); } catch { /* ignore */ }
  };

  const visible = items.filter((a) => !dismissed.includes(a.id));
  if (visible.length === 0) return null;

  return (
    <div className="space-y-2 mb-6">
      {visible.map((a) => {
        const t = TONES[a.tone] ?? TONES.info;
        const Icon = t.icon;
        const internal = a.link?.startsWith("/");
        const external = a.link?.startsWith("https://");
        const text = <span className="text-[13px] leading-snug">{a.message}</span>;
        return (
          <div key={a.id} className={`flex items-start gap-3 rounded-xl border px-4 py-3 animate-in fade-in slide-in-from-top-1 duration-300 ${t.box}`}>
            <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${t.ic}`} />
            <div className="flex-1 min-w-0">
              {internal ? <Link to={a.link!} className="hover:underline">{text}</Link>
                : external ? <a href={a.link!} target="_blank" rel="noopener noreferrer" className="hover:underline">{text}</a>
                : text}
            </div>
            <button onClick={() => close(a.id)} aria-label="Dismiss" className="p-0.5 -m-0.5 text-muted-foreground hover:text-foreground">
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
