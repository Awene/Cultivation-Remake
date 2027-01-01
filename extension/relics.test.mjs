import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createPlanDTurnSession,PLAN_D_PLANNER_ACTIONS} from './cultivation-remake/src/slice-session.mjs'
import {inlineCheck} from './cultivation-remake/src/inline-check.mjs'
import {projectFolio} from './cultivation-remake/src/folio.mjs'
import {planTurn} from './cultivation-remake/src/plan-input.mjs'
import {sealBackup,openBackup,boundedStat} from './cultivation-remake/src/backup-file.mjs'
import {decodeStat,encodeStat} from './cultivation-remake/src/save-codec.mjs'
import {grantRelic,hasRelic,boundByGu,assertRelics} from './cultivation-remake/lib/character/relics.mjs'

const read=n=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url)))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const player='沈青舟',npc='韩映雪',han='npc_fj_04_002'
const make=(playerInput='',previousStat,options)=>createPlanDTurnSession(data,{playerInput,previousStat,...options})
const state=s=>s.exportRecoveryDraft().stagedSave
const clone=x=>JSON.parse(JSON.stringify(x))
const use=(s,op,extra={})=>s.execPlannerTool('use_relic',{step:1,op,...extra})
function sessionSave(kind){
  const b=state(make())
  b.presentNpcIds=[han]
  delete b.人物[player].出战配置
  if(kind)grantRelic(b,player,kind)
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
test('固定回包走工具选组、一次性直接结契、恢复结算、双候选备份与重读',async()=>{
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
  assert.equal(initial.天地灵宝.受蛊人,undefined)
  assert.deepEqual(a.人物[player].技艺,initial.人物[player].技艺)
  assert.deepEqual(a.人物[player].持有,initial.人物[player].持有)
  const packet=await sealBackup({source:'local',chat:[{mes:summary,is_user:false,is_system:false,swipe_id:1,
    swipes:['未使用',summary],variables:[{stat_data:initial},{stat_data:b}]}]})
  const [v1,v2]=(await openBackup(JSON.stringify(packet))).chat[0].variables
  assert.equal((await boundedStat(v1)).天地灵宝.受蛊人,undefined)
  for(const schema of [undefined,1]){
    const saved=decodeStat(encodeStat(decodeStat(await boundedStat(v2),data),schema),data,schema)
    assert.ok(boundByGu(saved,han))
    assert.ok(!make('再次使用问心蛊',saved).plannerTools.some(t=>t.function.name==='use_relic'))
  }
})
test('问心蛊先核对声明、正式目标和在场身份。不通过物品和医术判定，重试不重复结契',()=>{
  const initial=sessionSave('gu')
  for(const sentence of ['我不对韩映雪使用问心蛊。','我能对韩映雪使用问心蛊吗？','如果我对韩映雪使用问心蛊呢','我对厉无常使用问心蛊。','她说：“我对韩映雪使用问心蛊。”']){
    const s=make(sentence,initial)
    assert.equal(s.execPlannerTool('use_relic',command).accepted,false,sentence)
    assert.equal(state(s).天地灵宝.受蛊人,undefined)
  }
  const absent=make(text,{...initial,presentNpcIds:[]})
  assert.equal(absent.execPlannerTool('use_relic',command).accepted,false)
  const s=make(text,initial)
  assert.match(s.execPlannerTool(submit,plan(summary)).error,/use_relic/)
  const args={step:1,targetName:npc,itemId:'天地灵器/gu'}
  assert.equal(s.execPlannerTool('use_item_or_art',args).accepted,false)
  const r=run(s,'use_relic',command)
  assert.equal(r.result.战外使用.判定,undefined)
  assert.equal(r.result.战外使用.灵宝.对象ID,han)
  assert.deepEqual(run(s,'use_relic',command),r)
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

test('开局仅授予主角一项能力，不改行囊、配装或定义库。普通同名物、旧标识、额外开关和伪造目标均不授权',()=>{
  const b=sessionSave()
  for(const id of ['ring','gu','furnace','field']){
    const x=clone(b)
    grantRelic(x,player,id)
    assert.ok(hasRelic(x,player,id))
    assert.ok(!hasRelic(x,npc,id))
    assert.throws(()=>grantRelic(x,player,'gu'),/重复授予/)
    assert.throws(()=>encodeStat({...x,天地灵宝:{...x.天地灵宝,开启者:['player']}},1),/灵宝/)
    assert.throws(()=>decodeStat({...x,天地灵宝:{...x.天地灵宝,受蛊人:'未知'}},data,1),/灵宝/)
    delete x.天地灵宝
    assert.deepEqual(x,b)
  }
  assert.throws(()=>make('我尝试隐身。',{...b,天地灵宝:{ring:{来源:'官方开局',规则:1,实例:'天地灵器/ring'}}}),/天地灵宝/)
  assert.throws(()=>grantRelic(b,npc,'ring'),/主角/)
  assert.throws(()=>grantRelic(b,player,'mirror'),/官方/)
  b.物品库['物品/仿品']={类型:'杂物',名称:'魔戒',描述:'一枚金戒。'}
  b.人物[player].持有.物品['物品/仿品']=1
  const s=make('我宣布隐身。',b)
  assert.ok(!s.plannerTools.some(t=>t.function.name==='use_relic'))
  assert.ok(!s.buildPlanningUserMessage().includes('隐匿判定必成'))
  assert.equal(run(s,'noncombat_check',{step:1,scene:'隐匿',targetName:npc}).result.非战斗.改判,undefined)
})
test('魔戒永久作用于主角隐匿及其反向对抗，原判、终判与楼层一致',()=>{
  const initial=sessionSave('ring')
  for(const [actorName,scene,targetName] of [[player,'隐匿',npc],[npc,'察觉',player]]){
    const r=run(make('',initial),'noncombat_check',{step:1,scene,actorName,targetName}).result.非战斗
    assert.equal(r.胜者,player)
    assert.equal(r.改判.来源,'ring')
  }
  const preview=make('我隐匿起来。',initial)
  run(preview,'noncombat_check',{step:1,scene:'隐匿',targetName:npc})
  const html=inlineCheck(preview.getStats().panelsById['1'].data,String)
  assert.match(html,/seal">成功/)
  assert.match(html,/原判失败 → 终判成功/)
  const staticCheck=run(make('',initial),'noncombat_check',{step:1,scene:'隐匿',realm:'大乘',stage:'后期',difficulty:'极难'})
  assert.equal(staticCheck.result.非战斗.结果,'成功')
})
test('隐身描述不提高潜行、敛息、下毒、盗取等成功率，也不屏蔽探查或反制',()=>{
  const ordinary=sessionSave(),magic=clone(ordinary)
  grantRelic(magic,player,'ring')
  for(const scene of ['潜行','敛息','反追踪','下毒','盗取','蛮力','灵识探查','追踪','洞察','搜魂','威慑','识破','察觉']){
    for(const [actorName,targetName] of [[player,npc],[npc,player]]){
      if(scene==='察觉'&&targetName===player)continue
      const input=scene==='盗取'&&actorName===player?'我借魔戒隐身，偷取韩映雪的荷包。':'我借魔戒隐身。'
      const check=x=>run(make(input,x),'noncombat_check',{step:1,scene,actorName,targetName}).result.非战斗
      assert.deepEqual(check(magic),check(ordinary),scene+actorName)
    }
  }
})
test('战外魔戒隐身只走剧情，平然自动生效。不增加开关工具、见闻覆盖或存档开关',()=>{
  for(const [kind,op,line] of [['ring','隐身',/魔戒仅在战外/],['field','开启平然立场',/平然立场仅在战外/]]){
    const b=sessionSave(kind),s=make('我'+op+'走进村中。',b)
    assert.ok(!s.plannerTools.some(t=>t.function.name==='use_relic'))
    assert.equal(use(s,op).accepted,false)
    assert.match(s.buildPlanningUserMessage(),line)
    run(s,submit,plan('你走进村中。'))
    assert.equal(s.exportRecoveryDraft().handoffObj.beats[0].observableBy,undefined)
    assert.match(s.getGeminiBriefText(),line)
    assert.match(s.buildSettlementUserMessage('你走进村中。'),line)
    const saved=commit(s,'你走进村中。')
    assert.deepEqual(saved.天地灵宝,b.天地灵宝)
    assert.deepEqual(saved.人物[player].属性,b.人物[player].属性)
    assert.match(make('我与村民说话。',saved).buildPlanningUserMessage(),line)
  }
})
const duel={battleType:'切磋',participants:[{id:'player',team:1},{id:han,team:2}]}
const skip=id=>({id,主要:{类型:'跳过'},额外:{类型:'跳过'}})
function start(b){
  const s=make('切磋一轮。',b)
  run(s,'create_battle',duel)
  run(s,'advance_battle',{orders:[skip('player'),skip(han)]})
  return state(s)
}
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
