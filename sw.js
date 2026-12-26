// Rede primeiro (para pegar versões novas), cópia guardada quando não há internet.
const NOME = 'torre-693f4df514';
const ARQUIVOS = ['./', 'index.html', 'manifest.webmanifest', 'icone.svg', 'icones/icone-192.png', 'icones/icone-512.png', 'icones/mascara-512.png', 'icones/apple-180.png', 'css/estilo.css', 'js/app.js', 'js/dados.js', 'js/regras.js', 'js/jogo.js', 'js/calendario.js', 'js/estado.js', 'js/cronometro.js'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(NOME).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('torre-') && k !== NOME).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(NOME);
    const guardado = await cache.match(e.request, { ignoreSearch: true });
    const rede = fetch(e.request).then((r) => { if (r.ok) cache.put(e.request, r.clone()); return r; });
    if (!guardado) return rede;
    rede.catch(() => {});
    // Internet ruim não pode travar o treino: depois de 2 segundos usa a cópia.
    const espera = new Promise((ok) => setTimeout(() => ok(guardado), 2000));
    return Promise.race([rede.then((r) => (r.ok ? r : guardado), () => guardado), espera]);
  })());
});
