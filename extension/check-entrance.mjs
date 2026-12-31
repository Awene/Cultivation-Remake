// node extension/check-entrance.mjs <pack-tt 输出目录>。本地模拟 TT，只读取打好的扩展和入口卡。
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join,resolve,sep} from 'node:path'
import {chromium} from '../map/node_modules/playwright-core/index.mjs'

const dir=resolve(process.argv[2]),root=join(dir,'cultivation-remake')
const png=readFileSync(join(dir,'本格修仙-Remake.png'))
const start=png.indexOf('tEXtchara\0')
assert.ok(start>0)
const card=JSON.parse(Buffer.from(png.subarray(start+10,start+4+png.readUInt32BE(start-4)).toString('ascii'),'base64')).data
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
  const page=await browser.newPage({viewport:{width:1080,height:860}})
  const errors=[]
  page.setDefaultTimeout(6000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url())
    if(url.origin!=='http://localhost')return route.abort()
    const path=decodeURIComponent(url.pathname.slice(1))
    if(!path)return route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="zh-CN">
      <meta charset="utf-8"><link rel="stylesheet" href="style.css">
      <style>body{background:#19211f;color:white;margin:0}#chat{height:calc(100dvh - 56px);overflow:auto}
      .mes{padding:20px 16px}.mes_text{white-space:pre-wrap}</style>
      <main id="chat"><div class="mes" mesid="0"><div class="mes_text"></div></div></main>
      <form id="send_form"><textarea id="send_textarea"></textarea></form></html>`})
    const file=resolve(root,path)
    if(!file.startsWith(root+sep))return route.abort()
    return route.fulfill({path:file,...(file.endsWith('.mjs')?{contentType:'text/javascript'}:{})})
  })
  await page.goto('http://localhost/')
  await page.evaluate(async card=>{
    const {mountPlanDUI}=await import('/src/ui.mjs')
    const listeners={}
    const bus={on:(k,f)=>(listeners[k]??=[]).push(f),emit:(k,...args)=>listeners[k]?.forEach(f=>f(...args))}
    const st={chat:[{mes:card.first_mes}],event_types:new Proxy({},{get:(_,k)=>k}),eventSource:bus}
    const el=document.querySelector('.mes_text')
    el.textContent=card.first_mes
    const ctx={characters:[{name:card.name,data:card}],characterId:0,getCurrentChatId:()=>'离线测试'}
    window.SillyTavern={getContext:()=>ctx}
    const ctrl={isRunning:()=>false,hasPendingDraft:()=>false,getDiagnostics:()=>[]}
    // 只在测试时保留 WebGL 帧，避开独立雨层，比较发丝附近的树皮、山峰与远松。
    const create=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(kind,...args){
      if(kind==='webgl')args[0]={...args[0],preserveDrawingBuffer:true}
      return create.call(this,kind,...args)
    }
    const blinks=new Set()
    const draw=CanvasRenderingContext2D.prototype.drawImage
    CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
      if(image.src?.endsWith('/eyelids.webp'))blinks.add(args.slice(0,2).join(','))
      return draw.call(this,image,...args)
    }
    const ui=mountPlanDUI({st,controller:ctrl})
    window.fixture={ui,el,st,ctx,bus,blinks,first:JSON.stringify(st.chat)}
  },card)
  const cover=page.locator('.remake-rain-cover button')
  const moving=page.locator('button[data-rain]')
  const bar=page.locator('#remake_plan_d_bar')
  await moving.waitFor()
  assert.equal(await bar.isVisible(),false)
  assert.equal(await cover.innerText(),'点击以进入')
  const hint=cover.locator('span')
  assert.ok(await hint.evaluate(el=>getComputedStyle(el).fontFamily.includes('KaiTi') && el.getBoundingClientRect().height<=27))
  const actor=cover.locator('.actor')
  await actor.waitFor()
  assert.ok(await actor.evaluate(el=>el.width>300 && el.width<=1200))
  const sample=()=>actor.evaluate(canvas=>{
    const gl=canvas.getContext('webgl'),scale=canvas.width/2264
    return [[168,1123],[423,1144],[481,952],[534,1090],[1516,2672],[1887,2675],[1626,2414],[1282,2863]].map(([x,y])=>{
      const pixels=new Uint8Array(6*6*4)
      gl.readPixels(Math.round(x*scale)-3,canvas.height-Math.round(y*scale)-3,6,6,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      return [...pixels]
    })
  })
  const first=await sample()
  const shift=first.map(()=>0)
  for(let i=0;i<9;i++){
    await page.waitForTimeout(160)
    const next=await sample()
    for(const k of [0,1,2,7]){
      assert.ok(first[k].every((v,j)=>Math.abs(v-next[k][j])<=3),'固定景物发生位移 '+k)
    }
    for(const k of [3,4,5,6])shift[k]=Math.max(shift[k],...first[k].map((v,j)=>Math.abs(v-next[k][j])))
  }
  assert.ok(shift[3]>15,'发丝没有独立运动')
  assert.ok(shift[4]>15 && shift[5]>15,'双腿缺少摆动')
  assert.ok(shift[6]>8,'裙褶缺少变化')
  await page.waitForFunction(()=>fixture.blinks.size>=3 && fixture.blinks.has('1200,640'))
  const frame=page.frameLocator('#remake-opening iframe')
  const read=()=>page.evaluate(()=>{
    const c=document.querySelector('.remake-rain-cover').shadowRoot.querySelector('canvas')
    const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data
    let sum=0;for(let i=3;i<data.length;i+=4)sum+=data[i]
    return sum
  })
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  const initial=await read()
  await page.waitForTimeout(250)
  const next=await read()
  console.log({initial,next,errors})
  assert.ok(initial>0 && next>0 && initial!==next)
  const opacity=()=>hint.evaluate(el=>getComputedStyle(el).opacity)
  assert.equal(await opacity(),'0')
  const rect=await cover.boundingBox()
  const point=async(u,v)=>{
    const x=rect.x+u*rect.width,y=rect.y+v*rect.height
    await page.mouse.move(x,y)
    const note=await hint.boundingBox()
    assert.equal(await opacity(),'1')
    assert.ok(note.x>=rect.x && note.x+note.width<=rect.x+rect.width)
    assert.ok(note.y>=rect.y && note.y+note.height<=rect.y+rect.height)
    assert.ok(Math.min(Math.abs(note.x-x),Math.abs(note.x+note.width-x))<=18,'提示没有跟随鼠标')
  }
  const wave=await sample()
  await point(168/2264,1123/3248)
  let ripple=0
  for(let i=0;i<5;i++){
    await page.waitForTimeout(50)
    const current=await sample()
    ripple=Math.max(ripple,...wave[0].map((v,j)=>Math.abs(v-current[0][j])))
  }
  assert.ok(ripple>6,'指针入水后画面没有折射')
  for(const [u,v] of [[.01,.01],[.99,.01],[.99,.99],[.01,.99],[.5,.5]])await point(u,v)
  await page.mouse.move(2,2)
  assert.equal(await opacity(),'0')
  await page.keyboard.press('Tab')
  await cover.focus()
  assert.equal(await opacity(),'1')
  if(process.env.REMAKE_SCREEN)await page.screenshot({path:process.env.REMAKE_SCREEN})
  const ink=page.locator('dialog.remake-inking > canvas.remake-ink')
  await cover.click()
  await ink.waitFor()
  assert.ok(await ink.evaluate(layer=>document.activeElement===layer.parentElement),'过场中应由开局弹窗接收 Esc')
  await page.keyboard.press('Escape')
  await ink.waitFor({state:'detached'})
  await page.locator('#remake-opening').waitFor({state:'detached'})
  await moving.waitFor()
  await actor.waitFor()
  assert.equal(await page.locator('iframe').count(),0)
  for(const [width,height,x,y] of [[1080,860,.01,.02],[360,760,.99,.98],[920,640,.5,.5],[420,820,0,0]]){
    await page.setViewportSize({width,height})
    await page.waitForTimeout(160)
    const box=await cover.boundingBox()
    assert.ok(box.width<=width && box.y+box.height<=height-55 && Math.abs(box.width/box.height-2264/3248)<.002)
    if(x)await cover.click({position:{x:x*box.width,y:y*box.height}})
    else{await cover.focus();await page.keyboard.press('Enter')}
    await ink.waitFor()
    assert.ok(await page.locator('iframe').evaluate(el=>el.inert))
    // 连点只能落在过场层，不能穿透触发封面的入卷印章。
    await page.mouse.click(width*.75,height*.72)
    await frame.locator('#book[data-step="0"] h1[aria-label="本格修仙"]').waitFor()
    await ink.waitFor({state:'detached'})
    assert.ok(await page.locator('iframe').evaluate(el=>!el.inert && !el.style.transform))
    assert.equal(await frame.locator('#book').getAttribute('data-hold'),null)
    assert.equal(await frame.locator('#book').getAttribute('data-step'),'0')
    await frame.locator('.unroll').click()
    await frame.locator('#book[data-step="2"] h1').waitFor()
    assert.equal(await frame.locator('h1').first().innerText(),'选择难度')
    assert.equal(await frame.locator('.progress b').innerText(),'02')
    assert.equal(await frame.locator('.checkList').count(),0)
    if(width===1080){
      const jump=async n=>{
        await frame.locator('[data-a="contents"]').click()
        await frame.locator('[data-a="jump"][data-v="'+n+'"]').click()
        await frame.locator('#book[data-step="'+n+'"]').waitFor()
      }
      await jump(4)
      const gate=frame.locator('.fj-gate').filter({hasText:'天玄剑宗'})
      await gate.waitFor()
      assert.equal(await frame.locator('.fj-gate:visible').count(),31)
      await gate.hover()
      await frame.locator('.fj-scenery strong').filter({hasText:'天玄剑宗'}).waitFor()
      assert.equal(await frame.locator('#localRecord h2').innerText(),'松津城')
      await gate.click()
      assert.equal(await frame.locator('.fj-locations').getAttribute('data-v'),'辰州')
      assert.equal(await frame.locator('#localRecord h2').innerText(),'天玄剑宗')
      await jump(5)
      const category=frame.locator('[data-a="story-category"][data-v="0"]')
      await category.click()
      assert.equal(await frame.locator('[data-a="story-index"] span').innerText(),'雪谷巡山')
      await jump(4)
      await frame.locator('[data-mode="states"]').click()
      assert.equal(await frame.locator('.fj-state:visible').count(),17)
      await frame.locator('.fj-state').filter({hasText:'辰州'}).click()
      await frame.locator('.fj-town').filter({hasText:'松津城'}).click()
      await jump(5)
      await category.click()
      const locked=frame.locator('.storyEntry[data-v="0"]')
      assert.ok(await locked.isDisabled())
      assert.match(await locked.textContent(),/故乡须为天玄剑宗/)
      await frame.locator('.storyHome').click()
      await frame.locator('#book[data-step="4"]').waitFor()
    }
    assert.equal(await page.locator('iframe').count(),1)
    assert.equal(await moving.count(),0)
    assert.ok(await actor.evaluate(el=>el.hidden && el.width===1 && el.height===1))
    await page.getByLabel('关闭自定义开局').click()
    await moving.waitFor()
    await actor.waitFor()
    assert.equal(await page.locator('iframe').count(),0)
    assert.equal(await page.evaluate(()=>fixture.first===JSON.stringify(fixture.st.chat)),true)
  }
  await page.emulateMedia({reducedMotion:'reduce'})
  await moving.waitFor({state:'detached'})
  assert.ok(await cover.isVisible())
  assert.equal(await read(),0)
  await cover.hover()
  assert.equal(await opacity(),'1')
  assert.equal(await read(),0)
  assert.ok(await actor.isHidden())
  await cover.click()
  await frame.locator('#book[data-step="0"]').waitFor()
  assert.equal(await ink.count(),0)
  assert.equal(await frame.locator('#book').getAttribute('data-hold'),null)
  await page.getByLabel('关闭自定义开局').click()
  await page.locator('iframe').waitFor({state:'detached'})
  await page.evaluate(()=>{
    const {el,st,bus}=fixture
    el.textContent='重画测试'
    bus.emit('MORE_MESSAGES_LOADED')
  })
  await cover.waitFor()
  assert.equal(await cover.count(),1)
  await page.evaluate(()=>{
    const {st,bus}=fixture
    st.chat[0].variables=[{stat_data:{},remake_meta:{commitVersion:'v'}}]
    bus.emit('CHAT_CHANGED')
  })
  await cover.waitFor({state:'detached'})
  assert.ok(await bar.isVisible())
  await page.evaluate(()=>{
    const {st,el,bus}=fixture
    st.chat=[{mes:'月下问道\n\n请点输入框上方的「自定义开局」。确认开篇后会另建聊天，保留旧档。'}]
    el.textContent=st.chat[0].mes
    bus.emit('CHAT_CHANGED')
  })
  await cover.waitFor()
  await page.evaluate(()=>{fixture.ctx.groupId=1;fixture.bus.emit('CHAT_CHANGED')})
  await cover.waitFor({state:'detached'})
  assert.equal(await page.locator('.mes_text').textContent(),await page.evaluate(()=>fixture.st.chat[0].mes))
  assert.deepEqual(errors,[])
  console.log('PASS 包内首楼、指针水纹与提示避边、裙摆和双腿、静止底景与独立发丝、楷书、水墨转场与防连点、Esc 中断、第一页展卷至选择难度、宗门与州域切换、天玄剑宗专属雪谷篇、合眼、人物画布回收与恢复、雨效、窄屏、点击、键盘、关闭恢复、减少动效、重挂、已建档排除、旧版问候和群聊隔离')
}finally{await browser.close()}
