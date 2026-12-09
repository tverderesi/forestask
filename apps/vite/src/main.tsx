import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.tsx";
import { legacyDemoDestination } from "./legacy-entry-route";
import "./index.css";
import { ThemeProvider } from "./ui/theme-changer.tsx";

function redirectLegacyDemo() {
  const url = legacyDemoDestination(window.location);
  if (!url) return false;
  window.location.replace(url);
  return true;
}

if (!redirectLegacyDemo()) {
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </React.StrictMode>,
  );

  window.addEventListener("hashchange", redirectLegacyDemo);
}
