import test from 'node:test'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createPlanDTurnSession,PLAN_D_PLANNER_TOOLS,PLAN_D_SETTLEMENT_TOOLS} from './cultivation-remake/src/slice-session.mjs'

const read=n=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const han='npc_fj_04_002',enemy='npc_enemy_li',who='沈青舟',girl='韩映雪'
const session=(options={})=>createPlanDTurnSession(data,options)
const state=s=>s.exportRecoveryDraft().stagedSave
const copy=x=>JSON.parse(JSON.stringify(x))
const final=s=>copy(s.getCommitCandidate().finalSave)
function accept(r) {
  assert.equal(r.accepted,true,r.error??JSON.stringify(r.errors))
  return r
}
function plan(s,ids=[],count=0) {
  return s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,
    scene:{presentNpcIds:[han,enemy,...ids]},refs:{characters:[han,enemy,...ids].map(id=>({id,fields:[]}))},
    beats:Array.from({length:count||1},(_,i)=>({order:i+1,summary:'按事件顺序确认结果',...(count && {panelId:String(i+1)})})),
    stopAt:'等候回应'})
}
function check(s,proposal={}) {
  return s.execSettlementTool('submit_settlement',{verdict:'OK',...proposal})
}
function commit(s,ids=[],count=0,quote='你在原地等候。') {
  accept(plan(s,ids,count))
  s.buildSettlementUserMessage(quote)
  accept(check(s,{appearanceReviews:ids.map(id=>({id,quote}))}))
  return final(s)
}
const gear=who+'/武器一',spirit='凝霜'
const bind={step:1,npcName:spirit,op:'绑定',equipmentId:gear}
const toggle=(s,op,step=1)=>s.execPlannerTool('set_artifact_spirit',{step,npcName:spirit,op})
const prepareSpirit=s=>accept(s.execPlannerTool('prepare_character',{create:{姓名:spirit,L:1,种族:'物化生灵',原身:'器灵',生平:[]}})).result.id
const evolve={step:1,kind:'灵兽',target:'乘风',quality:'天'}
const transform={step:1,target:'乘风',name:'云微'}
const battle=(s,id)=>s.execPlannerTool('create_battle',{battleType:'切磋',participants:[{id:'player',team:1},{id,team:2}]})

test('三个伙伴行动仅规划可调，不暴露直接改境界、改数值或俘虏管理的工具',()=>{
  for (const name of ['evolve_companion','transform_companion','set_artifact_spirit']) {
    assert.equal(PLAN_D_PLANNER_TOOLS.filter(t=>t.function.name===name).length,1)
    assert.ok(!PLAN_D_SETTLEMENT_TOOLS.some(t=>t.function.name===name))
  }
  assert.ok(!PLAN_D_PLANNER_TOOLS.some(t=>/captive|prisoner|root_test|change_identity/.test(t.function.name)))
  const s=session(),before=state(s)
  for(const args of [{...evolve,L:8},{...evolve,quality:'地'},{...evolve,quality:'凡'},{...evolve,step:2}])
    assert.equal(s.execPlannerTool('evolve_companion',args).accepted,false)
  assert.deepEqual(state(s),before)
})

test('进化与永久化形共用顺序，重复调用不重掷。初见必核验，跨楼保留新技能并可实战',()=>{
  const s=session()
  const r=accept(s.execPlannerTool('evolve_companion',evolve))
  assert.deepEqual(s.execPlannerTool('evolve_companion',{...evolve}),r)
  const u=state(s).人物[who].持有.灵兽.乘风
  assert.equal(u.品质,'天')
  const {id}=accept(s.execPlannerTool('transform_companion',{...transform,step:2})).result.生产
  assert.deepEqual(state(s).人物.云微.传承技能,u.技能)
  assert.ok(!state(s).人物[who].持有.灵兽.乘风)
  assert.ok(!state(s).人物[who].出战配置)
  assert.equal(plan(s,[],2).accepted,false)
  accept(plan(s,[id],2))
  assert.match(s.getGeminiBriefText(),/永久化形/)
  s.buildSettlementUserMessage('乘风化形，自称云微。')
  assert.equal(check(s,{appearanceReviews:[{id,quote:''}]}).accepted,false)
  const draft=copy(s.exportRecoveryDraft())
  const retry=session({restoredDraft:draft})
  accept(check(retry,{appearanceReviews:[{id,quote:'乘风化形，自称云微。'}]}))
  const saved=final(retry),next=session({previousStat:saved})
  assert.equal(state(next).人物.云微.人物ID,id)
  for(const key of u.技能) assert.deepEqual(state(next).功法库[key],state(s).功法库[key])
  assert.ok(!state(next).人物[who].持有.灵兽.乘风)
  accept(battle(next,id))
  const round=next.execPlannerTool('advance_battle',{orders:['player',id].map(id=>({id,主要:{类型:'跳过'},额外:{类型:'跳过'}}))})
  assert.equal(round.ended,false,round.error)
})

