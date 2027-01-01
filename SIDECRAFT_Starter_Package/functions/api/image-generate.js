import { rateLimit } from "../_shared/ai.js";
import {routeChat} from "../_shared/router.js";
const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

const FAST_MODEL = "@cf/black-forest-labs/flux-1-schnell";
const PRO_MODELS = ["@cf/black-forest-labs/flux-2-klein-9b", "@cf/black-forest-labs/flux-1-schnell"];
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
    model: FAST_MODEL,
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
  const mode = body.mode === "pro" ? "pro" : "fast";
  if (prompt.length < 8) {
    return json({ error: "Please describe your image in at least 8 characters." }, 400);
  }
  if (prompt.length > 1800) {
    return json({ error: "Please keep your image description under 1,800 characters." }, 400);
  }
  if (!await rateLimit(request, env, "image")) {
    return json({ error: "You've reached the daily image generation limit (10 images). Please try again tomorrow." }, 429);
  }

  if (!env.AI || typeof env.AI.run !== "function") {
    return json({
      error: "The Cloudflare Workers AI binding is not active on this deployment yet. Open Cloudflare → Workers & Pages → sidecraft → Settings → Bindings and add Workers AI with Variable name AI, then redeploy."
    }, 503);
  }

  let finalPrompt = prompt + ". Composition: " + (RATIOS[ratio] || RATIOS["1:1"]) + ".";
  let promptProvider = "Original prompt";
  if (mode === "pro") {
    try {
      const enhanced = await routeChat([
        {role:"system",content:"Rewrite this idea as a crisp, photorealistic DSLR photograph prompt. Preserve the subject and intent. Specify natural lighting, realistic material textures, 85mm lens perspective, sharp focus, believable depth of field, accurate color and professional photographic composition. Explicitly avoid cartoon, illustration, CGI, plastic skin, oversmoothing, text, watermark and logos unless requested. Return only the prompt."},
        {role:"user",content:prompt}
      ],env,{preferred:"auto",task:"prompt",maxTokens:700,temperature:0.35,timeoutMs:18000});
      if (enhanced.text) { finalPrompt = enhanced.text + ". " + (RATIOS[ratio] || RATIOS["1:1"]) + "."; promptProvider = enhanced.provider; }
    } catch (_) {
      finalPrompt = prompt + ". Photorealistic DSLR photography, natural lighting, realistic textures, 85mm lens, sharp focus, accurate colors, natural depth of field, professional editorial photograph, no cartoon or illustration. " + (RATIOS[ratio] || RATIOS["1:1"]) + ".";
      promptProvider = "Prompt fallback";
    }
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  const timeout = new Promise((_, reject) => {
    controller.signal.addEventListener("abort", () => reject(Object.assign(new Error("Image generation timed out."), { name: "AbortError" })), { once: true });
  });
  try {
    let result, usedModel = FAST_MODEL, lastError;
    for (const model of (mode === "pro" ? PRO_MODELS : [FAST_MODEL])) {
      try {
        const inputs = model === FAST_MODEL ? {prompt:finalPrompt,steps:mode === "pro" ? 8 : 4} : {prompt:finalPrompt};
        result = await Promise.race([env.AI.run(model, inputs, {rejectIfBusy:true}), timeout]);
        if (result?.image) { usedModel = model; break; }
        lastError = new Error("The image model returned no image.");
      } catch (error) {
        lastError = error;
        if (error?.name === "AbortError") throw error;
      }
    }
    if (!result?.image) throw lastError || new Error("No image returned.");
    const image = result.image;
    if (typeof image !== "string" || !image.length) {
      return json({ error: "Cloudflare Workers AI returned no image. Please try again with a clearer prompt." }, 502);
    }
    return json({
      image: "data:image/jpeg;base64," + image,
      mimeType: "image/jpeg",
      model: usedModel,
      mode,
      promptProvider,
      provider: "Cloudflare Workers AI"
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      return json({ error: "Image generation timed out after 60 seconds. Please retry." }, 504);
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
