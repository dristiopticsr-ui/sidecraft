// Preserve the Help Centre hostname rewrite and inject shared assets on all HTML pages.
const MOTION_STYLES = '<link rel="stylesheet" href="/css/motion-system.css?v=20261220-2"><link rel="stylesheet" href="/css/responsive-fixes.css?v=20261221-3"><link rel="stylesheet" href="/css/theme.css?v=20261221-2"><link rel="stylesheet" href="/css/global-header.css?v=20261221-2">';
const MOTION_RUNTIME = '<script src="/js/global-runtime.js?v=20261220-2" defer></script><script src="/js/motion-engine.js?v=20261220-2" defer></script><script src="/js/global-header.js?v=20261221-3" defer></script>';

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
  // Keep the branded custom domain canonical; the Pages hostname is an alias only.
  if (incoming.hostname.toLowerCase() === "sidecraft.pages.dev") {
    const canonical = new URL(incoming);
    canonical.hostname = "sidecraft.devs.li";
    return Response.redirect(canonical.toString(), 308);
  }
  if (incoming.pathname.startsWith("/api/")) return context.next();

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