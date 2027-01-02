const VERSION = '7774a45794', STORE = 'crabbeard-' + VERSION, FONT_STORE = 'tidehold';
const FILES = ['./', ...['engine.js', 'art.js', 'game.js', 'reviews.js', 'account.js', 'pvp.js', 'tutorial.js'].map(f => f + '?v=' + VERSION), 'manifest.webmanifest', 'icon-192.png'];
const FONTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(STORE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('crabbeard-') && k !== STORE) await caches.delete(k);
  const old = await caches.open(FONT_STORE); // earlier versions kept game files here too
  for (const r of await old.keys()) if (new URL(r.url).origin === location.origin) await old.delete(r);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const r = e.request, url = new URL(r.url);
  if (r.method !== 'GET') return;
  if (FONTS.includes(url.hostname)) return e.respondWith((async () => {
    const c = await caches.open(FONT_STORE), hit = await c.match(r); if (hit) return hit;
    const got = await fetch(r); if (got.ok || got.type === 'opaque') e.waitUntil(c.put(r, got.clone())); return got;
  })());
  if (url.origin !== location.origin || /[.]mp4$|version[.]json$/.test(url.pathname)) return; // the video is too big to save for offline
  const saved = async (key, how) => (await caches.open(STORE)).match(key, how);
  // The page itself: always ask for the newest, and use the saved one when there is no connection.
  if (r.mode === 'navigate') return e.respondWith(fetch(r, { cache: 'no-cache' }).catch(async () => await saved('./') || Response.error()));
  e.respondWith((async () => await saved(r) || fetch(r).catch(async () => await saved(r, { ignoreSearch: true }) || Response.error()))());
});
