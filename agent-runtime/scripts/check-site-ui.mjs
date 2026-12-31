import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const site = path.resolve(here, "../../SIDECRAFT_Starter_Package");
const htmlPath = path.join(site, "agent.html");
const cloudScript = path.join(site, "js/agent-cloud.js");
const legacyScript = path.join(site, "js/agent.js");
const stylePath = path.join(site, "css/agent-plugins.css");
const productStylePath = path.join(site, "css/product-system.css");
const voiceScript = path.join(site, "js/voice.js");
const creatorScript = path.join(site, "js/creator.js");
const creatorHtmlPath = path.join(site, "creator.html");
const agentApiPath = path.join(site, "functions/api/agent.js");
const voiceApiPath = path.join(site, "functions/api/voice.js");
const aiChatApiPath = path.join(site, "functions/api/ai-chat.js");

function fail(message) {
  console.error("BREVIMO Agent UI check failed: " + message);
  process.exitCode = 1;
}

for (const file of [
  htmlPath, cloudScript, legacyScript, stylePath, productStylePath,
  voiceScript, creatorScript, creatorHtmlPath, agentApiPath, voiceApiPath, aiChatApiPath
]) {
  if (!fs.existsSync(file)) fail("Missing required file: " + path.relative(site, file));
}
if (process.exitCode) process.exit(1);

const html = fs.readFileSync(htmlPath, "utf8");
const pluginScript = fs.readFileSync(cloudScript, "utf8");
const requiredIds = [
  "agent-cloud-mode",
  "agent-cloud-history",
  "agent-cloud-clear",
  "agent-plugin-connect-form",
  "agent-plugin-name",
  "agent-plugin-url",
  "agent-plugin-consent",
  "agent-plugin-list",
  "agent-plugin-tools",
  "panel-plugins",
  "tab-plugins",
  "agent-plugin-search",
  "agent-plugin-filter-count",
  "agent-plugin-no-results",
  "agent-connection-principles"
];

for (const id of requiredIds) {
  if (!html.includes('id="' + id + '"')) fail("Missing UI element id: " + id);
}

const creatorHtml = fs.readFileSync(creatorHtmlPath, "utf8");
const creatorCss = fs.readFileSync(productStylePath, "utf8");
const agentScript = fs.readFileSync(legacyScript, "utf8");
const agentApi = fs.readFileSync(agentApiPath, "utf8");
const voiceBrowser = fs.readFileSync(voiceScript, "utf8");
const voiceApi = fs.readFileSync(voiceApiPath, "utf8");
const aiChatApi = fs.readFileSync(aiChatApiPath, "utf8");
const creatorTabs = [...creatorHtml.matchAll(/data-tool=["']([^"']+)["']/g)].map((match) => match[1]);
if (!creatorHtml.includes("/css/product-system.css?v=20261231-2")) fail("Creator Studio stylesheet cache version is stale.");

if (creatorTabs.length !== 8) fail("Creator Studio should expose all eight generator tabs.");
if (!creatorCss.includes(".creator-tabs") || !creatorCss.includes("grid-template-columns: minmax(0, 1fr) !important")) {
  fail("Creator Studio mobile tabs must stack vertically without horizontal scrolling.");
}
if (!agentScript.includes("chat.projectId") || !agentScript.includes('previewFrame.srcdoc = ""')) {
  fail("Agent chats must be bound to isolated projects and clear stale previews.");
}
if (!agentScript.includes("const primaryHtml = savedNow.find")) {
  fail("Agent must preview the entry HTML generated for the current project.");
}
if (!agentScript.includes("savedActiveFiles") || !agentScript.includes("Load this conversation")) {
  fail("Agent must preserve legacy files and restore chat state before binding a project.");
}
if (!pluginScript.includes("function isLocalProjectBuildRequest(prompt)")) {
  fail("Persistent Cloud Agent must hand app/file builds to the Local Project Builder.");
}
if (!pluginScript.includes("sc_agent_pending_local_prompt")) {
  fail("Cloud-to-local app build handoff must preserve the user's prompt.");
}
if (!agentApi.includes("function isFileRequest(prompt)")) fail("Agent file delivery intent detector is missing.");
if (!agentApi.includes("tayaar kar") || !agentApi.includes("dya")) {
  fail("Agent file detection must support common Marathi transliterations.");
}
if (!voiceBrowser.includes("function playStreamingSpeech(response, controller)")) {
  fail("Filex Voice must play TTS as an audio stream when supported.");
}
if (!voiceBrowser.includes('mode: "voice"')) fail("Filex Voice must request concise spoken answers.");
if (!voiceBrowser.includes("MediaSource.isTypeSupported(mimeType)")) {
  fail("Filex Voice must retain a buffered playback fallback for browsers without MediaSource.");
}
if (!voiceApi.includes("/stream?output_format=mp3_44100_128") || !voiceApi.includes('model_id: "eleven_v4"')) {
  fail("Filex Voice API must use ElevenLabs HTTP streaming with the Marathi-capable v4 model.");
}
if (!voiceApi.includes("X-Accel-Buffering") || !voiceApi.includes("new Response(response.body")) {
  fail("Filex Voice API must pass through the streamed response body without buffering it.");
}
if (!aiChatApi.includes('voice: "You are Filex in a spoken conversation.') || !aiChatApi.includes('selectedMode === "voice" ? 320')) {
  fail("Filex Voice must use a concise low-token response mode.");
}

