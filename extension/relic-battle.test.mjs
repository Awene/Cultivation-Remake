import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { grantRelic } from './cultivation-remake/lib/character/relics.mjs'
import { 读取战斗状态 } from './cultivation-remake/lib/combat/session.mjs'
import { createPlanDTurnSession } from './cultivation-remake/src/slice-session.mjs'

const read = n => JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+n+'.json', import.meta.url),'utf8'))
const data = { rawGraph:read('fanjie_graph'), loreDomains:read('lore_domains'), hanPreset:read('preset_han'), hanLore:read('lore_han'), npcCatalog:read('characters') }
const state = s => s.exportRecoveryDraft().stagedSave
const player = '沈青舟', han = 'npc_fj_04_002'
const skip = id => ({ id, 主要:{类型:'跳过'}, 额外:{类型:'跳过'} })
const attack = 目标 => ({ 类型:'攻击', 目标, 方式:'近身' })
const li = 'npc_enemy_li'
const duel = {battleType:'切磋',participants:[{id:'player',team:1},{id:han,team:2}]}
const party = {...duel,participants:[...duel.participants,{id:li,team:1}]}

const run=(s,name,args)=>{
  const r=s.execPlannerTool(name,args)
  assert.ok(name==='advance_battle'?r.postStatus:r.accepted,r.error)
  return r
}
const stage=(save,playerInput='我立刻隐身，避开攻击。')=>createPlanDTurnSession(data,{previousStat:save,playerInput})
const narrative=/魔戒仅在战外|平然立场仅在战外/
function finish(s,r){
  run(s,'submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:[han]},refs:{characters:[{id:han}],events:[]},
    stopAt:'等待下一轮',beats:[{order:1,panelId:r.panelId,summary:'你仍在场中，交手情况以战报为准。'}]})
  assert.doesNotMatch(s.getGeminiBriefText(),narrative)
  assert.doesNotMatch(s.buildSettlementUserMessage('你仍在场中。'),narrative)
}
function seed(){
  const b=state(createPlanDTurnSession(data))
  b.presentNpcIds=[han,li]
  delete b.人物[player].出战配置
  delete b.人物.厉无常.出战配置
  b.人物[player].资源池.常规状态.push({名称:'中毒',层数:9,效果:{}})
  return b
}
function play(base,kind,draft){
  const b=structuredClone(base)
  if(kind)grantRelic(b,player,kind)
  const s=stage(b)
  run(s,'create_battle',draft)
  assert.equal(s.execPlannerTool('use_relic',{step:1,op:'隐身'}).accepted,false)
  const orders=draft.participants.map(({id})=>id===han?{...skip(han),主要:attack('player')}:skip(id))
  const report=run(s,'advance_battle',{orders})
  assert.equal(report.elapsedSeconds,1)
  const saved=state(s)
  assert.equal(读取战斗状态(saved,player).玩家参战中,true)
  assert.equal(saved.人物[player].资源池.常规状态.find(x=>x.名称==='中毒').层数,8)
  return {saved,report,orders}
}
test('战斗草案和实际交战均无隐身特权，单挑、多人战的点名攻击、时钟、状态及战报与普通档一致',()=>{
  const b=seed()
  for(const draft of [duel,party]){
    const normal=play(b,null,draft)
    for(const kind of ['ring','field']){
      const {saved,report}=play(b,kind,draft)
      assert.deepEqual(report.roundReports,normal.report.roundReports)
      assert.deepEqual(report.postStatus,normal.report.postStatus)
      assert.deepEqual(saved.战况,normal.saved.战况)
      assert.deepEqual(saved.时间,normal.saved.时间)
      assert.deepEqual(saved.人物,normal.saved.人物)
    }
  }
})
test('战中声明隐身不触发退战、暂停或免伤，战后下一回合恢复战外叙事规则',()=>{
  const b=seed()
  for(const kind of ['ring','field']){
    const {saved,orders}=play(b,kind,duel)
    const s=stage(saved)
    assert.doesNotMatch(s.buildPlanningUserMessage(),narrative)
    const before=state(s)
    assert.equal(s.execPlannerTool('use_relic',{step:1,op:'隐身'}).accepted,false)
    assert.deepEqual(state(s),before)
    const r=run(s,'advance_battle',{orders})
    assert.equal(r.elapsedSeconds,1)
    assert.ok(读取战斗状态(state(s),player).玩家参战中)
    finish(s,r)
    const t=stage(state(s),'双方同意停战。')
    run(t,'advance_battle',{event:'停战'})
    assert.equal(state(t).战况,undefined)
    assert.match(stage(state(t),'走进山中。').buildPlanningUserMessage(),narrative)
  }
})
