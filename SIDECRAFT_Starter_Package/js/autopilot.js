(() => {
function init(){
 if(document.getElementById("sc-autopilot"))return;
 const css=document.createElement("link");css.rel="stylesheet";css.href="/css/autopilot.css?v=20261223-1";document.head.append(css);
 const wrap=document.createElement("div");wrap.id="sc-autopilot";wrap.innerHTML=`
 <button class="sc-auto-launch" type="button" aria-label="Open BREVIMO Autopilot" aria-controls="sc-autopilot-panel" aria-expanded="false"><span class="sc-auto-launch-mark" aria-hidden="true">✳</span><span class="sc-auto-launch-label">AutoPilot</span></button>
 <section class="sc-auto-panel" id="sc-autopilot-panel" role="region" aria-label="BREVIMO Autopilot" aria-hidden="true" hidden>
  <div class="sc-auto-head"><div><span class="sc-auto-kicker">BREVIMO / AUTOPILOT</span><h2>Describe the outcome.</h2><p>Choose a task. AutoPilot selects the right BREVIMO tool, prepares the inputs and runs supported actions.</p></div><button class="sc-auto-close" type="button" aria-label="Close">×</button></div>
  <div class="sc-auto-chips"><button type="button">Make a QR code for my link</button><button type="button">Calculate GST on an amount</button><button type="button">Format this JSON</button><button type="button">Create a secure password</button></div>
  <form class="sc-auto-form"><textarea maxlength="5000" rows="3" placeholder="I want to…"></textarea><div class="sc-auto-controls"><select aria-label="Voice language"><option value="en-IN">English</option><option value="mr-IN">मराठी</option><option value="hi-IN">हिन्दी</option></select><button class="sc-auto-mic" type="button" aria-label="Speak your task">Voice</button><button class="sc-auto-send" type="submit">Run with AutoPilot ↗</button></div></form>
  <p class="sc-auto-status" role="status">AutoPilot prepares supported tools and can run an action when the required details are ready. Review each result.</p>
  <section class="sc-auto-answer" aria-live="polite" hidden><span class="sc-auto-answer-label">ANSWER</span><p></p></section>
  <div class="sc-auto-foot"><a class="sc-auto-filex" href="/ai">Open Filex AI ↗</a><button class="sc-auto-install" type="button" hidden>Install BREVIMO</button></div>
 </section>`;
 document.body.append(wrap);
 const launcher=wrap.querySelector(".sc-auto-launch"),panel=wrap.querySelector(".sc-auto-panel"),form=wrap.querySelector("form"),input=wrap.querySelector("textarea"),status=wrap.querySelector(".sc-auto-status"),answerBox=wrap.querySelector(".sc-auto-answer"),answerText=answerBox.querySelector("p"),close=wrap.querySelector(".sc-auto-close"),mic=wrap.querySelector(".sc-auto-mic"),lang=wrap.querySelector("select"),send=wrap.querySelector(".sc-auto-send"),install=wrap.querySelector(".sc-auto-install");
 let installPrompt=null,returnFocusTo=launcher;
 const open=()=>{
  const frontdeskPanel=document.querySelector(".fd-panel:not([hidden])");
  frontdeskPanel?.querySelector(".fd-close")?.click();
  returnFocusTo=document.activeElement&&document.activeElement!==document.body?document.activeElement:launcher;
  const menu=document.querySelector(".header .mobile-menu");
  if(menu?.getAttribute("aria-expanded")==="true")menu.click();
  panel.hidden=false;panel.setAttribute("aria-hidden","false");
  launcher.setAttribute("aria-expanded","true");
  document.body.classList.add("sc-autopilot-open");
  window.setTimeout(()=>input.focus(),80);
 };
 const shut=(restoreFocus=true)=>{
  if(panel.hidden)return;
  panel.hidden=true;panel.setAttribute("aria-hidden","true");
  launcher.setAttribute("aria-expanded","false");
  document.body.classList.remove("sc-autopilot-open");
  const target=restoreFocus?(returnFocusTo&&returnFocusTo.isConnected?returnFocusTo:launcher):null;
  if(target&&typeof target.focus==="function")target.focus();
 };
 launcher.addEventListener("click",()=>panel.hidden?open():shut(false));
 close.addEventListener("click",()=>shut(true));
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!panel.hidden){e.preventDefault();shut(true);}});
 wrap.querySelectorAll(".sc-auto-chips button").forEach(b=>b.addEventListener("click",()=>{input.value=b.textContent.trim();form.requestSubmit();}));
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!Speech){mic.disabled=true;mic.title="Voice input is not supported in this browser.";}
 else mic.addEventListener("click",()=>{const recognition=new Speech();recognition.lang=lang.value;recognition.interimResults=false;recognition.maxAlternatives=1;mic.disabled=true;mic.textContent="Listening…";recognition.onresult=e=>{input.value=(input.value+" "+e.results[0][0].transcript).trim();input.focus();};recognition.onerror=()=>{status.textContent="Voice input was unavailable. You can type your task instead.";};recognition.onend=()=>{mic.disabled=false;mic.textContent="Voice";};recognition.start();});
 form.addEventListener("submit",async e=>{
  e.preventDefault();const task=input.value.trim();if(task.length<2){status.textContent="Describe what you want Autopilot to do.";input.focus();return;}
  send.disabled=true;send.textContent="Thinking…";status.textContent="Thinking through your request…";answerBox.hidden=true;answerText.textContent="";
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
  try{
   const response=await fetch("/api/autopilot",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({task,language:lang.value}),signal:controller.signal});
   const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||"Autopilot is unavailable.");
   if(data.direct_answer){
    answerText.textContent=data.direct_answer;answerBox.hidden=false;status.textContent=data.assistant_message||"Answer ready.";
    return;
   }
   const taskState={...data,task,run_button_id:runButtonFor(data.tool_id,data.fields,task),task_id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),created_at:Date.now()};
   sessionStorage.setItem("sc_autopilot_task",JSON.stringify(taskState));
   status.textContent=data.assistant_message||"Opening "+data.tool_id+"…";
   location.assign(data.tool_path||"/ai");
  }catch(error){status.textContent=error.name==="AbortError"?"Autopilot timed out. Please try again.":error.message||"Please try again.";}
  finally{clearTimeout(timer);send.disabled=false;send.textContent="Run task ↗";}
 });
 function runButtonFor(id,fields,task){
 const f=fields||{},has=(...keys)=>keys.every(k=>String(f[k]||"").trim().length>0);
 const needs={"brevimo-agent":has("agent-input"),"qr-code-generator":has("qrText"),"gst-calculator":has("gstAmount","gstRate"),"emi-calculator":has("emiPrincipal","emiRate","emiMonths"),"json-formatter":has("jsonInput"),"base64":has("b64Input"),"text-case":has("caseInput"),"utm-builder":has("utmUrl","utmSource","utmMedium","utmCampaign"),"image-studio":has("imagePrompt"),"flow-studio":has("flow-input"),"unmess-ai":has("unmess-input"),"creator-studio":has("idea"),"creator-caption":has("idea"),"creator-script":has("idea"),"creator-hooks":has("idea"),"creator-title":has("idea"),"creator-product":has("idea"),"creator-bio":has("idea"),"paper-ai":has("promptInput")};
 if(needs[id]===false)return null;
 return ({"brevimo-agent":"agent-send","qr-code-generator":"qrMake","gst-calculator":"gstCalc","emi-calculator":"emiCalc","json-formatter":"jsonPretty","base64":/\bdecode\b/i.test(task||"")?"b64Decode":"b64Encode","text-case":"data-case:upper","utm-builder":"utmMake","password-generator":"pwMake","uuid-generator":"uuidMake","image-studio":"generateImage","flow-studio":"flow-run-button","unmess-ai":"unmess-run","creator-studio":"creator-submit","creator-caption":"creator-submit","creator-script":"creator-submit","creator-hooks":"creator-submit","creator-title":"creator-submit","creator-product":"creator-submit","creator-bio":"creator-submit","paper-ai":"sendBtn"})[id]||null;
}
 const captureInstallPrompt=e=>{if(e?.preventDefault)e.preventDefault();installPrompt=e;install.hidden=false;};
 window.addEventListener("beforeinstallprompt",captureInstallPrompt);
 window.addEventListener("sidecraft:installprompt",e=>captureInstallPrompt(e.detail));
 window.addEventListener("appinstalled",()=>{installPrompt=null;install.hidden=true;status.textContent="BREVIMO is installed on this device.";});
 if(window.__SIDECRAFT_INSTALL_PROMPT__)captureInstallPrompt(window.__SIDECRAFT_INSTALL_PROMPT__);
 install.addEventListener("click",async()=>{if(!installPrompt){status.textContent="For Android: open Chrome menu ⋮ and choose Install app or Add to Home screen.";return;}try{await installPrompt.prompt();const choice=await installPrompt.userChoice;status.textContent=choice?.outcome==="accepted"?"BREVIMO installation started.":"Installation was dismissed.";}catch(_){status.textContent="Open Chrome menu ⋮ and choose Install app or Add to Home screen.";}installPrompt=null;install.hidden=true;});
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