const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map((match) => match[1]);
const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
if (duplicates.length) fail("Duplicate HTML id(s): " + [...new Set(duplicates)].join(", "));

if (!html.includes("/css/agent-plugins.css")) fail("Plugin stylesheet is not linked.");
if (!html.includes("/js/agent-cloud.js")) fail("Cloud Agent browser controller is not linked.");

const expectedPresets = {
  cloudflare: "https://mcp.cloudflare.com/mcp",
  github: "https://api.githubcopilot.com/mcp/",
  supabase: "https://mcp.supabase.com/mcp?project_ref=vwjykcjzfnbpksgcvojr&read_only=false&features=docs%2Cdatabase%2Cdebugging%2Cdevelopment%2Cfunctions%2Cbranching%2Cfeedback%2Cnotebooks%2Cstorage",
  tinyfish: "https://agent.tinyfish.ai/mcp",
  netlify: "https://mcp.netlify.com/mcp",
  vercel: "https://mcp.vercel.com",
  posthog: "https://mcp.posthog.com/mcp",
  sentry: "https://mcp.sentry.dev/mcp",
  notion: "https://mcp.notion.com/mcp",
  linear: "https://mcp.linear.app/mcp/readonly",
  "cf-docs": "https://docs.mcp.cloudflare.com/mcp",
  "cf-container": "https://containers.mcp.cloudflare.com/mcp",
  "cf-dex": "https://dex.mcp.cloudflare.com/mcp",
  "cf-agents": "https://agents.cloudflare.com/mcp"
};
for (const [id, endpoint] of Object.entries(expectedPresets)) {
  if (!html.includes('data-plugin-preset="' + id + '"')) fail("Missing catalog preset: " + id);
  if (!pluginScript.includes('url: "' + endpoint + '"')) fail("Missing official MCP endpoint for: " + id);
}
if (!pluginScript.includes("function filterPluginPresets()")) fail("Plugin catalog search handler is missing.");
if (!pluginScript.includes("function splitStructuredContent(value)")) fail("Structured response parser is missing.");
if (!pluginScript.includes("function renderStructuredCard(payload, interactive = true)")) fail("Structured UI card renderer is missing.");
for (const type of ["plan", "choices", "form", "chart", "table"]) {
  if (!pluginScript.includes('"' + type + '"')) fail("Structured response type is missing: " + type);
}
if (!pluginScript.includes("Allow once · Run this step")) fail("Single-action approval wording is missing.");
if (!pluginScript.includes("authorization needed")) fail("Provider authorization status is not surfaced.");
if (pluginScript.includes("innerHTML")) fail("Structured cards must not inject untrusted HTML.");
if (!html.includes("BREVIMO cannot import your ChatGPT app connections")) fail("Separate ChatGPT and BREVIMO authorization notice is missing.");
const agentRuntime = fs.readFileSync(path.join(path.dirname(here), "src/agent.ts"), "utf8");
if (!agentRuntime.includes("hasMultiStepIntent")) fail("Plan-first task gate is missing.");
if (!agentRuntime.includes("Do not execute tools, browse, change data")) fail("Read-only planning phase is missing.");
if (!agentRuntime.includes("Start this plan")) fail("Plan confirmation choice is missing.");

if (!html.includes('data-prompt="I want to operate a website.')) fail("Website Operator starter prompt is missing.");
if (!html.includes('data-prompt="I want you to change code on a website')) fail("Website Code Agent starter prompt is missing.");
if (!pluginScript.includes("function appendChatMessage(role, content, meta, options = {})")) fail("Cloud Agent chat message renderer is missing.");
if (!pluginScript.includes("agent-chat-link")) fail("Secure setup link renderer is missing.");
if (!fs.readFileSync(path.join(path.dirname(here), "src/agent.ts"), "utf8").includes("function findBrowserProfileSetupUrl")) fail("TinyFish profile setup handoff gate is missing.");
if (!fs.readFileSync(path.join(path.dirname(here), "src/agent.ts"), "utf8").includes("JSON.parse(trimmed)")) fail("TinyFish structured profile setup output parsing is missing.");
if (!pluginScript.includes('tinyfish: { name: "TinyFish", url: "https://agent.tinyfish.ai/mcp" }')) fail("TinyFish Website Operator preset is missing.");
if (pluginScript.includes('url: "https://browser.mcp.cloudflare.com/mcp"')) fail("Do not expose the undocumented Cloudflare Browser Run endpoint.");


for (const script of [cloudScript, legacyScript, voiceScript, creatorScript]) {
  const checked = spawnSync(process.execPath, ["--check", script], { encoding: "utf8" });
  if (checked.status !== 0) {
    fail(path.basename(script) + " syntax error:\n" + (checked.stderr || checked.stdout || ""));
  }
}

for (const script of [agentApiPath, voiceApiPath, aiChatApiPath]) {
  const checked = spawnSync(process.execPath, ["--input-type=module", "--check"], {
    input: fs.readFileSync(script, "utf8"),
    encoding: "utf8"
  });
  if (checked.status !== 0) {
    fail(path.basename(script) + " module syntax error:\n" + (checked.stderr || checked.stdout || ""));
  }
}

if (process.exitCode) process.exit(1);
console.log("BREVIMO Agent, Voice and Creator checks passed: project isolation, file handoff, streaming voice, mobile tabs, unique IDs and JavaScript syntax.");
