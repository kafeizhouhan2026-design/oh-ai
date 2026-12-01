const PREFIX = 'ohai-pwa-';
const VERSION = PREFIX + 'v02-1';
const ASSETS = [
  './index.html', './manifest.json', './styles.css', './app.mjs', './fields.mjs',
  './repository.mjs', './migration.mjs', './validation.mjs',
  './schemas/clinical_data_schema_v1.2.json', './fixtures/mock_cases_v1.2.json',
  './assets/icon-192.png', './assets/icon-512.png', './assets/MOCK_IMG_HANDOFF.png',
];
const scoped = path => new URL(path, self.registration.scope).href;
const assets = new Set(ASSETS.map(scoped));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(VERSION).then(cache =>
    cache.addAll(ASSETS.map(path => new Request(scoped(path), { cache: 'reload' })))));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== VERSION)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const isEntry = request.mode === 'navigate' &&
    [scoped('./'), scoped('./index.html')].includes(request.url.split('?')[0]);
  if (!isEntry && !assets.has(request.url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(isEntry ? scoped('./index.html') : request);
    return hit ?? fetch(request);
  })());
});
