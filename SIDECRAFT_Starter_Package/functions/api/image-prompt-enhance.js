import {routeChat} from "../_shared/router.js";
import {cleanText,rateLimit} from "../_shared/ai.js";

const HEADERS={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:HEADERS});}

export async function onRequestPost({request,env}){
  if(!request.headers.get("content-type")?.includes("application/json"))return json({error:"Send a JSON request."},415);
  let body;
  try{body=await request.json();}catch{return json({error:"Invalid prompt request."},400);}
  const prompt=cleanText(body.prompt,1200);
  if(prompt.length<8)return json({error:"Enter a more detailed image idea first."},400);
  if(String(body.prompt||"").length>1200)return json({error:"Keep the original image idea under 1,200 characters."},400);
  if(!await rateLimit(request,env,"prompt-enhance"))return json({error:"You've reached today's free prompt-enhancement limit. Please try again tomorrow."},429);
  const messages=[
    {role:"system",content:"You are a professional commercial image-prompt engineer. Rewrite the user's image idea into one production-ready prompt. Preserve the exact subject and intent. Add useful visual specifics such as framing, camera perspective, lighting, materials, color palette, environment, depth and realism. Do not add text, logos, signatures, watermarks, extra objects or unrelated styling unless requested. Never claim exact text rendering is guaranteed. Return only the final image prompt, with no heading, explanation or quotation marks."},
    {role:"user",content:prompt}
  ];
  try{
    const result=await routeChat(messages,env,{preferred:"auto",task:"prompt",maxTokens:900,temperature:0.55,timeoutMs:55000});
    return json({prompt:result.text,provider:result.provider,model:result.model,fallback:result.fallback});
  }catch(error){
    console.error("SIDECRAFT_PROMPT_ENHANCE_FAIL",String(error?.message||"unavailable").slice(0,160));
    return json({error:"Prompt enhancement is temporarily unavailable. Your original prompt is still ready to use."},503);
  }
}
