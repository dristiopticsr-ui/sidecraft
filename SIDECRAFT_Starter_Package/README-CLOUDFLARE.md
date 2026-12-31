# BREVIMO — Cloudflare Pages and Worker deployment

This is the current deployment guide for the BREVIMO production branch. The detailed architecture and complete route list live in the repository-level [README](../README.md).

## Cloudflare Pages

| Setting | Value |
| --- | --- |
| Cloudflare Pages project | `sidecraft` |
| Git repository | `dristiopticsr-ui/sidecraft` |
| Production branch | `cloudflare-pages-migration` |
| Root directory | `SIDECRAFT_Starter_Package` |
| Build command | Leave blank |
| Build output directory | `.` |
| Canonical website | `https://brevimo.devs.li` |

**Important:** the correct Pages root directory is `SIDECRAFT_Starter_Package`. The previous `BREVIMO_Starter_Package` value was incorrect.

The site is a static HTML/CSS/JS application with Cloudflare Pages Functions in `SIDECRAFT_Starter_Package/functions/`. Do not set a framework build command unless a future build system is deliberately introduced.

## Pages runtime configuration

The Pages Functions use the Cloudflare Workers AI binding for supported AI and image-generation paths. The shared text router currently references these provider secrets:

- `GEMINI_API_KEY`
- `GROQ_API_KEY`
- `OPENROUTER_API_KEY`

Optional numbered backup keys are supported for selected providers by `functions/_shared/router.js`. Provider quotas remain account/project-level; multiple keys do not multiply a provider's quota.

Use Cloudflare Pages → Settings → Variables and Secrets to set environment values for the correct production/preview environment. Do not commit real values. The browser-side Supabase publishable key in `js/config.js` is public by design; never place a Supabase service-role key there.

## Separate BREVIMO Agent Worker

The Agent runtime is an independent Cloudflare Worker deployed from `agent-runtime/`.

- Worker: `brevimo-agent-runtime`
- URL: `https://brevimo-agent-runtime.dristiopticsr.workers.dev`
- Config: `agent-runtime/wrangler.jsonc`
- Entry point: `agent-runtime/src/index.ts`

Required Worker secrets:

1. `SUPABASE_ANON_KEY` — anon/publishable key only, never service-role.
2. `BREVIMO_AGENT_SESSION_SECRET` — random server-side signing secret, minimum 32 characters.

The `SUPABASE_URL` is a non-secret variable in Wrangler config. Workers AI is bound as `AI`.

From `agent-runtime/`:

```bash
npm install
npm run check
npm run build
```

`npm run build` performs checks and a Wrangler dry-run bundle. It does not deploy. The repository's Worker deployment workflow handles the actual isolated Worker deployment and readiness check.

## DNS, domains and authentication

The canonical production hostname is `brevimo.devs.li`. Legacy SIDECRAFT aliases may remain for compatibility, but page canonicals and the sitemap must point only to the canonical BREVIMO host.

The Help Centre is a separate hostname: `help.devs.li`. Do not merge it into the main Pages site's sitemap or rewrite it as the BREVIMO homepage.

When the future .in domain is ready, migrate deliberately: configure DNS and TLS first, then choose the canonical host, add old-host 301 redirects, update page canonicals and sitemap, verify the new host in Search Console, and update Supabase OAuth redirect allow-lists and email URLs.

## Deployment and rollback rules

- Use a feature branch and pull request for source changes.
- Check CI and the Pages preview before merge.
- Verify that the production Pages deployment completed and that `https://brevimo.devs.li` serves the intended version.
- Deploy the Agent Worker separately; a Pages deploy is not proof that the Worker deployed.
- Keep the previous working deployment available as a rollback target.
- Never switch the production hostname to a preview deployment.

## SEO files

- `sitemap.xml` — public canonical URL inventory.
- `robots.txt` — crawler rules and sitemap location.
- `_redirects` — legacy/canonical route redirects.

A new public page must update its canonical link, internal links, sitemap and SEO regression check in the same change. A sitemap is not a code-change log; use the repository `CHANGELOG.md` for release history.
