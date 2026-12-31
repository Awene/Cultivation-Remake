import test from 'node:test'
import assert from 'node:assert/strict'
import {samples,session} from './prose-fixture.mjs'
import {presentation,silent} from './cultivation-remake/ui/prose/present.mjs'
import {productionPanel} from './cultivation-remake/src/production-panel.mjs'
import {renderProseWithBattlePanels} from './cultivation-remake/src/host-tt.mjs'

test('结算回执保留当次投料和产物，灵兽、进化与战报按实际数据分流',()=>{
  const {panels,forge,encounter,evolution,battle,practice,parley,mercy,herd,ambush,puppet,teaching,feed}=JSON.parse(JSON.stringify(samples()))
  const [first,second,third]=[panels[1],panels[2],panels[3]]
  for(const p of [first,second,third]){
    assert.equal(presentation(p),'production')
    assert.ok(p.production.mats[0].名称)
    assert.equal(presentation({type:p.type,data:p.data}),'production')
    assert.ok(!JSON.stringify(p.production).includes('物品ID'))
  }
  assert.equal(first.production.count,10)
  assert.deepEqual(first.production.trace.batches.map(b=>[b.paid,b.count,b.gain]),[[1,1,310],[9,9,86]])
  assert.equal(first.production.trace.seconds,7200)
  assert.equal(first.production.trace.check.score,9)
  assert.equal(first.production.growth.新值,second.production.growth.原值)
  assert.equal(second.production.count,3)
  assert.equal(second.production.recipe,first.production.recipe)
  assert.equal(third.production.result.名称,'淬火精钢')
  assert.equal(forge.production.asset.完整度,38)
  assert.equal(forge.production.result.完整度,100)
  assert.equal(forge.production.result.名称,'凝霜剑')
  assert.notEqual(first.production.mats[0].名称,third.production.result.名称)
  assert.equal(presentation(encounter),'encounter')
  assert.equal(presentation(evolution),'evolution')
  assert.equal(presentation(battle),'battle')
  assert.equal(encounter.sighting.profile.种族,'青丘狐')
  assert.ok(!encounter.sighting.record)
  assert.equal(herd.length,10)
  assert.deepEqual(ambush.replay.teams.filter(p=>p.kind==='灵兽').map(p=>p.name),herd.map(p=>p.sighting.basic.name))
  assert.equal(new Set(herd.map(p=>p.sighting.basic.name)).size,10)
  assert.equal(puppet.evolution.进化前.数值.结构上限,19303)
  assert.equal(teaching.lesson.before.名称,'掠空贯日诀')
  assert.equal(teaching.lesson.after.名称,'浮舟心经')
  assert.equal(teaching.lesson.after.品质,'地')
  assert.ok(feed.feeding.previous.progress<feed.feeding.current.progress)
  assert.equal(parley.replay.pending.求饶者,'韩映雪')
  assert.equal(mercy.replay.previousPending.求饶者,'韩映雪')
  assert.equal(mercy.replay.event,'接受求饶')
  assert.equal(mercy.replay.pending,undefined)
  assert.deepEqual(practice.replay.allies.map(u=>u.name),['乘风','藏雪'])
  assert.equal(battle.replay.teams[1].hp,25358)
  assert.doesNotMatch(JSON.stringify(battle.replay),/持有|物品ID|战斗意愿|种子|待结秒/)
  const el={}
  renderProseWithBattlePanels(el,'<panel id="1"/>','',1,{1:battle})
  assert.equal(el.innerHTML.match(/战场遗留/g).length,1)
  assert.match(el.innerHTML,/第 2 秒/)
})

test('改铸中断不显示第二件装备，展示字段与原档隔离',()=>{
  const before={人物:{甲:{持有:{装备:{剑:{完整度:36}}}}},物品库:{矿:{名称:'精铁',五行精华:{金:30},内部记录:'不显示'}}}
  const args={equipmentId:'剑',operations:['修复']}
  const out={reason:'中毒',生产:{实际:0,消耗:1,材料:['矿'],原件:{名称:'旧剑'},产物:{名称:'旧剑'}}}
  const card=productionPanel('evolve_equipment',args,before,'甲',out)
  before.物品库.矿.五行精华.金=0
  assert.equal(card.result,undefined)
  assert.equal(card.asset.完整度,36)
  assert.equal(card.mats[0].五行精华.金,30)
  assert.ok(!Object.hasOwn(card.mats[0],'内部记录'))
  assert.equal(presentation({type:'scene',data:{标题:'装备改铸'}}),'production')
})

