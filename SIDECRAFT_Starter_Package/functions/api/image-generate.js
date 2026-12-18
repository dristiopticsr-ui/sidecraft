const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

export async function onRequestGet() {
  return json({ ok: true, service: "SIDECRAFT Image Studio" });
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get("content-type")?.includes("application/json")) return json({ error: "Send a valid image prompt and try again." }, 415);
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 8000) return json({ error: "Please shorten your image prompt and try again." }, 413);
  let body;
  try {
    const raw = await request.text();
    if (raw.length > 8000) return json({ error: "Please shorten your image prompt and try again." }, 413);
    body = JSON.parse(raw || "{}");
  } catch { return json({ error: "Invalid request. Please send a valid image prompt." }, 400); }

  const prompt = String(body.prompt || "").trim();
  if (!prompt) return json({ error: "Describe the image you want Filex to create." }, 400);
  if (prompt.length > 1400) return json({ error: "Please keep the image brief under 1,400 characters." }, 400);

  const model = "@cf/black-forest-labs/flux-1-schnell";
  try {
    let image = "";
    let provider = "Cloudflare Workers AI";

    // Prefer a native Workers AI binding when one is configured on the Pages project.
    if (env.AI && typeof env.AI.run === "function") {
      const result = await env.AI.run(model, { prompt, steps: 4 });
      image = result?.image || "";
    } else {
      // REST fallback uses a server-side Cloudflare API token; no secret is sent to the browser.
      const accountId = env.CLOUDFLARE_ACCOUNT_ID;
      const token = env.CLOUDFLARE_API_TOKEN;
      if (!accountId || !token) {
        return json({
          error: "Image creation is temporarily unavailable. Please try again shortly."
        }, 503);
      }

      const response = await fetch(
        "https://api.cloudflare.com/client/v4/accounts/" + encodeURIComponent(accountId) + "/ai/run/" + model,
        {
          method: "POST",
          signal: AbortSignal.timeout(20000),
          headers: { "Authorization": "Bearer " + token, "Content-Type": "application/json" },
          body: JSON.stringify({ prompt, steps: 4 })
        }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.success === false) {
        const reason = "The image service is temporarily unavailable. Please try again.";
        const status = response.status === 401 || response.status === 403 ? 503 : 502;
        return json({ error: response.status === 401 || response.status === 403
          ? "Image creation is temporarily unavailable. Please try again shortly."
          : reason }, status);
      }
      image = data.result?.image || data.image || "";
    }

    if (!image || typeof image !== "string") return json({ error: "The image model returned no image. Please try a more specific prompt." }, 502);
    return json({ image, mimeType: "image/jpeg", model, provider });
  } catch (error) {
    const message = String(error?.message || "");
    const safeMessage = /quota|limit|neuron|429/i.test(message)
      ? "The free daily image-generation allowance may be exhausted. It resets at 00:00 UTC; try again after reset."
      : "Image generation failed. Please shorten the prompt and try again.";
    return json({ error: safeMessage }, 502);
  }
}