test('化形不覆盖已有角色与候选，不得跨地点选兽。境界不足时不移除原兽',()=>{
  const s=session(),before=state(s)
  for (const args of [{...transform,name:girl},{...transform,name:'<假名>'},{...transform,wild:true}])
    assert.equal(s.execPlannerTool('transform_companion',args).accepted,false)
  assert.deepEqual(state(s),before)
  const id=accept(s.execPlannerTool('prepare_character',{create:{姓名:'云微',L:1}})).result.id
  assert.equal(s.execPlannerTool('transform_companion',transform).accepted,false)
  assert.equal(s.execPlannerTool('get_character',{id}).result.name,'云微')
  assert.deepEqual(state(s),before)
  before.人物[who].持有.灵兽.乘风.修炼进度.大境界='炼气'
  const t=session({previousStat:before})
  assert.match(t.execPlannerTool('transform_companion',transform).error,/金丹/)
  assert.ok(state(t).人物[who].持有.灵兽.乘风)
})

test('傀儡按指定品质进化，境界不变，跨楼保存，非在场主人不能直接变更',()=>{
  const args={step:1,kind:'傀儡',quality:'地',npcName:'厉无常',target:'藏雪'}
  const s=session(),u=state(s).人物.厉无常.持有.傀儡.藏雪
  accept(s.execPlannerTool('evolve_companion',args))
  const previousStat=commit(s,[],1)
  const next=state(session({previousStat})),up=next.人物.厉无常.持有.傀儡.藏雪
  assert.equal(up.品质,'地')
  assert.equal(up.大境界,u.大境界)
  for(const id of up.技能) assert.ok(next.功法库[id])
  previousStat.presentNpcIds=[]
  assert.equal(session({previousStat}).execPlannerTool('evolve_companion',{...args,quality:'天'}).accepted,false)
})

test('器灵由人物生成器准备并绑定。离体跨楼取走原件，归器恢复原槽，禁止重复归还',()=>{
  const s=session(),id=prepareSpirit(s)
  const before=state(s).人物[who].持有.装备[gear]
  const use=args=>s.execPlannerTool('set_artifact_spirit',args)
  assert.equal(use({...bind,equipmentId:'虚构灵剑'}).accepted,false)
  assert.ok(!state(s).人物[spirit])
  accept(use(bind))
  assert.match(battle(s,id).error,/附器/)
  assert.equal(s.execPlannerTool('inspect_battle',{}).result.状态,'未开战')
  assert.equal(use({...bind,step:2}).accepted,false)
  assert.equal(toggle(s,'离体',2).result.生产.装备ID,gear)
  const previousStat=commit(s,[id],2,'器灵凝霜离体化人。')
  assert.ok(!previousStat.人物[who].持有.装备[gear])
  assert.ok(!previousStat.人物[who].战斗配装.装备栏.武器一)
  assert.ok(previousStat.物品库[before.物品ID])
  const next=session({previousStat})
  assert.equal(accept(toggle(next,'归器')).result.生产.已归位,true)
  assert.equal(toggle(next,'归器',2).accepted,false)
  const save=commit(next,[],1)
  assert.deepEqual(save.人物[who].持有.装备[gear],{...before,本源ID:'器灵/'+spirit})
  assert.equal(save.人物[who].战斗配装.装备栏.武器一,gear)
  assert.ok(!save.人物[spirit].离体本源)
  assert.equal(save.人物[spirit].人物ID,id)
})

