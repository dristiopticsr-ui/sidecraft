// Invoke Pages Functions only for the homepage, APIs and Help Centre.
function withMarker(response) {
  if (!response) return response;
  const headers = new Headers(response.headers);
  headers.set("x-sidecraft-middleware", "active");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export async function onRequest(context) {
  const incoming = new URL(context.request.url);
  const pathname = incoming.pathname;
  let response;

  if (incoming.hostname.toLowerCase() === "sidecraft.pages.dev") {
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

  return withMarker(response);
}
