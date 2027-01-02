# BREVIMO Agent Runtime

An isolated, stateful AI Agent Worker for BREVIMO. This package stays at the repository root and is deployed as a separate Worker; it does not replace the Cloudflare Pages site or modify the existing AI provider router.

## Open-source components

| Project | Use here | License |
| --- | --- | --- |
| [cloudflare/agents](https://github.com/cloudflare/agents) | Durable Objects agent runtime, per-user sessions and MCP client | MIT |
| [cloudflare/agents/packages/ai-chat](https://github.com/cloudflare/agents/tree/main/packages/ai-chat) — \`@cloudflare/ai-chat\` | Persistent Agent conversations and resumable chat stream | MIT |
| [vercel/ai](https://github.com/vercel/ai) — \`ai\` | Model calls, tool schemas, tool execution and structured inputs | Apache-2.0 |
| [colinhacks/zod](https://github.com/colinhacks/zod) — \`zod\` | Tool input validation | MIT |

Packages are installed as pinned npm dependencies. They are not copied wholesale into the repository. See \`OPEN_SOURCE_NOTICES.md\` for direct dependency attribution.

## What this runtime provides

- A separate SQLite-backed Durable Object for each authenticated Supabase user.
- A persistent Cloud Agent chat history, bounded to the latest 80 messages.
- Streaming Agent responses through the Agents SDK chat endpoint.
- BREVIMO feature lookup and safe calculator tools.
- Private notes scoped to the signed-in user's Agent instance.
- MCP server management: connect, list, reconnect and disconnect.
- Plugin tools are proposal-only in the persistent Cloud Agent. The Agent stores each exact requested tool and input, then requires an explicit Approve or Deny action before executing it.
- The default Agent chat path also wraps connected MCP tools with AI SDK approval gates.
- The runtime has no hard-coded first-party GitHub, Cloudflare or Supabase admin API tools. Those service capabilities are available only through user-connected MCP servers, the provider's granted scopes, and explicit per-action approval. No built-in email or payment tool is shipped.

## Authentication and security

1. The BREVIMO browser sends its current Supabase access token to \`POST /session\`.
2. The Worker validates that token against the Supabase Auth \`/auth/v1/user\` endpoint using the Supabase anon/public key.
3. The Worker signs a five-minute HMAC session token. The raw Supabase access token is not written to localStorage or placed in a WebSocket URL.
4. Agent and API requests verify the signed token and resolve the Durable Object using the signed user ID. Each user's chat and notes remain in that user's own Agent SQLite storage.
5. The browser uses the existing BREVIMO origin only. Runtime API endpoints reject other origins.
6. Plugin connections require an explicit trust checkbox. Only HTTPS URLs on the standard port without embedded credentials or query-string tokens are accepted. The Agents SDK also applies its MCP URL and redirect network policy.
7. MCP OAuth callbacks are pinned to this Agent Worker's own origin. They do not use a caller-supplied callback host.
8. Each plugin tool action stores a one-time pending approval record. The server claims an approval before making the external call, preventing a repeated approval request from executing the same action twice.

MCP tools can read or change data in the external service they connect to. Only connect to a server you trust, inspect every requested action, and approve only actions you intend to run.

## Runtime setup

This is a standard Wrangler project using \`wrangler.jsonc\`. It is intentionally separate from the existing Pages project.

From this directory:

\`\`\`bash
npm install
npm run check
npm run dev
\`\`\`

Before deploying, configure the two Worker secrets:

\`\`\`bash
npx wrangler secret put SUPABASE_ANON_KEY
npx wrangler secret put BREVIMO_AGENT_SESSION_SECRET
\`\`\`

- \`SUPABASE_ANON_KEY\` must be the project's anon/publishable key. Never use the Supabase \`service_role\` key.
- \`BREVIMO_AGENT_SESSION_SECRET\` must be a newly generated random secret of at least 32 characters. Do not commit it or place it in browser code.

The Supabase URL is configured as a non-secret Worker variable in \`wrangler.jsonc\`. The Workers AI binding is declared there as \`AI\`; no separate Gemini, Groq or OpenAI key is required for this runtime.

Build without deploying:

\`\`\`bash
npx wrangler deploy --dry-run --outdir dist
\`\`\`

Deploy the separate Worker only after the build passes and the two secrets are set:

\`\`\`bash
npx wrangler deploy
\`\`\`

The expected runtime endpoint for the connected Cloudflare account is:

\`https://brevimo-agent-runtime.dristiopticsr.workers.dev\`

The existing BREVIMO page uses that endpoint in \`SIDECRAFT_Starter_Package/js/agent-cloud.js\`. Deployment does not alter the primary Pages domain, Pages routes, or existing provider router. The runtime's \`GET /health\` endpoint is the readiness check.

## Browser UI

The existing \`/agent\` workspace adds an opt-in **Persistent Cloud Agent** mode and a **Plugins** panel. The legacy local Agent/project editor stays separate and remains the default mode.

When Cloud mode is enabled, the browser uses the site's current Supabase login and requests a short-lived Agent session. Chat history can be loaded and cleared from the account-scoped runtime. The Plugins panel lists connected servers and discovered tools, and supports reconnect/disconnect.

If the Worker is not deployed or authenticated, the UI reports that state instead of showing a fake online status. The code and CI do not claim the live site integration is working until the Worker is deployed and the sign-in, chat, OAuth callback and tool approval flows are smoke-tested.

## Curated provider catalog

The `/agent` Plugins panel includes these official remote MCP endpoints:

| Provider | Endpoint | Notes |
| --- | --- | --- |
| Cloudflare | `https://mcp.cloudflare.com/mcp` | Cloudflare API tools; authorize a narrowly scoped account/token. |
| GitHub | `https://api.githubcopilot.com/mcp/` | GitHub repository, issue, pull request and Actions tools, subject to granted scopes. |
| Supabase | Project-scoped `https://mcp.supabase.com/mcp` preset | The UI pins this connector to the BREVIMO Supabase project. |
| TinyFish | `https://agent.tinyfish.ai/mcp` | Interactive browser automation; provider wallet usage may apply. |
| Netlify | `https://mcp.netlify.com/mcp` | Netlify site and deployment tools. |
| Vercel | `https://mcp.vercel.com` | Beta in BREVIMO until its OAuth and tool-discovery flow is smoke-tested. |
| PostHog | `https://mcp.posthog.com/mcp` | Product analytics, experiments, flags and error insights. |
| Sentry | `https://mcp.sentry.dev/mcp` | Error triage, performance and project debugging context. |
| Notion | `https://mcp.notion.com/mcp` | Workspace search and content tools based on Notion scopes. |
| Linear | `https://mcp.linear.app/mcp/readonly` | Read-only project/issue context by default. |
| Cloudflare Browser Run | `https://browser.mcp.cloudflare.com/mcp` | Read public pages and capture screenshots; not interactive click automation. |
| Cloudflare Docs | `https://docs.mcp.cloudflare.com/mcp` | Search Cloudflare product documentation and API references. |
| Cloudflare Container | `https://containers.mcp.cloudflare.com/mcp` | Isolated sandbox development environment for testing. |
| Cloudflare DEX | `https://dex.mcp.cloudflare.com/mcp` | Digital Experience Monitoring insights; requires eligible Cloudflare One access. |
| Cloudflare Agents Docs | `https://agents.cloudflare.com/mcp` | Search Agents SDK implementation documentation. |

The catalog search filters providers locally. Connected servers expose their actual discovered tools and OAuth state; the UI does not mark a provider connected until the runtime reports it. A server reconnect action also re-discovers its tools. Remote provider authorization is still required, and providers may reject clients they have not approved. Figma's current remote MCP guidance restricts access to clients in Figma's MCP catalog, so it is deliberately not presented as a ready-to-connect integration here.

## Cost and limitations

- The open-source packages are free under their listed licenses. Model inference, Workers AI, Cloudflare Worker requests and storage still follow the Cloudflare account's plan limits and applicable usage charges. This is not an unlimited free service.
- The built-in runtime does not ship direct GitHub API, Supabase table-write, email-send or payment APIs. Connected MCP servers may expose provider-specific read/write tools; those are governed by provider scopes and explicit approval for every external tool action.
- It does not automatically trust or connect any public MCP server.
- The Agent can propose and execute only tools that are exposed by a connected MCP server and explicitly approved by the user.
- The Worker has not been verified against a live Supabase login or a real third-party MCP OAuth provider until the deployment and smoke-test steps have been completed.


## Windows JARVIS Companion

The Worker can pair up to ten Windows Companion devices per account. The browser generates a 5-minute, single-use pairing key after the signed-in account is authenticated. The Companion claims that key and receives a per-device random token; only the SHA-256 token hash is stored in the Durable Object. The Companion stores the returned credential through Windows Credential Manager (Python Keyring).

The Companion polls using outbound HTTPS only. It does not expose an inbound port on the PC. Pairing and command state is stored in the user's existing Durable Object SQLite database; no new Supabase table or service-role credential is required.

### Desktop routes

| Route | Purpose | Authentication |
|---|---|---|
| `POST /desktop/pair/start` | Issue a one-time 5-minute pairing key | Signed-in BREVIMO session |
| `POST /desktop/pair/claim` | Claim the key and register the Companion | One-time key, limited attempts |
| `GET /desktop/devices` | List paired devices and recent activity | Signed-in BREVIMO session |
| `DELETE /desktop/devices/{id}` | Revoke one device and stop queued work | Signed-in BREVIMO session |
| `GET /desktop/commands/poll` | Fetch one queued command | Device token |
| `POST /desktop/commands/{id}/result` | Return the result of a claimed command | Device token |

### Available Windows actions

The Agent exposes allowlisted `desktop_*` actions for PC status, opening a small list of Windows apps, browser navigation and visible-page reading/clicking/typing, selected-workspace file listing/search/read/write, native text entry, allowlisted keyboard shortcuts and screen-coordinate clicks. The Agent routes write-capable or UI-changing actions through the existing one-action approval record. The browser's **Auto-run safe PC actions** option is opt-in and limited to status checks, opening apps/sites, visible-page reads, and selected-workspace reads/searches. It never auto-approves writing, typing, clicks, keyboard shortcuts or destructive actions.

Files are confined to a user-selected workspace and sensitive extensions/folders are blocked. Browser automation uses a dedicated Edge profile; users sign in themselves. The Companion must never handle passwords, OTPs, API tokens, private keys or recovery codes. Arbitrary shell/PowerShell commands, admin elevation, registry changes, whole-disk search, and reading the user's normal browser profile are intentionally not exposed.

### Speech controls

The Agent page uses browser SpeechRecognition (Chrome/Edge) for explicit tap-to-talk commands in Marathi, Hindi or English, and browser SpeechSynthesis for optional spoken replies. It is not an always-listening wake-word service. A continuously listening wake word would require an explicitly installed and configured local speech engine on the Windows PC; it is not enabled by this web microphone control.

### Optional upstream engines

The Agent page links to official releases for Dodaios (formerly Personal Jarvis), Open Interpreter, Interpreter Workstation, Cua Driver and agent-browser. These are independent upstream projects; they are not copied into, bundled with, or represented as maintained by BREVIMO. See `../open-source/THIRD_PARTY_NOTICES.md` and preserve each upstream release's license, NOTICE, and dependency notices. No paid account, inference provider, or third-party API key is automatically enabled by adding these links.
