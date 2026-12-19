const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

const MODEL = "@cf/black-forest-labs/flux-1-schnell";
const RATIOS = {
  "1:1": "square composition, 1:1 aspect ratio",
  "16:9": "wide landscape composition, 16:9 aspect ratio",
  "9:16": "vertical portrait composition, 9:16 aspect ratio"
};

export async function onRequestGet({ env }) {
  const ready = Boolean(env.AI && typeof env.AI.run === "function");
  return json({
    ok: true,
    service: "SIDECRAFT AI Image Studio",
    provider: "Cloudflare Workers AI",
    model: MODEL,
    configured: ready,
    message: ready ? "Image generation is connected." : "Workers AI binding AI is not available in this deployment. Redeploy after adding the binding."
  }, ready ? 200 : 503);
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return json({ error: "Send a JSON request." }, 415);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid request. Please send a valid image prompt." }, 400);
  }

  const prompt = String(body.prompt || "").trim();
  const ratio = String(body.aspectRatio || "1:1");
  if (prompt.length < 8) {
    return json({ error: "Please describe your image in at least 8 characters." }, 400);
  }
  if (prompt.length > 1800) {
    return json({ error: "Please keep your image description under 1,800 characters." }, 400);
  }

  if (!env.AI || typeof env.AI.run !== "function") {
    return json({
      error: "The Cloudflare Workers AI binding is not active on this deployment yet. Open Cloudflare → Workers & Pages → sidecraft → Settings → Bindings and add Workers AI with Variable name AI, then redeploy."
    }, 503);
  }

  const finalPrompt = prompt + ". Composition: " + (RATIOS[ratio] || RATIOS["1:1"]) + ".";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  const timeout = new Promise((_, reject) => {
    controller.signal.addEventListener("abort", () => reject(Object.assign(new Error("Image generation timed out."), { name: "AbortError" })), { once: true });
  });
  try {
    const result = await Promise.race([
      env.AI.run(MODEL, { prompt: finalPrompt, steps: 4 }, { rejectIfBusy: true }),
      timeout
    ]);
    const image = result?.image;
    if (typeof image !== "string" || !image.length) {
      return json({ error: "Cloudflare Workers AI returned no image. Please try again with a clearer prompt." }, 502);
    }
    return json({
      image: "data:image/jpeg;base64," + image,
      mimeType: "image/jpeg",
      model: MODEL,
      provider: "Cloudflare Workers AI"
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      return json({ error: "Image generation timed out after 25 seconds. Please retry." }, 504);
    }
    const message = String(error?.message || "");
    if (/quota|limit|neuron|429/i.test(message)) {
      return json({ error: "The Workers AI usage limit may have been reached. Please try again after the daily allowance resets." }, 429);
    }
    return json({ error: "Cloudflare image generation failed. Please try again with a shorter, clearer prompt." }, 502);
  } finally {
    clearTimeout(timer);
  }
}
