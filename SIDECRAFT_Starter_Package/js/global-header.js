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
    // BREVIMO brand mark: normalize every shared header/footer mark to B.
    document.querySelectorAll(".brand-mark").forEach((mark) => {
      mark.textContent = "B";
      mark.setAttribute("aria-hidden", "true");
    });
    document.querySelectorAll(".agent-logo-mark").forEach((mark) => {
      mark.textContent = "B";
    });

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
        nextmove:"M5 12h14 M13 6l6 6-6 6 M4 6h4 M4 18h4",
        creator:"M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16z M14.5 6.5l3 3",
        "creator-growth-lab":"M4 5h16v14H4z M8 9h8 M8 13h5 M8 17h8",
        "filex-ai":"M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2z",
        make:"M12 2v5 M12 17v5 M2 12h5 M17 12h5 M5 5l3.5 3.5 M15.5 15.5 19 19 M19 5l-3.5 3.5 M8.5 15.5 5 19",
        agent:"M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z",
        frontdesk:"M4 5h16v14H4z M8 9h8 M8 13h5 M8 17h8",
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
        "open-source":"M4 5h16v14H4z M8 9h8 M8 13h5 M12 2v3 M12 19v3",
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
        "all-tools":"M4 7h16v13H4z M8 7V4h8v3 M8 12h8 M8 16h5"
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
        ["NEXTMOVE", "/nextmove/", "nextmove"],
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
        ["Open Source Hub", "/open-source", "open-source"],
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
      ["Home","/","home"],["NEXTMOVE","/nextmove/","nextmove"],["Filex AI","/ai","filex-ai"],["Frontdesk","/frontdesk","frontdesk"],["MAKE","/make","make"],["HOST","/host","host"],["Voice & Calls","/voice","voice"],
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
