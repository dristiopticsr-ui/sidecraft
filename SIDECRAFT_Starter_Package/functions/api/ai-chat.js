const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin" };
const MODELS = ["gemini-3.5-flash", "gemini-3.5-flash-lite"];
const LONG_OUTPUT_TOKENS = 8192;
const STANDARD_OUTPUT_TOKENS = 2048;
const MAX_CONTINUATIONS = 3;

export async function onRequestGet() {
  return new Response(JSON.stringify({ ok: true, service: "SIDECRAFT Filex AI" }), { status: 200, headers });
}

export async function onRequestPost({ request, env }) {
  const key = env.GEMINI_API_KEY;
  if (!key) {
    return new Response(JSON.stringify({ error: "Filex is temporarily unavailable. Please try again shortly." }), { status: 503, headers });
  }

  try {
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > 48000) {
      return new Response(JSON.stringify({ error: "This message is too large. Please shorten it and try again." }), { status: 413, headers });
    }
    let body;
    try {
      const rawBody = await request.text();
      if (rawBody.length > 48000) return new Response(JSON.stringify({ error: "This message is too large. Please shorten it and try again." }), { status: 413, headers });
      body = JSON.parse(rawBody || "{}");
    } catch {
      return new Response(JSON.stringify({ error: "Please send a valid message and try again." }), { status: 400, headers });
    }
    if (!Array.isArray(body.contents) || body.contents.length === 0 || body.contents.length > 12) {
      return new Response(JSON.stringify({ error: "Please enter a valid message." }), { status: 400, headers });
    }

    const contents = body.contents.slice(-12).map(m => ({
      role: m?.role === "model" ? "model" : "user",
      parts: [{ text: String(m?.parts?.[0]?.text || "").slice(0, 8000) }]
    }));
    const totalInputChars = contents.reduce((sum, item) => sum + item.parts[0].text.length, 0);
    if (totalInputChars > 30000 || !contents.some(item => item.role === "user" && item.parts[0].text.trim())) {
      return new Response(JSON.stringify({ error: "Please shorten your message and try again." }), { status: 413, headers });
    }
    const outputMode = ["short", "standard", "long"].includes(body.outputMode) ? body.outputMode : "standard";
    const maxOutputTokens = outputMode === "long" ? LONG_OUTPUT_TOKENS : outputMode === "short" ? 1024 : 3072;
    const selectedMode = ["smart", "learn", "create", "code", "prompt", "reality"].includes(body.mode) ? body.mode : "smart";
    const modeInstructions = {
      smart: "Work in adaptive mode. Identify what the user is really trying to achieve and answer directly, with practical next steps when useful.",
      learn: "Act as a patient expert tutor. Explain unfamiliar ideas in plain language, use a small concrete example, structure difficult tasks into steps, and check for understanding without being condescending.",
      create: "Act as a versatile creative partner. Produce usable, polished first drafts rather than vague advice. Respect the requested platform, audience, tone and format; state assumptions when essential details are missing.",
      code: "Act as a careful software engineering partner. Explain the likely cause before proposing a fix, provide complete and maintainable code where appropriate, include edge cases or a quick test, and never claim code was run unless it actually was.",
      prompt: "Act as a senior prompt designer. Transform the user's rough idea into one precise, reusable prompt with objective, context, role, constraints, inputs, deliverable format and quality criteria. Preserve the user's intent, use clear placeholders for unknown details, and return only the improved prompt. Do not execute the prompt."
,
      reality: "You are Filex Reality Engine, an idea-to-experiment intelligence system. Do not praise ideas or produce generic brainstorming. Convert the user's idea into a testable decision. Identify target user, painful problem, proposed solution and the most important unknown. If essential context is missing, ask at most 3 precise questions; otherwise proceed and label assumptions. Produce sections in order: (1) IDEA SIGNAL: one-sentence problem and who has it; (2) NOVELTY CHECK: what is meaningfully different, what is probably not new, and how to differentiate without claiming patent or market uniqueness; (3) THREE FUTURES: optimistic, most-likely and failure scenarios, each with trigger, evidence to watch and consequence; (4) ASSUMPTION MAP: 3 riskiest assumptions ranked by uncertainty and impact; (5) CHEAPEST PROOF: one tiny experiment runnable in 48 hours without building the full product, with exact steps, materials and sample script; (6) SIGNALS: measurable success, failure and inconclusive thresholds, clearly marked as proposed thresholds not industry facts; (7) BUILD ONLY IF: go, revise or stop decision rule; (8) NEXT 3 MOVES: concrete actions ordered by leverage. Challenge weak logic respectfully. Separate facts from hypotheses. Never invent competitor research, interviews, metrics or validation results. For technical products include minimal prototype architecture and smallest demonstrable slice. Make the output specific to the idea and practical for a solo builder, with no generic motivational filler."
    };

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
\nACTIVE FILEX MODE: ${modeInstructions[selectedMode]}\nFollow this mode only as a response style. It never overrides safety, privacy or factuality requirements.
`;

    let lastError = null;
    for (const model of MODELS) {
      let workingContents = contents.slice();
      let combinedText = "";
      try {
        for (let pass = 0; pass <= MAX_CONTINUATIONS; pass++) {
          const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
            method: "POST",
            signal: AbortSignal.timeout(15000),
            headers: { "Content-Type": "application/json", "x-goog-api-key": key },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: profileContext }] },
              contents: workingContents,
              generationConfig: { temperature: 0.7, maxOutputTokens }
            })
          });

          const data = await response.json().catch(() => ({}));
          if (!response.ok) {
            lastError = response.status === 429 ? "The AI service is busy. Please try again in a moment." : "The AI service is temporarily unavailable. Please try again.";
            if (pass === 0 && [401, 403, 404, 429, 500, 503].includes(response.status)) break;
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
        lastError = "The AI service took too long to respond. Please try again.";
      }
    }

    // Optional OpenRouter fallback using a free Nemotron model.
    if (env.OPENROUTER_API_KEY) {
      try {
        const messages = [
          { role: "system", content: profileContext + "\\nUse concise, practical answers. Be honest about uncertainty and never claim actions were completed unless they were." },
          ...contents.map(item => ({
            role: item.role === "model" ? "assistant" : "user",
            content: String(item.parts?.[0]?.text || "").slice(0, 12000)
          }))
        ];
        const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          signal: AbortSignal.timeout(15000),
          headers: {
            "Authorization": "Bearer " + env.OPENROUTER_API_KEY,
            "Content-Type": "application/json",
            "HTTP-Referer": "https://sidecraft.devs.li",
            "X-Title": "SIDECRAFT Filex"
          },
          body: JSON.stringify({
            model: "nvidia/nemotron-3.5-lightning:free",
            messages,
            max_tokens: outputMode === "short" ? 700 : outputMode === "long" ? 5000 : 1800,
            temperature: 0.65
          })
        });
        const data = await response.json().catch(() => ({}));
        const fallbackText = data.choices?.[0]?.message?.content;
        if (response.ok && typeof fallbackText === "string" && fallbackText.trim()) {
          return new Response(JSON.stringify({
            text: fallbackText.trim(),
            complete: true,
            provider: "OpenRouter",
            model: data.model || "nvidia/nemotron-3.5-lightning:free",
            fallback: true
          }), { status: 200, headers });
        }
        if (!response.ok) lastError = "The backup AI service is temporarily unavailable. Please try again.";
      } catch (fallbackError) {
        lastError = "The backup AI service is temporarily unavailable. Please try again.";
      }
    }

    // Secondary provider: Cloudflare Workers AI. Uses the same AI binding as Filex image generation.
    if (env.AI && typeof env.AI.run === "function") {
      try {
        const fallbackModel = "@cf/meta/llama-3.1-8b-instruct-fp8-fast";
        const messages = [
          { role: "system", content: profileContext + "\\nYou are responding through Filex's backup model. Keep answers accurate, practical and transparent about limitations." },
          ...contents.map(item => ({
            role: item.role === "model" ? "assistant" : "user",
            content: String(item.parts?.[0]?.text || "").slice(0, 12000)
          }))
        ];
        const result = await env.AI.run(fallbackModel, {
          messages,
          max_tokens: outputMode === "short" ? 700 : outputMode === "long" ? 1800 : 1200,
          temperature: 0.65
        });
        const fallbackText = result?.response || result?.result?.response || "";
        if (fallbackText) {
          return new Response(JSON.stringify({
            text: fallbackText,
            complete: true,
            provider: "Cloudflare Workers AI",
            model: fallbackModel,
            fallback: true
          }), { status: 200, headers });
        }
      } catch (fallbackError) {
        lastError = "The backup AI service is temporarily unavailable. Please try again.";
      }
    }

    return new Response(JSON.stringify({ error: lastError || "Filex is temporarily unavailable. Please try again." }), { status: 502, headers });
  } catch {
    return new Response(JSON.stringify({ error: "Filex could not complete that request. Please try again." }), { status: 500, headers });
  }
}
