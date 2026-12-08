# SIDECRAFT

A static, responsive digital-studio site with browser-based utilities, a Gemini-powered Filex chat function, project showcase and optional Supabase admin inbox.

## Included
- `index.html` — home page
- `tools.html` — word counter, case converter, percentage calculator, JSON formatter, QR generator and length converter
- `ai.html` — Filex chat UI
- `projects.html` — project showcase
- `admin.html` — Supabase Auth admin dashboard with feedback inbox and private notes
- `netlify/functions/ai-chat.mjs` — server-side Gemini proxy
- `supabase/schema.sql` — starter database schema with RLS
- `js/config.js` — public Supabase browser configuration (leave blank until configured)

## Deploy on Netlify
1. Upload the contents of this folder to the root of the `sidecraft` GitHub repository (not the outer ZIP folder).
2. In Netlify, import the `dristiopticsr-ui/sidecraft` repository.
3. Build command: leave blank. Publish directory: `.`. Functions directory: `netlify/functions` (already set in `netlify.toml`).
4. In Netlify Site configuration → Environment variables, add `GEMINI_API_KEY` with a newly generated Gemini key. Never put this key in a committed file.
5. Redeploy. Test `/ai.html`; if it says AI is not configured, check the environment variable and redeploy.

## Supabase (optional admin inbox)
1. Create/choose an ACTIVE Supabase project you own.
2. Run `supabase/schema.sql` in that project's SQL Editor. If the project already has the original schema, also run `PRIVATE_NOTES_SETUP.sql` once to add the private notes table and admin-only RLS policies.
3. Create an admin user in Supabase Authentication.
4. In SQL Editor, run: `update public.profiles set is_admin = true where email = 'YOUR_ADMIN_EMAIL';` replacing the email with the exact admin email.
5. Put the project URL and publishable key into `js/config.js`. Do not use a secret/service-role key in this file.
6. Open `/admin.html` and sign in with that admin user.

The admin dashboard includes a private notes editor (create, edit and delete) and feedback inbox. Private notes are protected by RLS and are only available to authenticated users whose `profiles.is_admin` flag is true. The public-facing site does not expose notes or feedback records.

## Security notes
- Never commit `.env`, Gemini API keys, Supabase secret keys, database passwords or service-role keys.
- Rotate any key that has been pasted into a public chat or otherwise exposed.
- Supabase RLS is enabled on both tables. Review policies before adding more features.
- Gemini requests go through a Netlify Function; the API key stays server-side.
- QR generation sends entered text to a third-party QR service; do not encode private data.

## Notes
This is a starter release, not a fully production-audited SaaS. Add rate limiting, abuse protection, privacy/terms pages and monitoring before opening the AI endpoint to unrestricted public traffic.