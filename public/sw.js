const SHELL_CACHE_PREFIX = 'kdkmp-app-shell-';
const SHELL_CACHE_NAME = 'kdkmp-app-shell-v1';
const OFFLINE_SHELL_KEY = '/_kdkmp_offline_shell';
const PRECACHE_URLS = [
  '/manifest.json',
  '/admin-manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE_NAME)
      .then(async (cache) => {
        await Promise.allSettled(
          PRECACHE_URLS.map((url) => cache.add(url))
        );
        try {
          const shellResponse = await fetch('/', { cache: 'no-cache' });
          if (shellResponse && shellResponse.ok && shellResponse.type === 'basic') {
            await cache.put(OFFLINE_SHELL_KEY, shellResponse);
          }
        } catch {
          // Ignore offline failure during install
        }
      })
      .finally(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key.startsWith(SHELL_CACHE_PREFIX) && key !== SHELL_CACHE_NAME
            )
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches
              .open(SHELL_CACHE_NAME)
              .then((cache) => cache.put(OFFLINE_SHELL_KEY, copy))
              .catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(SHELL_CACHE_NAME);
          return (
            (await cache.match(request)) ||
            (await cache.match(OFFLINE_SHELL_KEY)) ||
            Response.error()
          );
        })
    );
  }
});
