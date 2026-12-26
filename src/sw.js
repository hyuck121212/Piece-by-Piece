// Filled in by the build: version hash and file lists.
const VERSION = '__VERSION__', CORE = __CORE__, EXTRA = __EXTRA__;
const NAME = `pbp-${VERSION}`;
self.addEventListener('install', (e) => e.waitUntil(caches.open(NAME).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('pbp-') && n !== NAME).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
// The full-size pictures follow quietly once the game is running, for offline play.
self.addEventListener('message', (e) => { if (e.data === 'warm') e.waitUntil(caches.open(NAME).then(async (c) => { for (const u of EXTRA) if (!(await c.match(u))) await c.add(u).catch(() => {}); })); });
self.addEventListener('fetch', (e) => {
  const { request: r } = e;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin || r.headers.has('range')) return;
  if (r.mode === 'navigate') {
    if (new URL(r.url).pathname !== new URL('./', location).pathname) return;
    e.respondWith(Promise.race([fetch(r), new Promise((_, no) => setTimeout(no, 3000))]).catch(async () => (await caches.match('./', { ignoreVary: true })) ?? fetch(r)));
    return;
  }
  e.respondWith(caches.match(r, { ignoreVary: true }).then((hit) => hit ?? fetch(r).then((res) => { if (res.ok && res.type === 'basic') { const copy = res.clone(); e.waitUntil(caches.open(NAME).then((c) => c.put(r, copy))); } return res; })));
});
