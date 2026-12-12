const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
const MODELS = ["gemini-3.5-flash", "gemini-3.5-flash-lite"];

export async function onRequestGet() {\n  return new Response(JSON.stringify({ ok: true, service: "SIDECRAFT Filex API", route: "/api/ai-chat" }), { status: 200, headers });\n}\n\nexport async function onRequestPost({ request, env }) {
  const key = env.GEMINI_API_KEY;
  if (!key) {
    return new Response(JSON.stringify({ error: "AI is not configured yet. The site owner must add GEMINI_API_KEY as a Cloudflare Pages secret." }), { status: 503, headers });
  }
  try {
    const body = await request.json();
    if (!Array.isArray(body.contents) || body.contents.length === 0) {
      return new Response(JSON.stringify({ error: "Please enter a message." }), { status: 400, headers });
    }
    const contents = body.contents.slice(-12).map(m => ({
      role: m.role === "model" ? "model" : "user",
      parts: [{ text: String(m.parts?.[0]?.text || "").slice(0, 4000) }]
    }));
    const profileContext = `
You are Filex, the helpful AI assistant inside SIDECRAFT.
The site creator is Paras Dhamanse. Use the following profile when Paras asks about himself, his portfolio, goals or projects:
- Paras is a student and an independent learner exploring technology.
- He is interested in computers, smartphones, apps, AI tools, prompt design and building websites.
- He is learning web development, including HTML, CSS, JavaScript, GitHub, Netlify and Supabase.
- He created SIDECRAFT as a personal digital studio to publish useful browser tools, AI experiments and projects.
- His current SIDECRAFT work includes a personal portfolio, browser toolkit and Filex AI assistant.
- He values practical, beginner-friendly explanations and clear step-by-step help.
- He is interested in improving his skills, creating useful digital products and building a future in technology.
When asked "Tell me about Paras" or similar, give a warm, accurate summary based only on these facts. Do not invent awards, qualifications, professional experience, completed skills or achievements. Distinguish skills he is learning from professional expertise. Do not reveal private admin notes, credentials, private messages or database information. Do not infer or mention sensitive personal details. If asked about information not listed here, say you do not know yet and invite Paras to tell you.
Be clear, safe, practical and honest. If unsure, say so. Never claim to perform actions you cannot perform.
`;
    const payload = JSON.stringify({
      systemInstruction: { parts: [{ text: profileContext }] },
      contents,
      generationConfig: { temperature: 0.7, maxOutputTokens: 900 }
    });
    let response, data;
    for (const model of MODELS) {
      response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: payload
      });
      data = await response.json().catch(() => ({}));
      if (response.ok || ![404, 429, 500, 503].includes(response.status)) break;
    }
    if (!response.ok) {
      return new Response(JSON.stringify({ error: data.error?.message || "The AI provider returned an error." }), { status: 502, headers });
    }
    const answer = data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("\n") || "No response was returned.";
    return new Response(JSON.stringify({ text: answer }), { status: 200, headers });
  } catch {
    return new Response(JSON.stringify({ error: "Unable to process this request. Please try again." }), { status: 500, headers });
  }
}
