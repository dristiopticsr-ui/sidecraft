# BREVIMO

**BREVIMO** is an independent digital workspace for browser-based tools, AI-assisted workflows, creator utilities and practical web projects. It was previously branded as SIDECRAFT.

- **Production website:** https://brevimo.devs.li/
- **Canonical host:** `brevimo.devs.li`
- **Repository:** https://github.com/dristiopticsr-ui/sidecraft
- **Production branch:** `cloudflare-pages-migration`
- **Cloudflare Pages project:** `sidecraft`
- **Pages document root:** `SIDECRAFT_Starter_Package/`
- **Agent Worker:** `brevimo-agent-runtime`
- **Separate Help Centre:** https://help.devs.li/

This README is the repository-level operating guide. The public URL inventory belongs in `SIDECRAFT_Starter_Package/sitemap.xml`; release and code-change history belongs in [CHANGELOG.md](CHANGELOG.md). Do not put commit history into the XML sitemap.

## 1. Product map

| Area | Route | Purpose |
| --- | --- | --- |
| Main site | `/` | Brand introduction, services and entry points |
| Explore | `/explore` | Directory of workspaces and tools |
| Tools overview | `/tools` | Online utilities overview |
| Creative Tools | `/creative-tools` | Browser-based utility collection |
| Filex AI | `/ai` | AI assistant and workbench |
| AI Image Studio | `/image-studio` | AI image generation |
| Creator Studio | `/creator` | Captions, scripts, hooks and content ideas |
| Creator Growth Lab | `/creator-growth-lab` | Creator research and campaign workflows |
| Flow Studio | `/flow` | AI workflows and mini-tool creation |
| Unmess AI | `/unmess-ai` | Organise rough notes and ideas |
| Paper AI | `/paper-ai` | Focused writing workspace |
| X-Ray | `/xray` | Analyse claims, messages, ideas and code |
| Voice | `/voice` | AI voice and peer-to-peer audio experiences |
| Labs | `/labs` | Experimental tools and requests |
| MAKE | `/make` | Build small task-specific tools |
| HOST | `/host` | Android local web-server project |
| Agent | `/agent` | AI agent, project workspace and connected MCP tools |
| Projects | `/projects` | Public project showcase |
| Games | `/games/` | Public games directory |
| Blox | `/games/blox/` | BREVIMO Blox game experience |
| About | `/about` | Product and studio information |
| Useful Links | `/useful-links` | Curated digital resources |
| Creator profile | `/paras-sanjay-dhamanse.html` | Public creator / project identity page |

### Individual tools

| Route | Purpose |
| --- | --- |
| `/tools/gst-calculator` | Add/remove GST calculation |
| `/tools/image-compressor` | Browser-based image compression |
| `/tools/passport-photo` | Passport-style photo crop and print sheet |
| `/tools/pdf-toolkit` | Local PDF merge, split and rotate |
| `/tools/photo-to-excel` | Table-photo to spreadsheet workflow |
| `/tools/photo-to-pdf` | Combine images into PDF |
| `/tools/qr-code-generator` | QR code creation |
| `/tools/smart-compare` | Text and document comparison |
| `/tools/upi-qr-poster` | UPI QR poster creation |
| `/tools/youtube-metadata-helper` | YouTube title, tag and description helper |

The Help Centre is hosted separately at `help.devs.li`; it must not be added to the `brevimo.devs.li` sitemap. `/work-os` is intentionally marked `noindex,nofollow`. Account/admin pages, local vault pages and the hidden portfolio are not sitemap destinations.

## 2. Architecture

### Static website and Pages Functions

The website document root is `SIDECRAFT_Starter_Package/`. It contains the HTML pages, shared CSS, browser JavaScript, icons, PWA manifest, service worker, redirects, response headers, static routes and Supabase SQL assets.

Cloudflare Pages serves the static frontend and the Pages Functions under `functions/`. Shared request handling is in:

- `functions/_middleware.js` — shared middleware, global HTML asset injection and API route dispatch.
- `functions/_shared/router.js` — text-model provider selection, timeout budget and fallback routing.
- `functions/_shared/ai.js` — shared AI input/output helpers and rate limiting.
- `functions/api/` — feature endpoints for AI chat, Agent/local tools, image generation, workflows, voice, Paper AI, X-Ray, Unmess and other app functions.

