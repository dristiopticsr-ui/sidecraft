import { routeChat } from "../_shared/router.js";
const HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" };
const CATALOG = {
  "qr-code-generator": { path: "/creative-tools#qrText", fields: ["qrText"], run: "qrMake", title: "QR Code Generator" },
  "gst-calculator": { path: "/creative-tools#gstAmount", fields: ["gstAmount","gstRate","gstType"], run: "gstCalc", title: "GST Calculator" },
  "emi-calculator": { path: "/creative-tools#emiPrincipal", fields: ["emiPrincipal","emiRate","emiMonths"], run: "emiCalc", title: "Loan EMI Calculator" },
  "json-formatter": { path: "/creative-tools#jsonInput", fields: ["jsonInput"], run: "jsonPretty", title: "JSON Formatter & Validator" },
  "base64": { path: "/creative-tools#b64Input", fields: ["b64Input"], run: "b64Encode", title: "Base64 Encoder" },
  "text-case": { path: "/creative-tools#caseInput", fields: ["caseInput"], run: "caseOut", title: "Text Case Converter" },
  "word-counter": { path: "/creative-tools#countInput", fields: ["countInput"], run: null, title: "Word & Character Counter" },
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
  "filex-ai": { path: "/ai", fields: ["prompt"], run: null, title: "Filex AI" },
  "xray": { path: "/xray", fields: ["text"], run: null, title: "Brevimo X-Ray" },
  "smart-compare": { path: "/compare", fields: ["options","budget","priority"], run: null, title: "Smart Compare AI" },
  "photo-to-excel": { path: "/tools/photo-to-excel", fields: ["image"], run: null, title: "Photo-to-Excel" },
  "passport-photo": { path: "/tools/passport-photo", fields: [], run: null, title: "Passport Photo Maker" },
  "pdf-toolkit": { path: "/tools/pdf-toolkit", fields: [], run: null, title: "Private PDF Toolkit" },
  "upi-qr": { path: "/tools/upi-qr-poster", fields: ["upiId","shopName"], run: null, title: "UPI QR Poster Maker" },
  "subtitles": { path: "/subtitles", fields: [], run: null, title: "Audio/Video Subtitles" },
  "background-remover": { path: "/bg-remover", fields: [], run: null, title: "HD Background Remover" },
  "resume-builder": { path: "/resume-builder", fields: [], run: null, title: "Resume & Bio-Data Builder" },
  "creator-frame": { path: "/creator-frame", fields: [], run: null, title: "Thumbnail & Mockup Studio" },
  "paper-ai": { path: "/paper-ai", fields: ["promptInput"], run: "sendBtn", title: "Paper AI" }
};
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:HEADERS});}
export async function onRequestGet({env}){
  return json({ok:true,service:"BREVIMO Autopilot",groqConfigured:Boolean(env.GROQ_API_KEY),geminiConfigured:Boolean(env.GEMINI_API_KEY),openRouterConfigured:Boolean(env.OPENROUTER_API_KEY),workersAiConfigured:Boolean(env.AI?.run)});
}
export async function onRequestPost({request,env}){
  if(request.method!=="POST")return json({error:"Method not allowed"},405);
  if(!await rateLimit(request,env))return json({error:"Autopilot daily limit reached. Try again tomorrow."},429);
  let timedOut=false;const timer=setTimeout(()=>{timedOut=true;},90000);
  try{
    const body=await request.json();
    const task=String(body.task||"").trim().slice(0,5000);
    const language=["mr-IN","hi-IN","en-IN"].includes(body.language)?body.language:"en-IN";
    if(task.length<2)return json({error:"Tell Autopilot what you want to do."},400);
    const catalogText=Object.entries(CATALOG).map(([id,t])=>({tool_id:id,tool_path:t.path,tool_name:t.title,allowed_field_ids:t.fields,run_button_id:t.run}));
    const prompt="User task: "+task+"\nPreferred reply language: "+language+"\nAvailable tools (the only permitted choices): "+JSON.stringify(catalogText)+"\nReturn one JSON object with exactly these keys: tool_path (exact catalog path), tool_id (exact catalog id), fields (object whose keys are only allowed_field_ids for the chosen tool; values are strings), auto_run (boolean true), assistant_message (brief helpful response in requested language). If the user asks for a tool not in catalog, choose filex-ai and fields.prompt=their original task. Do not execute code, reveal secrets, or claim completion. Do not add markdown.";
    let parsed=null,provider="";const providerErrors=[];
    const routed=await routeChat([
      {role:"system",content:"You are BREVIMO Autopilot. Return only valid JSON. Never invent tools, fields, routes, or actions. Select exactly one tool from the provided catalog. For website building, website audits, site repairs, browser operation, repository or codebase tasks, prefer brevimo-agent. Use Filex AI for general questions or tasks that do not need a specialised tool. Fill only fields allowed for the selected tool. If no specialised tool fits, select filex-ai."},
      {role:"user",content:prompt}
    ],env,{task:"autopilot",strategy:"quality",maxTokens:1200,temperature:0.1,timeoutMs:28000});
    parsed=parseJson(routed.text);provider=routed.provider;
    if(!parsed)return json({error:"Autopilot is temporarily unavailable. Please try again.",diagnostics:providerErrors},502);
    let toolId=String(parsed.tool_id||"filex-ai");
    const embeddedUrl=task.match(/https?:\/\/[^\s<>"']+/i)?.[0]?.replace(/[),.;!?]+$/,"")||"";
    const qrIntent=/\b(qr|quick\s*response|scan(?:nable)?)\b/i.test(task);
    if(qrIntent)toolId="qr-code-generator";
    const tool=CATALOG[toolId]||CATALOG["filex-ai"];
    const fields={};
    if(parsed.fields&&typeof parsed.fields==="object"&&!Array.isArray(parsed.fields)){
      for(const key of tool.fields){if(parsed.fields[key]!==undefined)fields[key]=String(parsed.fields[key]).slice(0,5000);}
    }
    if(toolId==="qr-code-generator"&&!fields.qrText){
      if(embeddedUrl)fields.qrText=embeddedUrl;
      else {
        const quoted=task.match(/["“”']([^"“”']{1,1000})["“”']/);
        const labelled=task.match(/(?:text|content|message|data)\s*[:=]\s*(.+)$/i);
        let payload=quoted?.[1]||labelled?.[1]||"";
        if(!payload) payload=task.replace(/\b(?:please|make|create|generate|build|a|an|the|qr|quick\s*response|code|for|from|using|with|this|text|link|url)\b/gi," ").replace(/[“”"']/g," ").replace(/\s+/g," ").trim();
        if(payload)fields.qrText=payload.slice(0,2000);
      }
    }
    if(toolId==="filex-ai"&&!fields.prompt)fields.prompt=task;
    const asksForAnAnswer=toolId==="filex-ai"&&(
      /[?？]/.test(task)||
      /^(?:who|what|why|how|when|where|which|is|are|am|can|could|should|do|does|did|will|would|मला\s+सांग|सांग|काय|का|कसे|कसा|कधी|कुठे|कोण|किती|क्या|क्यों|कैसे|कब|कहाँ|कौन|कितना)(?:\b|\s|$)/iu.test(task.trim())
    );
    if(asksForAnAnswer){
      const answer=await routeChat([
        {role:"system",content:"You are BREVIMO Autopilot. Answer the user's question directly and accurately in the user's language. Keep the response concise but useful. Do not mention tools, do not redirect the user, do not claim to perform actions, and do not output JSON or markdown fences."},
        {role:"user",content:task}
      ],env,{task:"autopilot-answer",strategy:"quality",maxTokens:800,temperature:0.35,timeoutMs:22000});
      return json({tool_id:"direct-answer",direct_answer:String(answer.text||"").slice(0,5000),assistant_message:"Here’s the answer.",provider:answer.provider});
    }
    if(toolId==="gst-calculator"){
      const type=String(fields.gstType||"exclusive").toLowerCase();
      fields.gstType=/inclusive|included|with\s*gst/.test(type)?"inclusive":"exclusive";
    }
    const requiredFields={
      "qr-code-generator":["qrText"],"gst-calculator":["gstAmount","gstRate"],
      "emi-calculator":["emiPrincipal","emiRate","emiMonths"],"json-formatter":["jsonInput"],
      "base64":["b64Input"],"text-case":["caseInput"],"word-counter":["countInput"],
      "utm-builder":["utmUrl","utmSource","utmMedium","utmCampaign"],
      "password-generator":["pwLen","pwStyle"],"uuid-generator":["uuidCount"],
      "image-studio":["imagePrompt"],"creator-studio":["idea"],"creator-caption":["idea"],
      "creator-script":["idea"],"creator-hooks":["idea"],"creator-title":["idea"],
      "creator-product":["idea"],"creator-bio":["idea"],"flow-studio":["flow-input"],
      "unmess-ai":["unmess-input"],"paper-ai":["promptInput"]
    };
    const required=requiredFields[toolId]||[];
    const isPlaceholder=value=>!String(value??"").trim()||/^(?:enter|type|write|paste|add|your|example|select|choose|insert|provide)\b/i.test(String(value).trim());
    const autoRun=required.length>0&&required.every(key=>!isPlaceholder(fields[key]));
    return json({tool_path:tool.path,tool_id:toolId,fields,auto_run:autoRun,assistant_message:String(parsed.assistant_message||"I’ve prepared the right BREVIMO tool for this task.").slice(0,500),provider});
  }catch(error){
    const timedOutNow=timedOut||error?.name==="AbortError";
    return json({error:timedOutNow?"Autopilot took too long. Please try again.":"Autopilot is temporarily unavailable. Please try again.",diagnostic:String(error?.message||"request failed").slice(0,180)},timedOutNow?504:502);
  }finally{clearTimeout(timer);}
}
