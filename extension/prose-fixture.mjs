// 用真实工具的候选回执串起离线浏览器与 Node 回归。无需安装 TT 或访问聊天。
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createPlanDTurnSession} from './cultivation-remake/src/slice-session.mjs'
import {执行生产} from './cultivation-remake/lib/crafting/tools.mjs'

const read=k=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+k+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
export const session=previousStat=>createPlanDTurnSession(data,{previousStat,playerInput:'按这批材料炼制'})
const state=s=>s.exportRecoveryDraft().stagedSave
function send(s,name,args){
  const r=s.execPlannerTool(name,args)
  assert.ok(name==='advance_battle'?r.panelId:r.accepted,r.error)
  return r
}
export function samples(){
  const who='沈青舟',shop={step:1,form:'丹药',realm:'筑基',quality:'玄',keywords:['回血']}
  const {save,生产}=执行生产(state(session()),who,'generate_recipe',shop)
  const bag=save.人物[who].持有
  for(const id of 生产.材料)bag.物品[id]=100
  save.物品库.炉={名称:'试算器具',类型:'工具',子类:'器具',描述:'',大境界:'筑基',品质:'天',生产特长:'炼丹',生产词条:['增产','精工']}
  bag.物品.炉=1
  const s=session(save)
  const made=send(s,'craft_item',{step:1,form:'丹药',materialIds:生产.材料,keywords:['回血'],quantity:10})
  send(s,'craft_batch',{step:2,recipeId:made.result.生产.配方ID,quantity:3})
  send(s,'process_material',{step:3,materialId:生产.材料[0],name:'淬火精钢',element:'金'})
  const beats=['研制','按方复刻','加工'].map((summary,i)=>({order:i+1,summary,panelId:String(i+1)}))
  send(s,'submit_plan_handoff',{elapsedSeconds:0,scene:{},stopAt:'收炉',beats})
  s.buildSettlementUserMessage('收起丹药。')
  assert.ok(s.execSettlementTool('submit_settlement',{verdict:'OK'}).accepted)
  const {panels,finalSave}=s.getCommitCandidate()
  const next=session(finalSave)
  send(next,'encounter_beast',{step:1,beast:'雪团',species:'青丘狐',realm:'炼气',stage:'前期',quality:'凡'})
  send(next,'evolve_companion',{step:2,kind:'灵兽',target:'乘风',quality:'天'})
  send(next,'noncombat_check',{step:3,scene:'辨识妖兽',targetName:'雪团'})
  const other=next.getStats().panelsById
  assert.ok(other[3].sighting?.record)
  const companion=session()
  send(companion,'evolve_companion',{step:1,kind:'傀儡',npcName:'厉无常',target:'藏雪',quality:'天'})
  send(companion,'teach_beast',{step:2,beast:'乘风',artId:'沈青舟/心法',slot:1})
  const {1:puppet,2:teaching}=companion.getStats().panelsById
  const pack=session()
  const wolves=Array.from('甲乙丙丁戊己庚辛壬癸',suffix=>'妖狼'+suffix)
  for(const [i,beast] of wolves.entries()){
    send(pack,'encounter_beast',{step:i+1,beast,species:'妖狼',realm:'筑基',stage:'前期',quality:'玄'})
  }
  const herd=Object.values(pack.getStats().panelsById).filter(p=>p.sighting)
  const packWild=state(pack).野生灵兽
  const participants=[{id:'player',team:1},...wolves.map(name=>({id:'unit:'+name,team:2}))]
  send(pack,'create_battle',{battleType:'死斗',participants})
  const {panelId}=send(pack,'advance_battle',{})
  const ambush=pack.getStats().panelsById[panelId]
  const encounterSave=state(next)
  const wild={地点:encounterSave.地点,野生灵兽:{...packWild,...encounterSave.野生灵兽}}
  const meal=session(save)
  send(meal,'feed_beast',{step:1,beast:'乘风',materialId:生产.材料[0]})
  const feed=meal.getStats().panelsById[1]
  const ore=生产.材料[0]
  save.物品库.锤={...save.物品库.炉,生产特长:'炼器'}
  bag.物品.锤=1
  save.人物[who].技艺.生产类.炼器=1000000
  save.物品库.旧剑={类型:'武器',子类:'刀剑',名称:'赤饮剑',描述:'剑身隐现火纹。',攻击动作:{近身:'斩击'},大境界:'筑基',品质:'玄',
    五行精华:{金:0,木:0,水:0,火:150,土:0},触发效果:[{触发:'造成气血伤害后',吸血:'14.6%'}]}
  bag.装备.甲剑={物品ID:'旧剑',完整度:38}
  Object.assign(save.物品库[ore],{大境界:'金丹',品质:'地',五行精华:{金:0,木:0,水:100,火:0,土:0}})
  const smith=session(save)
  send(smith,'evolve_equipment',{step:1,equipmentId:'甲剑',operations:['升阶','升品','重塑','重铸','改形','修复'],
    keywords:['冰冻'],name:'凝霜剑',materialIds:[ore]})
  const forge=smith.getStats().panelsById[1]
  const ids=['player','npc_enemy_li']
  const orders=ids.map(id=>({id,主要:{类型:'跳过'},额外:{类型:'跳过'}}))
  const duel=session()
  send(duel,'create_battle',{battleType:'死斗',participants:ids.map((id,i)=>({id,team:i+1}))})
  assert.equal(duel.execPlannerTool('advance_battle',{orders}).ended,false)
  const interrupted=state(duel)
  interrupted.presentNpcIds=ids.slice(1)
  interrupted.战况.环境伤害=[{名称:'落雷',大境界:'大乘',目标:['厉无常']}]
  const end=session(interrupted)
  assert.equal(end.execPlannerTool('advance_battle',{orders}).elapsedSeconds,1)
  const battle=end.getStats().panelsById[1]
  assert.ok(battle.loot)
  const training=session()
  send(training,'create_battle',{battleType:'切磋',participants:ids.map((id,i)=>({id,team:i+1}))})
  const practice=training.execPlannerTool('advance_battle',{orders,rounds:3})
  assert.equal(practice.roundsSettled,3,practice.error)
  const war=session()
  const list=['player','npc_fj_04_002']
  send(war,'create_battle',{battleType:'死斗',participants:list.map((id,i)=>({id,team:i+1}))})
  const r=send(war,'advance_battle',{orders:list.map((id,i)=>({...orders[i],id}))})
  const injured=state(war),han=injured.人物.韩映雪
  injured.战况.参战.韩映雪.战斗意愿='惜命'
  han.资源池.战斗状态.push({名称:'致残',层数:3,效果:{}})
  han.属性.机敏=5
  han.资源池.气血损失=Math.round(r.postStatus.韩映雪.maxHp/2)
  const plea=session(injured)
  send(plea,'advance_battle',{})
  const parley=plea.getStats().panelsById[1]
  assert.equal(parley.replay.pending?.求饶者,'韩映雪')
  const accept=session(state(plea))
  send(accept,'advance_battle',{event:'接受求饶'})
  const mercy=accept.getStats().panelsById[1]
  return {panels,forge,feed,teaching,puppet,herd,ambush,wild,parley,mercy,known:other[3],encounter:other[1],evolution:other[2],battle,practice:training.getStats().panelsById[1],place:state(end).地点}
}
