import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {生成装备成品} from './cultivation-remake/lib/equipment/generate.mjs'
import {取样} from './cultivation-remake/lib/crafting/names.mjs'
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

test('人物被俘后战内跨楼保留拘禁，终局只留俘虏关系和只读清单',()=>{
  const ids=['player',han,li],previousStat=state(make())
  previousStat.presentNpcIds=[han,li]
  delete previousStat.人物.沈青舟.出战配置
  delete previousStat.人物.厉无常.出战配置
  const s=make({previousStat})
  assert.ok(open(s,ids,'死斗').accepted)
  assert.equal(play(s,{orders:ids.map(skip)}).ended,false)
  const before=state(s)
  before.人物.韩映雪.资源池.常规状态.push({名称:'强化',类型:'强化',显示名:'擒拿',层数:2,效果:{俘获判定:'+100'}})
  const t=make({previousStat:before})
  const capture=play(t,{orders:[skip('player'),{...skip(han),主要:{类型:'俘获',目标:'player'}},skip(li)]})
  assert.equal(capture.ended,false,capture.error)
  assert.equal(state(t).战况.参战.沈青舟.离场,'被俘获')
  const restrained=x=>x.人物.沈青舟.资源池.常规状态.find(e=>e.名称==='被拘禁')
  assert.equal(restrained(state(t)).来源,'韩映雪')
  assert.ok(t.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:[han,li]},
    beats:[{order:1,summary:'沈青舟被俘',panelId:capture.panelId}],stopAt:'交手未止'}).accepted)
  t.buildSettlementUserMessage('韩映雪擒住了沈青舟。<panel id="1"/>')
  assert.ok(t.execSettlementTool('submit_settlement',{verdict:'OK'}).accepted)
  const next=copy(t.getCommitCandidate().finalSave)
  assert.equal(restrained(next).来源,'韩映雪')
  next.战况.环境伤害=[{名称:'落雷',大境界:'大乘',目标:['厉无常']}]
  const u=make({previousStat:next})
  assert.equal(play(u,{orders:[skip('player')]}).accepted,false)
  const end=play(u,{orders:[skip(han),skip(li)]})
  assert.equal(end.ended,true,end.error)
  assert.deepEqual(end.ending.俘虏,[{名称:'沈青舟',俘获者:'韩映雪'}])
  assert.equal(restrained(state(u)),undefined)
  assert.equal(u.getStats().panelsById[end.panelId].loot.只读,true)
  assert.equal(restrained(next).来源,'韩映雪')
})

test('查询阵法后可用阵法或维持者 ID 手动破阵、普通攻阵，错令不走时钟',()=>{
  const previousStat=state(make())
  previousStat.presentNpcIds=[han]
  delete previousStat.人物.沈青舟.出战配置
  previousStat.功法库.守山阵={名称:'守山阵',描述:'借山势化解冲击。',类型:'阵法',五行:'土',大境界:'炼气',品质:'凡',
    基础数值:{灵气容量:20,坚韧度:4},特殊效果:[{触发:'运转时',修正:'减免',数值:'+3'}]}
  previousStat.人物.韩映雪.持有.功法.push('守山阵')
  const s=make({previousStat})
  assert.ok(open(s,['player',han]).accepted)
  const first=play(s,{orders:[skip('player'),{...skip(han),额外:{类型:'结阵',功法:'守山阵'}}]})
  assert.equal(first.ended,false,first.error)
  const second=make({previousStat:copy(state(s))})
  assert.equal(play(second,{orders:[skip('player'),skip(han)]}).ended,false)
  const next=copy(state(second)),[id]=Object.keys(next.战况.阵法)
  next.人物.沈青舟.资源池.常规状态.push({名称:'强化',类型:'强化',显示名:'凝神',层数:2,效果:{命中:'+100'}})
  for (const 目标 of [id,han]) for (const 破阵 of [true,false]) {
    const t=make({previousStat:next}),before=state(t)
    assert.deepEqual(inspect(t).阵法,[{id,team:2,维持者:[han]}])
    const order=主要=>play(t,{orders:[{...skip('player'),主要},skip(han)]})
    const attack={类型:'攻击',目标,方式:'破阵'}
    for (const bad of [{目标:'不存在'},{目标:'player'},{功法:'守山阵'},{类型:'干扰'},
        {类型:'精准',部位:'头部'},{目标类型:'阵法',方式:'幻术'}])
      assert.equal(order({...attack,...bad}).accepted,false)
    assert.equal(play(t,{orders:[{...skip(han),主要:attack}]}).accepted,false)
    assert.deepEqual(state(t),before)
    const r=order(破阵?attack:{...attack,方式:'近身',目标类型:'阵法'})
    assert.equal(r.elapsedSeconds,1,r.error)
    assert.ok(r.roundReports[0].includes(' → '+id+'·守山阵'))
    assert.equal(r.roundReports[0].includes('破阵 → '),破阵)
    assert.match(r.roundReports[0],/守山阵 · 阵破/)
    assert.equal(inspect(t).阵法,undefined)
    assert.equal(state(t).人物.韩映雪.资源池.气血损失,0)
  }
})

