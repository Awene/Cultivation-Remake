import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createPlanDTurnSession,PLAN_D_SETTLEMENT_TOOLS} from './cultivation-remake/src/slice-session.mjs'
import {时间戳,加时} from './cultivation-remake/lib/growth/clock.mjs'
import {每年秒数,打坐试算,境界标尺} from './cultivation-remake/lib/growth/cultivation.mjs'
import {dailyPlan} from './cultivation-remake/lib/npc/activity.mjs'
import {localWork} from './cultivation-remake/lib/npc/livelihood.mjs'
import {createNpcRegistry,installNpc} from './cultivation-remake/lib/npc/registry.mjs'
import {allocateTime} from './cultivation-remake/lib/npc/time-budget.mjs'
import {估值} from './cultivation-remake/lib/economy/value.mjs'
import {自练后,专精占比} from './cultivation-remake/lib/growth/training.mjs'
import {技艺基数} from './cultivation-remake/lib/growth/scales.mjs'

const read=n=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const session=(opts={})=>createPlanDTurnSession(data,opts)
const state=s=>s.exportRecoveryDraft().stagedSave
const han='npc_fj_04_002', li='npc_enemy_li',day=86400
const person=x=>x.人物.韩映雪
const record=x=>person(x).npc信息.离场
const sum=xs=>Object.values(xs).reduce((a,b)=>a+b,0)
const reload=x=>JSON.parse(JSON.stringify(x))
const leave={id:han,status:'离场',quote:'韩映雪告辞'}
function base(ids=[han]) {
  const x=state(session())
  x.presentNpcIds=ids
  return x
}
function action(s,name,args) {
  const r=s.execPlannerTool(name,args)
  assert.ok(r.accepted,r.error)
  return r
}
function plan(s,{ids=[],refs=ids,seconds=0,panels=[]}={}) {
  return action(s,'submit_plan_handoff',{elapsedSeconds:seconds,scene:{presentNpcIds:ids},
    refs:{characters:refs.map(id=>({id,fields:[]}))},
    stopAt:'等待回应',beats:(panels.length?panels:['']).map((panelId,i)=>({order:i+1,summary:'谷中一事',panelId}))})
}
const review=(s,presenceReviews)=>s.execSettlementTool('submit_settlement',{verdict:'OK',presenceReviews})
function finish(s,prose,reviews=[]) {
  s.buildSettlementUserMessage(prose)
  const r=review(s,reviews)
  assert.ok(r.accepted,JSON.stringify(r.errors))
  return reload(s.getCommitCandidate().finalSave)
}
const wait=(s,value,unit='日')=>action(s,'advance_scene',{step:1,mode:'wait',duration:{value,unit}})
function pass(previousStat,n) {
  const s=session({previousStat})
  wait(s,n,'秒')
  plan(s,{panels:['1']})
  return finish(s,'你在原地稍候。<panel id="1"/>')
}

function depart(previousStat,site,extra={}) {
  if (site) {
    const node=data.loreDomains.flatMap(x=>x.nodes).find(n=>n.id===site)
    previousStat.地点={...previousStat.地点,节点:site,节点名:node.name,具体地点:node.name}
  }
  const s=session({previousStat})
  plan(s,{refs:[han]})
  return finish(s,'韩映雪告辞。她随后赶路两日。',[{...leave,...extra}])
}

