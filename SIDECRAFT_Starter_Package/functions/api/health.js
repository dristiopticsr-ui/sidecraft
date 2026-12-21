const HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" };
export async function onRequestGet() {
  return new Response(JSON.stringify({ ok: true, service: "SIDECRAFT Pages Functions", status: "ready" }), { status: 200, headers: HEADERS });
}
