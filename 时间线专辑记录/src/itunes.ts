import { z } from 'zod'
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

async function request(path: 'search' | 'lookup', params: Record<string, string>, signal?: AbortSignal) {
  const url = new URL(path, 'https://itunes.apple.com')
  url.search = new URLSearchParams(params).toString()
  const timeout = AbortSignal.timeout(20_000)
  const response = await fetch(url, {
    credentials: 'omit',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  })
  if (response.status === 429) throw new Error('搜索次数过多，请稍后重试。')
  if (!response.ok) throw new Error(`iTunes 请求失败（${response.status}）。`)
  return responseSchema.parse(await response.json()).results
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

export async function searchAlbums(term: string, country = 'US', signal?: AbortSignal): Promise<SearchResult[]> {
  const query = term.trim()
  if (!query) return []
  const results = await request('search', {
    term: query, media: 'music', entity: 'album', country, limit: '24',
  }, signal)
  return results
    .filter(item => item.wrapperType === 'collection')
    .map(item => describeCollection(item, country))
}

export async function lookupAlbum(collectionId: number, country = 'US', signal?: AbortSignal): Promise<Album> {
  const results = await request('lookup', {
    id: String(collectionId), entity: 'song', country, limit: '200',
  }, signal)
  const collection = results.find(item => item.wrapperType === 'collection' && item.collectionId === collectionId)
  if (!collection) throw new Error('当前地区找不到这张专辑，请尝试其他地区。')
  const { trackCount, ...album } = describeCollection(collection, country)
  const tracks = results
    .filter(item => item.kind === 'song' && item.collectionId === collectionId)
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
  if (!tracks.length && trackCount) throw new Error('iTunes 暂未提供这张专辑的曲目，可以手动填写。')
  return {
    ...album,
    tracks,
    addedAt: new Date().toISOString(),
    finishedOn: '',
    rating: 0,
    review: '',
  }
}
