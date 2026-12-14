const jsonHeaders = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};

export async function onRequestGet({ env }) {
  const configured = Boolean(
    (env.CLOUDFLARE_API_TOKEN || env.CF_AI_TOKEN) &&
    (env.CLOUDFLARE_ACCOUNT_ID || env.CF_ACCOUNT_ID)
  );
  return new Response(JSON.stringify({
    ok: true,
    service: "SIDECRAFT AI Image Generator",
    configured
  }), { status: 200, headers: jsonHeaders });
}

export async function onRequestPost({ request, env }) {
  const accountId = env.CLOUDFLARE_ACCOUNT_ID || env.CF_ACCOUNT_ID;
  const token = env.CLOUDFLARE_API_TOKEN || env.CF_AI_TOKEN;
  if (!accountId || !token) {
    return new Response(JSON.stringify({
      error: "Image Generator setup is incomplete. Add CLOUDFLARE_API_TOKEN as a Secret and CLOUDFLARE_ACCOUNT_ID as a variable in Cloudflare Pages."
    }), { status: 503, headers: jsonHeaders });
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return new Response(JSON.stringify({ error: "Send a JSON request." }), { status: 415, headers: jsonHeaders });
  }

  try {
    const body = await request.json();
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
        headers: { "Authorization": `Bearer ${token}` },
        body: form
      }
    );

    if (!upstream.ok) {
      const providerError = await upstream.json().catch(() => null);
      const providerMessage = Array.isArray(providerError?.errors)
        ? providerError.errors.map((item) => item?.message).filter(Boolean).join("; ")
        : "";
      const safeDetail = providerMessage
        ? providerMessage.slice(0, 300)
        : "No additional details were returned by Cloudflare.";
      const flagged = /output has been flagged|prompt.*flagged|safety/i.test(providerMessage);
      return new Response(JSON.stringify({
        error: flagged
          ? "This prompt was blocked by the image provider's safety filter. Try a new prompt describing original, fictional characters without protected character names or sensitive content."
          : upstream.status === 401 || upstream.status === 403
            ? "Cloudflare rejected this token. Check that the token has Workers AI Read or Workers AI Write permission."
            : upstream.status === 429
              ? "The current AI usage limit has been reached. Try again later."
              : `Cloudflare image generation failed (HTTP ${upstream.status}): ${safeDetail}`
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
