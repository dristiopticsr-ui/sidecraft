const HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin" };
const MODELS = ["gemini-3.5-flash-lite", "gemini-3.6-flash"];

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: HEADERS });
}

function extractHtml(text) {
  let value = String(text || "").trim();
  value = value.replace(/^\u0060\u0060\u0060(?:html)?\s*/i, "").replace(/\s*\u0060\u0060\u0060$/i, "").trim();
  const start = value.search(/<!doctype\s+html|<html[\s>]/i);
  if (start > 0) value = value.slice(start);
  return value;
}

export async function onRequestGet() {
  return json({ ok: true, service: "SIDECRAFT Website Builder" });
}

export async function onRequestPost({ request, env }) {
  if (!env.GEMINI_API_KEY) return json({ error: "Website creation is temporarily unavailable. Please try again shortly." }, 503);
  if (!request.headers.get("content-type")?.includes("application/json")) return json({ error: "Send a valid website brief and try again." }, 415);
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 16000) return json({ error: "Please shorten your website brief and try again." }, 413);
  let body;
  try {
    const raw = await request.text();
    if (raw.length > 16000) return json({ error: "Please shorten your website brief and try again." }, 413);
    body = JSON.parse(raw || "{}");
  } catch { return json({ error: "Invalid website brief." }, 400); }

  const prompt = String(body.prompt || "").trim();
  if (!prompt) return json({ error: "Describe the website you want Filex to build." }, 400);
  if (prompt.length > 6000) return json({ error: "Please keep the website brief under 6,000 characters." }, 400);

  const systemBrief = [
    "You are Filex Site Builder, a senior front-end product designer and engineer.",
    "Build a complete, polished, responsive website from the user's brief.",
    "Return ONLY a complete standalone HTML document beginning with <!doctype html>.",
    "Keep the first build efficient: 4 to 5 sections, no more than 3 cards per section, concise copy and a compact CSS design system.",
    "Put all CSS inside one <style> element and all JavaScript inside one <script> element.",
    "Do not use external frameworks, build tools, package managers, API keys, paid services or remote scripts.",
    "Use semantic HTML, accessible contrast, keyboard-friendly controls, responsive mobile layouts and thoughtful empty/loading states.",
    "Create realistic copy and useful interactions; do not use lorem ipsum or fake customer testimonials, fake statistics or fake certifications.",
    "If the user requests a store, booking system or login, make a clear front-end demo and label unavailable backend actions as demo-only. Never pretend payments, accounts or database writes are real.",
    "Use CSS gradients, shapes and inline SVG for visuals; avoid hotlinking copyrighted images. If an image is essential, use a neutral visual placeholder with accessible alt text.",
    "Add an original design system matching the requested theme, with consistent spacing, typography, buttons, cards and navigation.",
    "Make the first screen compelling and the whole page finished, not a wireframe. Include sensible page sections based on the brief.",
    "Return no Markdown fences and no explanation outside the HTML."
  ].join("\n");

  let lastError = "";
  for (const model of MODELS) {
    let workingContents = [{ role: "user", parts: [{ text: prompt + "\n\nBuild a complete but efficient first version. Prefer concise code over excessive decoration. Aim for a complete HTML document under 35,000 characters." }] }];
    let combinedText = "";
    try {
      for (let pass = 0; pass < 4; pass++) {
        const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
          method: "POST",
        signal: AbortSignal.timeout(16000),
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemBrief }] },
            contents: workingContents,
            generationConfig: { temperature: 0.5, maxOutputTokens: 4096 }
          })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          lastError = "Gemini " + model + " HTTP " + response.status + ": " + String(data.error?.message || response.statusText || "The provider returned an unspecified error.").slice(0, 260);
          if (pass === 0 && [401, 403, 404, 429, 500, 503].includes(response.status)) break;
          return json({ error: "Website creation is temporarily unavailable. Please try again." }, 502);
        }

        const candidate = data.candidates?.[0];
        const chunk = candidate?.content?.parts?.map(part => part.text || "").join("\n").trim();
        if (!chunk) {
          lastError = "The website model returned an empty section. Please try a simpler brief.";
          break;
        }
        combinedText += (combinedText ? "\n" : "") + chunk;
        const completeHtml = /<\/html\s*>/i.test(combinedText);
        if (candidate.finishReason !== "MAX_TOKENS" && completeHtml) {
          const html = extractHtml(combinedText);
          if (!html.toLowerCase().startsWith("<!doctype html") && !html.toLowerCase().startsWith("<html")) {
            lastError = "The model did not return a valid HTML document. Please try again.";
            break;
          }
          if (html.length > 85000) return json({ error: "The generated website is too large. Ask Filex for fewer sections or a simpler first version." }, 422);
          return json({ title: prompt.slice(0, 72), html, model, bytes: html.length });
        }
        if (pass === 3) {
          lastError = "The website code reached the generation limit before the page could be completed. Try a shorter brief or fewer sections.";
          break;
        }
        workingContents = [
          ...workingContents,
          { role: "model", parts: [{ text: chunk }] },
          { role: "user", parts: [{ text: "Continue the same HTML document exactly where you stopped. Do not repeat any previous code, do not add Markdown fences or explanations. Finish every remaining HTML, CSS and JavaScript section, and end with </body></html>." }] }
        ];
      }
    } catch (error) {
      lastError = "Website creation took too long. Please try again with a shorter brief.";
    }
  }
  // Optional third-party free-model fallback. The key is stored only as a server-side Pages secret.
  if (env.OPENROUTER_API_KEY) {
    try {
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        signal: AbortSignal.timeout(16000),
        headers: {
          "Authorization": "Bearer " + env.OPENROUTER_API_KEY,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://sidecraft.devs.li",
          "X-Title": "SIDECRAFT Filex"
        },
        body: JSON.stringify({
          model: "nvidia/nemotron-3.5-lightning:free",
          messages: [
            { role: "system", content: systemBrief + "\\nReturn only a compact, finished standalone HTML document. Keep CSS and JavaScript inline." },
            { role: "user", content: prompt }
          ],
          max_tokens: 5000,
          temperature: 0.55
        })
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        const raw = data.choices?.[0]?.message?.content || "";
        const html = extractHtml(raw);
        if (html.toLowerCase().startsWith("<!doctype html") || html.toLowerCase().startsWith("<html")) {
          return json({ title: prompt.slice(0, 72), html, model: data.model || "nvidia/nemotron-3.5-lightning:free", provider: "OpenRouter", bytes: html.length, fallback: true });
        }
      } else {
        lastError = "Website creation is temporarily unavailable. Please try again.";
      }
    } catch (error) {
      lastError = "Website creation is temporarily unavailable. Please try again.";
    }
  }

  // Secondary free-model fallback for small, self-contained websites.
  if (env.AI && typeof env.AI.run === "function") {
    try {
      const model = "@cf/meta/llama-3.1-8b-instruct-fp8-fast";
      const result = await env.AI.run(model, {
        messages: [
          { role: "system", content: systemBrief },
          { role: "user", content: prompt + "\n\nReturn a compact but finished standalone HTML site. Keep the code efficient and below 18,000 characters." }
        ],
        max_tokens: 5000,
        temperature: 0.6
      });
      const html = extractHtml(result?.response || "");
      if (html.toLowerCase().startsWith("<!doctype html") || html.toLowerCase().startsWith("<html")) {
        return json({ title: prompt.slice(0, 72), html, model, provider: "Cloudflare Workers AI", bytes: html.length, fallback: true });
      }
    } catch (error) {
      lastError = String(error?.message || lastError);
    }
  }

  return json({ error: "Website creation is temporarily unavailable. Please try again later." }, 502);
}
