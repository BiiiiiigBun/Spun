/// <reference types="vite/client" />
import { discovery } from './discovery'
import type { Album } from './model'

const worker = import.meta.env.PROD && 'serviceWorker' in navigator
  ? navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready)
  : undefined

export type CoverStatus = 'preparing' | 'ready' | 'incomplete' | null
let covers: string[] = []
const cacheName = 'spun:covers:' + new URL('./', location.href).href

// 浏览器无法直接读取跨域图片的 HTTP 状态。移除解码失败的封面，让下次加载重新请求。
if (worker) {
  window.addEventListener('error', event => {
    const image = event.target
    if (navigator.onLine && image instanceof HTMLImageElement && covers.includes(image.src)) {
      void caches.open(cacheName).then(cache => cache.delete(image.src))
    }
  }, true)
}

export function cacheCovers(albums: Album[], notify: (status: CoverStatus) => void, refresh = false) {
  if (!worker || !navigator.onLine) return
  const urls = (albums.length ? albums : discovery)
    .map(album => album.artwork).filter(url => /^https:/i.test(url))
    .map(value => new URL(value).href)
  if (!refresh && covers.length === urls.length && covers.every((url, i) => url === urls[i])) return
  covers = urls
  notify(urls.length ? 'preparing' : null)
  void worker.then(registration => {
    if (covers !== urls) return
    const channel = new MessageChannel()
    channel.port1.onmessage = event => {
      channel.port1.close()
      if (covers === urls && urls.length) notify(event.data)
    }
    registration.active!.postMessage({ type: 'covers', urls }, [channel.port2])
  })
}

export async function clearCovers() {
  covers = []
  if ('caches' in window) await caches.delete(cacheName)
}