test('离体后寿尽，原主仍可取回唯一的本体，不复活、不再离体',()=>{
  const s=session(),id=prepareSpirit(s)
  accept(s.execPlannerTool('set_artifact_spirit',bind))
  accept(toggle(s,'离体',2))
  const previousStat=commit(s,[id],2,'凝霜离体。')
  const life=previousStat.人物[spirit].寿元
  life.年龄=life.寿命
  const t=session({previousStat})
  accept(toggle(t,'归器'))
  assert.equal(toggle(t,'离体',2).accepted,false)
  assert.deepEqual(state(t).人物[spirit].寿元,life)
  assert.ok(state(t).人物[who].持有.装备[gear])
  assert.ok(!state(t).人物[spirit].离体本源)
})

test('器灵本体与委托交付互斥，先绑定和先承诺两种顺序都不能卡死委托',()=>{
  const terms={organization:'飞雪剑脉',goal:'送出折扇',delivery:'带至山门',currency:100,submit:[{kind:'装备',id:gear}]}
  const task=(s,step)=>s.execPlannerTool('manage_quest',{step,op:'接取',title:'送扇',terms})
  const s=session(),t=session()
  prepareSpirit(s)
  accept(s.execPlannerTool('set_artifact_spirit',bind))
  assert.equal(task(s,2).accepted,false)
  prepareSpirit(t)
  accept(task(t,1))
  assert.equal(t.execPlannerTool('set_artifact_spirit',{...bind,step:2}).accepted,false)
})

function mortal() {
  const previousStat=state(session()),p=previousStat.人物[who]
  previousStat.presentNpcIds=[han,enemy]
  p.灵根={品阶:'未检测',五行:['未知']}
  p.寿元={年龄:16,寿命:100,年内已过秒:217}
  p.属性={...p.先天属性}
  p.运转功法={}
  p.持有.功法=[]
  p.资源池.气血损失=0
  p.战斗配装.装备栏={}
  Object.assign(p.修炼进度,{大境界:'凡人',小境界:'凡人',修炼进度:0})
  return session({previousStat})
}

test('测灵根与任职只在正文核验后入档，失败无半笔，下一楼才可引气',()=>{
  const s=mortal(),before=state(s).人物[who]
  assert.equal(s.execPlannerTool('attempt_breakthrough',{step:1}).accepted,false)
  accept(s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:[han,enemy]},
    refs:{characters:[{id:han},{id:enemy}]},stopAt:'等候回应',beats:[
      {order:1,summary:'验灵。',record:['测灵根']},{order:2,summary:'授职。',record:['任免']}
    ]}))
  assert.match(s.getGeminiBriefText(),/受测者、灵根与五行[\s\S]*正式授予或解除的职务/)
  assert.deepEqual(state(s).人物[who],before)
  const quote='你测出水木双灵根。',role='你被正式任命为执事。'
  assert.match(s.buildSettlementUserMessage(quote+role),/未检测/)
  const rootTests=[{id:'player',elements:['水','木'],quote}]
  assert.equal(check(s,{rootTests,identityChanges:[{id:'player',add:['掌门'],quote:role}]}).accepted,false)
  assert.deepEqual(state(s).人物[who],before)
  assert.throws(()=>s.getCommitCandidate())
  accept(check(s,{rootTests,identityChanges:[{id:'player',add:['执事'],quote:role}]}))
  const previousStat=final(s)
  assert.deepEqual(previousStat.人物[who].身份,['执事'])
  assert.deepEqual(previousStat.人物[who].灵根,{品阶:'双灵根',五行:['水','木']})
  assert.deepEqual(previousStat.人物[who].修炼进度,before.修炼进度)
  assert.equal(s.execPlannerTool('attempt_breakthrough',{step:1}).accepted,false)
  const t=session({previousStat})
  assert.match(t.buildPlanningUserMessage(),/执事/)
  assert.equal(accept(t.execPlannerTool('attempt_breakthrough',{step:1})).result.突破.成功,true)
  assert.equal(state(t).人物[who].修炼进度.大境界,'炼气')
  const other=session({previousStat})
  accept(plan(other))
  other.buildSettlementUserMessage(quote)
  assert.equal(check(other,{rootTests}).accepted,false)
})

