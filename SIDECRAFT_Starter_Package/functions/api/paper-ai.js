const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
const MODEL = "openai/gpt-oss-120b";
export async function onRequestGet({ env }) {
  return new Response(JSON.stringify({ ok: true, service: "Paper AI", configured: Boolean(env.GROQ_API_KEY), model: MODEL }), { headers });
}
export async function onRequestPost({ request, env }) {
  try {
    if (!env.GROQ_API_KEY) return new Response(JSON.stringify({ error: "Paper AI is not configured yet. Add GROQ_API_KEY in Cloudflare Pages environment secrets." }), { status: 503, headers });
    const body = await request.json();
    const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0, 6000) : "";
    if (!prompt) return new Response(JSON.stringify({ error: "Enter a prompt first." }), { status: 400, headers });
    const upstream = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": `Bearer ${env.GROQ_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL, temperature: 0.55, max_tokens: 3500,
        messages: [
          { role: "system", content: "You are Paper AI, a precise writing and thinking assistant. Turn rough ideas into clear, useful typewriter-style notes. Use Markdown headings, concise paragraphs, bullet lists, and Markdown tables when useful. For flowcharts, use a fenced plain-text ASCII diagram. Never claim to have performed external actions or verified facts you have not checked. Preserve the user's language." },
          { role: "user", content: prompt }
        ]
      }),
      signal: AbortSignal.timeout(55000)
    });
    const result = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const upstreamMessage = typeof result.error?.message === "string" ? result.error.message.slice(0, 280) : "";
      const code = result.error?.code || result.error?.type || "";
      console.error("Paper AI Groq error", { status: upstream.status, code, message: upstreamMessage });
      let message;
      if (upstream.status === 429) message = "Groq rate limit reached. Please wait a moment and retry.";
      else if (upstream.status === 401 || upstream.status === 403) message = "Groq rejected the server API key or its permissions. Check the GROQ_API_KEY secret in Cloudflare.";
      else if (upstream.status === 404 || code === "model_not_found") message = "The configured Groq model is unavailable for this account. The server model has been updated; retry after deployment.";
      else message = upstreamMessage ? `Groq error (${upstream.status}): ${upstreamMessage}` : `Groq could not complete the request (HTTP ${upstream.status}). Please retry.`;
      return new Response(JSON.stringify({ error: message, code }), { status: upstream.status === 429 ? 429 : 502, headers });
    }
    const text = result.choices?.[0]?.message?.content;
    if (!text) return new Response(JSON.stringify({ error: "Groq returned an empty response." }), { status: 502, headers });
    return new Response(JSON.stringify({ text, model: MODEL }), { headers });
  } catch (error) {
    const status = error?.name === "TimeoutError" || error?.name === "AbortError" ? 504 : 400;
    return new Response(JSON.stringify({ error: status === 504 ? "Paper AI timed out. Please retry." : "Invalid request. Please try again." }), { status, headers });
  }
}
