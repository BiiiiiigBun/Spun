import assert from 'node:assert/strict'
import test from 'node:test'
import { searchAlbums, lookupAlbum } from '../src/itunes.ts'
import { albumSchema } from '../src/model.ts'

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
