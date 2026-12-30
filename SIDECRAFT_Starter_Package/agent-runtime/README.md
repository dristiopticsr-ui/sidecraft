# BREVIMO Agent Runtime

An isolated, stateful AI-agent Worker for BREVIMO. This is a separate runtime package; it does not replace the existing Cloudflare Pages site or change its current AI provider router.

## Why this exists

The existing Pages Functions can answer requests and route among configured model providers. This Worker adds a different capability: a durable agent session that can call validated server-side tools, continue through multiple tool steps, persist conversation history, and resume streaming after a connection interruption.

## Open-source components selected

| Project | Use here | License |
| --- | --- | --- |
| [cloudflare/agents](https://github.com/cloudflare/agents) | Durable Objects agent runtime, user-scoped sessions, MCP client foundation | MIT |
| [cloudflare/agents](https://github.com/cloudflare/agents/tree/main/packages/ai-chat) — `@cloudflare/ai-chat` | Persistent conversations and resumable chat streaming | MIT |
| [vercel/ai](https://github.com/vercel/ai) — `ai` | Tool schemas, multi-step tool loop, streamed model responses | Apache-2.0 |
| [colinhacks/zod](https://github.com/colinhacks/zod) — `zod` | Validate tool inputs before execution | MIT |

These are installed as pinned npm dependencies, not copied wholesale into this repository. Their notices remain with the installed packages.

## Included capabilities

- Per-Supabase-user Durable Object instance: one user's conversation and notes are not shared with another user.
- Persistent chat history with a bounded history window.
- Streaming responses with request cancellation and resumable chat support from the Agents Chat layer.
- Multi-step tool execution, capped at eight model/tool steps per turn.
- BREVIMO feature finder, safe calculator, private notes list, save and delete tools.
- Save and delete tools pause for explicit AI SDK approval before execution.
- MCP server management is exposed through authenticated endpoints: add, reconnect, list and disconnect. Only standard-port HTTPS hosts without embedded credentials or query-string tokens are accepted; the official Agents SDK validates URLs and redirects against its network policy. OAuth callbacks are fixed to this Agent Worker origin rather than a caller-supplied redirect host. No remote MCP server is connected by default.
- A separate account-scoped chat API stores the latest 80 messages in the user's Agent SQLite instance. The local Agent chat/editor remains available as a separate mode.
- MCP calls proposed by the persistent Cloud Agent are recorded as pending actions. A user must approve or deny each exact request; the backend claims the approval before calling the external tool to prevent replay.
- The AI model uses the Cloudflare Workers AI binding. No separate Gemini/Groq/OpenAI key is required for this runtime.

## Security design

1. The browser sends its existing Supabase access token to `POST /session`.
2. The Worker validates that token with the Supabase Auth `/auth/v1/user` endpoint.
3. The Worker signs a short-lived (five-minute) HMAC session token. The raw Supabase access token is not put in the WebSocket URL.
4. Agent requests must include the signed token and the URL's agent instance name must match the authenticated Supabase user ID.
5. Saving or deleting a note requires approval. Note data is stored in the user's own Durable Object SQLite storage.
6. No GitHub, Cloudflare account, Supabase database write, email or payment tool is enabled.

The session token is carried as a query parameter because browser WebSocket handshakes cannot set custom Authorization headers. It expires after five minutes, is never logged by this code, and must be refreshed through `POST /session` before reconnecting. Do not log full request URLs.

## Runtime setup

This package uses Cloudflare's current `cf` CLI and a separate `cloudflare.config.ts`; it deliberately does not add a Wrangler configuration to the existing Pages project.

From this directory:

```bash
npm install
npm run check
npm run dev
```

Before deploying, configure these Worker secrets in Cloudflare:

- `SUPABASE_ANON_KEY`: the project's **anon/public** Supabase key. Do not use the `service_role` key.
- `BREVIMO_AGENT_SESSION_SECRET`: a newly generated random secret with at least 32 characters. Keep it private and never commit it.

The Supabase URL is configured in `cloudflare.config.ts` for the existing project reference. If the Supabase project changes, update it there.

Then deploy this Worker separately. The runtime Worker is expected at `https://brevimo-agent-runtime.dristiopticsr.workers.dev` when the account's existing workers.dev subdomain is `dristiopticsr`:

```bash
npm run deploy
```

The deployment creates a new Worker named `brevimo-agent-runtime` and a SQLite-backed Durable Object. It does not automatically connect a domain or change BREVIMO's current Pages routes. First verify `GET /health`, then configure a custom Worker route or use its `workers.dev` URL. Only after that should the client example be integrated into the BREVIMO Agent page.

## Client integration example

`src/client-example.ts` shows the intended browser connection. It accepts a Supabase access token, requests a short-lived runtime session, then connects with `AgentClient`. The existing BREVIMO Agent workspace includes an opt-in Persistent Cloud Agent mode and a Plugins panel. It calls this runtime only when the user selects Cloud mode. The legacy local Agent / project editor remains the default mode.

## Important limits

- Workers AI is a metered Cloudflare service with plan-specific included usage and limits; open-source packages being free does not mean model inference or hosting is unlimited or always free.
- This first runtime only exposes the tools listed above. It cannot change GitHub code, deploy Cloudflare projects, write to Supabase tables, send emails or make payments.
- MCP support is present in the SDK, but no arbitrary public MCP endpoint is automatically trusted or connected.
- The source and UI changes must pass CI before merge. Deployment requires the two Worker secrets above and a separate smoke test. Plugin connection requires a visible consent checkbox; each individual plugin tool execution requires a separate approval. Do not approve tools from servers you do not trust.


## Browser UI

The existing `/agent` page adds an opt-in **Persistent Cloud Agent** mode and **Plugins** tab. Cloud mode uses the site's current Supabase session and obtains a short-lived Worker session. It does not write the raw Supabase access token to localStorage or to a WebSocket URL. Cloud chat history is stored in the user's isolated Agent SQLite database; the legacy local Agent mode and project editor stay separate.

The Plugins panel supports connect/list/reconnect/disconnect for remote MCP servers. Connecting requires the user's explicit trust checkbox. The Cloud Agent only proposes an external tool call; the tool's exact name and arguments are shown and require an explicit Approve or Deny action. Each approval request is one-time.

`GET /health` is a public readiness check. If the Worker is not deployed, the UI reports that state rather than showing fake online status.
