// Only cache the public Flex shell. The same origin also hosts other apps.
const CACHE = 'flex-v4';
const FILES = [
  './', 'index.html', 'style.css', 'app.js', 'motion.js', 'routine.js', 'art.js',
  'tracker.js', 'coach.js', 'arrow.webp', 'icon.png', '.well-known/icon.png', '.well-known/meta-wearables-manifest.json',
];
const assets = new Set(FILES.map(file => new URL(file, self.registration.scope).href));
const waitForNetwork = 1200;
let preferSavedUntil = 0;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll([...assets].map(url => new Request(url, {cache:'no-cache'})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => /^flex-v\d+$/.test(name) && name !== CACHE)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  const asset = url.origin + url.pathname;
  if (event.request.method !== 'GET' || !assets.has(asset)) return;

  const fresh = fetch(asset, {cache:'no-cache'}).catch(() => null);
  // Keep late updates alive even when this launch uses a cached response.
  event.waitUntil(fresh.then(response => {
    if (!response?.ok || response.redirected) return;
    const copy = response.clone();
    return caches.open(CACHE).then(cache => cache.put(asset, copy));
  }).catch(() => {}));

  event.respondWith((async () => {
    const saved = await caches.match(asset, {cacheName:CACHE}).catch(() => null);
    if (!saved) return (await fresh) ?? Response.error();
    if (Date.now() < preferSavedUntil) return saved;
    const timeout = new Promise(resolve => setTimeout(resolve, waitForNetwork));
    const response = await Promise.race([fresh, timeout]);
    if (response?.ok && !response.redirected) return response;
    // Avoid waiting again for each import if the connection is stalling.
    preferSavedUntil = Date.now() + 10000;
    return saved;
  })());
});
