const CACHE_NAME = "sidecraft-shell-v24";
const CORE_ASSETS = [
  "/", "/index.html", "/ai.html", "/tools.html", "/projects.html",
  "/css/style.css", "/css/product-system.css", "/css/filex-refine.css",
  "/css/motion-system.css", "/css/responsive-fixes.css", "/css/theme.css", "/css/command-bar.css", "/css/global-header.css?v=20261221-2", "/js/site.js", "/js/global-runtime.js",
  "/js/motion-engine.js", "/js/config.js", "/manifest.json", "/favicon.svg", "/icons/icon-192.svg", "/icons/icon-512.svg",
  "/paper-ai.html", "/paper-ai", "/js/paper-ai.js?v=20261226-1",
  "/xray.html", "/tools/photo-to-excel.html", "/tools/smart-compare.html", "/tools/passport-photo.html", "/tools/pdf-toolkit.html", "/tools/upi-qr-poster.html", "/ai", "/creative-tools", "/creator", "/flow", "/image-studio",
  "/unmess-ai", "/xray", "/creator-growth-lab", "/creator-growth-lab.html", "/creative-tools.html", "/creator.html", "/flow.html",
  "/css/creator-growth-lab.css?v=20261225-4", "/js/creator-growth-lab.js?v=20261225-4",
  "/css/creator-growth-lab.css?v=20261225-3", "/js/creator-growth-lab.js?v=20261225-3",
  "/css/creator-growth-lab.css?v=20261225-2", "/js/creator-growth-lab.js?v=20261225-2",
  "/css/creator-growth-lab.css", "/js/creator-growth-lab.js",
  "/image-studio.html", "/unmess-ai.html", "/js/autopilot.js",
  "/js/autopilot-runner.js", "/js/xray.js", "/js/xray-share-card.js",
  "/css/autopilot.css", "/css/xray.css", "/css/global-header.css?v=20261221-1", "/js/global-header.js?v=20261221-1", "/js/autopilot.js?v=20261221-1", "/js/autopilot-runner.js?v=20261221-1"
];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) =>
    Promise.all(CORE_ASSETS.map((url) => cache.add(url).catch(() => undefined)))
  ).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
  ).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then((response) => {
      if (response.ok) caches.open(CACHE_NAME).then((cache) => cache.put(request, response.clone()));
      return response;
    }).catch(async () =>
      (await caches.match(request, { ignoreSearch: true })) ||
      (await caches.match("/index.html")) || Response.error()
    ));
    return;
  }
  if (/\.(?:css|js|svg|png|webp|woff2?)$/i.test(url.pathname)) {
    event.respondWith(fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)));
      }
      return response;
    }).catch(async () => (await caches.match(request, { ignoreSearch: true })) || Response.error()));
  }
});