test('以伤换伤仅接受本楼玩家的肯定声明，模型伪造、否定、讨论、错目标与跨楼沿用均拒绝',()=>{
  const exchange={类型:'以伤换伤',目标:han,方式:'近身'}
  const args={orders:[{...skip('player'),主要:exchange},skip(han)]}
  for(const playerInput of ['正常交手。','我不要以伤换伤','我不会放弃防御，以伤换伤','什么是以伤换伤？',
      '以伤换伤？','如果他出手，我就以伤换伤','韩映雪说：“以伤换伤！”','我与厉无常以伤换伤',
      '我放弃以伤换伤，改用普攻。','我与「韩映雪」以伤换伤可以吗？','我用「以伤换伤」这本书换灵石。',
      '本轮我与「厉无常」以伤换伤，施展咒术功法「听雨法印」，额外动作对「韩映雪」用药。']){
    const s=make({playerInput}),before=state(s)
    assert.ok(open(s,['player',han]).accepted)
    assert.match(play(s,args).error,/明确声明/)
    assert.equal(play(s,{...args,玩家声明以伤换伤:true}).accepted,false)
    assert.equal(play(s,{...args,玩家输入:'以伤换伤'}).accepted,false)
    assert.deepEqual(state(s),before)
  }
  for(const playerInput of ['以伤换伤！','我放弃防御，以伤换伤。','我本轮放弃防御与韩映雪以伤换伤。',
      '我要对韩映雪以伤换伤的使用某个功法。','本轮我与「韩映雪」以伤换伤，徒手近身攻击，额外动作跳过。']){
    const s=make({playerInput})
    assert.ok(open(s,['player',han]).accepted)
    assert.equal(play(s,{orders:[{id:han,主要:{...exchange,目标:'player'}}]}).accepted,false)
    assert.equal(play(s,{orders:[{id:'player',主要:{...exchange,目标:'player'}}]}).accepted,false)
    const r=play(s,args)
    assert.equal(r.elapsedSeconds,1,r.error)
    assert.match(r.roundReports[0],/沈青舟本轮放弃闪避和格挡/)
    assert.deepEqual(play(s,args),r)
    const next=make({previousStat:copy(state(s)),playerInput:'继续。'})
    assert.match(play(next,args).error,/明确声明/)
  }
})

