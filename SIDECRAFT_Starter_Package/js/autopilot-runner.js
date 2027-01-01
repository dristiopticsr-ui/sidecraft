(() => {
  const KEY = "sc_autopilot_task";
  const REDIRECT_KEY = "sc_autopilot_redirected";
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  function readTask(){try{return JSON.parse(sessionStorage.getItem(KEY)||"null")}catch(_){return null}}
  function findField(id){
    if(!id)return null;
    return document.getElementById(id) ||
      [...document.querySelectorAll('[name="'+CSS.escape(id)+'"]')].find(node=>node.getClientRects().length) ||
      document.querySelector('[name="'+CSS.escape(id)+'"]');
  }
  function fill(el,value){
    if(!el)return false;
    if(el.type==="file")return false;
    if(el.type==="checkbox")el.checked=/^(true|1|yes|on)$/i.test(String(value));
    else if(el.tagName==="SELECT"){
      const wanted=String(value).toLowerCase();
      const option=[...el.options].find(o=>o.value.toLowerCase()===wanted||o.textContent.trim().toLowerCase()===wanted);
      if(option)el.value=option.value;else return false;
    }else el.value=String(value);
    el.dispatchEvent(new Event("input",{bubbles:true}));
    el.dispatchEvent(new Event("change",{bubbles:true}));
    return true;
  }
  async function run(task){
    if(!task)return;
    const target=new URL(task.tool_path||"/ai",location.origin);
    if(target.origin!==location.origin){sessionStorage.removeItem(KEY);return;}
    if(target.pathname!==location.pathname||target.search!==location.search){
      const marker=task.task_id||String(task.created_at||"");
      let redirected="";try{redirected=sessionStorage.getItem(REDIRECT_KEY)||"";}catch(_){}
      if(redirected===marker){sessionStorage.removeItem(KEY);announce("Autopilot stopped a repeated redirect. Your page navigation is now free.");return;}
      try{sessionStorage.setItem(REDIRECT_KEY,marker);}catch(_){}
      location.replace(target.pathname+target.search+target.hash);return;
    }
    try{sessionStorage.removeItem(REDIRECT_KEY);}catch(_){} 
    if(target.hash&&target.hash!==location.hash)history.replaceState(null,"",target.pathname+target.search+target.hash);
    const fields=task.fields||{};
    if(task.tool_id==="filex-ai"){
      for(let attempt=0;attempt<30;attempt++){
        const input=document.getElementById("chat-input"),form=document.getElementById("chat-form");
        if(input&&form){
          input.value=fields.prompt||task.task||"";
          input.dispatchEvent(new Event("input",{bubbles:true}));
          sessionStorage.removeItem(KEY);
          await delay(220);
          form.requestSubmit();
          return;
        }
        await delay(180);
      }
      sessionStorage.removeItem(KEY);
      announce("Filex is still loading. Your task was not run; please paste it into the chat.");
      return;
    }
    const firstKey=Object.keys(fields)[0]||({
      "qr-code-generator":"qrText","gst-calculator":"gstAmount","emi-calculator":"emiPrincipal",
      "json-formatter":"jsonInput","base64":"b64Input","text-case":"caseInput","utm-builder":"utmUrl",
      "password-generator":"pwLen","uuid-generator":"uuidCount","image-studio":"imagePrompt",
      "flow-studio":"flow-input","unmess-ai":"unmess-input","creator-studio":"idea",
      "creator-caption":"idea","creator-script":"idea","creator-hooks":"idea","creator-title":"idea",
      "creator-product":"idea","creator-bio":"idea","paper-ai":"promptInput","brevimo-agent":"agent-input","photo-to-excel":"image"
    })[task.tool_id];
    let fieldReady=!firstKey;
    for(let attempt=0;attempt<30&&!fieldReady;attempt++){
      fieldReady=!!findField(firstKey);
      if(!fieldReady)await delay(180);
    }
    if(task.tool_id==="qr-code-generator"){
      const image=document.getElementById("qrOut")?.querySelector("img");
      if(image){image.addEventListener("load",()=>announce("QR code created successfully. Scan it or download the image."),{once:true});image.addEventListener("error",()=>announce("QR service could not create the image. Check the link and try again."),{once:true});}
    }
    const requiresManualFile = Object.keys(fields).some(id => findField(id)?.type === "file") ||
      (task.tool_id === "photo-to-excel" && findField("image")?.type === "file");
    let filled=0;
    Object.entries(fields).forEach(([id,value])=>{if(fill(findField(id),value))filled++;});
    if(firstKey&&!filled&&!requiresManualFile){
      sessionStorage.removeItem(KEY);
      announce("The selected tool did not finish loading. Open it and enter your task again.");
      return;
    }
    sessionStorage.removeItem(KEY);
    try{sessionStorage.setItem("sc_autopilot_completed",JSON.stringify({task_id:task.task_id||"",path:location.pathname,at:Date.now()}));}catch(_){}
    const runId=task.run_button_id;
    let actionTriggered=false;
    if(runId&&task.auto_run!==false){
      if(runId==="creator-submit"){const button=document.querySelector(".creator-panel.active .creator-form button[type=submit]");if(button){button.click();actionTriggered=true;}}
      else if(runId.startsWith("data-case:")){const button=document.querySelector('[data-case="'+CSS.escape(runId.split(":")[1])+'"]');if(button){button.click();actionTriggered=true;}}
      else {const button=document.getElementById(runId);if(button&&typeof button.click==="function"){button.click();actionTriggered=true;}}
    }
    const targetField=firstKey?findField(firstKey):null;
    if(targetField){targetField.scrollIntoView({behavior:"smooth",block:"center"});if(!filled)targetField.focus();}
    announce(requiresManualFile
      ? "Tool opened. Choose the image or document from your device to continue; AutoPilot cannot select local files for you."
      : actionTriggered
        ? "Task submitted automatically. Check the result in the tool below."
        : (filled?"Task details filled in. This tool needs a manual Generate/Submit action.":"Task opened."));
  }
  function announce(message){
    let attempts=0;
    const deliver=()=>{
      const status=document.querySelector(".sc-auto-status");
      if(status){status.textContent=message;return;}
      if(++attempts<12)window.setTimeout(deliver,250);
    };
    deliver();
  }
  // A manual navigation is an explicit user choice: cancel any pending Autopilot redirect.
  // This prevents a stale session task from pulling the user back into Filex or another tool.
  const cancelForManualNavigation=event=>{
    const origin=event.target instanceof Element?event.target:event.target?.parentElement;
    const link=origin?.closest?.("a[href]");
    if(!link)return;
    let task=readTask();
    if(!task)return;
    let destination;
    try{destination=new URL(link.href,location.href);}catch(_){return;}
    if(destination.origin!==location.origin)return;
    let target;
    try{target=new URL(task.tool_path||"/ai",location.origin);}catch(_){target=new URL("/ai",location.origin);}
    if(destination.pathname!==target.pathname||destination.search!==target.search){
      try{sessionStorage.removeItem(KEY);sessionStorage.removeItem(REDIRECT_KEY);}catch(_){}
    }
  };
  document.addEventListener("pointerdown",cancelForManualNavigation,true);
  document.addEventListener("click",cancelForManualNavigation,true);
  window.addEventListener("popstate",()=>{try{sessionStorage.removeItem(KEY);sessionStorage.removeItem(REDIRECT_KEY);}catch(_){}});
  window.addEventListener("pageshow",()=>{
    // Do not revive a task that has already completed on this tab.
    try{
      const completed=JSON.parse(sessionStorage.getItem("sc_autopilot_completed")||"null");
      const pending=readTask();
      if(completed&&pending&&completed.task_id&&pending.task_id===completed.task_id)sessionStorage.removeItem(KEY);
    }catch(_){}
  });
  function boot(){
    const task=readTask();if(!task)return;
    const created=Number(task.created_at)||0;
    if(created&&Date.now()-created>120000){try{sessionStorage.removeItem(KEY);sessionStorage.removeItem(REDIRECT_KEY);}catch(_){}return;}
    run(task).catch(()=>announce("Autopilot could not start this task. Please try again."));
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot,{once:true});
  else window.setTimeout(boot,120);
})();