import assert from 'node:assert/strict'
import test from 'node:test'
import { mergeAlbums, MergeConflict } from '../src/merge.ts'
import { lookupAlbum } from '../src/itunes.ts'

test('使用 iTunes 的真实专辑验证多设备合并', async t => {
  const first = await lookupAlbum(1443201834, 'US')
  const second = await lookupAlbum(1443411292, 'US')
  const base = [first]
  assert.ok(first.tracks.length > 1)

  await t.test('两边新增的专辑都保留，同一条记录不会重复添加', () => {
    assert.deepEqual(mergeAlbums([], [second], base), [first, second])
    assert.deepEqual(mergeAlbums([], base, structuredClone(base)), base)
  })

  await t.test('分别合并专辑和曲目的评分、点评、听完日期', () => {
    const local = structuredClone(base)
    const remote = structuredClone(base)
    local[0].rating = 3.5
    local[0].tracks[0].review = first.tracks[0].title
    remote[0].review = first.artist
    remote[0].finishedOn = new Date().toISOString().slice(0, 10)
    remote[0].tracks[0].rating = 4.5
    remote[0].tracks[1].rating = 5
    const expected = structuredClone(remote)
    expected[0].rating = 3.5
    expected[0].tracks[0].review = first.tracks[0].title
    assert.deepEqual(mergeAlbums(base, local, remote), expected)
    assert.deepEqual(mergeAlbums(base, remote, local), expected)
    assert.equal(base[0].rating, 0)
  })

  await t.test('同一首曲目评分冲突时保留其他修改', () => {
    const local = structuredClone(base)
    const remote = structuredClone(base)
    local[0].tracks[0].rating = 2.5
    local[0].rating = 4
    remote[0].tracks[0].rating = 3
    remote[0].review = first.artist
    assert.throws(() => mergeAlbums(base, local, remote), MergeConflict)
    for (const choice of ['local', 'remote'] as const) {
      const [result] = mergeAlbums(base, local, remote, choice)
      assert.equal(result.tracks[0].rating, choice === 'local' ? 2.5 : 3)
      assert.equal(result.rating, 4)
      assert.equal(result.review, first.artist)
    }
  })

  await t.test('删除与修改同时发生时，请求用户选择', () => {
    const changed = [{ ...first, rating: 0.5 }]
    assert.deepEqual(mergeAlbums(base, [], base), [])
    assert.throws(() => mergeAlbums(base, changed, []), MergeConflict)
    assert.deepEqual(mergeAlbums(base, changed, [], 'remote'), [])
    assert.deepEqual(mergeAlbums(base, changed, [], 'local'), changed)
  })
})
