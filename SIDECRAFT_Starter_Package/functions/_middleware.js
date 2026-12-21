import * as health from "./api/health.js";
import * as rootHealth from "./health.js";
import * as adminAi from "./api/admin-ai.js";
import * as aiChat from "./api/ai-chat.js";
import * as autopilot from "./api/autopilot.js";
import * as generateImage from "./api/generate-image.js";
import * as helpChat from "./api/help-chat.js";
import * as imageGenerate from "./api/image-generate.js";
import * as imagePromptEnhance from "./api/image-prompt-enhance.js";
import * as runWorkflow from "./api/run-workflow.js";
import * as siteBuilder from "./api/site-builder.js";
import * as unmess from "./api/unmess.js";
import * as workflows from "./api/workflows.js";
import * as xray from "./api/xray.js";

const API_ROUTES = {
  "/health": rootHealth,
  "/api/health": health,
  "/api/admin-ai": adminAi, "/api/ai-chat": aiChat, "/api/autopilot": autopilot,
  "/api/generate-image": generateImage, "/api/help-chat": helpChat,
  "/api/image-generate": imageGenerate, "/api/image-prompt-enhance": imagePromptEnhance,
  "/api/run-workflow": runWorkflow, "/api/site-builder": siteBuilder,
  "/api/unmess": unmess, "/api/workflows": workflows, "/api/xray": xray
};

// Preserve the Help Centre hostname rewrite and inject shared assets on all HTML pages.
const MOTION_STYLES = '<link rel="stylesheet" href="/css/motion-system.css?v=20261220-2"><link rel="stylesheet" href="/css/responsive-fixes.css?v=20261221-3"><link rel="stylesheet" href="/css/theme.css?v=20261221-3"><link rel="stylesheet" href="/css/command-bar.css?v=20261221-7"><link rel="stylesheet" href="/css/global-header.css?v=20261221-4"><link rel="stylesheet" href="/css/rebuild.css?v=20261221-2">';
const MOTION_RUNTIME = '<script src="/js/global-runtime.js?v=20261220-2" defer></script><script src="/js/motion-engine.js?v=20261220-2" defer></script><script src="/js/global-header.js?v=20261221-3" defer></script><script src="/js/rebuild-ui.js?v=20261221-1" defer></script>';

function withGlobalRuntime(response, request) {
  if (request.method !== "GET" || !response || response.status === 204) return response;
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("text/html")) return response;
  const transformed = new HTMLRewriter().on("head", {
    element(element) {
      element.append(MOTION_STYLES, { html: true });
      element.append(MOTION_RUNTIME, { html: true });
    }
  }).transform(response);
  const headers = new Headers(transformed.headers);
  headers.set("Cache-Control", "public, max-age=0, must-revalidate");
  headers.delete("Pragma");
  headers.delete("Expires");
  return new Response(transformed.body, { status: transformed.status, statusText: transformed.statusText, headers });
}

export async function onRequest(context) {
  const incoming = new URL(context.request.url);
  const apiPath = incoming.pathname.endsWith("/") ? incoming.pathname.slice(0, -1) : incoming.pathname;
  const apiRoute = API_ROUTES[apiPath];
  if (apiRoute) {
    const method = context.request.method.toLowerCase();
    const handlerName = "onRequest" + method.charAt(0).toUpperCase() + method.slice(1);
    const handler = apiRoute[handlerName];
    if (typeof handler !== "function") {
      return new Response(JSON.stringify({ error: "Method not allowed", path: apiPath, method }), {
        status: 405,
        headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" }
      });
    }
    try {
      const response = await handler(context);
      if (!(response instanceof Response)) throw new TypeError("API handler did not return a Response");
      const headers = new Headers(response.headers);
      headers.set("x-sidecraft-function", "middleware-api-dispatch");
      headers.set("cache-control", "no-store");
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    } catch (error) {
      console.error("[SIDECRAFT_FUNCTION_DISPATCH]", apiPath, error?.stack || error);
      return new Response(JSON.stringify({
        error: "API handler failed",
        path: apiPath,
        requestId: context.request.headers.get("CF-Ray") || null
      }), {
        status: 500,
        headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", "x-sidecraft-function": "middleware-api-error" }
      });
    }
  }
  if (incoming.pathname === "/api" || incoming.pathname.startsWith("/api/")) {
    return new Response(JSON.stringify({ error: "API route not found", path: apiPath }), { status: 404, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
  }

  // Keep the branded custom domain canonical; the Pages hostname is an alias only.
  if (incoming.hostname.toLowerCase() === "sidecraft.pages.dev") {
    const canonical = new URL(incoming);
    canonical.hostname = "sidecraft.devs.li";
    return Response.redirect(canonical.toString(), 308);
  }

  // Let versioned CSS/JS use immutable caching; keep HTML revalidating and
  // service-worker updates immediate. Unversioned assets retain a short TTL.
  if (incoming.pathname === "/sw.js" || /\.(?:html|js|css|svg|png|webp|woff2?)$/i.test(incoming.pathname)) {
    const assetResponse = await context.next();
    const headers = new Headers(assetResponse.headers);
    if (incoming.pathname === "/sw.js") {
      headers.set("Cache-Control", "no-cache");
    } else if (/\.(?:html)$/i.test(incoming.pathname)) {
      headers.set("Cache-Control", "public, max-age=0, must-revalidate");
      headers.delete("Pragma"); headers.delete("Expires");
    } else if (/\.(?:js|css)$/i.test(incoming.pathname) && incoming.searchParams.get("v")?.startsWith("20261221-")) {
      headers.set("Cache-Control", "public, max-age=31536000, immutable");
    } else if (/\.(?:js|css)$/i.test(incoming.pathname) && incoming.searchParams.has("v")) {
      headers.set("Cache-Control", "public, max-age=0, must-revalidate");
    } else if (/\.(?:js|css)$/i.test(incoming.pathname)) {
      headers.set("Cache-Control", "public, max-age=0, must-revalidate");
    } else {
      headers.set("Cache-Control", "public, max-age=31536000, immutable");
    }
    return new Response(assetResponse.body, { status: assetResponse.status, statusText: assetResponse.statusText, headers });
  }

  let response;
  if (incoming.hostname.toLowerCase() !== "help.devs.li" || incoming.pathname.startsWith("/help/")) {
    response = await context.next();
  } else {
    const originalPath = incoming.pathname;
    const helpPath = (originalPath === "/" || originalPath === "/index.html") ? "/help/index.html" : "/help" + originalPath;
    const rewritten = new URL(incoming);
    rewritten.pathname = helpPath;
    response = await context.next(new Request(rewritten.toString(), context.request));
    if (response.status === 404 && !originalPath.startsWith("/help/")) {
      response = await context.next();
    }
  }
  return withGlobalRuntime(response, context.request);
}