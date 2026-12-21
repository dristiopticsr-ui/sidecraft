// Let Cloudflare Pages resolve each explicit /api/*.js file route.
// Keep this middleware pass-through so the root middleware can add diagnostics
// and the file-based API handlers remain the single source of route dispatch.
export async function onRequest(context) {
  return await context.next();
}
