import { z } from 'zod'
import { LocalizedError } from './messages.ts'
import { albumSchema, type Album, type Track } from './model.ts'

const responseSchema = z.object({
  results: z.array(z.looseObject({ wrapperType: z.string() })),
})

const collectionSchema = z.object({
  collectionId: z.int().positive(),
  collectionName: z.string().min(1),
  artistName: z.string().min(1),
  collectionViewUrl: albumSchema.shape.storeUrl,
  artworkUrl100: albumSchema.shape.artwork.optional(),
  releaseDate: z.iso.datetime().optional(),
  trackCount: z.int().nonnegative().optional(),
})

const trackSchema = z.object({
  trackId: z.int().positive(),
  trackName: z.string().min(1),
  artistName: z.string().optional(),
  trackNumber: z.int().positive(),
  discNumber: z.int().positive().optional(),
  trackTimeMillis: z.int().nonnegative().optional(),
})

function requestInBrowser(url: URL, signal: AbortSignal) {
  signal.throwIfAborted()
  return new Promise<unknown>((resolve, reject) => {
    const frame = document.createElement('iframe')
    frame.hidden = true
    frame.sandbox.add('allow-scripts')
    frame.src = './itunes.html#' + url.href
    function cleanup() {
      frame.remove()
      window.removeEventListener('message', receive)
      signal.removeEventListener('abort', abort)
    }
    function abort() {
      cleanup()
      reject(signal.reason)
    }
    function receive(event: MessageEvent) {
      if (event.source !== frame.contentWindow || event.origin !== 'null') return
      cleanup()
      if (event.data === null) reject(new LocalizedError(
        'iTunes 暂时无法响应，请稍后重试。', 'iTunes is unavailable. Please try again later.',
      ))
      else resolve(event.data)
    }
    window.addEventListener('message', receive)
    signal.addEventListener('abort', abort, { once: true })
    document.body.append(frame)
  })
}

async function requestJson(url: URL, signal: AbortSignal) {
  const response = await fetch(url, { credentials: 'omit', signal })
  if (response.status === 429) throw new LocalizedError('搜索次数过多，请稍后重试。', 'Too many searches. Please try again later.')
  if (!response.ok) throw new LocalizedError(
    `iTunes 请求失败（${response.status}）。`, `The iTunes request failed (HTTP ${response.status}).`,
  )
  return response.json()
}

async function request(path: 'search' | 'lookup', params: Record<string, string>, signal?: AbortSignal) {
  const url = new URL(path, 'https://itunes.apple.com')
  url.search = new URLSearchParams(params).toString()
  const timeout = AbortSignal.timeout(20_000)
  const active = signal ? AbortSignal.any([signal, timeout]) : timeout
  const data = typeof document === 'undefined'
    ? await requestJson(url, active) : await requestInBrowser(url, active)
  return responseSchema.parse(data).results
}

function describeCollection(raw: unknown, country: string) {
  const data = collectionSchema.parse(raw)
  return {
    id: `itunes-${data.collectionId}`,
    collectionId: data.collectionId,
    country,
    title: data.collectionName,
    artist: data.artistName,
    artwork: data.artworkUrl100?.replace('100x100bb', '1000x1000bb') ?? '',
    releaseDate: data.releaseDate?.slice(0, 10) ?? '',
    storeUrl: data.collectionViewUrl,
    trackCount: data.trackCount,
  }
}

export type SearchResult = ReturnType<typeof describeCollection>

