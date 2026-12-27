import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";
const KEY = "tv-theme";
const listeners = new Set<() => void>();

function read(): Theme {
  try { return localStorage.getItem(KEY) === "dark" ? "dark" : "light"; } catch { return "light"; }
}
let current: Theme = typeof window === "undefined" ? "light" : read();

export function setTheme(t: Theme) {
  current = t;
  try { localStorage.setItem(KEY, t); } catch { /* ignore */ }
  listeners.forEach((l) => l());
}

export function useTheme(): Theme {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => current,
    () => "light" as Theme,
  );
}