test('离场打坐用本人所在地，研习共用正式标尺，生产和俸禄只入本人账户',()=>{
  const before=base(),p=person(before)
  p.技艺.生产类.炼器=78400
  p.修炼进度.丹毒=22
  const away=depart(before)
  away.地点.灵气浓度=0
  const whole=pass(away,5*每年秒数)
  const part=pass(pass(away,每年秒数-51),4*每年秒数+51)
  assert.deepEqual(person(part),person(whole))
  const r=record(whole),next=person(whole)
  const forecast=打坐试算(before,{人物:'韩映雪',时长秒:r.累计秒.修炼},{灵气浓度:2.2})
  assert.equal(r.条件.灵气浓度,2.2)
  assert.deepEqual(next.修炼进度,forecast.修炼进度)
  assert.equal(r.收益.排毒,forecast.排毒)
  assert.ok(r.收益.排毒>0)
  const t=Math.floor(r.累计秒.技艺研习*2/3)
  const expected=自练后(p.技艺.战斗类.御物,技艺基数(4.2),t/每年秒数,境界标尺(p.修炼进度).标准年数*专精占比)
  assert.equal(next.技艺.战斗类.御物,Math.floor(expected))
  assert.ok(r.收益.技艺.炼器>0 && r.收益.技艺.御物>0)
  assert.ok(r.收益.完工>0 && r.收益.工钱>0 && r.收益.俸禄>0)
  assert.equal(next.持有.灵石,p.持有.灵石+r.收益.工钱+r.收益.俸禄)
  assert.deepEqual(next.持有.物品,p.持有.物品)
  assert.deepEqual(next.持有.装备,reload(p.持有.装备))
  assert.equal(whole.人物.沈青舟.持有.灵石,before.人物.沈青舟.持有.灵石)
  const shop=pass(depart(reload(before),'loc_fj_04_022'),5*每年秒数)
  assert.ok(record(shop).收益.工钱>0)
  assert.equal(record(shop).收益.俸禄,0)
  const untrained=pass(depart(base(),'loc_fj_04_022'),5*每年秒数)
  assert.equal(record(untrained).收益.工钱,0)
  assert.equal(person(untrained).技艺.生产类.炼器,0)
})

test('宗门蓝图沿用常驻节点与唯一姓名关联，显式 ID 冲突、同名或异地都不能领俸',()=>{
  const entry=data.npcCatalog.find(n=>n.name==='谢衡山')
  const save=base([entry.id])
  const reg=createNpcRegistry({catalog:data.npcCatalog,save,seed:'forge',outfit:()=>'',dead:()=>false})
  reg.execute('prepare_character',{id:entry.id},save)
  installNpc(save,reg.drafts.get(entry.id))
  const s=session({previousStat:save})
  plan(s,{refs:[entry.id]})
  const away=finish(s,'谢衡山返回铸剑阁。',[{id:entry.id,status:'离场',quote:'谢衡山返回铸剑阁'}])
  const x=away.人物.谢衡山,r=x.npc信息.离场
  assert.equal(r.条件.委托.技艺,'炼器')
  assert.equal(r.条件.职务,'铸剑阁长老')
  const after=pass(away,5*每年秒数).人物.谢衡山
  assert.ok(after.npc信息.离场.收益.工钱>0 && after.npc信息.离场.收益.俸禄>0)
  const node=reload(s.world.lore.pack.nodes[entry.homeNodeId])
  const nodes={[node.id]:node},row=node.roster.find(n=>n.name===entry.name)
  assert.equal(localWork(x,r,{...entry,homeNodeId:'异地'},nodes).职务,undefined)
  row.npcId=han
  assert.equal(localWork(x,r,entry,nodes).职务,undefined)
  delete row.npcId
  node.roster.push({...row})
  assert.equal(localWork(x,r,entry,nodes).委托,undefined)
})

test('采集只在公开产地结算，素材按稳定编号叠加。回档、重试和重逢交付守恒',()=>{
  const away=depart(base(),'loc_fj_04_080')
  const s=session({previousStat:away})
  wait(s,5,'年')
  plan(s,{panels:['1']})
  const prose='五年光阴一晃而过。<panel id="1"/>'
  const draft=reload(s.exportRecoveryDraft({rawProse:prose}))
  const whole=finish(s,prose)
  assert.deepEqual(finish(session({restoredDraft:draft}),prose),whole)
  const split=pass(pass(away,2*每年秒数),3*每年秒数)
  assert.deepEqual(person(split),person(whole))
  const {物品ID:id,名称,单价,数量}=record(whole).收益.素材
  assert.equal(名称,'冰隙灵苔')
  assert.ok(数量>1)
  assert.equal(单价,估值(whole.物品库[id]).单价)
  assert.ok(sum(whole.物品库[id].五行精华)>0)
  assert.deepEqual(split.物品库[id],whole.物品库[id])
  assert.equal(person(whole).持有.物品[id],数量)
  assert.equal(whole.人物.沈青舟.持有.物品[id],undefined)
  assert.equal(away.物品库[id],undefined)
  const t=session({previousStat:whole})
  const info=action(t,'get_character',{id:han}).result.离场结算
  assert.deepEqual(info.收益,record(whole).收益)
  assert.equal(info.研习基准,undefined)
  assert.equal(action(t,'prepare_character',{id:han}).result.离场结算,undefined)
  assert.equal(t.execPlannerTool('manage_inventory',{step:1,actions:[{op:'获得',id,origin:'采集'}]}).accepted,false)
  const gift={step:1,actions:[{op:'收取',kind:'物品',id,npcName:'韩映雪',quantity:1}]}
  const receipt=action(t,'manage_inventory',gift)
  assert.deepEqual(action(t,'manage_inventory',gift),receipt)
  plan(t,{ids:[han],panels:['1']})
  assert.doesNotMatch(t.getGeminiBriefText(),/离场结算|研习基准/)
  const result=finish(t,'韩映雪递来一份灵苔。<panel id="1"/>')
  assert.equal(person(result).持有.物品[id],数量-1)
  assert.equal(result.人物.沈青舟.持有.物品[id],1)
  assert.equal(record(result).状态,'重逢')
  assert.deepEqual(record(result).收益,record(whole).收益)
  for (const a of [depart(base(),'loc_fj_04_053'),depart(base(),'loc_fj_04_080',{
    task:{activity:'赶路',quote:'随后赶路两日',days:2}}),base([])]) {
    const r=record(pass(a,5*每年秒数))
    assert.equal(r.收益.素材,undefined)
    assert.equal(r.收益.俸禄,0)
  }
})

