import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type AppRole = "admin" | "moderator" | "user";

interface AuthCtx {
  user: User | null;
  session: Session | null;
  role: AppRole | null;
  isAdmin: boolean;
  loading: boolean;          // auth resolved
  roleLoading: boolean;      // role lookup resolved
  signOut: () => Promise<void>;
  refreshRole: () => Promise<void>;
}

const AuthContext = createContext<AuthCtx>({
  user: null,
  session: null,
  role: null,
  isAdmin: false,
  loading: true,
  roleLoading: true,
  signOut: async () => {},
  refreshRole: async () => {},
});

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [roleLoading, setRoleLoading] = useState(true);

  useEffect(() => {
    console.log("[auth:state]", {
      userId: user?.id ?? null,
      email: user?.email ?? null,
      role,
      isAdmin: role === "admin",
      loading,
      roleLoading,
    });
  }, [user?.id, user?.email, role, loading, roleLoading]);

  // NOTE: Roles are stored in the secure `user_roles` table (not profiles)
  // to prevent client-side privilege escalation. We expose the resolved role
  // here so every page can read it via `useAuth()`.
  const fetchRole = async (uid: string | undefined, label: string) => {
    if (!uid) {
      setRole(null);
      setRoleLoading(false);
      console.log(`[auth:${label}] no user → role=null`);
      return;
    }
    setRoleLoading(true);
    let data: { role: AppRole }[] | null = null;
    let error: { message: string } | null = null;
    try {
      const res = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", uid)
        .returns<{ role: AppRole }[]>();
      data = res.data;
      error = res.error;
    } catch (e) {
      error = { message: String(e) };
    }

    if (error) {
      console.warn(`[auth:${label}] role fetch error`, error.message);
      setRole("user");
    } else {
      const roleRows = Array.isArray(data) ? data : [];
      const resolved = roleRows.some((entry) => entry.role === "admin")
        ? "admin"
        : roleRows.some((entry) => entry.role === "moderator")
          ? "moderator"
          : "user";
      setRole(resolved);
      console.log(`[auth:${label}]`, {
        uid,
        role: resolved,
        rows: roleRows.map((entry) => entry.role),
      });
    }
    setRoleLoading(false);
  };

  useEffect(() => {
    // 1. Subscribe FIRST so we never miss an event
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      setUser(s?.user ?? null);
      // Defer Supabase calls out of the auth callback to avoid deadlocks
      if (event === "SIGNED_OUT") {
        setRole(null);
        setRoleLoading(false);
        console.log("[auth:SIGNED_OUT]");
        return;
      }
      if (s?.user) {
        setTimeout(() => fetchRole(s.user.id, event), 0);
      }
    });

  // 2. THEN check existing session
supabase.auth.getSession().then(async ({ data: { session: s } }) => {
  try {
    if (s?.user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("status")
        .eq("user_id", s.user.id)
        .maybeSingle();

      if (profile?.status === "blocked") {
        await supabase.auth.signOut();
        setSession(null);
        setUser(null);
        setLoading(false);
        setRoleLoading(false);
        window.location.href = "/login?blocked=true";
        return;
      }
    }
  } catch (e) {
    // A network hiccup here must never leave the app on a spinner.
    console.warn("[auth] status check failed", e);
  }

  setSession(s);
  setUser(s?.user ?? null);
  setLoading(false);
  fetchRole(s?.user?.id, "INITIAL").catch(() => setRoleLoading(false));
}).catch((e) => {
  console.warn("[auth] getSession failed", e);
  setLoading(false);
  setRoleLoading(false);
});

    return () => subscription.unsubscribe();
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
    setRole(null);
  };

  const refreshRole = async () => {
    await fetchRole(user?.id, "REFRESH");
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        role,
        isAdmin: role === "admin",
        loading,
        roleLoading,
        signOut,
        refreshRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
