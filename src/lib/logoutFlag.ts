/**
 * Logout does a full reload to /login (avoids races with GuestOnly). Without
 * this, the reload replays the opening splash + page loader. The flag survives
 * that one reload so the app can skip the opening animation and just fade in.
 */
const KEY = "tv:logged-out";

export function markLoggedOut() {
  try {
    sessionStorage.setItem(KEY, "1");
  } catch {
    /* ignore */
  }
}

/** True only for the page load that follows a logout. Read once, at startup. */
export const AFTER_LOGOUT: boolean = (() => {
  try {
    const v = sessionStorage.getItem(KEY) === "1";
    sessionStorage.removeItem(KEY);
    return v;
  } catch {
    return false;
  }
})();

const FADE_MS = 250;

/** Smoothly fade the whole app out before leaving. */
export function fadeOutApp(): Promise<void> {
  const root = document.getElementById("root");
  if (!root) return Promise.resolve();
  root.style.transition = `opacity ${FADE_MS}ms ease`;
  root.style.opacity = "0";
  root.style.pointerEvents = "none";
  return new Promise((r) => setTimeout(r, FADE_MS));
}

// After a logout reload: start invisible, then ease the login page in.
if (AFTER_LOGOUT) {
  const root = document.getElementById("root");
  if (root) {
    root.style.opacity = "0";
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        root.style.transition = `opacity ${FADE_MS + 100}ms ease`;
        root.style.opacity = "1";
      }),
    );
  }
}
