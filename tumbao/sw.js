// Tumbao como app: primero la red (siempre la última versión) y, sin conexión, lo ya visto.
const CACHE = 'tumbao-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || req.headers.has('range')) return;
  e.respondWith(
    // Los samples no cambian; lo demás se pregunta siempre al servidor para no quedarse con una versión vieja de la app
    (url.pathname.includes('/samples/') ? fetch(req) : fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })).then(res => {
      if (res.ok && res.status === 200) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || Response.error()))
  );
});
