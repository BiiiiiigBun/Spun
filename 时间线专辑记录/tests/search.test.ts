import assert from 'node:assert/strict'
import test from 'node:test'
import { discovery } from '../src/discovery.ts'
import { albumSchema } from '../src/model.ts'
import { finishedYears, searchLibrary } from '../src/search.ts'

const addedAt = new Date().toISOString()
const rainbows = albumSchema.parse({
  ...discovery[6], addedAt, finishedOn: '2024-12-31', rating: 4.5,
  review: '从 15 Step 开始，节奏就很有意思。',
  tracks: [{
    id: crypto.randomUUID(), number: 1, disc: 1, title: '15 Step', artist: discovery[6].artist,
    durationMs: 0, rating: 5, review: '开头的节奏是五拍子，吉他进来时特别清楚。',
  }],
})
const blue = albumSchema.parse({ ...discovery[0], addedAt })
const abbey = albumSchema.parse({ ...discovery[1], addedAt, finishedOn: '2025-01-01', rating: 5 })
const albums = [rainbows, blue, abbey]

test('专辑和歌手搜索忽略大小写与首尾空白，并按原文查找标点', () => {
  assert.equal(searchLibrary(albums, '  mILeS davis  ')[0].album, blue)
  assert.equal(searchLibrary(albums, '(Remastered)')[0].album, abbey)
  assert.deepEqual(searchLibrary(albums, '.*'), [])
  assert.deepEqual(searchLibrary(albums, '  ').map(result => result.album), albums)
})

test('专辑总评和单曲批注保留原文位置，同一张专辑只显示一次', () => {
  const [review] = searchLibrary(albums, '15 step')
  const { start, end } = review.notes[0]
  assert.equal(review.album.review.slice(start, end), '15 Step')
  assert.equal(review.notes[0].track, undefined)
  const [note] = searchLibrary(albums, '吉他进来')
  assert.equal(note.notes[0].track, rainbows.tracks[0])
  const matches = searchLibrary(albums, '节奏')
  assert.equal(matches.length, 1)
  assert.deepEqual(matches[0].notes.map(match => match.review), [rainbows.review, rainbows.tracks[0].review])
})

test('组合筛选使用专辑评分和听完日期，支持半星和未评分', () => {
  const filters = { status: 'finished', rating: 4.5, year: '2024' } as const
  assert.equal(searchLibrary(albums, '五拍子', filters)[0].album, rainbows)
  assert.deepEqual(searchLibrary(albums, '五拍子', { ...filters, rating: 5 }), [])
  assert.deepEqual(searchLibrary(albums, '五拍子', { ...filters, year: '2007' }), [])
  assert.deepEqual(searchLibrary(albums, '', { status: 'finished' }).map(result => result.album), [rainbows, abbey])
  assert.deepEqual(searchLibrary(albums, '', { status: 'unfinished', rating: 0 }), [{ album: blue, notes: [] }])
  assert.deepEqual(searchLibrary(albums, '', { rating: 0 }), [{ album: blue, notes: [] }])
  assert.deepEqual(finishedYears([...albums, { ...blue, finishedOn: '2025-03-17' }]), ['2025', '2024'])
})
