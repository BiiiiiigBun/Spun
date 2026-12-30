import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright'

const url = process.env.SPUN_URL || 'http://127.0.0.1:4173/'
const browser = process.env.WEBKIT ? await webkit.launch() : await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
const errors = []
page.on('pageerror', error => { console.error(error); errors.push(error.message) })
page.on('console', message => {
  if (message.type() === 'error') console.error(message.text())
})
page.setDefaultTimeout(12000)
const button = name => page.getByRole('button', { name, exact: true })
const front = page.locator('.current .front')
const dialog = page.locator('dialog.album-detail[open]')
const back = dialog.locator('.liner')
const title = page.locator('h1')
const score = (parent, value) => parent.locator('.stars button').nth(value - 1)

async function verifyLayout(width, height) {
  await page.setViewportSize({ width, height })
  await page.waitForTimeout(100)
  const boxes = await page.evaluate(() => {
    const size = name => document.querySelector(name).getBoundingClientRect().toJSON()
    return ['.toolbar', '.date', '.front[tabindex="0"]', '.caption', '.transport'].map(size)
  })
  const [header, date, cover, caption, transport] = boxes
  console.log(width, height, boxes.map(box => [Math.round(box.y), Math.round(box.bottom)]))
  assert.ok(Math.abs(cover.x + cover.width / 2 - width / 2) < 1)
  assert.ok(header.bottom <= date.y && date.bottom < cover.y)
  assert.ok(cover.bottom <= caption.y && caption.bottom <= transport.y)
  assert.ok(transport.bottom <= height)
  assert.ok(await front.evaluate(node => {
    const box = node.getBoundingClientRect()
    return node.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
  }))
  const angles = await page.locator('.current').evaluate(node => {
    const yaw = cover => new DOMMatrix(getComputedStyle(cover).transform).m31
    return [yaw(node.previousElementSibling), yaw(node), yaw(node.nextElementSibling)]
  })
  assert.ok(angles[0] > 0 && Math.abs(angles[1]) < 0.001 && angles[2] < 0)
}

async function expectFocus(name) {
  await page.waitForFunction(expected => {
    const flow = document.querySelector('.flow:not(.moving):not(.showing-back)')
    if (flow?.querySelector('h1')?.textContent !== expected) return false
    const rect = flow.querySelector('.current .front').getBoundingClientRect()
    return Math.abs(rect.width - rect.height) < 1 && Math.abs(rect.left + rect.width / 2 - innerWidth / 2) < 1
  }, name)
  assert.equal(await dialog.count(), 0)
}

async function focusSide(selector, expected) {
  const cover = page.locator(selector)
  const before = await cover.evaluate(node => new DOMMatrix(getComputedStyle(node).transform).m31)
  await Promise.all([
    page.waitForFunction(({ selector, before }) => {
      const node = document.querySelector('.flow.moving ' + selector)
      if (!node) return false
      const ratio = new DOMMatrix(getComputedStyle(node).transform).m31 / before
      return ratio > 0 && ratio < 1 && !document.querySelector('dialog[open]')
    }, { selector, before }),
    cover.locator('.front').click(),
  ])
  await expectFocus(expected)
}

async function verifyDismissal(name) {
  for (const side of ['top', 'bottom', 'left', 'right']) {
    await front.click()
    await back.locator('.song').first().waitFor()
    await back.locator('.return').hover()
    assert.ok((await back.textContent()).includes(name))
    if (side === 'top') {
      const songs = back.locator('.songs')
      await songs.hover()
      await page.mouse.wheel(0, 350)
      await page.waitForFunction(() => document.querySelector('dialog.album-detail[open] .songs')?.scrollTop > 0)
      assert.equal(await title.textContent(), name)
    }
    const rect = await dialog.boundingBox()
    const { width, height } = page.viewportSize()
    const outside = {
      top: [width / 2, rect.y - 10],
      bottom: [width / 2, rect.y + rect.height + 10],
      left: [rect.x / 2, height / 2],
      right: [(width + rect.x + rect.width) / 2, height / 2],
    }
    await page.mouse.click(...outside[side])
    await dialog.waitFor({ state: 'hidden' })
    await expectFocus(name)
  }
}

