// node extension/check-integration-expanded.mjs [B06 B07 B08 B09]
// 在 Remake 开发目录使用真实浏览器、扩展页面和独立缓存。禁止外部请求或真实玩家数据。
import {chromium} from '../map/node_modules/playwright-core/index.mjs'
import assert from 'node:assert/strict'
import {resolve,sep} from 'node:path'
import {existsSync,readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {openBackup} from './cultivation-remake/src/backup-file.mjs'

const base=resolve(fileURLToPath(new URL('./cultivation-remake',import.meta.url)))
const host=fileURLToPath(new URL('./qa-host/host.mjs',import.meta.url))
const selected=process.argv.slice(2)
for(const id of selected)assert.ok(['B06','B07','B08','B09'].includes(id),'未知用例 '+id)
const enabled=id=>!selected.length||selected.includes(id)
const browser=await chromium.launch({channel:'msedge',headless:true})
const errors=[]
async function device(options={}){
  const context=await browser.newContext({serviceWorkers:'block',reducedMotion:'reduce'})
  context.setDefaultTimeout(8000)
  await context.route('**/*',route=>{
    const url=new URL(route.request().url())
    if(url.origin!=='http://localhost'||route.request().method()!=='GET'){
      errors.push('请求意外离开测试环境')
      return route.abort()
    }
    if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><link rel="stylesheet" href="/style.css"><div id="extensions_settings"></div><main id="chat"></main><form id="send_form"><textarea id="send_textarea"></textarea></form></html>'})
    const file=url.pathname==='/host.mjs'?host:resolve(base,decodeURIComponent(url.pathname.slice(1)))
    if(file!==host&&!file.startsWith(base+sep))return route.abort()
    if(!existsSync(file)&&/\.(webp|png|ico)$/.test(file))return route.fulfill({status:204})
    return route.fulfill({path:file,...(file.endsWith('.mjs')?{contentType:'text/javascript'}:{})})
  })
  const p=await context.newPage()
  p.on('pageerror',e=>errors.push(e.message))
  const panel=p.locator('#remake-control'),body=panel.locator('#content'),notice=panel.locator('[data-notice]')
  const cmd=name=>body.getByRole('button',{name,exact:true}),label=name=>body.getByLabel(name,{exact:true})
  const chat=()=>p.evaluate(()=>qa.disk())
  async function boot(next={}){
    Object.assign(options,next)
    if(p.url()==='about:blank')await p.goto('http://localhost/')
    else await p.reload()
    await p.evaluate(async opts=>(await import('/host.mjs')).mount(opts),options)
  }
  const idle=()=>p.waitForFunction(()=>!qa.controller.isRunning()&&!qa.turn.queue.length&&qa.disk()?.at(-1)?.variables?.[qa.st.chat.at(-1).swipe_id]?.remake_meta?.commitVersion)
  async function run(input,turn){
    if(input!==undefined)await p.fill('#send_textarea',input)
    const sent=await p.inputValue('#send_textarea')
    const before=await p.evaluate(({turn,sent})=>{
      qa.prepare(turn)
      qa.turn.input=sent
      return qa.st.chat.length
    },{turn,sent})
    await p.click('#remake_d_run_btn')
    await idle()
    const rows=await chat()
    assert.equal(rows.length,before+2)
    assert.equal(rows.at(-2).mes,sent)
    return rows
  }
  async function open(key,allowError=false){
    if(!await panel.isVisible()){
      await p.click('#remake_d_control')
      await panel.waitFor()
    }
    const link=panel.locator('[data-page='+key+']')
    if(!await link.isVisible())await panel.locator('#fold-menu').click()
    await link.click()
    await notice.filter({hasNotText:'正在核对'}).waitFor({state:'attached'})
    if(!allowError)assert.equal(await notice.evaluate(el=>el.classList.contains('danger')?el.textContent:''),'')
  }
  async function download(name,confirm=true){
    if(confirm)p.once('dialog',d=>d.accept())
    const save=p.waitForEvent('download')
    await cmd(name).click()
    return readFileSync(await (await save).path())
  }
  async function inspect(buffer){
    const chooser=p.waitForEvent('filechooser')
    await cmd('选择文件校验').click()
    await (await chooser).setFiles({name:'qa.json',mimeType:'application/json',buffer})
    const status=body.locator('.remake-backup [role=status]')
    await status.filter({hasText:/文件检查完成|失败/}).waitFor()
    assert.match(await status.innerText(),/文件检查完成/)
    return body.locator('.backup-report').innerText()
  }
  async function restore(upgrade=false){
    const route=body.locator('[name=remake-backup-route]')
    if(upgrade)await route.selectOption({label:'升级副本至乙版'})
    else if(await route.isVisible())assert.equal(await route.inputValue(),'')
    p.once('dialog',d=>d.accept())
    await cmd('恢复为副本').click()
    await p.waitForFunction(()=>qa.disk()?.length>1&&!qa.controller.isRunning())
    await panel.waitFor({state:'detached'})
    return chat()
  }
  await boot()
  return {p,panel,body,notice,cmd,label,boot,run,idle,chat,open,download,inspect,restore,quit:()=>context.close()}
}

async function backups(){
  const source=await device()
  await source.run('我停一下。')
  await source.p.evaluate(()=>qa.swipe())
  await source.idle()
  await source.run('继续前行。')
  await source.open('lore')
  await source.cmd('另存副本').click()
  await source.label('分类').selectOption('global')
  await source.label('常驻正文').fill('渡口靠岸。')
  await source.cmd('保存条目').click()
  source.p.once('dialog',d=>d.accept())
  await source.cmd('应用到当前候选').click()
  await source.notice.filter({hasText:'已保存'}).waitFor()
  const original=await source.chat()
  assert.equal(original[2].swipe_id,1)
  assert.equal(original[2].variables.length,2)
  await source.open('saves')
  const files={}
  for(const [kind,name] of Object.entries({chat:'导出对话',point:'导出所选分支',offline:'导出离线包'})){
    files[kind]=await source.download(name)
    const opened=await openBackup(files[kind].toString())
    assert.equal(opened.kind,kind)
    assert.deepEqual(opened.issues,[])
  }
  return {source,original,files}
}

const tail=rows=>rows.at(-1).variables[rows.at(-1).swipe_id]
const meta=rows=>tail(rows).remake_meta
function compare(rows,original){
  assert.equal(rows.length,original.length)
  for(const [i,row] of rows.entries()){
    const before=original[i]
    assert.equal(row.mes,before.mes)
    assert.equal(row.swipe_id??0,before.swipe_id??0)
    assert.deepEqual(Object.values(row.variables??{}),Object.values(before.variables??{}))
    if(before.swipes)assert.deepEqual(row.swipes,before.swipes)
  }
  const who=tail(rows).stat_data.人物
  assert.ok(Object.keys(who.沈青舟.持有.装备).length)
  assert.ok(who.韩映雪.npc信息.关系)
  assert.equal(who.沈青舟.本局管理.book.name,'我的世界书')
  assert.match(JSON.stringify(meta(rows).memoryDelta),/脚步/)
}
async function B06({source,original,files}){
  const target=await device({id:'设备乙',empty:true,missing:'package'})
  const {p,open,inspect,restore,chat,cmd,boot,run}=target
  const kept=()=>p.evaluate(async()=>(await qa.shelf.list()).map(m=>m.releaseId))
  const a=meta(original).releaseId
  assert.ok(!(await kept()).includes(a))
  await open('saves')
  for(const bytes of [files.chat,files.point]){
    assert.match(await inspect(bytes),/缺少原版内核或资料/)
    assert.ok(await cmd('恢复为副本').isDisabled())
    assert.equal(await chat(),null)
  }
  assert.match(await inspect(files.offline),/3 个候选/)
  assert.ok(!(await kept()).includes(a))
  compare(await restore(),original)
  await boot()
  assert.ok((await kept()).includes(a))
  compare(await chat(),original)
  const next=await run('补齐后再走。')
  assert.equal(meta(next).releaseId,a)
  assert.equal(meta(next).parentCandidateId,meta(original).candidateId)
  assert.equal(tail(next).stat_data.人物.沈青舟.本局管理.book.name,'我的世界书')
  await boot({id:'全量副本'})
  await open('saves')
  assert.match(await inspect(files.chat),/3 个候选/)
  compare(await restore(),original)
  await boot({id:'分支副本'})
  await open('saves')
  assert.match(await inspect(files.point),/2 个候选/)
  const branch=await restore()
  assert.equal(branch[2].swipe_id,0)
  assert.deepEqual(branch[2].swipes,[original[2].mes])
  assert.equal(branch[2].variables[0].remake_meta.candidateId,original[2].variables[1].remake_meta.candidateId)
  assert.deepEqual(tail(branch).stat_data,tail(original).stat_data)
  await boot()
  assert.equal(meta(await run('分支恢复后再走。')).parentCandidateId,meta(branch).candidateId)
  assert.deepEqual(await source.chat(),original)
  await target.quit()
  console.log('B06 通过。跨浏览器缓存缺件拦截、离线补齐、全量和分支恢复、重启续玩、原件核对。')
}
async function B07({source,original,files}){
  const {p,boot,chat,open,cmd,body,inspect,restore,run}=source
  const [a,b]=await p.evaluate(()=>[qa.a.releaseId,qa.b.releaseId])
  await boot({shell:'2'})
  await open('versions')
  assert.match(await body.innerText(),/插件 2 · 本局第 1 代/)
  await body.getByLabel(/新游戏使用/).selectOption(b)
  await cmd('设为新局默认').click()
  await body.getByText(/已选择新局默认/).waitFor()
  await boot()
  assert.deepEqual(await p.evaluate(()=>[qa.controller.currentRelease().releaseId,qa.controller.releases.defaultId()]),[a,b])
  assert.deepEqual(await chat(),original)
  await boot({id:'默认新局'})
  assert.equal(meta(await run('在新版本出发。')).releaseId,b)
  await boot({id:'旧聊天',missing:'engine'})
  await open('versions',true)
  assert.match(await body.innerText(),/原版不可用/)
  assert.deepEqual(await chat(),original)
  await boot({id:'缺内核副本',empty:true})
  await open('saves')
  assert.match(await inspect(files.offline),/缺少原版内核或资料/)
  assert.ok(await cmd('恢复为副本').isDisabled())
  assert.equal(await chat(),null)
  await boot({id:'换版副本',missing:null})
  await open('saves')
  assert.match(await inspect(files.chat),/3 个候选/)
  await body.locator('[name=remake-backup-route]').selectOption(b)
  p.once('dialog',d=>d.dismiss())
  await cmd('恢复为副本').click()
  await body.getByText(/已取消恢复/).waitFor()
  assert.equal(await chat(),null)
  const updated=await restore(true)
  assert.equal(meta(updated).releaseId,a)
  assert.equal(meta(updated).nextRelease.releaseId,b)
  assert.deepEqual(tail(updated).stat_data,tail(original).stat_data)
  assert.equal(meta(updated).revision,meta(original).revision+1)
  await boot()
  assert.equal(meta(await run('升级后再走。')).releaseId,b)
  await boot({id:'旧聊天',empty:false,generation:2})
  assert.deepEqual(await chat(),original)
  assert.equal(meta(await run('上一代继续。')).releaseId,a)
  const before=await chat()
  await boot({generation:3})
  await open('versions',true)
  assert.match(await body.innerText(),/原版不可用/)
  assert.deepEqual(await chat(),before)
  console.log('B07 通过。模拟外层升级、新局默认、缺内核、取消迁移、换版副本、上一代续玩与越代拦截。')
}
async function B08(){
  const {p,panel,body,notice,cmd,label,open,download,run,chat,quit}=await device()
  const secret='api_key=FIXTURE_DO_NOT_SEND'
  const input='试验者的私有输入。'
  const privateText=/私有输入|重开档案|雪谷测试|旧聊天|沈青舟|脚步|假正则正文|FIXTURE_DO_NOT_SEND|secret-id|fixture\.png/
  const rows=await run(input)
  const count=()=>p.evaluate(()=>[qa.calls.length,qa.briefs.length,qa.analyses.length])
  const preflight=cmd('预览发往模型的内容'),confirm=cmd('确认付费风险并仅分析一次')
  await open('prompts')
  await label('玩家行动').fill('重开档案。')
  await cmd('组装预演').click()
  await body.getByText(/正文简报/).first().waitFor()
  assert.match(await body.innerText(),/变量核验/)
  assert.deepEqual(await count(),[3,1,0])
  async function select(){
    await open('models')
    await body.getByText('分析当前预设',{exact:true}).click()
    await body.getByText('选择已启用项目',{exact:true}).click()
    assert.doesNotMatch(await body.innerText(),/未授权正则/)
    assert.equal(await body.getByLabel(/待分析文字/).count(),1)
    await body.getByLabel(/提示词 · .*开头/).check()
    assert.equal(await label('Agent 模型（①规划③结算）').inputValue(),'test')
  }
  await p.evaluate(text=>{qa.ctx.chatCompletionSettings.prompts[0].content=text},secret)
  await select()
  await preflight.click()
  await notice.filter({hasText:/疑似凭据/}).waitFor()
  assert.equal(await confirm.count(),0)
  for(const mutation of ['preset','profile','character']){
    await p.evaluate(()=>{
      qa.ctx.chatCompletionSettings.prompts[0].content='请用中文'
      qa.analysis.model='deepseek-flash'
    })
    await select()
    await preflight.click()
    // 在宿主变化与下一次定时重绘之间点旧按钮，检验提交本身会再核对目标。
    await confirm.evaluate((btn,change)=>{
      if(change==='preset')qa.ctx.chatCompletionSettings.prompts[0].content='请用中文写下修改'
      if(change==='profile')qa.analysis.model='另一个模型'
      if(change==='character')qa.ctx.characterId=1
      btn.click()
    },mutation)
    if(mutation==='character'){
      await panel.waitFor({state:'detached'})
      await p.evaluate(()=>{qa.ctx.characterId=0})
    }else await notice.filter({hasText:/变化/}).waitFor()
    assert.deepEqual(await count(),[3,1,0])
  }
  await select()
  await preflight.click()
  const expected=JSON.parse(await body.locator('pre').textContent())
  assert.doesNotMatch(JSON.stringify(expected),privateText)
  assert.match(JSON.stringify(expected),/请用中文/)
  assert.deepEqual(await count(),[3,1,0])
  await confirm.click()
  await body.getByText(/仅语言偏好/).waitFor()
  assert.equal(await confirm.count(),0)
  assert.deepEqual(await p.evaluate(()=>qa.analyses),[expected])
  assert.equal(await p.evaluate(()=>qa.ctx.extensionSettings.cultivationRemakePlanD.profileId),'test')
  await open('diagnostics')
  assert.doesNotMatch(await body.innerText(),privateText)
  await open('feedback')
  const preview=cmd('预览完整报告')
  const report=body.locator('pre')
  await label('发生了什么').fill(secret)
  await preview.click()
  await notice.filter({hasText:/凭据/}).waitFor()
  assert.equal(await report.count(),0)
  await label('发生了什么').fill('本次核对。')
  await label('技术摘要').selectOption('0')
  await preview.click()
  const minimal=await report.textContent()
  assert.ok(JSON.parse(minimal).diagnostic)
  assert.doesNotMatch(minimal,privateText)
  await body.locator('summary').first().click()
  await cmd('读取这一范围的可选片段').click()
  await body.getByLabel(/玩家输入/).first().check()
  await preview.click()
  assert.match(await report.textContent(),/私有输入/)
  await body.getByLabel(/已核对完整/).check()
  await body.getByLabel(/同意附带/).check()
  await label('统一遮盖所选片段中的原文').fill('私有输入')
  await cmd('遮盖已选内容').click()
  assert.equal(await cmd('导出已确认的 JSON').count(),0)
  await preview.click()
  const after=await report.textContent()
  assert.match(after,/已遮盖/)
  assert.doesNotMatch(after,privateText)
  assert.equal(await body.getByLabel(/已核对完整/).isChecked(),false)
  await body.getByLabel(/已核对完整/).check()
  await body.getByLabel(/同意附带/).check()
  assert.deepEqual(await download('导出已确认的 JSON',false),Buffer.from(after))
  assert.deepEqual(await chat(),rows)
  assert.deepEqual(await count(),[3,1,1])
  await select()
  await preflight.click()
  await confirm.evaluate(btn=>{qa.failAnalysis=true;btn.click();btn.click()})
  await notice.filter({hasText:/未自动重试/}).waitFor()
  assert.doesNotMatch(await notice.innerText(),privateText)
  assert.deepEqual(await count(),[3,1,2])
  assert.equal(await confirm.count(),0)
  // 已经发出的分析在换页后才失败，错误不得覆盖其他页面的结果。
  await select()
  await preflight.click()
  await confirm.evaluate(btn=>{
    qa.holdAnalysis=Promise.withResolvers()
    qa.pendingClick=btn.onclick()
  })
  assert.deepEqual(await count(),[3,1,3])
  await open('diagnostics')
  await p.evaluate(async()=>{qa.holdAnalysis.resolve();await qa.pendingClick})
  assert.equal(await notice.textContent(),'')
  await quit()
  console.log('B08 通过。预演零请求、预设和连接变更、换角色、未授权正则与假凭据、每次确认最多一请求、失败不重试、反馈遮盖重确认及逐字节校验。')
}
// 商铺 show_items 每次最多 12 项，正好一页。另用战后清单验证跨页选择和搜刮指令读取。
async function pagedLoot(p){
  await p.setViewportSize({width:360,height:760})
  await p.evaluate(async()=>{
    const {兽尸}=await import('/lib/inventory/materials.mjs')
    const {战后遗留}=await import('/lib/inventory/loot.mjs')
    const {renderProseWithBattlePanels}=await import('/src/host-tt.mjs')
    const {refreshOffers}=await import('/ui/prose/present.mjs')
    const save=qa.disk().at(-1).variables[0].stat_data
    const 遗骸=Array.from({length:31},(_,i)=>({数量:1,素材:兽尸('雪狼'+(i+1),{修炼进度:{大境界:'炼气'}})}))
    const loot=战后遗留(save,'沈青舟',{逐轮:[],结局:{遗骸}},'雪谷')
    const root=document.createElement('section')
    document.querySelector('#chat').append(root)
    const battle={type:'battle',title:'雪谷交锋',summary:'已结束',rounds:['一回合'],loot}
    renderProseWithBattlePanels(root,'<panel id="1"/>','测试',0,{1:battle})
    refreshOffers(root,[loot],save)
    qa.loot=loot
  })
  const box=p.locator('#send_textarea'),loot=p.locator('.remake-event[data-event=spoils]')
  await box.fill('收拾行囊。')
  await loot.locator('[data-choice="1"]').check()
  await loot.getByText('下一页').click()
  await loot.locator('[data-choice="31"]').check()
  await loot.getByText('上一页').click()
  assert.ok(await loot.locator('[data-choice="1"]').isChecked())
  assert.equal(await box.inputValue(),'收拾行囊。')
  await loot.locator('.actions .confirm').click()
  assert.match(await box.inputValue(),/^收拾行囊。\n我要搜刮战场，.* 1x1,31x1】$/)
  const summary=await p.evaluate(async()=>{
    const {搜刮指令,搜刮遗留}=await import('/lib/inventory/loot.mjs')
    const text=document.querySelector('#send_textarea').value,panels=[qa.loot]
    const initial=qa.disk().at(-1).variables[0].stat_data
    const {save,背包}=搜刮遗留(initial,'沈青舟',panels,text)
    let replay
    try{搜刮遗留(save,'沈青舟',panels,text)}catch(e){replay=e.message}
    return {parsed:搜刮指令(text,panels),items:背包.明细.map(x=>save.物品库[x.物品ID].名称),replay}
  })
  assert.deepEqual(summary.parsed,{only:false,count:2})
  assert.deepEqual(summary.items,['雪狼1的尸体','雪狼31的尸体'])
  assert.match(summary.replay,/已取走/)
  await loot.getByText('撤回意向').click()
  assert.equal(await box.inputValue(),'收拾行囊。')
  assert.deepEqual(await p.evaluate(()=>[qa.calls.length,qa.briefs.length]),[0,0])
}
async function B09(){
  const {p,run,open,download,restore,inspect,boot,chat,quit}=await device()
  const items=Array.from({length:12},(_,i)=>({form:'杂物',name:'木牌'+(i+1),quantity:4,quote:i+1}))
  const trade=(story,name,args)=>({story:story+'<panel id="1"/>',seconds:0,groups:['物品交易'],panelId:'1',
    steps:[[name,{step:1,...args}]]})
  const original=await run('看看柜台上的木牌。',trade('掌柜取出木牌。','show_items',{items,scene:'万宝阁'}))
  const listing=meta(original).panels[1].data.条目
  assert.equal(listing.length,12)
  const market=p.locator('.remake-event[data-event=market]')
  const box=p.locator('#send_textarea')
  const confirm=market.locator('.actions .confirm')
  const prefix='我先收好地图，按标价购买。'
  const picks=[{action:'获得',ref:listing[0].ref,quantity:2},{action:'获得',ref:listing[11].ref,quantity:4}]
  const intent='我想购买「木牌1」2 份【展示 '+picks[0].ref+'】。\n我想购买「木牌12」4 份【展示 '+picks[1].ref+'】。'
  await open('saves')
  const bytes=await download('导出对话')
  let expected
  for(const mode of ['mixed','plain','cart']){
    await boot({id:mode,empty:true})
    await open('saves')
    await inspect(bytes)
    const seed=await restore()
    assert.deepEqual(tail(seed),tail(original))
    await boot()
    if(mode==='mixed')await p.setViewportSize({width:360,height:760})
    await p.evaluate(()=>qa.paint())
    await market.waitFor()
    // 两种自由输入的模型响应由夹具提供，纯勾选只交 step，金额和清单由游戏解析。
    if(mode==='plain')await box.fill('我先收好地图，按标价买木牌1两份和木牌12四份，一共五十枚灵石。')
    else{
      await box.fill(mode==='mixed'?prefix:'')
      await market.locator('[data-slot="1"]').click()
      await market.locator('[type=number]').fill('2')
      await market.getByRole('button',{name:'选入清单'}).click()
      await market.locator('[data-choice="12"]').check()
      assert.match(await market.locator('summary').first().innerText(),/报价合计 50 灵石/)
      assert.equal(await box.inputValue(),mode==='mixed'?prefix:'')
      await confirm.click()
      const text=mode==='mixed'?prefix+'\n'+intent:intent
      assert.equal(await box.inputValue(),text)
      await market.getByText('撤回意向').click()
      assert.equal(await box.inputValue(),mode==='mixed'?prefix:'')
      await confirm.click()
      await p.evaluate(()=>qa.paint())
      await market.waitFor()
      assert.equal(await box.inputValue(),text)
    }
    assert.deepEqual(await chat(),seed)
    assert.deepEqual(await p.evaluate(()=>[qa.calls.length,qa.briefs.length]),[0,0])
    const args=mode==='cart'?{}:{items:picks,reason:'按标价交割',currency:-50}
    const next=await run(undefined,trade('你付清灵石，收好木牌。','change_assets',args))
    const call=await p.evaluate(()=>qa.calls.find(c=>c.name==='change_assets'))
    assert.ok(call.input)
    if(mode==='cart')assert.deepEqual(call.fields,['step'])
    else assert.ok(call.fields.includes('currency'))
    const save=tail(next).stat_data
    assert.match(JSON.stringify(meta(next).panels[1]),/灵石 -50/)
    const bag=save.人物.沈青舟.持有
    assert.equal(bag.灵石,tail(original).stat_data.人物.沈青舟.持有.灵石-50)
    assert.deepEqual(save.展示已取,Object.fromEntries(picks.map(({ref,quantity})=>[ref,quantity])))
    for(const [name,n] of [['木牌1',2],['木牌12',4]]){
      const id=Object.keys(save.物品库).find(k=>save.物品库[k].名称===name)
      assert.equal(bag.物品[id],n)
    }
    if(expected)assert.deepEqual(bag,expected)
    else expected=bag
    await boot()
    await p.evaluate(()=>qa.paint())
    await market.locator('[data-slot="1"]').click()
    assert.equal(await market.locator('[type=number]').getAttribute('max'),'2')
    assert.equal(await market.locator('[data-choice="12"]').count(),0)
    assert.deepEqual(tail(await chat()).stat_data.人物.沈青舟.持有,bag)
    await p.setViewportSize({width:1280,height:800})
  }
  await pagedLoot(p)
  await quit()
  console.log('B09 通过。逐项勾选与撤回、保留草稿、重开、同档自然语言和整单交割、360px 跨页搜刮，库存和展示余量一致。')
}
try{
  if(enabled('B06')||enabled('B07')){
    const backup=await backups()
    if(enabled('B06'))await B06(backup)
    if(enabled('B07'))await B07(backup)
    await backup.source.quit()
  }
  if(enabled('B08'))await B08()
  if(enabled('B09'))await B09()
  assert.deepEqual(errors,[])
}catch(e){
  console.log(errors)
  for(const p of browser.contexts().flatMap(c=>c.pages())){
    console.log(await p.evaluate(()=>({calls:window.qa?.calls.map(x=>x.name),unplayed:window.qa?.turn.queue?.map(([n])=>n),
      notice:document.querySelector('#remake-control>div')?.shadowRoot?.querySelector('[data-notice]')?.innerText,
      state:window.qa?.controller.recoveryStatus(),bar:document.querySelector('.remake-d-bar')?.innerText?.slice(-260),
      dialog:document.querySelector('#remake-control>div')?.shadowRoot?.querySelector('#content')?.innerText?.slice(-330)})))
  }
  throw e
}finally{await browser.close()}
