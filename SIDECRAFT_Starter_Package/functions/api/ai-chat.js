const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
const MODELS = ["gemini-3.5-flash", "gemini-3.5-flash-lite"];
const LONG_OUTPUT_TOKENS = 8192;
const STANDARD_OUTPUT_TOKENS = 2048;
const MAX_CONTINUATIONS = 3;

export async function onRequestGet() {
  return new Response(JSON.stringify({ ok: true, service: "SIDECRAFT Filex API", route: "/api/ai-chat" }), { status: 200, headers });
}

export async function onRequestPost({ request, env }) {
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
    const isLongOutput = body.outputMode === "long";
    const maxOutputTokens = isLongOutput ? LONG_OUTPUT_TOKENS : STANDARD_OUTPUT_TOKENS;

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

    let lastError = null;
    for (const model of MODELS) {
      let workingContents = contents.slice();
      let combinedText = "";
      try {
        for (let pass = 0; pass <= MAX_CONTINUATIONS; pass++) {
          const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": key },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: profileContext }] },
              contents: workingContents,
              generationConfig: { temperature: 0.7, maxOutputTokens }
            })
          });

          const data = await response.json().catch(() => ({}));
          if (!response.ok) {
            lastError = data.error?.message || "The AI provider returned an error.";
            if (pass === 0 && [404, 429, 500, 503].includes(response.status)) break;
            return new Response(JSON.stringify({ error: lastError }), { status: 502, headers });
          }

          const candidate = data.candidates?.[0];
          const chunk = candidate?.content?.parts?.map(part => part.text || "").join("\n").trim();
          if (!chunk) {
            const reason = candidate?.finishReason;
            return new Response(JSON.stringify({ error: reason === "SAFETY" ? "The AI provider could not complete this request because of its safety filters. Please revise the input." : "Filex returned an empty response. Please try again." }), { status: 502, headers });
          }

          combinedText += (combinedText ? "\n" : "") + chunk;
          if (candidate.finishReason !== "MAX_TOKENS") {
            return new Response(JSON.stringify({ text: combinedText, complete: true }), { status: 200, headers });
          }

          if (pass === MAX_CONTINUATIONS) {
            return new Response(JSON.stringify({ error: "This result is too long to complete in one response. Please shorten the brief slightly and try again; no partial prompt was shown as complete." }), { status: 502, headers });
          }

          workingContents = [
            ...workingContents,
            { role: "model", parts: [{ text: chunk }] },
            { role: "user", parts: [{ text: "Continue the same response exactly where you stopped. Do not repeat previous text, do not summarize, and finish every remaining section. Keep the same structure and quality." }] }
          ];
        }
      } catch (error) {
        lastError = error?.message || "Unable to reach the AI provider.";
      }
    }

    return new Response(JSON.stringify({ error: lastError || "The AI provider is temporarily unavailable. Please try again." }), { status: 502, headers });
  } catch {
    return new Response(JSON.stringify({ error: "Unable to process this request. Please try again." }), { status: 500, headers });
  }
}
