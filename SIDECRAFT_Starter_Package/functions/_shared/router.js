const ENDPOINTS = {
  groq: { url:"https://api.groq.com/openai/v1/chat/completions", key:"GROQ_API_KEY", model:"openai/gpt-oss-120b", fallbackModels:[] },
  openrouter: { url:"https://openrouter.ai/api/v1/chat/completions", key:"OPENROUTER_API_KEY", model:"openrouter/free", fallbackModels:[] }
};
const GEMINI_MODELS=["gemini-3.8-flash","gemini-3.5-flash-lite"];
const CF_MODEL="@cf/zai-org/glm-4.7-flash";
const ROUTE_TIMEOUT_MS=85000, PROVIDER_TIMEOUT_MS=24000;

// Multiple keys are supported only as a reliability pool. Provider quotas are
// still enforced by project/organization/account; rotating keys does not multiply them.
const KEY_CURSOR = Object.create(null);
function providerKeys(env, base) {
 // Use the legacy/base secret as key #1, then optional numbered backups #2–#5.
 // OpenRouter intentionally uses one key: extra keys do not raise its global limits.
 const suffixes = base === "OPENROUTER_API_KEY" ? [] : ["_2","_3","_4","_5"];
 const values = [env[base] || env[base + "_1"], ...suffixes.map(suffix => env[base + suffix])];
 return [...new Set(values.filter(value => typeof value === "string" && value.trim()).map(value => value.trim()))];
}
function rotatedKeys(keys, base) {
 if (keys.length < 2) return keys;
 const start = (KEY_CURSOR[base] || 0) % keys.length;
 KEY_CURSOR[base] = (start + 1) % keys.length;
 return [...keys.slice(start), ...keys.slice(0, start)];
}
export function getProviderKeyCounts(env) {
 return {
  gemini: providerKeys(env, "GEMINI_API_KEY").length,
  groq: providerKeys(env, "GROQ_API_KEY").length,
  openrouter: providerKeys(env, "OPENROUTER_API_KEY").length,
  workers: Boolean(env.AI && typeof env.AI.run === "function"),
  xaiGrok: providerKeys(env, "XAI_API_KEY").length
 };
}
function retryAfter(response) {
 const value = response?.headers?.get("retry-after");
 if (!value) return null;
 const seconds = Number(value);
 if (Number.isFinite(seconds)) return Math.max(0, Math.min(120, seconds));
 const date = Date.parse(value);
 return Number.isFinite(date) ? Math.max(0, Math.min(120, (date - Date.now()) / 1000)) : null;
}

function remainingMs(deadline,cap=PROVIDER_TIMEOUT_MS){const left=deadline-Date.now();if(left<=0)throw new Error("AI routing time budget exhausted");return Math.min(cap,left);}
function timeoutFetch(url,options,ms=PROVIDER_TIMEOUT_MS){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),ms);
 return fetch(url,{...options,signal:controller.signal}).finally(()=>clearTimeout(timer));
}
function messagesForGemini(messages){
 const system=messages.filter(m=>m.role==="system").map(m=>String(m.content||"")).join("\n");
 const contents=messages.filter(m=>m.role!=="system").map(m=>({role:m.role==="assistant"||m.role==="model"?"model":"user",parts:[{text:String(m.content||"").slice(0,18000)}]}));
 return {systemInstruction:{parts:[{text:system||"You are a helpful assistant."}]},contents};
}
function providerOrder(task,preferred,strategy){
 const options={groq:["groq","gemini","workers","openrouter"],gemini:["gemini","groq","workers","openrouter"],workers:["workers","gemini","groq","openrouter"],openrouter:["openrouter","gemini","groq","workers"]};
 if(preferred&&preferred!=="auto"&&options[preferred])return options[preferred];
 const profiles={
  fast:["groq","workers","gemini","openrouter"],
  balanced:task==="flow"||task==="prompt"?["gemini","groq","workers","openrouter"]:["groq","gemini","workers","openrouter"],
  quality:["gemini","groq","workers","openrouter"]
 };
 return profiles[strategy]||profiles.balanced;
}
function providerName(p){return p==="workers"?"Cloudflare Workers AI":p==="openrouter"?"OpenRouter":p==="groq"?"Groq":"Gemini";}

