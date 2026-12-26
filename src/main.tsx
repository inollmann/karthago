import "@fontsource-variable/inter";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/app.css";
import "./styles/city.css";
import "./styles/flat.css";
import "./styles/mood.css";
import "./styles/calendar.css";
import "./styles/wishlist.css";
import "./styles/finance.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { loadHome } from "@/flat/home";

// The app reads the home while its modules are evaluated, so it comes first
await loadHome();
const { App } = await import("@/App");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Shows a page of its own when the server cannot be reached. Browsers allow it
// over HTTPS and on localhost only; everything else works without it.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
}
