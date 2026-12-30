/// <reference types="@cloudflare/workers-types" />

declare namespace Cloudflare {
  interface Env {
    SUPABASE_ANON_KEY: string;
    BREVIMO_AGENT_SESSION_SECRET: string;
  }
}
