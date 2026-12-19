const HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" };
const CATALOG = {
  "qr-code-generator": { path: "/creative-tools#qrText", fields: ["qrText"], run: "qrMake", title: "QR Code Generator" },
  "gst-calculator": { path: "/creative-tools#gstAmount", fields: ["gstAmount","gstRate","gstType"], run: "gstCalc", title: "GST Calculator" },
  "emi-calculator": { path: "/creative-tools#emiPrincipal", fields: ["emiPrincipal","emiRate","emiMonths"], run: "emiCalc", title: "Loan EMI Calculator" },
  "json-formatter": { path: "/creative-tools#jsonInput", fields: ["jsonInput"], run: "jsonPretty", title: "JSON Formatter & Validator" },
  "base64": { path: "/creative-tools#b64Input", fields: ["b64Input"], run: "b64Encode", title: "Base64 Encoder" },
  "text-case": { path: "/creative-tools#caseInput", fields: ["caseInput"], run: "caseOut", title: "Text Case Converter" },
  "word-counter": { path: "/creative-tools#countInput", fields: ["countInput"], run: "countInput", title: "Word & Character Counter" },
  "utm-builder": { path: "/creative-tools#utmUrl", fields: ["utmUrl","utmSource","utmMedium","utmCampaign"], run: "utmMake", title: "Campaign URL Builder" },
  "password-generator": { path: "/creative-tools#pwLen", fields: ["pwLen","pwStyle"], run: "pwMake", title: "Password Generator" },
  "uuid-generator": { path: "/creative-tools#uuidCount", fields: ["uuidCount"], run: "uuidMake", title: "UUID Generator" },
  "image-studio": { path: "/image-studio", fields: ["imagePrompt"], run: null, title: "AI Image Studio" },
  "creator-studio": { path: "/creator?tool=prompt", fields: ["idea"], run: "creator-submit", title: "Creator Prompt Studio" },
  "creator-caption": { path: "/creator?tool=caption", fields: ["idea"], run: "creator-submit", title: "Creator Caption Studio" },
  "creator-script": { path: "/creator?tool=script", fields: ["idea"], run: "creator-submit", title: "Creator Script Studio" },
  "creator-hooks": { path: "/creator?tool=hook", fields: ["idea"], run: "creator-submit", title: "Creator Hook Studio" },
  "creator-title": { path: "/creator?tool=title", fields: ["idea"], run: "creator-submit", title: "Creator SEO Title Studio" },
  "creator-product": { path: "/creator?tool=product", fields: ["idea"], run: "creator-submit", title: "Creator Product Copy Studio" },
  "creator-bio": { path: "/creator?tool=bio", fields: ["idea"], run: "creator-submit", title: "Creator Bio Studio" },
  "flow-studio": { path: "/flow#flow-input", fields: ["flow-input"], run: "flow-run-button", title: "Flow Studio" },
  "unmess-ai": { path: "/unmess-ai#unmess-input", fields: ["unmess-input"], run: "unmess-run", title: "Unmess AI" },
  "filex-ai": { path: "/ai", fields: ["prompt"], run: null, title: "Filex AI" }
};
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:HEADERS});}
function timedSignal(parent,ms){const c=new AbortController(),abort=()=>c.abort();if(parent?.aborted)c.abort();else parent?.addEventListener("abort",abort,{once:true});const timer=setTimeout(abort,ms);return {signal:c.signal,close(){clearTimeout(timer);parent?.removeEventListener("abort",abort);}};}
function parseJson(text){
  const value=String(text||"").trim().replace(/^```(?:json)?/i,"").replace(/```$/,"").trim();
  try{return JSON.parse(value);}catch{}
  const start=value.indexOf("{"),end=value.lastIndexOf("}");
  if(start>=0&&end>start)return JSON.parse(value.slice(start,end+1));
  throw new Error("Invalid JSON response");
}
async function rateLimit(request,env){
  if(!env.AI_RATE_LIMITS)return true;
  const ip=request.headers.get("CF-Connecting-IP")||"unknown";
  const day=new Date().toISOString().slice(0,10);
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(ip));
  const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("").slice(0,24);
  const key="autopilot:"+day+":"+hash, count=Number(await env.AI_RATE_LIMITS.get(key))||0;
  if(count>=25)return false;
  await env.AI_RATE_LIMITS.put(key,String(count+1),{expirationTtl:86400});
  return true;
}
async function askGroq(prompt,env,signal){
  if(!env.GROQ_API_KEY)throw new Error("Groq key not configured");
  const timeout=timedSignal(signal,7500);
  try{const response=await fetch("https://api.groq.com/openai/v1/chat/completions",{method:"POST",signal:timeout.signal,headers:{"Authorization":"Bearer "+env.GROQ_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({model:"llama-3.3-70b-versatile",temperature:0.1,max_tokens:900,response_format:{type:"json_object"},messages:[{role:"system",content:"You are SIDECRAFT Autopilot. Return only valid JSON. Never invent tools, fields, routes, or actions. Select exactly one tool from the provided catalog. Fill only fields allowed for that tool. If no tool fits, select filex-ai."},{role:"user",content:prompt}]})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error("Groq HTTP "+response.status+": "+String(data.error?.message||"request rejected").slice(0,160));
  return data.choices?.[0]?.message?.content||"";}finally{timeout.close();}
}
async function askGemini(prompt,env,signal){
  if(!env.GEMINI_API_KEY)throw new Error("Gemini key not configured");
  const timeout=timedSignal(signal,9000);
  try{const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent",{method:"POST",signal:timeout.signal,headers:{"Content-Type":"application/json","x-goog-api-key":env.GEMINI_API_KEY},body:JSON.stringify({contents:[{role:"user",parts:[{text:prompt}]}],generationConfig:{temperature:0.1,maxOutputTokens:900,responseMimeType:"application/json"}})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error("Gemini HTTP "+response.status+": "+String(data.error?.message||"request rejected").slice(0,160));
  return data.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("")||"";}finally{timeout.close();}
}
async function askWorkers(prompt,env,signal){
  if(!env.AI?.run)throw new Error("Workers AI unavailable");
  const timeout=timedSignal(signal,8000);
  try{const result=await Promise.race([env.AI.run("@cf/meta/llama-3.1-8b-instruct",{messages:[{role:"system",content:"Return only strict JSON for SIDECRAFT Autopilot. Never invent tools or fields."},{role:"user",content:prompt}],max_tokens:900,temperature:0.1},{rejectIfBusy:true}),new Promise((_,reject)=>timeout.signal.addEventListener("abort",()=>reject(new Error("Workers AI timeout")),{once:true}))]);const output=result?.response||result?.result?.response||result?.output||"";if(!output)throw new Error("Workers AI returned empty output");return output;}finally{timeout.close();}
}
export async function onRequestGet({env}){
  return json({ok:true,service:"SIDECRAFT Autopilot",groqConfigured:Boolean(env.GROQ_API_KEY),geminiConfigured:Boolean(env.GEMINI_API_KEY),workersAiConfigured:Boolean(env.AI?.run)});
}
export async function onRequestPost({request,env}){
  if(request.method!=="POST")return json({error:"Method not allowed"},405);
  if(!await rateLimit(request,env))return json({error:"Autopilot daily limit reached. Try again tomorrow."},429);
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),28000);
  try{
    const body=await request.json();
    const task=String(body.task||"").trim().slice(0,5000);
    const language=["mr-IN","hi-IN","en-IN"].includes(body.language)?body.language:"en-IN";
    if(task.length<2)return json({error:"Tell Autopilot what you want to do."},400);
    const catalogText=Object.entries(CATALOG).map(([id,t])=>({tool_id:id,tool_path:t.path,tool_name:t.title,allowed_field_ids:t.fields,run_button_id:t.run}));
    const prompt="User task: "+task+"\nPreferred reply language: "+language+"\nAvailable tools (the only permitted choices): "+JSON.stringify(catalogText)+"\nReturn one JSON object with exactly these keys: tool_path (exact catalog path), tool_id (exact catalog id), fields (object whose keys are only allowed_field_ids for the chosen tool; values are strings), auto_run (boolean true), assistant_message (brief helpful response in requested language). If the user asks for a tool not in catalog, choose filex-ai and fields.prompt=their original task. Do not execute code, reveal secrets, or claim completion. Do not add markdown.";
    const attempts=[()=>askGroq(prompt,env,controller.signal),()=>askGemini(prompt,env,controller.signal),()=>askWorkers(prompt,env,controller.signal)];
    let parsed=null,provider="";const providerErrors=[];
    for(let i=0;i<attempts.length;i++){
      try{
        const candidate=await attempts[i()];
        if(!candidate)throw new Error("empty model response");
        parsed=parseJson(candidate);
        provider=["Groq","Gemini","Cloudflare Workers AI"][i];
        break;
      }catch(error){
        if(controller.signal.aborted)throw error;
        providerErrors.push({provider:["Groq","Gemini","Cloudflare Workers AI"][i],reason:String(error?.message||"request failed").slice(0,180)});
      }
    }
    if(!parsed)return json({error:"Autopilot is temporarily unavailable. Please try again.",diagnostics:providerErrors},502);
    const toolId=String(parsed.tool_id||"filex-ai"),tool=CATALOG[toolId]||CATALOG["filex-ai"];
    const fields={};
    if(parsed.fields&&typeof parsed.fields==="object"&&!Array.isArray(parsed.fields)){
      for(const key of tool.fields){if(parsed.fields[key]!==undefined)fields[key]=String(parsed.fields[key]).slice(0,5000);}
    }
    if(toolId==="filex-ai"&&!fields.prompt)fields.prompt=task;
    return json({tool_path:tool.path,tool_id:toolId,fields,auto_run:true,assistant_message:String(parsed.assistant_message||"I’ve prepared the right SIDECRAFT tool for this task.").slice(0,500),provider});
  }catch(error){
    const timedOut=controller.signal.aborted||error?.name==="AbortError";
    return json({error:timedOut?"Autopilot took too long. Please try again.":"Autopilot is temporarily unavailable. Please try again.",diagnostic:String(error?.message||"request failed").slice(0,180)},timedOut?504:502);
  }finally{clearTimeout(timer);}
}