async function openAI(provider,messages,env,maxTokens,temperature,deadline){
 const spec=ENDPOINTS[provider],keys=rotatedKeys(providerKeys(env,spec.key),spec.key);
 if(!keys.length)throw new Error(provider+" key missing");
 const headersBase={"Content-Type":"application/json"};
 if(provider==="openrouter"){headersBase["HTTP-Referer"]="https://brevimo.devs.li";headersBase["X-Title"]="BREVIMO";}
 let lastError;
 for(const key of keys){
  const headers={...headersBase,Authorization:"Bearer "+key};
  for(const model of [spec.model,...(spec.fallbackModels||[])]){
   try{
    const response=await timeoutFetch(spec.url,{method:"POST",headers,body:JSON.stringify({model,messages,max_tokens:maxTokens,temperature})},remainingMs(deadline,provider==="openrouter"?60000:PROVIDER_TIMEOUT_MS));
    const data=await response.json().catch(()=>({}));
    if(!response.ok){
     lastError=new Error(provider+" HTTP "+response.status+(retryAfter(response)!==null?" (retry after "+retryAfter(response)+"s)":""));
     if(response.status===401||response.status===403)break; // key-specific auth failure: try the next configured key
     if(response.status===429)throw lastError; // capacity is normally shared; let the global router fail over
     if([400,404,503].includes(response.status))continue;
     throw lastError;
    }
    const text=data.choices?.[0]?.message?.content;
    if(typeof text!=="string"||!text.trim())throw new Error(provider+" empty response");
    return {text:text.trim(),provider:providerName(provider),model:data.model||model};
   }catch(error){lastError=error;if(error?.name==="AbortError"||/HTTP 429/.test(error.message))throw error;}
  }
 }
 throw lastError||new Error(provider+" unavailable");
}
async function gemini(messages,env,maxTokens,temperature,deadline){
 const keys=rotatedKeys(providerKeys(env,"GEMINI_API_KEY"),"GEMINI_API_KEY");
 if(!keys.length)throw new Error("Gemini key missing");
 const payload=messagesForGemini(messages);let lastError;
 for(const key of keys){
  let authFailed=false;
  for(const model of GEMINI_MODELS){
   const response=await timeoutFetch("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent",{
    method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":key},
    body:JSON.stringify({...payload,generationConfig:{temperature,maxOutputTokens:maxTokens}})
   },remainingMs(deadline));
   const data=await response.json().catch(()=>({}));
   if(!response.ok){
    lastError=new Error("Gemini HTTP "+response.status+(retryAfter(response)!==null?" (retry after "+retryAfter(response)+"s)":""));
    if(response.status===401||response.status===403){authFailed=true;break;}
    if(response.status===429)throw lastError; // Gemini quotas are project-level, not per key
    continue;
   }
   const text=data.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("\n").trim();
   if(text)return {text,provider:"Gemini",model};
   lastError=new Error("Gemini empty response");
  }
  if(!authFailed&&lastError)break;
 }
 throw lastError||new Error("Gemini unavailable");
}
async function workersAI(messages,env,maxTokens,temperature,deadline){
 if(!env.AI?.run)throw new Error("Workers AI binding unavailable");
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),remainingMs(deadline));
 const aborted=new Promise((_,reject)=>controller.signal.addEventListener("abort",()=>reject(Object.assign(new Error("Workers AI timeout"),{name:"AbortError"})),{once:true}));
 try{
  const result=await Promise.race([env.AI.run(CF_MODEL,{messages,max_tokens:maxTokens,temperature},{rejectIfBusy:true}),aborted]);
  const text=result?.response||result?.result?.response||result?.output||"";
  if(typeof text!=="string"||!text.trim())throw new Error("Workers AI empty response");
  return {text:text.trim(),provider:"Cloudflare Workers AI",model:CF_MODEL};
 }finally{clearTimeout(timer);}
}
export async function routeChat(messages,env,options={}){
 const order=providerOrder(options.task||"creative",options.preferred||"auto",options.strategy||"balanced"),failures=[];
 const deadline=Date.now()+(Number.isFinite(options.timeoutMs)?Math.max(1000,options.timeoutMs):ROUTE_TIMEOUT_MS);
 for(const provider of order){
  if(Date.now()>=deadline)break;
  try{
   const maxTokens=options.maxTokens||2048,temperature=options.temperature??0.4;
   const result=provider==="workers"?await workersAI(messages,env,maxTokens,temperature,deadline):provider==="gemini"?await gemini(messages,env,maxTokens,temperature,deadline):await openAI(provider,messages,env,maxTokens,temperature,deadline);
   return {...result,fallback:failures.length>0,attempts:failures};
  }catch(error){failures.push(provider+":"+String(error?.message||"failed").slice(0,100));}
 }
 console.error("SIDECRAFT_AI_FAILOVER",failures.join(" | "));
 throw new Error("All free AI providers are temporarily unavailable. Please retry.");
}
function extractStreamText(provider,payload){
 if(Array.isArray(payload))payload=payload[0]||{};
 if(!payload||typeof payload!=="object")return typeof payload==="string"?payload:"";
 if(provider==="gemini")return payload.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("")||"";
 const delta=payload.choices?.[0]?.delta?.content??payload.choices?.[0]?.message?.content;
 if(typeof delta==="string")return delta;
 if(Array.isArray(delta))return delta.map(item=>item?.text||"").join("");
 return payload.response||payload.result?.response||payload.output||payload.text||"";
}
async function openProviderStream(provider,messages,env,maxTokens,temperature,signal){
 if(provider==="workers"){
  if(!env.AI?.run)throw new Error("Workers AI binding unavailable");
  const aborted=new Promise((_,reject)=>signal.addEventListener("abort",()=>reject(Object.assign(new Error("Workers AI timeout"),{name:"AbortError"})),{once:true}));
  const result=await Promise.race([env.AI.run(CF_MODEL,{messages,max_tokens:maxTokens,temperature,stream:true},{rejectIfBusy:true}),aborted]);
  if(result instanceof Response){if(!result.ok||!result.body)throw new Error("Workers AI stream unavailable");return {body:result.body,provider,model:CF_MODEL};}
  if(result&&typeof result.getReader==="function")return {body:result,provider,model:CF_MODEL};
  const body=result?.body||result?.stream;
  if(body&&typeof body.getReader==="function")return {body,provider,model:CF_MODEL};
  const text=result?.response||result?.result?.response||result?.output||"";
  if(typeof text==="string"&&text.trim())return {text,provider,model:CF_MODEL};
  throw new Error("Workers AI returned no stream");
 }
 let url,headers,payload;
 if(provider==="gemini"){
  const keys=rotatedKeys(providerKeys(env,"GEMINI_API_KEY"),"GEMINI_API_KEY");
  if(!keys.length)throw new Error("Gemini key missing");
  const model=GEMINI_MODELS[0],last=[];
  url="https://generativelanguage.googleapis.com/v1beta/models/"+model+":streamGenerateContent?alt=sse";
  payload={...messagesForGemini(messages),generationConfig:{temperature,maxOutputTokens:maxTokens}};
  for(const key of keys){
   headers={"Content-Type":"application/json","x-goog-api-key":key};
   const response=await fetch(url,{method:"POST",headers,body:JSON.stringify(payload),signal});
   if(response.ok&&response.body)return {body:response.body,provider,model};
   const data=await response.json().catch(()=>({}));
   const message="Gemini stream HTTP "+response.status+": "+String(data.error?.message||"unavailable").slice(0,120);
   if(response.status===401||response.status===403){last.push(message);continue;}
   throw new Error(message);
  }
  throw new Error(last.join("; ")||"Gemini stream unavailable");
 }
 const spec=ENDPOINTS[provider],keys=rotatedKeys(providerKeys(env,spec.key),spec.key);
 if(!keys.length)throw new Error(provider+" key missing");
 let lastError;
 for(const key of keys){
  headers={Authorization:"Bearer "+key,"Content-Type":"application/json"};
  if(provider==="openrouter"){headers["HTTP-Referer"]="https://brevimo.devs.li";headers["X-Title"]="BREVIMO";}
  for(const model of [spec.model,...(spec.fallbackModels||[])]){
   const response=await fetch(spec.url,{method:"POST",headers,body:JSON.stringify({model,messages,max_tokens:maxTokens,temperature,stream:true}),signal});
   if(response.ok&&response.body)return {body:response.body,provider,model};
   const data=await response.json().catch(()=>({}));
   lastError=new Error(provider+" stream HTTP "+response.status+": "+String(data.error?.message||"unavailable").slice(0,120));
   if(response.status===401||response.status===403)break;
   if(response.status===429)throw lastError;
   if(![400,404,503].includes(response.status))throw lastError;
  }
 }
 throw lastError||new Error(provider+" stream unavailable");
}
async function consumeProviderStream(body,provider,onText,signal){
 if(!body||typeof body.getReader!=="function")throw new Error("Provider returned an unreadable stream");
 const reader=body.getReader(),decoder=new TextDecoder();let buffer="",emitted=0,abortHandler=null;
 const aborted=new Promise((_,reject)=>{
  abortHandler=()=>reject(Object.assign(new Error("Provider stream timed out"),{name:"AbortError"}));
  if(signal?.aborted)abortHandler();
  else signal?.addEventListener("abort",abortHandler,{once:true});
 });
 const processLine=line=>{
  line=line.trim();if(!line||line.startsWith(":")||line.startsWith("event:")||line.startsWith("id:"))return;
  if(line.startsWith("data:"))line=line.slice(5).trim();if(!line||line==="[DONE]")return;
  let payload;try{payload=JSON.parse(line);}catch{payload=line;}
  const text=typeof payload==="string"?payload:extractStreamText(provider,payload);
  if(typeof text==="string"&&text.length){emitted+=text.length;onText(text);}
 };
 try{
  while(true){
   const part=await Promise.race([reader.read(),aborted]);
   if(part.done)break;
   buffer+=decoder.decode(part.value,{stream:true});
   let pos;
   while((pos=buffer.indexOf("\n"))>=0){processLine(buffer.slice(0,pos));buffer=buffer.slice(pos+1);}
  }
  buffer+=decoder.decode();if(buffer.trim())processLine(buffer);
 }finally{
  if(signal&&abortHandler)signal.removeEventListener("abort",abortHandler);
  if(signal?.aborted){try{await reader.cancel();}catch(_){}}
  try{reader.releaseLock();}catch(_){}
 }
 if(!emitted)throw new Error("Provider returned an empty stream");
}

