import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createPlanDTurnSession,PLAN_D_PLANNER_TOOLS} from './cultivation-remake/src/slice-session.mjs'

const read=n=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const make=opts=>createPlanDTurnSession(data,opts)
const copy=x=>JSON.parse(JSON.stringify(x))
const state=s=>s.exportRecoveryDraft().stagedSave
const han='npc_fj_04_002', li='npc_enemy_li'
const skip=id=>({id,主要:{类型:'跳过'},额外:{类型:'跳过'}})
const open=(s,ids,battleType='切磋')=>s.execPlannerTool('create_battle',{battleType,participants:ids.map((id,i)=>({id,team:i+1}))})
const play=(s,args={})=>s.execPlannerTool('advance_battle',args)
const inspect=s=>s.execPlannerTool('inspect_battle',{}).result

test('规划只开放通用战斗参数。不能省略对手、越权改骰、将离场人物或未准备的角色拉入战局',()=>{
  const tools=new Map(PLAN_D_PLANNER_TOOLS.map(t=>[t.function.name,t.function.parameters]))
  assert.ok(tools.has('create_battle') && tools.has('inspect_battle'))
  assert.equal(tools.get('advance_battle').properties.allyJoin,undefined)
  const s=make(), before=state(s)
  assert.equal(inspect(s).状态,'未开战')
  for (const ids of [['player',han,han],[li,'player'],['player','npc_fj_04_004'],['player','__proto__']])
    assert.equal(open(s,ids).accepted,false)
  assert.equal(s.execPlannerTool('create_battle',{battleType:'切磋',participants:[{id:'player',team:1},{id:han,team:1}]}).accepted,false)
  for (const args of [{},{rounds:1,battleType:'死斗'},{rounds:1,participants:[]}]) assert.equal(play(s,args).accepted,false)
  assert.ok(open(s,['player',han]).accepted)
  for (const args of [{rounds:0},{rounds:21},{rounds:2.5},{种子:1},{orders:[skip(han),skip(han)]},
      {orders:[{id:'player',主要:{类型:'攻击',目标:li}}]},{orders:[skip(li)]},
      {orders:[{id:'player',主要:{类型:'攻击',目标:han,燃血:true}}]},
      {orders:[{id:'player',战斗目标:{类型:'护卫',目标:han}}]},
      {orders:[{id:'player',准备:{装备栏:{武器一:'并不存在'}}}]},
      {event:'接受求饶'},{rounds:1,battleType:'切磋',allyJoin:true}])
    assert.equal(play(s,args).accepted,false,JSON.stringify(args))
  assert.deepEqual(state(s),before)
  assert.equal(s.getStats().battleExecCount,0)
  const absent=make({previousStat:{...before,presentNpcIds:[]}})
  assert.equal(open(absent,['player',han]).accepted,false)
  const dead=copy(before)
  dead.人物.韩映雪.资源池.气血损失=900000
  assert.equal(open(make({previousStat:{...dead,presentNpcIds:[han]}}),['player',han]).accepted,false)
})

