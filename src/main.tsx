import "./lib/google-translate-dom-patch";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { reloadForNewVersion, watchForStaleTab } from "./lib/newVersion";

// Stray promise rejections (network drops, aborted requests) must never take the app down.
window.addEventListener("unhandledrejection", (e) => {
  console.warn("[unhandledrejection]", e.reason);
  e.preventDefault();
});
// A new deploy removes old page files: reload to get the new version.
window.addEventListener("vite:preloadError", (e) => {
  e.preventDefault();
  reloadForNewVersion();
});
// A tab left open for a long time is checked when you come back to it.
watchForStaleTab();

createRoot(document.getElementById("root")!).render(<App />);
