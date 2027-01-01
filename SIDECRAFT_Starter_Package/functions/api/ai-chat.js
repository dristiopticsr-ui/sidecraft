import { routeChat, createRoutedChatStream, getProviderKeyCounts } from "../_shared/router.js";
import { rateLimit } from "../_shared/ai.js";
const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
const LONG_OUTPUT_TOKENS = 8192;
const STANDARD_OUTPUT_TOKENS = 2048;
const MAX_CONTINUATIONS = 3;

export async function onRequestGet({ env }) {
  return new Response(JSON.stringify({
    ok: true,
    service: "BREVIMO Filex API",
    route: "/api/ai-chat",
    geminiKeyConfigured: Boolean(env.GEMINI_API_KEY),
    groqKeyConfigured: Boolean(env.GROQ_API_KEY),
    openRouterKeyConfigured: Boolean(env.OPENROUTER_API_KEY),
    cloudflareWorkersAiBinding: Boolean(env.AI && typeof env.AI.run === "function"),
    providerKeyCounts: getProviderKeyCounts(env)
  }), { status: 200, headers });
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
    if (!Array.isArray(body.contents) || body.contents.length === 0) {
      return new Response(JSON.stringify({ error: "Please enter a message." }), { status: 400, headers });
    }
    if (!await rateLimit(request, env, "filex")) {
      return new Response(JSON.stringify({ error: "You've reached the daily Filex AI limit (20 messages). Please try again tomorrow." }), {
        status: 429, headers: { ...headers, "Retry-After": "86400" }
      });
    }

    const contents = body.contents.slice(-12).map(m => ({
      role: m.role === "model" ? "model" : "user",
      parts: [{ text: String(m.parts?.[0]?.text || "").slice(0, 18000) }]
    }));
    const outputMode = ["short", "standard", "long"].includes(body.outputMode) ? body.outputMode : "standard";
    const selectedMode = ["smart", "learn", "create", "code", "prompt", "reality", "make", "voice"].includes(body.mode) ? body.mode : "smart";
    const maxOutputTokens = selectedMode === "voice" ? 320 :
      outputMode === "long" ? LONG_OUTPUT_TOKENS : outputMode === "short" ? 1024 : 3072;
    const modeInstructions = {
      smart: "Work in adaptive mode. Identify what the user is really trying to achieve and answer directly, with practical next steps when useful.",
      voice: "You are Filex in a spoken conversation. Reply naturally in the requested language, normally in 1–3 concise sentences and under 60 words. Answer directly; do not add headings, markdown tables, long preambles or lists unless the user specifically asks. Keep enough context to be useful, but optimise for a fast spoken response.",
      learn: "Act as a patient expert tutor. Explain unfamiliar ideas in plain language, use a small concrete example, structure difficult tasks into steps, and check for understanding without being condescending.",
      create: "Act as a versatile creative partner. Produce usable, polished first drafts rather than vague advice. Respect the requested platform, audience, tone and format; state assumptions when essential details are missing.",
      code: "Act as a careful software engineering partner. Explain the likely cause before proposing a fix, provide complete and maintainable code where appropriate, include edge cases or a quick test, and never claim code was run unless it actually was.",
      make: "You are BREVIMO MAKE, a single-page mini-app generator. The user asks for a working app, not an explanation. Return only one complete, self-contained HTML5 document. Use inline HTML, CSS and vanilla JavaScript; no external dependencies, network calls, APIs, authentication, analytics, tracking or ads. Make every control functional, validate inputs, include sensible empty states and clear reset/export actions. Use accessible, mobile-first design and match Marathi/Hindi/English prompt language. Use INR by default for Indian money tools. Do not provide professional legal, medical, investment or tax advice. Never invent working integrations. Keep code compact and mentally check logic before returning.",
      prompt: "Act as a senior prompt designer. Transform the user's rough idea into one precise, reusable prompt with objective, context, role, constraints, inputs, deliverable format and quality criteria. Preserve the user's intent, use clear placeholders for unknown details, and return only the improved prompt. Do not execute the prompt."
,
      reality: "You are Filex Reality Engine, an idea-to-experiment intelligence system. Do not praise ideas or produce generic brainstorming. Convert the user's idea into a testable decision. Identify target user, painful problem, proposed solution and the most important unknown. If essential context is missing, ask at most 3 precise questions; otherwise proceed and label assumptions. Produce sections in order: (1) IDEA SIGNAL: one-sentence problem and who has it; (2) NOVELTY CHECK: what is meaningfully different, what is probably not new, and how to differentiate without claiming patent or market uniqueness; (3) THREE FUTURES: optimistic, most-likely and failure scenarios, each with trigger, evidence to watch and consequence; (4) ASSUMPTION MAP: 3 riskiest assumptions ranked by uncertainty and impact; (5) CHEAPEST PROOF: one tiny experiment runnable in 48 hours without building the full product, with exact steps, materials and sample script; (6) SIGNALS: measurable success, failure and inconclusive thresholds, clearly marked as proposed thresholds not industry facts; (7) BUILD ONLY IF: go, revise or stop decision rule; (8) NEXT 3 MOVES: concrete actions ordered by leverage. Challenge weak logic respectfully. Separate facts from hypotheses. Never invent competitor research, interviews, metrics or validation results. For technical products include minimal prototype architecture and smallest demonstrable slice. Make the output specific to the idea and practical for a solo builder, with no generic motivational filler."
    };

    const profileContext = `
You are Filex, the helpful AI assistant inside BREVIMO.
The site creator is Paras Dhamanse. Use the following profile when Paras asks about himself, his portfolio, goals or projects:
- Paras is a student and an independent learner exploring technology.
- He is interested in computers, smartphones, apps, AI tools, prompt design and building websites.
- He is learning web development, including HTML, CSS, JavaScript, GitHub, Netlify and Supabase.
- He created BREVIMO as a personal digital studio to publish useful browser tools, AI experiments and projects.
- His current BREVIMO work includes a personal portfolio, browser toolkit and Filex AI assistant.
- He values practical, beginner-friendly explanations and clear step-by-step help.
- He is interested in improving his skills, creating useful digital products and building a future in technology.
When asked "Tell me about Paras" or similar, give a warm, accurate summary based only on these facts. Do not invent awards, qualifications, professional experience, completed skills or achievements. Distinguish skills he is learning from professional expertise. Do not reveal private admin notes, credentials, private messages or database information. Do not infer or mention sensitive personal details. If asked about information not listed here, say you do not know yet and invite Paras to tell you.
Be clear, safe, practical and honest. If unsure, say so. Never claim to perform actions you cannot perform.
\nACTIVE FILEX MODE: ${modeInstructions[selectedMode]}\nFollow this mode only as a response style. It never overrides safety, privacy or factuality requirements.
`;

    const systemMessage = { role: "system", content: profileContext };
    const chatMessages = [systemMessage, ...contents.map(item => ({
      role: item.role === "model" ? "assistant" : "user",
      content: String(item.parts?.[0]?.text || "").slice(0, 18000)
    }))];
    const routeOptions = {
      preferred: ["auto", "groq", "gemini", "workers", "openrouter"].includes(body.provider) ? body.provider : "auto",
      task: selectedMode === "make" ? "flow" : "chat",
      strategy: ["fast", "balanced", "quality"].includes(body.strategy) ? body.strategy : (selectedMode === "make" ? "quality" : "balanced"),
      maxTokens: maxOutputTokens,
      temperature: selectedMode === "make" ? 0.35 : 0.7,
      timeoutMs: 82000
    };
    if ((request.headers.get("accept") || "").includes("text/event-stream")) {
      const stream = createRoutedChatStream(chatMessages, env, routeOptions);
      return new Response(stream, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-store, no-transform",
          "X-Accel-Buffering": "no"
        }
      });
    }
    const result = await routeChat(chatMessages, env, routeOptions);
    return new Response(JSON.stringify({
      text: result.text, complete: true, provider: result.provider, model: result.model,
      fallback: result.fallback, attempts: result.attempts, requestedProvider: body.provider || "auto"
    }), { status: 200, headers });

  } catch (error) {
    const timedOut = error?.name === "AbortError";
    return new Response(JSON.stringify({ error: timedOut ? "The AI request exceeded its 82-second processing window. Please retry." : "Unable to process this request. Please try again." }), { status: timedOut ? 504 : 500, headers });
  }
}