test('同楼新登场人物先试编队，出手才入战。恢复草稿和跨楼存档保留身份、指令、战况和实际轮次',()=>{
  const s=make(), before=state(s)
  const {id}=s.execPlannerTool('prepare_character',{create:{姓名:'温七',L:4}}).result
  const draft=open(s,['player',id])
  assert.equal(draft.result.elapsedSeconds,0)
  assert.deepEqual(state(s),before)
  assert.equal(inspect(s).状态,'待推进')
  assert.ok(draft.result.玩家.装备.some(x=>x.id===before.人物.沈青舟.战斗配装.装备栏.武器一))
  assert.deepEqual(draft.result.participants,[{id:'player',name:'沈青舟',team:1},{id,name:'温七',team:2}])
  const orders=[{id:'player',主要:{类型:'干扰',目标:id},额外:{类型:'跳过'},战斗目标:{类型:'拖延'},准备:{格挡策略:'禁止'}},skip(id)]
  const first=play(s,{rounds:1,orders})
  assert.equal(first.roundsSettled,1,first.error)
  assert.match(first.roundReports[0],/干扰 → 温七/)
  assert.doesNotMatch(first.roundReports[0],/厉无常|韩映雪/)
  assert.equal(state(s).战况.参战.沈青舟.战斗目标.类型,'拖延')
  assert.equal(state(s).人物.沈青舟.战斗配装.格挡策略,'禁止')
  assert.equal(state(s).人物.温七.人物ID,id)
  assert.deepEqual(play(s,{orders,rounds:1}),first)
  assert.equal(play(s,{rounds:2}).accepted,false)
  assert.equal(open(s,['player',han]).accepted,false)
  assert.equal(s.getStats().battleExecCount,1)
  const handoff=characters=>s.execPlannerTool('submit_plan_handoff',{
    scene:{presentNpcIds:[id]},elapsedSeconds:0,refs:{characters},
    beats:[{order:1,summary:'二人切磋。',panelId:first.panelId}],stopAt:'一招后'
  })
  assert.equal(handoff([]).accepted,false)
  assert.ok(handoff([{id,fields:['appearance','manner']}]).accepted)
  assert.match(s.getGeminiBriefText(),/队伍2·温七/)
  const rawProse='温七拱手。<character_profile id="'+id+'"><appearance>左眉有疤</appearance></character_profile>二人交手。<panel id="1"/>'
  const t=make({restoredDraft:copy(s.exportRecoveryDraft({rawProse}))})
  assert.doesNotMatch(t.buildSettlementUserMessage(rawProse),/厉无常气血/)
  const reviewed=t.execSettlementTool('submit_settlement',{verdict:'OK',appearanceReviews:[{id,quote:'温七拱手'}]})
  assert.ok(reviewed.accepted,reviewed.error)
  const previousStat=copy(t.getCommitCandidate().finalSave)
  assert.equal(previousStat.人物.温七.npc信息.外貌,'左眉有疤')
  assert.deepEqual(previousStat.人物.温七.资源池,copy(state(s).人物.温七.资源池))
  assert.equal(t.getStats().battleExecCount,0)
  const next=make({previousStat})
  assert.ok(next.buildPlanningUserMessage().includes(id))
  assert.equal(inspect(next).已过轮数,1)
  assert.equal(open(next,['player',han]).accepted,false)
  assert.equal(play(next,{rounds:1,battleType:'切磋',allyJoin:false}).accepted,false)
  const unit=inspect(next).participants.find(p=>p.id.startsWith('unit:'))
  const r=play(next,{orders:[skip(unit.id),{...skip('player'),战斗目标:{类型:'自主'}},skip(id)]})
  assert.equal(r.elapsedSeconds,1,r.error)
  assert.match(r.roundReports[0],/第 2 秒/)
  assert.ok(r.roundReports[0].includes(unit.name+'：跳过'))
  assert.equal(state(next).战况.已过轮数,2)
  assert.equal(state(next).战况.参战.沈青舟.战斗目标,null)
  assert.equal(state(next).人物.温七.人物ID,id)
})

test('按本场对手身份遮蔽备用装备。只引用亮出的佩剑，点名未亮出的装备也不写入正文简报',()=>{
  const previousStat=state(make()), p=previousStat.人物.韩映雪
  previousStat.presentNpcIds=[han]
  const key=p.战斗配装.装备栏.武器一, spare='韩映雪/备用'
  previousStat.物品库[spare]={...previousStat.物品库[p.持有.装备[key].物品ID],名称:'寒潭暗剑',描述:'隐匿在储物袋的短剑'}
  p.持有.装备[spare]={...p.持有.装备[key],物品ID:spare}
  const s=make({previousStat})
  assert.doesNotMatch(JSON.stringify(open(s,['player',han])),/寒潭暗剑/)
  const r=play(s,{orders:[skip('player'),{...skip(han),准备:{装备栏:{武器一:key}}}]})
  assert.equal(r.roundsSettled,1,r.error)
  const plan=s.execPlannerTool('submit_plan_handoff',{
    scene:{presentNpcIds:[han]},refs:{characters:[{id:han,fields:['appearance']}],
      mvu:['飞雪重剑','寒潭暗剑'].map(key=>({owner:'韩映雪',key}))},
    beats:[{order:1,summary:'二人试招。',panelId:r.panelId}],stopAt:'一招后'
  })
  assert.ok(plan.accepted,plan.error)
  assert.match(s.getGeminiBriefText(),/飞雪重剑/)
  assert.doesNotMatch(s.getGeminiBriefText(),/寒潭暗剑|隐匿在储物袋的短剑/)
  assert.ok(s.getStats().securityLog.some(x=>x.includes('寒潭暗剑')))
})

