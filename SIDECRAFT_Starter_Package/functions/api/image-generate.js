const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}


function waitForAbortable(value, signal) {
  return new Promise((resolve, reject) => {
    const cleanup = () => signal.removeEventListener("abort", onAbort);
    const onAbort = () => { cleanup(); reject(Object.assign(new Error("Image generation timed out."), { name: "AbortError" })); };
    if (signal.aborted) return onAbort();
    signal.addEventListener("abort", onAbort, { once: true });
    Promise.resolve(value).then(result => { cleanup(); resolve(result); }, error => { cleanup(); reject(error); });
  });
}

export async function onRequestGet({ env }) {
  const bindingReady = Boolean(env.AI && typeof env.AI.run === "function");
  return json({
    ok: true,
    service: "Filex Image Generation",
    provider: "Cloudflare Workers AI",
    model: "@cf/black-forest-labs/flux-1-schnell",
    configured: bindingReady,
    workersAiBinding: bindingReady,
    accountConfigured: Boolean(env.CLOUDFLARE_ACCOUNT_ID),
    apiTokenRequired: !bindingReady,
    message: bindingReady
      ? "Image generation is ready through the native Workers AI binding. A Cloudflare API token is not required."
      : "Workers AI binding AI is not active in this deployment. Add the AI binding in Pages Settings and redeploy.",
    freeAllowance: "Workers AI Free allocation is 10,000 Neurons per account per UTC day."
  });
}

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch { return json({ error: "Invalid request. Please send a valid image prompt." }, 400); }

  const prompt = String(body.prompt || "").trim();
  if (!prompt) return json({ error: "Describe the image you want Filex to create." }, 400);
  if (prompt.length > 1400) return json({ error: "Please keep the image brief under 1,400 characters." }, 400);

  const model = "@cf/black-forest-labs/flux-1-schnell";
  const aiController = new AbortController();
  const aiTimeout = setTimeout(() => aiController.abort(), 60000);
  try {
    let image = "";
    let provider = "Cloudflare Workers AI";

    // Prefer a native Workers AI binding when one is configured on the Pages project.
    if (env.AI && typeof env.AI.run === "function") {
      const result = await waitForAbortable(env.AI.run(model, { prompt, steps: 4 }, { rejectIfBusy: true }), aiController.signal);
      image = result?.image || "";
    } else {
      // REST fallback uses a server-side Cloudflare API token; no secret is sent to the browser.
      const accountId = env.CLOUDFLARE_ACCOUNT_ID;
      const token = env.CLOUDFLARE_API_TOKEN;
      if (!accountId || !token) {
        return json({
          error: "Image generation needs a Cloudflare Workers AI connection. In Cloudflare, open Workers & Pages → sidecraft → Settings → Bindings → Add → Workers AI. Set the Variable name to AI, save, and redeploy. No paid API key is required for the daily free allowance."
        }, 503);
      }

      const response = await fetch(
        "https://api.cloudflare.com/client/v4/accounts/" + encodeURIComponent(accountId) + "/ai/run/" + model,
        {
          method: "POST",
          headers: { "Authorization": "Bearer " + token, "Content-Type": "application/json" },
          body: JSON.stringify({ prompt, steps: 4 }),
          signal: aiController.signal
        }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.success === false) {
        const reason = data.errors?.map(item => item.message).filter(Boolean).join("; ") || "Cloudflare rejected the image request.";
        const status = response.status === 401 || response.status === 403 ? 503 : 502;
        return json({ error: response.status === 401 || response.status === 403
          ? "Cloudflare AI access is not enabled for this API token. Add the Workers AI binding named AI in your Pages project settings, then redeploy."
          : reason }, status);
      }
      image = data.result?.image || data.image || "";
    }

    if (!image || typeof image !== "string") return json({ error: "The image model returned no image. Please try a more specific prompt." }, 502);
    return json({ image, mimeType: "image/jpeg", model, provider });
  } catch (error) {
    if (aiController.signal.aborted || error?.name === "AbortError") {
      return json({ error: "Filex image generation timed out after 60 seconds. Please retry." }, 504);
    }
    const message = String(error?.message || "");
    const safeMessage = /quota|limit|neuron|429/i.test(message)
      ? "The free daily image-generation allowance may be exhausted. It resets at 00:00 UTC; try again after reset."
      : "Image generation failed. Please shorten the prompt and try again.";
    return json({ error: safeMessage }, 502);
  } finally {
    clearTimeout(aiTimeout);
  }
}