test('短效修炼加速只计算生效的秒数，普通研习不重复抵扣修炼时间',()=>{
  const x=base([])
  person(x).资源池.常规状态=[{名称:'强化',类型:'强化',层数:600,效果:{修炼速度:'+100%'}}]
  const a=pass(x,600),b=pass(a,7200)
  const whole=pass(x,7800)
  assert.deepEqual(person(b),person(whole))
  const bonus=打坐试算(x,{人物:'韩映雪',时长秒:record(a).累计秒.修炼})
  const tail=打坐试算(a,{人物:'韩映雪',时长秒:record(b).累计秒.修炼-record(a).累计秒.修炼})
  assert.ok(bonus.年进度>tail.年进度)
  assert.equal(record(whole).收益.修为,bonus.进度增加+tail.进度增加)
})

test('小境界达标自动增寿，再按新境界续算，寿尽同秒优先，后期不自行强冲',()=>{
  const x=base(),p=person(x)
  p.属性.悟性=40
  p.修炼进度.修炼进度=100
  p.寿元={年龄:679,寿命:680,年内已过秒:每年秒数-4}
  const away=depart(x)
  const a=pass(away,每年秒数)
  assert.deepEqual(person(pass(pass(away,3),每年秒数-3)),person(a))
  assert.equal(record(a).收益.突破.length,1)
  assert.equal(record(a).收益.突破[0].增寿,80)
  assert.equal(person(a).寿元.寿命,760)
  assert.equal(person(a).修炼进度.小境界,'后期')
  assert.ok(person(a).修炼进度.修炼进度>0)
  assert.equal(record(a).状态,'离场')
  const boundary=时间戳(record(a).收益.突破[0].时间)-时间戳(away.时间)
  const tied=reload(away)
  person(tied).寿元.年内已过秒=每年秒数-boundary
  const dead=pass(tied,每年秒数)
  assert.equal(record(dead).状态,'坐化')
  assert.equal(record(dead).收益.突破.length,0)
  assert.equal(sum(record(dead).累计秒),boundary)
  const end=pass(away,150*每年秒数)
  assert.equal(person(end).修炼进度.大境界,'元婴')
  assert.ok(person(end).修炼进度.修炼进度<100)
  assert.equal(record(end).收益.突破.length,1)
  assert.equal(record(end).状态,'坐化')
  assert.equal(sum(record(end).累计秒),80*每年秒数+4)
  assert.deepEqual(person(pass(end,100)),person(end))
  const long=reload(away)
  person(long).寿元.年龄=230
  const full=pass(long,150*每年秒数)
  assert.equal(person(full).修炼进度.大境界,'元婴')
  assert.equal(person(full).修炼进度.修炼进度,100)
  assert.equal(record(full).收益.突破.length,1)
  assert.equal(record(full).停留原因,'等待大境界突破')
})

