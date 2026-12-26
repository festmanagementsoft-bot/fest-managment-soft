const CACHE_VERSION = 'festsoft-shell-v6';
const SHELL_ASSETS = [
  '/',
  '/admin',
  '/favicon.svg',
  '/manifest.webmanifest',
  '/css/ui-engine.css',
  '/js/theme-controller.js',
  '/js/icon-registry.js',
  '/js/ui-engine.js',
  '/js/core-utils.js',
  '/js/speed-engine.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => Promise.all(
        SHELL_ASSETS.map((asset) =>
          cache.add(new Request(asset, { cache: 'reload' })).catch(() => undefined)
        )
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('festsoft-shell-') && key !== CACHE_VERSION)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Never intercept cross-origin APIs (Firebase, Firestore, Auth, Fonts, CDN)
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/__/')) return;
  if (url.pathname === '/sw-app.js') return;

  const isNav = req.mode === 'navigate';
  const isCode = /\.(?:js|css)$/i.test(url.pathname);
  const isStaticAsset = /\.(?:svg|png|ico|webmanifest|woff2?)$/i.test(url.pathname);
  if (!isNav && !isCode && !isStaticAsset) return;

  // Network-first for HTML navigations and JS/CSS modules so versions never skew online
  if (isNav || isCode) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const clone = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(req, clone)).catch(() => undefined);
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || (isNav ? caches.match('/') : Response.error())))
    );
    return;
  }

  // Stale-while-revalidate for immutable-like static icons, fonts, and manifest
  event.respondWith(
    caches.open(CACHE_VERSION).then((cache) =>
      cache.match(req).then((cached) => {
        const networkPromise = fetch(req)
          .then((res) => {
            if (res && res.ok && res.type === 'basic') {
              cache.put(req, res.clone()).catch(() => undefined);
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    )
  );
});
