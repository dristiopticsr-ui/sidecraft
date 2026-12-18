const jsonHeaders = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};

export async function onRequestGet() {
  return new Response(JSON.stringify({ ok: true, service: "SIDECRAFT Image Generator" }), { status: 200, headers: jsonHeaders });
}

export async function onRequestPost({ request, env }) {
  const accountId = env.CLOUDFLARE_ACCOUNT_ID || env.CF_ACCOUNT_ID;
  const token = env.CLOUDFLARE_API_TOKEN || env.CF_AI_TOKEN;
  if (!accountId || !token) {
    return new Response(JSON.stringify({
      error: "Image creation is temporarily unavailable. Please try again shortly."
    }), { status: 503, headers: jsonHeaders });
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return new Response(JSON.stringify({ error: "Send a JSON request." }), { status: 415, headers: jsonHeaders });
  }

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 8000) return new Response(JSON.stringify({ error: "Please shorten your image prompt and try again." }), { status: 413, headers: jsonHeaders });
  try {
    const raw = await request.text();
    if (raw.length > 8000) return new Response(JSON.stringify({ error: "Please shorten your image prompt and try again." }), { status: 413, headers: jsonHeaders });
    const body = JSON.parse(raw || "{}");
    const prompt = String(body.prompt || "").trim().slice(0, 1200);
    const ratio = String(body.aspectRatio || "1:1");
    if (prompt.length < 8) {
      return new Response(JSON.stringify({ error: "Please describe the image in at least 8 characters." }), { status: 400, headers: jsonHeaders });
    }

    const dimensions = {
      "1:1": [1024, 1024],
      "16:9": [1024, 576],
      "9:16": [576, 1024]
    };
    const [width, height] = dimensions[ratio] || dimensions["1:1"];
    const form = new FormData();
    form.set("prompt", prompt);
    form.set("width", String(width));
    form.set("height", String(height));

    const upstream = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/@cf/black-forest-labs/flux-2-klein-4b`,
      {
        method: "POST",
        signal: AbortSignal.timeout(20000),
        headers: { "Authorization": `Bearer ${token}` },
        body: form
      }
    );

    if (!upstream.ok) {
      const providerError = await upstream.json().catch(() => null);
      const providerMessage = Array.isArray(providerError?.errors)
        ? providerError.errors.map((item) => item?.message).filter(Boolean).join("; ")
        : "";
      const safeDetail = "Image creation is temporarily unavailable. Please try again.";
      const flagged = /output has been flagged|prompt.*flagged|safety/i.test(providerMessage);
      return new Response(JSON.stringify({
        error: flagged
          ? "This prompt was blocked by the image provider's safety filter. Try a new prompt describing original, fictional characters without protected character names or sensitive content."
          : upstream.status === 401 || upstream.status === 403
            ? "Image creation is temporarily unavailable. Please try again."
            : upstream.status === 429
              ? "The current AI usage limit has been reached. Try again later."
              : safeDetail
      }), { status: upstream.status === 429 ? 429 : 502, headers: jsonHeaders });
    }

    const result = await upstream.json().catch(() => null);
    const image = result?.result?.image || result?.image;
    if (typeof image !== "string" || !image.length) {
      return new Response(JSON.stringify({ error: "Cloudflare AI did not return an image. Please try again." }), { status: 502, headers: jsonHeaders });
    }
    return new Response(JSON.stringify({ image }), { status: 200, headers: jsonHeaders });
  } catch {
    return new Response(JSON.stringify({ error: "Unable to generate the image right now. Please try again." }), { status: 500, headers: jsonHeaders });
  }
}
