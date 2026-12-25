/* Abre a Central sem internet. Com internet, sempre usa a versão nova. Só guarda os arquivos da página, nunca dados. */
const NOME = 'central-1f4f629227';
const ARQUIVOS = ['./', 'index.html', 'estilo.css?v=1f4f629227', 'app.js?v=1f4f629227', 'fontes/figtree.woff2', 'fontes/gabarito.woff2', 'icone-192.png', 'manifest.webmanifest'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(NOME).then((c) => c.addAll(ARQUIVOS.map((a) => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('central-') && k !== NOME).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(new URL('./', location).pathname)) return;
  e.respondWith(fetch(e.request).then((r) => (r.ok || !navigator.onLine ? r : Promise.reject(r))).catch(async () => (await caches.open(NOME)).match(e.request, { ignoreSearch: e.request.mode === 'navigate' }).then((r) => r || Response.error())));
});
