import * as health from "./health.js";
import * as adminAi from "./admin-ai.js";
import * as aiChat from "./ai-chat.js";
import * as autopilot from "./autopilot.js";
import * as generateImage from "./generate-image.js";
import * as helpChat from "./help-chat.js";
import * as imageGenerate from "./image-generate.js";
import * as imagePromptEnhance from "./image-prompt-enhance.js";
import * as runWorkflow from "./run-workflow.js";
import * as siteBuilder from "./site-builder.js";
import * as unmess from "./unmess.js";
import * as workflows from "./workflows.js";
import * as xray from "./xray.js";

const API_ROUTES = {
  "/api/health": health,
  "/api/admin-ai": adminAi,
  "/api/ai-chat": aiChat,
  "/api/autopilot": autopilot,
  "/api/generate-image": generateImage,
  "/api/help-chat": helpChat,
  "/api/image-generate": imageGenerate,
  "/api/image-prompt-enhance": imagePromptEnhance,
  "/api/run-workflow": runWorkflow,
  "/api/site-builder": siteBuilder,
  "/api/unmess": unmess,
  "/api/workflows": workflows,
  "/api/xray": xray
};

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const path = url.pathname.endsWith("/") ? url.pathname.slice(0, -1) : url.pathname;
  const route = API_ROUTES[path];
  if (!route) {
    return new Response(JSON.stringify({ error: "API route not found", path }), {
      status: 404,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
    });
  }

  const method = context.request.method.toLowerCase();
  const handlerName = "onRequest" + method.charAt(0).toUpperCase() + method.slice(1);
  const handler = route[handlerName];
  if (typeof handler !== "function") {
    return new Response(JSON.stringify({ error: "Method not allowed", path, method }), {
      status: 405,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
    });
  }
  return await handler(context);
}
