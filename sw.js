// Offline play. The newest version is used when there is a connection, and the saved copy when there isn't.
const STORE = 'tidehold', FILES = ['./', 'engine.js', 'art.js', 'game.js', 'reviews.js', 'tutorial.js', 'manifest.webmanifest', 'icon-192.png'];
const FONTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(STORE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), font = FONTS.includes(url.hostname);
  if (e.request.method !== 'GET' || !font && url.origin !== location.origin || url.pathname.endsWith('.mp4')) return; // the video is too big to save for offline
  const saved = () => caches.match(e.request, { ignoreSearch: !font });
  const fresh = () => fetch(e.request).then(r => { if (r.ok || r.type === 'opaque') { const copy = r.clone(); e.waitUntil(caches.open(STORE).then(c => c.put(e.request, copy))); } return r; });
  e.respondWith(font ? saved().then(r => r || fresh()) : fresh().catch(async () => await saved() || Response.error()));
});
