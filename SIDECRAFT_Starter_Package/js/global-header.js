/* SIDECRAFT global navigation: compact top bar + complete liquid-glass drawer. */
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
        "filex-ai":"M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2z",
        "image-studio":"M4 4h16v16H4z M7 15l3-3 3 3 2-2 3 3 M8 8h.01",
        library:"M4 4h16v16H4z M8 8h3v3H8z M14 8h3v3h-3z M8 14h3v3H8z M14 14h3v3h-3z",
        flow:"M4 4h6v6H4z M14 14h6v6h-6z M10 7h2a3 3 0 0 1 3 3v4",
        "unmess-ai":"M4 6l2 2 3-3 M12 6h8 M4 12l2 2 3-3 M12 12h8 M4 18l2 2 3-3 M12 18h8",
        xray:"M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15 M16 16l5 5 M10.5 7v4l3 2",
        "tools-library":"M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z",
        labs:"M9 3h6 M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3 M8 15h8",
        sidedrop:"M4 7h16 M4 12h16 M4 17h16 M7 4l-3 3 3 3 M17 14l3 3-3 3",
        "roast-hype":"M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2L12 3",
        "what-if":"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M9.5 9a2.5 2.5 0 1 1 4.2 1.8c-1.2 1-1.7 1.4-1.7 3 M12 17h.01",
        "tool-requests":"M5 4h14v16H5z M8 8h8 M8 12h8 M8 16h5",
        blox:"M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z",
        projects:"M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z",
        vault:"M3 5h18v4H3z M5 9v11h14V9 M10 13h4",
        "useful-links":"M10 13a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.5 1.5 M14 11a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5",
        "all-tools":"M4 4h16v16H4z M8 8h3v3H8z M14 8h3v3h-3z M8 14h3v3H8z M14 14h3v3h-3z",
        creator:"M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16z M14.5 6.5l3 3",
        "paper-ai":"M6 3h9l4 4v14H6z M15 3v5h4 M9 12h7 M9 16h7",
        search:"M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15 M16 16l5 5 M10.5 7v4l3 2",
        about:"M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20 M12 11v5 M12 7h.01",
        privacy:"M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z M9 12l2 2 4-4"
      };
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", paths[key] || "M4 4h16v16H4z M8 8h8v8H8z");
      svg.append(path); icon.append(svg);
      a.append(icon, document.createTextNode(label));
      return a;
    };
    // Rebuild the drawer from a single canonical menu so each page exposes the same navigation.
    const menuSections = [
      ["WORKSPACE", [
        ["Home", "/", "home"],
        ["Projects", "/projects", "projects"],
        ["Games", "/games/", "blox"],
        ["Project Vault", "/vault", "vault"]
      ]],
      ["CREATE", [
        ["Creator Studio", "/creator", "creator"],
        ["Filex AI", "/ai", "filex-ai"],
        ["Paper AI", "/paper-ai.html", "paper-ai"],
        ["AI Image Studio", "/image-studio", "image-studio"],
        ["Flow Studio", "/flow", "flow"],
        ["Unmess AI", "/unmess-ai", "unmess-ai"],
        ["SIDECRAFT X-Ray", "/xray", "xray"],
        ["SIDECRAFT Labs", "/labs", "labs"],
        ["SideDrop", "/labs#sidedrop", "sidedrop"],
        ["Roast / Hype", "/labs#roast-hype", "roast-hype"],
        ["What If", "/labs#what-if", "what-if"]
      ]],
      ["EXPLORE", [
        ["Tools Library", "/creative-tools", "tools-library"],
        ["Search Tools", "/creative-tools", "search"],
        ["Useful Links", "/useful-links", "useful-links"],
        ["Tool Requests", "/labs#tool-requests", "tool-requests"],
        ["All Tools", "/tools", "all-tools"]
      ]],
      ["ABOUT", [
        ["About SIDECRAFT", "/about", "about"],
        ["Privacy", "/privacy", "privacy"]
      ]]
    ];
    nav.replaceChildren();
    menuSections.forEach(([sectionName, links]) => {
      const group = document.createElement("div");
      group.className = "nav-group";
      const sectionLabel = document.createElement("span");
      sectionLabel.className = "nav-group-label";
      sectionLabel.textContent = sectionName;
      group.append(sectionLabel);
      links.forEach(([labelText, href, key]) => group.append(makeLink(labelText, href, key)));
      nav.append(group);
    });

    const quick = document.createElement("nav");
    quick.className = "sc-top-links";
    quick.setAttribute("aria-label", "Primary");
    [
      ["Home","/","home"],["Filex AI","/ai","filex-ai"],
      ["Image Studio","/image-studio","image-studio"],
      ["Paper AI","/paper-ai.html","paper-ai"],
      ["Tools","/creative-tools","library"],["Games","/games/","blox"]
    ].forEach(([label,href,key]) => quick.append(makeLink(label,href,key)));
    brand.insertAdjacentElement("afterend", quick);

    const addGroupLink = (group,label,href,key) => {
      if (nav.querySelector('a[data-nav="'+key+'"]')) return;
      nav.querySelector(".nav-group-label")?.closest(".nav-group");
      const groupName = ["creator","filex-ai","image-studio","flow","unmess-ai","paper-ai"].includes(key) ? "CREATE" : ["home","projects","vault","games"].includes(key) ? "WORKSPACE" : ["about","privacy"].includes(key) ? "ABOUT" : "EXPLORE";
      let target = [...nav.querySelectorAll(".nav-group")].find(g => (g.querySelector(".nav-group-label")?.textContent||"").trim().toUpperCase() === groupName);
      if (!target) { target=document.createElement("div");target.className="nav-group";nav.append(target); }
      const a=makeLink(label,href,key);
      if(key==="paper-ai"){const filex=target.querySelector('a[data-nav="filex-ai"]');if(filex)filex.insertAdjacentElement("afterend",a);else target.append(a);}else target.append(a);
    };
    addGroupLink(nav,"Flow Studio","/flow","flow");
    addGroupLink(nav,"Unmess AI","/unmess-ai","unmess-ai");
    addGroupLink(nav,"Paper AI","/paper-ai.html","paper-ai");
    addGroupLink(nav,"SIDECRAFT X-Ray","/xray","xray");
    addGroupLink(nav,"Tools Library","/creative-tools","tools-library");
    addGroupLink(nav,"SIDECRAFT Labs","/labs","labs");
    addGroupLink(nav,"SideDrop","/labs#sidedrop","sidedrop");
    addGroupLink(nav,"Roast / Hype","/labs#roast-hype","roast-hype");
    addGroupLink(nav,"What If","/labs#what-if","what-if");
    addGroupLink(nav,"Tool Requests","/labs#tool-requests","tool-requests");
    addGroupLink(nav,"Blox Arcade","/games/","blox");
    addGroupLink(nav,"Projects","/projects","projects");
    addGroupLink(nav,"Project Vault","/vault","vault");
    addGroupLink(nav,"Useful Links","/useful-links","useful-links");
    addGroupLink(nav,"All Tools","/tools","all-tools");

    // Reorder existing links into their proper sections without changing destinations.
    let navSectionsOrganized = false;
    const organizeNav = () => {
      if (!navSectionsOrganized) {
        const findGroup = name => [...nav.querySelectorAll(":scope > .nav-group")].find(g => (g.querySelector(".nav-group-label")?.textContent || "").trim().toUpperCase() === name);
        const order = {
          WORKSPACE:["home","projects","blox","vault"],
          CREATE:["creator","filex-ai","paper-ai","image-studio","flow","unmess-ai","xray","labs","sidedrop","roast-hype","what-if"],
          EXPLORE:["tools-library","search","useful-links","tool-requests","all-tools"],
          ABOUT:["about","privacy"]
        };
        for (const [section, keys] of Object.entries(order)) {
          let group = findGroup(section);
          const aboutLinks = section === "ABOUT" ? [...nav.querySelectorAll("a[href]")].filter(link => {
            const path = new URL(link.href, location.origin).pathname.replace(/\/$/, "").toLowerCase();
            return path === "/about" || path === "/about.html" || path === "/privacy" || path === "/privacy.html";
          }) : [];
          if (!group && (keys.some(key => nav.querySelector('a[data-nav="' + key + '"]')) || aboutLinks.length)) {
            group = document.createElement("div"); group.className = "nav-group";
            const label = document.createElement("span"); label.className = "nav-group-label"; label.textContent = section;
            group.append(label); nav.append(group);
          }
          if (!group) continue;
          for (const key of keys) {
            const link = nav.querySelector('a[data-nav="' + key + '"]');
            if (link && link.parentElement !== group) group.append(link);
          }
          aboutLinks.forEach(link => { if (link.parentElement !== group) group.append(link); });
        }
        ["WORKSPACE","CREATE","EXPLORE","ABOUT"].forEach(name => { const group = findGroup(name); if (group) nav.append(group); });
        navSectionsOrganized = true;
      }
      const account = nav.querySelector(".sc-account-nav");
      if (account && account !== nav.lastElementChild) nav.append(account);
    };
    const backdrop=document.createElement("button");
    backdrop.type="button";backdrop.className="sc-liquid-backdrop";
    backdrop.setAttribute("aria-label","Close SIDECRAFT menu");
    const drawer=document.createElement("aside");
    drawer.className="sc-liquid-drawer";drawer.id="sc-global-drawer";
    drawer.setAttribute("aria-label","SIDECRAFT menu");drawer.setAttribute("aria-hidden","true");
    const drawerHead=document.createElement("div");drawerHead.className="sc-drawer-head";
    const heading=document.createElement("div");
    heading.innerHTML='<span class="sc-drawer-kicker">SIDECRAFT / NAVIGATION</span><strong>Explore the studio.</strong>';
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
      organizeNav();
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