test('灵根校验覆盖无、变异、五灵根，拒绝假设、错五行、凭空追加和重复检测',()=>{
  for (const [quote,elements,mutation,tier] of [
    ['你被证实没有灵根。',[],undefined,'无灵根'],
    ['你测得水系单灵根，变异为冰。',['水'],'冰','单灵根'],
    ['你测出五灵根。',['金','木','水','火','土'],undefined,'五灵根'],
    ['如果你有金灵根。',['金']],['你测出双灵根。',['水','火']],
    ['你测出水木双灵根。',['木']],['你测出金灵根。',['金','金']],
    ['你测出木灵根。',['木'],'风'],['你测出五灵根。',['木','水','火','金','混沌']],
    ['你没有金灵根。',[]],['你没有金灵根。',['金']]
  ]) {
    const s=mortal()
    accept(plan(s))
    s.buildSettlementUserMessage(quote)
    const row={id:'player',elements,quote,...(mutation&&{mutation})}
    assert.equal(check(s,{rootTests:[row,row]}).accepted,false)
    const r=check(s,{rootTests:[row]})
    assert.equal(r.accepted,!!tier,quote+' '+JSON.stringify(r))
    if (tier) {
      const save=final(s),p=save.人物[who]
      assert.deepEqual(p.灵根,{品阶:tier,五行:elements.length?elements:['无'],...(mutation&&{变异名:mutation})})
      if(!elements.length) assert.equal(session({previousStat:save}).execPlannerTool('attempt_breakthrough',{step:1}).accepted,false)
    }
  }
})

test('新登场凡人按第三步确认灵根。旧人变更职务后读档和下轮简报只用当前职务',()=>{
  const s=session()
  const {id}=accept(s.execPlannerTool('prepare_character',{create:{姓名:'青杏',L:0,生平:[]}})).result
  accept(plan(s,[id]))
  const quote='青杏测得火灵根。',role='韩映雪卸任飞雪剑脉脉主，接任外门长老。'
  const message=s.buildSettlementUserMessage(quote+role)
  assert.match(message,/未检测/)
  assert.match(message,/飞雪剑脉脉主/)
  accept(check(s,{appearanceReviews:[{id,quote}],rootTests:[{id,elements:['火'],quote}],
    identityChanges:[{id:han,add:['外门长老'],remove:['飞雪剑脉脉主'],quote:role}]}))
  const previousStat=final(s),next=session({previousStat})
  assert.equal(previousStat.人物.青杏.灵根.品阶,'单灵根')
  const current=accept(next.execPlannerTool('get_character',{id:han})).result
  assert.deepEqual(current.身份,['外门长老'])
  assert.equal(current.role,'外门长老')
  assert.match(next.buildPlanningUserMessage(),/外门长老/)
  assert.ok(accept(next.execPlannerTool('search_character',{query:'外门长老'})).result.items.some(x=>x.id===han))
})

test('第三步剧情诞生只绑定一次，失败重试和恢复草稿重播不重抽，不得倒补当楼行动',()=>{
  const s=session()
  accept(plan(s))
  const quote='你的赤霞玉折扇里诞生了一位器灵，自称凝霜。'
  assert.match(s.buildSettlementUserMessage(quote),/沈青舟\/武器一/)
  const row={id:'player',name:spirit,equipmentId:gear,quote}
  assert.equal(check(s,{spiritBirths:[row,row]}).accepted,false)
  assert.ok(!state(s).人物[spirit])
  assert.ok(!state(s).人物[who].持有.装备[gear].本源ID)
  const restored=session({restoredDraft:copy(s.exportRecoveryDraft())})
  for(const t of [s,restored]) accept(check(t,{spiritBirths:[row]}))
  const saved=final(s),p=saved.人物[spirit]
  assert.deepEqual(saved,final(restored))
  assert.equal(p.种族,'物化生灵')
  assert.equal(p.本源ID,saved.人物[who].持有.装备[gear].本源ID)
  assert.ok(saved.presentNpcIds.includes(p.人物ID))
  assert.equal(toggle(s,'离体').accepted,false)
  const next=session({previousStat:saved})
  assert.match(next.buildPlanningUserMessage(),/附器中/)
  assert.equal(next.execPlannerTool('inspect_inventory',{npcName:spirit,kind:'装备',search:'上装'}).accepted,false)
  for(const key of p.持有.功法) assert.ok(state(next).功法库[key])
  accept(toggle(next,'离体'))
  assert.ok(state(next).人物[spirit].离体本源)
  assert.ok(!state(next).人物[who].持有.装备[gear])
})

