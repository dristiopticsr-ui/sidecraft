document.addEventListener("DOMContentLoaded", () => {
  const $ = (selector) => document.querySelector(selector);
  const year = $("#year");
  if (year) year.textContent = new Date().getFullYear();

  const menuButton = $(".mobile-menu"), nav = $(".nav");
  if (menuButton && nav) {
    menuButton.addEventListener("click", () => {
      nav.classList.toggle("open");
      menuButton.setAttribute("aria-expanded", nav.classList.contains("open") ? "true" : "false");
    });
  }

  const currentPath = location.pathname.replace(/\/$/, "") || "/";
  document.querySelectorAll(".nav a[data-nav]").forEach((link) => {
    const targetPath = new URL(link.href, location.origin).pathname.replace(/\/$/, "") || "/";
    if (targetPath === currentPath) { link.classList.add("active"); link.setAttribute("aria-current", "page"); }
  });
  const config = window.SIDECRAFT_CONFIG || {};
  const projectUrl = String(config.SUPABASE_URL || "").replace(/\/$/, "");
  const publishableKey = config.SUPABASE_PUBLISHABLE_KEY || "";
  if (!projectUrl || !publishableKey) return;

  const api = projectUrl + "/rest/v1";
  const headers = { apikey: publishableKey, Authorization: "Bearer " + publishableKey };

  function safeDestination(value) {
    const raw = String(value || "").trim();
    if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
    try {
      const url = new URL(raw);
      return ["https:", "http:"].includes(url.protocol) ? url.href : null;
    } catch (_) { return null; }
  }

  async function applyWebsiteSettings() {
    try {
      const response = await fetch(api + "/site_settings?select=announcement_enabled,announcement_text,hero_line_one,hero_line_two,hero_subtitle,hero_cta_label,hero_cta_url&id=eq.1", {
        headers, cache: "no-store"
      });
      if (!response.ok) return;
      const rows = await response.json();
      const settings = Array.isArray(rows) ? rows[0] : null;
      if (!settings) return;

      let bar = document.getElementById("site-announcement");
      if (settings.announcement_enabled && settings.announcement_text) {
        if (!bar) {
          bar = document.createElement("div");
          bar.id = "site-announcement";
          bar.className = "site-announcement";
          const shell = document.querySelector(".shell");
          if (shell) shell.insertBefore(bar, shell.firstChild);
        }
        if (bar) { bar.textContent = settings.announcement_text; bar.hidden = false; }
      } else if (bar) {
        bar.hidden = true;
      }

      const firstLine = document.getElementById("hero-title-line-one");
      const secondLine = document.getElementById("hero-title-line-two");
      const subtitle = document.getElementById("hero-subtitle");
      const cta = document.getElementById("hero-cta");
      if (firstLine && settings.hero_line_one) firstLine.textContent = settings.hero_line_one;
      if (secondLine && settings.hero_line_two) secondLine.textContent = settings.hero_line_two;
      if (subtitle && settings.hero_subtitle) subtitle.textContent = settings.hero_subtitle;
      if (cta) {
        const labelNode = Array.from(cta.childNodes).find((child) => child.nodeType === Node.TEXT_NODE);
        if (labelNode && settings.hero_cta_label) labelNode.textContent = settings.hero_cta_label + " ";
        const destination = safeDestination(settings.hero_cta_url);
        if (destination) cta.href = destination;
      }
    } catch (_) {
      // Keep the static site available when the settings API is unavailable.
    }
  }

  function makeSessionId() {
    const cryptoApi = window.crypto;
    if (cryptoApi && typeof cryptoApi.randomUUID === "function") return cryptoApi.randomUUID();
    const bytes = new Uint8Array(16);
    if (cryptoApi && typeof cryptoApi.getRandomValues === "function") cryptoApi.getRandomValues(bytes);
    else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
    return hex.slice(0,8) + "-" + hex.slice(8,12) + "-" + hex.slice(12,16) + "-" + hex.slice(16,20) + "-" + hex.slice(20);
  }

  function recordPageView() {
    if (location.pathname === "/admin.html") return;
    let sessionId;
    try {
      sessionId = sessionStorage.getItem("sidecraft_analytics_session");
      if (!sessionId) {
        sessionId = makeSessionId();
        sessionStorage.setItem("sidecraft_analytics_session", sessionId);
      }
    } catch (_) { return; }

    const pagePath = (location.pathname || "/").slice(0, 240);
    fetch(api + "/site_analytics", {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ session_id: sessionId, page_path: pagePath }),
      keepalive: true
    }).catch(() => {});
  }

  async function loadUsefulLinks() {
    const grid=document.getElementById("useful-links-grid");if(!grid)return;
    try{
      const response=await fetch(api+"/useful_links?select=id,title,description,url,thumbnail_url,category&is_published=eq.true&order=sort_order.asc,created_at.desc&limit=60",{headers,cache:"no-store"});
      if(!response.ok)throw new Error("Links unavailable");
      const links=await response.json();grid.replaceChildren();
      if(!links.length){grid.append(Object.assign(document.createElement("p"),{className:"useful-links-empty",textContent:"Useful resources are being curated. Check back soon."}));return;}
      links.forEach(item=>{
        const card=document.createElement("article");card.className="useful-link-card";
        if(item.thumbnail_url){const img=document.createElement("img");img.src=item.thumbnail_url;img.alt="";img.loading="lazy";img.onerror=()=>img.remove();card.append(img);}
        const category=document.createElement("span");category.className="useful-link-category";category.textContent=item.category||"Useful";
        const title=document.createElement("h3");title.textContent=item.title;
        const description=document.createElement("p");description.textContent=item.description||"";
        const link=document.createElement("a");link.href=safeDestination(item.url)||"#";link.target="_blank";link.rel="noopener noreferrer";link.className="line-link";link.textContent="Open resource ↗";
        card.append(category,title,description,link);grid.append(card);
      });
    }catch(_){grid.replaceChildren(Object.assign(document.createElement("p"),{className:"useful-links-empty",textContent:"Useful resources are temporarily unavailable."}));}
  }
  applyWebsiteSettings();loadUsefulLinks();recordPageView();
});