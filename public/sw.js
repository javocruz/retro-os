// RetroOS service worker (roadmap 9.3): repeat visits load from the browser's cache, and a PC that has booted
// once keeps working offline. Hand-written on purpose: no framework, small, easy to audit.
// The BUILD placeholder below is stamped at build time (vite.config.ts) so each release gets a fresh app cache.

const BUILD = "__BUILD_ID__";
const APP_CACHE = `retroos-app-${BUILD}`; // the page and its hashed assets: replaced on every release
const MEDIA_CACHE = "retroos-media-v1"; // emulator files and free disk images: kept across releases

// ignoreVary: the page requests its scripts as CORS module loads (with an Origin header) while install cached
// them with plain requests; a `Vary: Origin` from the server would make them miss. Safe here: these are our
// own, same-origin files whose content never depends on who asked.
const MATCH = { ignoreVary: true };

self.addEventListener("install", (event) => {
  // Cache the page and the scripts and styles it references, so the launcher opens offline even though those
  // loaded before this worker took control. Everything else is cached as it is used.
  event.waitUntil(
    (async () => {
      const cache = await caches.open(APP_CACHE);
      const page = await fetch("/", { cache: "no-cache" });
      if (cacheable(page) && isHtml(page)) {
        const html = await page.clone().text();
        const assets = new Set([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]));
        await cache.put("/", page);
        await cache.addAll([...assets]);
      }
      // First install: take over straight away (there is no older version to disturb). An update instead
      // waits until every tab running the old version has closed, so an open tab never loses the files it
      // still needs (its lazily loaded chunks are only in the old app cache).
      if (!self.registration.active) await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const current = await caches.open(APP_CACHE);
      for (const key of await caches.keys()) {
        if (!key.startsWith("retroos-app-") || key === APP_CACHE) continue;
        // Hashed files the new build still uses (e.g. an unchanged emulator chunk) move to the new cache, so a
        // PC that booted before the update still boots offline after it. The old page itself is not kept.
        const old = await caches.open(key);
        for (const request of await old.keys()) {
          if (!new URL(request.url).pathname.startsWith("/assets/")) continue;
          if (await current.match(request, MATCH)) continue;
          const response = await old.match(request, MATCH);
          if (response) await current.put(request, response);
        }
        await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  // Only our own GET requests. Infinite Mac (cross-origin) and anything else go straight to the network.
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(event, isAppPage(url)));
  } else if (url.pathname.startsWith("/assets/")) {
    event.respondWith(cacheFirst(event, APP_CACHE)); // hashed names: the content never changes
  } else if (url.pathname.startsWith("/emulators/") || url.pathname.startsWith("/free-images/")) {
    event.respondWith(staleWhileRevalidate(event, MEDIA_CACHE));
  }
});

/** The launcher itself: "/" or an extensionless path (deep links). Never a file opened directly. */
function isAppPage(url) {
  return url.pathname === "/" || !/\.[a-z0-9]+$/i.test(url.pathname);
}

function isHtml(response) {
  return (response.headers.get("content-type") ?? "").startsWith("text/html");
}

/** Only keep complete, same-origin, successful, non-redirected responses. */
function cacheable(response) {
  return (
    response && response.ok && response.status === 200 && response.type === "basic" && !response.redirected
  );
}

/**
 * A file under /assets/, /emulators/ or /free-images/ must never be an HTML page: a host that answers a
 * missing file with index.html (SPA fallback) would otherwise poison the cache with it.
 */
function cacheableFile(response) {
  return cacheable(response) && !isHtml(response);
}

/** Store in the background without letting the browser stop the worker first. */
function store(event, cacheName, key, response) {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) => cache.put(key, response))
      .catch(() => undefined), // e.g. storage quota: serving still works, it just isn't cached
  );
}

async function cacheFirst(event, cacheName) {
  const cached = await caches.match(event.request, MATCH);
  if (cached) return cached;
  const response = await fetch(event.request);
  if (cacheableFile(response)) store(event, cacheName, event.request, response.clone());
  return response;
}

async function networkFirst(event, appPage) {
  try {
    const response = await fetch(event.request);
    // Every launcher URL serves the same app shell; keep it under "/" so any deep link opens offline.
    if (appPage && cacheable(response) && isHtml(response)) store(event, APP_CACHE, "/", response.clone());
    return response;
  } catch (err) {
    const cached = appPage ? await caches.match("/", MATCH) : undefined;
    if (cached) return cached;
    throw err;
  }
}

async function staleWhileRevalidate(event, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(event.request, MATCH);
  const refresh = fetch(event.request)
    .then((response) => {
      if (cacheableFile(response)) store(event, cacheName, event.request, response.clone());
      return response;
    })
    .catch(() => undefined);
  if (cached) {
    event.waitUntil(refresh);
    return cached;
  }
  return (await refresh) ?? Response.error();
}