async function verifyBlankSpaceGestures(origin, next) {
  const { top, bottom } = await page.evaluate(() => {
    const box = selector => document.querySelector(selector).getBoundingClientRect()
    return {
      top: (box('.toolbar').bottom + box('.date').top) / 2,
      bottom: (box('.caption').bottom + box('.transport').top) / 2,
    }
  })
  for (const y of [top, bottom]) {
    await page.mouse.move(350, y)
    await page.mouse.down()
    await page.mouse.move(150, y, { steps: 10 })
    await page.waitForTimeout(120)
    await page.mouse.up()
    await expectFocus(next)
    await page.mouse.wheel(-190, 0)
    await expectFocus(origin)
  }
}

async function verifyEdition(query, title, count) {
  await page.getByLabel('专辑名或歌手名').fill(query)
  const first = page.locator('.catalog-results .catalog-row').first()
  await first.locator('strong').filter({ hasText: title }).waitFor()
  await first.click()
  await page.locator('.catalog-tracks li').first().waitFor()
  assert.equal(await page.locator('.catalog-tracks li').count(), count)
  await button('返回搜索结果').click()
}

async function checkControls() {
  const failures = await page.evaluate(() => {
    const problems = []
    const selectors = ['.identity', '.sort', '.tools', '.transport', '.foot-link']
    const controls = [...document.querySelectorAll(selectors.join(','))]
    for (const [i, control] of controls.entries()) {
      const a = control.getBoundingClientRect()
      if (a.x < 0 || a.right > innerWidth + 1) problems.push(control.className)
      for (const other of controls.slice(i + 1)) {
        const b = other.getBoundingClientRect()
        if (a.x < b.right && b.x < a.right && a.y < b.bottom && b.y < a.bottom) {
          problems.push([control.className, other.className])
        }
      }
    }
    for (const node of document.querySelectorAll('.toolbar, dialog[open], dialog[open] .finished, .overview')) {
      if (node.scrollWidth > node.clientWidth + 1) problems.push(node.className)
    }
    return problems
  })
  assert.deepEqual(failures, [], JSON.stringify({ viewport: page.viewportSize(), failures }))
}

async function verifyLibrarySearch(finishedOn, language) {
  const english = language === 'en'
  const list = page.getByRole('dialog', { name: english ? 'My albums' : '我的专辑' })
  const query = list.getByRole('searchbox')
  const status = list.getByRole('combobox', { name: english ? 'Listening status' : '听完状态' })
  const rating = list.getByRole('combobox', { name: english ? 'Album rating' : '专辑评分' })
  const year = list.getByRole('combobox', { name: english ? 'Year finished' : '听完年份' })
  const entries = list.locator('.jump-item')
  await page.getByRole('button', { name: english ? /^My albums/ : /^我的专辑/ }).click()
  await year.selectOption(finishedOn.slice(0, 4))
  assert.match(await entries.innerText(), /In Rainbows/)
  await status.selectOption('unfinished')
  assert.equal(await year.isDisabled(), true)
  assert.equal(await year.inputValue(), '')
  await rating.selectOption('0')
  assert.match(await entries.innerText(), /Miles Davis/)
  await status.selectOption('finished')
  assert.equal(await entries.count(), 0)
  await rating.selectOption('4.5')
  assert.equal(await entries.count(), 0)
  await rating.selectOption('3.5')
  await year.selectOption(finishedOn.slice(0, 4))
  await query.fill('radiohead')
  assert.match(await entries.innerText(), /In Rainbows/)
  await button(english ? 'Clear all' : '清除条件').click()
  for (const field of [query, status, rating, year]) assert.equal(await field.inputValue(), '')
  assert.equal(await entries.count(), 2)

  const phrase = english ? '结尾的钢琴' : 'Rainbows · Radiohead'
  await query.fill(phrase.toLowerCase())
  assert.match(await entries.innerText(), /In Rainbows/)
  const excerpt = list.locator('.jump-note')
  assert.equal(await excerpt.locator('mark').innerText(), phrase)
  await checkControls()
  await excerpt.click()
  const match = back.locator(english ? '.song-review mark' : '.album-review mark')
  assert.equal(await match.innerText(), phrase)
  await back.locator('.return').hover()
  assert.ok(await match.evaluate(node => {
    const area = node.closest('.songs').getBoundingClientRect()
    const text = node.getBoundingClientRect()
    return text.top >= area.top && text.bottom <= area.bottom
  }))
  await button(english ? 'Back to cover' : '返回封面').click()
  await expectFocus('In Rainbows')
}

