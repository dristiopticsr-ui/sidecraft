import { routeChat } from "../_shared/router.js";
const HEADERS={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:HEADERS});}
export async function onRequestPost({request,env}){
 if(!request.headers.get("content-type")?.includes("application/json"))return json({error:"Send a JSON request."},415);
 let body;try{body=await request.json();}catch{return json({error:"Invalid prompt request."},400);}
 const prompt=String(body.prompt||"").trim();
 if(prompt.length<8)return json({error:"Enter a more detailed image idea first."},400);
 if(prompt.length>1200)return json({error:"Keep the original image idea under 1,200 characters."},400);
 const messages=[
  {role:"system",content:"You are a professional commercial image-prompt engineer. Rewrite the user's image idea into one production-ready prompt. Preserve the exact subject and intent. Add concrete visual detail only where helpful: composition, lens/camera perspective, lighting, materials, color palette, environment, depth, realism, and negative constraints against artifacts. Do not add text, logos, signatures, watermarks, extra objects, or unrelated styling unless requested. Never claim the prompt guarantees exact text rendering. Return only the final image prompt, no headings, no explanation, no quotes."},
  {role:"user",content:prompt}
 ];
 try{
  const result=await routeChat(messages,env,{preferred:"auto",task:"creative",maxTokens:700,temperature:0.55});
  return json({prompt:result.text,provider:result.provider,model:result.model});
 }catch{return json({error:"Prompt enhancement is temporarily unavailable. You can still generate an image with your original prompt."},503);}
}
