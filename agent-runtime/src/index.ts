import { getAgentByName, routeAgentRequest } from "agents";
import { BrevimoAgent } from "./agent";
import { createAgentSession, getVerifiedAgentUserId } from "./session";

export { BrevimoAgent };

const SITE_ORIGINS = new Set([
  "https://brevimo.devs.li",
  "https://feat-brevimo-agent-runtime.sidecraft.pages.dev"
]);
const NO_STORE = "no-store";

function isAllowedSiteOrigin(origin: string | undefined): origin is string {
  return typeof origin === "string" && SITE_ORIGINS.has(origin);
}

function corsHeaders(origin: string | undefined, methods = "GET, POST, DELETE, OPTIONS"): Headers {
  const headers = new Headers({
    "Cache-Control": NO_STORE,
    "X-Content-Type-Options": "nosniff"
  });
  if (isAllowedSiteOrigin(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", methods);
    headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    headers.set("Access-Control-Max-Age", "600");
    headers.set("Vary", "Origin");
  }
  return headers;
}

function jsonResponse(
  body: unknown,
  status = 200,
  origin?: string,
  methods?: string
): Response {
  const headers = corsHeaders(origin, methods);
  headers.set("Content-Type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(body), { status, headers });
}

function errorMessage(error: unknown): string {
  const value = error instanceof Error ? error.message : "Request could not be completed.";
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 400);
}

function rejectAgentRequest(status: 401 | 403, origin?: string): Response {
  return jsonResponse(
    { error: status === 401 ? "Agent session missing or expired." : "This request is not allowed." },
    status,
    origin
  );
}

async function getAuthorizedAgent(
  request: Request,
  env: Cloudflare.Env,
  origin: string | undefined
): Promise<{ userId: string; agent: BrevimoAgent } | Response> {
  if (!isAllowedSiteOrigin(origin)) return rejectAgentRequest(403, origin);

  const userId = await getVerifiedAgentUserId(request, env);
  if (!userId) return rejectAgentRequest(401, origin);

  try {
    const agent = await getAgentByName(env.BrevimoAgent, userId) as unknown as BrevimoAgent;
    return { userId, agent };
  } catch {
    return jsonResponse({ error: "The user's agent session could not be opened." }, 503, origin);
  }
}

async function readJson(request: Request): Promise<Record<string, unknown>> {
  const length = Number(request.headers.get("Content-Length") || "0");
  if (length > 20000) throw new Error("Request body is too large.");
  const value = await request.json() as unknown;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Request body must be a JSON object.");
  }
  return value as Record<string, unknown>;
}

async function authorizeAgentRequest(
  request: Request,
  env: Cloudflare.Env
): Promise<Request | Response> {
  const path = new URL(request.url).pathname.split("/").filter(Boolean);

  // OAuth providers return to the per-user callback route. The Agents SDK
  // validates its one-time OAuth state before accepting the callback.
  if (
    path[0] === "agents" &&
    path[1] === "brevimo-agent" &&
    path.length === 4 &&
    path[3] === "callback" &&
    request.method === "GET" &&
    /^[a-f0-9-]{10,128}$/i.test(path[2])
  ) {
    return request;
  }

  if (!isAllowedSiteOrigin(request.headers.get("Origin") || undefined)) {
    return rejectAgentRequest(403, request.headers.get("Origin") || undefined);
  }

  const userId = await getVerifiedAgentUserId(request, env);
  if (!userId || path[0] !== "agents" || path[1] !== "brevimo-agent" || path[2] !== userId) {
    return rejectAgentRequest(401, request.headers.get("Origin") || undefined);
  }

  return request;
}

