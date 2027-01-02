// A tab left open for a long time can end up blank: a newer version of the site
// was published, the old page files no longer exist, and the next page the app
// tries to load fails. These helpers reload the tab to pick up the new version.

const KEY = "tv:last-reload";
const MIN_GAP_MS = 30_000; // never reload in a loop
const IDLE_MS = 5 * 60_000; // check for a new version after this long away

/** Reload at most once per 30 seconds. Returns true if a reload was started. */
export function reloadForNewVersion(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < MIN_GAP_MS) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch { /* storage unavailable: still reload once below */ }
  window.location.reload();
  return true;
}

export const isChunkError = (msg: string) =>
  /dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError|error loading dynamically/i.test(msg);

const currentEntry = () =>
  Array.from(document.scripts).map((s) => s.src).find((src) => /\/assets\/index-[^/]+\.js/.test(src));

async function newVersionExists(): Promise<boolean> {
  const current = currentEntry();
  if (!current) return false;
  try {
    const res = await fetch("/", { cache: "no-store", headers: { accept: "text/html" } });
    if (!res.ok) return false;
    const html = await res.text();
    const m = html.match(/\/assets\/index-[^"']+\.js/);
    return !!m && !current.endsWith(m[0]);
  } catch {
    return false; // offline: leave the page alone
  }
}

const rootIsBlank = () => {
  const root = document.getElementById("root");
  return !!root && root.childElementCount === 0;
};

/** Call once at startup. */
export function watchForStaleTab() {
  let hiddenAt = 0;
  const onVisible = async () => {
    const away = hiddenAt ? Date.now() - hiddenAt : 0;
    hiddenAt = 0;
    if (rootIsBlank()) { reloadForNewVersion(); return; }
    if (away >= IDLE_MS && (await newVersionExists())) reloadForNewVersion();
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") hiddenAt = Date.now();
    else onVisible();
  });
  // Coming back from the browser's back/forward cache.
  window.addEventListener("pageshow", (e) => { if ((e as PageTransitionEvent).persisted) onVisible(); });
  window.addEventListener("online", () => { if (rootIsBlank()) reloadForNewVersion(); });
}
