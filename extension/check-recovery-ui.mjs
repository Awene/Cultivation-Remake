// node extension/check-recovery-ui.mjs [pack-tt 输出目录]。拦截所有请求，两页同源模拟宿主。
import {chromium} from '../map/node_modules/playwright-core/index.mjs'
import assert from 'node:assert/strict'
import {resolve,sep} from 'node:path'
import {readFileSync} from 'node:fs'

const root=resolve(process.argv[2]||'extension','cultivation-remake')
const browser=await chromium.launch({channel:'msedge',headless:true})
try {
  const errors=[]
  const context=await browser.newContext()
  context.setDefaultTimeout(6000)
  await context.route('**/*',route=>{
    const url=new URL(route.request().url())
    if(url.origin!=='http://localhost') return route.abort()
    if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="zh-CN">
      <meta charset="utf-8"><link rel="stylesheet" href="/style.css"><main id="chat"></main>
      <form id="send_form"><textarea id="send_textarea"></textarea></form></html>`})
    const file=resolve(root,decodeURIComponent(url.pathname.slice(1)))
    if(!file.startsWith(root+sep))return route.abort()
    return route.fulfill({path:file,...(file.endsWith('.mjs')?{contentType:'text/javascript'}:{})})
  })
  async function open(){
    const page=await context.newPage()
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto('http://localhost')
    await page.evaluate(async()=>{
      const {mountPlanDUI}=await import('/src/ui.mjs')
      const {loadStaticSliceData,createLocalRecoveryStore}=await import('/src/slice-session.mjs')
      const {createPlanDController}=await import('/src/host-tt.mjs')
      const listeners={}
      const bus={on:(k,f)=>(listeners[k]??=[]).push(f),emit:(k,...args)=>listeners[k]?.forEach(f=>f(...args)),
        removeListener:(k,f)=>{listeners[k]=listeners[k].filter(x=>x!==f)}}
      const chat=[{mes:'第一幕'}], calls=[]
      let saves=0,ui
      const st={chat,event_types:new Proxy({},{get:(_,k)=>k}),eventSource:bus,
        saveChatConditional:async()=>++saves!==2,
        async Generate(){
          const input=document.querySelector('#send_textarea').value,mes='你停下脚步。<story_end/>'
          bus.emit('CHAT_COMPLETION_SETTINGS_READY',{messages:[{role:'user',content:input}]})
          chat.push({is_user:true,mes:input},{mes,swipe_id:0,swipes:[mes]})
          bus.emit('MESSAGE_RECEIVED',2,'normal')
          return mes
        }}
      const profile={id:'test',api:'custom',mode:'cc',model:'deepseek-flash','api-url':'http://localhost/fixture','secret-id':'fixture'}
      const steps=[['load_tool_groups',{groups:[]}],['submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:[]},
        refs:{characters:[],events:[]},beats:[{order:1,summary:'停下脚步。'}],stopAt:'等待回应'}],['submit_settlement',{verdict:'OK'}]]
      const ctx={characters:[{name:'测试'}],characterId:0,getCurrentChatId:()=>'同一聊天',
        extensionSettings:{connectionManager:{profiles:[profile]},cultivationRemakePlanD:{profileId:'test',boundCharacters:{测试:true}}},
        ConnectionManagerRequestService:{async sendRequest(){
          const [name,args]=steps.shift()
          calls.push(name)
          return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls:[
            {id:'f'+calls.length,type:'function',function:{name,arguments:JSON.stringify(args)}}]}}]}
        }}}
      window.SillyTavern={getContext:()=>ctx}
      const store=createLocalRecoveryStore({getItem:k=>localStorage.getItem(k),removeItem:k=>localStorage.removeItem(k),
        setItem(k,v){if(k.includes(':draft:')&&v.includes('PENDING_SAVE')) throw Error('满');localStorage.setItem(k,v)}})
      const {bundled}=await import('/src/bundled.mjs')
      const {createReleases,planD,readBundle}=await import('/src/release-context.mjs')
      const {createArtManager}=await import('/src/art-packs.mjs')
      const m=bundled?.manifest
      const releases=m?createReleases({initial:m.releaseId,currentGeneration:m.generation,
        entries:[{manifest:m,engine:planD,load:()=>readBundle(location.href)}]}):null
      const art=bundled?createArtManager({manifestHash:bundled.artHash}):null
      const controller=createPlanDController({st,art,releases,getStaticData:releases?.load??(()=>loadStaticSliceData(location.href)),recoveryStore:store,
        onUiUpdate:u=>ui?.refreshUI(u)})
      ui=mountPlanDUI({st,controller})
      await controller.syncOwner()
      window.report=()=>({saves,calls,info:controller.recoveryStatus()})
    })
    return page
  }
  const first=await open(), second=await open()
  const run='#remake_d_run_btn'
  assert.equal(await first.locator(run).isEnabled(),true)
  assert.equal(await second.locator(run).isDisabled(),true)
  assert.match(await second.locator('#remake_d_status_text').innerText(),/只读/)
  await first.fill('#send_textarea','停一下。')
  await first.click(run)
  const button=first.locator('#remake_d_export_btn')
  await button.waitFor()
  assert.match(await first.locator('#remake_d_status_text').innerText(),/请勿刷新/)
  await first.click('.remake-session > summary')
  await first.locator('.remake-session dd').first().waitFor()
  assert.match(await first.locator('.remake-session dl').innerText(),/当前规则[\s\S]*随附 [0-9]+ 州[\s\S]*请勿刷新/)
  for(const width of [360,1080])for(const theme of ['dark','light']){
    await first.setViewportSize({width,height:800})
    await first.evaluate(v=>RemakeTheme.set(v),theme)
    assert.equal(await first.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
    assert.equal(await button.evaluate(btn=>btn.getBoundingClientRect().right<=innerWidth && !btn.disabled),true)
  }
  await first.locator('#remake_d_retry_settle_btn').focus()
  await first.keyboard.press('Tab')
  assert.ok(await button.evaluate(btn=>btn===document.activeElement))
  first.once('dialog',d=>d.accept())
  const downloaded=first.waitForEvent('download')
  await first.keyboard.press('Enter')
  const body=readFileSync(await (await downloaded).path(),'utf8')
  assert.equal(JSON.parse(body).draft.status,'PENDING_SAVE')
  assert.doesNotMatch(body,/fixture|secret-id/)
  await first.click('#remake_d_retry_settle_btn')
  await button.waitFor({state:'hidden'})
  await first.locator('.remake-session dd').first().waitFor()
  assert.match(await first.locator('.remake-session dl').innerText(),/楼 2 · 候选 1 · 修订/)
  assert.match(await first.locator('.remake-session dl').innerText(),/快照 v1/)
  await first.setViewportSize({width:360,height:800})
  assert.ok(await first.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await first.locator('.remake-points select').focus()
  await first.keyboard.press('Tab')
  first.once('dialog',d=>d.accept())
  const point=first.waitForEvent('download')
  await first.keyboard.press('Enter')
  const bytes=readFileSync(await (await point).path(),'utf8')
  const saved=process.argv[2]?await (await import('./cultivation-remake/src/backup-file.mjs')).openBackup(bytes):JSON.parse(bytes)
  if (process.argv[2]) {
    assert.equal(saved.kind,'point')
    assert.deepEqual(saved.issues,[])
  } else assert.equal(saved.verified,true)
  assert.equal(saved.chat.length,3)
  if (process.argv[2]) {
    assert.match(saved.chat[2].variables[0].remake_meta.manifestHash,/^[a-f0-9]{64}$/)
    assert.match(await first.locator('.remake-session').innerText(),/版本与新局设置/)
  }
  assert.equal(saved.chat[2].variables[0].remake_meta.saveSchema,1)
  const {calls,saves}=await first.evaluate(()=>report())
  assert.deepEqual(calls,['load_tool_groups','submit_plan_handoff','submit_settlement'])
  assert.equal(saves,3)
  await first.close()
  assert.ok(await second.locator(run).isDisabled())
  assert.deepEqual(errors,[])
  console.log('通过：同源双页互斥、日夜两种宽度、键盘导出、只补存、原页退出后不自动接管。')
} finally { await browser.close() }
