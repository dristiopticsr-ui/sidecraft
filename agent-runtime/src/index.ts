import { routeAgentRequest } from "agents";
import { BrevimoAgent } from "./agent";
import { createAgentSession, getVerifiedAgentUserId } from "./session";

export { BrevimoAgent };

const SITE_ORIGIN = "https://brevimo.devs.li";
const NO_STORE = "no-store";

function jsonResponse(body: unknown, status = 200, origin?: string): Response {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": NO_STORE,
    "X-Content-Type-Options": "nosniff"
  });

  if (origin === SITE_ORIGIN) {
    headers.set("Access-Control-Allow-Origin", SITE_ORIGIN);
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    headers.set("Vary", "Origin");
  }

  return new Response(JSON.stringify(body), { status, headers });
}

function rejectAgentRequest(status: 401 | 403): Response {
  return Response.json(
    { error: status === 401 ? "Agent session missing or expired." : "This agent session does not belong to this user." },
    {
      status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": NO_STORE
      }
    }
  );
}

async function authorizeAgentRequest(request: Request, env: Cloudflare.Env): Promise<Request | Response> {
  const userId = await getVerifiedAgentUserId(request, env);
  if (!userId) return rejectAgentRequest(401);

  const path = new URL(request.url).pathname.split("/").filter(Boolean);
  if (path[2] !== userId) return rejectAgentRequest(403);

  return request;
}

export default {
  async fetch(request: Request, env: Cloudflare.Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || undefined;

    if (url.pathname === "/health" && request.method === "GET") {
      return jsonResponse({
        ok: true,
        service: "BREVIMO Agent Runtime",
        statefulConversations: true,
        resumableStreaming: true,
        approvalProtectedNotes: true
      }, 200, origin);
    }

    if (url.pathname === "/session" && request.method === "OPTIONS") {
      if (origin !== SITE_ORIGIN) return new Response(null, { status: 403 });
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": SITE_ORIGIN,
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Authorization, Content-Type",
          "Access-Control-Max-Age": "600",
          "Vary": "Origin"
        }
      });
    }

    if (url.pathname === "/session" && request.method === "POST") {
      if (origin !== SITE_ORIGIN) {
        return jsonResponse({ error: "Origin not allowed." }, 403);
      }

      const authorization = request.headers.get("Authorization") || "";
      const match = authorization.match(/^Bearer\s+(\S+)$/i);
      if (!match) return jsonResponse({ error: "Sign in to BREVIMO first." }, 401, origin);

      try {
        const session = await createAgentSession(match[1], env);
        if (!session) return jsonResponse({ error: "Your BREVIMO session is invalid or expired." }, 401, origin);
        return jsonResponse(session, 200, origin);
      } catch {
        return jsonResponse({ error: "Agent authentication is not configured or Supabase could not be reached." }, 503, origin);
      }
    }

    if (url.pathname.startsWith("/agents/")) {
      const response = await routeAgentRequest(request, env, {
        cors: true,
        onBeforeConnect: (candidate) => authorizeAgentRequest(candidate, env),
        onBeforeRequest: (candidate) => authorizeAgentRequest(candidate, env)
      });

      return response || new Response("Not found", {
        status: 404,
        headers: { "Cache-Control": NO_STORE }
      });
    }

    return new Response("Not found", {
      status: 404,
      headers: { "Cache-Control": NO_STORE }
    });
  }
} satisfies ExportedHandler<Env>;