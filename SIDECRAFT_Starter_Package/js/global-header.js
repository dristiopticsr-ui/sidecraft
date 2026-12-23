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
        "all-tools":"M4 4h16v16H4z M8 8h3v3H8z M14 8h3v3h-3z M8 14h3v3H8z M14 14h3v3h-3z"
      };
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", paths[key] || "M4 4h16v16H4z M8 8h8v8H8z");
      svg.append(path); icon.append(svg);
      a.append(icon, document.createTextNode(label));
      return a;
    };
    const quick = document.createElement("nav");
    quick.className = "sc-top-links";
    quick.setAttribute("aria-label", "Primary");
    [
      ["Home","/","home"],["Tools","/creative-tools","library"],
      ["Filex AI","/ai","filex-ai"],["Image Studio","/image-studio","image-studio"],
      ["Creator Studio","/creator","creator"],["Blox Arcade","/games/","blox"]
    ].forEach(([label,href,key]) => quick.append(makeLink(label,href,key)));
    brand.insertAdjacentElement("afterend", quick);

    const addGroupLink = (group,label,href,key) => {
      if (nav.querySelector('a[data-nav="'+key+'"]')) return;
      nav.querySelector(".nav-group-label")?.closest(".nav-group");
      const groupName = ["creator","filex-ai","image-studio","flow","unmess-ai","paper-ai","xray","labs","sidedrop","roast-hype","what-if"].includes(key) ? "CREATE" : ["home","projects","vault","blox"].includes(key) ? "WORKSPACE" : ["about","privacy"].includes(key) ? "ABOUT" : "EXPLORE";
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
    addGroupLink(nav,"About","/about","about");
    addGroupLink(nav,"Privacy","/privacy","privacy");

    // Rebuild the menu from one canonical definition so legacy page markup cannot
    // introduce duplicate links, inconsistent labels, or page-specific ordering.
    let navSectionsOrganized = false;
    const organizeNav = () => {
      if (!navSectionsOrganized) {
        const account = nav.querySelector(".sc-account-nav");
        const byKey = new Map();
        [...nav.querySelectorAll("a[data-nav]")].forEach(link => {
          if (account?.contains(link)) return;
          let key = link.dataset.nav;
          if (key === "tools") key = "all-tools";
          if (key === "search" || key === "tools-library") { link.remove(); return; }
          if (byKey.has(key)) { link.remove(); return; }
          byKey.set(key, link);
        });
        const sections = [
          { name:"WORKSPACE", links:[
            ["home","Home","/","home"],["projects","Projects","/projects","projects"],
            ["vault","Project Vault","/vault","vault"],["blox","Blox Arcade","/games/","blox"]
          ]},
          { name:"CREATE", links:[
            ["creator","Creator Studio","/creator","creator"],["filex-ai","Filex AI","/ai","filex-ai"],
            ["paper-ai","Paper AI","/paper-ai.html","paper-ai"],["image-studio","AI Image Studio","/image-studio","image-studio"],
            ["flow","Flow Studio","/flow","flow"],["unmess-ai","Unmess AI","/unmess-ai","unmess-ai"],
            ["xray","SIDECRAFT X-Ray","/xray","xray"],["labs","SIDECRAFT Labs","/labs","labs"],
            ["sidedrop","SideDrop","/labs#sidedrop","sidedrop"],["roast-hype","Roast / Hype","/labs#roast-hype","roast-hype"],
            ["what-if","What If","/labs#what-if","what-if"]
          ]},
          { name:"EXPLORE", links:[
            ["library","Tools Library","/creative-tools","library"],["useful-links","Useful Links","/useful-links","useful-links"],
            ["tool-requests","Tool Requests","/labs#tool-requests","tool-requests"],["all-tools","All Tools","/tools","all-tools"]
          ]},
          { name:"ABOUT", links:[
            ["about","About","/about","about"],["privacy","Privacy","/privacy","privacy"]
          ]}
        ];
        const groups = sections.map(section => {
          const group = document.createElement("div");
          group.className = "nav-group";
          const label = document.createElement("span");
          label.className = "nav-group-label";
          label.textContent = section.name;
          group.append(label);
          section.links.forEach(([key,title,href,iconKey]) => {
            let link = byKey.get(key);
            if (!link) link = makeLink(title,href,iconKey);
            const icon = link.querySelector(".nav-icon") || makeLink(title,href,iconKey).querySelector(".nav-icon");
            link.href = href;
            link.dataset.nav = key;
            link.replaceChildren(icon,document.createTextNode(title));
            const currentPath = location.pathname.replace(/\\/$/,"") || "/";
            const targetPath = new URL(href,location.origin).pathname.replace(/\\/$/,"") || "/";
            if (targetPath === currentPath) {
              link.classList.add("active");
              link.setAttribute("aria-current","page");
            } else {
              link.classList.remove("active");
              link.removeAttribute("aria-current");
            }
            group.append(link);
          });
          return group;
        });
        nav.replaceChildren(...groups,...(account?[account]:[]));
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
    const shut=()=>{
      drawer.classList.remove("is-open");backdrop.classList.remove("is-open");
      drawer.setAttribute("aria-hidden","true");menu.setAttribute("aria-expanded","false");
      menu.setAttribute("aria-label","Open menu");document.body.classList.remove("sc-drawer-open","sc-menu-open");
    };
    menu.addEventListener("click",e=>{e.preventDefault();e.stopImmediatePropagation();drawer.classList.contains("is-open")?shut():open();},true);
    window.addEventListener("pageshow",()=>{if(!drawer.classList.contains("is-open"))document.body.classList.remove("sc-drawer-open","sc-menu-open");});
    window.addEventListener("pagehide",()=>document.body.classList.remove("sc-drawer-open","sc-menu-open"));
    close.addEventListener("click",shut);backdrop.addEventListener("click",shut);
    drawer.addEventListener("click",e=>{if(e.target.closest("a"))shut();});
    document.addEventListener("keydown",e=>{if(e.key==="Escape"&&drawer.classList.contains("is-open"))shut();});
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