test('指定足部高跟鞋出招按装备实例结算，同名备用鞋和手持武器不串用',()=>{
  const previousStat=state(make()),hero=previousStat.人物.沈青舟
  previousStat.presentNpcIds=[han]
  const shoes=生成装备成品({L:2,Q:2,名称:'踏雪穿云',位置:'足部',子类:'刀剑',倾向:'进攻',攻击动作:{近身:'以鞋跟踢刺'}},
    {随机:取样(['鞋跟试招'])})
  previousStat.物品库.鞋样=shoes
  const id='装备/鞋/二',sword=hero.战斗配装.装备栏.武器一
  for(const key of ['装备/鞋/一',id])hero.持有.装备[key]={物品ID:'鞋样',完整度:100}
  hero.战斗配装.装备栏.足部={装备ID:id,进攻设置:'指定使用'}
  const playerInput='本轮我用足部装备「踏雪穿云」（以鞋跟踢刺），近身攻击「韩映雪」，额外动作跳过。'
  const s=make({previousStat,playerInput})
  const start=open(s,['player',han])
  assert.ok(start.accepted,start.error)
  const choices=inspect(s).玩家.进攻装备.filter(g=>g.名称==='踏雪穿云')
  assert.deepEqual(choices,[{id,槽位:'足部',名称:shoes.名称,攻击动作:shoes.攻击动作,进攻设置:'指定使用'}])
  const r=play(s,{orders:[{...skip('player'),主要:{类型:'攻击',目标:han,方式:'近身',装备:choices[0].id}},skip(han)]})
  assert.equal(r.roundsSettled,1,r.error)
  assert.match(r.roundReports[0],/踏雪穿云/)
  assert.doesNotMatch(r.roundReports[0],/指定装备不可用|徒手|赤霞玉折扇/)
  assert.equal(state(s).人物.沈青舟.战斗配装.装备栏.武器一,sword)
  hero.战斗配装.装备栏.足部.进攻设置='禁止使用'
  const blocked=make({previousStat})
  assert.ok(open(blocked,['player',han]).accepted)
  assert.equal(inspect(blocked).玩家.进攻装备.some(g=>g.id===id),false)
})