The current provider router is designed around Gemini, Groq, OpenRouter and the Cloudflare Workers AI binding. Availability depends on the corresponding Cloudflare binding and secret configuration; a provider listed in code is not a promise of unlimited or free usage.

### Stateful BREVIMO Agent

The standalone Worker is under `agent-runtime/` and is deployed separately from the Pages site.

- Worker name: `brevimo-agent-runtime`
- Worker URL: `https://brevimo-agent-runtime.dristiopticsr.workers.dev`
- Runtime entry: `agent-runtime/src/index.ts`
- Configuration: `agent-runtime/wrangler.jsonc`
- Package checks: `agent-runtime/package.json`

The runtime uses Cloudflare Agents SDK, a SQLite-backed Durable Object per authenticated Supabase user, streamed conversations and MCP server connections. The browser exchanges its signed-in Supabase session for a short-lived Worker session. MCP actions are approval-gated; each requested action needs an explicit user approval. The Agent does not silently inherit ChatGPT's separate connected-app sessions.

The Agent uses the Workers AI binding declared in `wrangler.jsonc`. It is not the same service as the Pages Functions AI provider router.

### Supabase

Supabase provides account authentication and selected application data. The public browser config is in `js/config.js`; its publishable key is public by design. Keep service-role keys, database passwords and server secrets out of browser code and Git.

Database definitions and migrations are under `supabase/`, including the base schema and dated migrations for workflows, game data, profile avatars and traces. Review each migration before applying it to a different Supabase project.

### Browser storage and PWA

- `manifest.json` defines the installable BREVIMO PWA and shortcuts.
- `sw.js` contains the service-worker cache strategy.
- Some utilities are designed to process files locally in the browser.
- Project Vault and other browser-side data have origin/device storage boundaries; do not describe local browser storage as automatic cross-device cloud sync unless the relevant sync feature is enabled and verified.

## 3. Repository map

```text
.
├── README.md                         # Repository and architecture guide
├── CHANGELOG.md                      # Dated shipped and pending changes
├── docs/
│   └── ADS_MONETIZATION_PLAN.md      # Ad placements and non-ad revenue options
├── scripts/
│   ├── check-seo-assets.mjs          # Sitemap/robots/canonical regression check
│   ├── phase1-responsive-audit.mjs   # Responsive QA runner
│   └── sidecraft-playwright-qa.mjs   # Production Playwright QA runner
├── .github/workflows/                # CI, Pages/Worker and app build workflows
├── agent-runtime/                    # Separate Cloudflare Agent Worker
└── SIDECRAFT_Starter_Package/         # Cloudflare Pages document root
    ├── index.html, *.html            # Public/private app pages
    ├── tools/                         # Individual online tool pages
    ├── games/                         # Games directory and Blox experience
    ├── css/                           # Global and feature styles
    ├── js/                            # Frontend controllers and utilities
    ├── functions/                     # Cloudflare Pages Functions
    ├── supabase/                      # SQL schema and migrations
    ├── sitemap.xml                    # Canonical public URL inventory
    ├── robots.txt                     # Crawler rules + sitemap declaration
    ├── _redirects                     # Pretty URLs and legacy redirects
    ├── _routes.json                   # Pages Functions route inclusion
    ├── _headers                       # Security and cache headers
    ├── manifest.json                  # PWA manifest
    └── sw.js                          # Service worker
```

## 4. Production deployment

### Cloudflare Pages

| Setting | Value |
| --- | --- |
| Project | `sidecraft` |
| Production branch | `cloudflare-pages-migration` |
| Root directory | `SIDECRAFT_Starter_Package` |
| Build command | Leave blank for the static site |
| Build output directory | `.` |
| Canonical production URL | `https://brevimo.devs.li` |

A branch/PR preview is not the production hostname. Merge only after the relevant checks pass, then verify the Pages deployment and canonical domain separately.

### Agent Worker

The Worker has its own deploy workflow and configuration. Its required secrets are:

- `SUPABASE_ANON_KEY` — the Supabase anon/publishable key, not service-role.
- `BREVIMO_AGENT_SESSION_SECRET` — a random server-only signing secret of at least 32 characters.

`SUPABASE_URL` is a non-secret Worker variable. The Workers AI binding is declared in `wrangler.jsonc`.

