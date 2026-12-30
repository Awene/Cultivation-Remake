// node extension/check-assets-ui.mjs。模拟缓存和当前卡，所有请求由本地文件应答。
import assert from 'node:assert/strict'
import {chromium} from '../map/node_modules/playwright-core/index.mjs'
import {fileURLToPath} from 'node:url'
const file=path=>fileURLToPath(new URL(path,import.meta.url))
const browser=await chromium.launch({channel:'msedge',headless:true})
try {
  const page=await browser.newPage({viewport:{width:320,height:720}})
  page.setDefaultTimeout(5000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  let images=0
  await page.route('**/*',route=>{
    const {origin,pathname}=new URL(route.request().url())
    if(origin!=='http://localhost')return route.abort()
    if(pathname==='/')return route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="zh-CN">
      <meta charset="utf-8"><link href="/style.css" rel="stylesheet"><div class="remake-d-bar">
      <details class="remake-session remake-d-diag" open><summary>当前局与恢复</summary><div id="tools"></div></details></div></html>`})
    if(pathname==='/ui/opening/media/jade.png'){
      images++
      return route.fulfill({path:file('./art/雪谷三式/画稿/玉阙.png')})
    }
    if(!['/ui/theme.js','/style.css'].includes(pathname) && !/^\/(?:src|ui\/opening)\/[\w-]+\.mjs$/.test(pathname))return route.abort()
    return route.fulfill({path:file('./cultivation-remake'+pathname),...(pathname.endsWith('mjs')?{contentType:'text/javascript'}:{})})
  })
  await page.goto('http://localhost/')
  await page.evaluate(async()=>{
    await import('/ui/theme.js')
    const {mountAssets}=await import('/src/asset-ui.mjs')
    const {entryTemplate}=await import('/src/entry-template.mjs')
    const card=structuredClone(entryTemplate)
    card.description='<b>本地说明</b>'+'a'.repeat(90)
    card.name='host-only-data'
    card.extensions.unrelated={api:'host-only-data'}
    card.connection='host-only-data'
    const rows=[
      {id:'opening',label:'开局',bytes:1024,bundled:true},
      {id:'heroes',label:'立绘',bytes:2**20,canDownload:true},
      {id:'home-01',label:'赤州',bytes:1024,canDownload:false}
    ]
    const calls=[]
    const art={
      async prepare(){calls.push('prepare');if(window.offline)throw Error('host-only-data')},
      async list(){return structuredClone(rows)},
      async install(id,file){
        calls.push([id,file?.name])
        if(file && file.name!=='valid.rart')throw Error('host-only-data')
        rows.find(row=>row.id===id).installed=true
      },
      async remove(id){calls.push(['remove',id]);rows.find(row=>row.id===id).installed=false}
    }
    const save=(bytes,type,name)=>{
      const text=new TextDecoder('latin1').decode(bytes)
      const data=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(text.match(/chara\0([a-zA-Z0-9+/=]+)/)[1]),x=>x.charCodeAt(0))))
      window.result={data:data.data,type,name}
    }
    window.info={card,calls}
    window.redraw=mountAssets({root:document.querySelector('#tools'),art,save,getCard:()=>info.card,refresh:()=>calls.push('refresh')})
  })
  const controls=page.locator('#tools > details'), art=controls.first(), entry=controls.last()
  assert.deepEqual(await page.evaluate(()=>info.calls),[])
  assert.equal(await page.locator('#tools details[open]').count(),0)
  await art.locator('summary').focus()
  await page.keyboard.press('Enter')
  const btn=art.getByRole('button',{name:/下载.*立绘/})
  await btn.waitFor()
  assert.equal(await art.locator('[data-pack=opening] button').count(),0)
  assert.equal(await art.locator('[data-pack=home-01] button').count(),1)
  await btn.focus()
  await page.keyboard.press('Enter')
  const remove=art.getByRole('button',{name:/卸载.*立绘/})
  await remove.waitFor()
  page.once('dialog',dialog=>dialog.dismiss())
  await remove.click()
  assert.equal(await remove.count(),1)
  page.once('dialog',dialog=>dialog.accept())
  await remove.click()
  await btn.waitFor()
  const input=art.locator('input[type=file]').last()
  const upload=name=>input.setInputFiles({name,mimeType:'application/octet-stream',buffer:Buffer.from('rart')})
  await upload('wrong.rart')
  await art.getByText(/导入失败/).waitFor()
  assert.doesNotMatch(await art.innerText(),/host-only-data/)
  await upload('valid.rart')
  await art.getByRole('button',{name:/卸载.*赤州/}).waitFor()
  assert.equal(await page.evaluate(()=>info.calls.filter(x=>x==='refresh').length),3)
  await art.locator('summary').click()
  await page.evaluate(()=>window.offline=true)
  await art.locator('summary').click()
  await art.getByText(/列表不可用/).waitFor()
  assert.doesNotMatch(await art.innerText(),/host-only-data/)
  await entry.locator('summary').focus()
  await page.keyboard.press('Space')
  const submit=entry.getByRole('button',{name:'下载入口卡 PNG'})
  await submit.waitFor()
  assert.equal(images,0)
  assert.equal(await entry.locator('b').count(),0)
  assert.doesNotMatch(await entry.innerText(),/host-only-data/)
  for(const width of [320,1100])for(const theme of ['light','dark']){
    await page.setViewportSize({width,height:720})
    await page.evaluate(v=>RemakeTheme.set(v),theme)
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
      [...document.querySelectorAll('.asset-list')].every(el=>el.scrollWidth<=el.clientWidth)),true)
  }
  assert.equal(await entry.locator('select').inputValue(),'current')
  await page.evaluate(()=>{info.card.character_version='unknown';redraw()})
  assert.ok(await submit.isDisabled())
  assert.equal(await entry.locator('select').inputValue(),'')
  await entry.locator('select').selectOption('current')
  await submit.focus()
  await page.keyboard.press('Enter')
  await page.waitForFunction(()=>!!window.result)
  const result=await page.evaluate(()=>window.result)
  assert.equal(result.type,'image/png')
  assert.ok(result.name.endsWith('.png'))
  assert.match(result.data.description,/本地说明/)
  assert.doesNotMatch(JSON.stringify(result),/host-only-data/)
  assert.equal(images,1)
  await page.evaluate(()=>{window.result=null;info.card.description='切换后'})
  await submit.click()
  await entry.getByText(/入口卡已变更/).waitFor()
  assert.equal(await page.evaluate(()=>window.result),null)
  await page.evaluate(()=>{delete info.card.description;info.card.creator_notes='';redraw()})
  for (const select of await entry.locator('select').all()) await select.selectOption('current')
  await submit.click()
  await page.waitForFunction(()=>!!window.result)
  assert.equal(await page.evaluate(()=>result.data.description),'')
  assert.equal(await page.evaluate(()=>result.data.creator_notes),'')
  await page.evaluate(()=>{info.card=undefined;redraw()})
  await entry.getByText(/未读取到入口卡/).waitFor()
  assert.equal(await entry.locator('select').count(),0)
  assert.ok(await submit.isEnabled())
  assert.deepEqual(errors,[])
  console.log('通过：日夜宽窄、键盘、按需加载、缓存变更、入口卡字段白名单与换卡拦截。')
} finally { await browser.close() }
