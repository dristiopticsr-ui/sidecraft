// Shared Pages middleware: secure public AI request budgets and host-specific Help Centre routing.
const PUBLIC_AI_ROUTES = new Set([
  "/api/ai-chat",
  "/api/site-builder",
  "/api/generate-image",
  "/api/image-generate",
  "/api/help-chat"
]);
const DAILY_AI_LIMIT = 15;

function jsonResponse(data, status, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders
    }
  });
}

async function enforceDailyAiLimit(request, env) {
  if (!env.AI_RATE_LIMITS) {
    return jsonResponse({ error: "AI services are temporarily unavailable. Please try again shortly." }, 503);
  }

  const ip = request.headers.get("CF-Connecting-IP");
  if (!ip) {
    return jsonResponse({ error: "Your request could not be verified. Please refresh and try again." }, 403);
  }

  try {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
    const ipHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
    const now = new Date();
    const day = now.toISOString().slice(0, 10);
    const key = "ai-daily:" + day + ":" + ipHash;
    const used = Number(await env.AI_RATE_LIMITS.get(key) || "0");

    if (!Number.isFinite(used) || used >= DAILY_AI_LIMIT) {
      const nextMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
      const retryAfter = Math.max(1, Math.ceil((nextMidnight - now.getTime()) / 1000));
      return jsonResponse(
        { error: "You have reached today's free AI request limit. Please try again after the daily reset." },
        429,
        { "Retry-After": String(retryAfter) }
      );
    }

    await env.AI_RATE_LIMITS.put(key, String(used + 1), { expirationTtl: 172800 });
    return null;
  } catch {
    // Fail closed: do not provide unlimited AI access when the shared counter is unavailable.
    return jsonResponse({ error: "AI services are temporarily unavailable. Please try again shortly." }, 503);
  }
}

export async function onRequest(context) {
  const incoming = new URL(context.request.url);

  if (context.request.method === "POST" && PUBLIC_AI_ROUTES.has(incoming.pathname)) {
    const limited = await enforceDailyAiLimit(context.request, context.env);
    if (limited) return limited;
  }

  if (incoming.pathname.startsWith("/api/")) return context.next();
  if (incoming.hostname.toLowerCase() !== "help.devs.li") {
    return context.next();
  }

  const originalPath = incoming.pathname;
  if (originalPath.startsWith("/help/")) return context.next();
  const helpPath = (originalPath === "/" || originalPath === "/index.html") ? "/help/index.html" : "/help" + originalPath;
  const rewritten = new URL(incoming);
  rewritten.pathname = helpPath;

  const response = await context.next(new Request(rewritten.toString(), context.request));
  // Shared root assets (for example favicon.svg) remain available if no Help-specific copy exists.
  if (response.status === 404 && !originalPath.startsWith("/help/")) {
    return context.next();
  }
  return response;
}
