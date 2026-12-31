// node extension/qa-rc-ui-r3/atlas.mjs <正式包父目录>
// 独立滚动容器带裁切和定位上下文。触摸使用屏幕坐标，不让自动滚动替玩家代劳。
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {resolve,sep} from 'node:path'
import {chromium} from '../../map/node_modules/playwright-core/index.mjs'
import {createValleyState} from '../cultivation-remake/src/slice-session.mjs'
import {initImportance} from '../cultivation-remake/lib/npc/importance.mjs'

const base=resolve(process.argv[2],'cultivation-remake')+sep
const read=f=>JSON.parse(readFileSync(resolve(base,'data',f+'.json')))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),
  hanLore:read('lore_han'),npcCatalog:read('characters')}
const v=createValleyState(data)
initImportance(v,data.npcCatalog,data.hanPreset)
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
  const page=await browser.newPage({viewport:{width:320,height:390},hasTouch:true,isMobile:true,serviceWorkers:'block'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(12000)
  await page.route('**/*',r=>{
    const u=new URL(r.request().url()),path=decodeURIComponent(u.pathname)
    if(u.origin!=='http://test.local'||r.request().method()!=='GET'){
      errors.push('意外外发')
      return r.abort()
    }
    if(path==='/')return r.fulfill({contentType:'text/html',body:`<!doctype html><meta charset=utf-8>
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <style>body{overflow:hidden} #chat{height:calc(100dvh - 74px);overflow:auto;transform:translateZ(0)}</style>
      <div id="chat"><div style="height:410px"></div><div class="mes" mesid="0"><div class="mes_text"></div></div>
      <div style="height:340px"></div></div><textarea id="send_textarea">原草稿</textarea>`})
    const file=resolve(base,path.replace(/^\/extension\/cultivation-remake\//,''))
    if(!file.startsWith(base)||!existsSync(file)){errors.push(path);return r.abort()}
    return r.fulfill({path:file,...(/\.m?js$/.test(file)&&{contentType:'text/javascript'})})
  })
  await page.goto('http://test.local/')
  await page.evaluate(async({v,data})=>{
    const {mountStatus}=await import('/extension/cultivation-remake/ui/status/index.mjs')
    const {stateHash}=await import('/extension/cultivation-remake/src/snapshot.mjs')
    window.SillyTavern={getContext:()=>({getCurrentChatId:()=>'qa'})}
    const slot={stat_data:v,remake_meta:{floor:0,swipe:0,commitVersion:'qa'}}
    slot.remake_meta.statHash=stateHash(slot)
    const chat=[{mes:'山中查图',variables:[slot]}],original=JSON.stringify(chat)
    window.checkChat=()=>JSON.stringify(chat)===original
    const controller={isRunning:()=>false,hasPendingDraft:()=>false,setFolio(){throw Error('查图不应写档')}}
    mountStatus({st:{chat,event_types:{},eventSource:{}},controller,loadStatic:async()=>data,bound:()=>true})
  },{v,data})
  const iframe=page.locator('[mesid="0"] iframe'),frame=iframe.contentFrame()
  const trigger=frame.locator('[data-map-open]'),dialog=frame.locator('.folioAtlas')
  const stage=dialog.locator('.faStage'),lore=dialog.locator('.faLore')
  const action=id=>dialog.locator('[data-ma="'+id+'"]')
  const scale=async()=>parseInt(await dialog.locator('output').innerText())
  const wait=ms=>page.waitForTimeout(ms)
  const scroll=()=>page.locator('#chat').evaluate(el=>el.scrollTop)
  const screen=await page.context().newCDPSession(page)
  const gesture=async fromTo=>{
    const points=t=>fromTo.map(([x,y,u,v],id)=>({x:x+(u-x)*t,y:y+(v-y)*t,id}))
    const touch=(type,t)=>screen.send('Input.dispatchTouchEvent',{type,touchPoints:t==null?[]:points(t)})
    await touch('touchStart',0)
    for(let i=1;i<=8;i++){await touch('touchMove',i/8);await wait(22)}
    await wait(100)
    await touch('touchEnd')
    await wait(220)
  }
  const tap=async el=>{
    const b=await el.boundingBox()
    assert(b&&b.y>=-1&&b.y+b.height<=page.viewportSize().height+1,JSON.stringify(b))
    await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2)
  }
  async function check(width,height){
    await page.setViewportSize({width,height})
    await wait(450)
    const rect=await iframe.boundingBox()
    assert(Math.abs(rect.height-height)<=1&&Math.abs(rect.width-(width-16))<=1,JSON.stringify(rect))
    for(const el of [action('close'),...await dialog.locator('footer button').all()]){
      const b=await el.boundingBox()
      assert(b&&b.x>=0&&b.x+b.width<=width+1&&b.y>=0&&b.y+b.height<=height+1,JSON.stringify(b))
    }
    assert((await stage.boundingBox()).height>35)
  }
  await frame.locator('[data-key="world:舆图"]').first().click()
  await frame.locator('.nearAtlas .faHere').waitFor()
  await trigger.scrollIntoViewIfNeeded()
  await wait(280)
  const initial=await scroll()
  assert(initial>0)
  await tap(trigger)
  await dialog.getByText('100%',{exact:true}).waitFor()
  await check(320,390)
  await tap(action('plus'))
  await wait(400)
  assert.equal(await scale(),150)
  // 目录出现、画布刚刚变矮的同一帧再次放大，避免只覆盖完全静止后的点击。
  await stage.evaluate(el=>{
    const host=el.closest('dialog')
    const h=el.clientHeight
    const changed=new ResizeObserver(()=>{
      if(el.clientHeight>=h)return
      changed.disconnect()
      host.querySelector('[data-ma="plus"]').click()
    })
    changed.observe(el)
    host.querySelector('[data-ma="fit"]').click()
  })
  await wait(500)
  assert.equal(await scale(),150,'全览重排同帧放大')
  for(const [width,height] of [[390,320],[736,320],[1120,770],[320,390]]){
    await check(width,height)
    assert.equal(await scale(),150)
  }
  console.log('PASS 目录收起、短横屏、宽横屏、桌面、转回短竖屏倍率稳定')
  await tap(dialog.locator('input'))
  await page.keyboard.insertText('松津城')
  const place=dialog.locator('[data-to="loc_fj_04_005"]')
  await place.waitFor()
  await tap(place)
  await lore.locator('h3').waitFor()
  await wait(380)
  const box=await lore.boundingBox()
  const bottom=box.y+box.height-10
  await gesture([[140,bottom,140,box.y+12]])
  assert(await lore.evaluate(e=>e.scrollTop>0))
  await gesture([[140,box.y+12,140,bottom]])
  assert.equal(await lore.evaluate(e=>e.scrollTop),0)
  await tap(action('less'))
  await lore.waitFor({state:'hidden'})
  await wait(320)
  const chosen=stage.locator('.faChosen')
  const pos=()=>chosen.evaluate(el=>parseFloat(el.style.left))
  const x=await pos(),before=await scale()
  await gesture([[132,172,174,172]])
  assert(Math.abs(await pos()-x-42)<2)
  await gesture([[110,170,82,170],[200,170,228,170]])
  assert(await scale()>before)
  assert.equal(await scroll(),initial)
  console.log('PASS 地志原生滚动、单指拖图和双指缩放，原楼层未移动')
  await page.keyboard.press('Escape')
  await dialog.waitFor({state:'detached'})
  await wait(250)
  assert(await trigger.evaluate(el=>el===document.activeElement))
  assert.equal(await scroll(),initial)
  assert(await iframe.evaluate(el=>!el.hasAttribute('popover')&&!el.style.position&&el.offsetHeight>390))
  const theme=()=>frame.locator('html').getAttribute('data-theme')
  const previous=await theme()
  await frame.locator('[data-key="night"]').first().click()
  assert.notEqual(await theme(),previous)
  // TT 2.5.1 在 320px 窗口只给正文约 204px，展开时应利用窗口两侧的空间。
  await page.addStyleTag({content:'.mes{padding-left:74px;padding-right:26px}'})
  await wait(250)
  assert.equal(Math.round((await iframe.boundingBox()).width),204)
  await trigger.click()
  await dialog.getByText('100%',{exact:true}).waitFor()
  await check(320,390)
  assert((await dialog.locator('input').boundingBox()).width>=100)
  assert.equal(Math.round((await iframe.boundingBox()).x),8)
  await tap(dialog.locator('input'))
  await page.keyboard.insertText('松津城')
  await place.waitFor()
  await tap(place)
  await chosen.waitFor()
  const origin=await pos()
  // 决定性重放：收起地志和左键在同一帧到达，右键在画布重排后到达。
  await action('less').evaluate(el=>{
    el.click()
    el.ownerDocument.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}))
  })
  await wait(300)
  const shift=await pos()-origin
  await page.keyboard.press('ArrowRight')
  await wait(280)
  const offset=await pos()-origin
  assert(Math.abs(shift-74)<2&&Math.abs(offset)<2,JSON.stringify({shift,offset}))
  await tap(action('close'))
  await dialog.waitFor({state:'detached'})
  assert.equal(Math.round((await iframe.boundingBox()).width),204)
  console.log('PASS 键盘退出、焦点、切换日夜、再开再关')
  // 模拟换候选重建楼层的卸载过程，旧视口监听器和占位不能遗留。
  await trigger.click()
  await dialog.getByText('100%',{exact:true}).waitFor()
  await iframe.evaluate(el=>{
    window.space=el.previousElementSibling
    if(!space.matches('div[aria-hidden=true]'))throw Error('缺少楼层占位')
    el.remove()
  })
  await page.setViewportSize({width:750,height:350})
  await wait(300)
  assert.equal(await page.evaluate(()=>space.isConnected),false)
  assert.equal(await page.locator('#send_textarea').inputValue(),'原草稿')
  assert(await page.evaluate(()=>checkChat()))
  assert.deepEqual(errors,[])
  console.log('PASS 全图中卸载内框未残留占位，聊天与草稿不变')
}finally{await browser.close()}
