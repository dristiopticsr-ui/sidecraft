# BREVIMO — Website package

This folder is the **Cloudflare Pages document root** for the BREVIMO website.

For the complete repository architecture, deployment process, security guidance, SEO rules, route inventory and change history, read the repository [README](../README.md) and [CHANGELOG](../CHANGELOG.md).

## Cloudflare Pages settings

- Project: `sidecraft`
- Production branch: `cloudflare-pages-migration`
- Root directory: `SIDECRAFT_Starter_Package`
- Build command: blank
- Build output directory: `.`
- Canonical production URL: `https://brevimo.devs.li`

Cloudflare Pages Functions are deployed from `functions/` as part of the site. The stateful BREVIMO Agent is a separate Worker under the repository root at `agent-runtime/`.

## Page and feature inventory

### Main public pages

- `index.html` — BREVIMO homepage and studio introduction.
- `about.html` — about the studio and its approach.
- `explore.html` — main directory of apps and capabilities.
- `tools.html`, `creative-tools.html` — utility landing pages and collection.
- `projects.html` — public project showcase.
- `useful-links.html` — curated resources.
- `paras-sanjay-dhamanse.html` — public creator/project identity page.

### AI and creation workspaces

- `ai.html` — Filex AI.
- `image-studio.html` — AI Image Studio.
- `creator.html` — captions, scripts, titles and ideas.
- `creator-growth-lab.html` — creator intelligence and campaign workflows.
- `flow.html` — AI workflows and mini tools.
- `unmess-ai.html` — organise rough inputs into clear outputs.
- `paper-ai.html` — focused writing environment.
- `xray.html` — analyse claims, messages, ideas and code.
- `voice.html` — AI voice and peer-to-peer audio.
- `labs.html` — experimental projects and tool requests.
- `make.html` — task-specific mini-app builder.
- `host.html` — Android local web-server project.
- `agent.html` — Agent chat, workspace and connected MCP panel.

### Browser tools

- `tools/gst-calculator.html`
- `tools/image-compressor.html`
- `tools/passport-photo.html`
- `tools/pdf-toolkit.html`
- `tools/photo-to-excel.html`
- `tools/photo-to-pdf.html`
- `tools/qr-code-generator.html`
- `tools/smart-compare.html`
- `tools/upi-qr-poster.html`
- `tools/youtube-metadata-helper.html`

### Games and separate surfaces

- `games/index.html` — games directory.
- `games/blox/index.html` — BREVIMO Blox game.
- `help/index.html` — Help Centre source; served separately on `help.devs.li`.

Private, account and management surfaces include `login.html`, `register.html`, `admin.html`, `profile.html` and `vault.html`. They are not public sitemap destinations. `work-os.html` is intentionally noindex. The hidden portfolio is not to be exposed in the public sitemap or primary navigation.

## Frontend layout

- `css/` — global design system, themes, page layouts, responsive fixes and component styles.
- `js/` — page controllers, shared navigation/runtime, tools, authentication, AI interfaces and app interactions.
- `icons/`, `favicon.svg` — brand and PWA icon assets.
- `manifest.json` — PWA metadata and shortcuts.
- `sw.js` — service worker and cache strategy.

## Pages Functions

Shared dispatch and HTML transformation live in `functions/_middleware.js`. Common AI helpers and provider routing live in `functions/_shared/`.

Current feature API handlers include:

- `/api/ai-chat`, `/api/agent`, `/api/admin-ai`, `/api/autopilot`
- `/api/generate-image`, `/api/image-generate`, `/api/image-prompt-enhance`
- `/api/help-chat`, `/api/paper-ai`, `/api/unmess`, `/api/xray`, `/api/voice`
- `/api/run-workflow`, `/api/workflows`, `/api/site-builder`

Do not put these API paths in the XML sitemap.

## Data and authentication

- `js/config.js` contains the Supabase URL and browser publishable key. A publishable key is not a secret; protect all data with RLS and grants.
- `supabase/schema.sql` and `supabase/migrations/` contain schema and migration history.
- Server-side secrets belong in Cloudflare Pages/Worker secrets, never in committed browser JavaScript.
- Browser-local file processing should remain local where the feature promises local processing.
- Private/admin data requires authenticated server-side checks and database policies.

## SEO maintenance

- `sitemap.xml` lists only canonical, public, indexable routes on `brevimo.devs.li`.
- `robots.txt` declares the sitemap and crawler exclusions.
- `_redirects` normalises legacy routes.
- For each new public HTML page: add a unique title/description, canonical URL, appropriate internal links, and an entry in sitemap.xml.
- Never add auth pages, private vault/admin pages, API endpoints, hidden pages or noindex pages to the sitemap.
- Validate changes with `node scripts/check-seo-assets.mjs` from the repository root.

## Ads

No live ad network is added by this package update. Read [the monetization plan](../docs/ADS_MONETIZATION_PLAN.md) before implementing any ad unit, consent script, publisher ID or `ads.txt` entry. Ad units must not be placed close to upload, download, generate, play, navigation or other interactive controls.