test('升级前已累计的工时不补发，旧档从新增长的一段开始，切换分支互不污染',()=>{
  const x=depart(base(),'loc_fj_04_051'),r=record(x)
  for (const k of ['收益','条件','起算秒','研习基准','研习起点','研习权重']) delete r[k]
  r.离场时间={...x.时间,年:x.时间.年-100}
  allocateTime(r,100*每年秒数)
  const before=reload(x),first=pass(x,1)
  assert.deepEqual(record(first).起算秒,r.累计秒)
  assert.equal(record(first).收益.素材,undefined)
  assert.equal(record(first).收益.工钱,0)
  assert.ok(record(first).收益.修为<0.0001)
  const other=pass(x,5*每年秒数)
  assert.equal(record(other).收益.素材.名称,'金砂')
  assert.ok(record(other).收益.素材.数量<10)
  assert.deepEqual(x,before)
})

test('漏写不算分别，须在主线核实，错误引文、越权或重复提交不污染候选',()=>{
  const schema=PLAN_D_SETTLEMENT_TOOLS.find(t=>t.function.name==='submit_settlement').function.parameters.properties
  assert.ok(schema.presenceReviews)
  const previousStat=base(),before=reload(previousStat)
  const s=session({previousStat})
  plan(s,{seconds:15})
  assert.match(s.buildSettlementUserMessage('韩映雪告辞。'),/拟离开.*npc_fj_04_002/)
  assert.equal(review(s,[{...leave,quote:'并不存在'}]).errors[0].path,'presenceReviews')
  assert.equal(review(s,[leave,leave]).accepted,false)
  const a=finish(s,'韩映雪告辞。',[leave])
  assert.deepEqual(a.presentNpcIds,[])
  assert.deepEqual(record(a).离场时间,a.时间)
  assert.equal(sum(record(a).累计秒),0)
  const other=session({previousStat,swipe:1})
  plan(other,{seconds:15})
  const b=finish(other,'风吹过屋檐。')
  assert.deepEqual(b.presentNpcIds,[han])
  assert.equal(record(b),undefined)
  assert.deepEqual(reload(previousStat),before)
  const t=session({previousStat})
  plan(t)
  t.buildSettlementUserMessage('韩映雪告辞。')
  assert.equal(review(t,[{...leave,id:li}]).accepted,false)
  assert.equal(review(t,[{...leave,task:{activity:'赶路',days:5,quote:'赶路五天'}}]).accepted,false)
  assert.equal(review(t,[{...leave,寿命:9999}]).accepted,false)
})

test('起点分别补算一次，优先事务仅占约定时间，恢复草稿和分段等同整段',()=>{
  const previousStat=base()
  person(previousStat).资源池.常规状态=[{名称:'中毒',层数:7,来源:'厉无常',效果:{}}]
  const prose='韩映雪告辞，随后赶路两日。<panel id="1"/>'
  const evidence=[{...leave,atStart:true,task:{activity:'赶路',days:2,quote:'随后赶路两日'}}]
  const s=session({previousStat})
  wait(s,3)
  plan(s,{panels:['1']})
  const draft=reload(s.exportRecoveryDraft({rawProse:prose}))
  const restored=session({restoredDraft:draft})
  const whole=finish(s,prose,evidence)
  assert.deepEqual(finish(restored,prose,evidence),whole)
  const r=record(whole)
  assert.deepEqual(r.最后确认地点,previousStat.地点)
  assert.deepEqual(r.离场时间,previousStat.时间)
  assert.deepEqual(r.上次叙事时间,previousStat.时间)
  assert.deepEqual(r.结算至,whole.时间)
  assert.equal(r.累计秒.赶路,2*day)
  assert.equal(sum(r.累计秒),3*day)
  assert.equal(person(whole).寿元.年内已过秒,3*day)
  assert.equal(时间戳(whole.时间)-时间戳(previousStat.时间),3*day)
  assert.deepEqual(person(whole).资源池.常规状态,[])
  const expected=打坐试算({...previousStat,地点:{}},{人物:'韩映雪',时长秒:r.累计秒.修炼})
  assert.ok(expected.进度增加>0)
  assert.deepEqual(person(whole).修炼进度,expected.修炼进度)
  assert.equal(r.收益.修为,expected.进度增加)
  assert.deepEqual(person(whole).持有,reload(person(previousStat).持有))
  const t=session({previousStat})
  plan(t)
  const early=finish(t,'韩映雪告辞，随后赶路两日。',evidence)
  const short=pass(early,2)
  assert.equal(person(short).资源池.常规状态[0].层数,5)
  assert.equal(record(short).累计秒.赶路,2)
  const split=pass(pass(short,2*day-1),day-1)
  assert.deepEqual(record(split),r)
  assert.deepEqual(person(split).寿元,person(whole).寿元)
  assert.deepEqual(person(split).资源池,person(whole).资源池)
})

