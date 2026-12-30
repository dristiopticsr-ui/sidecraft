/// <reference types="@cloudflare/workers-types" />

interface Env {
  AI: Ai;
  BrevimoAgent: DurableObjectNamespace;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  BREVIMO_AGENT_SESSION_SECRET: string;
}