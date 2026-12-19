(() => {
  const KEY="sc_autopilot_task";
  function readTask(){try{return JSON.parse(sessionStorage.getItem(KEY)||"null")}catch(_){return null}}
  function fill(el,value){
    if(!el)return false;
    if(el.type==="checkbox"){el.checked=/^(true|1|yes|on)$/i.test(String(value));}
    else if(el.tagName==="SELECT"){
      const wanted=String(value).toLowerCase(),option=[...el.options].find(o=>o.value.toLowerCase()===wanted||o.textContent.trim().toLowerCase()===wanted);
      if(option)el.value=option.value;else return false;
    }else el.value=String(value);
    el.dispatchEvent(new Event("input",{bubbles:true}));
    el.dispatchEvent(new Event("change",{bubbles:true}));
    return true;
  }
  function run(task){
    if(!task)return;
    const target=new URL(task.tool_path||"/ai",location.origin);
    if(target.pathname!==location.pathname){
      location.assign(target.pathname+target.search+target.hash);
      return;
    }
    sessionStorage.removeItem(KEY);
    const fields=task.fields||{};
    if(task.tool_id==="filex-ai"){
      const input=document.getElementById("chat-input"),form=document.getElementById("chat-form");
      if(input&&form){input.value=fields.prompt||task.task||"";input.dispatchEvent(new Event("input",{bubbles:true}));setTimeout(()=>form.requestSubmit(),180);}
      return;
    }
    let filled=0;
    Object.entries(fields).forEach(([id,value])=>{if(fill(document.getElementById(id),value))filled++;});
    const runId=task.run_button_id;
    if(runId){
      if(runId.startsWith("data-case:")){
        const button=document.querySelector('[data-case="'+CSS.escape(runId.split(":")[1])+'"]');button?.click();
      }else document.getElementById(runId)?.click();
    }else if(!filled&&task.task){
      const first=document.querySelector("main input:not([type=hidden]),main textarea");
      if(first)fill(first,task.task);
    }
    const targetField=Object.keys(fields)[0]&&document.getElementById(Object.keys(fields)[0]);
    targetField?.scrollIntoView({behavior:"smooth",block:"center"});
  }
  function boot(){const task=readTask();if(task)run(task);}
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot,{once:true});else setTimeout(boot,80);
})();