test('旧档从当前时刻开始，传讯、查档与准备不触发重逢，再次离场另起一段',()=>{
  const previousStat=pass(base([]),61)
  const s=session({previousStat})
  assert.equal(record(previousStat).最后确认地点,null)
  action(s,'prepare_character',{id:han})
  plan(s,{ids:[han],seconds:40})
  const remote=finish(s,'你收到韩映雪的传讯。')
  assert.deepEqual(remote.presentNpcIds,[])
  assert.equal(sum(record(remote).累计秒),101)
  const t=session({previousStat:remote})
  plan(t,{ids:[han],seconds:7})
  const here=finish(t,'韩映雪推门而入。',[{id:han,status:'在场',quote:'韩映雪推门而入'}])
  assert.deepEqual(here.presentNpcIds,[han])
  assert.equal(sum(record(here).累计秒),108)
  assert.equal(record(here).状态,'重逢')
  const u=session({previousStat:here})
  plan(u,{seconds:10})
  const next=finish(u,'韩映雪告辞。',[leave])
  assert.equal(record(next).状态,'离场')
  assert.deepEqual(record(next).离场时间,next.时间)
  assert.equal(sum(record(next).累计秒),0)
  assert.equal(record(next).安排.日常修炼占比,record(here).安排.日常修炼占比)
})

test('中途相见后参与研习，离场只补到相遇，失败、重试和共同计时均无重复',()=>{
  const previousStat=base([])
  previousStat.人物.沈青舟.持有.灵石=50000
  const s=session({previousStat})
  wait(s,2)
  action(s,'prepare_character',{id:han})
  const args={step:2,skill:'阵法',npcName:'韩映雪',mode:'teach',duration:{value:30,unit:'日'}}
  assert.equal(s.execPlannerTool('practice_skill',{...args,step:9}).accepted,false)
  assert.equal(record(state(s)).状态,'离场')
  const a=action(s,'practice_skill',args)
  assert.deepEqual(action(s,'practice_skill',args),a)
  assert.equal(sum(record(state(s)).累计秒),2*day)
  plan(s,{ids:[han],panels:['1','2']})
  const after=finish(s,'你等了两日。<panel id="1"/>韩映雪抵达，你指点她阵法。<panel id="2"/>')
  assert.equal(record(after).状态,'重逢')
  assert.deepEqual(after.presentNpcIds,[han])
  assert.equal(person(after).寿元.年内已过秒,32*day)
  assert.equal(sum(record(after).累计秒),2*day)
})

test('同时离场，个人寿尽只停本人时钟，另一人照常跨年，已故不可再登场',()=>{
  const previousStat=base([han,li])
  person(previousStat).寿元={年龄:99,寿命:100,年内已过秒:每年秒数-7}
  const s=session({previousStat})
  plan(s)
  const away=finish(s,'韩映雪告辞。厉无常也走了。',[leave,{id:li,status:'离场',quote:'厉无常也走了'}])
  const later=pass(away,每年秒数+111)
  assert.equal(record(later).状态,'坐化')
  assert.equal(sum(record(later).累计秒),7)
  assert.deepEqual(record(later).结算至,加时(previousStat.时间,7))
  assert.deepEqual(person(later).寿元,{年龄:100,寿命:100,年内已过秒:0})
  assert.equal(sum(later.人物.厉无常.npc信息.离场.累计秒),每年秒数+111)
  assert.equal(later.人物.厉无常.寿元.年龄,previousStat.人物.厉无常.寿元.年龄+1)
  const t=session({previousStat:later})
  assert.equal(t.execPlannerTool('prepare_character',{id:han}).accepted,false)
  assert.equal(t.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,scene:{},refs:{characters:[{id:han}]},beats:[]}).accepted,false)
  assert.deepEqual(record(pass(later,20)),record(later))
})

