// GFix Portal service worker — makes repeat visits load almost instantly.
//
// Strategy:
//  - Hashed, immutable build assets (/assets/*.js|css|fonts|images): cache-first.
//    Their filenames change on every deploy, so serving from cache is always
//    safe and instant; a new deploy simply requests new filenames.
//  - Navigations (HTML): network-first with a cached fallback, so users always
//    get the latest app shell online and a working page offline.
//  - Everything else (notably the cross-origin API): left untouched — passes
//    straight through to the network, never cached.

const CACHE = 'gfix-portal-v1';
const ASSET_RE = /\/assets\/.*\.(?:js|css|woff2?|ttf|png|jpe?g|svg|webp|gif)$/;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Drop caches from previous versions.
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Only handle same-origin requests — the API lives on another origin and must
  // never be cached here.
  if (url.origin !== self.location.origin) return;

  // Immutable hashed assets → cache-first.
  if (ASSET_RE.test(url.pathname)) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(req);
        if (cached) return cached;
        const res = await fetch(req);
        if (res.ok) {
          const cache = await caches.open(CACHE);
          cache.put(req, res.clone());
        }
        return res;
      })()
    );
    return;
  }

  // Navigation requests → network-first, fall back to cached shell offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          const cache = await caches.open(CACHE);
          cache.put('/index.html', res.clone());
          return res;
        } catch {
          const cached = await caches.match('/index.html');
          return cached || Response.error();
        }
      })()
    );
  }
});
