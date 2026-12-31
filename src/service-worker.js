const cacheName = 'compute-fx-__VERSION__'
const assets = __ASSETS__

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)))
})

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('compute-fx-') && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()))
})

// 只缓存构建产物。远端汇率由应用按来源独立缓存，防止手动刷新拿到旧响应。
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return
  const path = url.pathname === '/index.html' ? '/' : url.pathname
  if (!assets.includes(path)) return
  event.respondWith(caches.open(cacheName).then(async cache => await cache.match(path) || fetch(event.request)))
})