test('观战只由 NPC 交手，首轮命令不重复执行。跨楼停战不多算一秒',()=>{
  const s=make(), before=state(s)
  const roster=open(s,[han,li]).result
  assert.equal(roster.玩家,undefined)
  assert.equal(JSON.stringify(roster).includes('藏雪'),false)
  const r=play(s,{rounds:2,orders:[skip(han),skip(li)]})
  assert.equal(r.roundsSettled,2,r.error)
  assert.match(r.roundReports[0],/韩映雪：跳过/)
  assert.doesNotMatch(r.roundReports[1],/主要\] 韩映雪：跳过/)
  assert.deepEqual(Object.keys(r.postStatus),['韩映雪','厉无常'])
  assert.doesNotMatch(s.getStats().panelsById[r.panelId].summary,/沈青舟/)
  assert.deepEqual(state(s).人物.沈青舟.资源池,before.人物.沈青舟.资源池)
  const previousStat=state(s), t=make({previousStat})
  assert.equal(play(t,{event:'接受求饶'}).accepted,false)
  const end=play(t,{event:'停战'})
  assert.equal(end.ending.结束原因,'停战')
  assert.equal(end.roundsSettled,0)
  assert.equal(end.elapsedSeconds,0)
  assert.deepEqual(state(t).时间,previousStat.时间)
  assert.equal(state(t).战况,undefined)
})

test('三队混战保留各自阵营。遇险试算零耗时、无战报，本楼不可绕过暂停',()=>{
  const s=make()
  assert.ok(open(s,['player',han,li],'死斗').accepted)
  const r=play(s,{orders:['player',han,li].map(skip)})
  assert.deepEqual(r.participants.map(x=>x.team),[1,2,3])
  const previousStat=state(s)
  previousStat.战况.环境伤害=[{名称:'雪崩',大境界:'大乘',目标:['沈青舟']}]
  const t=make({previousStat}), before=state(t)
  const pause=play(t,{rounds:20})
  assert.equal(pause.stopReason,'玩家遇险')
  assert.equal(pause.elapsedSeconds,0)
  assert.equal(pause.roundReports,undefined)
  assert.deepEqual(play(t),pause)
  assert.deepEqual(state(t),before)
  const manual=make({previousStat})
  assert.equal(play(manual).elapsedSeconds,1)
  assert.equal(manual.getStats().battleExecCount,1)
})

test('引擎判定的求饶跨楼保留。接受不消耗时间、不造战利品，拒绝按原战况续战',()=>{
  const s=make()
  open(s,['player',han],'死斗')
  const first=play(s,{orders:[skip('player'),skip(han)]})
  const save=state(s), p=save.人物.韩映雪
  save.战况.参战.韩映雪.战斗意愿='惜命'
  p.资源池.战斗状态.push({名称:'致残',层数:3,效果:{}})
  p.属性.机敏=5
  p.资源池.气血损失=Math.round(first.postStatus.韩映雪.maxHp/2)
  const t=make({previousStat:save}), ask=play(t)
  assert.equal(ask.待回应?.求饶者,'韩映雪')
  const previousStat=copy(state(t)), u=make({previousStat})
  assert.deepEqual(inspect(u).待回应,ask.待回应)
  assert.match(u.buildPlanningUserMessage(),/待回应的求饶/)
  assert.equal(play(u).accepted,false)
  const end=play(u,{event:'接受求饶'})
  assert.equal(end.ending.结束原因,'求饶获准')
  assert.equal(end.ending.俘虏,undefined)
  assert.equal(end.elapsedSeconds,0)
  assert.equal(state(u).战况,undefined)
  const v=make({previousStat})
  assert.equal(play(v,{event:'拒绝求饶'}).elapsedSeconds,1)
  assert.equal(state(v).战况?.待回应,undefined)
})
