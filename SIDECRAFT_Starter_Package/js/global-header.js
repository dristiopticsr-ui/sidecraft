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
      a.href = href; a.textContent = label; a.dataset.nav = key;
      return a;
    };
    const quick = document.createElement("nav");
    quick.className = "sc-top-links";
    quick.setAttribute("aria-label", "Primary");
    [
      ["Home","/","home"],["Filex AI","/ai","filex-ai"],
      ["Image Studio","/image-studio","image-studio"],
      ["Tools","/creative-tools","library"],["Games","/blox.html","blox"]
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
    addGroupLink(nav,"SIDECRAFT X-Ray","/xray","xray");
    addGroupLink(nav,"Tools Library","/creative-tools","tools-library");
    addGroupLink(nav,"SIDECRAFT Labs","/labs.html","labs");
    addGroupLink(nav,"SideDrop","/labs.html#sidedrop","sidedrop");
    addGroupLink(nav,"Roast / Hype","/labs.html#roast-hype","roast-hype");
    addGroupLink(nav,"What If","/labs.html#what-if","what-if");
    addGroupLink(nav,"Tool Requests","/labs.html#tool-requests","tool-requests");
    addGroupLink(nav,"Blox Arcade","/blox.html","blox");
    addGroupLink(nav,"Projects","/projects.html","projects");
    addGroupLink(nav,"Project Vault","/vault.html","vault");
    addGroupLink(nav,"Useful Links","/useful-links.html","useful-links");
    addGroupLink(nav,"All Tools","/tools.html","all-tools");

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
    menu.className="mobile-menu sc-menu-trigger";menu.type="button";menu.textContent="☰ Menu";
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
      menu.setAttribute("aria-label","Close menu");document.body.classList.add("sc-drawer-open");
      close.focus();
    };
    const shut=()=>{
      drawer.classList.remove("is-open");backdrop.classList.remove("is-open");
      drawer.setAttribute("aria-hidden","true");menu.setAttribute("aria-expanded","false");
      menu.setAttribute("aria-label","Open menu");document.body.classList.remove("sc-drawer-open","sc-menu-open");
    };
    menu.addEventListener("click",e=>{e.preventDefault();e.stopImmediatePropagation();drawer.classList.contains("is-open")?shut():open();},true);
    window.addEventListener("pageshow",()=>{if(!drawer.classList.contains("is-open"))document.body.classList.remove("sc-drawer-open","sc-menu-open");});
    close.addEventListener("click",shut);backdrop.addEventListener("click",shut);
    drawer.addEventListener("click",e=>{if(e.target.closest("a"))shut();});
    document.addEventListener("keydown",e=>{if(e.key==="Escape"&&drawer.classList.contains("is-open"))shut();});
    const sync=()=>{
      moveControls();
      const account=header.querySelector(".sc-account-control");
      if(account&&account.parentElement!==actions)actions.prepend(account);
      const acct=nav.querySelector(".sc-account-nav");
      if(acct){
        if(!acct.querySelector('[data-nav="account-vault"]'))acct.append(makeLink("Vault","/vault.html","account-vault"));
        if(!acct.querySelector('[data-nav="account-settings"]'))acct.append(makeLink("Settings","/profile.html#settings","account-settings"));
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