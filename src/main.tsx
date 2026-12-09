/// <reference types="vite/client" />
import React from "react";
import ReactDOM from "react-dom/client";
import "./styles.css";
import App from "./App";
import { installModalExit } from "./lib/modalExit";
import { installTabSlide } from "./lib/tabSlide";
import { OS } from "./lib/platform";

installModalExit();
installTabSlide();

// The OS, for the few rules that differ by platform (App.css: no traffic-light gap off macOS)
document.documentElement.dataset.platform = OS;

// The webview's own menu (Reload, and Inspect in dev builds) is not an app menu: rows open their "…" menu on
// right-click instead (see RowMenu). Keep the native menu only where it edits or copies text.
// Dev builds keep it everywhere, so Inspect Element stays reachable.
if (!import.meta.env.DEV)
  document.addEventListener("contextmenu", (e) => {
    if ((e.target as Element).closest?.("input, textarea, [contenteditable]")) return;
    if (!window.getSelection()?.isCollapsed) return;
    e.preventDefault();
  });

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
