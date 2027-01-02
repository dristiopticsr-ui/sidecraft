# LateFee integration notes
- Public route: /latefee/ on https://brevimo.devs.li.
- The four guides and privacy page are static HTML pages. /latefee/r is a share-preview Pages Function.
- The text reader endpoint is /api/latefee/parse. It uses the existing Cloudflare Pages Workers AI binding named AI. The model only extracts fields; engine.js computes amounts using fixed rules.
- No Supabase tables, database writes, accounts, payments or analytics are added. Saved claims remain in local browser storage. Analytics are disabled in config.js.
- Rebuild the guide pages from the project package with SITE_ORIGIN=https://brevimo.devs.li npm run build. Run npm test before changing the rules or output.
- Verify the official RBI directions when the rules change. The working-day approximation skips weekends and three national holidays only; users must enter other bank holidays. LateFee cannot determine fault or whether compensation has already been paid.
- Get professional legal review before public promotion. Test the actual Workers AI model, mobile browsers and share-sheet behaviour. Configure stronger distributed rate limiting / Turnstile before heavy promotion.
