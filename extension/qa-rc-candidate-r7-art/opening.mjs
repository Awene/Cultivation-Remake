// 真实三包插件、图包管理器与建档控制器。酒馆总线、空聊天、角色和保存由隔离浏览器模拟。
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs'
import {join,resolve,sep} from 'node:path'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
const {chromium}=await import(process.env.REMAKE_PLAYWRIGHT||'../../map/node_modules/playwright-core/index.mjs')
const dir=resolve(process.argv[2]),shots=join(dir,'shots')
mkdirSync(shots,{recursive:true})
const proof=JSON.parse(readFileSync(join(dir,'packages.json')))
const names={'':'不携带',gu:'问心蛊',furnace:'两仪合道炉',ring:'魔戒',field:'平然立场'}
const ids=Object.keys(names)
const matrix=[['regular','',true],['regular','gu'],['regular','furnace'],['regular','ring'],['regular','field'],
  ['tt','ring',true],['tt','gu',true,true],['full','field',true]]
const browser=await chromium.launch({channel:'msedge',headless:true})
const results=[]
async function run(kind,id,details=false,missing=false){
  const prefix=kind+'-'+(missing?'missing':id||'none')
  const root=join(dir,'packs',kind,'cultivation-remake')
  const errors=[],tried=[],images=new Map(),screens=[]
  const context=await browser.newContext({viewport:{width:1320,height:884},hasTouch:true,colorScheme:'light',
    reducedMotion:'reduce',serviceWorkers:'block'})
  const page=await context.newPage()
  page.setDefaultTimeout(7500)
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,200))})
  await context.route('**/*',route=>{
    const req=route.request(),u=new URL(req.url())
    if(u.origin!=='http://localhost'||req.method()!=='GET'){tried.push(u.origin);return route.abort()}
    if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="zh-CN"><meta charset=utf-8><link rel=stylesheet href="/style.css"><div id="extensions_settings"></div><main id="chat"></main><form id="send_form"><textarea id="send_textarea"></textarea></form></html>'})
    if(u.pathname==='/script.js')return route.fulfill({contentType:'text/javascript',body:`
      export const chat=[],displayVersion="SillyTavern 1.2.3 (fixture)"
      export const event_types=new Proxy({},{get:(_,k)=>k})
      export const eventSource={once(k,f){if(k==='APP_READY')f()},on(){},removeListener(){}}
      export function Generate(){window.calls++}
      export function replaceChatContents(rows){chat.splice(0,chat.length,...structuredClone(rows))}
      export function saveChatConditional(){window.saved=JSON.stringify(chat);window.writes++;return true}
      export function reloadCurrentChat(){replaceChatContents(JSON.parse(window.saved));window.reads++}
    `})
    if(u.pathname==='/art-packs/opening.rart'&&kind==='tt')return route.fulfill({path:join(root,'../art-packs/opening.rart')})
    const file=resolve(root,decodeURIComponent(u.pathname.slice(1)))
    if(!file.startsWith(root+sep)||!existsSync(file)){errors.push(u.pathname);return route.abort()}
    return route.fulfill({path:file,...(/\.m?js$/.test(file)?{contentType:'text/javascript'}:{})})
  })
  const frame=page.frameLocator('#remake-opening iframe')
  const item=k=>frame.locator('.relicChoice[data-v="'+k+'"]')
  const shot=async name=>{await page.screenshot({path:join(shots,prefix+'-'+name+'.png')})}
  const jump=async i=>{
    await frame.locator('[data-a=contents]').click()
    await frame.locator('[data-a=jump][data-v="'+i+'"]').click()
    await frame.locator('#book[data-step="'+i+'"]').waitFor()
  }
  async function scene(k){
    const selected=frame.locator('.relicChoice[aria-pressed=true]')
    assert.equal(await selected.count(),1)
    assert.equal(await selected.getAttribute('data-v'),k)
    assert.equal(await frame.locator('#scene .caption strong').innerText(),names[k])
    const image=frame.locator('.relicLeaf img')
    if(missing){
      await frame.locator('.relicFallback img').evaluate(img=>img.decode())
      assert.equal(await frame.locator('#relicZoom').isDisabled(),true)
      assert.ok(await frame.locator('.relicEnlarge').isHidden())
      return
    }
    const key='relic-'+(k||'none')
    const {hash,w,h,wide,blob}=await image.evaluate(async img=>{
      await img.decode()
      const bytes=await (await fetch(img.currentSrc)).arrayBuffer()
      const digest=await crypto.subtle.digest('SHA-256',bytes)
      return {hash:[...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join(''),w:img.naturalWidth,
        h:img.naturalHeight,wide:matchMedia('(max-width:760px)').matches,blob:img.currentSrc.startsWith('blob:')}
    })
    const asset=key+(wide&&k!=='ring'?'-wide':'')+'.webp'
    assert.equal(hash,createHash('sha256').update(readFileSync(join(dir,'packs/regular/cultivation-remake/ui/opening/media',asset))).digest('hex'),asset)
    assert.equal(blob,kind==='tt')
    assert.ok(w>1&&h>1)
    images.set(asset,[w,h])
  }
  async function fits(){
    const info=await frame.locator('#book').evaluate(book=>{
      const fields=document.querySelector('#fields'),foot=document.querySelector('#foot'),rect=foot.getBoundingClientRect()
      const rows=[...fields.querySelectorAll('.relicChoice')]
      const workspace=document.querySelector('#workspace')
      return {width:innerWidth,height:innerHeight,scroll:fields.scrollHeight-fields.clientHeight,
        decor:[...book.children].filter(x=>x.getBoundingClientRect().right>innerWidth+2).map(x=>x.className),
        page:document.documentElement.scrollWidth-innerWidth,overflowX:getComputedStyle(book).overflowX,
        body:fields.clientHeight,bottom:Math.round(rect.bottom),overflow:[workspace,fields,...rows].filter(x=>x.scrollWidth>x.clientWidth+2).map(x=>x.id||x.className)}
    })
    assert.ok(info.page<=1&&info.bottom<=info.height+1&&info.body>36,JSON.stringify(info))
    assert.deepEqual(info.overflow,[])
    // 外层酒馆的版本菜单和退出按钮都在内框之上。逐一检查控件中心是否可点。
    for(const key of ['#theme','#library','#motion','#relicZoom','[data-a=contents]']){
      const target=frame.locator(key)
      if(await target.isVisible()&&await target.isEnabled())await target.click({trial:true})
    }
    screens.push(info)
  }
  try{
    await page.goto('http://localhost')
    const status=await page.evaluate(async install=>{
      window.calls=window.writes=window.reads=0
      const {versionedEntry}=await import('/src/entry-template.mjs')
      const {bundled}=await import('/src/bundled.mjs')
      const data=versionedEntry(bundled.manifest)
      const ctx={characters:[{data,name:data.name,avatar:'test.png'}],characterId:0,getCurrentChatId:()=>'test',
        extensionSettings:{},ConnectionManagerRequestService:{sendRequest(){window.calls++}}}
      window.SillyTavern={getContext:()=>ctx}
      const {chat}=await import('/script.js')
      chat.push({mes:data.first_mes})
      await import('/index.js')
      const api=window.__CULTIVATION_REMAKE_PLAN_D__
      await api.controller.syncOwner()
      const art=api.controller.art
      if(install)await art.install('opening')
      api.refreshUI()
      return (await art.list()).find(p=>p.id==='opening')
    },kind==='tt'&&!missing)
    assert.equal(status.bundled,kind!=='tt')
    assert.equal(status.installed,!missing)
    await page.locator('#remake_d_opening').click()
    await frame.locator('.unroll').click()
    await frame.locator('#book[data-step="2"] h1').waitFor()
    await frame.locator('#library').click()
    await frame.locator('[data-a=preset][data-v="0"]').click()
    await frame.locator('#book[data-step="10"]').waitFor()
    await jump(8)
    const icons=await frame.locator('.relicChoice').evaluateAll(rows=>Promise.all(rows.map(async r=>{
      const i=r.querySelector('i img.rm-item-art')
      await i.decode()
      const markup=decodeURIComponent(i.src.split(',').slice(1).join(','))
      const uri=markup.match(/data:image\/webp;base64,[a-z0-9+/=]+/i)?.[0]
      if(!uri)throw Error('图标缺画心 '+r.dataset.v)
      const bitmap=new Image()
      bitmap.src=uri
      await bitmap.decode()
      return {id:r.dataset.v,form:i.dataset.form,size:[bitmap.naturalWidth,bitmap.naturalHeight]}
    })))
    assert.deepEqual(icons.map(x=>x.id),ids)
    assert.equal(new Set(icons.map(x=>x.form)).size,5)
    assert.ok(icons.every(x=>x.form.startsWith('custom-')&&x.size.every(n=>n>1)))
    if(details){
      await item('').click()
      await scene('')
      await fits()
      for(const [key,k] of [['ArrowDown','gu'],['ArrowDown','furnace'],['ArrowDown','ring'],['End','field'],['Home',''],['ArrowUp','field']]){
        await page.keyboard.press(key)
        assert.ok(await item(k).evaluate(el=>el===document.activeElement))
        await scene(k)
      }
      await shot('desktop')
      if(!missing){
        await frame.locator('#relicZoom').click()
        await frame.locator('#relicViewer[open] img').evaluate(img=>img.decode())
        assert.equal(await page.locator('#remake-opening>button').isVisible(),false)
        await page.keyboard.press('Escape')
        await frame.locator('#relicViewer').waitFor({state:'hidden'})
        await page.locator('#remake-opening>button').waitFor()
      }
      await frame.locator('#theme').click()
      await frame.locator('html[data-theme=dark]').waitFor()
      await page.setViewportSize({width:390,height:844})
      await fits()
      for(const key of ids){await item(key).tap();await scene(key)}
      await shot('phone')
      if(!missing){
        await frame.locator('.relicEnlarge').tap()
        const zoom=frame.locator('#relicViewer[open] img')
        await zoom.evaluate(img=>img.decode())
        assert.equal(await zoom.getAttribute('alt'),'平然立场原画')
        assert.equal(await zoom.evaluate(img=>img.naturalWidth),images.get('relic-field.webp')[0])
        assert.ok(await zoom.evaluate(img=>img.getBoundingClientRect().left>=-1&&img.getBoundingClientRect().right<=innerWidth+1))
        assert.equal(await page.locator('.remake-opening-resources').isVisible(),false)
        await shot('zoom')
        await frame.locator('#relicDismiss').tap()
        await page.locator('.remake-opening-resources').waitFor()
        assert.equal(images.size,9)
      }
      await page.setViewportSize({width:320,height:390})
      await fits()
      for(const key of ['','ring','field']){await item(key).tap();await scene(key)}
      await shot('short')
      await frame.locator('#theme').tap()
      await frame.locator('html[data-theme=light]').waitFor()
      if(kind==='regular')for(const [width,height] of [[760,392],[761,570],[820,1024],[1024,650]]){
        await page.setViewportSize({width,height})
        await fits()
        await item('gu').click()
        await scene('gu')
        await shot('edge-'+width)
      }
      await page.setViewportSize({width:1320,height:884})
      await fits()
    }
    await item(id).click()
    await scene(id)
    await jump(10)
    await frame.locator('#book[data-step="10"] [data-a=next]').click()
    await frame.locator('[data-a=embark]').click()
    await page.locator('#remake-opening').waitFor({state:'detached'})
    const saved=await page.evaluate(async()=>{
      const {chat}=await import('/script.js')
      const slot=chat[0].variables[0],s=slot.stat_data,p=s.人物[s.玩家名]
      const meta=slot.remake_meta
      return {relic:s.天地灵宝??null,reads:window.reads,writes:window.writes,models:window.calls,release:meta.releaseId,
        persisted:JSON.stringify(JSON.parse(window.saved)[0].variables[0].stat_data)===JSON.stringify(s),
        assets:JSON.stringify([p.持有,p.战斗配装,s.物品库]),user:chat[1].is_user}
    })
    assert.deepEqual(saved.relic,id?{来源:'官方开局',规则:2,标识:id}:null)
    assert.equal(saved.release,proof.release)
    assert.ok(saved.persisted&&saved.user)
    assert.deepEqual([saved.reads,saved.writes,saved.models],[1,1,0])
    for(const name of Object.values(names))assert.ok(!saved.assets.includes(name))
    delete saved.assets
    assert.deepEqual(errors,[])
    assert.deepEqual(tried,[])
    console.log(prefix,'OK',screens.length,'screens',images.size,'webp')
    results.push({kind,id,missing,icons,images:Object.fromEntries(images),screens,saved})
  }catch(e){
    await shot('fail').catch(()=>{})
    console.error(prefix,errors.slice(0,4),tried,await frame.locator('#notice').textContent({timeout:600}).catch(()=>''))
    throw e
  }finally{await context.close()}
}
try{
  for(const row of matrix)if(!process.argv[3]||process.argv[3]===row[0])await run(...row)
  writeFileSync(join(dir,'opening'+(process.argv[3]?'-'+process.argv[3]:'')+'.json'),JSON.stringify(results,null,2)+'\n')
}finally{await browser.close()}
