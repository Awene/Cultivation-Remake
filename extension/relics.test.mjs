import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createPlanDTurnSession,PLAN_D_PLANNER_ACTIONS} from './cultivation-remake/src/slice-session.mjs'
import {inlineCheck} from './cultivation-remake/src/inline-check.mjs'
import {projectFolio} from './cultivation-remake/src/folio.mjs'
import {planTurn} from './cultivation-remake/src/plan-input.mjs'
import {sealBackup,openBackup,boundedStat} from './cultivation-remake/src/backup-file.mjs'
import {decodeStat,encodeStat} from './cultivation-remake/src/save-codec.mjs'
import {grantRelic,heldRelic,equippedRelic,setInvisible,isInvisible,fieldActive,boundByGu,assertRelics} from './cultivation-remake/lib/inventory/relics.mjs'
import {操作} from './cultivation-remake/lib/inventory/tools.mjs'

const read=n=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url)))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const player='沈青舟',npc='韩映雪',han='npc_fj_04_002',ring='天地灵器/ring'
const make=(playerInput='',previousStat,options)=>createPlanDTurnSession(data,{playerInput,previousStat,...options})
const state=s=>s.exportRecoveryDraft().stagedSave
const clone=x=>JSON.parse(JSON.stringify(x))
const use=(s,op,extra={})=>s.execPlannerTool('use_relic',{step:1,op,...extra})
function sessionSave(kind){
  const b=state(make())
  b.presentNpcIds=[han]
  delete b.人物[player].出战配置
  const id=grantRelic(b,player,kind)
  if(kind==='ring')操作(b,b.人物[player],{op:'穿戴',slot:'饰品一',id})
  assertRelics(b)
  return b
}
function plan(summary,panelId,extra={}){
  return {elapsedSeconds:0,scene:{presentNpcIds:[han]},refs:{characters:[{id:han}],events:[]},stopAt:'等待回应',
    beats:[{order:1,summary,...(panelId&&{panelId}),...extra}]}
}
function run(s,name,args){
  const r=s.execPlannerTool(name,args)
  assert.ok(name==='advance_battle'?r.postStatus:r.accepted,r.error)
  return r
}
function commit(s,text){
  s.buildSettlementUserMessage(text)
  const r=s.execSettlementTool('submit_settlement',{verdict:'OK'})
  assert.equal(r.action,'READY_TO_COMMIT',JSON.stringify(r))
  return clone(s.getCommitCandidate()).finalSave
}
const text='我对韩映雪使用问心蛊。'
const command={step:1,op:'施蛊',targetName:npc}
const summary='你向韩映雪施用问心蛊，蛊契已成。'
const submit='submit_plan_handoff'
test('固定回包走工具选组、一次性大失败改判、恢复结算、双候选备份与重读',async()=>{
  const initial=sessionSave('gu'),s=make(text,initial)
  const queue=[['load_tool_groups',{groups:[]}],['use_relic',command],[submit,plan(summary,'1')]]
  const out=await planTurn(s,{route:{source:'deepseek',model:'deepseek-flash'},sideEffectTools:PLAN_D_PLANNER_ACTIONS,
    async hostSendRequest(_id,_messages,_limit,_options,override){
      const [name,args]=queue.shift()
      assert.ok(override.tools.some(t=>t.function.name===name))
      return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,
        tool_calls:[{id:'q'+queue.length,type:'function',function:{name,arguments:JSON.stringify(args)}}]}}]}
    }})
  assert.equal(out.status,'TERMINAL_ACCEPTED',JSON.stringify(out.trace))
  assert.match(s.getGeminiBriefText(),/保留性格和自由意识/)
  assert.match(s.buildSettlementUserMessage(summary),/不可拒绝/)
  const draft=clone(s.exportRecoveryDraft({rawProse:summary}))
  const recovered=make('',initial,{restoredDraft:draft})
  const a=commit(s,summary),b=commit(recovered,summary)
  assert.deepEqual(a.天地灵宝,b.天地灵宝)
  assert.deepEqual(a.人物[player].技艺,b.人物[player].技艺)
  assert.equal(a.人物[player].持有.物品['天地灵器/gu'],undefined)
  assert.ok(boundByGu(a,han))
  assert.ok(projectFolio(decodeStat(a,data)).people.find(x=>x.actor===han).conditions.some(x=>x.name==='问心蛊'))
  assert.ok(heldRelic(initial,player,'gu'))
  const packet=await sealBackup({source:'local',chat:[{mes:summary,is_user:false,is_system:false,swipe_id:1,
    swipes:['未使用',summary],variables:[{stat_data:initial},{stat_data:b}]}]})
  const [v1,v2]=(await openBackup(JSON.stringify(packet))).chat[0].variables
  assert.ok(heldRelic(await boundedStat(v1),player,'gu'))
  for(const schema of [undefined,1]){
    const saved=decodeStat(encodeStat(decodeStat(await boundedStat(v2),data),schema),data,schema)
    assert.ok(boundByGu(saved,han))
    assert.equal(heldRelic(saved,player,'gu'),undefined)
  }
})
test('问心蛊先核对声明、正式目标和在场身份。通用用物与灵宝入口共用终判，重试不重扣',()=>{
  const initial=sessionSave('gu')
  for(const sentence of ['我不对韩映雪使用问心蛊。','我能对韩映雪使用问心蛊吗？','如果我对韩映雪使用问心蛊呢','我对厉无常使用问心蛊。','她说：“我对韩映雪使用问心蛊。”']){
    const s=make(sentence,initial)
    assert.equal(s.execPlannerTool('use_relic',command).accepted,false,sentence)
    assert.ok(heldRelic(state(s),player,'gu'))
  }
  const absent=make(text,{...initial,presentNpcIds:[]})
  assert.equal(absent.execPlannerTool('use_relic',command).accepted,false)
  const s=make(text,initial)
  assert.match(s.execPlannerTool(submit,plan(summary)).error,/use_relic/)
  const args={step:1,targetName:npc,itemId:'天地灵器/gu'}
  const r=run(s,'use_item_or_art',args)
  const verdict=r.result.战外使用.判定
  assert.equal(verdict.改判.原判,'大失败')
  assert.equal(verdict.结果,'成功')
  assert.equal(verdict.成长.理论,1000)
  assert.deepEqual(run(s,'use_item_or_art',args),r)
  assert.equal(use(s,'施蛊',{step:2,targetName:npc}).accepted,false)
  assert.ok(boundByGu(state(s),han))
  run(s,submit,plan(summary,'1'))
  const saved=commit(s,summary)
  const t=make('我命令韩映雪把灯放下。',saved)
  assert.match(t.buildPlanningUserMessage(),/永久听从玩家/)
  assert.equal(t.execPlannerTool(submit,plan('韩映雪拒绝了你的命令。')).accepted,false)
  run(t,submit,plan('韩映雪不悦，仍照令放下灯。'))
  t.buildSettlementUserMessage('韩映雪断然拒绝了你的命令。')
  assert.match(t.storyConflict(),/问心蛊/)
  t.buildSettlementUserMessage('她拒绝了你的命令。')
  assert.match(t.storyConflict(),/问心蛊/)
  t.buildSettlementUserMessage('韩映雪没有失去自己的意识，仍照令放下灯。')
  assert.ok(!t.storyConflict())
  const renamed=clone(saved)
  renamed.人物.甲=renamed.人物[npc]
  delete renamed.人物[npc]
  assert.ok(boundByGu(renamed,renamed.人物.甲.人物ID))
  assert.equal(boundByGu(renamed,'另一个同名者'),false)
})
test('普通同名物不能授权，复制实例或覆写定义拒绝保存，空档不注入工具或规则',()=>{
  const b=sessionSave('ring')
  assert.throws(()=>grantRelic(b,player,'gu'),/重复发放/)
  const fake=clone(b)
  delete fake.天地灵宝
  assert.ok(!equippedRelic(fake,player,'ring'))
  assert.throws(()=>setInvisible(fake,player,true))
  const s=make('我隐身',fake)
  assert.ok(!s.plannerTools.some(t=>t.function.name==='use_relic'))
  assert.ok(!s.buildPlanningUserMessage().includes('隐匿必成'))
  const dupe=clone(b)
  dupe.人物[npc].持有.装备.副本=dupe.人物[player].持有.装备[ring]
  assert.ok(!heldRelic(dupe,player,'ring'))
  assert.throws(()=>encodeStat(dupe,1),/灵宝/)
  const changed=clone(b)
  changed.物品库[ring].名称='仿品'
  assert.throws(()=>decodeStat(changed,data,1),/灵宝/)
})
test('佩戴即隐匿必成，隐身另开，转手后原人可显形，能力不跟随同名物或自动转身',()=>{
  const initial=sessionSave('ring')
  assert.ok(!isInvisible(initial,player))
  for(const [actorName,scene,targetName] of [[player,'隐匿',npc],[npc,'察觉',player]]){
    const r=run(make('',initial),'noncombat_check',{step:1,scene,actorName,targetName}).result.非战斗
    assert.equal(r.胜者,player)
    assert.equal(r.改判.来源,ring)
  }
  const preview=make('我隐匿起来。',initial)
  run(preview,'noncombat_check',{step:1,scene:'隐匿',targetName:npc})
  const html=inlineCheck(preview.getStats().panelsById['1'].data,String)
  assert.match(html,/seal">成功/)
  assert.match(html,/原判失败 → 终判成功/)
  const ordinary=run(make('',initial),'noncombat_check',{step:1,scene:'蛮力',targetName:npc})
  assert.equal(ordinary.result.非战斗.改判,undefined)
  setInvisible(initial,player,true)
  for(const a of [{op:'卸下'},{op:'交给',kind:'装备',npcName:npc}])
    操作(initial,initial.人物[player],{id:ring,...a},[han])
  assertRelics(initial)
  assert.ok(heldRelic(initial,npc,'ring'))
  assert.ok(!isInvisible(initial,npc))
  assert.ok(isInvisible(initial,player))
  assert.ok(projectFolio(initial).people[0].conditions.some(x=>x.name==='魔戒隐身'))
  const read=decodeStat(encodeStat(initial,1),data,1)
  const detect=run(make('',read),'noncombat_check',{step:1,scene:'灵识探查',actorName:npc,targetName:player})
  assert.equal(detect.result.非战斗.胜者,player)
  const retaliation=make('',read).execPlannerTool('noncombat_check',{step:1,scene:'下毒',actorName:npc,targetName:player})
  assert.match(retaliation.error,/隐身者/)
  const s=make('我退出隐身。',read)
  assert.ok(use(s,'显形').accepted)
  assert.ok(!isInvisible(state(s),player))
  assert.equal(use(make('我开启魔戒隐身。',state(s)),'隐身').accepted,false)
})
test('隐身期间按拍控制见闻，正文察觉、反击及记忆泄露均不得写入',()=>{
  const s=make('我开启魔戒隐身。',sessionSave('ring'))
  const a=use(s,'隐身')
  assert.ok(a.accepted,a.error)
  const info='你隐身后在雪地画下一朵花。'
  assert.match(s.execPlannerTool(submit,plan(info,'1',{observableBy:[han,'player']})).error,/直接见闻/)
  run(s,submit,plan(info,'1'))
  assert.deepEqual(s.exportRecoveryDraft().handoffObj.beats[0].observableBy,['player'])
  for(const v of ['发现了你','反击你']){
    s.buildSettlementUserMessage('韩映雪'+v+'。')
    assert.match(s.storyConflict(),/隐身/)
  }
  s.buildSettlementUserMessage(info+'韩映雪没有发现你。')
  assert.ok(!s.storyConflict())
  const ev={type:'秘密',summary:info,knownBy:[han,'player'],participants:['player'],keywords:['隐身']}
  const bad=s.execSettlementTool('submit_settlement',{verdict:'OK',memoryOps:{addEvents:[ev]}})
  assert.match(JSON.stringify(bad.errors),/隐身者的行动/)
  assert.ok(isInvisible(commit(s,info),player))
})
const duel={battleType:'切磋',participants:[{id:'player',team:1},{id:han,team:2}]}
const skip=id=>({id,主要:{类型:'跳过'},额外:{类型:'跳过'}})
function start(b){
  const s=make('切磋一轮。',b)
  run(s,'create_battle',duel)
  run(s,'advance_battle',{orders:[skip('player'),skip(han)]})
  return state(s)
}
test('战中通过玩家声明直接脱战，草案也不会再开战，时钟不多走一秒',()=>{
  const b=sessionSave('ring')
  const draft=make('我开启魔戒隐身',b)
  run(draft,'create_battle',duel)
  assert.ok(use(draft,'隐身').accepted)
  assert.equal(draft.execPlannerTool('advance_battle',{}).accepted,false)
  const battle=start(b)
  const s=make('我开启魔戒隐身',battle)
  const a=use(s,'隐身')
  assert.equal(a.result.战外使用.灵宝.脱战,'战斗结束')
  assert.deepEqual(a,use(s,'隐身'))
  run(s,submit,plan('你开启魔戒隐身，立即脱战。','1'))
  const x=commit(s,'你隐身离开。')
  assert.deepEqual(x.时间,battle.时间)
  assert.equal(x.战况,undefined)
  assert.ok(isInvisible(x,player))
})
test('平然立场仅剧情生效。战时暂停，无额外属性，停战后恢复至玩家主动关闭',()=>{
  const b=sessionSave('field'),s=make('我开启平然立场。',b)
  assert.ok(use(s,'开启平然立场').accepted)
  run(s,submit,plan('你开启平然立场。','1'))
  assert.match(s.getGeminiBriefText(),/不主动讨好/)
  const on=commit(s,'你开启平然立场。')
  assert.deepEqual(on.人物[player].属性,b.人物[player].属性)
  assert.ok(fieldActive(on,player))
  const battle=start(on)
  assert.ok(!fieldActive(battle,player))
  assert.match(projectFolio(battle).people[0].conditions.find(x=>x.name==='平然立场').text,/暂停/)
  const t=make('我开启平然立场。',battle)
  assert.ok(!t.buildPlanningUserMessage().includes('不主动讨好'))
  assert.equal(use(t,'开启平然立场').accepted,false)
  run(t,'advance_battle',{event:'停战'})
  assert.ok(fieldActive(state(t),player))
  const u=make('我关闭平然立场。',state(t))
  assert.ok(use(u,'关闭平然立场').accepted)
  assert.ok(!fieldActive(state(u),player))
})

test('中蛊者保有自主性，明确点名停手时不会被托管或模型改成攻击',()=>{
  const s=make('我对韩映雪使用问心蛊，命令韩映雪停手。',start(sessionSave('gu')))
  run(s,'use_relic',command)
  const orders=[skip('player'),{id:han,主要:{类型:'攻击',目标:'player',方式:'近身'}}]
  const invalid=s.execPlannerTool('advance_battle',{orders,rounds:2})
  assert.match(invalid.error,/奉命停手/)
  const r=run(s,'advance_battle',{orders})
  assert.match(r.roundReports[0],/主要. 韩映雪：跳过/)
  assert.match(r.roundReports[0],/额外. 韩映雪：跳过/)
})

test('同楼开启与退出按声明顺序执行，显形后的动作恢复正常见闻范围',()=>{
  const s=make('我进入隐身。走过松林后，我取消隐身。',sessionSave('ring'))
  assert.equal(use(s,'显形').accepted,false)
  assert.ok(use(s,'隐身').accepted)
  assert.ok(use(s,'显形',{step:2}).accepted)
  const p=plan('你隐身走过松林。','1')
  p.beats.push({order:2,panelId:'2',summary:'你在韩映雪面前显形。',observableBy:['player',han]})
  run(s,submit,p)
  const draft=s.exportRecoveryDraft()
  assert.deepEqual(draft.handoffObj.beats.map(x=>x.observableBy),[['player'],['player',han]])
  assert.ok(!isInvisible(commit(s,'你走过松林，显形后韩映雪看见了你。'),player))
})
