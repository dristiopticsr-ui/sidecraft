import { routeChat, getProviderKeyCounts } from "../_shared/router.js";
import { rateLimit } from "../_shared/ai.js";
const HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: HEADERS });
}

function extractHtml(text) {
  let value = String(text || "").trim();
  value = value.replace(/^\x60{3}(?:html)?\s*/i, "").replace(/\s*\x60{3}$/i, "").trim();
  const start = value.search(/<!doctype\s+html|<html[\s>]/i);
  if (start > 0) value = value.slice(start);
  return value;
}

function hasCompleteHtml(value) {
  return /<!doctype\s+html|<html[\s>]/i.test(value) && /<\/html\s*>/i.test(value);
}

export async function onRequestGet({ env }) {
  const providers = getProviderKeyCounts(env);
  return json({
    ok: true,
    service: "Filex Site Builder",
    configured: Boolean(providers.gemini || providers.groq || providers.openrouter || providers.workers),
    providers,
    strategy: "quality-first with automatic fallback"
  });
}

export async function onRequestPost({ request, env }) {
  const providers = getProviderKeyCounts(env);
  if (!providers.gemini && !providers.groq && !providers.openrouter && !providers.workers) {
    return json({ error: "Website generation is not configured. Connect an AI provider in Cloudflare." }, 503);
  }

  let body;
  try { body = await request.json(); } catch { return json({ error: "Invalid website brief." }, 400); }

  const prompt = String(body.prompt || "").trim();
  if (!prompt) return json({ error: "Describe the website you want Filex to build." }, 400);
  if (prompt.length > 6000) return json({ error: "Please keep the website brief under 6,000 characters." }, 400);
  if (!await rateLimit(request, env, "make")) {
    return json({ error: "You've reached the daily BREVIMO MAKE limit (8 builds). Please try again tomorrow." }, 429);
  }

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

  const started = Date.now();
  const baseMessages = [
    { role: "system", content: systemBrief },
    { role: "user", content: prompt + "\n\nBuild a complete but efficient first version. Prefer concise code over excessive decoration. Aim for a complete HTML document under 35,000 characters." }
  ];
  let combined = "";
  let latest = null;
  try {
    for (let pass = 0; pass < 3; pass += 1) {
      const remaining = 78000 - (Date.now() - started);
      if (remaining < 12000) break;
      const messages = pass === 0 ? baseMessages : [
        ...baseMessages,
        { role: "assistant", content: combined },
        { role: "user", content: "Continue the same HTML document exactly where you stopped. Do not repeat any previous code, do not add Markdown fences or explanations. Finish all remaining HTML, CSS and JavaScript, and end with </body></html>." }
      ];
      latest = await routeChat(messages, env, {
        task: "flow",
        strategy: "quality",
        maxTokens: pass === 0 ? 7000 : 3000,
        temperature: 0.35,
        timeoutMs: remaining
      });
      combined += (combined ? "\n" : "") + latest.text;
      const candidate = extractHtml(combined);
      if (hasCompleteHtml(candidate)) {
        if (candidate.length > 85000) {
          return json({ error: "The generated website is too large. Ask Filex for fewer sections or a simpler first version." }, 422);
        }
        return json({
          title: prompt.slice(0, 72),
          html: candidate,
          model: latest.model,
          provider: latest.provider,
          bytes: candidate.length,
          fallback: latest.fallback
        });
      }
    }
    const partial = extractHtml(combined);
    return json({
      error: partial
        ? "The website code reached the generation limit before the document was complete. Try a shorter brief or fewer sections."
        : "The AI provider did not return a valid HTML document. Please try again.",
      provider: latest?.provider || null,
      model: latest?.model || null
    }, 502);
  } catch (error) {
    const timedOut = error?.name === "AbortError" || /time budget exhausted|timed out/i.test(String(error?.message || ""));
    return json({
      error: timedOut
        ? "Website generation timed out. Please retry with a shorter brief."
        : "Filex Site Builder is temporarily busy. Please try again."
    }, timedOut ? 504 : 502);
  }
}