export default {
  async fetch(request: Request, env: Cloudflare.Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || undefined;

    if (request.method === "OPTIONS") {
      if (!isAllowedSiteOrigin(origin)) return new Response(null, { status: 403 });
      return new Response(null, {
        status: 204,
        headers: corsHeaders(origin)
      });
    }

    if (url.pathname === "/health" && request.method === "GET") {
      const configuration = {
        supabaseUrl: Boolean(env.SUPABASE_URL),
        supabaseAnonKey: Boolean(env.SUPABASE_ANON_KEY),
        sessionSecret: Boolean(env.BREVIMO_AGENT_SESSION_SECRET)
      };
      const ready = Object.values(configuration).every(Boolean);
      return jsonResponse({
        ok: ready,
        service: "BREVIMO Agent Runtime",
        configuration,
        statefulConversations: true,
        persistentHistory: true,
        pluginToolsRequireApproval: true,
        supabaseSessionBridge: true
      }, ready ? 200 : 503, origin);
    }

    if (url.pathname === "/session" && request.method === "POST") {
      if (!isAllowedSiteOrigin(origin)) return jsonResponse({ error: "Origin not allowed." }, 403, origin);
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

    // Browser-authenticated one-time pairing. The key is short-lived and single-use.
    if (url.pathname === "/desktop/pair/start" && request.method === "POST") {
      const authorized = await getAuthorizedAgent(request, env, origin);
      if (authorized instanceof Response) return authorized;
      try {
        return jsonResponse(await authorized.agent.createDesktopPairingCode(authorized.userId), 200, origin);
      } catch (error) {
        return jsonResponse({ error: errorMessage(error) }, 422, origin);
      }
    }

    if (url.pathname === "/desktop/pair/claim" && request.method === "POST") {
      try {
        const body = await readJson(request);
        const pairingKey = String(body.pairingKey || "");
        const pairParts = pairingKey.split(".");
        if (pairParts.length !== 2 || !/^[0-9a-f-]{36}$/i.test(pairParts[0]) ||
            pairParts[1].length !== 8 || ![...pairParts[1]].every((character) => character >= "0" && character <= "9")) {
          return jsonResponse({ error: "Invalid pairing key." }, 400);
        }
        const [userId, code] = pairParts;
        const agent = await getAgentByName(env.BrevimoAgent, userId) as unknown as BrevimoAgent;
        const result = await agent.claimDesktopPairing(userId, code, String(body.deviceName || "Windows PC"));
        return jsonResponse(result);
      } catch (error) {
        return jsonResponse({ error: errorMessage(error) }, 422);
      }
    }

    if (url.pathname === "/desktop/devices" && request.method === "GET") {
      const authorized = await getAuthorizedAgent(request, env, origin);
      if (authorized instanceof Response) return authorized;
      return jsonResponse({ devices: authorized.agent.getDesktopDevices() }, 200, origin);
    }

    const desktopPath = url.pathname.split("/").filter(Boolean);
    if (desktopPath.length === 3 && desktopPath[0] === "desktop" && desktopPath[1] === "devices" &&
        /^[0-9a-f-]{36}$/i.test(desktopPath[2]) && request.method === "DELETE") {
      const authorized = await getAuthorizedAgent(request, env, origin);
      if (authorized instanceof Response) return authorized;
      try {
        await authorized.agent.revokeDesktopDevice(desktopPath[2]);
        return jsonResponse({ ok: true, devices: authorized.agent.getDesktopDevices() }, 200, origin);
      } catch (error) {
        return jsonResponse({ error: errorMessage(error) }, 422, origin);
      }
    }

    // The Companion maintains an outbound HTTPS connection; no inbound PC port is exposed.
    const rawDeviceBearer = request.headers.get("Authorization") || "";
    const deviceToken = rawDeviceBearer.startsWith("Bearer ") ? rawDeviceBearer.slice(7).trim() : "";
    const deviceParts = deviceToken.split(".");
    const deviceAuthorized = deviceParts.length === 3 &&
      /^[0-9a-f-]{36}$/i.test(deviceParts[0]) &&
      /^[0-9a-f-]{36}$/i.test(deviceParts[1]) &&
      /^[A-Za-z0-9_-]{40,64}$/.test(deviceParts[2]);
    if (deviceAuthorized) {
      const [userId, deviceId, secret] = deviceParts;
      const resultPath = desktopPath.length === 4 && desktopPath[0] === "desktop" &&
        desktopPath[1] === "commands" && desktopPath[3] === "result" &&
        /^[0-9a-f-]{36}$/i.test(desktopPath[2]);
      if (url.pathname === "/desktop/commands/poll" && request.method === "GET") {
        try {
          const agent = await getAgentByName(env.BrevimoAgent, userId) as unknown as BrevimoAgent;
          return jsonResponse(await agent.pollDesktopCommand(deviceId, secret));
        } catch (error) {
          return jsonResponse({ error: errorMessage(error) }, 401);
        }
      }
      if (resultPath && request.method === "POST") {
        try {
          const body = await readJson(request);
          const agent = await getAgentByName(env.BrevimoAgent, userId) as unknown as BrevimoAgent;
          await agent.completeDesktopCommand(deviceId, secret, desktopPath[2], body.success === true, body.result ?? {});
          return jsonResponse({ ok: true });
        } catch (error) {
          return jsonResponse({ error: errorMessage(error) }, 401);
        }
      }
    }

    if (url.pathname === "/mcp/servers" || url.pathname.startsWith("/mcp/servers/")) {
      const authorized = await getAuthorizedAgent(request, env, origin);
      if (authorized instanceof Response) return authorized;
      const { agent } = authorized;

      if (url.pathname === "/mcp/servers" && request.method === "GET") {
        return jsonResponse(await agent.getPluginState(), 200, origin);
      }

      if (url.pathname === "/mcp/servers" && request.method === "POST") {
        try {
          const body = await readJson(request);
          const name = String(body.name || "").trim();
          const serverUrl = String(body.url || "").trim();
          if (body.userConsent !== true) {
            return jsonResponse({ error: "Confirm that you trust this MCP server before connecting it." }, 400, origin);
          }
          if (name.length < 2 || name.length > 64) {
            return jsonResponse({ error: "Plugin name must be between 2 and 64 characters." }, 400, origin);
          }
          if (serverUrl.length > 2048) {
            return jsonResponse({ error: "Plugin URL is too long." }, 400, origin);
          }
          const result = await agent.addServer(name, serverUrl);
          return jsonResponse({
            ok: true,
            connection: result,
            plugins: await agent.getPluginState()
          }, 200, origin);
        } catch (error) {
          return jsonResponse({ error: errorMessage(error) }, 422, origin);
        }
      }

      const parts = url.pathname.split("/").filter(Boolean);
      const serverId = parts[2] || "";
      if (parts.length === 4 && parts[3] === "reconnect" && request.method === "POST") {
        try {
          const connection = await agent.reconnectServer(serverId);
          return jsonResponse({
            ok: true,
            connection,
            plugins: await agent.getPluginState()
          }, 200, origin);
        } catch (error) {
          return jsonResponse({ error: errorMessage(error) }, 422, origin);
        }
      }

      if (parts.length === 3 && request.method === "DELETE") {
        try {
          await agent.removeServer(serverId);
          return jsonResponse({ ok: true, plugins: await agent.getPluginState() }, 200, origin);
        } catch (error) {
          return jsonResponse({ error: errorMessage(error) }, 422, origin);
        }
      }

      return jsonResponse({ error: "Method not allowed." }, 405, origin);
    }

    if (url.pathname === "/chat/history" && request.method === "GET") {
      const authorized = await getAuthorizedAgent(request, env, origin);
      if (authorized instanceof Response) return authorized;
      return jsonResponse({ messages: await authorized.agent.getAgentChatHistory() }, 200, origin);
    }

    if (url.pathname === "/chat/pending" && request.method === "GET") {
      const authorized = await getAuthorizedAgent(request, env, origin);
      if (authorized instanceof Response) return authorized;
      return jsonResponse({ actions: await authorized.agent.getPendingAgentActions() }, 200, origin);
    }

    if (url.pathname === "/chat/tasks" && request.method === "GET") {
      const authorized = await getAuthorizedAgent(request, env, origin);
      if (authorized instanceof Response) return authorized;
      return jsonResponse({ tasks: authorized.agent.getAgentTasks() }, 200, origin);
    }

    const taskActionMatch = url.pathname.match(/^\/chat\/tasks\/([0-9a-f-]{36})\/(cancel|retry)$/i);
    if (taskActionMatch && request.method === "POST") {
      const authorized = await getAuthorizedAgent(request, env, origin);
      if (authorized instanceof Response) return authorized;
      try {
        const [, taskId, action] = taskActionMatch;
        const result = action.toLowerCase() === "cancel"
          ? await authorized.agent.cancelAgentTask(taskId)
          : await authorized.agent.retryAgentTask(taskId);
        return jsonResponse(result, 200, origin);
      } catch (error) {
        return jsonResponse({ error: errorMessage(error) }, 422, origin);
      }
    }

    if (url.pathname === "/chat/message" && request.method === "POST") {
      const authorized = await getAuthorizedAgent(request, env, origin);
      if (authorized instanceof Response) return authorized;
      try {
        const body = await readJson(request);
        const message = String(body.message || "").trim();
        if (message.length < 2 || message.length > 5000) {
          return jsonResponse({ error: "Message must be between 2 and 5,000 characters." }, 400, origin);
        }
        return jsonResponse(await authorized.agent.sendAgentMessage(message), 200, origin);
      } catch (error) {
        return jsonResponse({ error: errorMessage(error) }, 422, origin);
      }
    }

    if (url.pathname === "/chat/approval" && request.method === "POST") {
      const authorized = await getAuthorizedAgent(request, env, origin);
      if (authorized instanceof Response) return authorized;
      try {
        const body = await readJson(request);
        const requestId = String(body.requestId || "");
        if (typeof body.approved !== "boolean") {
          return jsonResponse({ error: "An explicit approve or deny decision is required." }, 400, origin);
        }
        return jsonResponse(
          await authorized.agent.resolveAgentAction(requestId, body.approved),
          200,
          origin
        );
      } catch (error) {
        return jsonResponse({ error: errorMessage(error) }, 422, origin);
      }
    }

    if (url.pathname === "/chat/history" && request.method === "DELETE") {
      const authorized = await getAuthorizedAgent(request, env, origin);
      if (authorized instanceof Response) return authorized;
      await authorized.agent.clearAgentChatHistory();
      return jsonResponse({ ok: true, messages: [] }, 200, origin);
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
} satisfies ExportedHandler<Cloudflare.Env>;
