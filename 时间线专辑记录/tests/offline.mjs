import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chromium, webkit } from 'playwright'
import { createServer } from 'vite'
import { lookupAlbum } from '../src/itunes.ts'
import { albumSchema } from '../src/model.ts'

const url = process.env.SPUN_URL || 'http://127.0.0.1:4173/'
const browser = process.env.WEBKIT ? await webkit.launch() : await chromium.launch({ channel: 'chrome' })
const context = await browser.newContext({ viewport: { width: 320, height: 568 } })
context.setDefaultTimeout(20_000)
const errors = []
context.on('weberror', event => errors.push(event.error().message))
const button = (page, name) => page.getByRole('button', { name, exact: true })

async function verifySnapshot() {
  // 使用真实专辑和 Git 计算的文件版本，直接验证应用的 IndexedDB 读写。
  const albums = [await lookupAlbum(1109714933)]
  const input = JSON.stringify({ version: 1, albums }) + '\n'
  const sha = execFileSync('git', ['hash-object', '--stdin'], { input, encoding: 'utf8' }).trim()
  const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false, watch: null } })
  await server.listen()
  const page = await context.newPage()
  try {
    await page.goto(server.resolvedUrls.local[0], { waitUntil: 'domcontentloaded' })
    await page.locator('.current').waitFor()
    await page.evaluate(async base => {
      const { saveLocal } = await import('/src/storage.ts')
      await saveLocal(base)
    }, { albums, sha })
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: /^我的专辑/ }).waitFor()
    assert.equal(await page.locator('h1').innerText(), albums[0].title)
    await button(page, '连接 GitHub').click()
    await button(page, '清除本机快照和封面缓存').click()
    await page.getByRole('button', { name: /^iTunes 精选/ }).waitFor()
    assert.equal(await page.evaluate(async () => (await import('/src/storage.ts')).loadLocal()), undefined)

    await page.evaluate(async base => {
      const { set } = await import('/node_modules/idb-keyval/dist/index.js')
      const [album] = base.albums
      await set('spun:pending', { base, albums: [{ ...album, rating: 4.5 }] })
    }, { albums, sha })
    await page.reload({ waitUntil: 'domcontentloaded' })
    await button(page, '本机待同步').waitFor()
    assert.equal(await page.locator('.caption .stars button').last().getAttribute('aria-pressed'), 'mixed')
    await page.locator('.current .front').click()
    await button(page, '移除专辑').click()
    await button(page, '确认移除').click()
    await page.reload({ waitUntil: 'domcontentloaded' })
    await button(page, '本机待同步').waitFor()
    await page.getByRole('button', { name: /^iTunes 精选/ }).waitFor()
    const saved = await page.evaluate(async () => (await import('/src/storage.ts')).loadLocal())
    assert.deepEqual(saved, { base: { albums, sha }, albums: [] })
  } finally {
    await page.close()
    await server.close()
  }
}

async function verifyOffline() {
  const page = await context.newPage()
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await button(page, '记录这张专辑').click()
  await page.getByRole('button', { name: /^我的专辑/ }).waitFor()
  const cover = await page.locator('.current .front > img').getAttribute('src')
  await button(page, '记录新专辑').click()
  await button(page, '手动填写').click()
  await page.locator('[name=title]').fill('Kind of Blue')
  await page.locator('[name=artist]').fill('Miles Davis')
  await page.locator('[name=releaseDate]').fill('1959')
  await page.locator('[name=tracks]').fill('So What\nFreddie Freeloader\nBlue in Green\nAll Blues\nFlamenco Sketches')
  const file = page.locator('input[type=file]')
  await file.setInputFiles('public/spun.svg')
  await page.getByRole('alert').waitFor()
  assert.ok(await button(page, '添加专辑').isDisabled())
  await file.setInputFiles('public/spun-512.png')
  const image = page.getByAltText('封面预览')
  await image.waitFor()
  const artwork = await image.getAttribute('src')
  assert.match(artwork, /^data:image\/jpeg;base64,/)
  albumSchema.shape.artwork.parse(artwork)
  assert.ok(await page.locator('.catalog-form').evaluate(node => node.scrollWidth <= node.clientWidth))
  await button(page, '添加专辑').click()
  await page.getByRole('heading', { name: 'Kind of Blue' }).waitFor()
  await page.waitForFunction(() => !Object.keys(localStorage).some(key => key.startsWith('spun:edit:')))
  await button(page, '本机待同步').click()
  await page.getByText('专辑封面已缓存，可以离线查看。').waitFor()
  assert.ok(await page.evaluate(async url => (await caches.match(url))?.ok, cover))
  await page.close()

  await context.setOffline(true)
  const offline = await context.newPage()
  const response = await offline.goto(new URL('?lang=en', url).href, { waitUntil: 'domcontentloaded' })
  assert.ok(response.fromServiceWorker())
  await button(offline, 'Offline').waitFor()
  await offline.waitForFunction(() => document.querySelector('.current .art')?.naturalWidth >= 600)
  assert.equal(await offline.locator('.current .front > img').getAttribute('src'), cover)
  await button(offline, 'Previous album').click()
  await offline.getByRole('heading', { name: 'Kind of Blue' }).waitFor()
  const front = offline.locator('.current .front')
  assert.equal(await front.locator(':scope > img').getAttribute('src'), artwork)
  await front.click()
  await button(offline, 'Edit cover').click()
  await button(offline, 'Remove cover').click()
  await offline.getByLabel('Cover URL').fill('http://example.org/')
  assert.ok(await button(offline, 'Save cover').isDisabled())
  await offline.locator('input[type=file]').setInputFiles('public/spun-192.png')
  await offline.getByAltText('Cover preview').waitFor()
  await button(offline, 'Save cover').click()
  await button(offline, 'Note · So What').click()
  await offline.getByLabel('Review or note').fill('开头的低音提琴')
  await button(offline, 'Done').click()
  const home = await offline.goto(url, { waitUntil: 'domcontentloaded' })
  assert.ok(home.fromServiceWorker())
  await offline.getByRole('button', { name: /^我的专辑/ }).click()
  await offline.getByRole('searchbox').fill('低音提琴')
  await offline.locator('.jump-note').click()
  assert.equal(await offline.locator('.song-review mark').innerText(), '低音提琴')
  await button(offline, '返回封面').click()
  await offline.waitForFunction(() => document.querySelector('.current .art')?.naturalWidth === 192)
  await context.setOffline(false)
  await button(offline, '本机待同步').waitFor()
  await offline.close()
}

try {
  await verifySnapshot()
  await verifyOffline()
  assert.deepEqual(errors, [])
  console.log('专辑快照、删除记录、封面上传和更换、离线启动、封面缓存、离线点评及搜索检查通过。')
} finally {
  await browser.close()
}
