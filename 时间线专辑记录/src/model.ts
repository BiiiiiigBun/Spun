import { z } from 'zod'

const rating = z.number().min(0).max(5).multipleOf(0.5)
const date = z.union([z.iso.date(), z.literal('')])
const trackSchema = z.strictObject({
  id: z.string().min(1),
  title: z.string().min(1),
  artist: z.string(),
  number: z.int().positive(),
  disc: z.int().positive(),
  durationMs: z.int().nonnegative(),
  rating,
  review: z.string(),
})

export const albumSchema = z.strictObject({
  id: z.string().min(1),
  title: z.string().min(1),
  artist: z.string().min(1),
  artwork: z.union([z.url({ protocol: /^https$/ }), z.literal('')]),
  releaseDate: z.union([date, z.string().regex(/^\d{4}$/)]),
  addedAt: z.iso.datetime(),
  finishedOn: date,
  rating,
  review: z.string(),
  tracks: z.array(trackSchema),
  collectionId: z.int().positive().optional(),
  country: z.string().optional(),
  storeUrl: z.url({ protocol: /^https$/, hostname: /^(music|itunes)\.apple\.com$/ }).optional(),
})

export type Track = z.infer<typeof trackSchema>
export type Album = z.infer<typeof albumSchema>
export type Sort = 'releaseDate' | 'addedAt' | 'finishedOn'
export const sortLabels: Record<Sort, string> = {
  releaseDate: '发行时间', addedAt: '添加时间', finishedOn: '听完时间',
}

export function ratingAfterClick(current: number, star: number) {
  return current === star ? star - 0.5 : star
}

export function today(now = new Date()) {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map(n => String(n).padStart(2, '0')).join('-')
}

export function sortAlbums(albums: Album[], sort: Sort) {
  return [...albums].sort((a, b) => {
    if (Boolean(a[sort]) !== Boolean(b[sort])) return a[sort] ? -1 : 1
    return a[sort].localeCompare(b[sort]) || a.addedAt.localeCompare(b.addedAt)
  })
}

export function displayDate(album: Album, sort: Sort) {
  if (!album[sort]) return sort === 'finishedOn' ? '尚未听完' : '日期未知'
  const value = sort === 'addedAt' ? today(new Date(album.addedAt)) : album[sort]
  if (value.length === 4) return value + ' 年'
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC',
  }).format(new Date(value))
}
