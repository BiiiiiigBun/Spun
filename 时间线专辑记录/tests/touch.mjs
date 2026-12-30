import assert from 'node:assert/strict'
import { chromium, devices, webkit } from 'playwright'

const url = process.env.SPUN_URL || 'http://127.0.0.1:4173/'
const browser = process.env.WEBKIT ? await webkit.launch() : await chromium.launch({ channel: 'chrome' })

async function verifyHomeScreen(page) {
  const info = await page.evaluate(async () => {
    const manifestUrl = document.querySelector('link[rel="manifest"]').href
    const response = await fetch(manifestUrl)
    if (!response.ok) throw new Error('无法读取网页应用清单')
    const manifest = await response.json()
    const touchIcons = [...document.querySelectorAll('link[rel="apple-touch-icon"]')]
      .map(link => ({ src: link.href, sizes: link.sizes.value }))
    const sizes = await Promise.all([...touchIcons, ...manifest.icons].map(async icon => {
      const image = new Image()
      image.src = new URL(icon.src, manifestUrl).href
      await image.decode()
      const size = image.naturalWidth + 'x' + image.naturalHeight
      if (size !== icon.sizes) throw new Error(image.src + ' 图标尺寸不符')
      return size
    }))
    return {
      title: document.querySelector('meta[name="apple-mobile-web-app-title"]').content,
      start: new URL(manifest.start_url, manifestUrl).href,
      display: manifest.display, sizes,
    }
  })
  assert.equal(info.title, 'Spun')
  assert.equal(info.start, new URL('./', page.url()).href)
  assert.equal(info.display, 'standalone')
  assert.deepEqual(info.sizes.sort(), ['152x152', '167x167', '180x180', '192x192', '512x512'])
}

try {
  for (const device of ['iPhone 13', 'iPad (gen 7)']) {
    const page = await browser.newPage(devices[device])
    const front = page.locator('.current .front')
    const detail = page.locator('dialog.album-detail[open]')
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.setDefaultTimeout(15000)
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    await front.waitFor()
    await verifyHomeScreen(page)
    const { width, height } = page.viewportSize()
    const coords = await page.evaluate(() => {
      const box = selector => document.querySelector(selector).getBoundingClientRect()
      return {
        top: (box('.toolbar').bottom + box('.date').top) / 2,
        bottom: (box('.caption').bottom + box('.transport').top) / 2,
        center: box('.current').y + box('.current').height / 2,
        side: box('.current').right + 15,
      }
    })
    const toAlbum = async name => {
      await page.waitForFunction(title => {
        const flow = document.querySelector('.flow:not(.moving):not(.showing-back)')
        return flow?.querySelector('h1')?.textContent === title
      }, name)
      assert.equal(await detail.count(), 0)
    }
    const next = 'Viva La Vida or Death and All His Friends'
    await page.touchscreen.tap(coords.side, coords.center)
    await toAlbum(next)
    await front.tap()
    await detail.locator('.song').first().waitFor()
    await detail.locator('.return').waitFor()
    await page.touchscreen.tap(width / 2, height - 12)
    await toAlbum(next)
    await page.getByRole('button', { name: '上一张' }).tap()
    await toAlbum('In Rainbows')
    if (browser.browserType() === chromium) {
      const session = await page.context().newCDPSession(page)
      async function swipe(y, direction) {
        const distance = Math.min(215, width * 0.4)
        const start = width / 2 - direction * distance / 2
        for (let index = 0; index <= 14; index++) {
          await session.send('Input.dispatchTouchEvent', {
            type: index === 0 ? 'touchStart' : 'touchMove',
            touchPoints: [{ x: start + direction * distance * index / 14, y }],
          })
        }
        await page.waitForTimeout(120)
        await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      }
      for (const y of [coords.top, coords.bottom, coords.center]) {
        await swipe(y, -1)
        await toAlbum(next)
        await swipe(y, 1)
        await toAlbum('In Rainbows')
      }
    }
    await front.tap()
    await detail.locator('.song').first().waitFor()
    await detail.getByRole('button', { name: '记录这张专辑' }).tap()
    await page.getByRole('button', { name: '专辑点评' }).tap()
    await page.getByLabel('点评内容').fill('In Rainbows\nRadiohead')
    await page.getByRole('button', { name: '完成' }).tap()
    assert.equal(await detail.locator('.album-review').innerText(), 'In Rainbows\nRadiohead')
    await page.touchscreen.tap(width / 2, 12)
    await toAlbum('In Rainbows')
    await page.getByRole('button', { name: 'English', exact: true }).tap()
    await page.getByRole('button', { name: 'Log an album' }).tap()
    await page.getByLabel('Album title or artist').fill('Lady Gaga MAYHEM')
    const match = page.locator('.catalog-results .catalog-row')
      .filter({ hasText: /^MAYHEMLady Gaga · Mar 7, 2025/ }).first()
    const alert = page.locator('.catalog [role="alert"]')
    await match.or(alert).waitFor()
    assert.deepEqual(await alert.allTextContents(), [])
    await match.tap()
    const tracks = page.locator('.catalog-tracks li')
    await tracks.first().or(alert).waitFor()
    assert.deepEqual(await alert.allTextContents(), [])
    assert.equal(await tracks.count(), 14)
    assert.match(await tracks.first().innerText(), /Disease/)
    await page.getByRole('button', { name: 'Add album' }).tap()
    await toAlbum('MAYHEM')
    assert.equal(await page.locator('.date').innerText(), 'March 7, 2025')
    await page.getByRole('button', { name: '中文', exact: true }).tap()
    await toAlbum('MAYHEM')
    assert.equal(await page.locator('.date').innerText(), '2025年3月7日')
    assert.deepEqual(errors, [])
    console.log(device, browser.browserType().name(), '主屏幕图标、触控、中英文切换、搜索与添加专辑检查通过')
    await page.close()
  }
} finally {
  await browser.close()
}