test('生成商品与配置继续静默，其他同名摘要不误分流',()=>{
  for(const 标题 of ['配方典籍','生产工具','出战配置','典籍登记','物品登记']){
    const p={type:'scene',data:{标题}}
    assert.equal(silent(p),true)
    assert.equal(presentation(p),undefined)
  }
  assert.equal(presentation({type:'scene',data:{标题:'别处',变化:['自由炼制']}}),undefined)
})

test('兽谱随本人指名辨识的成功候选保存，失败、泛查和异地不能泄露，重试不重复成长',()=>{
  const s=session()
  const encounter={step:1,beast:'银尾',realm:'炼气',stage:'前期',quality:'凡',species:'青丘狐'}
  assert.ok(s.execPlannerTool('encounter_beast',encounter).accepted)
  const initial=s.exportRecoveryDraft().stagedSave
  const identify={step:2,scene:'辨识妖兽',targetName:'银尾'}
  const check=(args,t=s)=>t.execPlannerTool('noncombat_check',args)
  assert.equal(check({...identify,realm:'凡人'}).accepted,false)
  const other=structuredClone(initial)
  other.野生灵兽.银尾.所在地点='异地'
  assert.equal(check({...identify,step:1},session(other)).accepted,false)
  const r=check(identify)
  assert.equal(r.result.非战斗.胜者,'沈青舟')
  assert.deepEqual(check(identify),r)
  assert.equal(s.exportRecoveryDraft().stagedSave.人物.沈青舟.技艺.生产类.驯兽,r.result.非战斗.成长.新值)
  assert.ok(s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,scene:{},stopAt:'观察结束',
    beats:['遭遇','辨识'].map((summary,i)=>({summary,order:i+1,panelId:String(i+1)}))}).accepted)
  s.buildSettlementUserMessage('仔细辨认银尾。')
  assert.ok(s.execSettlementTool('submit_settlement',{verdict:'OK'}).accepted)
  const {panels,finalSave}=JSON.parse(JSON.stringify(s.getCommitCandidate()))
  assert.ok(finalSave.野生灵兽.银尾)
  assert.ok(!panels[1].sighting.record)
  assert.equal(panels[2].sighting.record.属性.神魂,initial.野生灵兽.银尾.属性.神魂)
  assert.equal(panels[2].sighting.record.技能.length,initial.野生灵兽.银尾.技能.length)
  assert.doesNotMatch(JSON.stringify(panels[2].sighting),/先天属性|种子|个体分布|所在地点/)
  const generic=session()
  assert.ok(check({step:1,scene:'辨识妖兽',realm:'炼气',stage:'前期',difficulty:'寻常'},generic).accepted)
  assert.ok(!generic.getStats().panelsById[1].sighting)
  const fail=session()
  assert.ok(fail.execPlannerTool('encounter_beast',{...encounter,realm:'大乘',stage:'后期'}).accepted)
  assert.match(check({...identify,difficulty:'极难'},fail).result.非战斗.结果,/失败/)
  assert.ok(!fail.getStats().panelsById[2].sighting)
})

test('同一楼先进化后化形，原卡仍按两份功法库与部件查阅',()=>{
  const s=session()
  assert.ok(s.execPlannerTool('evolve_companion',{step:1,kind:'灵兽',target:'乘风',quality:'天'}).accepted)
  const panel=s.getStats().panelsById[1]
  assert.ok(s.execPlannerTool('transform_companion',{step:2,target:'乘风',name:'云微'}).accepted)
  const draft=s.exportRecoveryDraft()
  assert.ok(!draft.stagedSave.人物.沈青舟.持有.灵兽.乘风)
  assert.deepEqual(draft.panelsById[1],panel)
  const {进化前:a,进化后:b}=panel.evolution
  assert.equal(a.数值.气血上限,22950)
  assert.equal(b.数值.气血上限,23800)
  assert.equal(a.技能[0].品质,'地')
  assert.equal(b.技能[0].品质,'天')
  for(const p of [a,b])for(const part of Object.values(p.部件))assert.equal(Object.keys(p.精华[part]).length,5)
})
