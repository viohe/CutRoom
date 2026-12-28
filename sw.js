/* Opens at once from the copy on this phone, then fetches the newest version and tells the page about it.
   With no connection the copy is what you get. */
const CACHE = 'cutroom-shell';
const buildOf = (text) => (text.match(/"build": ?"(\w+)"/) || [])[1] || '';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
/* fetch a page again, keep it, and say so when it is a different version */
async function newest(box, key) {
  const res = await fetch(key, { cache: 'no-cache' }); if (!res.ok) return res;
  const b = await box, old = await b.match(key), now = buildOf(await res.clone().text()), was = old ? buildOf(await old.text()) : now;
  await b.put(key, res.clone());
  if (now && now !== was) for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) c.postMessage({ fresh: now });
  return res;
}
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.search.startsWith('?v=') /* the app puts a new version away by itself */ || u.pathname.endsWith('version.json') || u.pathname.includes('/battle/') || u.pathname.includes('/speed/') || u.pathname.includes('/silk/') || u.pathname.includes('/voice/') || /\/(music|sounds)\/.+\.(m4a|flac)$/.test(u.pathname)) return; // the clips of a battle and the songs are kept with the project, not here
  const font = /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname), box = caches.open(CACHE);
  if (u.origin !== location.origin && !font) return;
  if (r.mode === 'navigate') {
    const key = u.origin + u.pathname, fresh = newest(box, key);
    e.waitUntil(fresh.catch(() => {}));
    e.respondWith(box.then((b) => b.match(key)).then((old) => old || fresh));
    return;
  }
  e.respondWith((async () => {
    const b = await box, old = await b.match(r);
    if (font && old) return old;
    const fresh = fetch(r).then((res) => { if (res.ok || res.type === 'opaque') b.put(r, res.clone()); return res; });
    return old ? fresh.catch(() => old) : fresh;
  })());
});
