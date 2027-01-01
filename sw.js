/* sw.js — Service worker: aset statis cache-dulu + segarkan di latar; halaman jaringan-dulu
   dengan cadangan offline. Permintaan API Apps Script TIDAK PERNAH di-cache.
   Naikkan VERSI setiap rilis agar HP mengambil berkas terbaru. */
const VERSI = 'undian31-v1.0.6';
const ASET = ['./', './index.html', './panitia.html', './tv.html', './admin.html', './manifest.json',
  './css/base.css?v=1.0.6', './css/panitia.css?v=1.0.6', './css/tv.css?v=1.0.6', './css/admin.css?v=1.0.6',
  './js/config.js?v=1.0.6', './js/core.js?v=1.0.6', './js/panitia.js?v=1.0.6', './js/tv.js?v=1.0.6', './js/admin.js?v=1.0.6', './js/baca-tabel.js?v=1.0.6',
  './img/logo-kkb.png', './img/logo-aciro.png', './img/icon-192.png', './img/icon-512.png', './img/favicon.png', './img/apple-touch-icon.png'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSI).then((c) => c.addAll(ASET)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== VERSI).map((x) => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;                                                     // POST API lewat langsung
  if (/script\.google(usercontent)?\.com$/.test(url.hostname) || url.hostname.endsWith('googleusercontent.com') && url.pathname.indexOf('/macros/') >= 0) return;
  if (url.hostname === 'drive.google.com') return;                                     // foto hadiah: biarkan cache HTTP browser
  if (req.mode === 'navigate') {                                                        // halaman: jaringan dulu
    e.respondWith(fetch(req).then((r) => { const c = r.clone(); caches.open(VERSI).then((x) => x.put(req, c)); return r; })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./panitia.html'))));
    return;
  }
  if (url.origin === location.origin || /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {   // aset: cache dulu + segarkan
    e.respondWith(caches.match(req).then((hit) => {
      const ambil = fetch(req).then((r) => { if (r && (r.ok || r.type === 'opaque')) { const c = r.clone(); caches.open(VERSI).then((x) => x.put(req, c)); } return r; }).catch(() => hit);
      return hit || ambil;
    }));
  }
});
