(()=>{
const init=()=>{
if(window.__SIDECRAFT_COMMAND_BAR_READY)return;window.__SIDECRAFT_COMMAND_BAR_READY=true;

const staticItems=[
["Home","/","Studio"],["Projects","/projects","Workspace"],["Project Vault","/vault","Workspace"],
["Tools Library","/creative-tools","47 browser utilities"],["Tools Overview","/tools","Utilities"],
["Creator Studio","/creator","AI studio"],
["AI Clip Studio","/clip-studio","YouTube analysis · Shorts · Reels"],
["Creator Growth Lab","/creator-growth-lab","Clips · Trends · Thumbnails · Carousels"],["Filex AI","/ai","AI assistant"],["AI Image Studio","/image-studio","AI studio"],["Paper AI","/paper-ai","AI workspace"],
["Unmess AI","/unmess-ai","AI workspace · Open Unmess AI"],["Flow Studio","/flow","AI workflows · Open Flow Studio"],["About BREVIMO","/about","Information"],
["YouTube & Reel Launch Kit","/flow?id=youtube-reel-launch-kit","Creator workflow"],
["Student Exam Cram Kit","/flow?id=student-exam-cram-kit","Student workflow"],
["Small Business Promo Pack","/flow?id=small-business-promo-pack","Business workflow"],
["Job & Resume Booster","/flow?id=job-resume-booster","Productivity workflow"],
["Idea to Startup Blueprint","/flow?id=idea-to-startup-blueprint","Business workflow"],
["Messy Notes to Action Kit","/flow?id=messy-notes-action-kit","Productivity workflow"]
];
const utilityItems=[["Free Video Prompt Generator","/creative-tools#vIdea","Utility"],["Website Starter + ZIP Export","/creative-tools#siteName","Utility"],["Photo to PDF","/creative-tools#pdfFiles","Utility"],["Image Compressor","/creative-tools#compressFile","Utility"],["Image Resizer","/creative-tools#resizeFile","Utility"],["Image Converter","/creative-tools#convertFile","Utility"],["Favicon & App Icon Maker","/creative-tools#favText","Utility"],["Invoice & Estimate Maker","/creative-tools#invBusiness","Utility"],["Social Caption & Hashtag Helper","/creative-tools#capTopic","Utility"],["Colour Palette Generator","/creative-tools#paletteBase","Utility"],["HTML Live Playground","/creative-tools#playCode","Utility"],["URL Encoder & Decoder","/creative-tools#urlText","Utility"],["Reading Time & Text Cleaner","/creative-tools#cleanText","Utility"],["Regex Tester","/creative-tools#regexPattern","Utility"],["Markdown Preview & Export","/creative-tools#mdInput","Utility"],["Unix Timestamp Converter","/creative-tools#timeStamp","Utility"],["Password & Passphrase Generator","/creative-tools#pwLen","Utility"],["UUID Generator","/creative-tools#uuidCount","Utility"],["JSON Formatter & Validator","/creative-tools#jsonInput","Utility"],["CSV to JSON Converter","/creative-tools#csvInput","Utility"],["Base64 Encoder / Decoder","/creative-tools#b64Input","Utility"],["Text Case Converter","/creative-tools#caseInput","Utility"],["GST Calculator","/creative-tools#gstAmount","Utility"],["Loan EMI Calculator","/creative-tools#emiPrincipal","Utility"],["Date Difference Calculator","/creative-tools#dateStart","Utility"],["Colour Contrast Checker","/creative-tools#contrastFg","Utility"],["Robots.txt & Sitemap Builder","/creative-tools#seoUrl","Utility"],["Campaign URL (UTM) Builder","/creative-tools#utmUrl","Utility"],["Word, Character & Line Counter","/creative-tools#countInput","Utility"],["QR Code Generator","/creative-tools#qrText","Utility"],["CSS Gradient Generator","/creative-tools#workbenchGrid","Utility"],["CSS Box Shadow Generator","/creative-tools#workbenchGrid","Utility"],["Border Radius Playground","/creative-tools#workbenchGrid","Utility"],["URL Slug Generator","/creative-tools#workbenchGrid","Utility"],["HTML Entity Encoder / Decoder","/creative-tools#workbenchGrid","Utility"],["XML Formatter & Validator","/creative-tools#workbenchGrid","Utility"],["Quick Unit Converter","/creative-tools#workbenchGrid","Utility"],["Age Calculator","/creative-tools#workbenchGrid","Utility"],["Bill Split & Tip Calculator","/creative-tools#workbenchGrid","Utility"],["Pomodoro Focus Timer","/creative-tools#workbenchGrid","Utility"],["YouTube Metadata Helper","/creative-tools#workbenchGrid","Utility"],["SEO Meta Tag Generator","/creative-tools#workbenchGrid","Utility"],["Markdown Table Builder","/creative-tools#workbenchGrid","Utility"],["Colour Format Converter","/creative-tools#workbenchGrid","Utility"],["Duplicate Line Remover & Sorter","/creative-tools#workbenchGrid","Utility"],["AI Image Generator","/creative-tools#imgPrompt","Utility"],["Scratchpad — Quick Notes","/creative-tools#scratchNoteSelect","Utility"]];
staticItems.push(...utilityItems);
let dynamicItems=[];
fetch("/creative-tools").then(r=>r.ok?r.text():"").then(html=>{
 if(!html)return;
 const doc=new DOMParser().parseFromString(html,"text/html");
 doc.querySelectorAll("#workbenchGrid .wb-card").forEach(card=>{
  const title=card.querySelector("h2")?.textContent?.trim();if(!title)return;
  const target=card.querySelector("[id]")?.id;
  const href="/creative-tools"+(target?"#"+encodeURIComponent(target):"");
  const desc=card.querySelector("p")?.textContent?.trim()||"";
  dynamicItems.push([title,href,desc ? ("Utility · "+desc).slice(0,180) : "Open "+title]);
  card.querySelectorAll("h3").forEach(h=>{
   const sub=h.textContent.trim();if(sub)dynamicItems.push([sub,href,"Utility · "+title]);
  });
 });
 if(overlay.classList.contains("open"))render();
}).catch(()=>{});
const overlay=document.createElement("div");overlay.id="sc-command-overlay";overlay.className="command-overlay";overlay.setAttribute("aria-hidden","true");overlay.innerHTML='<div class="command-dialog" role="dialog" aria-modal="true" aria-labelledby="command-title"><div class="command-head"><div><span class="command-eyebrow">BREVIMO / QUICK SEARCH</span><h2 id="command-title">Find a tool or workspace</h2></div><button class="command-close" type="button" aria-label="Close search">×</button></div><form class="command-search-form" role="search"><input class="command-search" type="search" aria-label="Search tools and workspaces" placeholder="Search tools, AI studios and workflows…" autocomplete="off"><button class="command-search-submit" type="submit">Search</button></form><div class="command-results" aria-live="polite"></div><div class="command-hint"><span>↑ ↓ Navigate</span><span>Enter Open</span><span>Esc Close</span></div></div>';document.body.append(overlay);
const search=overlay.querySelector(".command-search"),searchForm=overlay.querySelector(".command-search-form"),results=overlay.querySelector(".command-results");let active=0,items=[],lastFocusedElement=null;
searchForm.addEventListener("submit",e=>{e.preventDefault();render();if(search.value.trim()&&items[active])choose(items[active]);});
search.addEventListener("input",render);
search.addEventListener("change",render);
search.addEventListener("search",render);
search.addEventListener("compositionend",render);
function close(){
 if(!overlay.classList.contains("open"))return;
 overlay.classList.remove("open");
 overlay.setAttribute("aria-hidden","true");
 document.body.classList.remove("command-open");
 if(trigger)trigger.setAttribute("aria-expanded","false");
 const returnTarget=lastFocusedElement&&lastFocusedElement.isConnected?lastFocusedElement:trigger;
 if(returnTarget&&typeof returnTarget.focus==="function")returnTarget.focus();
}
overlay.querySelector(".command-close")?.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();close();});
function open(){
 lastFocusedElement=document.activeElement;
 const header=document.querySelector(".header"),nav=header?.querySelector(".nav"),menu=header?.querySelector(".mobile-menu");
 nav?.classList.remove("open");
 const drawer=document.querySelector(".sc-liquid-drawer"),backdrop=document.querySelector(".sc-liquid-backdrop");
 drawer?.classList.remove("is-open");backdrop?.classList.remove("is-open");
 drawer?.setAttribute("aria-hidden","true");
 document.body.classList.remove("sc-menu-open","sc-drawer-open");
 if(menu){menu.setAttribute("aria-expanded","false");menu.setAttribute("aria-label","Open menu");menu.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg><span>Menu</span>';}
 overlay.classList.add("open");overlay.setAttribute("aria-hidden","false");document.body.classList.add("command-open");
 if(trigger)trigger.setAttribute("aria-expanded","true");
 search.value="";render();setTimeout(()=>search.focus(),0);
}
function matchesQuery(haystack,query){
 const q=String(query||"").toLocaleLowerCase().normalize("NFKC").trim();
 if(!q)return true;
 const h=String(haystack||"").toLocaleLowerCase().normalize("NFKC");
 if(h.includes(q))return true;
 const tokens=q.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
 if(!tokens.length)return false;
 const words=h.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
 return tokens.every(token=>token.length<3?words.includes(token):words.some(word=>word.startsWith(token)||word.includes(token)));
}
function render(){
 const q=search.value.trim().toLowerCase(),all=[...staticItems,...dynamicItems],merged=new Map();
 all.forEach(x=>{const key=x[0].toLowerCase();if(merged.has(key))merged.get(key)[2]+=" "+x[2];else merged.set(key,[...x]);});
 items=[...merged.values()].filter(x=>matchesQuery(x[0]+" "+x[2],q));
 if(q){
 const normalized=q.replace(/[^a-z0-9]+/g," ").trim();
 if(["game","games","blox","sidecraft blox","brevimo blox","roblox","obby"].some(term=>normalized.includes(term)) && !items.some(x=>x[0]==="Brevimo Blox")) items.unshift(["BREVIMO Games","/games/","Game · Open games"]);
 items.push(["Ask Filex AI","/ai?prompt="+encodeURIComponent(search.value),"AI assistant · Open Filex AI"]);
 items.push(["Run in Flow Studio","/flow","AI workflow · Open Flow Studio"]);
 if(!items.some(x=>x[0].toLowerCase()==="unmess ai"))items.push(["Unmess AI","/unmess-ai?prompt="+encodeURIComponent(search.value),"AI workspace · Open Unmess AI"]);
}
 active=0;results.replaceChildren();
 if(!items.length){const p=document.createElement("p");p.className="command-hint";p.textContent="No exact match. Try Filex AI or Flow Studio.";results.append(p);return;}
 items.slice(0,60).forEach((item,i)=>{const b=document.createElement("button");b.className="command-item";b.type="button";const title=document.createElement("span");title.textContent=item[0];const tag=document.createElement("small");tag.textContent=item[2];const action=document.createElement("small");action.className="command-action";action.textContent="Open ↗";b.append(title,tag,action);b.addEventListener("click",()=>choose(item));b.addEventListener("mouseenter",()=>{active=i;highlight();});results.append(b);});highlight();
}
function highlight(){[...results.children].forEach((x,i)=>{x.dataset.active=i===active?"true":"false";x.setAttribute("aria-selected",i===active?"true":"false");x.style.background="";});}
function choose(item){
 if(item[0]==="Run in Flow Studio"){try{localStorage.setItem("sidecraft-flow-prefill",search.value);}catch{}location.href="/flow";return;}
 location.href=item[1];
}
document.addEventListener("keydown",e=>{
 const isOpen=overlay.classList.contains("open");
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();isOpen?close():open();return;}
 if(!isOpen)return;
 if(e.key==="Escape"){e.preventDefault();close();return;}
 if(e.key==="Tab"){
  const focusable=[...overlay.querySelectorAll('button:not([disabled]),input:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])')].filter(el=>el.getClientRects().length);
  if(!focusable.length)return;
  const first=focusable[0],last=focusable[focusable.length-1];
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  return;
 }
 if(e.key==="ArrowDown"&&items.length){e.preventDefault();active=Math.min(active+1,Math.min(items.length,60)-1);highlight();}
 else if(e.key==="ArrowUp"&&items.length){e.preventDefault();active=Math.max(active-1,0);highlight();}
 else if(e.key==="Enter"&&items[active])choose(items[active]);
});
overlay.addEventListener("click",e=>{if(e.target===overlay)close();});
const cssUrl="/css/command-bar.css?v=20270101-2";
const existingCommandCss=[...document.querySelectorAll('link[rel="stylesheet"][href*="command-bar.css"]')];
if(existingCommandCss.length){
 existingCommandCss[0].href=cssUrl;
 existingCommandCss.slice(1).forEach(link=>link.remove());
}else{
 const css=document.createElement("link");css.rel="stylesheet";css.href=cssUrl;document.head.append(css);
}
document.querySelectorAll('#sidecraft-main-nav a[data-nav="search"]').forEach(link=>{if(link.dataset.commandBound==="true")return;link.dataset.commandBound="true";link.addEventListener("click",e=>{e.preventDefault();open();});});
const header=document.querySelector(".header");
let trigger=header?.querySelector("#sc-global-search-trigger");
if(!trigger&&header){
 trigger=document.createElement("button");
 trigger.id="sc-global-search-trigger";
 trigger.type="button";
 trigger.className="sc-search-trigger";
 trigger.setAttribute("aria-label","Search BREVIMO");
 trigger.setAttribute("title","Search tools and workspaces");
 trigger.setAttribute("aria-haspopup","dialog");
 trigger.setAttribute("aria-controls","sc-command-overlay");
 trigger.setAttribute("aria-expanded","false");
 trigger.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"></circle><path d="m16 16 4.5 4.5"></path></svg><span>Search</span>';
 const account=header.querySelector("a.sc-account-control[href='/profile']")||header.querySelector(".nav-cta.sc-account-control");
 if(account) account.insertAdjacentElement("afterend",trigger);
 else header.append(trigger);
}
if(trigger && trigger.dataset.searchBound!=="true"){
 trigger.dataset.searchBound="true";
 trigger.addEventListener("click",e=>{
   e.preventDefault();
   e.stopPropagation();
   if(e.currentTarget.id!=="sc-global-search-trigger")return;
   open();
 });
}
};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();