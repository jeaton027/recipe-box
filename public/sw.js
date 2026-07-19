/* Recipe Box service worker.
 *
 * Runtime caching only - no precache manifest, no build-step integration.
 * The offline contract: pages (recipes) you've actually viewed are readable
 * offline; search, imports, and edits need network.
 *
 * Strategies:
 *   - Navigations:    network-first; fall back to the cached copy of that
 *                     URL, then to an inline offline page
 *   - /_next/static:  cache-first (content-hashed, immutable)
 *   - Images:         cache-first with a capped, oldest-evicted cache
 *   - /api/*:         never intercepted
 *
 * iOS notes (learned the hard way, verified in the simulator):
 *   - Replaying a cached response for a DIFFERENT URL's navigation
 *     (the classic "serve /offline for any miss" pattern) fails on WebKit -
 *     Safari shows its network-error page. Same-URL replay and synthetic
 *     string-bodied Responses both work, hence the inline fallback below.
 *
 * Kill switch: if this worker ever misbehaves in production, replace this
 * file with public/sw-kill.js (see docs/pwa.md) and deploy. Bump VERSION on
 * changes to cache layout so stale caches get dropped on activate.
 */

const VERSION = "v1";
const PAGES = `pages-${VERSION}`;
const STATIC = `static-${VERSION}`;
const IMAGES = `images-${VERSION}`;

const MAX_PAGE_ENTRIES = 60;
const MAX_IMAGE_ENTRIES = 100;

const OFFLINE_FALLBACK_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Offline - Recipe Box</title>
<style>body{font-family:-apple-system,sans-serif;background:#fafaf8;color:#1a1a1a;display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center;margin:0;padding:24px}a{color:#645691}</style>
</head><body><div><h1>You&rsquo;re offline</h1>
<p>This page isn&rsquo;t saved on your device. Recipes you&rsquo;ve opened recently are still available.</p>
<p><a href="/">Back to my recipes</a></p></div></body></html>`;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  const keep = [PAGES, STATIC, IMAGES];
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names.filter((name) => !keep.includes(name)).map((name) => caches.delete(name))
      );
      await self.clients.claim();
    })()
  );
});

// Lets a page ask which worker build is active - handy when debugging updates.
self.addEventListener("message", (event) => {
  if (event.data === "PING") {
    event.source?.postMessage({ version: VERSION });
  }
});

/**
 * fetch() with a deadline. With Wi-Fi down, iOS can leave requests hanging
 * for 30-60s before failing; the offline fallbacks should kick in within
 * seconds, not minutes.
 */
function fetchWithTimeout(request, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return fetch(request, { signal: controller.signal }).finally(() =>
    clearTimeout(timer)
  );
}

/** Drop oldest entries beyond `max` (Cache API keys are insertion-ordered). */
async function trimCache(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= max) return;
  await Promise.all(keys.slice(0, keys.length - max).map((key) => cache.delete(key)));
}

/**
 * Next.js App Router client-side navigations don't use real page loads —
 * they fetch an "RSC payload" (?_rsc=…). Offline, those fetches used to
 * hang for ages and then do nothing. Answering quickly with a non-RSC
 * response makes the router bail out to a full browser navigation, which
 * handleNavigation() can then serve from cache.
 */
async function handleRsc(request) {
  try {
    return await fetchWithTimeout(request, 4000);
  } catch {
    return new Response("offline", {
      status: 503,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }
}

async function handleNavigation(request) {
  const cache = await caches.open(PAGES);
  try {
    const response = await fetchWithTimeout(request, 5000);
    // Don't cache redirects: a logged-out session would otherwise store the
    // login page's HTML under every recipe URL it 302'd away from.
    if (response.ok && !response.redirected) {
      cache.put(request, response.clone());
      trimCache(PAGES, MAX_PAGE_ENTRIES);
    }
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    return new Response(OFFLINE_FALLBACK_HTML, {
      status: 503,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }
}

async function handleCacheFirst(cacheName, request, max) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  // Opaque responses (no-cors cross-origin images) can't be inspected but
  // are still valid to serve from cache.
  if (response.ok || response.type === "opaque") {
    cache.put(request, response.clone());
    if (max) trimCache(cacheName, max);
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;

  // API and auth traffic always goes straight to the network.
  if (sameOrigin && url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(request));
    return;
  }

  if (
    sameOrigin &&
    (url.searchParams.has("_rsc") || request.headers.get("RSC") === "1")
  ) {
    event.respondWith(handleRsc(request));
    return;
  }

  if (sameOrigin && url.pathname.startsWith("/_next/static/")) {
    event.respondWith(handleCacheFirst(STATIC, request));
    return;
  }

  if (request.destination === "image") {
    event.respondWith(handleCacheFirst(IMAGES, request, MAX_IMAGE_ENTRIES));
    return;
  }
});
