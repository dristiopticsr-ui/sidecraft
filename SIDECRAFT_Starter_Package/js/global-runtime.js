/* Registered from the universal Pages middleware on all HTML pages. */
(() => {
  "use strict";
  if (window.__SIDECRAFT_GLOBAL_RUNTIME__) return;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    window.__SIDECRAFT_INSTALL_PROMPT__ = event;
    window.dispatchEvent(new CustomEvent("sidecraft:installprompt", { detail: event }));
  });

  window.__SIDECRAFT_GLOBAL_RUNTIME__ = true;
  const updateCopyrightYear = () => {
    const year = String(new Date().getFullYear());
    document.querySelectorAll("#year").forEach((node) => { node.textContent = year; });
    if (!document.body) return;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.parentElement?.closest("script,style,textarea,noscript")) continue;
      if (/©\\s*20\\d{2}/.test(node.nodeValue || "")) {
        node.nodeValue = node.nodeValue.replace(/©\\s*20\\d{2}/g, "© " + year);
      }
    }
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", updateCopyrightYear, { once: true });
  } else {
    updateCopyrightYear();
  }
  if (!("serviceWorker" in navigator) || location.protocol !== "https:") return;
  const register = () => {
    if (window.__SIDECRAFT_SW_REGISTERED__) return;
    window.__SIDECRAFT_SW_REGISTERED__ = true;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      window.__SIDECRAFT_SW_REGISTERED__ = false;
    });
  };
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
})();