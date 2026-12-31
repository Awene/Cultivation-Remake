// 用真实开局及楼层挂载器离线验收，不连接用户聊天。
import {readFileSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join,resolve,sep} from 'node:path'
import assert from 'node:assert/strict'
import {createValleyState,createPlanDTurnSession} from './cultivation-remake/src/slice-session.mjs'
import {发放点数} from './cultivation-remake/lib/growth/attributes.mjs'
import {initImportance} from './cultivation-remake/lib/npc/importance.mjs'
import {buildOpening} from './cultivation-remake/src/opening-state.mjs'
import {presetChoices} from './cultivation-remake/ui/opening/choices.mjs'
const {chromium}=await import(process.env.REMAKE_PLAYWRIGHT||'../map/node_modules/playwright-core/index.mjs')
const root=fileURLToPath(new URL('../',import.meta.url))
const release=process.env.REMAKE_FOLIO_PACKAGE
const read=f=>JSON.parse(readFileSync(join(root,'extension/cultivation-remake/data',f+'.json')))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const v=createValleyState(data)
const a=buildOpening(data,{...presetChoices(0),name:'苏照月',background:'雪谷巡山'}).save
v.presentNpcIds=['npc_fj_04_002','npc_enemy_li']
const z=createPlanDTurnSession(data,{previousStat:v}),ids=['player',...v.presentNpcIds]
z.execPlannerTool('create_battle',{battleType:'切磋',participants:ids.map((id,i)=>({id,team:i+1}))})
z.execPlannerTool('advance_battle',{orders:ids.map(id=>({id,主要:{类型:'跳过'},额外:{类型:'跳过'}}))})
const fight=z.exportRecoveryDraft().stagedSave
initImportance(v,data.npcCatalog,data.hanPreset)
发放点数(v.人物.沈青舟,'元婴','地',6)
v.历练={'采药归山':{状态:'进行中',目标:'取药草',交物:[{名称:'灵草',数量:1}]}}
v.物品库['材:1']={名称:'药草',类型:'素材',大境界:'元婴',品质:'地',描述:'药用。'}
v.人物.沈青舟.持有.物品['材:1']=4
v.人物.沈青舟.持有.配方=['方:1']
v.配方库={'方:1':{名称:'金露丹方',技艺:'炼丹',形式:'丹药',材料:['材:1','材:1'],产物ID:'沈青舟/随身1'}}
v.联络={上轮:[{人物ID:'npc_fj_04_002',称呼:'韩映雪',渠道:'传讯符'}]}
const browser=await chromium.launch({channel:'msedge',headless:true})
const errors=[]
try{
  const page=await browser.newPage({viewport:{width:900,height:980},reducedMotion:'reduce'})
  page.setDefaultTimeout(7000)
  page.on('pageerror',e=>{console.log(e.stack?.slice(0,360));errors.push(e.message)})
  page.on('console',msg=>{if(msg.type()==='warning'||msg.type()==='error')console.log(msg.text().slice(0,300))})
  await page.route('**/*',async route=>{
    const u=new URL(route.request().url())
    if(u.origin!=='http://test.local')return route.abort()
    if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><div id=chat></div><textarea id=send_textarea></textarea>'})
    const path=decodeURIComponent(u.pathname.slice(1))
    const base=release?resolve(release)+sep:root
    const f=resolve(base,release?path.replace(/^extension\/cultivation-remake\//,''):path)
    if(!f.startsWith(base)||!existsSync(f)){console.log('missing',f);errors.push(f);return route.abort()}
    await route.fulfill({path:f,...(/\.m?js$/.test(f)&&{contentType:'text/javascript'})})
  })
  await page.goto('http://test.local/')
  await page.evaluate(async ({v,a,data,fight})=>{
    const {mountStatus}=await import('/extension/cultivation-remake/ui/status/index.mjs')
    const {changeInstance}=await import('/extension/cultivation-remake/src/folio-edit.mjs')
    const {stateHash}=await import('/extension/cultivation-remake/src/snapshot.mjs')
    window.SillyTavern={getContext:()=>({getCurrentChatId:()=>'test'})}
    const chat=[a,v].map((stat_data,floor)=>{
      const slot={stat_data,remake_meta:{floor,swipe:0,commitVersion:'r'+floor}}
      slot.remake_meta.statHash=stateHash(slot)
      return {mes:'【韩映雪 · 传讯符】山中有客。',variables:[slot]}
    })
    document.querySelector('#chat').innerHTML=chat.map((_,i)=>'<div class="mes" mesid="'+i+'"><div class="mes_text"></div></div>').join('')
    window.calls=[]
    window.openFight=()=>{
      const slot={stat_data:fight,remake_meta:{floor:1,swipe:0,commitVersion:'r2'}}
      slot.remake_meta.statHash=stateHash(slot)
      chat[1].variables[0]=slot;refresh()
    }
    const controller={isRunning:()=>false,hasPendingDraft:()=>false,async setFolio({slot,id,operation}){
      const save=changeInstance(slot.stat_data,'沈青舟',id==='player',operation,data.rawGraph).save
      const next={stat_data:save,remake_meta:{...slot.remake_meta}}
      next.remake_meta.statHash=stateHash(next)
      chat[1].variables[0]=next
      calls.push(operation.type)
    }}
    window.refresh=mountStatus({st:{chat,event_types:{},eventSource:{}},controller,loadStatic:async()=>data,bound:()=>true})
  },{v,a,data,fight})
  const frame=i=>page.frameLocator('[mesid="'+i+'"] iframe')
  const key=(k,i=1)=>frame(i).locator('[data-key="'+k+'"]').first()
  const click=async(k,i)=>{await key(k,i).click();assert.deepEqual(errors,[],k)}
  await key('edit').waitFor()
  if(process.env.REMAKE_FOLIO_SHOT)await page.locator('[mesid="1"] iframe').screenshot({path:process.env.REMAKE_FOLIO_SHOT})
  const content=i=>frame(i).locator('#scroll').innerText()
  const check=async()=>{
    const text=await content(1)
    assert.doesNotMatch(text,/undefined|NaN|\[object Object\]/,text.slice(0,450))
  }
  await check()
  await click('local',0)
  await frame(0).getByText('苏照月',{exact:false}).first().waitFor()
  assert.equal(await key('edit',0).count(),0)
  await click('night')
  assert.equal(await frame(0).locator('html').getAttribute('data-theme'),await frame(1).locator('html').getAttribute('data-theme'))
  await click('night')
  for(const width of [900,360]){
    await page.setViewportSize({width,height:980})
    if(width===360)await click('night')
    for(const sheet of ['修行','技艺','装备','行囊','随行','详情']){
      await click('sheet:'+sheet)
      await check()
      if(process.env.REMAKE_FOLIO_SHOT&&width===360&&sheet==='详情')await page.locator('[mesid="1"] iframe').screenshot({path:process.env.REMAKE_FOLIO_SHOT+'.night.png'})
      const overflow=await frame(1).locator('html').evaluate(e=>e.scrollWidth-e.clientWidth)
      if(overflow>1)errors.push(sheet+' overflow '+overflow)
    }
  }
  for(const tab of ['历练','消息','制造','战况','舆图']){
    await click('world:'+tab)
    await check()
    if(tab==='历练'){await click('note:task0');assert.match(await content(1),/灵草 × 1/)}
    if(tab==='制造'){
      assert.match(await content(1),/药草/)
      await click('batchUp')
      await click('makeRecipe:0')
      assert.match(await page.locator('#send_textarea').inputValue(),/制作 2 份/)
    }
    if(tab==='消息')assert.match(await content(1),/韩映雪/)
    if(tab==='舆图'){
      const f=frame(1)
      // 记录实际落到全图画布上的图层，避免仅靠加载成功判定接入。
      await f.locator('[data-map-open]').evaluate(btn=>{
        const win=btn.ownerDocument.defaultView,proto=win.CanvasRenderingContext2D.prototype
        const draw=proto.drawImage
        proto.drawImage=function(im,...args){
          const src=decodeURI(im.src||'')
          if(this.canvas.closest('.folioAtlas')&&src.includes('/云水/')){
            if(src.endsWith('/纸雾.webp'))this.canvas.dataset.fog='ok'
            if(src.endsWith('/远海.webp'))this.canvas.dataset.sea='ok'
            if(src.includes('/青潮/'))this.canvas.dataset.tiles='ok'
          }
          return draw.call(this,im,...args)
        }
      })
      await f.locator('[data-map-open]').click()
      await f.locator('.folioAtlas .faWait').waitFor({state:'hidden'})
      const canvas=f.locator('.folioAtlas canvas')
      const full=await canvas.evaluate(el=>el.ownerDocument.defaultView.frameElement.folioPort.fullMap)
      await f.locator('.folioAtlas canvas[data-fog=ok]'+(full?'[data-tiles=ok]':'[data-sea=ok]')).waitFor()
      assert.equal(await canvas.getAttribute('data-wash-error'),null)
      await f.locator('[data-ma=plus]').click()
      await f.getByText('150%',{exact:true}).waitFor()
      await f.locator('[data-ma=fit]').click()
      await f.locator('[name=map-location]').fill('松津城')
      await f.locator('#faResults [data-to="loc_fj_04_005"]').click()
      await f.locator('.faLore').waitFor()
      await f.locator('[data-ma=close]').click()
    }
    await click('back')
  }
  await click('inspect:五维')
  await click('add:0')
  await click('commit')
  assert.match(await page.locator('#send_textarea').inputValue(),/悟性 \+1/)
  await click('group:众生录')
  await frame(1).locator('[data-key^="choose:"]').first().click()
  for(const sheet of ['背景','修行','技艺','装备','行囊','随行','详情']){
    await click('sheet:'+sheet)
    await check()
  }
  await click('inspect:人物重要性')
  await click('grade:0')
  assert.match(await page.locator('#send_textarea').inputValue(),/人物重要性/)
  await click('group:主角')
  await click('edit')
  const form=frame(1).locator('#editForm')
  await form.locator('[name=name]').fill('先撤销')
  page.once('dialog',d=>d.accept())
  await click('reset')
  assert.equal(await form.locator('[name=name]').inputValue(),'沈青舟')
  assert.equal(await form.locator('[name=bodyDesc]').inputValue(),'')
  await form.locator('[name=name]').fill('云中客')
  await form.locator('[type=submit]').click()
  await frame(1).getByText('云中客',{exact:false}).first().waitFor()
  assert.deepEqual(await page.evaluate(()=>calls),['edit'])
  await key('edit').press('Enter')
  await form.waitFor()
  await page.keyboard.press('Escape')
  await form.waitFor({state:'hidden'})
  await click('fold')
  await page.locator('[mesid="1"] button.remake-floor-status').click()
  await key('edit').waitFor()
  await click('sheet:行囊')
  await page.locator('#send_textarea').fill('原有草稿')
  await click('bagAction')
  assert.match(await page.locator('#send_textarea').inputValue(),/^原有草稿\n我服用/)
  await click('sheet:修行')
  await click('toggleMove:0')
  await frame(1).locator('[data-key="toggleMove:0"][aria-pressed=false]').first().waitFor()
  await click('sheet:装备')
  await click('gearChange:remove')
  await key('gear:swap.0').waitFor()
  await click('gear:swap.0')
  await frame(1).locator('[data-key^="gearChange:wear."]').click()
  await key('gearChange:remove').waitFor()
  await click('sheet:随行')
  await click('allyOrder')
  await frame(1).locator('[data-key=allyOrder]').filter({hasText:'出战'}).waitFor()
  await click('allyOrder')
  await frame(1).locator('[data-key=allyOrder]').filter({hasText:'收回'}).waitFor()
  assert.deepEqual(await page.evaluate(()=>calls),['edit','move','equipment','equipment','partner','partner'])
  await page.evaluate(()=>openFight())
  await key('edit').waitFor({state:'detached'})
  await click('world:战况')
  await check()
  await click('battleFill')
  assert.match(await page.locator('#send_textarea').inputValue(),/本轮我/)
  assert.deepEqual(errors,[])
  console.log('人物志楼层、名册、各卷、日夜、键盘、窄屏、校录已通过')
}finally{await browser.close()}
