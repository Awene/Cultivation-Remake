import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { grantRelic, setInvisible, isInvisible, assertRelics } from './cultivation-remake/lib/inventory/relics.mjs'
import { 操作 } from './cultivation-remake/lib/inventory/tools.mjs'
import { 隐身脱战, 结算战斗, 读取战斗状态 } from './cultivation-remake/lib/combat/session.mjs'
import { createPlanDTurnSession } from './cultivation-remake/src/slice-session.mjs'

const read = n => JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+n+'.json', import.meta.url),'utf8'))
const data = { rawGraph:read('fanjie_graph'), loreDomains:read('lore_domains'), hanPreset:read('preset_han'), hanLore:read('lore_han'), npcCatalog:read('characters') }
const state = s => s.exportRecoveryDraft().stagedSave
const player = '沈青舟', foe = '韩映雪', han = 'npc_fj_04_002'
const skip = id => ({ id, 主要:{类型:'跳过'}, 额外:{类型:'跳过'} })
const attack = 目标 => ({ 类型:'攻击', 目标, 方式:'近身' })
const li = 'npc_enemy_li'
const duel = {battleType:'切磋',participants:[{id:'player',team:1},{id:han,team:2}]}
const party = {...duel,participants:[...duel.participants,{id:li,team:1}]}
function start({group=false,pet=false}={}) {
  const save = state(createPlanDTurnSession(data))
  save.presentNpcIds = group ? [han,li] : [han]
  if (!pet) delete save.人物[player].出战配置
  if (group) delete save.人物.厉无常.出战配置
  const id = grantRelic(save,player,'ring')
  操作(save,save.人物[player],{op:'穿戴',slot:'饰品一',id},[])
  const s = createPlanDTurnSession(data,{previousStat:save})
  const result = s.execPlannerTool('create_battle',group ? party : duel)
  assert.ok(result.accepted, result.error)
  return s
}
function battle(opts) {
  const s = start(opts)
  const orders = (opts?.group ? party : duel).participants.map(({id})=>skip(id))
  const r = s.execPlannerTool('advance_battle',{orders})
  assert.equal(r.elapsedSeconds, 1, r.error)
  return state(s)
}

test('仅佩戴可参战，声明隐身时零耗时脱战，不执行追击或再次结算',()=>{
  const save = battle(), before = structuredClone(save)
  assert.throws(()=>隐身脱战(save,player),/隐身/)
  assert.deepEqual(save,before)
  setInvisible(save,player,true)
  assert.throws(()=>结算战斗(save,{[foe]:{主要:attack(player)}}),/隐身/)
  const r = 隐身脱战(save,player), [step] = r.逐轮
  assert.equal(r.耗时秒,0)
  assert.equal(step.轮后[player].离场,'脱战')
  assert.deepEqual(step.顺序,[])
  assert.ok(step.战报.every(e=>!['逃跑','命中','伤害','周期'].includes(e.事件)))
  assert.equal(r.结局.胜方,before.战况.参战[foe].阵营)
  assert.equal(save.战况,undefined)
  assert.deepEqual(save.时间,before.时间)
  assert.equal(isInvisible(save,player),true)
  assert.equal(隐身脱战(save,player),undefined)
  assertRelics(save)
})

test('隐身者卸下戒指仍不能重新参战，主动显形后可以开战',()=>{
  const save = battle()
  setInvisible(save,player,true)
  隐身脱战(save,player)
  操作(save,save.人物[player],{op:'卸下',id:save.天地灵宝.ring.实例},[])
  const open = () => createPlanDTurnSession(data,{previousStat:save}).execPlannerTool('create_battle',duel)
  assert.match(open().error,/隐身/)
  assert.throws(()=>结算战斗(save,{},{开战:{类型:'切磋',参战:{[player]:{阵营:1},[foe]:{阵营:2}}}}),/隐身/)
  setInvisible(save,player,false)
  assert.ok(open().accepted)
})

test('多人战仅隐身者离场并收回随行，余队续战不可再点名，旁观时照常结毒伤',()=>{
  const save = battle({group:true,pet:true})
  const n = save.战况.已过轮数, pet = save.战况.参战[player].当前出战
  const loss = save.人物[player].资源池.气血损失
  save.功法库.守山阵 = {名称:'守山阵',描述:'借山势化解冲击。',类型:'阵法',五行:'土',大境界:'炼气',品质:'凡',
    基础数值:{灵气容量:20,坚韧度:4},特殊效果:[{触发:'运转时',修正:'减免',数值:'+3'}]}
  save.人物[player].持有.功法.push('守山阵')
  save.战况.阵法 = {山门:{功法:'守山阵',阵营:'队伍1',维持者:[player],已结阵:true,灵气:20}}
  save.人物[player].资源池.战斗状态.push({名称:'眩晕',层数:1,效果:{}})
  save.人物[player].资源池.常规状态.push({名称:'中毒',层数:9,效果:{}})
  setInvisible(save,player,true)
  const r = 隐身脱战(save,player)
  assert.equal(r.结局,undefined)
  assert.equal(save.战况.已过轮数,n)
  assert.equal(save.战况.参战[pet].离场,'收回')
  assert.equal(save.战况.阵法?.山门,undefined)
  assert.deepEqual(save.人物[player].资源池.战斗状态,[])
  assert.equal(save.人物[player].资源池.气血损失,loss)
  assert.deepEqual(读取战斗状态(save,player),{战斗进行中:true,玩家参战中:false})
  const s = createPlanDTurnSession(data,{previousStat:save})
  const bad = s.execPlannerTool('advance_battle',{orders:[{...skip(han),主要:attack('player')},skip(li)]})
  assert.equal(bad.accepted,false)
  assert.equal(state(s).战况.已过轮数,n)
  const next = s.execPlannerTool('advance_battle',{orders:[skip(han),skip(li)]})
  assert.equal(next.elapsedSeconds,1,next.error)
  const pool = state(s).人物[player].资源池
  assert.equal(pool.气血损失,loss+9)
  assert.equal(pool.常规状态.find(x=>x.名称==='中毒').层数,8)
  const max = r.逐轮[0].轮后[player].气血上限
  assert.ok(next.roundReports[0].includes(player+'(气血'+(max-pool.气血损失)+'/'+max+'·脱战·中毒)'))
  assert.ok(isInvisible(state(s),player))
})

test('战中转交魔戒只认正式身份，同一轮多次转交按实时持有者核验',()=>{
  const save = battle({group:true}), id = save.天地灵宝.ring.实例
  const transfer = (from,to)=>({[from]:{额外:{类型:'传递',目标:to,装备:id}}})
  const invalid = structuredClone(save)
  delete invalid.人物[foe].人物ID
  assert.throws(()=>结算战斗(invalid,transfer(player,foe)),/灵宝转交/)
  assert.equal(invalid.天地灵宝.ring.持有人,'player')
  const [first,second,last] = 结算战斗(save).顺序
  const before = first===player ? save : 结算战斗(save,transfer(player,first)).存档
  const res = 结算战斗(before,{...transfer(first,second),...transfer(second,last)})
  assert.equal(res.战报.filter(e=>e.事件==='传递').length,2)
  assert.equal(res.存档.天地灵宝.ring.持有人,last===player?'player':save.人物[last].人物ID)
  assertRelics(res.存档)
})
