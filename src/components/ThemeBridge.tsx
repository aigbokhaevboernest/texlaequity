import { useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";
import { useTheme } from "@/lib/theme";

/**
 * Applies the dark theme only inside the dashboard. Public pages, login and
 * signup always stay light so the marketing look is unchanged.
 */
export default function ThemeBridge() {
  const { pathname } = useLocation();
  const theme = useTheme();
  const dark = theme === "dark" && pathname.startsWith("/dashboard");

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", dark);
    root.style.colorScheme = dark ? "dark" : "light";
  }, [dark]);

  return null;
}
