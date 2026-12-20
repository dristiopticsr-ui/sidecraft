const ENDPOINTS = {
  groq: { url:"https://api.groq.com/openai/v1/chat/completions", key:"GROQ_API_KEY", model:"openai/gpt-oss-120b" },
  // Mistral is intentionally excluded from routing until billing is activated.
  openrouter: { url:"https://openrouter.ai/api/v1/chat/completions", key:"OPENROUTER_API_KEY", model:"google/gemma-4-31b-it:free", fallbackModel:"openrouter/free" }
};
const GEMINI_MODELS=["gemini-3.8-flash","gemini-3.5-flash-lite"];
const CF_MODEL="@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const ROUTE_TIMEOUT_MS=24000;
const PROVIDER_TIMEOUT_MS=7500;
function remainingMs(deadline){const left=deadline-Date.now();if(left<=0)throw new Error("AI routing time budget exhausted");return Math.min(PROVIDER_TIMEOUT_MS,left);}
function timeoutFetch(url,options,ms=25000){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),ms);
 return fetch(url,{...options,signal:controller.signal}).finally(()=>clearTimeout(timer));
}
function messagesForGemini(messages){
 const system=messages.filter(m=>m.role==="system").map(m=>m.content).join("\n");
 const contents=messages.filter(m=>m.role!=="system").map(m=>({role:m.role==="assistant"?"model":"user",parts:[{text:String(m.content||"").slice(0,18000)}]}));
 return {systemInstruction:{parts:[{text:system||"You are a helpful assistant."}]},contents};
}
async function openAI(provider,messages,env,maxTokens,temperature,deadline){
 const spec=ENDPOINTS[provider],key=env[spec.key];if(!key)throw new Error(provider+" key missing");
 const headers={"Authorization":"Bearer "+key,"Content-Type":"application/json"};
 if(provider==="openrouter"){headers["HTTP-Referer"]="https://sidecraft.devs.li";headers["X-Title"]="SIDECRAFT";}
 const models=[spec.model,...(spec.fallbackModel?[spec.fallbackModel]:[])];let last;
 for(const model of models){
  try{
   const res=await timeoutFetch(spec.url,{method:"POST",headers,body:JSON.stringify({model,messages,max_tokens:maxTokens,temperature})},remainingMs(deadline));
   const data=await res.json().catch(()=>({}));
   if(!res.ok)throw new Error(provider+" HTTP "+res.status);
   const text=data.choices?.[0]?.message?.content;
   if(typeof text!=="string"||!text.trim())throw new Error(provider+" empty response");
   return {text:text.trim(),provider:provider==="openrouter"?"OpenRouter":"Groq",model:data.model||model};
  }catch(error){last=error;if(provider!=="openrouter"||!String(error?.message||"").includes("HTTP 429"))throw error;}
 }
 throw last||new Error(provider+" unavailable");
}
async function gemini(messages,env,maxTokens,temperature,deadline){
 if(!env.GEMINI_API_KEY)throw new Error("Gemini key missing");
 const payload=messagesForGemini(messages);let last;
 for(const model of GEMINI_MODELS){
  const res=await timeoutFetch("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent",{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":env.GEMINI_API_KEY},body:JSON.stringify({...payload,generationConfig:{temperature,maxOutputTokens:maxTokens}})},remainingMs(deadline));
  const data=await res.json().catch(()=>({}));
  if(!res.ok){last=new Error("Gemini HTTP "+res.status);continue;}
  const text=data.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("\n").trim();
  if(text)return {text,provider:"Gemini",model};
  last=new Error("Gemini empty response");
 }
 throw last||new Error("Gemini unavailable");
}
async function workersAI(messages,env,maxTokens,temperature,deadline){
 if(!env.AI?.run)throw new Error("Workers AI binding unavailable");
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),remainingMs(deadline));
 try{
  const result=await Promise.race([env.AI.run(CF_MODEL,{messages,max_tokens:maxTokens,temperature},{rejectIfBusy:true}),new Promise((_,reject)=>ctrl.signal.addEventListener("abort",()=>reject(Object.assign(new Error("Workers AI timeout"),{name:"AbortError"})),{once:true}))]);
  const text=result?.response||result?.result?.response||result?.output||"";
  if(!text.trim())throw new Error("Workers AI empty response");
  return {text,provider:"Cloudflare Workers AI",model:CF_MODEL};
 }finally{clearTimeout(timer);}
}
export async function routeChat(messages,env,options={}){
 const task=options.task||"creative",preferred=options.preferred||"auto";
 // Mistral is deliberately absent from every automatic and manual fallback path until billing is enabled.
 let order=task==="autopilot"?["groq","gemini","openrouter","workers"]:["gemini","openrouter","groq","workers"];
 if(preferred!=="auto"){
  const map={groq:["groq","gemini","openrouter","workers"],gemini:["gemini","openrouter","groq","workers"],mistral:["gemini","openrouter","groq","workers"],openrouter:["openrouter","gemini","groq","workers"]};
  order=map[preferred]||order;
 }
 const failures=[],deadline=Date.now()+(Number.isFinite(options.timeoutMs)?Math.max(1000,options.timeoutMs):ROUTE_TIMEOUT_MS);
 for(const provider of order){
  if(Date.now()>=deadline)break;
  try{
   let result;
   if(provider==="workers")result=await workersAI(messages,env,options.maxTokens||2048,options.temperature??0.4,deadline);
   else if(provider==="gemini")result=await gemini(messages,env,options.maxTokens||2048,options.temperature??0.4,deadline);
   else result=await openAI(provider,messages,env,options.maxTokens||2048,options.temperature??0.4,deadline);
   return {...result,fallback:failures.length>0,attempts:failures};
  }catch(error){failures.push(provider+":"+String(error?.message||"failed").slice(0,100));}
 }
 console.error("SIDECRAFT_AI_FAILOVER",failures.join(" | "));
 throw new Error("All AI providers are temporarily unavailable. Please retry.");
}
