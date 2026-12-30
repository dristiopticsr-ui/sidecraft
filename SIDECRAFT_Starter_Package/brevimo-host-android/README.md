# BREVIMO HOST — Android Local Web Server

BREVIMO HOST is a native Android app that serves a user-selected static website folder over HTTP from the phone.

## What it really does

- Uses Android's Storage Access Framework so the user explicitly chooses a website folder.
- Requires an `index.html` file in that folder.
- Runs a NanoHTTPD HTTP server bound to the phone's network interfaces.
- Serves HTML, CSS, JavaScript, JSON, SVG, images, fonts and other static files with MIME types.
- Supports simple SPA history routes by falling back to `index.html` for extensionless paths.
- Runs in a foreground service with an ongoing notification and a Stop action.
- Shows a loopback URL and a LAN URL, with a random access token.
- Shares a private URL. The first request sets a scoped HTTP-only cookie so page assets can load without adding the token to every relative URL.
- Shows the number of requests actually served.
- Works locally without a cloud account or paid API.

## Explicit limits (no fake features)

This first version is a **static HTTP file server**. It does not execute PHP, Node.js, Python, databases, server-side frameworks or Android APKs. It does not create a public Internet URL or a Cloudflare/Playit tunnel. The LAN URL works only while the phone and the visitor are on the same Wi-Fi / hotspot network and the Android service remains alive.

The access token is a convenience gate, not HTTPS encryption. Anyone who obtains the link on the same network can view the selected folder. Do not select folders containing secrets or private documents.

## Build a debug APK

From this directory, with JDK 17, Android SDK 35 and Gradle 8.7:

```sh
gradle assembleDebug
```

The installable APK is written to `app/build/outputs/apk/debug/app-debug.apk`.

The repository workflow builds the APK and publishes a copy at `/downloads/BREVIMO-HOST-0.1.0-debug.apk` on the BREVIMO website when the GitHub Actions build passes.
