import test from 'node:test'
import assert from 'node:assert/strict'
import { discovery } from '../src/discovery.ts'
import { displayDate, ratingAfterClick, sortAlbums, today } from '../src/model.ts'

test('五颗星分别支持整数和半星，点击其他星星时评为整数', () => {
  for (let n = 1; n <= 5; n++) {
    assert.equal(ratingAfterClick(0, n), n)
    assert.equal(ratingAfterClick(n, n), n - 0.5)
    assert.equal(ratingAfterClick(n - 0.5, n), n)
    assert.equal(ratingAfterClick(n - 1, n), n)
  }
})

test('日期显示保留发行日期和设备当地的日历日期', () => {
  assert.equal(displayDate(discovery[6], 'releaseDate'), '2007年10月10日')
  assert.equal(displayDate(discovery[6], 'finishedOn'), '尚未听完')
  assert.equal(displayDate(discovery[6], 'releaseDate', 'en'), 'October 10, 2007')
  assert.equal(displayDate(discovery[6], 'finishedOn', 'en'), 'Not finished yet')
  assert.equal(displayDate(discovery[6], 'addedAt', 'en'), 'Date unknown')
  const now = new Date()
  assert.equal(today(now), new Intl.DateTimeFormat('sv-SE').format(now))
})

test('按发行时间排序时保留原来的数组和全部专辑', () => {
  const input = [...discovery].reverse()
  assert.deepEqual(sortAlbums(input, 'releaseDate'), discovery)
  assert.equal(input[0], discovery.at(-1))
  assert.equal(new Set(discovery.map(album => album.id)).size, discovery.length)
})
