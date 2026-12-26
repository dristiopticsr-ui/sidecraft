const headers = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store"
};
const MODEL = "openai/gpt-oss-120b";
const MAX_MESSAGES = 12;
const MAX_MESSAGE_CHARS = 12000;
const MAX_TOTAL_CHARS = 36000;

async function allowRequest(request, env) {
  const kv = env.AI_RATE_LIMITS;
  if (!kv || typeof kv.get !== "function" || typeof kv.put !== "function") return true;
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
  const fingerprint = Array.from(new Uint8Array(digest)).map(function(byte) {
    return byte.toString(16).padStart(2, "0");
  }).join("").slice(0, 24);
  const minute = Math.floor(Date.now() / 60000);
  const key = "paper-ai:v1:" + fingerprint + ":" + minute;
  const count = Number(await kv.get(key) || 0);
  if (count >= 10) return false;
  await kv.put(key, String(count + 1), { expirationTtl: 120 });
  return true;
}

const SYSTEM_PROMPT = [
  "You are Paper AI, a precise writing and thinking assistant inside SIDECRAFT.",
  "Act like a thoughtful writing partner in an ongoing conversation. Use the previous messages for context and answer the latest user message directly.",
  "Turn rough ideas into clear, useful writing. Use Markdown headings, concise paragraphs, bullet lists, numbered steps, and Markdown tables when useful.",
  "For flowcharts, use a fenced plain-text ASCII diagram. For code, use fenced code blocks.",
  "Preserve the user's language and tone. Avoid generic filler, false claims, and unnecessary repetition.",
  "When a request is ambiguous, make a sensible low-risk assumption and state it briefly; ask one focused question only when essential.",
  "Never claim to have performed external actions or verified facts you have not checked."
].join(" ");

function normalizeMessages(body) {
  const source = Array.isArray(body.messages)
    ? body.messages
    : (typeof body.prompt === "string" && body.prompt.trim()
      ? [{ role: "user", content: body.prompt }]
      : []);
  const cleaned = [];
  let total = 0;
  for (const item of source.slice(-MAX_MESSAGES)) {
    const role = item?.role === "assistant" || item?.role === "model" ? "assistant" : "user";
    const raw = typeof item?.content === "string"
      ? item.content
      : (typeof item?.text === "string" ? item.text : "");
    const content = raw.trim().slice(0, MAX_MESSAGE_CHARS);
    if (!content) continue;
    if (total + content.length > MAX_TOTAL_CHARS) break;
    cleaned.push({ role, content });
    total += content.length;
  }
  return cleaned;
}

export async function onRequestGet({ env }) {
  return new Response(JSON.stringify({
    ok: true,
    service: "Paper AI",
    configured: Boolean(env.GROQ_API_KEY),
    model: MODEL,
    conversationContext: true
  }), { headers });
}

export async function onRequestPost({ request, env }) {
  try {
    if (!env.GROQ_API_KEY) {
      return new Response(JSON.stringify({
        error: "Paper AI is not configured yet. Add GROQ_API_KEY in Cloudflare Pages environment secrets."
      }), { status: 503, headers });
    }
    let allowed = true;
    try {
      allowed = await allowRequest(request, env);
    } catch (rateLimitError) {
      console.warn("Paper AI rate-limit check failed open.");
    }
    if (!allowed) {
      return new Response(JSON.stringify({
        error: "Paper AI is receiving too many requests from this connection. Please wait a minute and try again."
      }), { status: 429, headers: { ...headers, "Retry-After": "60" } });
    }
    const body = await request.json();
    const messages = normalizeMessages(body);
    if (!messages.length || messages[messages.length - 1].role !== "user") {
      return new Response(JSON.stringify({ error: "Write a message before sending it." }), { status: 400, headers });
    }

    const upstream = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${env.GROQ_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.55,
        max_tokens: 3500,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          ...messages
        ]
      }),
      signal: AbortSignal.timeout(55000)
    });
    const result = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const upstreamMessage = typeof result.error?.message === "string"
        ? result.error.message.slice(0, 280)
        : "";
      const code = result.error?.code || result.error?.type || "";
      console.error("Paper AI Groq error", {
        status: upstream.status,
        code,
        message: upstreamMessage
      });
      let message;
      if (upstream.status === 429) {
        message = "Groq rate limit reached. Please wait a moment and retry.";
      } else if (upstream.status === 401 || upstream.status === 403) {
        message = "Groq rejected the server API key or its permissions. Check the GROQ_API_KEY secret in Cloudflare.";
      } else if (upstream.status === 404 || code === "model_not_found") {
        message = "The configured Groq model is unavailable for this account. Check the server model configuration.";
      } else {
        message = upstreamMessage
          ? `Groq error (${upstream.status}): ${upstreamMessage}`
          : `Groq could not complete the request (HTTP ${upstream.status}). Please retry.`;
      }
      return new Response(JSON.stringify({ error: message, code }), {
        status: upstream.status === 429 ? 429 : 502,
        headers
      });
    }

    const text = result.choices?.[0]?.message?.content;
    if (!text) {
      return new Response(JSON.stringify({ error: "Groq returned an empty response." }), {
        status: 502,
        headers
      });
    }
    return new Response(JSON.stringify({
      text,
      model: MODEL,
      conversationMessages: messages.length
    }), { headers });
  } catch (error) {
    const timedOut = error?.name === "TimeoutError" || error?.name === "AbortError";
    return new Response(JSON.stringify({
      error: timedOut
        ? "Paper AI timed out. Your message is still here; please retry."
        : "Invalid request. Please try again."
    }), { status: timedOut ? 504 : 400, headers });
  }
}
