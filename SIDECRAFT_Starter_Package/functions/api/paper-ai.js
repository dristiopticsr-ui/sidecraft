import { routeChat, getProviderKeyCounts } from "../_shared/router.js";
const headers = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store"
};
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
  const key = "paper-ai:v2:" + fingerprint + ":" + minute;
  const count = Number(await kv.get(key) || 0);
  if (count >= 10) return false;
  await kv.put(key, String(count + 1), { expirationTtl: 120 });
  return true;
}

const SYSTEM_PROMPT = [
  "You are Paper AI, a precise writing and thinking assistant inside BREVIMO.",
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

function providerReady(env) {
  const p = getProviderKeyCounts(env);
  return Boolean(p.gemini || p.groq || p.openrouter || p.workers);
}

export async function onRequestGet({ env }) {
  const providers = getProviderKeyCounts(env);
  return new Response(JSON.stringify({
    ok: true,
    service: "Paper AI",
    configured: Boolean(providers.gemini || providers.groq || providers.openrouter || providers.workers),
    provider: "BREVIMO shared AI router",
    strategy: "quality-first with automatic fallback",
    providers,
    conversationContext: true
  }), { headers });
}

export async function onRequestPost({ request, env }) {
  try {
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
    if (!providerReady(env)) {
      return new Response(JSON.stringify({
        error: "Paper AI is temporarily unavailable because no AI provider is connected."
      }), { status: 503, headers });
    }
    const body = await request.json();
    const messages = normalizeMessages(body);
    if (!messages.length || messages[messages.length - 1].role !== "user") {
      return new Response(JSON.stringify({ error: "Write a message before sending it." }), { status: 400, headers });
    }

    const result = await routeChat(
      [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
      env,
      { task: "chat", strategy: "quality", maxTokens: 3500, temperature: 0.55, timeoutMs: 56000 }
    );
    return new Response(JSON.stringify({
      text: result.text,
      model: result.model,
      provider: result.provider,
      fallback: result.fallback,
      conversationMessages: messages.length
    }), { headers });
  } catch (error) {
    const timedOut = error?.name === "TimeoutError" || error?.name === "AbortError" ||
      /time budget exhausted|timed out/i.test(String(error?.message || ""));
    console.error("Paper AI request failed", String(error?.message || error).slice(0, 180));
    return new Response(JSON.stringify({
      error: timedOut
        ? "Paper AI took too long to respond. Your message is still here; please retry."
        : "Paper AI is temporarily busy. Please try again."
    }), { status: timedOut ? 504 : 502, headers });
  }
}
