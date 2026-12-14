document.addEventListener("DOMContentLoaded", () => {
  const $ = (selector) => document.querySelector(selector);
  const year = $("#year");
  if (year) year.textContent = new Date().getFullYear();

  const menuButton = $(".mobile-menu"), nav = $(".nav");
  if (menuButton && nav) {
    const backdrop = document.createElement("button");
    backdrop.type = "button";
    backdrop.className = "sc-nav-backdrop";
    backdrop.setAttribute("aria-label", "Close navigation menu");
    document.body.appendChild(backdrop);
    const closeMenu = () => {
      nav.classList.remove("open");
      document.body.classList.remove("sc-menu-open");
      menuButton.setAttribute("aria-expanded", "false");
      menuButton.innerHTML = "☰";
    };
    menuButton.setAttribute("aria-expanded", "false");
    menuButton.addEventListener("click", () => {
      const opening = !nav.classList.contains("open");
      if (opening) {
        nav.classList.add("open");
        document.body.classList.add("sc-menu-open");
        menuButton.setAttribute("aria-expanded", "true");
        menuButton.innerHTML = "×";
      } else closeMenu();
    });
    backdrop.addEventListener("click", closeMenu);
    nav.querySelectorAll("a").forEach(link => link.addEventListener("click", closeMenu));
    document.addEventListener("keydown", event => { if (event.key === "Escape") closeMenu(); });
  }

  const currentPath = location.pathname.replace(/\/$/, "") || "/";
  document.querySelectorAll(".nav a[data-nav]").forEach((link) => {
    const targetPath = new URL(link.href, location.origin).pathname.replace(/\/$/, "") || "/";
    if (targetPath === currentPath) { link.classList.add("active"); link.setAttribute("aria-current", "page"); }
  });
  // SIDECRAFT global quick search: available from every page using the shared site script.
  const header = document.querySelector(".header");
  if (header && !document.getElementById("sc-global-search-trigger")) {
    const trigger = document.createElement("button");
    trigger.id = "sc-global-search-trigger";
    trigger.className = "sc-search-trigger";
    trigger.type = "button";
    trigger.setAttribute("aria-label", "Search SIDECRAFT");
    trigger.innerHTML = '<span aria-hidden="true">⌕</span><span>Search</span><kbd>/</kbd>';
    const cta = header.querySelector(".nav-cta");
    header.insertBefore(trigger, cta || null);

    const overlay = document.createElement("div");
    overlay.className = "sc-search-overlay";
    overlay.id = "sc-search-overlay";
    overlay.hidden = true;
    overlay.innerHTML = '<div class="sc-search-dialog" role="dialog" aria-modal="true" aria-label="Search SIDECRAFT"><div class="sc-search-head"><b>Search SIDECRAFT</b><button type="button" class="sc-search-close" aria-label="Close search">×</button></div><input class="sc-search-input" type="search" placeholder="Search tools, projects, AI, creator features…" autocomplete="off"><div class="sc-search-results" aria-live="polite"><p class="sc-search-hint">Type to find a tool or workspace.</p></div><div class="sc-search-foot"><span>ESC to close</span><span>Search across SIDECRAFT</span></div></div>';
    document.body.appendChild(overlay);
    const input = overlay.querySelector(".sc-search-input");
    const results = overlay.querySelector(".sc-search-results");
    const items = [
      ["Tools & Workbench","46 practical browser tools","/creative-tools.html","Tools"],
      ["Image Studio","Generate and download AI images","/image-studio.html","AI"],
      ["Creator Studio","Prompts, captions, scripts and names","/creator.html","Create"],
      ["AI Lab / Filex","Ask Filex for help and ideas","/ai.html","AI"],
      ["Project Vault","Organise projects, notes and links","/vault.html","Workspace"],
      ["Projects","Explore SIDECRAFT projects","/projects.html","Workspace"],
      ["My Portfolio","Personal profile and work","/portfolio.html","Profile"],
      ["Video Prompt Generator","Build prompts for video tools","/creative-tools.html?search=Video%20Prompt","Creator"],
      ["Photo to PDF","Combine photos into a PDF","/creative-tools.html?search=Photo%20to%20PDF","Files"],
      ["Website ZIP Builder","Create a starter website ZIP","/creative-tools.html?search=Website%20Starter","Developer"],
      ["HTML Live Playground","Test HTML in a live preview","/creative-tools.html?search=HTML%20Live","Developer"],
      ["JSON Formatter","Format and validate JSON","/creative-tools.html?search=JSON","Developer"],
      ["Image Compressor","Reduce image file size","/creative-tools.html?search=Image%20Compressor","Files"],
      ["Invoice Maker","Create a simple invoice","/creative-tools.html?search=Invoice","Business"],
      ["QR Code Generator","Create a QR code","/creative-tools.html?search=QR%20Code","Everyday"]
    ];
    function renderSearch(query) {
      const q = query.trim().toLowerCase();
      results.replaceChildren();
      if (!q) { const p=document.createElement("p");p.className="sc-search-hint";p.textContent="Try: PDF, image, website, JSON, caption or invoice.";results.append(p);return; }
      const found=items.filter(x=>x.join(" ").toLowerCase().includes(q)).slice(0,8);
      if (!found.length) { const p=document.createElement("p");p.className="sc-search-hint";p.textContent="No quick match. Search the complete tool library instead.";const a=document.createElement("a");a.className="sc-search-result";a.href="/creative-tools.html?search="+encodeURIComponent(query);const span=document.createElement("span");const b=document.createElement("b");b.textContent="Search all 46 tools for “"+query+"”";const small=document.createElement("small");small.textContent="Open the full Creative Workbench";span.append(b,small);a.append(span);results.append(p,a);return; }
      found.forEach(x=>{const a=document.createElement("a");a.className="sc-search-result";a.href=x[2];const copy=document.createElement("span");const b=document.createElement("b");b.textContent=x[0];const small=document.createElement("small");small.textContent=x[1];copy.append(b,small);const tag=document.createElement("em");tag.textContent=x[3];a.append(copy,tag);results.append(a);});
    }
    const close=()=>{overlay.hidden=true;document.body.classList.remove("sc-search-open");trigger.focus();};
    const open=()=>{overlay.hidden=false;document.body.classList.add("sc-search-open");input.value="";renderSearch("");setTimeout(()=>input.focus(),0);};
    trigger.addEventListener("click",open);
    overlay.querySelector(".sc-search-close").addEventListener("click",close);
    overlay.addEventListener("click",e=>{if(e.target===overlay)close();});
    input.addEventListener("input",()=>renderSearch(input.value));
    input.addEventListener("keydown",e=>{if(e.key==="Enter"){const first=results.querySelector("a");if(first)location.href=first.href;}});
    document.addEventListener("keydown",e=>{if((e.key==="/"&&!/INPUT|TEXTAREA/.test(document.activeElement.tagName))){e.preventDefault();open();}if(e.key==="Escape"&&!overlay.hidden)close();});
  }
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