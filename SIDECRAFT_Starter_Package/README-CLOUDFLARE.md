# SIDECRAFT — Cloudflare Pages migration

This branch prepares SIDECRAFT for Cloudflare Pages while keeping the existing `main` branch and Netlify deployment unchanged.

## Cloudflare Pages setup
1. Create a Pages project connected to this GitHub repository.
2. Production branch: `cloudflare-pages-migration` for initial testing.
3. Root directory: `SIDECRAFT_Starter_Package`.
4. Build command: leave blank. Build output directory: `.`.
5. Add `GEMINI_API_KEY` in Pages → Settings → Variables and Secrets as a secret. Never add the Gemini key to GitHub or browser JavaScript.
6. Deploy and test the home page, portfolio, tools, projects, admin login, private notes and Filex AI.
7. Add the custom hostname only after Pages deployment passes. Keep Netlify live until DNS cutover is verified.

## Runtime changes
- Static pages continue to be served as-is.
- Filex now calls `/api/ai-chat`.
- `functions/api/ai-chat.js` is the Cloudflare Pages Function replacing the Netlify-only endpoint.
- Supabase URL and publishable key remain in `js/config.js`; no database migration is intended.
- Existing Netlify configuration is retained for rollback and ignored by Cloudflare Pages.

## Important
The hostname `sidecraft.devs.li` is managed outside this Cloudflare Pages project. DNS access to the `devs.li` zone is needed to point it to Pages. Do not remove the current Netlify DNS record until the Pages deployment and custom hostname are verified.
