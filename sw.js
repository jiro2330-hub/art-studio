// 오프라인 캐시: 앱 파일과 AI 모델을 모두 기기에 저장해 인터넷 없이 동작
// 파일을 고치면 CACHE 이름의 숫자를 올려야 iPad가 새 버전을 받습니다.
const CACHE = 'ai-art-studio-v12';
const ASSETS = [
  "./",
  "./app.css",
  "./theme.css",
  "./app.js",
  "./brushes.js",
  "./colors.js",
  "./layers.js",
  "./export.js",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./index.html",
  "./manifest.webmanifest",
  "./models/style/group1-shard1of3",
  "./models/style/group1-shard2of3",
  "./models/style/group1-shard3of3",
  "./models/style/model.json",
  "./models/transformer/group1-shard1of1",
  "./models/transformer/model.json",
  "./vendor/tf.min.js",
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request).then(res => {
      if (res.ok && new URL(e.request.url).origin === location.origin) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
      }
      return res;
    }))
  );
});
