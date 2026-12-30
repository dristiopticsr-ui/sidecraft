import { bindings, defineConfig, defineWorker, exports } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

const worker = defineWorker({
  name: "brevimo-agent-runtime",
  entrypoint,
  compatibilityDate: "2026-12-30",
  compatibilityFlags: ["nodejs_compat"],
  observability: { enabled: true },
  exports: {
    BrevimoAgent: exports.durableObject({ storage: "sqlite" })
  }
});

export default defineConfig({
  worker: {
    ...worker,
    env: {
      AI: bindings.ai({ dev: { remote: true } }),
      BrevimoAgent: bindings.durableObject({ worker, exportName: "BrevimoAgent" }),
      SUPABASE_URL: bindings.text("https://vwjykcjzfnbpksgcvojr.supabase.co"),
      SUPABASE_ANON_KEY: bindings.secret(),
      BREVIMO_AGENT_SESSION_SECRET: bindings.secret()
    }
  }
});