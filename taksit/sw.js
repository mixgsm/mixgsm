// MIX GSM - /taksit uygulamasi icin service worker.
// Amac: uygulama internetsiz de acilsin. Sayfa ve oranlar once internetten
// alinir (oran degisince herkese hemen gelir); internet yoksa son kopya acilir.
var CACHE = "mix-taksit-v1";
var FILES = [
  "/taksit/",
  "/taksit/taksit.js",
  "/taksit/manifest.webmanifest",
  "/taksit/icons/icon-192.png",
  "/taksit/icons/icon-512.png",
  "/fonts/inter-var-tr.woff2"
];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf("mix-taksit-") === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        var key = req.mode === "navigate" ? "/taksit/" : req;
        caches.open(CACHE).then(function (c) { c.put(key, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(req.mode === "navigate" ? "/taksit/" : req, { ignoreSearch: true });
    })
  );
});
