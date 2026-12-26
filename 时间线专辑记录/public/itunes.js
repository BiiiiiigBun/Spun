// 只允许在独立的沙盒中执行 iTunes 回调。
if (parent !== window && window.origin === 'null') {
  const url = new URL(location.hash.slice(1))
  if (url.origin !== 'https://itunes.apple.com' || !['/search', '/lookup'].includes(url.pathname)) {
    throw new Error('iTunes 地址无效')
  }
  const deliver = data => parent.postMessage(data, location.origin)
  const script = document.createElement('script')
  url.searchParams.set('callback', 'receiveAlbums')
  script.src = url.href
  window.receiveAlbums = deliver
  script.onerror = () => deliver(null)
  document.head.append(script)
}
