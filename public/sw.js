// The production build substitutes a content version and the local assets below.
const id = 'toneguide:' + self.registration.scope + ':'
const version = id + '__VERSION__'
const files = /*__ASSETS__*/ []
const local = new Set(files.map(path => new URL(path, self.registration.scope).href))
self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache => cache.addAll(
    [...local].map(url => new Request(url, { cache: 'reload' }))
  )))
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter(k => k.startsWith(id) && k !== version).map(k => caches.delete(k)))
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (request.mode === 'navigate') url.search = ''
  if (url.href === self.registration.scope) url.pathname += 'index.html'
  if (!local.has(url.href)) return
  event.respondWith(caches.open(version).then(async cache => (await cache.match(url.href)) || fetch(request)))
})
