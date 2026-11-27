/* LeadSync offline shell.
 * Caches the app shell and its build assets so the workspace opens without a
 * connection. Server data is never cached here: API calls and Supabase traffic
 * always go to the network, and offline writes stay in IndexedDB. */
const CACHE = "leadsync-shell-v2";
const SHELL_PAGES = ["/", "/hms"];

self.addEventListener("install", (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

async function precache() {
  const cache = await caches.open(CACHE);
  await Promise.all(
    SHELL_PAGES.map(async (page) => {
      try {
        const response = await fetch(page, { cache: "reload" });
        if (!response.ok) return;
        await cache.put(page, response.clone());
        const html = await response.text();
        const assets = new Set();
        for (const match of html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)) assets.add(match[1]);
        await Promise.all(
          [...assets].map((url) => cache.add(url).catch(() => {})),
        );
      } catch {
        /* offline install: the next successful load will fill the cache */
      }
    }),
  );
  for (const asset of ["/icon.svg", "/icon-192.png", "/icon-512.png", "/manifest.webmanifest"]) {
    await cache.add(asset).catch(() => {});
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    let cacheWrite = Promise.resolve();
    const navigationResponse = (async () => {
      let response;
      try {
        response = await fetch(request);
      } catch {
        /* offline */
      }
      if (response?.ok) {
        cacheWrite = caches.open(CACHE).then(cache => cache.put(request, response.clone())).catch(() => {});
        return response;
      }
      // A gateway/proxy page (5xx) is not the app; fall through to cache.
      if (response && response.status < 500) return response;
      const cache = await caches.open(CACHE);
      return (await cache.match(request)) || (await cache.match("/")) || Response.error();
    })();
    event.waitUntil(navigationResponse.then(() => cacheWrite).catch(() => {}));
    event.respondWith(
      navigationResponse,
    );
    return;
  }

  if (!url.pathname.startsWith("/_next/static/") && !/\.(?:css|js|svg|png|jpg|jpeg|webp|ico|woff2?|json|txt)$/.test(url.pathname)) return;

  let cacheWrite = Promise.resolve();
  const assetResponse = (async () => {
      let cache;
      try {
        cache = await caches.open(CACHE);
        const hit = await cache.match(request);
        if (hit) return hit;
      } catch {
        /* use the network even if cache access fails */
      }
      const response = await fetch(request);
      if (response.ok && cache) cacheWrite = cache.put(request, response.clone()).catch(() => {});
      return response;
  })();
  event.waitUntil(assetResponse.then(() => cacheWrite).catch(() => {}));
  event.respondWith(assetResponse);
});
