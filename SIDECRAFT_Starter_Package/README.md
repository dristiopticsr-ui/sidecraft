# BREVIMO

A static, responsive digital studio with browser utilities, Filex AI, Creator Studio, Project Vault, a personal portfolio and a Supabase-backed Admin Desk.

## Included pages and features

- `index.html` — homepage; selected headline, subtitle, CTA and announcement can be controlled from Admin Desk.
- `tools.html` — word counter, case converter, percentage calculator, JSON formatter, QR generator, length converter and Project Vault entry point.
- `creative-tools.html` — 47 browser-based utilities, including a multi-note Scratchpad with automatic local saving and Markdown/text export.
- `vault.html` — local-first personal project organiser with notes, tags, links, dates, attachments and JSON backup/restore.
- `projects.html` — featured BREVIMO projects plus projects published from Admin Desk.
- `portfolio.html` — personal portfolio.
- `ai.html` — Filex AI Lab.
- `creator.html` — Prompt Builder, Caption Generator, Script Generator and Name Generator.
- `profile.html` — private account dashboard: edit profile, request a verified email change, update password, export profile data and manage device sessions.
- `admin.html` — authenticated Admin Desk: Overview, Website Control, Private Notes, Project Manager, Member Profiles, Analytics and Feedback Inbox.
- `SUPABASE_ADMIN_DESK_SETUP.sql` — additional tables and RLS policies for website settings, public projects and anonymous page-view analytics.
- `supabase/schema.sql` — base Supabase schema for profiles, feedback and private notes.
- `functions/api/ai-chat.js` — Cloudflare Pages Function for Filex AI.

## Cloudflare Pages deployment

Use the Cloudflare migration branch and the settings documented in `README-CLOUDFLARE.md`:

1. Connect this repository to Cloudflare Pages.
2. Production branch: `cloudflare-pages-migration`.
3. Root directory: `SIDECRAFT_Starter_Package`.
4. Build command: leave blank. Build output directory: `.`.
5. Add `GEMINI_API_KEY` as a Cloudflare Pages secret. Never commit this key.
6. Test the homepage, Tools, Project Vault, Projects, Filex AI and Admin Desk before changing a custom hostname.

Keep the existing deployment available until the Cloudflare version is verified.

## Supabase setup

Use the exact Supabase project URL configured in `js/config.js`. Do not run these SQL files on a different project.

1. Run `supabase/schema.sql` if this project does not already have the legacy SIDECRAFT base schema.
2. Run `PRIVATE_NOTES_SETUP.sql` only if the existing `private_notes` table and its Admin-only RLS policies have not already been created.
3. Run `SUPABASE_ADMIN_DESK_SETUP.sql` once to create the website settings, project showcase and page analytics tables.
4. In Supabase Authentication, create the administrator account. Public sign-up is not exposed by the website.
5. Promote the exact admin account in SQL Editor:
   `update public.profiles set is_admin = true where email = 'YOUR_ADMIN_EMAIL';`
   Replace the placeholder with the exact email used for Admin Desk login.
6. Confirm `js/config.js` contains the correct Supabase project URL and its publishable key. Never use a service-role or secret key in browser code.
7. Open `/admin.html` and sign in with that administrator account.

Admin Desk access is checked against `public.profiles.is_admin` after Supabase Auth sign-in. RLS policies enforce permissions in the database as well; hiding the dashboard alone is not treated as security. Member profile rows are visible to their owner and verified admins only. Profile email is synchronised from Auth after a confirmed email change.

## Admin Desk details

- **Website Control:** change the announcement bar, homepage headline, subtitle and primary button.
- **Private Notes:** create, edit and delete notes.
- **Project Manager:** create, edit, publish, unpublish and delete public showcase projects.
- **Member Profiles:** search and inspect member profile details. CSV export is restricted to authorised administrators.
- **Analytics:** review anonymous page views, browser sessions and popular page paths.
- **Feedback Inbox:** review messages submitted through the contact form.

The Project Manager stores published showcase records in Supabase. Project Vault is separate: it stores personal project notes and attachments in IndexedDB in the current browser profile and current website origin. The Creative Workbench Scratchpad stores quick notes in local browser storage on the current device and website origin only; it does not sync automatically.

## Analytics and privacy

The page-view tracker records the page path, timestamp and a random browser-session identifier. The tracker does not intentionally collect an IP address, email address, full referrer URL or advertising identifier. A browser session is not the same as a unique person. See `privacy.html` for the plain-language summary.

## Security and backups

- Never commit `.env`, Gemini API keys, Supabase secret keys, database passwords or service-role keys.
- The Supabase publishable key in `js/config.js` is public by design and must be protected by RLS and least-privilege grants.
- Admin access must be restricted with `profiles.is_admin` and database RLS policies.
- Project Vault is not password-protected or encrypted. Do not store passwords, API keys, identity documents or other highly sensitive information in it.
- Export Project Vault backups regularly. IndexedDB data does not synchronise automatically across browsers, devices or hostnames.
- QR generation uses a third-party QR image service; do not encode private information.
- The site is a personal project, not a production-audited SaaS. Add rate limiting, abuse protection and monitoring before offering public AI or data-submission features at scale.
