import { ReactNode, useLayoutEffect, useState, useRef } from "react";
import { useLocation } from "react-router-dom";
import Loader from "./Loader";
import { AFTER_LOGOUT } from "@/lib/logoutFlag";

const LOADER_MS = 700;
const FADE_MS = 350;
const AUTH_PATHS = ["/login", "/signup", "/forgot-password", "/reset-password"];

export default function PageTransition({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [showLoader, setShowLoader] = useState(false);
  const [loaderLeaving, setLoaderLeaving] = useState(false);
  const prevPathRef = useRef<string | null>(null);

  // Layout effect so the loader is in place before the new page paints;
  // otherwise the dashboard shows for a frame and the loader pops over it.
  useLayoutEffect(() => {
    const prevPath = prevPathRef.current;
    const isAuthRoute = AUTH_PATHS.some((p) => location.pathname.startsWith(p));
    const cameFromAuthRoute = prevPath ? AUTH_PATHS.some((p) => prevPath.startsWith(p)) : false;

    const isDashboardRoute = location.pathname.startsWith("/dashboard");
    const cameFromDashboardRoute = prevPath ? prevPath.startsWith("/dashboard") : false;

    // Leaving the dashboard for anywhere else (logout can redirect to "/",
    // "/login", etc.) — treat it the same as a logout transition, no loader.
    const isLogoutTransition = cameFromDashboardRoute && !isDashboardRoute;

    const firstLoadAfterLogout = AFTER_LOGOUT && prevPath === null;
    prevPathRef.current = location.pathname;

    // Very first render: the opening splash screen already covers the page with
    // the same loader. Showing a second one on top made two rings out of step,
    // and as the top one faded the one underneath showed through: the flicker.
    if (prevPath === null) {
      setShowLoader(false);
      setLoaderLeaving(false);
      return;
    }

    // Dashboard routes: no loader, no flash when navigating within the
    // dashboard or refreshing it. Arriving from login/signup is the exception:
    // it gets the same page transition as every other route.
    if (isDashboardRoute && !cameFromAuthRoute) {
      setShowLoader(false);
      setLoaderLeaving(false);
      return;
    }

    const skipLoader = (isAuthRoute && cameFromAuthRoute) || isLogoutTransition || firstLoadAfterLogout;

    if (skipLoader) {
      setShowLoader(false);
      setLoaderLeaving(false);
      return;
    }

    // Always start each page at the top, so the new page never appears
    // half-scrolled underneath the loader.
    window.scrollTo(0, 0);

    // Show the loader, then fade it out (instead of cutting it) so the page
    // underneath is revealed smoothly.
    setShowLoader(true);
    setLoaderLeaving(false);
    const fade = window.setTimeout(() => setLoaderLeaving(true), LOADER_MS);
    const done = window.setTimeout(() => {
      setShowLoader(false);
      setLoaderLeaving(false);
    }, LOADER_MS + FADE_MS);
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(done);
    };
  }, [location.pathname]);

  return (
    <>
      {children}
      {showLoader && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-background transition-opacity ease-out"
          style={{ opacity: loaderLeaving ? 0 : 1, transitionDuration: `${FADE_MS}ms`, pointerEvents: loaderLeaving ? "none" : "auto" }}
        >
          <Loader />
        </div>
      )}
    </>
  );
}
