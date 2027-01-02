/* Load the same navigation presentation on every page that uses the shared site runtime. */
(() => {
  if (!document.querySelector('link[data-sc-global-header-css]')) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "/css/global-header.css?v=20261229-1";
    link.dataset.scGlobalHeaderCss = "true";
    document.head.appendChild(link);
  }
})();

/* BREVIMO global navigation: compact top bar + complete liquid-glass drawer. */
(() => {
  "use strict";
  if (window.__SC_GLOBAL_HEADER__) return;
  window.__SC_GLOBAL_HEADER__ = true;
  const ready = () => {
    const header = document.querySelector(".header");
    if (!header || header.dataset.scHeaderReady === "true") return;
    header.dataset.scHeaderReady = "true";
    const nav = header.querySelector(".nav");
    const brand = header.querySelector(".brand");
    if (!nav || !brand) return;

    const makeLink = (label, href, key) => {
      const a = document.createElement("a");
      a.href = href; a.dataset.nav = key;
      const icon = document.createElement("span");
      icon.className = "nav-icon";
      icon.setAttribute("aria-hidden", "true");
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("width", "18"); svg.setAttribute("height", "18");
      svg.setAttribute("fill", "none"); svg.setAttribute("stroke", "currentColor");
      svg.setAttribute("stroke-width", "1.7"); svg.setAttribute("stroke-linecap", "round"); svg.setAttribute("stroke-linejoin", "round");
      const paths = {
        home:"M3 10l9-7 9 7v10h-6v-6H9v6H3z",
        creator:"M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16z M14.5 6.5l3 3",
        "creator-growth-lab":"M4 5h16v14H4z M8 9h8 M8 13h5 M8 17h8",
        "filex-ai":"M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2z",
        make:"M12 2v5 M12 17v5 M2 12h5 M17 12h5 M5 5l3.5 3.5 M15.5 15.5 19 19 M19 5l-3.5 3.5 M8.5 15.5 5 19",
        agent:"M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z",
        voice:"M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3 M19 11a7 7 0 0 1-14 0 M12 18v4 M8 22h8",
        "paper-ai":"M6 3h9l4 4v14H6z M15 3v5h4 M9 12h7 M9 16h7",
        "image-studio":"M4 4h16v16H4z M7 15l3-3 3 3 2-2 3 3 M8 8h.01",
        "tools-library":"M3 6h18v14H3z M3 6l3-3h5l2 3 M8 11h8 M8 15h5",
        search:"M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15 M16 16l5 5 M10.5 7v4l3 2",
        explore:"M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19 M15.8 8.2l-2.1 5.5-5.5 2.1 2.1-5.5z",
        about:"M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20 M12 11v5 M12 7h.01",
        privacy:"M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z M9 12l2 2 4-4",
        flow:"M4 4h6v6H4z M14 14h6v6h-6z M10 7h2a3 3 0 0 1 3 3v4",
        "unmess-ai":"M4 6l2 2 3-3 M12 6h8 M4 12l2 2 3-3 M12 12h8 M4 18l2 2 3-3 M12 18h8",
        xray:"M4 4h16v16H4z M8 8h8v8H8z M12 2v2 M12 20v2 M2 12h2 M20 12h2",
        "tools-library":"M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z",
        labs:"M9 3h6 M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3 M8 15h8",
        sidedrop:"M4 7h16 M4 12h16 M4 17h16 M7 4l-3 3 3 3 M17 14l3 3-3 3",
        "roast-hype":"M12 3c1 4-3 5-1 9 1-2 3-3 4-5 4 4 4 10-1 13-5 2-10-2-8-7 1-3 3-5 6-10z",
        "what-if":"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M9.5 9a2.5 2.5 0 1 1 4.2 1.8c-1.2 1-1.7 1.4-1.7 3 M12 17h.01",
        "tool-requests":"M5 4h14v16H5z M8 8h8 M8 12h8 M8 16h5",
        blox:"M6 6h12l3 4v7a2 2 0 0 1-2 2h-2l-2-3H9l-2 3H5a2 2 0 0 1-2-2v-7z M8 11h4 M10 9v4 M16 11h.01 M18 13h.01",
        projects:"M3 7h18v13H3z M3 7l2-4h14l2 4 M9 7v13 M15 7v13",
        "work-os":"M3 3h8v8H3z M13 3h8v5h-8z M13 10h8v11h-8z M3 13h8v8H3z",
        host:"M4 5h16v14H4z M4 10h16 M7 7h.01 M11 7h.01 M8 15h8",
        vault:"M3 5h18v4H3z M5 9v11h14V9 M10 13h4",
        "useful-links":"M10 13a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.5 1.5 M14 11a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5",
        "all-tools":"M4 7h16v13H4z M8 7V4h8v3 M8 12h8 M8 16h5",
        "latefee":"M4 3h16v18H4z M8 8h8 M8 12h8 M8 16h5"
      };
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", paths[key] || "M4 4h16v16H4z M8 8h8v8H8z");
      svg.append(path); icon.append(svg);
      a.append(icon, document.createTextNode(label));
      return a;
    };
    // One canonical navigation model prevents page-specific menus drifting apart.
    const menuSections = [
      ["WORKSPACE", [
        ["Home", "/", "home"],
        ["Projects", "/projects", "projects"],
        ["Work OS", "/work-os", "work-os"],
        ["BREVIMO HOST", "/host", "host"],
        ["Voice & Calls", "/voice", "voice"],
        ["Games", "/games/", "blox"],
        ["Project Vault", "/vault", "vault"]
      ]],
      ["AI / ASSISTANTS", [
        ["BREVIMO Agent", "/agent", "agent"],
        ["Filex AI", "/ai", "filex-ai"],
        ["BREVIMO Frontdesk", "/frontdesk", "frontdesk"]
      ]],
      ["CREATE", [
        ["Creator Studio", "/creator", "creator"],
        ["Creator Growth Lab", "/creator-growth-lab", "creator-growth-lab"],
        ["MAKE — Build a tool", "/make", "make"],
        ["Paper AI", "/paper-ai.html", "paper-ai"],
        ["AI Image Studio", "/image-studio", "image-studio"],
        ["Flow Studio", "/flow", "flow"],
        ["Unmess AI", "/unmess-ai", "unmess-ai"],
        ["BREVIMO X-Ray", "/xray", "xray"],
        ["BREVIMO Labs", "/labs", "labs"],
        ["SideDrop", "/labs#sidedrop", "sidedrop"],
        ["Roast / Hype", "/labs#roast-hype", "roast-hype"],
        ["What If", "/labs#what-if", "what-if"]
      ]],
      ["EXPLORE", [
        ["Explore Hub", "/explore", "explore"],
        ["Tools Library", "/creative-tools", "tools-library"],
        ["LateFee", "/latefee/", "latefee"],
        ["Search Tools", "/creative-tools", "search"],
        ["Useful Links", "/useful-links", "useful-links"],
        ["Tool Requests", "/labs#tool-requests", "tool-requests"],
        ["All Tools", "/tools", "all-tools"]
      ]],
      ["ABOUT", [
        ["About BREVIMO", "/about", "about"],
        ["Privacy", "/privacy", "privacy"]
      ]]
    ];
    nav.replaceChildren();
    menuSections.forEach(([sectionName, links]) => {
      const group = document.createElement("div");
      group.className = "nav-group";
      const label = document.createElement("span");
      label.className = "nav-group-label";
      label.textContent = sectionName;
      group.append(label);
      links.forEach(([labelText, href, key]) => group.append(makeLink(labelText, href, key)));
      nav.append(group);
    });

    const quick = document.createElement("nav");
    quick.className = "sc-top-links";
    quick.setAttribute("aria-label", "Primary");
    [
      ["Home","/","home"],["Filex AI","/ai","filex-ai"],["MAKE","/make","make"],["HOST","/host","host"],["Voice & Calls","/voice","voice"],
      ["Image Studio","/image-studio","image-studio"],
      ["Tools","/creative-tools","library"],["Games","/games/","blox"]
    ].forEach(([label,href,key]) => quick.append(makeLink(label,href,key)));
    brand.insertAdjacentElement("afterend", quick);

    const addGroupLink = (group,label,href,key) => {
      if (nav.querySelector('a[data-nav="'+key+'"]')) return;
      nav.querySelector(".nav-group-label")?.closest(".nav-group");
      const groupName = ["flow","unmess-ai"].includes(key) ? "CREATE" : ["projects","vault"].includes(key) ? "WORKSPACE" : "EXPLORE";
      let target = [...nav.querySelectorAll(".nav-group")].find(g => (g.querySelector(".nav-group-label")?.textContent||"").trim().toUpperCase() === groupName);
      if (!target) { target=document.createElement("div");target.className="nav-group";nav.append(target); }
      const a=makeLink(label,href,key);target.append(a);
    };
    addGroupLink(nav,"Flow Studio","/flow","flow");
    addGroupLink(nav,"Unmess AI","/unmess-ai","unmess-ai");
    addGroupLink(nav,"BREVIMO X-Ray","/xray","xray");
    addGroupLink(nav,"Tools Library","/creative-tools","tools-library");
    addGroupLink(nav,"LateFee","/latefee/","latefee");
    addGroupLink(nav,"BREVIMO Labs","/labs","labs");
    addGroupLink(nav,"SideDrop","/labs#sidedrop","sidedrop");
    addGroupLink(nav,"Roast / Hype","/labs#roast-hype","roast-hype");
    addGroupLink(nav,"What If","/labs#what-if","what-if");
    addGroupLink(nav,"Tool Requests","/labs#tool-requests","tool-requests");
    addGroupLink(nav,"Blox Arcade","/games/","blox");
    addGroupLink(nav,"Projects","/projects","projects");
    addGroupLink(nav,"Project Vault","/vault","vault");
    addGroupLink(nav,"Useful Links","/useful-links","useful-links");
    addGroupLink(nav,"All Tools","/tools","all-tools");

    const backdrop=document.createElement("button");
    backdrop.type="button";backdrop.className="sc-liquid-backdrop";
    backdrop.setAttribute("aria-label","Close BREVIMO menu");
    const drawer=document.createElement("aside");
    drawer.className="sc-liquid-drawer";drawer.id="sc-global-drawer";
    drawer.setAttribute("aria-label","BREVIMO menu");drawer.setAttribute("aria-hidden","true");
    const drawerHead=document.createElement("div");drawerHead.className="sc-drawer-head";
    const heading=document.createElement("div");
    heading.innerHTML='<span class="sc-drawer-kicker">BREVIMO / NAVIGATION</span><strong>Explore the studio.</strong>';
    const close=document.createElement("button");close.type="button";close.className="sc-drawer-close";close.setAttribute("aria-label","Close menu");close.textContent="×";
    drawerHead.append(heading,close);drawer.append(drawerHead,nav);
    document.body.append(backdrop,drawer);

    const actions=document.createElement("div");actions.className="sc-header-actions";
    const menu=header.querySelector(".mobile-menu")||document.createElement("button");
    menu.className="mobile-menu sc-menu-trigger";menu.type="button";menu.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg><span>Menu</span>';
    menu.setAttribute("aria-label","Open menu");menu.setAttribute("aria-controls",drawer.id);menu.setAttribute("aria-expanded","false");
    const moveControls=()=>{
      const controls=[header.querySelector(".sc-account-control"),header.querySelector(".sc-theme-header-control"),header.querySelector("#sc-global-search-trigger"),menu].filter(Boolean);
      controls.forEach(el=>{if(el.parentElement!==actions)actions.append(el);});
      if(!menu.isConnected)actions.append(menu);
      if(actions.parentElement!==header)header.append(actions);
    };
    moveControls();
    const open=()=>{
      drawer.classList.add("is-open");backdrop.classList.add("is-open");
      drawer.setAttribute("aria-hidden","false");menu.setAttribute("aria-expanded","true");
      menu.setAttribute("aria-label","Close menu");document.body.classList.add("sc-drawer-open","sc-menu-open");
      close.focus();
    };
    const shut=(restoreFocus=true)=>{
      drawer.classList.remove("is-open");backdrop.classList.remove("is-open");
      drawer.setAttribute("aria-hidden","true");menu.setAttribute("aria-expanded","false");
      menu.setAttribute("aria-label","Open menu");document.body.classList.remove("sc-drawer-open","sc-menu-open");
      if(restoreFocus && menu.isConnected) menu.focus();
    };
    menu.addEventListener("click",e=>{e.preventDefault();e.stopImmediatePropagation();drawer.classList.contains("is-open")?shut(false):open();},true);
    window.addEventListener("pageshow",()=>{if(!drawer.classList.contains("is-open"))document.body.classList.remove("sc-drawer-open","sc-menu-open");});
    window.addEventListener("pagehide",()=>document.body.classList.remove("sc-drawer-open","sc-menu-open"));
    close.addEventListener("click",()=>shut(true));backdrop.addEventListener("click",()=>shut(true));
    drawer.addEventListener("click",e=>{if(e.target.closest("a"))shut(false);});
    document.addEventListener("keydown",e=>{if(e.key==="Escape"&&drawer.classList.contains("is-open")){e.preventDefault();shut(true);}});
    const sync=()=>{
      moveControls();
      nav.querySelectorAll("a[href]").forEach(link=>{
        if(link.querySelector(".nav-icon"))return;
        const icon=document.createElement("span");icon.className="nav-icon";icon.setAttribute("aria-hidden","true");
        const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("width","16");svg.setAttribute("height","16");svg.setAttribute("fill","none");svg.setAttribute("stroke","currentColor");svg.setAttribute("stroke-width","1.7");svg.setAttribute("stroke-linecap","round");svg.setAttribute("stroke-linejoin","round");
        const path=document.createElementNS("http://www.w3.org/2000/svg","path");path.setAttribute("d","M4 4h16v16H4z M8 8h8v8H8z");svg.append(path);icon.append(svg);link.prepend(icon);
      });
      const account=header.querySelector(".sc-account-control");
      if(account&&account.parentElement!==actions)actions.prepend(account);
      const acct=nav.querySelector(".sc-account-nav");
      if(acct){
        if(!acct.querySelector('[data-nav="account-vault"]'))acct.append(makeLink("Vault","/vault","account-vault"));
        if(!acct.querySelector('[data-nav="account-settings"]'))acct.append(makeLink("Settings","/profile#settings","account-settings"));
      }
      nav.querySelectorAll("a").forEach(a=>{if(a.textContent.trim()==="Sign in"&&a.closest(".nav-group")?.classList.contains("sc-account-nav"))a.remove();});
    };
    sync();
    new MutationObserver(sync).observe(header,{childList:true,subtree:true});
    new MutationObserver(sync).observe(nav,{childList:true,subtree:true});
    const removeEwc = root => {
      root.querySelectorAll?.("body *").forEach(el=>{
        if(el.children.length===0&&el.textContent.trim()==="EWC"&&!["SCRIPT","STYLE"].includes(el.tagName))el.remove();
      });
    };
    removeEwc(document);
    new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{
      if(node instanceof Element)removeEwc(node);
    }))).observe(document.body,{childList:true,subtree:true});
  };
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",ready,{once:true});else ready();
})();
/* BREVIMO shared UI assets: load after page-specific CSS so one header/theme system wins. */
(() => {
  const assets = [
    "/css/responsive-fixes.css?v=20261223-1",
    "/css/theme.css?v=20261223-1",
    "/css/global-header.css?v=20261223-1"
  ];
  for (const href of assets) {
    const path = new URL(href, location.href).pathname;
    if ([...document.querySelectorAll('link[rel="stylesheet"]')].some(link => new URL(link.href, location.href).pathname === path)) continue;
    const link = document.createElement("link");
    link.rel = "stylesheet"; link.href = href; link.dataset.sidecraftSharedStyle = "true";
    document.head.append(link);
  }
})();

