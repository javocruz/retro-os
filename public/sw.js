// RetroOS service worker (roadmap 9.3): repeat visits load from the browser's cache, and a PC that has booted
// once keeps working offline. Hand-written on purpose: no framework, ~60 lines, easy to audit.
// The BUILD placeholder below is stamped at build time (vite.config.ts) so each release gets a fresh app cache.

const BUILD = "__BUILD_ID__";
const APP_CACHE = `retroos-app-${BUILD}`; // the page and its hashed assets: replaced on every release
const MEDIA_CACHE = "retroos-media-v1"; // emulator files and free disk images: kept across releases

self.addEventListener("install", (event) => {
  // Cache the page and the scripts and styles it references, so the launcher opens offline even though those
  // loaded before this worker took control. Everything else is cached as it is used.
  event.waitUntil(
    (async () => {
      const cache = await caches.open(APP_CACHE);
      const page = await fetch("/", { cache: "no-cache" });
      if (!cacheable(page)) return;
      const html = await page.clone().text();
      const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
      await cache.put("/", page);
      await cache.addAll(assets);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith("retroos-app-") && k !== APP_CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  // Only our own GET requests. Infinite Mac (cross-origin) and anything else go straight to the network.
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, APP_CACHE));
  } else if (url.pathname.startsWith("/assets/")) {
    event.respondWith(cacheFirst(request, APP_CACHE)); // hashed names: the content never changes
  } else if (url.pathname.startsWith("/emulators/") || url.pathname.startsWith("/free-images/")) {
    event.respondWith(staleWhileRevalidate(request, MEDIA_CACHE));
  }
});

/** Only keep complete, same-origin, successful responses (never errors, redirects or partial ranges). */
function cacheable(response) {
  return response && response.ok && response.status === 200 && response.type === "basic";
}

// ignoreVary: the page requests its scripts as CORS module loads (with an Origin header) while install cached
// them with plain requests; a `Vary: Origin` from the server would make them miss. Safe here: these are our
// own, same-origin files whose content never depends on who asked.
const MATCH = { ignoreVary: true };

async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request, MATCH);
  if (cached) return cached;
  const response = await fetch(request);
  if (cacheable(response)) (await caches.open(cacheName)).put(request, response.clone());
  return response;
}

async function networkFirst(request, cacheName) {
  try {
    const response = await fetch(request);
    // Every page is the same app shell; store it under "/" so any deep link opens offline.
    if (cacheable(response)) (await caches.open(cacheName)).put("/", response.clone());
    return response;
  } catch (err) {
    const cached = await caches.match("/", MATCH);
    if (cached) return cached;
    throw err;
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request, MATCH);
  const refresh = fetch(request)
    .then((response) => {
      if (cacheable(response)) cache.put(request, response.clone());
      return response;
    })
    .catch(() => undefined);
  return cached ?? (await refresh) ?? Response.error();
}
