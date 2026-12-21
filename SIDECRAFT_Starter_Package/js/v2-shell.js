/* SIDECRAFT V2 shell behaviour. Presentation only; feature scripts keep ownership of their controls. */
(() => {
  "use strict";
  const normalizePath = (value) => {
    const path = String(value || "/").replace(/\/+$/, "");
    return path || "/";
  };
  const current = normalizePath(location.pathname);
  document.documentElement.classList.add("sc-v2");
  const activate = () => {
    if (!document.body) return;
    document.body.classList.add("sc-v2");
    document.body.dataset.scPage = current.replace(/^\//, "").replace(/\//g, "-") || "home";
    document.querySelectorAll("main").forEach((main) => main.classList.add("sc-v2-main"));

    const markLinks = (root) => {
      root.querySelectorAll("a[href]").forEach((link) => {
        let url;
        try { url = new URL(link.href, location.origin); } catch (_) { return; }
        if (url.origin !== location.origin) return;
        const target = normalizePath(url.pathname);
        const same = target === current || (target === "/games" && current.startsWith("/games"));
        if (same) {
          link.classList.add("active");
          link.setAttribute("aria-current", "page");
        } else if (link.getAttribute("aria-current") === "page") {
          link.removeAttribute("aria-current");
          link.classList.remove("active");
        }
      });
    };
    markLinks(document);
    const nav = document.querySelector(".sc-liquid-drawer .nav");
    if (nav) markLinks(nav);

    document.querySelectorAll('a[href="#top"],a[data-scroll-top="true"]').forEach((link) => {
      if (link.dataset.scScrollTopBound === "true") return;
      link.dataset.scScrollTopBound = "true";
      link.addEventListener("click", (event) => {
        event.preventDefault();
        window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      });
    });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", activate, { once: true });
  else activate();
})();
