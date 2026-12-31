// node extension/check-tutorial-ui.mjs。只开本地浏览器，离线试阅与正式模块各读一遍。
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {painting} from './cultivation-remake/ui/opening/paintings.mjs'
import {prosePaintings, proseFile} from './cultivation-remake/ui/prose/media.mjs'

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
      await img.decode()
      return {
        title: el.querySelector('h2').textContent, source: decodeURI(img.src),
        number: Number(el.querySelector('.running span:last-child').textContent),
        width: el.scrollWidth - el.clientWidth,
        steps: el.querySelectorAll('.steps p').length
      }
    })))
    for (const p of info) {
      assert.equal(p.width, 0, p.title)
      assert.equal(p.steps, p.number === 1 ? 0 : 3, p.title)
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
  assert.equal(await page.locator('nav button').count(), 10)
  await page.locator('[data-to="8"]').click()
  await page.locator('.fold .bone').first().waitFor({state:'attached'})
  await page.keyboard.press('ArrowLeft')
  await page.locator('.fold').waitFor({state:'detached'})
  assert.deepEqual((await checkPages()).map(p => p.number), [7, 8])
  await control('theme').click()
  assert.equal(await page.locator('dialog').getAttribute('data-theme'), 'dark')
  await page.emulateMedia({reducedMotion: 'reduce'})
  await page.setViewportSize({width:320, height:568})
  await page.keyboard.press('Home')
  await page.waitForFunction(() => document.querySelector('#remake-tutorial').shadowRoot.querySelectorAll('.spread > .leaf').length === 1)
  assert(await control('prev').isDisabled())
  const offline = []
  for (let i = 1; i <= 20; i++) {
    const [p] = await checkPages()
    assert.equal(p.number, i)
    offline.push(p)
    if (i < 20) await control('next').click()
    assert.equal(await page.locator('.fold').count(), 0)
  }
  assert(await control('next').isDisabled())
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
  for (let i = 0; i < 10; i++) {
    const spread = await checkPages()
    assert.equal(spread.length, 2)
    for (const [k, p] of spread.entries()) {
      const source = offline[2 * i + k]
      assert.equal(p.title, source.title)
      assert.equal(p.number, source.number)
      assert(source.source.endsWith('/art/' + media.get(new URL(p.source).pathname.slice(1))), p.title)
    }
    if (i < 9) await page.keyboard.press('ArrowRight')
  }
  await page.keyboard.press('Escape')
  await host.waitFor({state:'detached'})
  assert.equal(await page.locator('#send_textarea').inputValue(), '原来的草稿')
  assert.deepEqual(errors, [])
  console.log('教程宝典 · 10 卷 20 页，离线画稿、正文事件、翻页、日夜、窄屏、减弱动效、合卷及草稿检查通过')
} finally {
  await browser.close()
}
