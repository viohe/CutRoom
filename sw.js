/* Newest version first; the last one that worked when there is no connection. */
const CACHE = 'cutroom-shell';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.pathname.endsWith('version.json')) return;
  const font = /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (u.origin !== location.origin && !font) return;
  e.respondWith((async () => {
    const box = await caches.open(CACHE), old = await box.match(r, { ignoreSearch: r.mode === 'navigate' });
    if (font && old) return old;
    const fresh = fetch(r, r.mode === 'navigate' ? { cache: 'no-cache' } : undefined).then((res) => { if (res.ok || res.type === 'opaque') box.put(r, res.clone()); return res; });
    if (!old) return fresh;
    const slow = new Promise((ok) => setTimeout(() => ok(old), 5000));
    return Promise.race([fresh.catch(() => old), slow]);
  })());
});
