# BREVIMO — Cloudflare Pages migration

This branch prepares BREVIMO for Cloudflare Pages while keeping the existing `main` branch and Netlify deployment unchanged.

## Cloudflare Pages setup
1. Create a Pages project connected to this GitHub repository.
2. Production branch: `cloudflare-pages-migration` for initial testing.
3. Root directory: `BREVIMO_Starter_Package`.
4. Build command: leave blank. Build output directory: `.`.
5. Add `GEMINI_API_KEY` in Pages → Settings → Variables and Secrets as a secret for Filex AI.\n6. For the AI Image Generator, add `CF_ACCOUNT_ID` as a Pages variable and `CF_AI_TOKEN` as a Pages secret. The token needs Workers AI Read and Workers AI Edit permissions. Never commit the token or expose it in browser JavaScript.\n7. Redeploy after adding or changing secrets.
6. Deploy and test the home page, portfolio, tools, projects, admin login, private notes and Filex AI.
7. Add the custom hostname only after Pages deployment passes. Keep Netlify live until DNS cutover is verified.

## Runtime changes
- Static pages continue to be served as-is.
- Filex now calls `/api/ai-chat`.
- `functions/api/ai-chat.js` is the Cloudflare Pages Function replacing the Netlify-only endpoint.\n- `functions/api/generate-image.js` calls Cloudflare Workers AI (`@cf/black-forest-labs/flux-2-klein-4b`) server-side. The browser calls `/api/generate-image`; the Cloudflare token is never sent to the browser.\n- The Image Generator uses the documented multipart REST API for FLUX.2 Klein 4B and offers square, landscape and portrait dimensions. Generation is subject to Cloudflare model availability and account usage limits; do not promise unlimited free generations. Add suitable rate limiting before sharing the endpoint publicly.
- Supabase URL and publishable key remain in `js/config.js`; no database migration is intended.
- Existing Netlify configuration is retained for rollback and ignored by Cloudflare Pages.

## Important
The hostname `brevimo.devs.li` is managed outside this Cloudflare Pages project. DNS access to the `devs.li` zone is needed to point it to Pages. Do not remove the current Netlify DNS record until the Pages deployment and custom hostname are verified.


## BREVIMO custom domain and authentication

The canonical public website is now `https://brevimo.devs.li`. The previous custom hostnames `sidecraft.devs.li` and `sidecraft.pntr.dev` remain available as compatibility aliases while authentication settings are migrated. Do not remove those aliases until sign-in, Google OAuth, email confirmation and password reset have been verified on BREVIMO.

In Supabase Dashboard → Authentication → URL Configuration, set the Site URL to `https://brevimo.devs.li` and add `https://brevimo.devs.li/**` to the Redirect URLs allow list. Keep the legacy `https://sidecraft.devs.li/**` redirect until the transition is complete. The Google provider callback remains the existing Supabase callback URL; do not replace it with the website domain. Keep the Android deep link `sidecraft://auth/callback` until a new app package and callback scheme are deliberately released.
