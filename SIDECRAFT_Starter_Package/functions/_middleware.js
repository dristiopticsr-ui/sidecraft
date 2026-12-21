// Canonical host handling and Help Centre path rewriting.
// Keep the middleware response untouched so Pages can stream API handlers directly.
export async function onRequest(context) {
  const incoming = new URL(context.request.url);
  const pathname = incoming.pathname;

  if (incoming.hostname.toLowerCase() === "sidecraft.pages.dev") {
    const canonical = new URL(incoming);
    canonical.hostname = "sidecraft.devs.li";
    return Response.redirect(canonical.toString(), 308);
  }

  if (incoming.hostname.toLowerCase() === "help.devs.li" && !pathname.startsWith("/help/")) {
    const helpPath = (pathname === "/" || pathname === "/index.html") ? "/help/index.html" : "/help" + pathname;
    const rewritten = new URL(incoming);
    rewritten.pathname = helpPath;
    const response = await context.next(new Request(rewritten.toString(), context.request));
    if (response.status !== 404) return response;
  }

  return await context.next();
}