async function verifyLanguageSwitch(finishedOn) {
  const date = page.locator('.date')
  const albumTitle = await title.innerText()
  await button('English').click()
  assert.equal(await page.locator('html').getAttribute('lang'), 'en')
  assert.equal(await page.title(), 'Spun · Album timeline')
  assert.equal(await title.innerText(), albumTitle)
  assert.equal(await date.innerText(), 'October 10, 2007')
  assert.equal(await button('Released').getAttribute('aria-pressed'), 'true')
  await button('Finished').click()
  await button('Next album').click()
  await expectFocus('Kind of Blue')
  assert.equal(await date.innerText(), 'Not finished yet')
  await button('Released').click()
  assert.equal(await date.innerText(), '1959')
  await page.reload({ waitUntil: 'domcontentloaded' })
  await button('Log an album').waitFor()
  await page.setViewportSize({ width: 320, height: 568 })
  await button('Unsynced').click()
  await page.getByLabel('GitHub access token').waitFor()
  await button('Connect and sync').click()
  assert.equal(await page.getByRole('alert').innerText(), 'Enter your GitHub access token.')
  await checkControls()
  await button('Close').click()
  await button('Log an album').click()
  assert.equal(await page.getByLabel('iTunes region').locator('option:checked').innerText(), 'United States')
  await button('Enter manually').click()
  await button('Add album').click()
  assert.equal(await page.getByRole('alert').innerText(), 'Enter the album title and artist.')
  await checkControls()
  await button('Close').click()
  await page.getByRole('button', { name: /^My albums/ }).click()
  await page.getByLabel('Find an album or artist').fill('Radiohead')
  await page.locator('.jump-item').click()
  await expectFocus('In Rainbows')
  await front.click()
  await button('Edit review').waitFor()
  await checkControls()
  assert.equal(await back.locator('.album-review').innerText(), 'In Rainbows · Radiohead')
  assert.equal(await back.locator('.song-review').innerText(), '15 Step')
  assert.equal(await score(back.locator('.overview'), 4).getAttribute('aria-pressed'), 'mixed')
  await button('Note · 15 Step').click()
  assert.equal(await page.getByLabel('Review or note').inputValue(), '15 Step')
  await button('Done').click()
  await button('Remove album').click()
  await button('Cancel').click()
  await back.locator('.song .note').last().click()
  await page.getByLabel('Review or note').fill('最喜欢结尾的钢琴。')
  await button('Done').click()
  await button('Back to cover').click()
  await verifyLibrarySearch(finishedOn, 'en')
  await button('中文').click()
  assert.equal(await page.locator('html').getAttribute('lang'), 'zh-CN')
  assert.equal(await title.innerText(), albumTitle)
  assert.equal(await date.innerText(), '2007年10月10日')
  await page.goto(new URL('?lang=en', url).href, { waitUntil: 'domcontentloaded' })
  await button('Log an album').waitFor()
  await button('中文').click()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await button('记录新专辑').waitFor()
  console.log('语言切换、日期、点评、评分、录入、同步表单和重新打开网页检查通过。')
}