test('离场期间延时发作，跨楼正好走到发作时刻不会提前扣层',()=>{
  const previousStat=base([])
  person(previousStat).资源池.潜伏=[{剩余秒数:7200,状态:{名称:'中毒',层数:7,来源:'厉无常',效果:{}}}]
  const first=pass(previousStat,7199)
  assert.equal(person(first).资源池.潜伏[0].剩余秒数,1)
  assert.deepEqual(person(first).资源池.常规状态,[])
  const boundary=pass(first,1)
  assert.equal(person(boundary).资源池.潜伏,undefined)
  assert.equal(person(boundary).资源池.常规状态[0].层数,7)
  const next=pass(boundary,2)
  assert.equal(person(next).资源池.常规状态[0].层数,5)
  assert.deepEqual(person(next),person(pass(previousStat,7202)))
})

test('改选战斗阵容和重放回执，从同一战前记录分别计算参战与离场时间',()=>{
  let s
  for (const allyJoin of [true,false]) {
    s=session({previousStat:base([li])})
    const participants=[{id:'player',team:1},{id:li,team:2}]
    if(allyJoin){
      assert.ok(s.execPlannerTool('prepare_character',{id:han}).accepted)
      participants.push({id:han,team:1})
    }
    assert.ok(s.execPlannerTool('create_battle',{battleType:'切磋',participants}).accepted)
    const r=s.execPlannerTool('advance_battle',{rounds:1})
    assert.deepEqual(s.execPlannerTool('advance_battle',{rounds:1}),r)
    assert.equal(r.elapsedSeconds,1)
    const row=record(state(s))
    assert.equal(row.状态,allyJoin ? '重逢' : '离场')
    assert.equal(sum(row.累计秒),allyJoin ? 0 : 1)
  }
  plan(s,{panels:['1']})
  const final=finish(s,'剑光一闪。<panel id="1"/>')
  assert.equal(sum(record(final).累计秒),1)
  assert.equal(person(final).寿元.年内已过秒,1)
  assert.ok(!final.presentNpcIds.includes(han))
})

test('沿用生平、实际技艺和修炼取值，先养伤后赶路，凡人与零熟练者不虚构修炼或手艺',()=>{
  const x=base(),p=person(x)
  const plain=dailyPlan(p)
  assert.equal(plain.万分比.生产经营,0)
  assert.equal(sum(plain.万分比),10000)
  assert.deepEqual(plain,dailyPlan(reload(p)))
  assert.ok(dailyPlan(p,'飞雪剑脉脉主').万分比.其他事务>plain.万分比.其他事务)
  p.生平=['苦修之士','潜心钻研','常年采集']
  const ascetic=dailyPlan(p)
  assert.ok(ascetic.万分比.修炼>=5200 && ascetic.万分比.修炼<=7800)
  p.日常修炼占比=0.6111
  p.技艺.生产类={炼丹:0,炼器:12,医术:47}
  p.生产倾向=['炼丹','炼器']
  p.资源池.气血损失=1000
  const plan=dailyPlan(p)
  assert.equal(plan.万分比.修炼,6111)
  assert.equal(plan.万分比.技艺研习,1500)
  assert.ok(plan.万分比.生产经营>0)
  assert.deepEqual(plan.生产方向,['炼器','医术'])
  assert.ok(plan.初始休养秒>0)
  const r={离场时间:x.时间,安排:plan,优先事务:{活动:'赶路',时长秒:day}}
  let last={}
  for(const n of [0,1,plan.初始休养秒,plan.初始休养秒+5,3*day,1000*每年秒数]){
    allocateTime(r,n)
    assert.equal(sum(r.累计秒),n)
    assert.equal(r.累计秒.养伤,Math.min(plan.初始休养秒,n))
    for(const k in last) assert.ok(r.累计秒[k]>=last[k])
    last=r.累计秒
  }
  r.优先事务={活动:'养伤',时长秒:3*day}
  allocateTime(r,5*day)
  assert.equal(r.累计秒.养伤,3*day)
  p.修炼进度.大境界='凡人'
  assert.equal(dailyPlan(p).万分比.修炼,0)
})

test('离场研习只读本人效率，累计时间拆分与整段一致，委托工钱不随研习翻倍',()=>{
  const s=base(),p=person(s)
  const plain=pass(depart(reload(s)),每年秒数)
  p.体质={品阶:'灵体',名称:'知微灵体',效果:{研习效率:'+20%'}}
  const away=depart(s),whole=pass(away,每年秒数)
  const split=pass(pass(away,123456),每年秒数-123456)
  const r=record(whole),t=Math.floor(r.累计秒.技艺研习*2/3)
  const expected=自练后(p.技艺.战斗类.御物,技艺基数(4.2),t/每年秒数*1.2,境界标尺(p.修炼进度).标准年数*专精占比)
  assert.equal(person(whole).技艺.战斗类.御物,Math.floor(expected))
  assert.ok(person(whole).技艺.战斗类.御物>person(plain).技艺.战斗类.御物)
  assert.equal(r.收益.工钱,record(plain).收益.工钱)
  assert.deepEqual(person(split),person(whole))
})