document.addEventListener("DOMContentLoaded", () => {
  const $ = (selector) => document.querySelector(selector);
  const year = $("#year");
  if (year) year.textContent = new Date().getFullYear();

  const nav = document.querySelector(".sc-liquid-drawer .nav") || document.querySelector(".header .nav");
  const menuButton = document.querySelector(".header .sc-menu-trigger, .header .mobile-menu");

  // Navigation drawer lifecycle is owned by global-header.js. Avoid duplicate menu handlers and stale scroll locks.
  const currentPath = location.pathname.replace(/\/$/, "") || "/";
  if (nav) {
    let exploreGroup = [...nav.querySelectorAll(".nav-group")].find(group =>
      group.querySelector(".nav-group-label")?.textContent?.trim().toUpperCase() === "EXPLORE"
    );
    if (!exploreGroup) {
      exploreGroup = document.createElement("div");
      exploreGroup.className = "nav-group";
      const label = document.createElement("span");
      label.className = "nav-group-label";
      label.textContent = "EXPLORE";
      exploreGroup.append(label);
      nav.append(exploreGroup);
    }
    const setNavSvg=(icon,key)=>{const paths={blox:"M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z",labs:"M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12z","account-profile":"M20 21a8 8 0 0 0-16 0 M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8","account-admin":"M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z M9 12l2 2 4-4","account-signout":"M10 17l5-5-5-5 M15 12H3 M21 3v18",xray:"M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15 M16 16l5 5"};const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");svg.setAttribute("fill","none");svg.setAttribute("stroke","currentColor");svg.setAttribute("stroke-width","1.7");svg.setAttribute("stroke-linecap","round");svg.setAttribute("stroke-linejoin","round");const path=document.createElementNS("http://www.w3.org/2000/svg","path");path.setAttribute("d",paths[key]||"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18");svg.append(path);icon.append(svg);};
    const addExploreLink = (label, href, key, iconText) => {
      if (nav.querySelector(`a[data-nav="${key}"]`)) return;
      const link = document.createElement("a");
      link.href = href;
      link.dataset.nav = key;
      const icon = document.createElement("span");
      icon.className = "nav-icon";
      icon.setAttribute("aria-hidden", "true");
      setNavSvg(icon,key);
      link.append(icon, document.createTextNode(label));
      exploreGroup.append(link);
    };
    addExploreLink("Blox Arcade", "/games/", "blox", "");
    addExploreLink("BREVIMO Labs", "/labs", "labs", "");
  }
  document.querySelectorAll(".nav a[data-nav]").forEach((link) => {
    const targetPath = new URL(link.href, location.origin).pathname.replace(/\/$/, "") || "/";
    if (targetPath === currentPath) { link.classList.add("active"); link.setAttribute("aria-current", "page"); }
  });
  // Account navigation is rendered from the live Supabase session, never guessed from the current page.
  let accountNavGroup = null;
  if (nav) {
    accountNavGroup = document.createElement("div");
    accountNavGroup.className = "nav-group sc-account-nav";
    accountNavGroup.dataset.accountNav = "true";
    const title = document.createElement("span");
    title.className = "nav-group-label";
    title.textContent = "ACCOUNT";
    accountNavGroup.append(title);
    nav.append(accountNavGroup);
  }
  function closeAccountMenu() {
    const drawer = document.querySelector(".sc-liquid-drawer");
    const backdrop = document.querySelector(".sc-liquid-backdrop");
    drawer?.classList.remove("is-open");
    backdrop?.classList.remove("is-open");
    drawer?.setAttribute("aria-hidden", "true");
    document.body.classList.remove("sc-menu-open", "sc-drawer-open");
    if (menuButton) {
      menuButton.setAttribute("aria-expanded", "false");
      menuButton.setAttribute("aria-label", "Open menu");
      menuButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg><span>Menu</span>';
    }
  }
  function accountLink(label, href, key, iconText) {
    const link = document.createElement("a");
    link.href = href;
    link.dataset.nav = key;
    const icon = document.createElement("span");
    icon.className = "nav-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = iconText;
    link.append(icon, document.createTextNode(label));
    if ((new URL(href, location.origin).pathname.replace(/\/$/, "") || "/") === currentPath) {
      link.classList.add("active");
      link.setAttribute("aria-current", "page");
    }
    link.addEventListener("click", closeAccountMenu);
    return link;
  }
  function accountInitials(name) {
    const parts = String(name || "S").trim().split(/\s+/).filter(Boolean);
    return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0].slice(0, 2)).toUpperCase() || "S";
  }
  function setAccountControl(cta, user, profile) {
    const header = document.querySelector(".header");
    if (!cta && header) {
      cta = document.createElement("a");
      cta.className = "nav-cta";
      const searchButton = header.querySelector(".command-open");
      if (searchButton) header.insertBefore(cta, searchButton);
      else header.append(cta);
    }
    if (!cta) return;
    cta.classList.add("sc-account-control");
    cta.classList.toggle("is-signed-in", Boolean(user));
    cta.replaceChildren();
    const label = document.createElement("span");
    label.className = "sc-account-label";
    if (user) {
      const displayName = profile?.display_name || user.user_metadata?.display_name || user.user_metadata?.name || user.email?.split("@")[0] || "BREVIMO";
      const avatar = document.createElement("span");
      avatar.className = "sc-account-avatar";
      avatar.setAttribute("aria-hidden", "true");
      const rawImage = profile?.avatar_url || user.user_metadata?.avatar_url || user.user_metadata?.picture || user.user_metadata?.photo_url || "";
      let imageUrl = "";
      try {
        const parsed = new URL(String(rawImage), location.origin);
        if (parsed.protocol === "https:" || parsed.protocol === "http:") imageUrl = parsed.href;
      } catch (_) {}
      if (imageUrl) {
        const image = document.createElement("img");
        image.src = imageUrl;
        image.alt = "";
        image.loading = "eager";
        image.decoding = "async";
        image.referrerPolicy = "no-referrer";
        image.addEventListener("error", () => { avatar.textContent = accountInitials(displayName); }, { once: true });
        avatar.append(image);
      } else {
        avatar.textContent = accountInitials(displayName);
      }
      label.textContent = "Manage Account";
      cta.href = "/profile";
      cta.setAttribute("aria-label", "Manage Account");
      cta.setAttribute("title", "Manage Account");
      cta.append(avatar, label);
    } else {
      label.textContent = "Sign in";
      const guestIcon = document.createElement("span");
      guestIcon.className = "sc-account-avatar sc-account-guest";
      guestIcon.setAttribute("aria-hidden", "true");
      guestIcon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 21a7 7 0 0 1 14 0"/></svg>';
      cta.href = "/login";
      cta.setAttribute("aria-label", "Sign in to BREVIMO");
      cta.setAttribute("title", "Sign in to BREVIMO");
      cta.append(guestIcon, label);
    }
  }
  function renderAccountNavigation(user, profile) {
    const isAdmin = Boolean(user && profile?.is_admin);
    if (!accountNavGroup) {
      setAccountControl(document.querySelector(".header .nav-cta"), user, profile);
      return;
    }
    accountNavGroup.querySelectorAll("a,button").forEach(element => element.remove());
    const cta = document.querySelector(".header .nav-cta.sc-account-control") || document.querySelector(".header .nav-cta");
    if (user) {
      accountNavGroup.append(accountLink("Manage Account", "/profile", "account-profile", "◎"));
      if (isAdmin) accountNavGroup.append(accountLink("Admin Desk", "/admin", "account-admin", "⌘"));
      const logout = accountLink("Sign out", "#sign-out", "account-signout", "↪");
      logout.addEventListener("click", async (event) => {
        event.preventDefault();
        if (logout.getAttribute("aria-disabled") === "true") return;
        logout.setAttribute("aria-disabled", "true");
        const logoutText = [...logout.childNodes].find(node => node.nodeType === Node.TEXT_NODE);
        if (logoutText) logoutText.textContent = "Signing out…";
        const { error } = await accountClient.auth.signOut({ scope: "local" });
        if (error) {
          logout.removeAttribute("aria-disabled");
          if (logoutText) logoutText.textContent = "Sign out";
          logout.title = error.message || "Could not sign out";
          return;
        }
        closeAccountMenu();
        location.replace("/login?signedout=1");
      });
      accountNavGroup.append(logout);
    } else {
      accountNavGroup.append(accountLink("Create account", "/register", "account-register", "＋"));
    }
    setAccountControl(cta, user, profile);
  }
  window.addEventListener("sidecraft:profile-updated", (event) => {
    const state = window.SIDECRAFT_AUTH || {};
    if (event.detail?.profile) state.profile = { ...(state.profile || {}), ...event.detail.profile };
    window.SIDECRAFT_AUTH = state;
    setAccountControl(document.querySelector(".header .nav-cta.sc-account-control"), state.user, state.profile);
  });
  let accountClient = null;
  let authRenderVersion = 0;
  window.SIDECRAFT_AUTH = window.SIDECRAFT_AUTH || { ready: false, user: null, profile: null, session: null, client: null };
  async function initializeAccountNavigation() {
    const config = window.SIDECRAFT_CONFIG || {};
    if (!config.SUPABASE_URL || !config.SUPABASE_PUBLISHABLE_KEY) {
      renderAccountNavigation(null, false);
      window.SIDECRAFT_AUTH = Object.assign(window.SIDECRAFT_AUTH || {}, { ready: true, user: null, profile: null, session: null, client: null });
      window.dispatchEvent(new CustomEvent("sidecraft:auth-state", { detail: { user: null, profile: null, session: null } }));
      return;
    }
    if (!window.supabase) {
      await new Promise((resolve, reject) => {
        const existing = document.querySelector('script[data-sidecraft-supabase-loader]');
        if (existing) {
          existing.addEventListener("load", resolve, { once: true });
          existing.addEventListener("error", reject, { once: true });
          return;
        }
        const script = document.createElement("script");
        script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
        script.dataset.sidecraftSupabaseLoader = "true";
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
      });
    }
    if (!window.supabase) throw new Error("Account service could not be loaded.");
    accountClient = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    window.SIDECRAFT_AUTH = Object.assign(window.SIDECRAFT_AUTH || {}, {
      client: accountClient,
      ready: false,
      getSession: () => accountClient.auth.getSession(),
      getUser: () => accountClient.auth.getUser(),
      signOut: options => accountClient.auth.signOut(options)
    });
    const renderSession = async (session) => {
      const version = ++authRenderVersion;
      const user = session?.user || null;
      let profile = null;
      if (user) {
        try {
          const { data } = await accountClient.from("profiles")
            .select("is_admin,display_name,avatar_url")
            .eq("id", user.id).maybeSingle();
          profile = data || null;
        } catch (_) { profile = null; }
      }
      if (version !== authRenderVersion) return;
      renderAccountNavigation(user, profile);
      const state = { user, profile, session: session || null };
      window.SIDECRAFT_AUTH = Object.assign(window.SIDECRAFT_AUTH || {}, state, { client: accountClient, ready: true });
      window.dispatchEvent(new CustomEvent("sidecraft:auth-state", { detail: state }));
    };
    const { data, error } = await accountClient.auth.getSession();
    if (error) throw error;
    await renderSession(data?.session || null);
    accountClient.auth.onAuthStateChange((event, session) => {
      Promise.resolve().then(() => renderSession(session)).catch(error => console.warn("BREVIMO auth state refresh failed", error));
    });
  }
  initializeAccountNavigation().catch(error => console.warn("BREVIMO account navigation could not initialize", error));
  // One shared command palette is loaded across BREVIMO pages.
  const commandPaletteLoaded = [...document.scripts].some(script => {
    try { return new URL(script.src, location.href).pathname === "/js/command-bar.js"; }
    catch (_) { return false; }
  });
  if (!commandPaletteLoaded) {
    const commandScript = document.createElement("script");
    commandScript.src = "/js/command-bar.js?v=20261223-1";
    commandScript.defer = true;
    document.body.append(commandScript);
  }

  // Global light/dark theme control, shared across all pages using site.js.
  const savedTheme = (() => { try { return localStorage.getItem("sidecraft_theme"); } catch (_) { return null; } })();
  const initialTheme = savedTheme === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = initialTheme;
  if (!document.getElementById("sc-theme-styles")) {
    const themeStyles = document.createElement("link");
    themeStyles.id = "sc-theme-styles";
    themeStyles.rel = "stylesheet";
    themeStyles.href = "/css/theme.css?v=20261223-1";
    document.head.appendChild(themeStyles);
  }
  if (nav && !document.getElementById("sc-theme-toggle")) {
    const themeButton = document.createElement("button");
    themeButton.type = "button";
    themeButton.id = "sc-theme-toggle";
    themeButton.className = "sc-theme-control sc-theme-header-control";
    themeButton.innerHTML = '<span class="sc-theme-name"></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 15.2A8.5 8.5 0 0 1 8.8 3.5 8.5 8.5 0 1 0 20.5 15.2z"/></svg>';
    const paintThemeButton = () => {
      const dark = document.documentElement.dataset.theme === "dark";
      themeButton.querySelector(".sc-theme-name").textContent = dark ? "Dark mode" : "Light mode";
      themeButton.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
      themeButton.setAttribute("aria-pressed", String(dark));
    };
    themeButton.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem("sidecraft_theme", next); } catch (_) {}
      paintThemeButton();
    });
    const header = document.querySelector(".header");
    if (header) header.append(themeButton);
    paintThemeButton();
  }

  const config = window.SIDECRAFT_CONFIG || {};
  const projectUrl = String(config.SUPABASE_URL || "").replace(/\/$/, "");
  const publishableKey = config.SUPABASE_PUBLISHABLE_KEY || "";
  // Load Autopilot before its task runner; preserve execution order for dynamic scripts.
  const loadBrevimoScript = (src) => new Promise((resolve, reject) => {
    const existing = [...document.scripts].find(script => new URL(script.src || location.href, location.href).pathname === src.split("?")[0]);
    if (existing) { if (existing.dataset.loaded === "true") resolve(); else { existing.addEventListener("load", resolve, { once: true }); existing.addEventListener("error", reject, { once: true }); } return; }
    const script = document.createElement("script");
    script.src = src;
    script.async = false;
    script.onload = () => { script.dataset.loaded = "true"; resolve(); };
    script.onerror = reject;
    document.body.appendChild(script);
  });
  loadBrevimoScript("/js/autopilot.js?v=20261223-1")
    .then(() => loadBrevimoScript("/js/autopilot-runner.js?v=20261223-1"))
    .catch(() => {});
  if (nav && !nav.querySelector('[data-nav="xray"]')) {
    const exploreGroup = [...nav.querySelectorAll(".nav-group")].find(group => group.querySelector('[data-nav="library"]'));
    if (exploreGroup) {
      const link = document.createElement("a");
      link.href = "/xray"; link.dataset.nav = "xray";
      const icon = document.createElement("span"); icon.className = "nav-icon"; icon.setAttribute("aria-hidden", "true"); setNavSvg(icon,"xray");
      link.append(icon, document.createTextNode("X-Ray"));
      const libraryLink = exploreGroup.querySelector('[data-nav="library"]');
      libraryLink.after(link);
    }
  }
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
    if (location.pathname === "/admin") return;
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

  // Installable BREVIMO PWA and safe offline app-shell caching.
  if (!document.querySelector('link[rel="manifest"]')) {
    const manifestLink = document.createElement("link");
    manifestLink.rel = "manifest"; manifestLink.href = "/manifest.json";
    document.head.appendChild(manifestLink);
  }
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}), { once: true });
  }



/* Prevent footer back-to-top links from leaving a bare hash in the URL. */
document.addEventListener("DOMContentLoaded",()=>{document.querySelectorAll('.footer a[href="#"]').forEach(a=>{if(/BACK TO TOP/i.test(a.textContent)){a.addEventListener("click",e=>{e.preventDefault();window.scrollTo({top:0,behavior:"smooth"});});}});});
