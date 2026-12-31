// node extension/check-tutorial-ui.mjs。只开本地浏览器，离线试阅与正式模块各读一遍。
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {painting} from './cultivation-remake/ui/opening/paintings.mjs'
import {prosePaintings, proseFile} from './cultivation-remake/ui/prose/media.mjs'

for (const name of ['fundamentals', 'cultivation', 'combat', 'crafting'])
  await import('./cultivation-remake/ui/tutorial/' + name + '.js')
await import('./cultivation-remake/ui/tutorial/terms.js')
const glossary = globalThis.RemakeTutorialTerms
const chapters = Object.values(globalThis.RemakeTutorialMath)
const formulas = chapters.flat()
const total = 2 * chapters.length + formulas.length

const {chromium} = await import(process.env.REMAKE_PLAYWRIGHT || '../map/node_modules/playwright-core/index.mjs')
const file = path => fileURLToPath(new URL(path, import.meta.url))
const media = new Map()
for (const [id, path] of Object.entries(prosePaintings))
  media.set('ui/prose/media/' + proseFile(id), path)
for (const [id, path] of Object.entries(painting))
  media.set('ui/opening/media/' + id + path.slice(path.lastIndexOf('.')), path)

const browser = await chromium.launch({channel: 'msedge', headless: true})
try {
  const page = await browser.newPage({viewport: {width: 1200, height: 850}, colorScheme: 'light'})
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const control = key => page.locator('[data-action="' + key + '"]')
  const leaves = page.locator('.spread > .leaf:not(.staying)')
  const host = page.locator('#remake-tutorial')
  const show = async () => {
    await page.locator('dialog[open]').waitFor()
    assert.equal(await host.count(), 1)
  }
  const checkPages = async () => {
    const info = await leaves.evaluateAll(async pages => Promise.all(pages.map(async el => {
      const img = el.querySelector('img')
      if (img) await img.decode()
      return {
        title: el.querySelector('h2').textContent, source: img && decodeURI(img.src),
        formula: el.querySelector('.formula')?.textContent,
        example: el.querySelector('blockquote')?.textContent,
        number: Number(el.querySelector('.running span:last-child').textContent),
        width: el.scrollWidth - el.clientWidth,
        steps: el.querySelectorAll('.steps p').length,
        terms: Array.from(el.querySelectorAll('button.term'), el => el.textContent)
      }
    })))
    for (const p of info) {
      assert.equal(p.width, 0, p.title)
      if (p.number > 1) assert(p.terms.length && p.terms.length <= 5, p.title)
      assert.equal(p.terms.length, new Set(p.terms).size, p.title)
      if (p.source) assert.equal(p.steps, p.number === 1 ? 0 : 3, p.title)
      else {
        const expected = formulas.find(row => row.title === p.title)
        assert(expected, p.title)
        assert.equal(p.steps, expected.steps.length)
        assert.equal(p.formula, expected.formula)
        assert.equal(p.example, '算例' + expected.example)
      }
    }
    return info
  }
  // file: 试阅。收起后再次点入口，检查翻页动画、合卷和键盘焦点。
  await page.route(/^https?:/, r => r.abort())
  await page.goto(new URL('./art/游戏教程宝典/index.html', import.meta.url).href)
  await show()
  await page.keyboard.press('Escape')
  await host.waitFor({state:'detached'})
  assert.equal(await page.evaluate(() => document.activeElement.id), 'tutorial')
  await page.locator('#tutorial').click()
  await show()
  // 悬停不挪动原段落，浮注本身可停留。点击、键盘、翻页均可退出。
  const note = page.getByRole('tooltip')
  const rootWord = leaves.getByRole('button', {name:'灵根', exact:true})
  const inside = box => box.evaluate(el => {
    const {left, right, top, bottom} = el.getBoundingClientRect()
    return left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight && el.scrollWidth <= el.clientWidth
  })
  await rootWord.hover()
  await note.waitFor({state:'visible'})
  assert((await note.innerText()).includes('吐纳基础速度'))
  assert(await inside(note))
  await note.hover()
  await page.mouse.move(0,0)
  await note.waitFor({state:'hidden'})
  await rootWord.click()
  assert.equal(await rootWord.getAttribute('aria-pressed'), 'true')
  await page.keyboard.press('Escape')
  assert(await note.isHidden())
  await page.keyboard.press('Tab')
  assert.equal(await note.locator('strong').innerText(), '本格行动')
  await page.keyboard.press('Enter')
  assert.equal(await note.locator('small').innerText(), '已固定')
  await page.keyboard.press('ArrowRight')
  assert(await note.isHidden())
  await page.keyboard.press('Home')
  await page.locator('.fold').waitFor({state:'detached'})
  // 从纸边或文字起拖。按住时能停在任意角度，往回拖可撤销，书页不产生文字选区。
  const spread = page.locator('.spread')
  const frame = page.locator('.fold')
  const rect = await spread.boundingBox()
  const west = rect.x + 12, east = rect.x + rect.width - 12, mid = rect.y + rect.height / 2
  const grab = async (from, to) => {
    await page.mouse.move(from, mid)
    await page.mouse.down()
    await page.mouse.move(to, mid, {steps:4})
  }
  const drop = async () => {
    await page.mouse.up()
    await frame.waitFor({state:'detached'})
  }
  const angle = () => page.locator('.fold .bone').first().evaluate(el => {
    const track = el.getAnimations()[0]
    return [track.playState, track.currentTime]
  })
  await grab(east, east - 180)
  const [state, time] = await angle()
  assert.equal(state, 'paused')
  assert(time > 0)
  await page.mouse.move(east - 330, mid)
  assert((await angle())[1] > time)
  await page.mouse.move(east - 25, mid)
  await drop()
  assert.deepEqual((await checkPages()).map(p => p.number), [1, 2])
  await grab(east, east - 235)
  await drop()
  assert.deepEqual((await checkPages()).map(p => p.number), [3, 4])
  await grab(west, west + 260)
  await page.keyboard.press('Escape')
  await drop()
  assert.deepEqual((await checkPages()).map(p => p.number), [3, 4])
  await grab(west, west + 260)
  await drop()
  assert.deepEqual((await checkPages()).map(p => p.number), [1, 2])
  await grab(west, west + 160)
  await drop()
  assert.equal(await page.locator('.dragging, .manual, .staying').count(), 0)
  assert(await control('prev').isDisabled())
  // 从普通文字、公式、算例及词语横拖。缩短行程时仍留在原页，拖过门槛时只翻页一次。
  await control('find').click()
  const query = page.locator('.filters input')
  await query.fill('同名加成能叠几层')
  await query.selectText()
  assert.equal(await query.evaluate(el => el.selectionEnd - el.selectionStart), '同名加成能叠几层'.length)
  await query.press('Enter')
  await frame.waitFor({state:'detached'})
  const sheet = page.locator('.spread > .right:not(.staying)')
  const dodge = sheet.getByRole('button', {name:'闪避', exact:true})
  for (const region of [sheet.locator('.steps p').first(), sheet.locator('.formula'), sheet.locator('blockquote'), dodge]) {
    const box = await region.boundingBox()
    const x = box.x + box.width / 2, y = box.y + 13
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x - 110, y + 12, {steps:5})
    assert.equal(await page.evaluate(() => document.getSelection().toString()), '')
    assert.equal(await frame.count(), 1)
    await page.mouse.move(x - 25, y + 12)
    await drop()
    assert.equal(await dodge.getAttribute('aria-pressed'), 'false')
  }
  await dodge.hover()
  await note.waitFor({state:'visible'})
  assert.equal(await note.locator('strong').innerText(), '闪避')
  const spot = await dodge.boundingBox()
  await page.mouse.down()
  await page.mouse.move(spot.x - 220, spot.y + 3, {steps:5})
  await drop()
  assert(await note.isHidden())
  assert.deepEqual((await checkPages()).map(p => p.number), [7, 8])
  await page.keyboard.press('Home')
  await frame.waitFor({state:'detached'})
  const guides = page.locator('nav button[data-to]')
  assert.equal(await guides.count(), chapters.length)
  const battle = Number(await guides.nth(4).getAttribute('data-to'))
  await guides.nth(4).click()
  await page.locator('.fold .bone').first().waitFor({state:'attached'})
  await page.keyboard.press('ArrowLeft')
  await page.locator('.fold').waitFor({state:'detached'})
  assert.deepEqual((await checkPages()).map(p => p.number), [battle - 1, battle])
  await control('theme').click()
  assert.equal(await page.locator('dialog').getAttribute('data-theme'), 'dark')
  await page.emulateMedia({reducedMotion: 'reduce'})
  await page.setViewportSize({width:320, height:568})
  await page.keyboard.press('Home')
  await page.waitForFunction(() => document.querySelector('#remake-tutorial').shadowRoot.querySelectorAll('.spread > .leaf').length === 1)
  assert(await control('prev').isDisabled())
  // 小窗口按 Tab 自动滚入视野后，释义仍应可见。手动滚动则收起。
  await page.setViewportSize({width:320, height:388})
  await control('next').click()
  await leaves.focus()
  for (let i = 0; i < 4; i++) await page.keyboard.press('Tab')
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  assert((await leaves.evaluate(el => el.scrollTop)) > 0)
  assert.equal(await note.locator('strong').innerText(), '本格行动')
  await leaves.evaluate(el => { el.scrollTop = 0 })
  await note.waitFor({state:'hidden'})
  await page.keyboard.press('Home')
  await page.setViewportSize({width:320, height:568})
  const matches = page.locator('.matches button')
  const search = page.locator('.filters input')
  await page.locator('nav [data-formulas="4"]').click()
  assert.equal(await matches.count(), chapters[4].length)
  await page.keyboard.press('Escape')
  assert(await search.isHidden())
  await control('find').click()
  assert.equal(await matches.count(), formulas.length)
  assert(await matches.evaluateAll(els => els.every(el =>
    el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1)))
  await search.fill('没有这一招')
  assert.equal(await matches.count(), 0)
  await search.fill('破阵')
  assert((await matches.allTextContents()).some(text => text.includes('战外判定')))
  await search.fill('打坐')
  await search.press('Enter')
  assert((await checkPages())[0].title.includes('打坐'))
  const firstTerm = leaves.locator('.term').first()
  await firstTerm.click()
  assert(await inside(note))
  await firstTerm.click()
  assert(await note.isHidden())
  await page.locator('.running button').click()
  await page.locator('.running [data-formulas]').click()
  assert.equal(await matches.count(), chapters[1].length)
  await control('back').click()
  await page.keyboard.press('Home')
  const offline = []
  for (let i = 1; i <= total; i++) {
    const [p] = await checkPages()
    assert.equal(p.number, i)
    offline.push(p)
    if (['读书能长多少技艺', '傀儡能撑多久', '看懂兵甲的五行精华'].includes(p.title)) {
      const word = leaves.getByRole('button', {name:'完整度', exact:true})
      await word.click()
      const variants = glossary.完整度
      assert.equal(await note.locator('p').textContent(), variants[p.title] ?? variants.default)
      assert(await inside(note))
      await page.keyboard.press('Escape')
    }
    if (i === 1) await control('next').click()
    else if (i < total) await control('next').evaluate(el => el.click())
    assert.equal(await page.locator('.fold').count(), 0)
  }
  assert(await control('next').isDisabled())
  assert.deepEqual(new Set(offline.flatMap(p => p.terms)), new Set(Object.keys(glossary)))
  for (const entry of Object.values(glossary)) {
    if (typeof entry === 'string') { assert(entry.trim()); continue }
    assert(entry.default.trim())
    for (const key of Object.keys(entry)) {
      if (key !== 'default') assert(offline.some(p => p.title === key), key)
    }
  }
  assert.deepEqual(offline.filter(p => p.formula).map(p => p.title), formulas.map(p => p.title))
  assert.equal(await page.locator('dialog').evaluate(el => el.scrollWidth - el.clientWidth), 0)
  await control('close').click()
  await host.waitFor({state:'detached'})

  // 不加载酒馆，按正式资源路径供应教程模块。入口只发事件，输入框内容始终不动。
  await page.setViewportSize({width:980, height:756})
  await page.route('http://localhost/**', route => {
    const name = new URL(route.request().url()).pathname.slice(1)
    if (!name) return route.fulfill({contentType:'text/html',body:`<!doctype html><meta charset="utf-8">
      <button id="entry" type="button">教程宝典</button><textarea id="send_textarea">原来的草稿</textarea>
      <script type="module">
        import './ui/tutorial/index.mjs'
        document.querySelector('#entry').onclick = () => document.dispatchEvent(new CustomEvent('remake:open-tutorial'))
      </script>`})
    const path = media.has(name) ? './art/' + media.get(name) : './cultivation-remake/' + name
    return route.fulfill({path:file(path), ...(name.endsWith('.mjs') ? {contentType:'text/javascript'} : {})})
  })
  await page.goto('http://localhost/')
  await page.locator('#entry').click()
  await show()
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('remake:open-tutorial')))
  await show()
  for (let i = 0; i < total / 2; i++) {
    const spread = await checkPages()
    assert.equal(spread.length, 2)
    for (const [k, p] of spread.entries()) {
      const source = offline[2 * i + k]
      assert.equal(p.title, source.title)
      assert.equal(p.number, source.number)
      assert.deepEqual(p.terms, source.terms)
      assert.equal(p.formula, source.formula)
      if (source.source) assert(source.source.endsWith('/art/' + media.get(new URL(p.source).pathname.slice(1))), p.title)
    }
    if (i + 1 < total / 2) await page.keyboard.press('ArrowRight')
  }
  await page.keyboard.press('Escape')
  await host.waitFor({state:'detached'})
  assert.equal(await page.locator('#send_textarea').inputValue(), '原来的草稿')
  // 触摸起点为目录按钮。横向拖动要接管按钮的指针捕获，轻点仍能查词。
  const phone = await browser.newPage({
    viewport:{width:375, height:620}, isMobile:true, hasTouch:true, reducedMotion:'reduce'
  })
  phone.setDefaultTimeout(5000)
  phone.on('pageerror', error => errors.push(error.message))
  await phone.route(/^https?:/, route => route.abort())
  await phone.goto(new URL('./art/游戏教程宝典/index.html', import.meta.url).href)
  const touch = await phone.context().newCDPSession(phone)
  const send = (type, x, y) => touch.send('Input.dispatchTouchEvent', {
    type:'touch' + type, touchPoints:x == null ? [] : [{x, y, id:1}]
  })
  const button = await phone.locator('nav [data-formulas]').nth(2).boundingBox()
  await send('Start', button.x + 15, button.y + 15)
  for (const dx of [30, 75, 125, 165]) await send('Move', button.x + 15 - dx, button.y + 15)
  await phone.locator('.spread.dragging').waitFor()
  assert.equal(await phone.locator('.fold').count(), 0)
  await send('End')
  const number = phone.locator('.spread > .leaf:not(.staying) .running span:last-child')
  assert.equal(await number.innerText(), '02')
  assert(await phone.locator('.lookup').isHidden())
  await phone.emulateMedia({reducedMotion:'no-preference'})
  const leaf = phone.locator('.spread > .leaf:not(.staying)')
  await leaf.evaluate(el => { el.scrollTop = el.scrollHeight })
  const scroll = await leaf.evaluate(el => el.scrollTop)
  await send('Start', 51, 340)
  await send('Move', 113, 340)
  await send('Move', 245, 340)
  await phone.locator('.fold').waitFor({state:'attached'})
  await send('Cancel')
  await phone.locator('.fold').waitFor({state:'detached'})
  assert.equal(await number.innerText(), '02')
  assert.equal(await leaf.evaluate(el => el.scrollTop), scroll)
  await phone.close()
  assert.deepEqual(errors, [])
  console.log('教程宝典 · 10 卷 ' + total + ' 页，' + Object.keys(glossary).length + ' 词的标注、释义交互、公式索引、检索和算例、离线画稿、正文事件、拖动翻页与回弹、日夜、窄屏、减弱动效、合卷及草稿检查通过')
} finally {
  await browser.close()
}