test('主线离场证据区分主语、动作、别名和唯一指代，失败后可重试',()=>{
  const x=base([han,li])
  x.人物.厉无常.npc信息.称呼='厉长老'
  const bad=['拐角处的雪地里站着个打更的老人','厉无常没有离开','厉无常目送韩映雪离去','厉无常仍在，韩映雪告辞','厉无常与韩映雪说话。他走了','你独自出门','厉无常打算离去']
  const prepare=()=>{
    const s=session({previousStat:x})
    plan(s)
    s.buildSettlementUserMessage([...bad,'厉长老收起机关。他转身就走。'].join('。'))
    return s
  }
  for(const quote of bad){
    const s=prepare()
    const result=review(s,[{id:li,status:'离场',quote}])
    assert.equal(result.accepted,false,quote)
    assert.match(JSON.stringify(result.errors),/本人/)
    assert.throws(()=>s.getCommitCandidate(),/尚未通过/)
  }
  const s=prepare()
  assert.equal(review(s,[{id:li,status:'离场',quote:bad[0]}]).accepted,false)
  const ok=review(s,[{id:li,status:'离场',quote:'他转身就走'}])
  assert.ok(ok.accepted,JSON.stringify(ok.errors))
  assert.deepEqual(s.getCommitCandidate().finalSave.presentNpcIds,[han])
})
test('首楼未实际出现的备选不需要编造离场地或引文',()=>{
  const s=session()
  plan(s)
  const save=finish(s,'拐角处的雪地里站着个打更的老人。')
  assert.equal(save.人物.厉无常.npc信息.离场.最后确认地点,null)
})

test('扩测 G05 转述、截断引语或他人自述不能把在场者移走，重试允许保留原名单',()=>{
  const prior=base()
  for(const [body,quote] of [
    ['雪这么大，老更夫说：“韩映雪告辞了。”可她仍靠在门边。','韩映雪告辞了'],
    ['老更夫道：「韩映雪走了。」','老更夫道：「韩映雪走了。」'],
    ['老更夫说："韩映雪走了。"','韩映雪走了'],
    ['老更夫说：“有人叫道‘韩映雪告辞了’。”','韩映雪告辞了'],
    ['老更夫说：“风雪很大。韩映雪走了。”','韩映雪走了'],
    ['老更夫告诉你，韩映雪已经离开了。','韩映雪已经离开'],
    ['听老更夫说韩映雪告辞了。','韩映雪告辞了'],
    ['老更夫回道，韩映雪告辞了。','老更夫回道，韩映雪告辞了'],
    ['老更夫对韩映雪说道：“我先走了。”','老更夫对韩映雪说道：“我先走了。”'],
    ['韩映雪轻声道：“明日我才告辞。”','韩映雪轻声道：“明日我才告辞。”'],
    ['传讯中韩映雪说：“我先告辞。”','我先告辞'],
    ['韩映雪问：“我先告辞？”','我先告辞'],
    ['韩映雪身边的更夫说：“我先告辞。”','我先告辞']
  ]){
    const s=session({previousStat:prior,playerInput:'我问守夜的老更夫，刚才谁走了。'})
    plan(s)
    s.buildSettlementUserMessage(body)
    const result=review(s,[{...leave,quote}])
    assert.equal(result.accepted,false,body)
    assert.match(JSON.stringify(result.errors),/本人/)
    assert.throws(()=>s.getCommitCandidate(),/尚未通过/)
    assert.ok(review(s,[]).accepted,body)
    assert.deepEqual(s.getCommitCandidate().finalSave.presentNpcIds,[han])
  }
})

