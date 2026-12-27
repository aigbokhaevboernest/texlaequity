import { useCallback, useEffect, useState } from "react";
import { Bell, Megaphone, X } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";

type Notification = {
  id: string;
  kind: "announcement" | "car_order";
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
};

// The generated types don't include this table yet.
const db = supabase as any;

export default function Notifications() {
  const { user } = useAuth();
  const [items, setItems] = useState<Notification[]>([]);

  const load = useCallback(async () => {
    if (!user) return;
    const { data } = await db
      .from("notifications")
      .select("id, kind, title, body, read_at, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(30);
    setItems(data ?? []);
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    load();
    const ch = supabase
      .channel(`notifications-${user.id}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
        () => load()
      )
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user?.id, load]);

  const markRead = async (ids: string[]) => {
    if (!ids.length) return;
    const now = new Date().toISOString();
    setItems((prev) => prev.map((n) => (ids.includes(n.id) ? { ...n, read_at: now } : n)));
    await db.from("notifications").update({ read_at: now }).in("id", ids);
  };

  const unread = items.filter((n) => !n.read_at);
  const banner = unread.find((n) => n.kind === "announcement");

  return (
    <>
      <Popover onOpenChange={(open) => !open && markRead(unread.map((n) => n.id))}>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="sm" className="relative rounded-full h-9 w-9 p-0" aria-label={`Notifications, ${unread.length} unread`}>
            <Bell className="w-4 h-4" />
            {unread.length > 0 && (
              <span className="absolute top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-destructive text-destructive-foreground text-[10px] leading-4 font-semibold">
                {unread.length > 9 ? "9+" : unread.length}
              </span>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-[min(340px,calc(100vw-2rem))] p-0 max-h-[60vh] overflow-y-auto">
          {items.length === 0 ? (
            <p className="p-4 text-[13px] text-muted-foreground">No notifications yet.</p>
          ) : (
            <div className="divide-y divide-border">
              {items.map((n) => (
                <div key={n.id} className={`p-4 text-[12px] ${n.read_at ? "" : "bg-muted/60"}`}>
                  <p className="font-medium text-[13px]">{n.title}</p>
                  {n.body && <p className="text-muted-foreground whitespace-pre-line break-words mt-0.5">{n.body}</p>}
                  <p className="text-muted-foreground mt-1">{new Date(n.created_at).toLocaleString()}</p>
                  {n.kind === "car_order" && <Link to="/dashboard/cars" className="text-primary underline">View order</Link>}
                </div>
              ))}
            </div>
          )}
        </PopoverContent>
      </Popover>

      {/* Latest unread announcement, shown under the header until dismissed. */}
      {banner && (
        <div className="fixed left-4 right-4 top-20 z-30 mx-auto max-w-2xl rounded-2xl border border-border bg-card p-4 shadow-lg flex gap-3">
          <Megaphone className="w-4 h-4 mt-0.5 shrink-0" />
          <div className="min-w-0 flex-1 text-[13px]">
            <p className="font-medium">{banner.title}</p>
            {banner.body && <p className="text-muted-foreground whitespace-pre-line break-words">{banner.body}</p>}
          </div>
          <button onClick={() => markRead([banner.id])} aria-label="Dismiss announcement" className="shrink-0 self-start">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </>
  );
}