### Build and validation

From `agent-runtime/`:

```bash
npm install
npm run check
npm run build
```

The check runs Wrangler type generation, TypeScript validation, site UI assertions and browser-JavaScript syntax checks. The build also creates a Wrangler dry-run bundle; it does not deploy the Worker.

The repository workflows also cover responsive checks, Playwright production checks, the Agent Worker deployment/readiness workflow and Android package builds. A green static/typecheck job does not replace visual QA on real mobile devices.

## 5. Environment and secret handling

Configure provider credentials only in the appropriate Cloudflare Pages/Worker secret store or provider OAuth flow. Never add real credentials to README files, screenshots, issues, source code or commits.

Common Pages AI settings currently referenced by the source include:

- `GEMINI_API_KEY`
- `GROQ_API_KEY`
- `OPENROUTER_API_KEY`

Cloudflare Workers AI is configured as a binding, not by copying a token into browser JavaScript. Optional backup provider keys are supported by the router for selected providers. Actual active routing is determined by source code and the runtime environment.

The Supabase URL and publishable key in `js/config.js` are browser-visible. Database security must come from Supabase RLS, grants and server-side checks—not from hiding a public key.

## 6. SEO and Google indexing

- Canonical host: `https://brevimo.devs.li`.
- Public canonical URL inventory: `/sitemap.xml`.
- Crawler rules: `/robots.txt`.
- Google Search Console verification files are kept at the site root.
- Sitemap entries must be public, useful, canonical, indexable HTML pages—not API endpoints, duplicate aliases, private account pages or internal change history.
- The `/compare` legacy path redirects to `/tools/smart-compare`; only the latter is in the sitemap.
- `/work-os` is deliberately noindex and is not in the sitemap.
- `/login`, `/register`, `/admin`, `/profile`, `/vault` and `/portfolio` are excluded from public indexing.

Submitting a sitemap is a discovery hint, not a guarantee of crawl or indexing. After deployment, submit `https://brevimo.devs.li/sitemap.xml` in the verified Search Console property and request indexing for a small number of priority URLs. See the official [Google sitemap guide](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap).

If a new public page is added, update its canonical URL, internal links, sitemap and the `scripts/check-seo-assets.mjs` expected route list in the same pull request. If a page is removed or becomes private/noindex, remove it from the sitemap in that same change.

### Future .in domain migration

Do not publish a future .in URL in canonicals or the sitemap until the domain is purchased, DNS/TLS are working and the final host is selected. For the actual move, prepare one canonical host, 301 redirects from the old host, updated canonical and sitemap URLs, Search Console verification/Change of Address where applicable, and updated Supabase OAuth redirect allow-lists and email links. Keep the old domain serving redirects while Google recrawls the move.

## 7. Security and privacy rules

- Never commit `.env`, API secrets, Supabase service-role keys, private tokens, passwords, OTPs or customer records.
- Keep all private data scoped by Supabase RLS and/or the user's authenticated server-side identity.
- Do not treat a hidden route or client-side UI state as an authorization boundary.
- Treat all third-party MCP servers as external services. Verify the provider and review scopes before authorizing a connection.
- The Agent asks for approval before external tool actions. Production deployments, account changes, publishing, deletion and paid actions must have their own explicit approval.
- Do not put sensitive material in local Project Vault unless the feature has an independently verified encryption/security model.

## 8. Monetization status

No ad network is configured by this documentation change. No AdSense client ID, publisher ID or placeholder `ads.txt` value should be invented.

The recommended future model is conservative: start with clearly separated in-page placements on content-rich public pages, keep ads away from interactive controls and file workflows, and compare ad revenue against an optional ad-free Pro tier, usage credits, disclosed affiliate referrals and direct sponsorships. The detailed proposal and excluded ad zones are in [docs/ADS_MONETIZATION_PLAN.md](docs/ADS_MONETIZATION_PLAN.md).

## 9. Change management

Use feature branches and pull requests. Keep these records separate:

- `README.md` — current architecture and operating instructions.
- `CHANGELOG.md` — shipped milestones and pending changes.
- `sitemap.xml` — only indexable public URLs.

A sitemap is not a release log. Never add commit hashes, code changes or deployment notes as sitemap URL entries.