export function createRoutedChatStream(messages,env,options={}){
 const encoder=new TextEncoder(),order=providerOrder(options.task||"chat",options.preferred||"auto",options.strategy||"balanced");
 const deadline=Date.now()+(Number.isFinite(options.timeoutMs)?Math.max(1000,options.timeoutMs):ROUTE_TIMEOUT_MS);
 let canceled=false,activeController=null;
 const send=(controller,event,payload)=>{if(canceled)return;try{controller.enqueue(encoder.encode("event: "+event+"\ndata: "+JSON.stringify(payload)+"\n\n"));}catch(_){}};
 return new ReadableStream({
  start(controller){
   (async()=>{
    const failures=[];
    for(const provider of order){
     if(canceled)return;if(Date.now()>=deadline)break;
     activeController=new AbortController();
     const providerTimer=setTimeout(()=>activeController?.abort(),Math.max(1000,Math.min(PROVIDER_TIMEOUT_MS,deadline-Date.now())));
     let emitted=0;
     try{
      send(controller,"status",{message:"Connecting to "+providerName(provider)+"…"});
      const opened=await openProviderStream(provider,messages,env,options.maxTokens||3072,options.temperature??0.7,activeController.signal);
      send(controller,"meta",{provider:providerName(provider),model:opened.model});
      if(opened.text){emitted=opened.text.length;send(controller,"delta",{text:opened.text});}
      else await consumeProviderStream(opened.body,provider,chunk=>{emitted+=chunk.length;send(controller,"delta",{text:chunk});},activeController.signal);
      send(controller,"done",{provider:providerName(provider),model:opened.model,fallback:failures.length>0,attempts:failures});
      if(!canceled)controller.close();return;
     }catch(error){
      activeController?.abort();
      failures.push(provider+":"+String(error?.message||"failed").slice(0,100));
      if(emitted>0)send(controller,"reset",{message:"Switching to a backup free AI engine…"});
     }finally{clearTimeout(providerTimer);activeController=null;}
    }
    send(controller,"error",{error:"All free AI providers are temporarily unavailable. Please retry.",attempts:failures});
    if(!canceled)controller.close();
   })().catch(error=>{send(controller,"error",{error:String(error?.message||"AI stream failed")});if(!canceled)controller.close();});
  },
  cancel(){canceled=true;activeController?.abort();}
 });
}
