import assert from 'node:assert/strict'
import test from 'node:test'
import { searchAlbums, lookupAlbum } from '../src/itunes.ts'
import { albumSchema } from '../src/model.ts'

test('仅搜索专辑名称也可以找到 MAYHEM 的不同发行版本', async () => {
  const results = await searchAlbums('mayhem')
  const versions = results.filter(item => item.artist === 'Lady Gaga' && item.title === 'MAYHEM')
  assert.ok(versions.length >= 2)
  assert.equal(new Set(results.map(item => item.id)).size, results.length)
  for (const [date, count] of [['2025-03-07', 14], ['2025-09-01', 17]] as const) {
    const version = versions.find(item => item.releaseDate === date)
    assert.ok(version)
    const album = await lookupAlbum(version.collectionId, version.country)
    albumSchema.parse(album)
    assert.equal(album.tracks.length, count)
    assert.equal(album.tracks[0].title, 'Disease')
    assert.equal(album.tracks.at(-1)?.title, 'Die With A Smile')
  }
})

test('完整版本名称优先匹配，特别版保持专辑编号并读出两张碟', async () => {
  const [version] = await searchAlbums('lana del rey born to die - the paradise edition (special version)')
  assert.equal(version.artist, 'Lana Del Rey')
  assert.match(version.title, /Paradise Edition \(Special Version\)/i)
  const album = await lookupAlbum(version.collectionId, 'CN')
  albumSchema.parse(album)
  assert.equal(album.id, version.id)
  assert.equal(album.tracks.length, 24)
  assert.equal(album.tracks.at(-1)?.disc, 2)
  assert.equal(album.tracks.at(-1)?.title, 'Burning Desire')
  assert.equal(new Set(album.tracks.map(track => track.id)).size, album.tracks.length)
})

test('仅输入歌手名称可以找到特别版', async () => {
  const matches = await searchAlbums('Lana Del Rey')
  assert.ok(matches.some(item => item.artist === 'Lana Del Rey' &&
    /Born to Die.*Paradise Edition \(Special Version\)/i.test(item.title)))
})

test('使用 iTunes 搜索专辑，读取对应曲目及高清封面', async () => {
  const albums = await searchAlbums('In Rainbows Radiohead')
  const match = albums.find(album => album.artist === 'Radiohead' && album.title === 'In Rainbows')
  assert.ok(match)
  const album = await lookupAlbum(match.collectionId, match.country)
  albumSchema.parse(album)
  assert.equal(album.id, match.id)
  assert.equal(album.releaseDate.slice(0, 4), '2007')
  assert.equal(album.tracks.length, 10)
  assert.equal(album.tracks[0].title, '15 Step')
  assert.equal(album.tracks[9].title, 'Videotape')
  assert.match(album.artwork, /1000x1000/)
  const artwork = await fetch(album.artwork, { method: 'HEAD', signal: AbortSignal.timeout(20_000) })
  assert.ok(artwork.ok)
  assert.match(artwork.headers.get('content-type') ?? '', /^image\//)
})

test('读取超过 50 首的多碟专辑，按照碟号和曲号排列', async () => {
  const album = await lookupAlbum(404463399)
  albumSchema.parse(album)
  assert.ok(album.tracks.length > 50)
  assert.ok(album.tracks.at(-1)!.disc > 1)
  assert.equal(new Set(album.tracks.map(track => track.id)).size, album.tracks.length)
  for (let index = 1; index < album.tracks.length; index++) {
    const previous = album.tracks[index - 1]
    const current = album.tracks[index]
    assert.ok(previous.disc < current.disc ||
      (previous.disc === current.disc && previous.number < current.number))
  }
})
