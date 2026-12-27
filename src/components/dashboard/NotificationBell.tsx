import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, ArrowDownToLine, ArrowUpFromLine, TrendingUp, Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useCurrency } from "@/hooks/useCurrency";

interface Notif {
  id: string; kind: string; title: string; body: string | null;
  amount: number | null; link: string | null; read_at: string | null; created_at: string;
}

const iconFor = (kind: string) =>
  kind.startsWith("deposit") ? ArrowDownToLine
  : kind.startsWith("withdrawal") ? ArrowUpFromLine
  : kind.startsWith("profit") ? TrendingUp : Info;

const toneFor = (kind: string) =>
  kind.endsWith("failed") ? "bg-red-500/10 text-red-600" : "bg-emerald-500/10 text-emerald-600";

function ago(iso: string) {
  const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(iso).toLocaleDateString();
}

export default function NotificationBell() {
  const { user } = useAuth();
  const { format } = useCurrency();
  const nav = useNavigate();
  const [items, setItems] = useState<Notif[]>([]);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    const { data, error } = await (supabase as any)
      .from("notifications")
      .select("id, kind, title, body, amount, link, read_at, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20);
    if (!error) setItems(((data ?? []) as any[]).map((n) => ({ ...n, amount: n.amount == null ? null : Number(n.amount) })));
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    void load();
    const ch = supabase
      .channel(`notifications-${user.id}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` }, () => void load())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user?.id, load]);

  const unread = items.filter((n) => !n.read_at).length;

  const markAllRead = async () => {
    const ids = items.filter((n) => !n.read_at).map((n) => n.id);
    if (!ids.length) return;
    const now = new Date().toISOString();
    setItems((cur) => cur.map((n) => (n.read_at ? n : { ...n, read_at: now })));
    await (supabase as any).from("notifications").update({ read_at: now }).in("id", ids);
  };

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) void markAllRead(); }}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="relative rounded-full h-9 w-9 p-0" aria-label="Notifications">
          <Bell className="w-4 h-4" />
          {unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-semibold flex items-center justify-center animate-in zoom-in duration-200">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[320px] p-0 overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex items-center justify-between">
          <p className="font-medium text-[14px]">Notifications</p>
          {unread > 0 && <span className="text-[11px] text-muted-foreground">{unread} new</span>}
        </div>
        <div className="max-h-[380px] overflow-y-auto">
          {items.length === 0 ? (
            <p className="p-8 text-center text-[13px] text-muted-foreground">
              You're all caught up. Updates about deposits, withdrawals and profit will show here.
            </p>
          ) : items.map((n) => {
            const Icon = iconFor(n.kind);
            return (
              <button
                key={n.id}
                onClick={() => { setOpen(false); void markAllRead(); if (n.link) nav(n.link); }}
                className={`w-full text-left flex gap-3 px-4 py-3 border-b border-border last:border-0 hover:bg-muted/60 transition-colors ${n.read_at ? "" : "bg-primary/5"}`}
              >
                <span className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center ${toneFor(n.kind)}`}>
                  <Icon className="w-4 h-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-medium truncate">{n.title}</span>
                    <span className="text-[10px] text-muted-foreground shrink-0">{ago(n.created_at)}</span>
                  </span>
                  <span className="block text-[12px] text-muted-foreground leading-snug">
                    {n.amount != null && <span className="text-foreground font-medium">{format(n.amount)} · </span>}
                    {n.body}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
