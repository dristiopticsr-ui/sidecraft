// Root Pages middleware: handles global presentation and lets file-based API routes execute.
const MOTION_STYLES = '<link rel="stylesheet" href="/css/motion-system.css?v=20261220-2"><link rel="stylesheet" href="/css/responsive-fixes.css?v=20261221-3"><link rel="stylesheet" href="/css/theme.css?v=20261221-3"><link rel="stylesheet" href="/css/command-bar.css?v=20261221-7"><link rel="stylesheet" href="/css/global-header.css?v=20261221-4"><link rel="stylesheet" href="/css/rebuild.css?v=20261221-2">';
const MOTION_RUNTIME = '<script src="/js/global-runtime.js?v=20261220-2" defer></script><script src="/js/motion-engine.js?v=20261220-2" defer></script><script src="/js/global-header.js?v=20261221-3" defer></script><script src="/js/rebuild-ui.js?v=20261221-1" defer></script>';

function withGlobalRuntime(response, request) {
  if (!response) return response;
  const headers = new Headers(response.headers);
  headers.set("x-sidecraft-middleware", "active");

  if (request.method !== "GET" || response.status === 204) {
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  }

  const contentType = headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("text/html")) {
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  }

  try {
    const transformed = new HTMLRewriter().on("head", {
      element(element) {
        element.append(MOTION_STYLES, { html: true });
        element.append(MOTION_RUNTIME, { html: true });
      }
    }).transform(new Response(response.body, { status: response.status, statusText: response.statusText, headers }));
    const finalHeaders = new Headers(transformed.headers);
    finalHeaders.set("Cache-Control", "public, max-age=0, must-revalidate");
    finalHeaders.set("x-sidecraft-middleware", "active");
    return new Response(transformed.body, { status: transformed.status, statusText: transformed.statusText, headers: finalHeaders });
  } catch (error) {
    console.error("[SIDECRAFT_HTML_REWRITE]", error?.stack || error);
    headers.set("x-sidecraft-html-error", String(error?.message || error).slice(0, 160));
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  }
}

export async function onRequest(context) {
  const incoming = new URL(context.request.url);
  const pathname = incoming.pathname;
  let response;

  // Native file-based route handlers process /health and /api/*.
  if (pathname === "/health" || pathname === "/api" || pathname.startsWith("/api/")) {
    response = await context.next();
  } else if (incoming.hostname.toLowerCase() === "sidecraft.pages.dev") {
    const canonical = new URL(incoming);
    canonical.hostname = "sidecraft.devs.li";
    response = Response.redirect(canonical.toString(), 308);
  } else if (incoming.hostname.toLowerCase() === "help.devs.li" && !pathname.startsWith("/help/")) {
    const helpPath = (pathname === "/" || pathname === "/index.html") ? "/help/index.html" : "/help" + pathname;
    const rewritten = new URL(incoming);
    rewritten.pathname = helpPath;
    response = await context.next(new Request(rewritten.toString(), context.request));
    if (response.status === 404) response = await context.next();
  } else {
    response = await context.next();
  }

  return withGlobalRuntime(response, context.request);
}
