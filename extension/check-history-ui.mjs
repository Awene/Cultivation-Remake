// 独立的 Edge 离线验收。使用现有地图开发依赖。网络请求仅从仓库内文件应答。
import assert from 'node:assert/strict'
import {chromium} from '../map/node_modules/playwright-core/index.mjs'
import {fileURLToPath} from 'node:url'
import {painting} from './cultivation-remake/ui/opening/paintings.mjs'
import {prosePaintings} from './cultivation-remake/ui/prose/media.mjs'
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
  const page=await browser.newPage({viewport:{width:900,height:840},colorScheme:'light'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url())
    if(url.origin!=='http://localhost')return route.abort()
    const path=url.pathname.slice(1)
    if(!path)return route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="zh"><meta charset="utf-8">
      <link rel="stylesheet" href="style.css">
      <style>body{margin:0}#chat{height:100vh;overflow:auto}.mes{padding:12px 15px;line-height:1.6}</style>
      <div id="chat"></div></html>`})
    const art=path.startsWith('ui/prose/media/')?prosePaintings[path.split('/').pop().replace(/\.(?:png|webp)$/,'')]:
      painting[path.split('/').pop().replace('.webp','')]
    const file=art?'./art/'+art:'cultivation-remake/'+path
    await route.fulfill({path:fileURLToPath(new URL(file,import.meta.url)),...(path.endsWith('.mjs')?{contentType:'text/javascript'}:{})})
  })
  await page.goto('http://localhost/')
  await page.evaluate(async()=>{
    const {mountStatus}=await import('/ui/status/index.mjs')
    const {createPlanDController}=await import('/src/host-tt.mjs')
    const {buildOpening,openingMessage,stateHash}=await import('/src/opening-state.mjs')
    const {presetChoices}=await import('/ui/opening/choices.mjs')
    const {prepareHistory,peekStat}=await import('/src/history.mjs')
    const {hashText}=await import('/lib/settlement/mvu-commit.mjs')
    const read=async n=>(await fetch('/data/'+n+'.json')).json()
    const data={rawGraph:await read('fanjie_graph'),npcCatalog:await read('characters')}
    const first=openingMessage(buildOpening(data,{...presetChoices(1),name:'柳听雪'}),'本格修仙')
    const ctx={characterId:0,characters:[{name:'测试',data:{extensions:{cultivation_remake_bound:true}}}],getCurrentChatId:()=>'离线'}
    window.SillyTavern={getContext:()=>ctx}
    const listeners={}
    const bus={on:(k,f)=>(listeners[k]??=[]).push(f),emit:(k,...args)=>listeners[k]?.forEach(f=>f(...args))}
    const st={chat:[],event_types:new Proxy({},{get:(_,k)=>k}),eventSource:bus}
    const area=document.getElementById('chat')
    createPlanDController({st,recoveryStore:{}})
    const refresh=mountStatus({st,bound:()=>true})
    const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))
    const append=t=>{
      const m=structuredClone(first)
      if(t)st.chat.push({is_user:true,mes:'在山道等一会。'})
      const v=m.variables[0],meta=v.remake_meta
      v.stat_data.人物.柳听雪.持有.灵石=100+t
      m.mes='第'+t+'回。山道尽头，远远传来了一阵钟声。<panel id="1"/>你在山石旁坐了下来。'
      m.swipes=[m.mes]
      meta.floor=t*2
      meta.textHash=hashText(m.mes)
      meta.commitVersion='v'+t
      meta.panels[1]={type:'noncombat',data:{标题:'非战斗判定',变化:['柳听雪进行破解阵法，成功。','阵法分 20，合计 21','寻常 20，差值 1']}}
      meta.statHash=stateHash(v)
      st.chat.push(m)
      const el=document.createElement('article')
      el.className='mes'
      el.setAttribute('mesid',2*t)
      el.innerHTML='<div class="mes_text">'+m.mes+'</div>'
      area.append(el)
      bus.emit('CHARACTER_MESSAGE_RENDERED',2*t)
    }
    window.fixture={st,frame,area,append,refresh,peekStat,prepareHistory,bus}
    for(let t=0;t<100;t++){
      append(t)
      await frame()
    }
    const plan=await prepareHistory(st.chat)
    plan.apply()
    refresh()
    await frame()
  })
  const wait=()=>page.evaluate(async()=>{for(let i=0;i<4;i++)await fixture.frame()})
  const counts=()=>page.evaluate(()=>({
    expanded:document.querySelectorAll('div.remake-floor-status').length,
    folded:document.querySelectorAll('button.remake-floor-status').length,
    cards:document.querySelectorAll('.remake-event[data-event="check"],[data-cr-check]').length,
    spacers:document.querySelectorAll('.remake-panel-spacer').length,
    width:fixture.area.scrollWidth-fixture.area.clientWidth
  }))
  await wait()
  const start=await counts()
  console.log('连续追加',start)
  assert.equal(start.expanded,3)
  assert.equal(start.folded,97)
  assert.ok(start.cards<20)
  // TT 重新载入整批楼层时，旧楼不该先全部构建卡片再回收。
  await page.evaluate(async()=>{
    const {area,st,bus,frame}=fixture
    const nodes=st.chat.flatMap((m,i)=>{
      if(m.is_user)return []
      const el=document.createElement('article')
      el.className='mes'
      el.setAttribute('mesid',i)
      el.innerHTML='<div class="mes_text">'+m.mes+'</div>'
      return [el]
    })
    area.replaceChildren(...nodes)
    bus.emit('MORE_MESSAGES_LOADED')
    await frame()
  })
  await wait()
  const batch=await counts()
  console.log('批量恢复',batch)
  assert.equal(batch.expanded,3)
  assert.ok(batch.cards<20 && batch.spacers<30)
  const top=page.locator('.mes[mesid="0"]')
  assert.equal(await top.locator('[data-cr-check]').count(),1)
  await top.locator('[data-cr-check] summary').click()
  const btn=top.locator('button.remake-floor-status')
  await btn.focus()
  await page.keyboard.press('Enter')
  await wait()
  assert.equal((await counts()).expanded,3)
  assert.equal(await page.evaluate(()=>!!fixture.peekStat(fixture.st.chat[0].variables[0])),false)
  await top.locator('[data-action=local]').click()
  await top.locator('[data-action=layout]').click()
  await top.locator('.money').filter({hasText:'100'}).waitFor({timeout:3000})
  assert.equal(await page.evaluate(()=>!!fixture.peekStat(fixture.st.chat[0].variables[0])),true)
  await top.locator('[data-action=theme]').click()
  await top.locator('[data-theme=dark]').waitFor({timeout:3000})
  await page.setViewportSize({width:360,height:800})
  await wait()
  assert.equal((await counts()).width,0)
  if(process.env.REMAKE_SCREEN)await page.screenshot({path:process.env.REMAKE_SCREEN})
  await top.locator('[data-action=fold]').click()
  await wait()
  assert.ok(await btn.evaluate(el=>el===document.activeElement))
  await page.evaluate(()=>{fixture.area.scrollTop=fixture.area.scrollHeight})
  await wait()
  const tail=await counts()
  console.log('滚至楼末',tail)
  assert.equal(await top.locator('[data-cr-check]').count(),0)
  assert.ok(tail.spacers>0 && tail.cards<20)
  await page.evaluate(()=>{fixture.area.scrollTop=0})
  await wait()
  assert.equal(await top.locator('[data-cr-check][open]').count(),1)
  await page.evaluate(async()=>{
    const {area,st,bus,frame}=fixture
    const m=st.chat[0]
    const v=structuredClone(m.variables[0])
    v.remake_meta.panels[1].data.变化[0]='柳听雪进行辨认药草，失败。'
    v.remake_meta.swipe=1
    v.remake_meta.commitVersion='v0alt'
    m.variables.push(v)
    m.swipe_id=1
    bus.emit('MESSAGE_SWIPED',0)
    await frame()
  })
  await wait()
  const judgment=top.locator('[data-cr-check]')
  assert.equal(await judgment.count(),1)
  assert.match(await judgment.innerText(),/辨认药草/)
  assert.doesNotMatch(await judgment.innerText(),/破解阵法/)
  assert.equal(await judgment.getAttribute('open'),null)
  // 通过宿主事件装配最新楼的可选上限，切候选后旧报价和勾选不能跟过去。
  await page.evaluate(()=>{
    const {st,bus}=fixture
    const msg=st.chat.at(-1),base=msg.variables[0]
    const box=document.createElement('textarea')
    box.id='send_textarea'
    box.value='已有文字'
    document.body.append(box)
    for(const swipe of [1,2]){
      const v=structuredClone(base)
      v.remake_meta.swipe=swipe
      v.remake_meta.commitVersion='market-'+swipe
      const row={ref:'展当楼-'+swipe,定义:{名称:'青芝叶',类型:'素材'},数量:5,剩余:5,意图:'购买',报价:10*swipe}
      v.remake_meta.panels[1]={type:'items',data:{标题:'药庐',条目:[row]}}
      v.stat_data.展示已取={[row.ref]:swipe}
      msg.variables[swipe]=v
    }
    msg.swipe_id=1
    bus.emit('MESSAGE_SWIPED',st.chat.length-1)
  })
  await wait()
  const market=page.locator('.remake-event[data-event=market]')
  assert.equal(await market.locator('input[type=number]').getAttribute('max'),'4')
  await page.evaluate(()=>{
    const {st,bus}=fixture
    st.chat.at(-1).swipe_id=2
    bus.emit('MESSAGE_SWIPED',st.chat.length-1)
  })
  await wait()
  assert.equal(await market.locator('input[type=number]').getAttribute('max'),'3')
  await market.getByText('填写购买意向').click()
  assert.equal(await page.locator('#send_textarea').inputValue(),'已有文字\n我想购买「青芝叶」1 份【展示 展当楼-2】。')
  await page.evaluate(()=>{fixture.area.replaceChildren();fixture.bus.emit('MORE_MESSAGES_LOADED')})
  await wait()
  assert.equal((await counts()).expanded,0)
  assert.deepEqual(errors,[])
  console.log('PASS 旧楼解压、键盘、日夜、窄屏、离屏卸载与重新进入')
}finally{await browser.close()}