test('换伤和御物功法、武器、用药在同一条玩家草稿中结算',()=>{
  const playerInput='我先退开半步。\n本轮我与「韩映雪」以伤换伤，御使「赤霞玉折扇」施展御物功法「霁月御灵法」，额外动作对自己使用一份「金露护体丹」。'
  const s=make({playerInput})
  assert.ok(open(s,['player',han]).accepted)
  const p=inspect(s).玩家
  const r=play(s,{orders:[{id:'player',
    主要:{类型:'以伤换伤',目标:han,方式:'御物',装备:p.战斗配装.装备栏.武器一,功法:p.功法.find(a=>a.名称==='霁月御灵法').id},
    额外:{类型:'使用',目标:'player',物品:p.物品.find(a=>a.名称==='金露护体丹').id}
  },skip(han)]})
  assert.equal(r.elapsedSeconds,1,r.error)
  assert.match(r.roundReports[0],/沈青舟本轮放弃闪避和格挡/)
  assert.match(r.roundReports[0],/赤霞玉折扇.*霁月御灵法 → 韩映雪/)
  assert.match(r.roundReports[0],/额外.*金露护体丹.*剩余 0/)
})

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
    elapsedSeconds:0,scene:{presentNpcIds:[han]},refs:{characters:[{id:han,fields:['appearance']}],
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

test('观战、参战和等待同一秒，中毒耗层、伤害和旁观寿元一致',()=>{
  for(const ids of [[han,li],['player',han],null]){
    const previousStat=state(make())
    previousStat.presentNpcIds=[han,li]
    previousStat.人物.沈青舟.资源池.常规状态=[{名称:'中毒',层数:7,来源:'韩映雪',效果:{}}]
    const s=make({previousStat})
    if(ids) assert.ok(open(s,ids).accepted)
    const r=ids ? play(s,{rounds:1,orders:ids.map(skip)}) :
      s.execPlannerTool('advance_scene',{step:1,mode:'wait',duration:{value:1,unit:'秒'}})
    assert.ok(r.panelId,r.error)
    const {沈青舟:p,韩映雪:n}=state(s).人物
    assert.equal(p.资源池.常规状态[0].层数,6)
    assert.equal(p.资源池.气血损失,7)
    assert.equal(n.寿元.年内已过秒,1)
    assert.equal(p.寿元.年内已过秒,1)
  }
})

test('玩家余寿一秒，连续托管预停并撤销试算，手动单轮如实寿尽',()=>{
  const previousStat=state(make()), life=previousStat.人物.沈青舟.寿元
  previousStat.presentNpcIds=[han,li]
  Object.assign(life,{年龄:life.寿命-1,年内已过秒:31535999})
  for(const rounds of [1,3]){
    const s=make({previousStat}), ids=['player',han]
    assert.ok(open(s,ids).accepted)
    const r=play(s,{rounds,orders:ids.map(skip)})
    assert.equal(r.roundsSettled,rounds===1?1:0)
    assert.equal(r.stopReason,'玩家遇险')
    if(rounds===1) assert.equal(r.玩家死亡.死因,'寿尽')
    else assert.deepEqual(state(s).人物.沈青舟.寿元,life)
  }
})

test('出战灵兽跨楼结转，零秒停战不漏秒，手动第二秒寿尽，托管提前预停',()=>{
  const ids=['player',han],orders=ids.map(skip)
  for(const mode of ['停战','跨楼','连续']){
    const previousStat=state(make())
    previousStat.presentNpcIds=[han,li]
    const pet=x=>x.人物.沈青舟.持有.灵兽.乘风
    const life=pet(previousStat).寿元
    Object.assign(life,{年龄:life.寿命-1,年内已过秒:31535998})
    let s=make({previousStat})
    assert.ok(open(s,ids).accepted)
    const r=play(s,{orders,rounds:mode==='连续'?2:1})
    assert.ok(r.panelId,r.error)
    if(mode==='连续'){
      assert.equal(r.stopReason,'同伴遇险')
      assert.equal(r.elapsedSeconds,1)
      assert.equal(state(s).战况.出战记录.乘风.待结秒,1)
      assert.equal(state(s).战况.参战.乘风.离场,undefined)
    }
    {
      assert.ok(s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:[han,li]},
        beats:[{order:1,summary:'一招',panelId:r.panelId}],stopAt:'停手'}).accepted)
      s.buildSettlementUserMessage('韩映雪与沈青舟交锋一招。<panel id="1"/>')
      assert.ok(s.execSettlementTool('submit_settlement',{verdict:'OK'}).accepted)
      s=make({previousStat:copy(s.getCommitCandidate().finalSave)})
      const next=play(s,mode==='停战'?{event:'停战'}:{orders})
      assert.ok(next.panelId,next.error)
    }
    const end=state(s)
    if(mode==='停战') assert.equal(pet(end).寿元.年内已过秒,31535999)
    else {
      if(end.战况) {
        assert.equal(end.战况.参战.乘风.离场,'寿尽')
        const ended=make({previousStat:{...end,presentNpcIds:[han,li]}})
        assert.ok(play(ended,{event:'停战'}).ended)
        s=ended
      }
      assert.equal(!!pet(state(s)),false)
    }
  }
})

test('交锋退回区分未排阵、已排阵和已有战报，修订交接不再打一次',()=>{
  const ids=['player',li],s=make({playerInput:'我和厉无常切磋一轮。我放出乘风，他放出藏雪。记下各自的随行。'})
  const hand=panelId=>s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,stopAt:'等待回应',
    scene:{presentNpcIds:[li]},refs:{characters:[{id:li}]},
    beats:[{order:1,summary:'双方切磋一轮。',panelId}]})
  assert.match(hand('').下一步,/先 create_battle/)
  assert.ok(open(s,ids).accepted)
  assert.match(hand('').下一步,/只调 advance_battle/)
  const r=play(s,{orders:ids.map(skip)})
  assert.equal(r.roundsSettled,1)
  const after=state(s)
  assert.match(hand('').下一步,/1·战报/)
  assert.ok(hand(r.panelId).accepted)
  assert.deepEqual(state(s).时间,after.时间)
  const check=s.buildSettlementUserMessage('你放出灵兽乘风，厉无常放出傀儡藏雪。双方防守一轮。<panel id="1"/>')
  assert.match(check,/按战报记入事件摘要.*乘风.*藏雪/)
})
