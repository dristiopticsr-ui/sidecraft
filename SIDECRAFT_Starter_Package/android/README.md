# SIDECRAFT Blox Android build

The Android app is a landscape WebView wrapper for `https://sidecraft.devs.li/sidecraft-blox.html?platform=android`.

## Supabase OAuth redirect

For Android Google sign-in, add this exact URI to **Supabase Dashboard → Authentication → URL Configuration → Redirect URLs**:

`sidecraft://auth/callback`

Keep the existing HTTPS web redirect for `https://sidecraft.devs.li/sidecraft-blox.html?oauth=google` (or an existing wildcard that already covers it). The app receives the Android deep link and forwards the OAuth query/fragment to the SIDECRAFT host page so Supabase JS can complete the session exchange.

The Supabase MCP connection used for this deployment does not expose Auth URL Configuration writes, so the custom-scheme allow-list entry must be confirmed in the dashboard before Android Google sign-in can be considered fully verified.
