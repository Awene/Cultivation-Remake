// 正式人物志挂载器 + 合成档 + 模拟控制器。明确指定后端时还用真实控制器和模拟宿主复验。
import {controllerSmoke} from './controller.mjs'
import {existsSync,readFileSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
import {createValleyState,createPlanDTurnSession} from '../cultivation-remake/src/slice-session.mjs'
import {contentReference} from '../cultivation-remake/src/snapshot.mjs'
const {chromium}=await import(process.env.REMAKE_PLAYWRIGHT||'../../map/node_modules/playwright-core/index.mjs')
const root=fileURLToPath(new URL('../../',import.meta.url))
// 可选指定待集成的 src 目录。只读后端，不替换待测的 UI。
const core=process.env.DELETE_CORE&&resolve(process.env.DELETE_CORE)
const read=f=>JSON.parse(readFileSync(join(root,'extension/cultivation-remake/data',f+'.json')))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const ref=contentReference(data,'ui-test')
const v=createValleyState(data),p=v.人物.沈青舟
v.presentNpcIds=['npc_fj_04_002','npc_enemy_li']
v.人物.韩映雪.npc信息.称呼=v.人物.厉无常.npc信息.称呼='白衣客'
v.天地灵宝={来源:'官方开局',规则:2,标识:'ring'}
p.持有.傀儡={乘风:structuredClone(v.人物.厉无常.持有.傀儡.藏雪)}
p.本局校录={伙伴:{灵兽:{乘风:{称呼:'苍 & <雪>'}},傀儡:{乘风:{称呼:'机巧白鹤'}}}}
p.持有.装备.备用扇=structuredClone(p.持有.装备['沈青舟/武器一'])
for(const [id,name,count] of [['材/甲','上清云霄千年碧玉凝露长生草',12],['材/乙','凝露',7],['材/丙','月华',100000]]){
  v.物品库[id]={名称:name,类型:'素材',品质:'地',大境界:'元婴',描述:'合成样本'}
  p.持有.物品[id]=count
}
const z=createPlanDTurnSession(data,{previousStat:v})
z.execPlannerTool('create_battle',{battleType:'切磋',participants:['player',...v.presentNpcIds].map((id,i)=>({id,team:i+1}))})
z.execPlannerTool('advance_battle',{orders:['player',...v.presentNpcIds].map(id=>({id,主要:{类型:'跳过'},额外:{类型:'跳过'}}))})
const fight=z.exportRecoveryDraft().stagedSave
assert.ok(fight.战况)
const labels={npc:'白衣客',equip:'赤霞玉折扇',beast:'苍 & <雪>',puppet:'机巧白鹤'}
function fixture(save,targets,{meta}){
  const out=structuredClone(save),bag=out.人物.沈青舟.持有
  const entries=targets.map(t=>{
    const before=t.kind==='item'?bag.物品[t.id]:1
    const quantity=t.all?before:t.quantity??1
    const after=before-quantity
    if(t.kind==='item')after?bag.物品[t.id]=after:delete bag.物品[t.id]
    if(t.kind==='npc'){
      const actor=Object.keys(out.人物).find(n=>out.人物[n].人物ID===t.id)
      delete out.人物[actor]
      out.presentNpcIds=out.presentNpcIds.filter(x=>x!==t.id)
    }
    if(t.kind==='equip'){
      delete bag.装备[t.id]
      delete out.人物.沈青舟.战斗配装.装备栏.武器一
    }
    if(t.kind==='beast'){delete bag.灵兽[t.id];delete out.人物.沈青舟.出战配置}
    if(t.kind==='puppet')delete bag.傀儡[t.id]
    return {...t,quantity,before,after,label:labels[t.kind]||v.物品库[t.id].名称}
  })
  const unbind=entries.flatMap(t=>({equip:['卸下武器一'],beast:['解除灵兽出战配置']})[t.kind]??[])
  const planHash=JSON.stringify([meta.candidateId,meta.revision,targets])
  return {save:out,plan:{ok:true,canDelete:true,entries,unbind,planHash,risks:[],blockers:[]}}
}
const planner=core?(await import(pathToFileURL(join(core,'folio-delete.mjs')))).planFolioDelete:fixture
const browser=await chromium.launch({channel:'msedge',headless:true})
const passed=[],errors=[]
const pass=name=>{passed.push(name);console.log('通过',name)}
const shots=process.env.DELETE_SHOTS
try{
  const page=await browser.newPage({viewport:{width:1050,height:860},hasTouch:true,reducedMotion:'reduce'})
  page.setDefaultTimeout(5500)
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.stack?.slice(0,320))})
  page.on('console',m=>{if(['warning','error'].includes(m.type())){errors.push(m.text().slice(0,260));console.log(errors.at(-1))}})
  await page.route('**/*',route=>{
    const u=new URL(route.request().url())
    if(u.origin!=='http://test.local')return route.abort()
    if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><style>#chat{margin:auto;max-width:960px}</style><div id=chat></div><textarea id=send_textarea></textarea>'})
    if(core&&/^\/extension\/cultivation-remake\/(src|lib)\/[\w/.-]+\.mjs$/.test(u.pathname))
      return route.fulfill({path:join(core,'..',u.pathname.split('/').slice(3).join('/')),contentType:'text/javascript'})
    const f=resolve(root,decodeURIComponent(u.pathname.slice(1)))
    if(!f.startsWith(root)||!existsSync(f)){errors.push(f);return route.abort()}
    return route.fulfill({path:f,...(/\.m?js$/.test(f)&&{contentType:'text/javascript'})})
  })
  await page.exposeFunction('plan',planner)
  await page.goto('http://test.local/')
  await page.evaluate(async ({v,ref,fight,useCore})=>{
    const {mountStatus}=await import('/extension/cultivation-remake/ui/status/index.mjs')
    const {stateHash,bindSnapshot,recordChange,recordFolioDelete}=await import('/extension/cultivation-remake/src/snapshot.mjs')
    const flags=window.flags={cid:'合成测试'}
    window.SillyTavern={getContext:()=>({getCurrentChatId:()=>flags.cid})}
    function create(floor,swipe,id,save=v){
      const slot={stat_data:structuredClone(save),remake_meta:{floor,swipe,commitVersion:'r'+floor}}
      slot.remake_meta.statHash=stateHash(slot)
      bindSnapshot(slot.remake_meta,{...ref,candidateId:id,source:'turn',parentCandidateId:null,parentRevision:null},'op'+id)
      return slot
    }
    const make=slot=>({mes:'山中有客。',variables:[slot],swipe_id:0})
    const chat=[make(create(0,0,'old')),make(create(1,0,'A'))]
    chat[1].variables.push(create(1,1,'B'))
    document.querySelector('#chat').innerHTML=chat.map((_,i)=>'<div class="mes" mesid="'+i+'"><div class="mes_text"></div></div>').join('')
    const st=window.st={chat,event_types:{},eventSource:{},isGenerating:()=>!!flags.gen}
    window.current=()=>chat[1].variables[chat[1].swipe_id]
    window.setSlot=(id,battle=false)=>{
      // 未集成删除后端的 R6 强制校验雪谷两名原始人物。单测用同名新 NPC 验回读，
      // 接入后端的对照保留原数据，直接验证固定人物删后不复原。
      if(id==='C'&&!useCore){
        const npc=v.人物.测试散修=structuredClone(v.人物.厉无常)
        npc.人物ID='npc_test'
        npc.姓名='测试散修'
        delete v.人物.厉无常.npc信息.称呼
        v.presentNpcIds.push(npc.人物ID)
      }
      chat[1].swipe_id=0
      chat[1].variables[0]=create(1,0,id,battle?fight:v)
      refresh()
    }
    window.revise=()=>{
      const m=current().remake_meta
      recordChange(m,{...m},{id:'player',kind:'test',paths:[]},{},{})
    }
    window.calls=[]
    async function check(op,args){
      const {slot,chatId,expectedHash,targets,expectedPlanHash}=args
      const meta=slot.remake_meta
      calls.push({op,targets,expectedPlanHash,candidate:meta.candidateId,revision:meta.revision,expectedHash})
      if(slot!==current()||expectedHash!==meta.statHash||chatId!==flags.cid)throw Error('错误目标')
      const {plan:summary,save}=await plan(slot.stat_data,targets,{meta,chatId})
      if(op==='preview'){
        if(flags.defer){
          flags.busy=true
          await new Promise(resolve=>{window.release=()=>{flags.busy=false;flags.defer=false;resolve()}})
        }
        if(flags.block)return {ok:false,canDelete:false,blockers:['未结委托「<药草>」仍需这项交物。']}
        if(flags.badPreview)summary.entries[0].quantity++
        if(flags.fail)throw Error('核对失败')
        return summary
      }
      if(!summary.ok||expectedPlanHash!==summary.planHash||flags.changed)throw Error('删除计划已变化，请重新预览。')
      const next={stat_data:save,remake_meta:{...meta}}
      next.remake_meta.statHash=stateHash(next)
      if(useCore)recordFolioDelete(next.remake_meta,meta,summary,save)
      else recordChange(next.remake_meta,meta,{id:'player',kind:'test',paths:[]},{},{})
      if(flags.saving)await new Promise(resolve=>{window.finish=resolve})
      const result={...summary,hash:next.remake_meta.statHash,slot:next}
      if(flags.noop)return result
      chat[1].variables[meta.swipe]=next
      if(flags.rollback){chat[1].variables[meta.swipe]=slot;throw Error('保存失败，已回滚。')}
      return result
    }
    const controller={isRunning:()=>!!flags.busy,hasPendingDraft:()=>!!flags.draft,recoveryStatus:()=>({readOnly:flags.readonly}),
      previewFolioDelete:a=>check('preview',a),deleteFolio:a=>check('commit',a)}
    window.refresh=mountStatus({st,controller,loadStatic:async()=>{throw Error('不应加载旧档')},bound:()=>true})
  },{v,ref,fight,useCore:!!core})
  const frame=i=>page.frameLocator('[mesid="'+i+'"] iframe'),f=frame(1)
  const align=()=>page.locator('[mesid="1"] iframe').evaluate(el=>el.scrollIntoView({block:'start'}))
  const edit=f.locator('[data-key="edit"]').first(),trash=f.locator('#inspect .trashOpen')
  const dlg=f.locator('#folioDelete'),body=dlg.locator('.deleteBody'),warn=dlg.locator('.error')
  const action=k=>dlg.locator('[data-delete="'+k+'"]')
  const click=k=>action(k).click()
  const tab=k=>dlg.locator('[data-type="'+k+'"]').click()
  const row=name=>dlg.locator('.deleteRow').filter({hasText:name})
  const pick=name=>row(name).locator('[data-pick]').check()
  const next=async()=>{await click('next');await action('commit').waitFor()}
  const set=flags=>page.evaluate(x=>Object.assign(window.flags,x),flags)
  const calls=()=>page.evaluate(()=>calls)
  const commits=async()=>(await calls()).filter(o=>o.op==='commit')
  const shot=async name=>{if(shots)await page.screenshot({path:join(shots,name+'.png')})}
  const open=async()=>{await edit.click();await trash.click();await dlg.waitFor()}
  const width=async(w,h,chat)=>{await page.setViewportSize({width:w,height:h});await page.locator('#chat').evaluate((el,s)=>el.style.maxWidth=s+'px',chat)}
  async function fits(){
    const el=page.locator('[mesid="1"] iframe')
    const rect=await el.boundingBox(),{width,height}=page.viewportSize()
    assert.ok(rect.x>=-1&&rect.y>=-1&&rect.x+rect.width<=width+1&&rect.y+rect.height<=height+1,JSON.stringify(rect))
    const data=await dlg.evaluate(d=>[d,...d.querySelectorAll('nav,header,footer,.deleteBody,.deleteRow,.amount,.deleteName,.tools')].filter(x=>x.offsetWidth&&x.scrollWidth>x.clientWidth+1).map(x=>x.tagName+'.'+x.className))
    assert.deepEqual(data,[])
    assert.ok((await body.boundingBox()).height>70)
  }
  await edit.waitFor()
  assert.equal(await frame(0).locator('[data-key="edit"]:visible:not(:disabled)').count(),0)
  await open()
  await fits()
  await shot('desktop')
  assert.equal(await dlg.locator('.amount:visible').count(),0)
  assert.equal(await action('next').isDisabled(),true)
  assert.equal(await row('天地灵宝').count(),0)
  await tab('npc')
  assert.equal(await row('沈青舟').count(),0)
  assert.equal(await row('白衣客').count(),2)
  await click('select')
  assert.equal(await dlg.locator('[data-pick]:checked').count(),2)
  await click('select')
  assert.ok(await action('next').isDisabled())
  await pick('白衣客（2）')
  await tab('item')
  const search=dlg.locator('[type=search]')
  await search.fill('凝露')
  await click('select')
  assert.equal(await dlg.locator('[data-pick]:checked').count(),2)
  await click('clear')
  assert.ok(await action('next').isDisabled())
  await search.fill('')
  await pick('长生草')
  const qty=row('长生草').locator('[type=number]')
  for(const n of ['0','-2','13','1.5','']){
    await qty.fill(n)
    assert.ok(await action('next').isDisabled(),n)
  }
  await qty.fill('3')
  await row('长生草').locator('[data-all]').check()
  assert.ok(await qty.isDisabled())
  assert.equal(await qty.inputValue(),'12')
  await row('长生草').locator('[data-all]').uncheck()
  assert.equal(await qty.inputValue(),'3')
  pass('历史楼、主角和灵宝保护，跨类清空、筛选全选、数量边界与恢复')
  await row('凝露').last().locator('[data-pick]').check()
  await row('凝露').last().locator('[data-all]').check()
  await tab('equip')
  assert.equal(await row('赤霞玉折扇').count(),2)
  await pick('武器一')
  await tab('puppet')
  await pick('机巧白鹤')
  await tab('beast')
  await pick('苍 & <雪>')
  await tab('npc')
  await pick('白衣客（2）')
  await next()
  await shot('confirm')
  const expected=[{kind:'item',ownerId:'player',id:'材/甲',quantity:3},{kind:'item',ownerId:'player',id:'材/乙',all:true},
    {kind:'equip',ownerId:'player',id:'沈青舟/武器一'},{kind:'puppet',ownerId:'player',id:'乘风'},
    {kind:'beast',ownerId:'player',id:'乘风'},{kind:'npc',id:'npc_enemy_li'}]
  assert.deepEqual((await calls()).at(-1).targets,expected)
  assert.equal(await body.locator('li').count(),6)
  for(const text of ['余 9','卸下武器一','解除灵兽出战配置','旧正文','生死','世界书','不消耗游戏时间'])assert.ok((await body.innerText()).includes(text),text)
  assert.ok(await action('commit').isDisabled())
  await page.keyboard.press('Escape')
  assert.ok(await action('next').evaluate(b=>document.activeElement===b))
  await page.keyboard.press('Escape')
  await dlg.waitFor({state:'detached'})
  assert.ok(await trash.evaluate(b=>document.activeElement===b))
  assert.deepEqual(await commits(),[])
  pass('五类六项同名精确 ID、解绑、风险、两级 Esc 取消与焦点')
  const field=f.locator('#editForm [name=name]')
  await align()
  await field.fill('未保存')
  await trash.click()
  assert.equal(await dlg.count(),0)
  assert.match(await f.locator('#editHelp').innerText(),/保存或撤销/)
  page.once('dialog',d=>d.accept())
  await f.locator('[data-key=reset]').click()
  assert.equal(await field.inputValue(),'沈青舟')
  for(const name of ['busy','gen','draft','readonly','swipe']){
    const update=value=>page.evaluate(({name,value})=>{if(name==='swipe')st.swipeState=value?'swiping':'';else flags[name]=value},{name,value})
    await update(true)
    await f.locator('.trashOpen:disabled').waitFor()
    await update(false)
    await f.locator('.trashOpen:enabled').waitFor()
  }
  pass('编辑草稿保护、生成、运行、待核、只读、切换中禁止进入')
  await width(320,390,204)
  await align()
  await page.evaluate(()=>RemakeTheme.toggle())
  await shot('small-trigger')
  assert.ok(await trash.evaluate(el=>{
    const title=el.parentNode.querySelector('h2').getBoundingClientRect(),rect=el.getBoundingClientRect()
    return title.bottom<=rect.top||title.right<=rect.left
  }))
  await trash.tap()
  await row('长生草').locator('label.pick').tap()
  await fits()
  await shot('small')
  await qty.fill('4')
  await action('next').tap()
  await action('commit').waitFor()
  await fits()
  await shot('small-review')
  assert.ok(await action('commit').isEnabled())
  await width(670,320,500)
  await fits()
  await click('cancel')
  await fits()
  assert.equal(await qty.inputValue(),'4')
  await click('close')
  await dlg.waitFor({state:'detached'})
  await width(1050,860,960)
  assert.deepEqual(await commits(),[])
  pass('模拟触屏、暗色 320×390、聊天 204px、横屏、确认返回保留数量')
  await trash.click()
  await pick('长生草')
  await set({block:true})
  await next()
  assert.ok(await action('commit').isDisabled())
  assert.match(await body.innerText(),/未结委托「<药草>」/)
  await click('cancel')
  await set({block:false,badPreview:true})
  await click('next')
  await warn.waitFor()
  assert.match(await warn.innerText(),/数量不一致/)
  await set({badPreview:false,fail:true})
  await click('next')
  await action('next').waitFor()
  assert.match(await warn.innerText(),/核对失败/)
  await set({fail:false,defer:true})
  await click('next')
  await page.waitForFunction(()=>flags.busy)
  await click('cancel')
  await page.waitForTimeout(500)
  assert.ok(await action('next').isDisabled())
  await page.evaluate(()=>release())
  await dlg.locator('[data-delete=next]:enabled').waitFor()
  assert.equal(await action('commit').count(),0)
  await set({defer:true})
  await click('next')
  await page.waitForFunction(()=>flags.busy)
  // 故意跨过 300ms 的页面防误操作检查，预览自身会持有回合锁。
  await page.waitForTimeout(550)
  await page.evaluate(()=>release())
  await action('commit').waitFor()
  assert.ok(await action('commit').isEnabled())
  assert.deepEqual(await commits(),[])
  pass('委托阻塞、错误数量、失败/取消/慢预览，零提交')
  for(const [flag,reason] of [['changed',/计划已变化/],['rollback',/已回滚/],['noop',/未确认原候选/]]){
    await set({[flag]:true})
    await click('commit')
    await warn.waitFor()
    assert.match(await warn.innerText(),reason)
    assert.ok(await action('commit').isDisabled())
    assert.equal(await page.evaluate(()=>current().stat_data.人物.沈青舟.持有.物品['材/甲']),12)
    await set({[flag]:false})
    await click('cancel')
    await next()
  }
  pass('提交计划变化、模拟回滚、伪成功未落地，均不能重复确认')
  const count=(await commits()).length
  assert.equal(count,3)
  const a=await page.evaluate(()=>current().remake_meta)
  const b=await page.evaluate(()=>{st.chat[1].swipe_id=1;return current().remake_meta})
  assert.equal(a.statHash,b.statHash)
  assert.notEqual(a.candidateId,b.candidateId)
  // 强制保留旧 DOM，不等宿主重绘就点击 A 的确认。
  await action('commit').evaluate(el=>el.click())
  await warn.waitFor()
  assert.match(await warn.innerText(),/候选/)
  assert.ok(await action('commit').isDisabled())
  assert.equal((await commits()).length,count)
  await page.evaluate(()=>refresh())
  await dlg.waitFor({state:'detached'})
  await open()
  await pick('长生草')
  await next()
  assert.equal((await calls()).at(-1).candidate,'B')
  assert.ok(await action('commit').isEnabled())
  await page.evaluate(()=>revise())
  await action('commit').evaluate(el=>el.click())
  await warn.waitFor()
  assert.ok(await action('commit').isDisabled())
  assert.equal((await commits()).length,count)
  await page.evaluate(()=>refresh())
  await dlg.waitFor({state:'detached'})
  await open()
  await pick('长生草')
  await qty.fill('4')
  await next()
  assert.equal((await calls()).at(-1).revision,1)
  await set({saving:true})
  await action('commit').evaluate(el=>{el.click();el.click()})
  await page.waitForFunction(()=>typeof finish==='function')
  assert.ok(await action('cancel').isDisabled())
  await page.keyboard.press('Escape')
  assert.ok(await dlg.isVisible())
  await page.evaluate(()=>finish())
  await dlg.waitFor({state:'detached'})
  await edit.waitFor()
  await f.locator('#notice.showNotice').waitFor()
  assert.match(await f.locator('#notice').innerText(),/已删除 1 项/)
  assert.equal((await commits()).length,count+1)
  assert.equal((await commits()).at(-1).candidate,'B')
  assert.deepEqual(await page.evaluate(()=>st.chat[1].variables.map(x=>[x.remake_meta.revision,x.stat_data.人物.沈青舟.持有.物品['材/甲']])),[[0,12],[2,8]])
  await open()
  assert.match(await row('长生草').innerText(),/× 8/)
  pass('同摘要 A→B、原地同值修订旧窗均失效，重新核对 B、双击只写一笔、A 保留')
  await pick('长生草')
  await next()
  await page.evaluate(()=>{current().remake_meta.statHash='changed'})
  await action('commit').evaluate(el=>el.click())
  await warn.waitFor()
  assert.ok(await action('commit').isDisabled())
  assert.equal((await commits()).length,count+1)
  await page.evaluate(()=>setSlot('fight',true))
  await dlg.waitFor({state:'detached'})
  await f.locator('.landscape').waitFor()
  assert.equal(await edit.count(),0)
  assert.equal(await trash.count(),0)
  pass('过期数值摘要与战斗中禁止删除')
  await page.evaluate(()=>setSlot('C'))
  await open()
  await pick('长生草')
  await qty.fill('3')
  await row('凝露').last().locator('[data-pick]').check()
  await row('凝露').last().locator('[data-all]').check()
  await tab('equip')
  await pick('武器一')
  await tab('puppet')
  await pick('机巧白鹤')
  await tab('beast')
  await pick('苍 & <雪>')
  await tab('npc')
  await pick('白衣客（2）')
  await next()
  await body.locator('.accept input').check()
  await set({saving:false})
  await click('commit')
  await dlg.waitFor({state:'detached'})
  assert.equal((await commits()).length,count+2)
  assert.deepEqual((await commits()).at(-1).targets,core?expected:[...expected.slice(0,-1),{kind:'npc',id:'npc_test'}])
  await open()
  assert.match(await row('长生草').innerText(),/× 9/)
  assert.equal(await row('凝露').count(),1)
  await tab('npc')
  assert.equal(await row('白衣客').count(),1)
  await tab('equip')
  assert.equal(await row('赤霞玉折扇').count(),1)
  assert.match(await row('赤霞玉折扇').innerText(),/未穿戴/)
  for(const k of ['beast','puppet']){await tab(k);assert.equal(await dlg.locator('.deleteRow').count(),0)}
  assert.equal(await page.evaluate(()=>current().stat_data.天地灵宝.标识),'ring')
  pass('五类整批一笔确认、数量/同名剩余、伙伴与人物回读、灵宝未变')
  await click('close')
  await page.keyboard.press('Escape')
  await f.locator('[data-key="group:众生录"]').click()
  await f.locator('[data-key^="choose:"]').first().click()
  await open()
  assert.equal(await dialogTitle(),'删除人物')
  assert.equal(await row('当前查看').count(),1)
  await tab('equip')
  assert.equal(await dialogTitle(),'删除主角装备')
  assert.equal(await row('赤霞玉折扇').count(),1)
  await click('cancel')
  assert.equal((await commits()).length,count+2)
  pass('从 NPC 编辑进入，当前查看标记与资产归主角提示')
  function dialogTitle(){return dlg.locator('#deleteTitle').innerText()}
  const mocked={requests:(await calls()).length,commits:(await commits()).length}
  if(core){
    await controllerSmoke(page,v,data)
    pass('实际控制器 + 模拟宿主，从相同摘要候选切换、回滚到重新核对并保存')
  }
  assert.deepEqual(errors,[])
  console.log(JSON.stringify({planner:planner===fixture?'fixture':'local-planner',groups:passed.length,mocked,
    controller:core?{requests:(await calls()).length,commits:(await commits()).length}:null,errors}))
}finally{
  if(shots&&browser.contexts()[0]?.pages()[0])await browser.contexts()[0].pages()[0].screenshot({path:join(shots,'last.png')}).catch(()=>{})
  await browser.close()
}
