// Run node tests/cache.mjs after any precached asset changes.
const RELEASE = 'aa4a28b5709bc3b222b1';
const ASSETS = {
  './index.html': 'sha256-RakUAJ8X8XHF7XzYdtuaFKXmx5BjbQkeFwc9zjPSwGQ=',
  './manifest.json': 'sha256-zjbmk7jiD53XdhjzrzL78xGJCGYPhY6K7Zziu70HqIo=',
  './styles.css': 'sha256-SyiO70Wr761I8YxO68tbZKVXt+l7BA9FEcealMM3H1s=',
  './app.mjs': 'sha256-slOFfR9Mu+4HuR8r4xQEzOydd9C6GwukCJed9NueUbM=',
  './fields.mjs': 'sha256-O09zoscMMR7L8dGhcr/GupPUsHixOZzIv+yZKpLmooQ=',
  './repository.mjs': 'sha256-Ia1/v/bWFNLC3PRdhgJyPB+lH0V6f8K3guTj7MtE7Mw=',
  './migration.mjs': 'sha256-yxqjIELm/4NZSYNbTZtge9T9dE983Gqf3ywRUFmITYY=',
  './validation.mjs': 'sha256-zMfHz4dl5uXjkJgWdzuocI4nP6WfDlRnZ1JHbAnIZzc=',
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
