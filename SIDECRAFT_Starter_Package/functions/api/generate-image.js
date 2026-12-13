const jsonHeaders = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

export async function onRequestGet() {
  return new Response(JSON.stringify({ ok: true, service: "SIDECRAFT AI Image Generator", configured: false }), { status: 200, headers: jsonHeaders });
}

export async function onRequestPost({ request, env }) {
  const accountId = env.CF_ACCOUNT_ID;
  const token = env.CF_AI_TOKEN;
  if (!accountId || !token) {
    return new Response(JSON.stringify({ error: "Image generation is not configured yet. Add CF_ACCOUNT_ID and CF_AI_TOKEN as Cloudflare Pages secrets." }), { status: 503, headers: jsonHeaders });
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return new Response(JSON.stringify({ error: "Send a JSON request." }), { status: 415, headers: jsonHeaders });
  }
  try {
    const body = await request.json();
    const prompt = String(body.prompt || "").trim().slice(0, 1200);
    const ratio = String(body.aspectRatio || "1:1");
    if (prompt.length < 3) return new Response(JSON.stringify({ error: "Please enter a more detailed image description." }), { status: 400, headers: jsonHeaders });
    const dimensions = { "1:1": [1024, 1024], "16:9": [1024, 576], "9:16": [576, 1024] };
    const [width, height] = dimensions[ratio] || dimensions["1:1"];
    const upstream = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, width, height, num_steps: 4 })
    });
    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => "");
      return new Response(JSON.stringify({ error: upstream.status === 401 || upstream.status === 403 ? "Cloudflare rejected the AI token. Check its Workers AI permissions." : upstream.status === 429 ? "The available AI usage limit has been reached. Try again later." : `Cloudflare AI request failed (${upstream.status}). ${detail.slice(0, 240)}` }), { status: upstream.status === 429 ? 429 : 502, headers: jsonHeaders });
    }
    const contentType = upstream.headers.get("content-type") || "";
    if (contentType.includes("image/")) {
      return new Response(upstream.body, { status: 200, headers: { "Content-Type": contentType, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
    }
    const result = await upstream.json().catch(() => null);
    const image = result?.result?.image || result?.image;
    if (!image) return new Response(JSON.stringify({ error: "Cloudflare AI did not return an image. Please try again." }), { status: 502, headers: jsonHeaders });
    return new Response(JSON.stringify({ image }), { status: 200, headers: jsonHeaders });
  } catch {
    return new Response(JSON.stringify({ error: "Unable to generate the image right now. Please try again." }), { status: 500, headers: jsonHeaders });
  }
}
