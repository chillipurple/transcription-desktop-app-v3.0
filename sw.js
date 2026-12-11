// HEP Transcriber offline support.
// Keeps a copy of the app on the device so it opens with no internet connection.
// Network first: when online, the latest version is fetched (and the copy refreshed);
// when offline, the saved copy is used. Audio and transcripts never pass through here.

const CACHE = 'hep-transcriber-v1.3';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Ignore query strings (e.g. analytics ?_gl=…) so the saved copy always matches
  const key = req.mode === 'navigate' ? './' : url.pathname;

  const network = fetch(req).then((res) => {
    if (res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then((cache) => cache.put(key, copy));
    }
    return res;
  });
  const saved = () => caches.match(key).then((hit) => hit || caches.match('./'));

  // On a weak signal, don't leave the screen blank: after 3 seconds use the saved copy
  // (the network response still refreshes the saved copy for next time).
  const timeout = new Promise((resolve) => setTimeout(resolve, 3000)).then(saved);

  event.respondWith(
    Promise.race([network, timeout])
      .then((res) => res || network)
      .catch(() => saved().then((hit) => hit || network))
  );
  event.waitUntil(network.catch(() => {}));
});
