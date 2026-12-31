import "./lib/google-translate-dom-patch";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

// Stray promise rejections (network drops, aborted requests) must never take the app down.
window.addEventListener("unhandledrejection", (e) => {
  console.warn("[unhandledrejection]", e.reason);
  e.preventDefault();
});
// A new deploy removes old chunk files: reload once to get the new version.
window.addEventListener("vite:preloadError", () => {
  try {
    if (!sessionStorage.getItem("chunk_reload_done")) {
      sessionStorage.setItem("chunk_reload_done", "1");
      window.location.reload();
    }
  } catch { /* ignore */ }
});

createRoot(document.getElementById("root")!).render(<App />);