test('扩测 G05 当面自述告辞、引语后的实际动作和说完再走均可核验',()=>{
  for(const [body,quote] of [
    ['韩映雪道：“我先告辞。”','韩映雪道：“我先告辞。”'],
    ['韩映雪向你拱手道：「在下先行一步。」','在下先行一步'],
    ['韩映雪道：“告辞！”','告辞'],
    ['韩映雪道：“那我先告辞了，明日再见。”','那我先告辞了'],
    ['老更夫说“韩映雪刚走”韩映雪却从他身边走出亭子。','老更夫说“韩映雪刚走”韩映雪却从他身边走出亭子'],
    ['老更夫道：“雪太大了。”韩映雪独自走出亭子。','韩映雪独自走出亭子'],
    ['老更夫说：“天色已晚。”韩映雪告辞了。','老更夫说：“天色已晚。”韩映雪告辞了。'],
    ['韩映雪说完，转身就走。','韩映雪说完，转身就走'],
    ['老更夫告诉你，韩映雪已经离开。韩映雪却转身就走。','韩映雪却转身就走']
  ]){
    const s=session({previousStat:base()})
    plan(s)
    s.buildSettlementUserMessage(body)
    const reviewed=review(s,[{...leave,quote}])
    assert.ok(reviewed.accepted,body+' '+JSON.stringify(reviewed.errors))
    assert.deepEqual(s.getCommitCandidate().finalSave.presentNpcIds,[])
  }
})

test('离场举证失败只提供同人可见动作供复核，转述不入选，重提前不改变在场状态',()=>{
  const s=session({previousStat:base()})
  plan(s,{refs:[han]})
  s.buildSettlementUserMessage('听说韩映雪已经离去。韩映雪提灯。韩映雪随后独自离开。')
  const wrong=review(s,[{...leave,quote:'韩映雪提灯'}])
  assert.equal(wrong.accepted,false)
  assert.match(wrong.hint,/韩映雪随后独自离开/)
  assert.doesNotMatch(wrong.hint,/听说|提灯/)
  assert.ok(state(s).presentNpcIds.includes(han))
  assert.ok(review(s,[{...leave,quote:'韩映雪随后独自离开'}]).accepted)
})

test('当面相见支持姓名在动作后和明确的来去方向，不能截断否定、引语、问句或趋向补语',()=>{
  const start=base([])
  for(const quote of ['你独自来到韩映雪面前','韩映雪迎着风雪向你走了过来','你在谷口与韩映雪会合','你终于见到了韩映雪','韩映雪走上前']){
    const s=session({previousStat:start})
    plan(s,{refs:[han]})
    assert.deepEqual(finish(s,quote+'。',[{id:han,status:'在场',quote}]).presentNpcIds,[han],quote)
  }
  for(const [body,quote,status='在场'] of [
    ['你并没有来到韩映雪面前。','来到韩映雪面前'],
    ['如果你来到韩映雪面前。','你来到韩映雪面前'],
    ['更夫说，你来到韩映雪面前。','你来到韩映雪面前'],
    ['你来到韩映雪面前？','你来到韩映雪面前'],
    ['你见到了韩映雪的弟子。','你见到了韩映雪的弟子'],
    ['你见到了韩映雪的弟子。','你见到了韩映雪'],
    ['你叫韩映雪走来。','韩映雪走来'],
    ['你在传音中听到韩映雪走来。','韩映雪走来'],
    ['你遥望韩映雪的身旁。','韩映雪的身旁'],
    ['韩映雪走了过来。','韩映雪走了','离场'],
    ['你问韩映雪。她没入林中。','她没入林中','离场']
  ]){
    const s=session({previousStat:status==='在场'?start:base()})
    plan(s,{refs:[han]})
    s.buildSettlementUserMessage(body)
    assert.equal(review(s,[{id:han,status,quote}]).accepted,false,body)
  }
})
test('退回时可提示连续两句中的同人离场动作，不自动改名单',()=>{
  for(const text of ['韩映雪点头，随后她没入风雪','韩映雪颔首。她转身向山腰走去']){
    const s=session({previousStat:base()})
    plan(s,{refs:[han]})
    s.buildSettlementUserMessage('听说韩映雪已经离开。'+text+'。')
    const bad=review(s,[{...leave,quote:'韩映雪'}])
    assert.equal(bad.accepted,false)
    assert.ok(bad.hint.includes(text),bad.hint)
    assert.deepEqual(state(s).presentNpcIds,[han])
    assert.ok(review(s,[{...leave,quote:text}]).accepted)
    assert.deepEqual(s.getCommitCandidate().finalSave.presentNpcIds,[])
  }
})
