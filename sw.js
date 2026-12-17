// Guarda la app en el dispositivo para que abra rápido y funcione con mala conexión.
const VERSION = "voto-abierto-v1";
const BASE = ["./", "./index.html", "./app.js", "./manifest.webmanifest", "./icons/icon-192.png",
  "./vendor/react.production.min.js", "./vendor/react-dom.production.min.js", "./vendor/lucide-react.min.js"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(BASE)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // La página y el código: primero la red (para recibir actualizaciones), si no hay red, lo guardado.
  if (url.pathname.endsWith("/") || url.pathname.endsWith(".html") || url.pathname.endsWith("app.js")) {
    e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(VERSION).then((x) => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
    return;
  }
  // Librerías y modelos: lo guardado primero (son pesados y no cambian).
  e.respondWith(caches.match(e.request).then((m) => m || fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); caches.open(VERSION).then((x) => x.put(e.request, c)); } return r; })));
});
