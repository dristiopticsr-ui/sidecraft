const headers = {"Content-Type":"application/json","Cache-Control":"no-store"};
export default async (req) => {
  if (req.method !== "POST") return new Response(JSON.stringify({error:"Method not allowed"}),{status:405,headers});
  const key = process.env.GEMINI_API_KEY;
  if (!key) return new Response(JSON.stringify({error:"AI is not configured yet. The site owner must add GEMINI_API_KEY in Netlify environment variables."}),{status:503,headers});
  try {
    const body = await req.json();
    if (!Array.isArray(body.contents) || body.contents.length === 0) return new Response(JSON.stringify({error:"Please enter a message."}),{status:400,headers});
    const contents = body.contents.slice(-12).map(m=>({role:m.role==="model"?"model":"user",parts:[{text:String(m.parts?.[0]?.text||"").slice(0,4000)}]}));
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key="+encodeURIComponent(key),{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({systemInstruction:{parts:[{text:"You are Filex, the helpful assistant inside SIDECRAFT. Be clear, safe, practical and honest. If unsure, say so. Do not claim to perform actions you cannot perform."}]},contents,generationConfig:{temperature:0.7,maxOutputTokens:900}})
    });
    const data=await response.json();
    if(!response.ok) return new Response(JSON.stringify({error:data.error?.message||"The AI provider returned an error."}),{status:502,headers});
    const text=data.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("\n")||"No response was returned.";
    return new Response(JSON.stringify({text}),{status:200,headers});
  } catch(e) { return new Response(JSON.stringify({error:"Unable to process this request. Please try again."}),{status:500,headers}); }
};