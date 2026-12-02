/* Service worker do Festival Nostra Cultura.
   Estratégia: páginas sempre tentam a rede primeiro (o site muda até o
   festival), e o que já foi visitado fica em cache para abrir offline.
   Imagens do guia e mapas usam cache-primeiro. Mude VERSAO a cada
   alteração deste arquivo para invalidar o cache antigo. */
const VERSAO = 'nostra-cultura-v2';
const ESTATICOS = [
  '/manifest.webmanifest',
  '/assets/icon-192.png',
  '/assets/icon-512.png',
  '/assets/mapa/leaflet/leaflet.js',
  '/assets/mapa/leaflet/leaflet.css',
  '/assets/guia/capa-og.jpg'
].concat(Array.from({ length: 32 }, function (_, i) {
  return '/assets/guia/pg-' + String(i + 1).padStart(2, '0') + '.webp';
}));

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(VERSAO).then(function (cache) { return cache.addAll(ESTATICOS); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (chaves) {
      return Promise.all(chaves.filter(function (c) { return c !== VERSAO; }).map(function (c) { return caches.delete(c); }));
    }).then(function () { return self.clients.claim(); })
  );
});

function ehGuia(url) { return url.pathname.indexOf('/assets/guia/') === 0 && url.pathname.endsWith('.webp'); }
function ehTile(url) { return url.hostname.indexOf('tile.openstreetmap.org') !== -1; }
function ehLeaflet(url) { return url.pathname.indexOf('/assets/mapa/leaflet/') === 0; }

self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin && !ehTile(url)) return;
  try {
    if (ehGuia(url)) {
      // guia muda a cada troca de PDF: serve o cache na hora e atualiza
      // em segundo plano, para a próxima visita já vir a versão nova
      e.respondWith(
        caches.match(e.request).then(function (resposta) {
          var rede = fetch(e.request).then(function (r) {
            var copia = r.clone();
            caches.open(VERSAO).then(function (cache) { cache.put(e.request, copia); });
            return r;
          }).catch(function () { return resposta; });
          return resposta || rede;
        })
      );
      return;
    }
    if (ehTile(url) || ehLeaflet(url)) {
      // cache-primeiro: o mapa abre offline depois da 1ª visita
      e.respondWith(
        caches.match(e.request).then(function (resposta) {
          if (resposta) return resposta;
          return fetch(e.request).then(function (rede) {
            var copia = rede.clone();
            caches.open(VERSAO).then(function (cache) { cache.put(e.request, copia); });
            return rede;
          });
        })
      );
      return;
    }
    if (e.request.mode === 'navigate') {
      // páginas: rede primeiro, cache quando offline
      e.respondWith(
        fetch(e.request).then(function (rede) {
          var copia = rede.clone();
          caches.open(VERSAO).then(function (cache) { cache.put(e.request, copia); });
          return rede;
        }).catch(function () {
          return caches.match(e.request).then(function (resposta) {
            return resposta || caches.match('/');
          });
        })
      );
    }
  } catch (err) {
    // qualquer erro no worker: deixa a rede resolver sozinha
  }
});