function words(value: string) {
  return value.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

function relevance(query: string, title: string, artist: string) {
  const name = words(title)
  const singer = words(artist)
  const combined = singer + ' ' + name
  if (query === combined || query === name + ' ' + singer) return 10
  if (query === name) return 9
  if (query === singer) return 8
  const parts = query.split(' ').filter(word => word !== 'the')
  const matching = parts.filter(word => combined.includes(word)).length
  return matching / Math.max(1, parts.length)
}

const cache = new Map<string, SearchResult[]>()

export async function searchAlbums(term: string, country = 'US', signal?: AbortSignal): Promise<SearchResult[]> {
  const query = term.trim().replace(/([a-z0-9])的(?=[a-z0-9])/gi, '$1 ')
  if (!query) return []
  const key = country + ':' + query.toLowerCase()
  const saved = cache.get(key)
  if (saved) return saved
  for (const region of new Set([country, 'US', 'GB'])) {
    const results = await searchRegion(query, region, signal)
    if (!results.length) continue
    if (cache.size >= 20) cache.delete(cache.keys().next().value!)
    cache.set(key, results)
    return results
  }
  return []
}

async function searchRegion(query: string, country: string, signal?: AbortSignal) {
  const phrase = words(query)
  // iPhone 上 media=music 会让 iTunes 重定向到音乐 App，使用 entity 指定专辑和歌曲。
  const results = await request('search', {
    term: query, entity: 'album,song', country, limit: '200',
  }, signal)
  const albums = new Map<number, SearchResult>()
  const references = new Map<number, number>()
  let bestArtist: number | undefined
  let bestScore = -1
  // 歌曲资料提供所属专辑的编号。按编号读取专辑，确保发行日期和封面属于正确版本。
  for (const item of results) {
    if (typeof item.collectionId !== 'number' || typeof item.collectionName !== 'string' ||
        typeof item.artistName !== 'string') continue
    if (item.wrapperType === 'collection') albums.set(item.collectionId, describeCollection(item, country))
    const score = relevance(phrase, item.collectionName, item.artistName)
    if (typeof item.artistId === 'number' && score > bestScore) {
      bestArtist = item.artistId
      bestScore = score
    }
    if (score > 0) references.set(item.collectionId, score)
  }

  // 一次批量查询同时取得歌手的其他版本和搜索结果中提及的专辑。
  const ids = [...references].filter(([id]) => !albums.has(id))
    .sort((a, b) => b[1] - a[1]).slice(0, 50).map(([id]) => id)
  if (bestArtist) ids.unshift(bestArtist)
  if (ids.length) {
    const extra = await request('lookup', { id: ids.join(','), entity: 'album', country, limit: '200' }, signal)
    for (const item of extra) {
      if (item.wrapperType !== 'collection') continue
      const album = describeCollection(item, country)
      if (references.has(album.collectionId) || relevance(phrase, album.title, album.artist) >= 0.5) {
        albums.set(album.collectionId, album)
      }
    }
  }
  return [...albums.values()].map(album => ({
    album, score: relevance(phrase, album.title, album.artist), isAlbum: Number((album.trackCount ?? 0) > 3),
  })).sort((a, b) => b.score - a.score || b.isAlbum - a.isAlbum)
    .map(result => result.album)
}

export async function lookupAlbum(collectionId: number, country = 'US', signal?: AbortSignal): Promise<Album> {
  // 部分地区仅列出专辑信息。只采用相同 collectionId 的曲目，保留原来的发行版本。
  for (const region of new Set([country, 'US', 'GB'])) {
    const results = await request('lookup', {
      id: String(collectionId), entity: 'song', country: region, limit: '200',
    }, signal)
    const collection = results.find(item => item.wrapperType === 'collection' && item.collectionId === collectionId)
    if (!collection) continue
    const songs = results.filter(item => item.kind === 'song' && item.collectionId === collectionId)
    if (songs.length) return makeAlbum(describeCollection(collection, region), songs)
  }
  throw new LocalizedError(
    'iTunes 暂未提供这张专辑的曲目，可以手动填写。',
    'iTunes has no track list for this album. You can enter it manually.',
  )
}

function makeAlbum({ trackCount: _, ...album }: SearchResult, songs: unknown[]): Album {
  const tracks = songs
    .map((item): Track => {
      const song = trackSchema.parse(item)
      return {
        id: `itunes-${song.trackId}`,
        title: song.trackName,
        artist: song.artistName ?? album.artist,
        disc: song.discNumber ?? 1,
        number: song.trackNumber,
        durationMs: song.trackTimeMillis ?? 0,
        rating: 0,
        review: '',
      }
    })
    .sort((a, b) => a.disc - b.disc || a.number - b.number)
  return {
    ...album,
    tracks,
    addedAt: new Date().toISOString(),
    finishedOn: '',
    rating: 0,
    review: '',
  }
}
