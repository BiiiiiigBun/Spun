import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { readCover } from '../src/artwork.ts'
import { discovery } from '../src/discovery.ts'
import { albumSchema } from '../src/model.ts'

test('专辑封面支持现有 HTTPS 网址和空白封面', () => {
  const schema = albumSchema.shape.artwork
  assert.equal(schema.parse(''), '')
  for (const { artwork } of discovery) assert.equal(schema.parse(artwork), artwork)
  assert.equal(schema.safeParse(discovery[0].artwork.replace('https:', 'http:')).success, false)
})

test('上传的封面需要经过图片转换，不能直接保存原始 PNG 或 SVG', async () => {
  const png = await readFile(new URL('../public/spun-512.png', import.meta.url))
  const svg = await readFile(new URL('../public/spun.svg', import.meta.url))
  const schema = albumSchema.shape.artwork
  assert.equal(schema.safeParse('data:image/png;base64,' + png.toString('base64')).success, false)
  assert.equal(schema.safeParse('data:image/svg+xml;base64,' + svg.toString('base64')).success, false)
  const file = new File([svg], 'spun.svg', { type: 'image/svg+xml' })
  await assert.rejects(readCover(file), /JPEG、PNG 或 WebP/)
})
