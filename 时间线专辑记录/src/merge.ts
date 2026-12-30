import equal from 'fast-deep-equal'
import { LocalizedError } from './messages.ts'
import type { Album, Track } from './model.ts'

type Resolution = 'local' | 'remote' | undefined

const fieldNames: Record<string, [string, string]> = {
  rating: ['评分', 'rating'], review: ['点评', 'review'], finishedOn: ['听完日期', 'completion date'],
  artist: ['歌手', 'artist'], title: ['名称', 'title'], artwork: ['封面', 'cover'],
  releaseDate: ['发行日期', 'release date'], addedAt: ['添加时间', 'date added'], entry: ['记录', 'entry'],
}

export class MergeConflict extends LocalizedError {
  constructor(item: string, field: string) {
    const [zh, en] = fieldNames[field] ?? ['资料', 'details']
    super(`《${item}》的${zh}在两台设备上都有修改，请选择保留的版本。`,
      `The ${en} for “${item}” changed on both devices. Choose which version to keep.`)
    this.name = 'MergeConflict'
  }
}

function resolve<T>(local: T, remote: T, resolution: Resolution, title: string, field: string): T {
  if (resolution === 'local') return local
  if (resolution === 'remote') return remote
  throw new MergeConflict(title, field)
}

// 同一张专辑的评分、点评、听完日期和每首曲目都可以分别修改。
function mergeFields<T extends { title: string }>(
  base: T, local: T, remote: T, resolution: Resolution,
): T {
  const merged = { ...remote }
  const fields = Object.keys({ ...base, ...local, ...remote }) as (keyof T & string)[]
  for (const field of fields) {
    if (local[field] === base[field] || local[field] === remote[field]) continue
    merged[field] = remote[field] === base[field]
      ? local[field]
      : resolve(local[field], remote[field], resolution, base.title, field)
  }
  return merged
}

function indexById<T extends Album | Track>(items: T[]) {
  const index = new Map(items.map(item => [item.id, item]))
  if (index.size !== items.length) throw new LocalizedError('专辑或曲目的编号重复，无法合并记录。',
    'Spun cannot merge entries with duplicate album or track IDs.')
  return index
}

function mergeById<T extends Album | Track>(
  base: T[], local: T[], remote: T[], resolution: Resolution,
  mergeItem: (base: T, local: T, remote: T, resolution: Resolution) => T,
): T[] {
  const original = indexById(base)
  const ours = indexById(local)
  const theirs = indexById(remote)
  const merged: T[] = []
  for (const id of new Set([...theirs.keys(), ...ours.keys()])) {
    const before = original.get(id)
    const here = ours.get(id)
    const there = theirs.get(id)
    let result: T | undefined
    if (equal(here, before) || equal(here, there)) result = there
    else if (equal(there, before)) result = here
    else if (before && here && there) result = mergeItem(before, here, there, resolution)
    else {
      // 两边各自添加了相同编号的内容，或者删除与修改同时发生。
      const title = before?.title ?? here?.title ?? there!.title
      result = resolve(here, there, resolution, title, 'entry')
    }
    if (result) merged.push(result)
  }
  return merged
}

export function mergeAlbums(
  base: Album[], local: Album[], remote: Album[], resolution?: Resolution,
): Album[] {
  return mergeById(base, local, remote, resolution, (before, here, there) => {
    const { tracks: oldTracks, ...original } = before
    const { tracks: localTracks, ...ours } = here
    const { tracks: remoteTracks, ...theirs } = there
    return {
      ...mergeFields(original, ours, theirs, resolution),
      tracks: mergeById(oldTracks, localTracks, remoteTracks, resolution, mergeFields),
    }
  })
}
