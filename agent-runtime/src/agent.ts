import { AIChatAgent, type OnChatMessageOptions } from "@cloudflare/ai-chat";
import { callable } from "agents";
import { convertToModelMessages, isStepCount, pruneMessages, streamText, tool } from "ai";
import { createAI } from "agents/models/ai-sdk";
import { z } from "zod";
import { findBrevimoFeatures } from "./catalog";

type BrevimoNote = {
  id: string;
  title: string;
  content: string;
  created_at: string;
};

function validateMcpServerUrl(rawUrl: string): string {
  if (rawUrl.length > 2048) throw new Error("MCP server URL is too long.");

  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("Enter a valid MCP server URL.");
  }

  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const isIpLiteral = /^(?:\d{1,3}\.){3}\d{1,3}$/.test(hostname) || hostname.includes(":");
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    (url.port && url.port !== "443") ||
    hostname === "localhost" ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    isIpLiteral
  ) {
    throw new Error("MCP servers must use a public HTTPS hostname on the standard HTTPS port.");
  }

  url.hash = "";
  return url.toString();
}

export class BrevimoAgent extends AIChatAgent<Cloudflare.Env> {
  maxPersistedMessages = 80;
  waitForMcpConnections = true;

  onStart() {
    this.mcp.configureOAuthCallback({
      customHandler: (result) => {
        if (result.authSuccess) {
          return new Response("<script>window.close();</script>", {
            headers: { "content-type": "text/html" },
            status: 200
          });
        }
        return new Response(
          "MCP authentication failed: " + (result.authError || "Unknown error"),
          { headers: { "content-type": "text/plain" }, status: 400 }
        );
      }
    });

    this.sql`CREATE TABLE IF NOT EXISTS brevimo_notes (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`;
  }

  @callable()
  async addServer(name: string, rawUrl: string) {
    const safeName = name.trim().slice(0, 64);
    if (safeName.length < 2) throw new Error("Choose a name with at least two characters.");
    const safeUrl = validateMcpServerUrl(rawUrl);
    return await this.addMcpServer(safeName, safeUrl);
  }

  @callable()
  async reconnectServer(serverId: string) {
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(serverId)) {
      throw new Error("Invalid MCP server ID.");
    }
    return await this.reconnectMcpServer(serverId);
  }

  @callable()
  async removeServer(serverId: string) {
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(serverId)) {
      throw new Error("Invalid MCP server ID.");
    }
    await this.removeMcpServer(serverId);
    return { ok: true };
  }

  async onChatMessage(_onFinish: unknown, options?: OnChatMessageOptions) {
    const cloudflareAI = createAI({ binding: this.env.AI });

    const tools = {
      findBrevimoFeature: tool({
        description: "Find the right existing BREVIMO tool or page for the user's task. Never claim to have opened or run it.",
        inputSchema: z.object({
          query: z.string().min(2).max(120).describe("What the user wants to do")
        }),
        execute: async ({ query }) => findBrevimoFeatures(query)
      }),

      calculate: tool({
        description: "Perform an accurate basic arithmetic calculation.",
        inputSchema: z.object({
          a: z.number().finite(),
          b: z.number().finite(),
          operator: z.enum(["+", "-", "*", "/", "%"])
        }),
        execute: async ({ a, b, operator }) => {
          if (operator === "/" && b === 0) return { ok: false, error: "Cannot divide by zero." };
          if (operator === "%" && b === 0) return { ok: false, error: "Cannot calculate remainder by zero." };

          const operations: Record<string, (left: number, right: number) => number> = {
            "+": (left, right) => left + right,
            "-": (left, right) => left - right,
            "*": (left, right) => left * right,
            "/": (left, right) => left / right,
            "%": (left, right) => left % right
          };

          const result = operations[operator](a, b);
          return Number.isFinite(result)
            ? { ok: true, expression: String(a) + " " + operator + " " + String(b), result }
            : { ok: false, error: "The result is outside the supported numeric range." };
        }
      }),

      saveNote: tool({
        description: "Save a private note in this signed-in user's BREVIMO agent workspace. Always ask the user to approve before saving.",
        inputSchema: z.object({
          title: z.string().min(1).max(100),
          content: z.string().min(1).max(3000)
        }),
        needsApproval: async () => true,
        execute: async ({ title, content }) => {
          const id = crypto.randomUUID();
          const createdAt = new Date().toISOString();

          this.sql`INSERT INTO brevimo_notes (id, title, content, created_at)
            VALUES (${id}, ${title}, ${content}, ${createdAt})`;

          return { ok: true, id, title, createdAt };
        }
      }),

      listNotes: tool({
        description: "List this signed-in user's saved BREVIMO notes. Notes are isolated per user.",
        inputSchema: z.object({
          search: z.string().max(80).optional()
        }),
        execute: async ({ search }) => {
          const pattern = "%" + (search?.trim() || "") + "%";
          const rows = this.sql<BrevimoNote>`SELECT id, title, content, created_at
            FROM brevimo_notes
            WHERE title LIKE ${pattern} OR content LIKE ${pattern}
            ORDER BY created_at DESC
            LIMIT 20`;

          return { count: rows.length, notes: rows };
        }
      }),

      deleteNote: tool({
        description: "Delete one of this user's saved notes. Always ask the user to approve before deleting.",
        inputSchema: z.object({
          id: z.string().uuid()
        }),
        needsApproval: async () => true,
        execute: async ({ id }) => {
          this.sql`DELETE FROM brevimo_notes WHERE id = ${id}`;
          const changes = this.sql<{ count: number }>`SELECT changes() AS count`;
          return { ok: true, deleted: Number(changes[0]?.count || 0) > 0 };
        }
      })
    };

    const mcpTools = this.mcp.getAITools();
    const availableTools = { ...mcpTools, ...tools };

    const result = streamText({
      abortSignal: options?.abortSignal,
      model: cloudflareAI("@cf/meta/llama-3.3-70b-instruct-fp8-fast"),
      instructions: [
        "You are BREVIMO Agent, a careful, practical assistant inside BREVIMO.",
        "Reply in the language used by the user, including Marathi when appropriate.",
        "Use the available tools when they materially help. You may call multiple tools in one turn.",
        "Only say a note was saved or deleted after the corresponding tool execution succeeds.",
        "Saving and deleting notes always require the user's explicit approval.",
        "Finding a BREVIMO feature only recommends its page; it does not navigate, click or run it.",
        "Do not claim access to GitHub, Cloudflare, Supabase, email, payments or the user's device.",
        "Never request or reveal passwords, API keys, access tokens or other secrets.",
        "Be clear about uncertainty and distinguish plans from completed actions."
      ].join(" "),
      messages: pruneMessages({
        messages: await convertToModelMessages(this.messages, { tools: availableTools }),
        toolCalls: "before-last-2-messages",
        reasoning: "before-last-message"
      }),
      tools: availableTools,
      stopWhen: isStepCount(8)
    });

    return result.toUIMessageStreamResponse();
  }
}