// 运行真实入口模块，所有请求限于内存路由及指定的本地打包目录。
import { chromium } from '../map/node_modules/playwright-core/index.mjs'
import {resolve,sep} from 'node:path'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
if(!process.argv[2]) throw Error('请提供 pack-tt 输出目录。')
const base=resolve(process.argv[2])
const browser=await chromium.launch({channel:'msedge',headless:true})
try {
  const page=await browser.newPage({viewport:{width:380,height:800}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(10000)
  let offline=false
  await page.route('**/*',route=>{
    const url=new URL(route.request().url())
    if(url.origin!=='http://localhost')return route.abort()
    if(url.pathname==='/') return route.fulfill({contentType:'text/html',body:`<!doctype html>
      <meta charset="utf-8"><link rel="stylesheet" href="/cultivation-remake/style.css"><main id="chat"></main>
      <form id="send_form"><textarea id="send_textarea"></textarea></form>
      <script>window.SillyTavern={getContext:()=>window.ctx}
      window.ctx={characters:[{name:'测试',first_mes:'独立初始消息'}],characterId:0,getCurrentChatId:()=>'独立测试',extensionSettings:{
        cultivationRemakePlanD:{boundCharacters:{测试:true}}}}</script>
      <script type="module" src="/cultivation-remake/index.js"></script>`})
    if(url.pathname==='/script.js') return route.fulfill({contentType:'text/javascript',body:`
      export const chat=[{mes:'独立初始消息'}]
      export const event_types=new Proxy({},{get:(_,k)=>k})
      export const eventSource={once:(k,f)=>queueMicrotask(f),on(){},removeListener(){}}
    `})
    const path=resolve(base,decodeURIComponent(url.pathname.slice(1)))
    if(!path.startsWith(base+sep) || !existsSync(path))return route.abort()
    if(offline && url.pathname.includes('/data/'))return route.abort()
    return route.fulfill({path,...(path.endsWith('.mjs')?{contentType:'text/javascript'}:{})})
  })
  async function checkReader(cold){
    const field=page.locator('#send_textarea'),draft='留在原处。'
    await field.fill(draft)
    await page.locator('#remake_d_quick').click()
    const first=page.locator('#cr-quick .cr-fill').first()
    await first.click()
    const filled=await field.inputValue()
    assert.ok(filled.startsWith(draft)&&filled.includes(await first.getAttribute('title'))&&filled.length>draft.length)
    await page.locator('#remake_d_quick').click()
    if(!cold){
      await page.locator('#remake_d_reading').click()
      await page.locator('#cr-font').selectOption('kai')
      await page.locator('#cr-larger').click()
      await page.locator('#remake_d_reading').click()
    }
    assert.deepEqual(await page.locator('#chat').evaluate(n=>[n.dataset.remakeReader,n.style.getPropertyValue('--cr-size')]),['kai','18px'])
    const before=await page.evaluate(()=>RemakeTheme.value)
    await page.locator('#remake_d_theme').click()
    assert.notEqual(await page.evaluate(()=>RemakeTheme.value),before)
    await page.evaluate(()=>{
      window.opens=0
      document.addEventListener('remake:open-tutorial',()=>window.opens++)
    })
    await page.locator('#remake_d_tutorial').click()
    const book=page.locator('#remake-tutorial')
    await book.locator('dialog[open]').waitFor()
    assert.equal(await page.evaluate(()=>window.opens),1)
    await book.getByRole('button',{name:'查公式'}).click()
    assert.equal(await book.getByLabel('限定分卷').locator('option').count(),11)
    await book.getByRole('button',{name:'合卷关闭'}).click()
    await book.locator('dialog[open]').waitFor({state:'hidden'})
    assert.equal(await field.inputValue(),filled)
    assert.deepEqual(await page.evaluate(async()=>(await import('/script.js')).chat),[{mes:'独立初始消息'}])
  }
  for (const cold of [false,true]) {
    offline=cold
    await page.goto('http://localhost/')
    await page.waitForFunction(()=>window.__CULTIVATION_REMAKE_PLAN_D__)
    const info=await page.evaluate(async()=>{
      const ctrl=window.__CULTIVATION_REMAKE_PLAN_D__.controller
      const {catalog,places}=await ctrl.openingSource().preview()
      const m=ctrl.releases.describe()
      if (Object.hasOwn(catalog[0],'layers'))throw Error('开局泄漏私档')
      return [catalog.length,places.length,m.saveSchema,ctrl.releases.warning()]
    })
    assert.equal(info[0],167)
    assert.ok(info[1]>1000)
    assert.equal(info[2],1)
    assert.equal(info[3],'')
    await checkReader(cold)
    await page.locator('#remake_d_control').click()
    const saves=page.locator('[data-page=saves]')
    await saves.waitFor({state:'attached'})
    if(!await saves.isVisible())await page.locator('#fold-menu').click()
    await saves.click()
    await page.locator('.remake-session dd').first().waitFor()
    assert.match(await page.locator('.remake-session').innerText(),/版本与新局设置/)
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.keyboard.press('Escape')
    await page.locator('#remake-control').waitFor({state:'detached'})
    await page.locator('#remake_d_opening').click()
    await page.locator('.remake-opening-resources > summary').click()
    assert.match(await page.locator('.remake-opening-resources').innerText(),/可选美术包/)
    await page.locator('#remake-opening > button').click()
    await page.locator('#remake-opening').waitFor({state:'detached'})
  }
  assert.deepEqual(errors,[])
  console.log('通过：实际插件入口、回复草稿、阅读与日夜、教程十卷联动、开局公开资料、管理页、IndexedDB 冷读和断开五份 JSON 后再开局。')
} finally {await browser.close()}
