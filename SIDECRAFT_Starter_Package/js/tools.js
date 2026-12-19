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
document.addEventListener("DOMContentLoaded", () => {
 const prompt=document.getElementById("code-prompt"), generate=document.getElementById("generate-code"); if(!prompt||!generate)return;
 const language=document.getElementById("code-language"),detail=document.getElementById("code-detail"),status=document.getElementById("code-status"),output=document.getElementById("generated-code"),wrap=document.getElementById("code-output-wrap");let latest="";
 generate.addEventListener("click",async()=>{const idea=prompt.value.trim();if(!idea){status.textContent="Describe what you want the code to do first.";prompt.focus();return;}
 generate.disabled=true;delete generate.dataset.retry;generate.textContent="Generating…";status.textContent="Filex is creating your code…";wrap.hidden=false;output.textContent="Generating…";const controller=new AbortController(),timer=window.setTimeout(()=>controller.abort(),25000);
 const instruction="Act as a senior software engineer inside SIDECRAFT. Generate complete runnable code for this request. Language: "+language.value+". Style: "+detail.value+". Use secure defaults, add comments when useful, never invent credentials, clearly label separate files if needed. Do not claim the code was executed or tested. User request: "+idea;
 try{const response=await fetch("/api/ai-chat",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({contents:[{role:"user",parts:[{text:instruction.slice(0,3900)}]}]}),signal:controller.signal});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||"Filex could not generate code right now.");if(!data.text)throw new Error("Filex returned an empty response.");latest=data.text;output.textContent=latest;status.textContent="Code generated. Review and test it before using it in a live project.";}catch(error){latest="";output.textContent=error.name==="AbortError"?"Filex took too long to generate the code. Please retry.":(error.message||"Generation failed.");status.textContent="Please retry the request.";generate.dataset.retry="true";}finally{window.clearTimeout(timer);generate.disabled=false;generate.textContent=generate.dataset.retry==="true"?"Retry ↻":"Generate code with Filex ↗";}});
 document.getElementById("copy-code")?.addEventListener("click",async()=>{if(!latest)return;try{await navigator.clipboard.writeText(latest);status.textContent="Code copied ✓";}catch(_){status.textContent="Clipboard unavailable. Select and copy manually.";}});
 document.getElementById("download-code")?.addEventListener("click",()=>{if(!latest)return;const ext={"HTML + CSS + JavaScript":"txt",HTML:"html",CSS:"css",JavaScript:"js",Python:"py","React (JSX)":"jsx",SQL:"sql",JSON:"json",PHP:"php"}[language.value]||"txt";const blob=new Blob([latest],{type:"text/plain;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="sidecraft-generated-code."+ext;a.click();URL.revokeObjectURL(url);});
});

document.addEventListener("DOMContentLoaded",()=>{
 const length=document.getElementById("password-length"),out=document.getElementById("generated-password"),status=document.getElementById("password-status");if(!length||!out)return;
 const count=document.getElementById("password-length-value"),bar=document.getElementById("password-strength-bar");
 length.addEventListener("input",()=>count.textContent=length.value+" characters");
 document.getElementById("generate-password").addEventListener("click",()=>{
  const groups=[];if(document.getElementById("password-upper").checked)groups.push("ABCDEFGHJKLMNPQRSTUVWXYZ");if(document.getElementById("password-lower").checked)groups.push("abcdefghijkmnopqrstuvwxyz");if(document.getElementById("password-numbers").checked)groups.push("23456789");if(document.getElementById("password-symbols").checked)groups.push("!@#$%^&*()-_=+[]{}?");
  if(!groups.length){status.textContent="Choose at least one character set.";return;}if(!window.crypto||!crypto.getRandomValues){status.textContent="Secure random generation is not available in this browser.";return;}
  const pick=chars=>{const limit=Math.floor(256/chars.length)*chars.length;let b;do{b=crypto.getRandomValues(new Uint8Array(1))[0];}while(b>=limit);return chars[b%chars.length];};
  const chars=groups.join("");let result=groups.map(pick);while(result.length<Number(length.value))result.push(pick(chars));
  for(let i=result.length-1;i>0;i--){const j=crypto.getRandomValues(new Uint32Array(1))[0]%(i+1);[result[i],result[j]]=[result[j],result[i]];}
  out.value=result.join("");const bits=Number(length.value)*Math.log2(groups.reduce((n,g)=>n+g.length,0));bar.style.width=Math.min(100,bits/180*100)+"%";status.textContent=bits>=100?"Strong password generated locally.":bits>=70?"Good password generated locally.":"Password generated; consider a longer length or more character sets.";
 });
 document.getElementById("copy-password").addEventListener("click",async()=>{if(!out.value){status.textContent="Generate a password first.";return;}try{await navigator.clipboard.writeText(out.value);status.textContent="Password copied. Do not share it.";}catch(_){status.textContent="Clipboard unavailable; select and copy manually.";}});
});

document.addEventListener("DOMContentLoaded", () => {
 const rate=document.getElementById("percentage-rate"),base=document.getElementById("percentage-base");
 const button=document.getElementById("percentage-calculate"),result=document.getElementById("percentage-result");
 if(!rate||!base||!button||!result)return;
 const calculate=()=>{
  const percentage=Number(rate.value),number=Number(base.value);
  if(rate.value.trim()===""||base.value.trim()===""||!Number.isFinite(percentage)||!Number.isFinite(number)){
   result.textContent="Enter a valid percentage and number.";return;
  }
  const value=number*percentage/100;
  result.textContent=new Intl.NumberFormat("en-IN",{maximumFractionDigits:4}).format(percentage)+"% of "+new Intl.NumberFormat("en-IN",{maximumFractionDigits:4}).format(number)+" = "+new Intl.NumberFormat("en-IN",{maximumFractionDigits:4}).format(value);
 };
 button.addEventListener("click",calculate);
 [rate,base].forEach(input=>input.addEventListener("keydown",event=>{if(event.key==="Enter")calculate();}));
});
