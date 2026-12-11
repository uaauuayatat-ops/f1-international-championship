const CACHE_NAME = "f1-championship-v27";

const FILES_TO_CACHE = [
  "./",
  "./index.html",
  "./estructura.html",
  "./pilotos.html",
  "./piloto.html",
  "./constructores.html",
  "./cuotas.html",
  "./duelo-interno.html",
  "./power-ranking.html",
  "./calendario.html",
  "./estadisticas.html",
  "./noticias.html",
  "./mercado.html",
  "./admin.html",
  "./manifest.json",

  "./CSS/style.css",

  "./js/app.js",
  "./js/admin.js",
  "./js/data.js",
  "./js/firebase-config.js",

  "./assets/icon-192.png",
  "./assets/icon-512.png"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(FILES_TO_CACHE))
  );
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

/* Estrategia:
   - HTML, JS y CSS: primero red (para que los cambios se vean al toque)
     y si falla, se usa la copia guardada.
   - Resto (imágenes, fuentes, etc.): primero caché. */
self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const accept = req.headers.get("accept") || "";
  const isHTML = req.mode === "navigate" || accept.includes("text/html");
  const isAsset = /\.(?:js|css)(?:\?|$)/.test(url.pathname + url.search);

  if (isHTML || isAsset) {
    event.respondWith(
      fetch(req)
        .then(res => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then(r => r || caches.match("./index.html")))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(r =>
      r || fetch(req).then(res => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then(c => c.put(req, copy));
        return res;
      })
    )
  );
});
