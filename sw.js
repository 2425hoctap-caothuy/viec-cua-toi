// Có mạng thì lấy bản mới, mất mạng thì dùng bản đã lưu. Không đụng tới dữ liệu tải từ nơi khác.
const BAN = 'viec-cua-toi-5';
self.addEventListener('install', e => e.waitUntil(caches.open(BAN)
  .then(c => c.addAll(['./', 'kieu.css', 'nen.js', 'app.js', 'loc.js', 'dongbo.js', 'icon-192.png'])).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const ban = r.clone(); caches.open(BAN).then(c => c.put(e.request, ban)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
