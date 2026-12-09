// Keeps an offline copy of the app. The deploy workflow replaces "dev" with
// the commit SHA, so each deploy gets a new cache and drops the old one.
const CACHE = 'wp-dev';
const FILES = [
  './', 'index.html', 'style.css', 'main.js', 'plan.js', 'sync.js', 'manifest.webmanifest',
  'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Network first, so an online phone always gets the newest deploy (and the
// copy in the cache is refreshed); the cache answers only when offline.
// Only the app's own files: anything else (such as /sync/) goes straight
// to the network.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const scope = new URL(self.registration.scope);
  const path = url.pathname.slice(scope.pathname.length) || './';
  if (url.origin !== scope.origin || !FILES.includes(path === '' ? './' : path)) return;
  event.respondWith(fetch(event.request)
    .then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE).then((c) => c.put(event.request, copy));
      }
      return response;
    })
    .catch(() => caches.match(event.request, { ignoreSearch: true })));
});
