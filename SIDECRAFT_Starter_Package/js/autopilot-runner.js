(() => {
  const KEY = "sc_autopilot_task";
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
    if(target.pathname!==location.pathname||target.search!==location.search){location.replace(target.pathname+target.search+target.hash);return;}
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
      "creator-product":"idea","creator-bio":"idea"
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
    let filled=0;
    Object.entries(fields).forEach(([id,value])=>{if(fill(findField(id),value))filled++;});
    if(firstKey&&!filled){
      sessionStorage.removeItem(KEY);
      announce("The selected tool did not finish loading. Open it and enter your task again.");
      return;
    }
    sessionStorage.removeItem(KEY);
    try{sessionStorage.setItem("sc_autopilot_completed",JSON.stringify({task_id:task.task_id||"",path:location.pathname,at:Date.now()}));}catch(_){}
    const runId=task.run_button_id;
    if(runId){
      if(runId==="creator-submit")document.querySelector(".creator-panel.active .creator-form button[type=submit]")?.click();
      else if(runId.startsWith("data-case:"))document.querySelector('[data-case="'+CSS.escape(runId.split(":")[1])+'"]')?.click();
      else document.getElementById(runId)?.click();
    }
    const targetField=firstKey?findField(firstKey):null;
    if(targetField){targetField.scrollIntoView({behavior:"smooth",block:"center"});if(!filled)targetField.focus();}
  }
  function announce(message){
    let status=document.querySelector(".sc-auto-status");
    if(status)status.textContent=message;
    else window.setTimeout(()=>announce(message),250);
  }
  function boot(){const task=readTask();if(task)run(task).catch(()=>announce("Autopilot could not start this task. Please try again."));}
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot,{once:true});
  else window.setTimeout(boot,120);
})();