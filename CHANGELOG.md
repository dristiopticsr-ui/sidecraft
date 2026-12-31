# BREVIMO change history

This is a curated release/milestone log based on the repository's available production-branch history. It is not a list of every individual file commit. The current production source of truth is the `cloudflare-pages-migration` branch.

## 2026-12-31

### BREVIMO Agent structured workspace — shipped
- Added a plan-first gate for multi-step work. Planning happens before connected tools are proposed.
- Added structured plan, choices, form, chart and table cards.
- Added explicit one-action approvals for connected MCP tool calls.
- Added secret-like value masking in approval details and read-only historical choices.
- Clarified separate provider OAuth and ChatGPT app connections.

### Website Operator and authenticated code workflow — shipped
- Added website-operation guidance using TinyFish Browser Context Profiles.
- Added safe manual sign-in setup handoff; passwords and OTPs stay out of chat.
- Added authorised GitHub source changes on feature branches, with tests and pull requests.
- Kept production deployment as a separate approval.

### Agent runtime and integrations — shipped
- Added a separate Cloudflare Agent Worker with per-user Durable Object state and streamed conversation support.
- Added MCP provider management and a curated connection catalog.
- Added explicit approval gates for external tool actions.
- Added deploy/readiness and runtime validation workflows.

## 2026-12-30

### Brand and search metadata — shipped
- Consolidated public identity around BREVIMO, formerly SIDECRAFT.
- Set `https://brevimo.devs.li` as the canonical production host in page metadata.
- Aligned page titles, descriptions and social metadata.

### HOST and MAKE — shipped
- Refreshed HOST and MAKE runtime/page assets.
- Added the HOST Android app page and APK build output.

## Operational note

- PR #15, “Polish BREVIMO Agent responsive workspace UI”, is a separate open change and is **not included** in the production branch represented by this changelog snapshot.
- This changelog describes known merged milestones. Consult the Git commit history and merged PRs for a file-level audit trail.
- New releases should append dated sections here. Keep `sitemap.xml` limited to indexable public URLs.
