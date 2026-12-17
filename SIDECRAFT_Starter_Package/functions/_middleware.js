// Serve a separate Help Centre on help.devs.li while keeping one Pages project.
export async function onRequest(context) {
  const incoming = new URL(context.request.url);
  if (incoming.pathname.startsWith("/api/")) return context.next();
  if (incoming.hostname.toLowerCase() !== "help.devs.li") {
    return context.next();
  }

  const originalPath = incoming.pathname;
  if (originalPath.startsWith("/help/")) return context.next();
  const helpPath = (originalPath === "/" || originalPath === "/index.html") ? "/help/index.html" : "/help" + originalPath;
  const rewritten = new URL(incoming);
  rewritten.pathname = helpPath;

  const response = await context.next(new Request(rewritten.toString(), context.request));
  // Shared root assets (for example favicon.svg) remain available if no Help-specific copy exists.
  if (response.status === 404 && !originalPath.startsWith("/help/")) {
    return context.next();
  }
  return response;
}
