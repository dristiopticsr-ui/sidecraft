/* SIDECRAFT Editorial Rebuild — small progressive enhancements only. */
(() => {
  "use strict";
  if (window.__SC_EDITORIAL_REBUILD__) return;
  window.__SC_EDITORIAL_REBUILD__ = true;

  const init = () => {
    document.documentElement.classList.add("sc-editorial-rebuild");
    document.body?.classList.add("sc-editorial-rebuild");

    const main = document.querySelector("main");
    if (main && !main.id) main.id = "main-content";

    if (main && !document.querySelector(".skip-link")) {
      const skip = document.createElement("a");
      skip.className = "skip-link";
      skip.href = "#" + main.id;
      skip.textContent = "Skip to content";
      document.body.insertBefore(skip, document.body.firstChild);
    }

    const trimSlash = value => value.length > 1 && value.endsWith("/") ? value.slice(0, -1) : value;
    const path = trimSlash(location.pathname) || "/";
    const normalize = value => {
      try {
        const url = new URL(value, location.origin);
        return trimSlash(url.pathname) || "/";
      } catch (_) { return ""; }
    };

    document.querySelectorAll(".sc-top-links a[href], .sc-liquid-drawer .nav a[href], #sidecraft-main-nav a[href]").forEach(link => {
      const target = normalize(link.getAttribute("href"));
      if (target && target === path) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
      if (link.target === "_blank") {
        link.rel = (link.rel + " noopener noreferrer").trim();
      }
    });

    document.querySelectorAll('a[href="#"]').forEach(link => {
      if (/back to top/i.test(link.textContent || "")) {
        link.addEventListener("click", event => {
          event.preventDefault();
          window.scrollTo({ top: 0, behavior: "smooth" });
        }, { passive: false });
      }
    });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
