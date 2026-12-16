// Offline helper (a "service worker"). The browser installs it the first time
// the calculator is opened with a connection. It keeps a copy of the app's
// files on the device, so the calculator also opens with no connection.
//
// With a connection it always asks the network first, so an updated version
// is picked up on the next start.

const CACHE = 'calculator-v6';
const FILES = [
  './', 'index.html', 'app.js', 'calc.js', 'nav.js', 'sound.js', 'style.css', 'query.js',
  'screens.js', 'tools.js', 'units.js', 'rates.js', 'currencies.js', 'icon.png', 'favicon.png',
  '.well-known/meta-wearables-manifest.json', '.well-known/icon.png',
];

// How long to wait for the network before using the saved copy, and how long
// to stop waiting at all once the network has let us down.
const PATIENCE_MS = 2500;
const GIVE_UP_MS = 15000;
let givenUpUntil = 0;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'no-cache' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      // Other apps on this address keep their own caches; only old ones of ours go.
      .then((names) => Promise.all(names.filter((name) => name.startsWith('calculator-') && name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  const scope = new URL(self.registration.scope);
  if (event.request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  event.respondWith(freshOrSaved(event, url.origin + url.pathname));
});

async function freshOrSaved(event, address) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(address);

  const fresh = fetch(address, { cache: 'no-cache' }).then(async (response) => {
    if (response.ok) await cache.put(address, response.clone());
    return response;
  });
  if (!saved) return fresh; // nothing saved yet: only the network can answer

  // The network may answer late or never; keep the helper alive until it has,
  // so a late answer still refreshes the saved copy.
  const freshOrNothing = fresh.then((response) => (response.ok ? response : null), () => null);
  event.waitUntil(freshOrNothing);

  if (Date.now() < givenUpUntil) return saved;
  const waited = new Promise((resolve) => setTimeout(() => resolve(null), PATIENCE_MS));
  const response = await Promise.race([freshOrNothing, waited]);
  if (response) return response;
  givenUpUntil = Date.now() + GIVE_UP_MS;
  return saved;
}
