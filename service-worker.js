/* ============================================================
   service-worker.js — کش و عملکرد آفلاین
   هر بار فایل‌ها را تغییر دادید، شماره نسخه CACHE را بالا ببرید.
   ============================================================ */
const CACHE = 'yakhchal-yar-v10';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './data.js',
  './jalali.js',
  './app.js',
  './manifest.json',
  './icon.png',
  './Shabnam.ttf',
  './Shabnam_Bold.ttf'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((cache) =>
      // اگر فایلی (مثلاً آیکن) موجود نبود، نصب شکست نخورد
      Promise.all(ASSETS.map((url) => cache.add(url).catch(() => null)))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  e.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => null);

      // اول کش (سریع و آفلاین)، در پس‌زمینه به‌روزرسانی
      if (cached) return cached;
      return network.then((res) => res || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()));
    })
  );
});
