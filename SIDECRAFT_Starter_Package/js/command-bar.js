document.addEventListener("DOMContentLoaded",()=>{
const staticItems=[
["Home","/","Studio"],["Projects","/projects.html","Workspace"],["Project Vault","/vault.html","Workspace"],
["Tools Library","/creative-tools","47 browser utilities"],["Tools Overview","/tools.html","Utilities"],
["Creator Studio","/creator","AI studio"],["Filex AI","/ai","AI assistant"],["AI Image Studio","/image-studio","AI studio"],
["Unmess AI","/unmess-ai","AI workspace"],["Flow Studio","/flow","AI workflows"],["About SIDECRAFT","/about","Information"],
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
  dynamicItems.push([title,href,("Utility · "+card.textContent).slice(0,1600)]);
  card.querySelectorAll("h3").forEach(h=>{
   const sub=h.textContent.trim();if(sub)dynamicItems.push([sub,href,"Utility · "+title]);
  });
 });
 if(overlay.classList.contains("open"))render();
}).catch(()=>{});
const overlay=document.createElement("div");overlay.className="command-overlay";overlay.innerHTML='<div class="command-dialog" role="dialog" aria-modal="true" aria-label="Search SIDECRAFT"><input class="command-search" type="search" placeholder="Search 47 tools, AI studios and workflows…" autocomplete="off"><div class="command-results"></div><div class="command-hint">Ctrl / Cmd + K to open · Up/Down navigate · Enter select · Esc close</div></div>';document.body.append(overlay);
const search=overlay.querySelector("input"),results=overlay.querySelector(".command-results");let active=0,items=[];
function close(){overlay.classList.remove("open");}
function open(){overlay.classList.add("open");search.value="";render();search.focus();}
function render(){
 const q=search.value.trim().toLowerCase(),all=[...staticItems,...dynamicItems],merged=new Map();
 all.forEach(x=>{const key=x[0].toLowerCase();if(merged.has(key))merged.get(key)[2]+=" "+x[2];else merged.set(key,[...x]);});
 items=[...merged.values()].filter(x=>(x[0]+" "+x[2]).toLowerCase().includes(q));
 if(q){items.push(["Ask Filex AI","/ai?prompt="+encodeURIComponent(search.value),"Ask anything"]);items.push(["Run in Flow Studio","/flow","Send this request to an AI workflow"]);}
 active=0;results.replaceChildren();
 if(!items.length){const p=document.createElement("p");p.className="command-hint";p.textContent="No exact match. Try Filex AI or Flow Studio.";results.append(p);return;}
 items.slice(0,60).forEach((item,i)=>{const b=document.createElement("button");b.className="command-item";b.type="button";const title=document.createElement("span");title.textContent=item[0];const tag=document.createElement("small");tag.textContent=item[2];b.append(title,tag);b.addEventListener("click",()=>choose(item));b.addEventListener("mouseenter",()=>{active=i;highlight();});results.append(b);});highlight();
}
function highlight(){[...results.children].forEach((x,i)=>x.style.background=i===active?"#eef1ea":"transparent");}
function choose(item){
 if(item[0]==="Run in Flow Studio"){try{localStorage.setItem("sidecraft-flow-prefill",search.value);}catch{}location.href="/flow";return;}
 location.href=item[1];
}
document.addEventListener("keydown",e=>{
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();open();}
 else if(e.key==="Escape")close();
 else if(overlay.classList.contains("open")&&e.key==="ArrowDown"){e.preventDefault();active=Math.min(active+1,Math.min(items.length,60)-1);highlight();}
 else if(overlay.classList.contains("open")&&e.key==="ArrowUp"){e.preventDefault();active=Math.max(active-1,0);highlight();}
 else if(overlay.classList.contains("open")&&e.key==="Enter"&&items[active])choose(items[active]);
});
overlay.addEventListener("click",e=>{if(e.target===overlay)close();});search.addEventListener("input",render);
document.querySelectorAll(".command-open").forEach(b=>b.addEventListener("click",open));
if(!document.querySelector(".command-open")){const header=document.querySelector(".header"),existing=header?.querySelector(".nav-cta"),btn=document.createElement("button");btn.type="button";btn.className="nav-cta command-open";btn.textContent="Search / Ctrl K";btn.addEventListener("click",open);if(existing)existing.replaceWith(btn);else header?.append(btn);}
});