try {
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await front.waitFor()
  for (const [width, height] of [[1440, 900], [1024, 768], [820, 1180], [768, 1024], [390, 844], [375, 667], [320, 568], [844, 390], [1366, 768]]) {
    await verifyLayout(width, height)
    await checkControls()
    await button('English').click()
    await checkControls()
    await button('中文').click()
  }
  assert.equal(await title.textContent(), 'In Rainbows')
  await page.waitForFunction(() => document.querySelector('.current .art')?.naturalWidth >= 600)
  const next = 'Viva La Vida or Death and All His Friends'
  await focusSide('.current + .cover', next)
  await page.setViewportSize({ width: 1366, height: 600 })
  await verifyDismissal(next)
  await page.setViewportSize({ width: 1366, height: 768 })
  await focusSide('.cover:has(+ .current)', 'In Rainbows')
  await verifyBlankSpaceGestures('In Rainbows', next)
  await page.keyboard.press('ArrowRight')
  await expectFocus(next)
  await page.keyboard.press('ArrowLeft')
  await expectFocus('In Rainbows')
  await page.mouse.move(650, 320)
  await page.mouse.down()
  await page.mouse.move(450, 320, { steps: 10 })
  await page.waitForTimeout(120)
  await page.mouse.up()
  await expectFocus(next)
  await button('记录新专辑').click()
  await verifyEdition('lady Gaga的mayhem', /^MAYHEM$/, 14)
  await verifyEdition('lana del rey的born to die - the paradise edition (special version)', /Paradise Edition \(Special Version\)/, 24)
  await page.getByLabel('专辑名或歌手名').fill('In Rainbows Radiohead')
  const result = page.locator('.catalog-results .catalog-row').filter({ hasText: /^In RainbowsRadiohead/ }).first()
  await result.click()
  await button('添加专辑').click()
  await page.setViewportSize({ width: 390, height: 844 })
  const fourth = score(page.locator('.caption'), 4)
  await fourth.click()
  assert.equal(await fourth.getAttribute('aria-pressed'), 'true')
  await fourth.click()
  assert.equal(await fourth.getAttribute('aria-pressed'), 'mixed')
  await front.click()
  await back.waitFor()
  assert.equal(await back.locator('.song').count(), 10)
  await button('专辑点评').click()
  const review = page.getByLabel('点评内容')
  await review.fill('In Rainbows · Radiohead')
  await button('完成').click()
  const first = back.locator('.song').first()
  await score(first, 5).click()
  await score(first, 5).click()
  await button('点评 · 15 Step').click()
  await review.fill('15 Step')
  await button('完成').click()
  await button('标记听完').click()
  const finishedOn = await page.getByLabel('听完日期').inputValue()
  assert.ok(finishedOn)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await front.waitFor()
  assert.equal(await fourth.getAttribute('aria-pressed'), 'mixed')
  await front.click()
  assert.equal(await score(first, 5).getAttribute('aria-pressed'), 'mixed')
  assert.equal(await page.getByLabel('听完日期').inputValue(), finishedOn)
  assert.equal(await back.locator('.album-review').innerText(), 'In Rainbows · Radiohead')
  assert.equal(await back.locator('.song-review').innerText(), '15 Step')
  await button('编辑点评').click()
  assert.equal(await review.inputValue(), 'In Rainbows · Radiohead')
  await button('完成').click()
  await button('点评 · 15 Step').click()
  assert.equal(await review.inputValue(), '15 Step')
  await button('完成').click()
  await button('返回封面').click()
  await button('记录新专辑').click()
  await button('手动填写').click()
  await page.locator('[name=title]').fill('Kind of Blue')
  await page.locator('[name=artist]').fill('Miles Davis')
  await page.locator('[name=releaseDate]').fill('1959')
  await page.locator('[name=tracks]').fill('So What\nFreddie Freeloader\nBlue in Green\nAll Blues\nFlamenco Sketches')
  await button('添加专辑').click()
  assert.equal(await page.locator('.date').textContent(), '1959 年')
  await button('添加时间').click()
  assert.equal(await button('下一张').isDisabled(), true)
  await button('听完时间').click()
  assert.equal(await page.locator('.date').textContent(), '尚未听完')
  await button('上一张').click()
  await page.waitForFunction(() => document.querySelector('h1').textContent === 'In Rainbows')
  await button('发行时间').click()
  assert.equal(await button('下一张').isDisabled(), true)
  await button('本机待同步').click()
  await page.getByLabel('GitHub 访问令牌').waitFor()
  await page.keyboard.press('Escape')
  await verifyLibrarySearch(finishedOn, 'zh')
  await verifyLanguageSwitch(finishedOn)
  assert.deepEqual(errors, [])
  console.log('封面倾斜、居中、空白区域手势、详情弹窗、搜索、手动录入、半星、点评、重新加载和三种排序通过。')
} finally {
  await browser.close()
}