test('剧情生成拒绝假设、否定、无引文、已占用姓名、冒领境界和重名装备',()=>{
  const exact='你的赤霞玉折扇里诞生了器灵凝霜。'
  for (const [story,extra={},ambiguous=false] of [
    ['如果'+exact],['你的赤霞玉折扇里并未诞生器灵凝霜。'],['你听见风声。',{quote:exact}],
    [exact,{name:'韩映雪'}],[exact,{L:8}],[exact,{equipmentId:who+'/头部'}],[exact,{},true]
  ]) {
    const previousStat=state(session())
    if (ambiguous) previousStat.人物[who].持有.装备.另一柄=copy(previousStat.人物[who].持有.装备[gear])
    const s=session({previousStat})
    accept(plan(s))
    s.buildSettlementUserMessage(story)
    const row={id:'player',name:spirit,equipmentId:gear,quote:story,...extra}
    assert.equal(check(s,{spiritBirths:[row]}).accepted,false,story)
    assert.ok(!state(s).人物[spirit])
  }
})

test('离场未重逢的人、未核实的身份、在姓名字段夹指令均不能修改候选',()=>{
  const previousStat=state(session())
  previousStat.presentNpcIds=[enemy]
  const s=session({previousStat})
  accept(s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:[enemy]},
    beats:[{order:1,summary:'山外消息传来'}],stopAt:'等待'}))
  const quote='你自称宗主。',other='韩映雪获任长老。'
  s.buildSettlementUserMessage(quote+other)
  for(const row of [{id:han,add:['长老'],quote:other},{id:'player',add:['宗主'],quote},{id:'player',add:['<授予>'],quote}])
    assert.equal(check(s,{identityChanges:[row]}).accepted,false)
  assert.throws(()=>s.getCommitCandidate())
})

test('不能跳过交接或主线直接结算，提前提交不消耗重试次数，提交后不能替换已核验正文',()=>{
  const s=session()
  assert.throws(()=>s.buildSettlementUserMessage('跳过交接。'),/交接/)
  assert.equal(check(s).accepted,false)
  assert.throws(()=>s.getCommitCandidate())
  accept(plan(s))
  for (let i=0;i<3;i++) assert.equal(check(s).accepted,false)
  assert.throws(()=>s.buildSettlementUserMessage('<panel id="1"/>'),/主线正文/)
  s.buildSettlementUserMessage('你走过雪地。')
  accept(check(s))
  const version=s.getCommitCandidate().commitVersion
  assert.throws(()=>s.buildSettlementUserMessage('你停在山门。'),/锁定/)
  assert.equal(s.getCommitCandidate().commitVersion,version)
})

test('进化不能通过增加寿限复活已寿尽的灵兽',()=>{
  const previousStat=state(session()),life=previousStat.人物[who].持有.灵兽.乘风.寿元
  life.年龄=life.寿命
  const s=session({previousStat}),before=state(s)
  assert.match(s.execPlannerTool('evolve_companion',evolve).error,/寿尽/)
  assert.deepEqual(state(s),before)
})

test('不能把卸任写成授职，也不能凭提及解除身份',()=>{
  const s=session()
  accept(plan(s))
  const quote='韩映雪是飞雪剑脉脉主。',other='你卸任执事。'
  s.buildSettlementUserMessage(quote+other)
  assert.equal(check(s,{identityChanges:[{id:han,remove:['飞雪剑脉脉主'],quote}]}).accepted,false)
  assert.equal(check(s,{identityChanges:[{id:'player',add:['执事'],quote:other}]}).accepted,false)
  accept(check(s))
  assert.equal(final(s).人物[who].身份,undefined)
})
