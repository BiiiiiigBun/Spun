import type { Album, Track } from './model.ts'

export type AlbumFilters = {
  status?: 'finished' | 'unfinished'
  rating?: number
  year?: string
}

export type ReviewMatch = { track?: Track; review: string; start: number; end: number }

export function finishedYears(albums: Album[]) {
  return [...new Set(albums.map(album => album.finishedOn.slice(0, 4)).filter(Boolean))].sort().reverse()
}

export function searchLibrary(albums: Album[], query: string, filters: AlbumFilters = {}) {
  const term = query.trim()
  const pattern = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'iu')
  const results: { album: Album; notes: ReviewMatch[] }[] = []
  for (const album of albums) {
    if (filters.status && Boolean(album.finishedOn) !== (filters.status === 'finished')) continue
    if (filters.rating !== undefined && filters.rating !== album.rating) continue
    if (filters.year && album.finishedOn.slice(0, 4) !== filters.year) continue

    const notes: ReviewMatch[] = []
    if (term) {
      const addMatch = (review: string, track?: Track) => {
        if (!review) return
        const match = pattern.exec(review)
        if (match) notes.push({ track, review, start: match.index, end: match.index + match[0].length })
      }
      addMatch(album.review)
      for (const track of album.tracks) addMatch(track.review, track)
      if (!notes.length && !pattern.test(album.title) && !pattern.test(album.artist)) continue
    }
    results.push({ album, notes })
  }
  return results
}
