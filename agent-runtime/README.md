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
- MCP server management methods are exposed over the authenticated Agent RPC: add, reconnect and remove. Only public HTTPS hostnames on the standard port are accepted; no remote MCP server is connected by default.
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

Then deploy this Worker separately:

```bash
npm run deploy
```

The deployment creates a new Worker named `brevimo-agent-runtime` and a SQLite-backed Durable Object. It does not automatically connect a domain or change BREVIMO's current Pages routes. First verify `GET /health`, then configure a custom Worker route or use its `workers.dev` URL. Only after that should the client example be integrated into the BREVIMO Agent page.

## Client integration example

`src/client-example.ts` shows the intended browser connection. It accepts a Supabase access token, requests a short-lived runtime session, then connects with `AgentClient`. The production site UI is intentionally not switched to this runtime in this change; it should be connected after the Worker has been deployed and smoke-tested.

## Important limits

- Workers AI is a metered Cloudflare service with plan-specific included usage and limits; open-source packages being free does not mean model inference or hosting is unlimited or always free.
- This first runtime only exposes the tools listed above. It cannot change GitHub code, deploy Cloudflare projects, write to Supabase tables, send emails or make payments.
- MCP support is present in the SDK, but no arbitrary public MCP endpoint is automatically trusted or connected.
- The runtime has not yet been deployed or tested against the live BREVIMO Supabase session. Deployment requires the two secrets above and a separate smoke test. The future site UI must obtain explicit user consent before calling `addServer`, show the server's requested tools, and make it possible to disconnect it with `removeServer`.
