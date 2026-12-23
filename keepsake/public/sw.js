/*
 * Minimal offline service worker (Bible §22, offline read mode).
 * App shell + assets are cached at runtime (stale-while-revalidate); scrapbook
 * data already lives in IndexedDB, so a loaded book can be revisited offline.
 * Registered in production only (see main.tsx) to avoid disturbing dev HMR.
 */
const CACHE = "keepsake-v2";
const CORE = ["/", "/index.html", "/favicon.svg", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(CORE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('keepsake-') && k !== CACHE && k !== 'keepsake-offline-v2').map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin || new URL(req.url).pathname.startsWith('/api/')) return;

  // App navigations: network-first, fall back to the cached shell offline.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && new URL(req.url).pathname === '/') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put("/index.html", copy)); }
          return res;
        })
        .catch(() => caches.match("/index.html",{ignoreVary:true})),
    );
    return;
  }

  // Static assets: serve cached, refresh in the background.
  event.respondWith(
    caches.match(req,{ignoreVary:true}).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});
