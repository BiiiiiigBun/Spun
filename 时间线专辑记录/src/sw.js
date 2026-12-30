import { precacheAndRoute } from 'workbox-precaching'

precacheAndRoute(self.__WB_MANIFEST, { ignoreURLParametersMatching: [/^lang$/] })
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))

const cacheName = 'spun:covers:' + self.registration.scope

function isCover(url) {
  return url.protocol === 'https:' && url.origin !== self.location.origin &&
    url.hostname !== 'api.github.com' && url.hostname !== 'itunes.apple.com'
}

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET' || request.destination !== 'image' || !isCover(new URL(request.url))) return
  event.respondWith(caches.match(request, { cacheName }).then(response => response ?? fetch(request)))
})

let current
async function prepareCovers(urls) {
  const wanted = new Set(urls.map(value => new URL(value)).filter(isCover).map(url => url.href))
  current = wanted
  const cache = await caches.open(cacheName)
  const saved = new Set()
  for (const request of await cache.keys()) {
    if (current !== wanted) return null
    if (wanted.has(request.url)) saved.add(request.url)
    else await cache.delete(request)
  }
  let complete = wanted.size === new Set(urls).size
  async function download(url) {
    const apple = new URL(url).hostname.endsWith('.mzstatic.com')
    const response = await fetch(url, {
      mode: apple ? 'cors' : 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(20_000),
    })
    if (current !== wanted) return
    if (response.ok || response.type === 'opaque') await cache.put(url, response)
    else complete = false
  }
  // 分批下载，单个网址失效时继续缓存其余专辑。
  const queue = [...wanted].filter(url => !saved.has(url))
  for (let i = 0; i < queue.length; i += 4) {
    if (current !== wanted) return null
    const results = await Promise.allSettled(queue.slice(i, i + 4).map(download))
    if (results.some(result => result.status === 'rejected')) complete = false
  }
  return complete ? 'ready' : 'incomplete'
}

self.addEventListener('message', event => {
  if (event.data?.type === 'covers') {
    event.waitUntil(prepareCovers(event.data.urls).then(status => event.ports[0].postMessage(status)))
  }
})
