// Run node tests/cache.mjs after any precached asset changes.
const RELEASE = 'd134d48cc2bf2d473744';
const ASSETS = {
  './index.html': 'sha256-TEYv1eJ/rx+6N0cb8qvOT20owkBq6O4Me1f31BjxOMw=',
  './manifest.json': 'sha256-zjbmk7jiD53XdhjzrzL78xGJCGYPhY6K7Zziu70HqIo=',
  './styles.css': 'sha256-qTtorG9qB2Is7BNUc7PYIMtupU4comJ086mmV0f20ow=',
  './app.mjs': 'sha256-SXPCQ67dLHMF9qGZ11n1kUmQQkm0ai5Hg1cG0DIgdFA=',
  './fields.mjs': 'sha256-8yXdDXRjtLSrY2cfWCc/8qTNsVh+LnZnW2bBCfMJDv0=',
  './repository.mjs': 'sha256-ptDI05Plx0FGTCSeLGwM8Y9VD290YAP46i15ZhRquvc=',
  './migration.mjs': 'sha256-yxqjIELm/4NZSYNbTZtge9T9dE983Gqf3ywRUFmITYY=',
  './validation.mjs': 'sha256-gU0dCZ/tAsqly0bWeyWyORlYxOzI2sKHQxtuZbkuHtE=',
  './schemas/clinical_data_schema_v1.2.json': 'sha256-zp/2quz1Hv6hNFSeVxBbu+W5DIagxgSp29u2ReHfHSE=',
  './fixtures/mock_cases_v1.2.json': 'sha256-57SgLX3UENSnMJKoDs1Pvxu3S+Jcitqq3/zhqrEIJIo=',
  './assets/icon-192.png': 'sha256-Hv4Zz3r1oCM7MdoYvU+nthxr81DEZs2iVX9oVD06inc=',
  './assets/icon-512.png': 'sha256-EfIiCJWjcnm67RlB3byTDt8rxk6djhwuJE8BunkAwnM=',
  './assets/MOCK_IMG_HANDOFF.png': 'sha256-gqsjURLa0qRPebLVvByJ+YVu/nH/WZJqN3bKAJo+Ln0=',
};
const scoped = path => new URL(path, self.registration.scope).href;
const prefix = 'ohai-pwa-scope:' + encodeURIComponent(self.registration.scope) + ':';
const version = prefix + RELEASE;
const assets = new Set(Object.keys(ASSETS).map(scoped));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(version);
    await cache.addAll(Object.entries(ASSETS).map(([path, integrity]) =>
      new Request(scoped(path), { cache: 'reload', integrity })));
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== version)
      .map(key => caches.delete(key)));
    const legacyName = 'ohai-pwa-v02-1';
    if (keys.includes(legacyName)) {
      const legacy = await caches.open(legacyName);
      const entries = await legacy.keys();
      if (entries.length && entries.every(request => assets.has(request.url))) {
        await caches.delete(legacyName);
      }
    }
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
    const cache = await caches.open(version);
    // A controlled page must use the same release for all app shell assets.
    return await cache.match(isEntry ? scoped('./index.html') : request) ??
      new Response('OH-AI offline asset unavailable', { status: 503 });
  })());
});
