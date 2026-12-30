const CACHE_NAME = "brevimo-shell-v1";

// Only preload assets needed to render the homepage. Other pages and their assets
// are cached automatically after a visitor opens them.
const CORE_ASSETS = [
  "/index.html",
  "/css/style.css?v=20261220-2",
  "/css/product-system.css?v=20261221-1",
  "/css/command-bar.css",
  "/js/config.js",
  "/js/site.js?v=20261230-brevimo-1",
  "/js/feedback.js",
  "/js/command-bar.js?v=20261218-2",
  "/manifest.json",
  "/favicon.svg?v=2",
  "/icons/icon-192.svg"
];

const MAX_CACHE_ENTRIES = 80;
const MAX_CACHED_RESPONSE_BYTES = 1500000;
const CORE_ASSET_URLS = new Set(CORE_ASSETS.map((path) => new URL(path, self.location.origin).href));

async function cacheResponse(request, response) {
  const size = Number(response.headers.get("content-length") || 0);
  if (size > MAX_CACHED_RESPONSE_BYTES) return;

  const cache = await caches.open(CACHE_NAME);
  await cache.put(request, response);

  const keys = await cache.keys();
  if (keys.length <= MAX_CACHE_ENTRIES) return;

  const removable = keys.filter((key) => !CORE_ASSET_URLS.has(key.url));
  const excess = keys.length - MAX_CACHE_ENTRIES;
  await Promise.all(removable.slice(0, excess).map((key) => cache.delete(key)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(CORE_ASSETS.map((url) => cache.add(url).catch(() => undefined))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => (key.startsWith("sidecraft-shell-") || key.startsWith("brevimo-shell-")) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).then((response) => {
        if (response.ok) event.waitUntil(cacheResponse(request, response.clone()));
        return response;
      }).catch(async () =>
        (await caches.match(request, { ignoreSearch: true })) ||
        (await caches.match("/index.html")) ||
        Response.error()
      )
    );
    return;
  }

  if (/\.(?:css|js|svg|png|jpe?g|webp|avif|woff2?|ico)$/i.test(url.pathname)) {
    event.respondWith(
      fetch(request).then((response) => {
        if (response.ok) event.waitUntil(cacheResponse(request, response.clone()));
        return response;
      }).catch(async () =>
        (await caches.match(request, { ignoreSearch: true })) || Response.error()
      )
    );
  }
});
