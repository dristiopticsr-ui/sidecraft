(() => {
"use strict";
const $=id=>document.getElementById(id),STORE="brevimo_make_saved_v1",MAX=62000,MAX_SAVED=5;
const prompt=$("make-prompt"),button=$("make-create-button"),status=$("make-status"),progress=$("make-progress"),frame=$("make-preview-frame"),result=$("make-result");
let current=null,controller=null;
const setStatus=(message,error=false)=>{status.textContent=message;status.style.color=error?"#ad5a50":""};
const busy=(yes,message)=>{button.disabled=yes;button.querySelector("b").textContent=yes?"Building your tool…":"Create my tool";progress.hidden=!yes;if(message)$("make-progress-text").textContent=message};
const count=()=>$("make-char-count").textContent=prompt.value.length+" / 1,800";
const titleSafe=s=>String(s||"My BREVIMO tool").replace(/[<>:"/\\|?*\u0000-\u001f]/g,"").trim().slice(0,70)||"My BREVIMO tool";
const fileSafe=s=>titleSafe(s).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"brevimo-tool";
function history(){try{const v=JSON.parse(localStorage.getItem(STORE)||"[]");return Array.isArray(v)?v.filter(x=>x&&typeof x.html==="string"&&x.html.length<=MAX).slice(0,MAX_SAVED):[]}catch(_){return[]}}
function renderHistory(){
 const items=history(),el=$("make-history");el.replaceChildren();$("make-clear-history").hidden=!items.length;
 if(!items.length){const box=document.createElement("div");box.className="make-empty";for(const [tag,txt] of [["b","✳"],["strong","Your creations will live here."],["span","Tools you save stay on this device only."]]){const n=document.createElement(tag);n.textContent=txt;box.append(n)}el.append(box);return}
 items.forEach(item=>{const card=document.createElement("article");card.className="make-history-card";const h=document.createElement("h3");h.textContent=item.title||"Your mini-app";const p=document.createElement("p");p.textContent=item.prompt||"";const foot=document.createElement("footer");const open=document.createElement("button");open.type="button";open.textContent="Open preview";open.onclick=()=>show(item);const down=document.createElement("button");down.type="button";down.textContent="Download";down.onclick=()=>download(item);foot.append(open,down);card.append(h,p,foot);el.append(card)})
}
function save(){
 if(!current)return;
 try{localStorage.setItem(STORE,JSON.stringify([{...current,savedAt:new Date().toISOString()},...history().filter(x=>x.id!==current.id)].slice(0,MAX_SAVED)));$("make-save").textContent="Saved on this device ✓";renderHistory()}
 catch(_){setStatus("Browser storage is full. Download your tool to keep it.",true)}
}
function extract(raw){
 let s=String(raw||"").trim(),f=String.fromCharCode(96).repeat(3);
 s=s.replace(new RegExp("^"+f+"(?:html)?\\s*","i"),"").replace(new RegExp("\\s*"+f+"$","i"),"").trim();
 const i=s.search(/<!doctype html|<html\b/i);if(i>=0)s=s.slice(i);
 return /<html[\s>]/i.test(s)&&/<\/html>/i.test(s)&&s.length<=MAX?s:"";
}
function policy(s){
 const p='<meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; script-src &#39;unsafe-inline&#39;; style-src &#39;unsafe-inline&#39;; img-src data: blob:; font-src data:; media-src data: blob:; connect-src &#39;none&#39;; form-action &#39;none&#39;; base-uri &#39;none&#39;; object-src &#39;none&#39;">';
 return /<head[^>]*>/i.test(s)?s.replace(/<head[^>]*>/i,m=>m+p):s.replace(/<html[^>]*>/i,m=>m+"<head>"+p+"</head>")
}
function show(app){
 current={...app};$("make-result-title").textContent=current.title;$("make-result-description").textContent=current.prompt;frame.srcdoc=policy(current.html);result.hidden=false;
 $("make-save").textContent=history().some(x=>x.id===current.id)?"Saved on this device ✓":"Save to this browser";
 result.scrollIntoView({behavior:"smooth",block:"start"})
}
function download(app){if(!app?.html)return;const u=URL.createObjectURL(new Blob([app.html],{type:"text/html;charset=utf-8"}));const a=document.createElement("a");a.href=u;a.download=fileSafe(app.title)+".html";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1500)}
async function create(){
 const idea=prompt.value.trim();if(idea.length<12){setStatus("Describe the tool in a little more detail (at least 12 characters).",true);prompt.focus();return}
 if(controller)controller.abort();controller=new AbortController();busy(true,"Designing the interface and writing its working logic…");setStatus("Building from your idea. Keep this page open.");result.hidden=true;
 const instructions=[
"You are BREVIMO MAKE, a careful single-page mini-app builder.",
"Create a genuinely working interactive mini web app for the user's task. It is NOT a landing page, explanation, chatbot or mockup.",
"Return ONLY one complete HTML5 document, from <!doctype html> through </html>. No markdown fences and no explanation.",
"Use only native HTML, CSS and vanilla JavaScript. All CSS and JavaScript must be inline. No external libraries, fonts, images, scripts, stylesheets, APIs, network requests, tracking, analytics, login, backend or ads.",
"The app must work offline when downloaded. Use in-memory state only; do not rely on cookies, localStorage, IndexedDB or a server because the preview is sandboxed. For any tracker, planner or tool that stores user-entered records, include both Export JSON and Import JSON using a local file download and file picker so users can preserve and restore their own data. Add CSV, print or text export when useful.",
"Every visible button must work. Include validation, sensible defaults, empty states, edit/delete/reset actions where relevant, and a clear result summary. Do not show fake data as real. Label demo data and add reset.",
"Build a polished mobile-first app that works at 360px width and desktop. Use accessible labels, keyboard controls, readable contrast and large touch targets.",
"For money tasks default to Indian rupees (₹) unless user specifies otherwise. Keep calculations transparent and editable. Do not give professional legal, medical, investment or tax advice; neutral record-keeping/calculators only.",
"Match the interface language to user's prompt: Marathi, Hindi, English or a natural mix.",
"Build only what was requested. No generic marketing hero, subscription, sign-up, AI chat, ads or unnecessary navigation. Keep code compact and check calculations, buttons, validation and mobile layout.",
"USER'S TOOL IDEA:\n"+idea
].join("\n");
 try{
  const res=await fetch("/api/ai-chat",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({contents:[{role:"user",parts:[{text:instructions}]}],mode:"make",outputMode:"long",provider:"auto",strategy:$("make-strategy").value}),signal:controller.signal});
  const data=await res.json().catch(()=>({}));if(!res.ok)throw new Error(data.error||"The builder is busy. Please try again.");
  const code=extract(data.text);if(!code)throw new Error("The AI response was incomplete. Try a simpler description.");
  const match=code.match(/<title[^>]*>([\s\S]*?)<\/title>/i),title=titleSafe(match?match[1].replace(/<[^>]+>/g,"").replace(/&amp;/g,"&"):"Your mini-app");
  const app={id:crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random().toString(16).slice(2),title,prompt:idea,html:code,provider:data.provider||"BREVIMO AI",createdAt:new Date().toISOString()};
  show(app);save();busy(false);setStatus("Your mini-app is ready. Try it, then download or save it.");$("make-result").scrollIntoView({behavior:"smooth",block:"start"})
 }catch(e){busy(false);progress.hidden=true;setStatus(e.name==="AbortError"?"Build cancelled.":e.message||"Something went wrong. Please try again.",true)}
 finally{controller=null}
}
prompt.addEventListener("input",count);
$("make-clear-prompt").onclick=()=>{prompt.value="";count();prompt.focus()};
$("make-suggestions").addEventListener("click",e=>{const b=e.target.closest("button[data-prompt]");if(b){prompt.value=b.dataset.prompt;count();prompt.focus()}});
button.onclick=create;
$("make-new-tool").onclick=()=>{result.hidden=true;prompt.value="";count();setStatus("Describe a new idea and make another tool.");$("builder").scrollIntoView({behavior:"smooth",block:"start"});prompt.focus()};
$("make-download").onclick=()=>download(current);
$("make-copy-code").onclick=async()=>{if(!current)return;try{await navigator.clipboard.writeText(current.html);$("make-copy-code").textContent="Copied ✓";setTimeout(()=>$("make-copy-code").textContent="Copy code",1500)}catch(_){setStatus("Clipboard unavailable. Use Download HTML instead.",true)}};
$("make-save").onclick=save;
$("make-fullscreen").onclick=async()=>{try{if(frame.requestFullscreen)await frame.requestFullscreen();else setStatus("Full screen is not supported by this browser.",true)}catch(_){setStatus("Could not open full screen.",true)}};
$("make-clear-history").onclick=()=>{if(confirm("Clear all tools saved in this browser? Downloaded files are not affected.")){localStorage.removeItem(STORE);renderHistory()}};
renderHistory();count();
})();