document.addEventListener("DOMContentLoaded",()=>{
const $=id=>document.getElementById(id);
const wi=$("word-input");if(wi){const update=()=>{const t=wi.value.trim();const words=t?t.split(/\s+/).length:0;$("words").textContent=words;$("chars").textContent=wi.value.length;$("reading").textContent=Math.max(0,Math.ceil(words/200))+" min"};wi.addEventListener("input",update);}
document.querySelectorAll("[data-case]").forEach(btn=>btn.addEventListener("click",()=>{const t=$("case-input").value;const mode=btn.dataset.case;let out=t;if(mode==="upper")out=t.toUpperCase();if(mode==="lower")out=t.toLowerCase();if(mode==="title")out=t.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());if(mode==="sentence")out=t.toLowerCase().replace(/(^\s*\w|[.!?]\s+\w)/g,c=>c.toUpperCase());$("case-output").value=out;}));
document.querySelectorAll("[data-copy]").forEach(b=>b.addEventListener("click",async()=>{const el=$(b.dataset.copy);try{await navigator.clipboard.writeText(el.value);b.textContent="Copied ✓";setTimeout(()=>b.textContent="Copy result ↗",1500)}catch(e){b.textContent="Select and copy";}}));
const p=$("percent");if(p){const calc=()=>{const a=Number(p.value),b=Number($("of-number").value);$("percent-result").textContent=(p.value!==""&&$("of-number").value!=="")?(a/100*b).toLocaleString(undefined,{maximumFractionDigits:4}):"Enter both values."};p.addEventListener("input",calc);$("of-number").addEventListener("input",calc);}
$("format-json")?.addEventListener("click",()=>{try{$("json-output").textContent=JSON.stringify(JSON.parse($("json-input").value),null,2);$("json-status").textContent="Valid JSON ✓"}catch(e){$("json-status").textContent="Invalid JSON: "+e.message}});
$("make-qr")?.addEventListener("click",()=>{const v=$("qr-text").value.trim(),r=$("qr-result");if(!v){r.textContent="Enter some text first.";return;}const img=document.createElement("img");img.alt="Generated QR code";img.src="https://api.qrserver.com/v1/create-qr-code/?size=220x220&data="+encodeURIComponent(v);r.replaceChildren(img);});
const factors={m:1,km:1000,cm:.01,ft:.3048,in:.0254};const convert=()=>{const v=Number($("unit-value").value),from=$("unit-from").value,to=$("unit-to").value;$("unit-result").textContent=(v*factors[from]/factors[to]).toLocaleString(undefined,{maximumFractionDigits:6})+" "+to;};["unit-value","unit-from","unit-to"].forEach(id=>$(id)?.addEventListener("input",convert));
});

// Filex AI Code Generator — uses the existing protected SIDECRAFT AI endpoint.
document.addEventListener("DOMContentLoaded",()=>{
 const prompt=document.getElementById("code-prompt"),language=document.getElementById("code-language"),detail=document.getElementById("code-detail");
 const generate=document.getElementById("generate-code"),status=document.getElementById("code-status"),output=document.getElementById("generated-code"),wrap=document.getElementById("code-output-wrap");
 if(!generate)return; let latest="";
 generate.addEventListener("click",async()=>{
  const idea=prompt.value.trim();if(!idea){status.textContent="First describe the code you want Filex to create.";prompt.focus();return;}
  generate.disabled=true;generate.textContent="Generating…";status.textContent="Filex is writing and checking the code structure…";wrap.hidden=false;output.textContent="Generating code…";
  const instruction="You are SIDECRAFT's senior software engineer and patient coding tutor. Generate code only for the requested task. Language or stack: "+language.value+". Output preference: "+detail.value+". Requirements: provide complete, runnable code; use sensible secure defaults; avoid fake API keys or secrets; do not claim code was executed or tested. If multiple files are necessary, label each file clearly and provide its complete contents. Include only brief setup notes after the code when essential. User request: "+idea;
  try{
   const res=await fetch("/api/ai-chat",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({contents:[{role:"user",parts:[{text:instruction.slice(0,5000)}]}]})});
   const raw=await res.text();let data={};try{data=raw?JSON.parse(raw):{};}catch{throw new Error("AI service returned an unreadable response (HTTP "+res.status+").");}
   if(!res.ok)throw new Error(data.error||"AI request failed (HTTP "+res.status+").");
   if(!data.text)throw new Error(data.error||"Filex returned an empty response.");
   latest=data.text;output.textContent=latest;status.textContent="Code generated. Review it and test it before using it in a live project.";
  }catch(e){latest="";output.textContent=e.message||"Filex is temporarily unavailable.";status.textContent="Try again in a moment.";}
  finally{generate.disabled=false;generate.textContent="Generate code with Filex ↗";}
 });
 document.getElementById("copy-code")?.addEventListener("click",async()=>{if(!latest)return;try{await navigator.clipboard.writeText(latest);status.textContent="Code copied to clipboard ✓";}catch{status.textContent="Clipboard unavailable. Select the code and copy it manually.";}});
 document.getElementById("download-code")?.addEventListener("click",()=>{if(!latest)return;const ext={"HTML + CSS + JavaScript":"txt","HTML":"html","CSS":"css","JavaScript":"js","Python":"py","React (JSX)":"jsx","SQL":"sql","JSON":"json","PHP":"php"}[language.value]||"txt";const blob=new Blob([latest],{type:"text/plain;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="sidecraft-generated-code."+ext;a.click();URL.revokeObjectURL(url);});
});
