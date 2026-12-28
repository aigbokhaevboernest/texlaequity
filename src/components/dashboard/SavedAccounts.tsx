import { useCallback, useEffect, useState } from "react";
import { BookmarkPlus, Trash2, Wallet, Landmark, Bitcoin, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export type SavedMethod = "crypto" | "bank" | "flexiq" | "cashapp" | "paypal" | "venmo";
export interface SavedAccount { id: string; label: string; method: SavedMethod; details: Record<string, string> }
export interface Savable { method: SavedMethod; details: Record<string, string>; hint: string }

const METHOD_LABEL: Record<SavedMethod, string> = {
  crypto: "Crypto", bank: "Bank", flexiq: "Flexiq Verve", cashapp: "Cash App", paypal: "PayPal", venmo: "Venmo",
};
const iconFor = (m: SavedMethod) => (m === "crypto" ? Bitcoin : m === "bank" || m === "flexiq" ? Landmark : m === "cashapp" || m === "venmo" ? Smartphone : Wallet);

/** The user's own address book of payout accounts. Cards are never saved. */
export default function SavedAccounts({
  current, onUse,
}: { current: () => Savable | null; onUse: (a: SavedAccount) => void }) {
  const { user } = useAuth();
  const [list, setList] = useState<SavedAccount[] | null>(null);
  const [naming, setNaming] = useState<Savable | null>(null);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    const { data, error } = await (supabase as any)
      .from("saved_accounts").select("id, label, method, details").eq("user_id", user.id).order("created_at", { ascending: false });
    setList(error ? [] : ((data ?? []) as SavedAccount[]));
  }, [user?.id]);

  useEffect(() => { void load(); }, [load]);

  const startSave = () => {
    const c = current();
    if (!c) { toast.error("Fill in the account details first, then tap Save. Card details can\u2019t be saved."); return; }
    setNaming(c);
    setLabel(c.hint.slice(0, 40));
  };

  const save = async () => {
    if (!user || !naming) return;
    const name = label.trim();
    if (!name) return toast.error("Give this account a name");
    setBusy(true);
    const { error } = await (supabase as any).from("saved_accounts").insert({
      user_id: user.id, label: name.slice(0, 40), method: naming.method, details: naming.details,
    });
    setBusy(false);
    if (error) return toast.error(error.message || "Couldn't save this account");
    toast.success("Account saved");
    setNaming(null);
    void load();
  };

  const remove = async (a: SavedAccount) => {
    setList((cur) => (cur ?? []).filter((x) => x.id !== a.id));
    const { error } = await (supabase as any).from("saved_accounts").delete().eq("id", a.id);
    if (error) { toast.error("Couldn't remove it"); void load(); }
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-4 max-w-2xl space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-medium">Saved accounts</p>
        <button onClick={startSave} className="inline-flex items-center gap-1.5 text-[12px] text-primary font-medium hover:underline">
          <BookmarkPlus className="w-3.5 h-3.5" /> Save current details
        </button>
      </div>

      {naming && (
        <div className="flex gap-2 animate-in fade-in slide-in-from-top-1 duration-200">
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            maxLength={40}
            placeholder="Name, e.g. My BTC wallet"
            className="flex-1 min-w-0 h-10 rounded-lg border border-input bg-background px-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            style={{ fontSize: 16 }}
            autoFocus
          />
          <button onClick={save} disabled={busy} className="h-10 px-4 rounded-lg bg-foreground text-background text-[13px] font-medium disabled:opacity-60">
            {busy ? "Saving…" : "Save"}
          </button>
          <button onClick={() => setNaming(null)} className="h-10 px-3 rounded-lg border border-border text-[13px]">Cancel</button>
        </div>
      )}

      {list === null ? (
        <div className="skeleton-shimmer h-9 w-full rounded-lg" />
      ) : list.length === 0 ? (
        <p className="text-[12px] text-muted-foreground">
          Nothing saved yet. Fill in an account below and tap “Save current details” to reuse it next time.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {list.map((a) => {
            const Icon = iconFor(a.method);
            return (
              <span key={a.id} className="inline-flex items-center rounded-full border border-border bg-muted/40 overflow-hidden">
                <button onClick={() => onUse(a)} className="inline-flex items-center gap-1.5 pl-3 pr-2 py-1.5 text-[12px] hover:bg-muted transition-colors">
                  <Icon className="w-3.5 h-3.5 text-muted-foreground" />
                  <span className="font-medium max-w-[140px] truncate">{a.label}</span>
                  <span className="text-muted-foreground">· {METHOD_LABEL[a.method]}</span>
                </button>
                <button onClick={() => remove(a)} aria-label={`Remove ${a.label}`} className="px-2 py-1.5 text-muted-foreground hover:text-red-600 hover:bg-muted transition-colors">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
