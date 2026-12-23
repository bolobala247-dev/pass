// Cho app chạy khi mất mạng. VERSION do "npm run stamp" tự ghi, đừng sửa tay.
const VERSION = '34170361b2a4';
const PREFIX = 'pass-app-';
const FILES = [
  './', 'index.html', 'style.css', 'manifest.webmanifest',
  'js/app.js', 'js/i18n.js', 'js/guide.js', 'js/ui.js', 'js/session.js', 'js/crypto.js', 'js/store.js', 'js/biometric.js', 'js/drive.js', 'js/config.js', 'js/generator.js', 'js/model.js',
  'js/vendor/argon2.umd.min.js',
  'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  self.skipWaiting(); // dùng bản mới ngay, không chờ đóng hết tab
  e.waitUntil(caches.open(PREFIX + VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k.startsWith(PREFIX) && k !== PREFIX + VERSION).map((k) => caches.delete(k)))));
});

self.addEventListener('message', (e) => { if (e.data === 'version') e.ports[0]?.postMessage(VERSION); });

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(PREFIX + VERSION).then(async (c) =>
    (await c.match(e.request, { ignoreSearch: true })) ?? fetch(e.request)));
});
