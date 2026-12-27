import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createPlanDTurnSession, PLAN_D_PLANNER_TOOLS} from './cultivation-remake/src/slice-session.mjs'
import {renderProseWithBattlePanels} from './cultivation-remake/src/host-tt.mjs'
import {生成装备} from './cultivation-remake/lib/equipment/generate.mjs'

const read=name=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+name+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const reload=x=>JSON.parse(JSON.stringify(x))
const session=opts=>createPlanDTurnSession(data,{playerInput:'在此停留片刻',...opts})
const state=s=>s.exportRecoveryDraft().stagedSave
const plan=(s,seconds,...ids)=>s.execPlannerTool('submit_plan_handoff',{
  elapsedSeconds:seconds, scene:{},stopAt:'到此为止',
  beats:(ids.length?ids:['']).map((panelId,i)=>({order:i+1,summary:'场景'+i,panelId}))
})
const wait={mode:'wait',step:1,duration:{unit:'时辰',value:1}}
const local={mode:'local',step:1,specificPlace:'迎客堂',duration:{unit:'分',value:15}}
const sit={step:1,duration:{unit:'月',value:1}}
const travel={step:1,mode:'travel',method:'御空',nodeId:'loc_fj_04_017'}
const battle={rounds:1,battleType:'切磋',allyJoin:false}
function commit(s,prose='一段正文') {
  s.buildSettlementUserMessage(prose)
  assert.equal(s.execSettlementTool('submit_settlement',{verdict:'OK'}).accepted,true)
  return reload(s.getCommitCandidate())
}

test('散功卸下越阶装备、停止越阶功法，恢复草稿和再读档后仍能打坐',()=>{
  const s=session({playerInput:'我决定散功重修'}),before=state(s),p=before.人物.沈青舟
  const name='disperse_cultivation',args={toName:'沈青舟'}
  for(const tool of ['check_retraining',name,'replace_spiritual_root'])
    assert.ok(PLAN_D_PLANNER_TOOLS.some(t=>t.function.name===tool))
  const preview=s.execPlannerTool('check_retraining',args)
  assert.ok(preview.accepted,preview.error)
  assert.equal(s.execPlannerTool(name,{step:1,...args,toRealm:'筑基'}).accepted,false)
  assert.deepEqual(state(s),before)
  const first=s.execPlannerTool(name,{step:1,...args})
  assert.ok(first.accepted,first.error)
  assert.deepEqual(s.execPlannerTool(name,{step:1,...args}),first)
  assert.deepEqual(preview.result.重修,first.result.重修)
  assert.equal(first.result.elapsedSeconds,0)
  assert.equal(first.result.重修.余寿,100)
  assert.ok(plan(s,0,'1').accepted)
  assert.match(s.getGeminiBriefText(),/散功结算后.*<panel id="1"/)
  const prose='修为散尽，重归炼气。<panel id="1"/>'
  const restored=session({restoredDraft:reload(s.exportRecoveryDraft({rawProse:prose}))})
  const pkg=commit(restored,prose),el={}
  renderProseWithBattlePanels(el,prose,'',1,pkg.panels)
  assert.match(el.innerHTML,/散功结算.*沈青舟.*炼气前期.*剩余 100 年.*停运.*卸回背包/)
  const next=session({previousStat:pkg.finalSave}),a=state(next).人物.沈青舟
  assert.deepEqual(a.持有.装备,p.持有.装备)
  assert.deepEqual(a.持有.功法,p.持有.功法)
  assert.deepEqual(a.属性,p.先天属性)
  assert.deepEqual(a.战斗配装.装备栏,{})
  assert.deepEqual(a.运转功法,{心法:null,护体:null,身法:null})
  assert.equal(a.境界.大境界,'炼气')
  assert.equal(a.寿元.寿命,p.寿元.年龄+100)
  assert.equal(a.修炼进度.修炼进度,0)
  const more=next.execPlannerTool('meditate',sit)
  assert.ok(more.accepted,more.error)
  assert.ok(state(next).人物.沈青舟.修炼进度.修炼进度>0)
})

test('散功后当楼可以按新境界参战，交战中不能再散功或摘取灵根',()=>{
  const s=session(),toName='沈青舟'
  assert.ok(s.execPlannerTool('disperse_cultivation',{step:1,toName}).accepted)
  const fight=s.execPlannerTool('advance_battle',battle)
  assert.equal(fight.roundsSettled,1)
  const before=state(s)
  assert.ok(before.战况)
  assert.equal(before.人物.沈青舟.修炼进度.大境界,'炼气')
  assert.deepEqual(before.人物.沈青舟.战斗配装.装备栏,{})
  assert.equal(s.execPlannerTool('disperse_cultivation',{step:2,toName}).accepted,false)
  assert.equal(s.execPlannerTool('replace_spiritual_root',{step:2,toName,fromName:'厉无常'}).accepted,false)
  assert.deepEqual(state(s),before)
})

test('换根以在场人物为准，只结算一次。被摘取者跨楼保持失根死亡且不能再参战',()=>{
  const s=session({playerInput:'已取到厉无常的灵根，给韩映雪换根'}),before=state(s)
  const name='replace_spiritual_root',args={fromName:'厉无常',toName:'韩映雪'}
  const absent=session({previousStat:{...before,presentNpcIds:['npc_fj_04_002']}})
  assert.equal(absent.execPlannerTool('check_retraining',args).accepted,false)
  assert.equal(absent.execPlannerTool(name,{step:1,...args}).accepted,false)
  const preview=s.execPlannerTool('check_retraining',args)
  assert.ok(preview.accepted,preview.error)
  assert.deepEqual(state(s),before)
  const first=s.execPlannerTool(name,{step:1,...args})
  assert.ok(first.accepted,first.error)
  assert.equal(first.result.status,'interrupted')
  assert.deepEqual(first.result.重修,preview.result.重修)
  assert.deepEqual(s.execPlannerTool(name,{...args,step:1}),first)
  assert.equal(s.execPlannerTool('meditate',{...sit,step:2}).accepted,false)
  assert.equal(s.execPlannerTool('advance_battle',battle).accepted,false)
  const result=s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:['npc_fj_04_002','npc_enemy_li']},
    stopAt:'换根结束',beats:[{order:1,summary:'换灵根',panelId:'1'}]})
  assert.ok(result.accepted,result.error)
  assert.match(s.getGeminiBriefText(),/厉无常被摘取灵根，当场死亡/)
  const prose='换根已毕。<panel id="1"/>',pkg=commit(s,prose),el={}
  renderProseWithBattlePanels(el,prose,'',1,pkg.panels)
  assert.match(el.innerHTML,/换灵根结算.*韩映雪.*三灵根.*厉无常.*当场死亡/)
  assert.deepEqual(pkg.finalSave.presentNpcIds,['npc_fj_04_002'])
  const next=session({previousStat:pkg.finalSave}),after=state(next).人物
  assert.deepEqual(after.韩映雪.灵根,before.人物.厉无常.灵根)
  assert.deepEqual(after.韩映雪.属性,before.人物.韩映雪.先天属性)
  assert.equal(after.厉无常.灵根.品阶,'无灵根')
  assert.ok(after.厉无常.资源池.气血损失>0)
  assert.equal(next.execPlannerTool('advance_battle',battle).accepted,false)
  assert.equal(next.execPlannerTool(name,{...args,step:1}).accepted,false)
})

test('凡人换根复用首次入道结算，面板与跨楼存档只增寿一次',()=>{
  const save=state(session()),a=save.人物.沈青舟
  save.presentNpcIds=['npc_enemy_li']
  a.灵根={品阶:'未检测',五行:['未知']}
  a.寿元={年龄:16,寿命:100,年内已过秒:217}
  a.属性={...a.先天属性}
  a.运转功法={}
  a.战斗配装.装备栏={}
  Object.assign(a.修炼进度,{大境界:'凡人',小境界:'凡人',修炼进度:0})
  const s=session({previousStat:save}),args={step:1,fromName:'厉无常',toName:'沈青舟'}
  const first=s.execPlannerTool('replace_spiritual_root',args)
  assert.ok(first.accepted,first.error)
  assert.deepEqual(s.execPlannerTool('replace_spiritual_root',args),first)
  assert.ok(plan(s,0,'1').accepted)
  assert.match(s.getGeminiBriefText(),/引气入体.*炼气前期/)
  const prose='引气入体。<panel id="1"/>',pkg=commit(s,prose),el={}
  renderProseWithBattlePanels(el,prose,'',1,pkg.panels)
  assert.match(el.innerHTML,/凡人.*炼气前期.*首次引气入体.*增寿 10 年/)
  const next=session({previousStat:pkg.finalSave}),player=state(next).人物.沈青舟
  assert.deepEqual(player.寿元,{年龄:16,寿命:110,年内已过秒:217})
  assert.equal(player.修炼进度.大境界,'炼气')
  assert.equal(player.修炼进度.修炼进度,0)
  assert.deepEqual(player.灵根,save.人物.厉无常.灵根)
  assert.equal(next.execPlannerTool('attempt_breakthrough',{step:1}).accepted,false)
})

test('天谴已满仍能传功与夺灵。面板说明零收益，跨楼仅来源变化',()=>{
  const previousStat=state(session())
  previousStat.presentNpcIds=['npc_fj_04_002']
  previousStat.人物.沈青舟.修炼进度.天谴=100
  for (const method of ['transfer_cultivation','drain_cultivation']) {
    const s=session({previousStat}),args={step:1,fromName:'韩映雪',toName:'沈青舟',amount:100}
    const out=s.execPlannerTool(method,args)
    assert.ok(out.accepted,out.error)
    assert.equal(out.result.修为转移.入账,0)
    assert.equal(out.result.修为转移.来源死亡,method==='drain_cultivation')
    assert.equal(out.result.status,method==='drain_cultivation'?'interrupted':'completed')
    assert.ok(plan(s,0,'1').accepted)
    assert.match(s.getGeminiBriefText(),/须先降谴/)
    assert.match(s.getGeminiBriefText(),/天谴上限.*无法吸收/)
    const prose='收功。<panel id="1"/>',pkg=commit(s,prose),el={}
    renderProseWithBattlePanels(el,prose,'',1,pkg.panels)
    assert.match(el.innerHTML,/天谴上限.*无法吸收/)
    const next=state(session({previousStat:pkg.finalSave}))
    assert.equal(next.人物.韩映雪.修炼进度.修炼进度,0)
    assert.deepEqual(next.人物.沈青舟.修炼进度,previousStat.人物.沈青舟.修炼进度)
  }
})
test('传功试算不写档，同一步只扣一次，恢复草稿后双方进度、天谴和面板一致',()=>{
  const s=session(),before=state(s),method='transfer_cultivation'
  const args={fromName:'韩映雪',toName:'沈青舟',amount:8}
  for (const name of [method,'check_cultivation_transfer','drain_cultivation'])
    assert.ok(PLAN_D_PLANNER_TOOLS.some(t=>t.function.name===name))
  const absent=session({previousStat:{...before,presentNpcIds:[]}})
  assert.equal(absent.execPlannerTool(method,{...args,step:1}).accepted,false)
  assert.equal(absent.execPlannerTool('check_cultivation_transfer',{method,...args}).accepted,false)
  assert.equal(s.execPlannerTool('check_cultivation_transfer',{method,...args,step:1}).accepted,false)
  const check=s.execPlannerTool('check_cultivation_transfer',{method,...args})
  assert.ok(check.accepted,check.error)
  assert.equal(s.execPlannerTool(method,{...args,step:1,gain:100}).accepted,false)
  assert.deepEqual(state(s),before)
  const first=s.execPlannerTool(method,{...args,step:1})
  assert.ok(first.accepted,first.error)
  assert.equal(first.result.elapsedSeconds,0)
  assert.deepEqual(first.result.修为转移,check.result.修为转移)
  assert.equal(first.result.修为转移.来源剩余,0)
  assert.deepEqual(s.execPlannerTool(method,{step:1,...args}),first)
  assert.ok(plan(s,0,'1').accepted)
  assert.match(s.getGeminiBriefText(),/修为转移结算后.*<panel id="1"/)
  assert.match(s.getGeminiBriefText(),/仍然存活/)
  const prose='传功已毕。<panel id="1"/>'
  const restored=session({restoredDraft:reload(s.exportRecoveryDraft({rawProse:prose}))})
  const pkg=commit(restored,prose),el={}
  assert.equal(pkg.panels['1'].type,'transfer')
  renderProseWithBattlePanels(el,prose,'',1,pkg.panels)
  assert.match(el.innerHTML,/传功结算.*韩映雪.*沈青舟.*天谴/)
  const next=state(session({previousStat:pkg.finalSave}))
  assert.deepEqual(next.时间,before.时间)
  assert.equal(next.人物.韩映雪.修炼进度.修炼进度,0)
  assert.deepEqual(next.人物.韩映雪.资源池,before.人物.韩映雪.资源池)
  assert.equal(next.人物.沈青舟.修炼进度.天谴,check.result.修为转移.天谴)
  assert.equal(next.人物.沈青舟.修炼进度.修炼进度,check.result.修为转移.接收进度)
})

test('同一对人物默认吸满立停，明确抽死才继续。试算、重试、交接面板与读档一致',()=>{
  const save=state(session()),method='drain_cultivation'
  save.presentNpcIds=['npc_enemy_li']
  save.人物.沈青舟.修炼进度.修炼进度=99
  for(const untilDeath of [false,true]){
    const s=session({previousStat:save,playerInput:untilDeath?'把他抽死':'吸到修满为止'})
    const args={fromName:'厉无常',toName:'沈青舟',amount:100,...(untilDeath?{untilDeath}: {})}
    const check=s.execPlannerTool('check_cultivation_transfer',{method,...args})
    assert.ok(check.accepted,check.error)
    const receipt=s.execPlannerTool(method,{step:1,...args})
    assert.ok(receipt.accepted,receipt.error)
    assert.equal(receipt.result.status,'interrupted')
    const x=receipt.result.修为转移
    assert.deepEqual(x,check.result.修为转移)
    assert.equal(x.来源死亡,untilDeath)
    assert.equal(x.吸满中断,!untilDeath)
    assert.equal(x.入账,1)
    assert.equal(x.溢出>0,untilDeath)
    assert.deepEqual(s.execPlannerTool(method,{step:1,...args}),receipt)
    assert.equal(s.execPlannerTool(method,{step:2,...args,untilDeath:true}).accepted,false)
    assert.equal(s.execPlannerTool('advance_battle',battle).accepted,false)
    assert.ok(plan(s,0,'1').accepted)
    const brief=s.getGeminiBriefText()
    assert.match(brief,untilDeath?/当场死亡/:/吸满本期修为/)
    const prose='夺灵结束。<panel id="1"/>',pkg=commit(s,prose),el={}
    renderProseWithBattlePanels(el,prose,'',1,pkg.panels)
    assert.match(el.innerHTML,untilDeath?/溢出仍计天谴.*当场死亡/:/吸满本期修为/)
    const next=state(session({previousStat:pkg.finalSave}))
    assert.equal(next.人物.厉无常.修炼进度.修炼进度,x.来源剩余)
    assert.equal(next.人物.沈青舟.修炼进度.天谴,x.天谴)
  }
})

test('夺灵抽尽后必须交接，死者跨楼不再在场或参加战斗',()=>{
  const s=session(),method='drain_cultivation',args={step:1,fromName:'厉无常',toName:'沈青舟',amount:100}
  const first=s.execPlannerTool(method,args)
  assert.ok(first.accepted,first.error)
  assert.equal(first.result.修为转移.来源死亡,true)
  assert.equal(first.result.status,'interrupted')
  assert.deepEqual(s.execPlannerTool(method,args),first)
  assert.equal(s.execPlannerTool('meditate',{...sit,step:2}).accepted,false)
  const handoff=s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:['npc_fj_04_002','npc_enemy_li']},
    stopAt:'夺灵结束',beats:[{order:1,summary:'夺灵',panelId:'1'}]})
  assert.ok(handoff.accepted,handoff.error)
  assert.match(s.getGeminiBriefText(),/当场死亡/)
  const prose='夺灵结束。<panel id="1"/>',pkg=commit(s,prose),el={}
  renderProseWithBattlePanels(el,prose,'',1,pkg.panels)
  assert.match(el.innerHTML,/夺灵结算.*厉无常.*当场死亡/)
  assert.deepEqual(pkg.finalSave.presentNpcIds,['npc_fj_04_002'])
  const next=session({previousStat:pkg.finalSave}),dead=state(next).人物.厉无常
  assert.equal(dead.修炼进度.修炼进度,0)
  assert.ok(dead.资源池.气血损失>0)
  assert.equal(next.execPlannerTool(method,args).accepted,false)
  assert.equal(next.execPlannerTool('advance_battle',battle).accepted,false)
})

test('双修校验在场人物、只结算一次，读档保留双方标记和进度，长期计时与面板一致',()=>{
  const s=session(),old=state(s),name='dual_cultivate'
  const args={step:1,npcName:'韩映雪',mode:'single'}
  assert.ok(PLAN_D_PLANNER_TOOLS.some(t=>t.function.name===name))
  for(const patch of [{npcName:'沈青舟'},{npcName:'路人'},{mode:'long'},{duration:{value:1,unit:'日'}},{gain:100}])
    assert.equal(s.execPlannerTool(name,{...args,...patch}).accepted,false)
  assert.deepEqual(state(s),old)
  const first=s.execPlannerTool(name,args)
  assert.equal(first.accepted,true,first.error)
  assert.equal(first.result.elapsedSeconds,0)
  assert.deepEqual(first.result.双修.双方.map(x=>x.额外入账),[20,20])
  assert.deepEqual(s.execPlannerTool(name,args),first)
  assert.equal(plan(s,0,'1').accepted,true)
  assert.match(s.getGeminiBriefText(),/双修结算后.*<panel id="1"/)
  const prose='修行告一段落。<panel id="1"/>'
  const restored=session({restoredDraft:reload(s.exportRecoveryDraft({rawProse:prose}))})
  const pkg=commit(restored,prose)
  assert.equal(pkg.panels['1'].type,'dual')
  const el={}
  renderProseWithBattlePanels(el,prose,'',1,pkg.panels)
  assert.match(el.innerHTML,/单次双修.*沈青舟.*韩映雪/)
  const save=pkg.finalSave
  assert.equal(save.人物.韩映雪.体质.元阴,false)
  assert.equal(save.人物.沈青舟.体质.元阳,false)
  assert.equal(session({previousStat:{...save,presentNpcIds:[]}}).execPlannerTool(name,args).accepted,false)
  const next=session({previousStat:{...save,presentNpcIds:['npc_fj_04_002']}})
  for (const n of ['沈青舟','韩映雪']) assert.deepEqual(state(next).人物[n].修炼进度,save.人物[n].修炼进度)
  const more=next.execPlannerTool(name,{...args,mode:'long',duration:{value:1,unit:'年'}})
  assert.equal(more.accepted,true,more.error)
  assert.deepEqual(more.result.双修.双方.map(x=>[x.额外入账,x.年龄变化]),[[0,1],[0,1]])
  assert.equal(plan(next,1,'1').accepted,false)
  assert.equal(plan(next,0,'1').elapsedSeconds,365*86400)
  assert.match(next.getGeminiBriefText(),/双修实际经过365日/)
})

test('商店获得的修炼装备随佩戴者跨楼保存，读档后继续双修',()=>{
  const save=state(session())
  save.presentNpcIds=['npc_fj_04_002']
  for (const [位置,词] of [['内衣','双修速度'],['袜装','双修分配比例'],['饰品','排毒效率']]) {
    const id='商店/'+位置,p=save.人物.韩映雪
    save.物品库[id]=生成装备({L:2,Q:3,位置,子类:位置==='饰品'?'佩饰':'常服',关键词:[词]},{随机:()=>.22}).装备
    p.持有.装备[id]={物品ID:id,完整度:100}
    p.战斗配装.装备栏[位置==='饰品'?'饰品一':位置]=id
  }
  const s=session({previousStat:save}),args={step:1,mode:'single',npcName:'韩映雪'}
  const first=s.execPlannerTool('dual_cultivate',args)
  assert.ok(first.accepted,first.error)
  assert.equal(plan(s,0,'1').accepted,true)
  const next=commit(s).finalSave
  for (const id of ['商店/内衣','商店/袜装','商店/饰品']) assert.deepEqual(next.物品库[id],save.物品库[id])
  const t=session({previousStat:{...next,presentNpcIds:save.presentNpcIds}})
  const second=t.execPlannerTool('dual_cultivate',args)
  assert.ok(second.accepted,second.error)
  assert.deepEqual(second.result.双修.分段,first.result.双修.分段)
})

test('方案 C 的普通耗时字段由方案 D 交接单处理，无需战斗，拒绝非法秒数',()=>{
  const s=session()
  const names=PLAN_D_PLANNER_TOOLS.map(x=>x.function.name)
  assert.ok(names.includes('advance_scene') && names.includes('meditate'))
  const old=state(s)
  for (const seconds of [-1,1.2,7200,'5']) assert.equal(plan(s,seconds).accepted,false)
  assert.deepEqual(state(s),old)
  assert.equal(plan(s,45).accepted,true)
  assert.equal(plan(s,45).accepted,false)
  assert.equal(state(s).时间.秒,old.时间.秒+45)
  assert.deepEqual(state(s).人物.沈青舟.修炼进度,old.人物.沈青舟.修炼进度)
  assert.doesNotMatch(s.getGeminiBriefText(),/雪谷重伤|<panel/)
  const pkg=commit(s)
  const next=session({previousStat:pkg.finalSave})
  assert.equal(plan(next,30).elapsedSeconds,30)
  assert.equal(state(next).时间.秒,old.时间.秒+75)
})

test('行动重试复用回执，相同等待的下一步独立入账，拒绝重复计时或漏标面板',()=>{
  const s=session()
  const a=s.execPlannerTool('advance_scene',wait)
  assert.equal(a.panelId,'1')
  assert.deepEqual(s.execPlannerTool('advance_scene',wait),a)
  assert.equal(s.execPlannerTool('meditate',sit).accepted,false)
  assert.equal(s.execPlannerTool('advance_scene',{...wait,step:2}).panelId,'2')
  assert.equal(plan(s,45,'1','2').accepted,false)
  assert.equal(plan(s,0,'1').accepted,false)
  assert.equal(plan(s,0,'1','2').elapsedSeconds,14400)
  const panels=s.getStats().panelsById
  assert.notEqual(panels['1'].data.时间,panels['2'].data.时间)
  assert.ok(s.getGeminiBriefText().includes('新场景开始前'))
})

test('本楼先御空再闭关，按抵达时刻计算整月，两个面板分开，重试不重复推进',()=>{
  const s=session()
  const trip=s.execPlannerTool('advance_scene',travel)
  const args={...sit,step:2}
  const gain=s.execPlannerTool('meditate',args)
  assert.equal(trip.result.arrived,true)
  assert.ok(gain.result.变化.修为>0)
  assert.deepEqual(s.execPlannerTool('meditate',args),gain)
  assert.deepEqual(gain.result.时间,{...trip.result.时间,年:7218,月:1})
  assert.equal(plan(s,0,'2','1').accepted,false)
  assert.equal(plan(s,0,'1','2').elapsedSeconds,122053+31*86400)
  const brief=s.getGeminiBriefText()
  assert.match(brief,/新场景开始前.*<panel id="1"\/>/)
  assert.match(brief,/打坐结束后.*<panel id="2"\/>/)
  const pkg=commit(s,'<panel id="1"/>\n抵达后闭关。\n<panel id="2"/>')
  assert.equal(pkg.panels['1'].data.地点,pkg.panels['2'].data.地点)
  assert.match(pkg.panels['1'].data.时间,/7217年12月8日/)
  assert.match(pkg.panels['2'].data.时间,/7218年1月8日/)
  assert.equal(pkg.finalSave.人物.沈青舟.修炼进度.修炼进度,gain.result.修炼进度)
})

test('独立打坐一次，恢复草稿、校验地点、重开聊天都不再次打坐',()=>{
  const s=session()
  const old=state(s)
  const r=s.execPlannerTool('meditate',sit)
  assert.ok(r.result.变化.修为>0)
  assert.equal(plan(s,0,r.panelId).elapsedSeconds,31*86400)
  const rawProse='闭关。\n<panel id="1"/>'
  const restored=session({restoredDraft:reload(s.exportRecoveryDraft({rawProse}))})
  assert.equal(restored.execSettlementTool('submit_settlement',{verdict:'OK',location:{nodeId:travel.nodeId}}).accepted,false)
  const pkg=commit(restored,rawProse)
  assert.deepEqual(pkg.finalSave.时间,{...old.时间,年:7218,月:1})
  assert.equal(pkg.panels['1'].type,'cultivation')
  const next=session({previousStat:pkg.finalSave})
  assert.equal(state(next).人物.沈青舟.修炼进度.修炼进度,r.result.修炼进度)
  assert.equal(next.execPlannerTool('advance_scene',{...wait,...sit}).result.变化.修为,undefined)
})

test('打坐自动突破后从中期继续，计时一次，面板和跨楼重试沿用同一结果',()=>{
  const previousStat=state(session())
  const p=previousStat.人物.沈青舟
  p.修炼进度.修炼进度=99.99
  const s=session({playerInput:'打坐一个月，修满就尝试突破。',previousStat})
  const attempt=(step,fields)=>s.execPlannerTool('attempt_breakthrough',{step,...fields})
  assert.ok(PLAN_D_PLANNER_TOOLS.some(x=>x.function.name==='attempt_breakthrough'))
  assert.equal(attempt(1).accepted,false)
  const full=s.execPlannerTool('meditate',sit)
  const [b]=full.result.修炼.自动突破
  assert.equal(b.强度,96)
  assert.equal(b.难度,69)
  assert.equal(state(s).人物.沈青舟.修炼进度.小境界,'中期')
  assert.equal(attempt(2,{成功:true}).accepted,false)
  assert.equal(attempt(2).accepted,false)
  assert.equal(b.成功,true)
  assert.equal(b.骰值,undefined)
  assert.equal(b.当前境界,'元婴中期')
  assert.equal(b.增寿,80)
  assert.ok(full.result.修炼进度>0)
  assert.deepEqual(s.execPlannerTool('meditate',sit),full)
  assert.equal(attempt(2,{骰值:1}).accepted,false)
  assert.equal(attempt(3).accepted,false)
  assert.equal(plan(s,0,'1').elapsedSeconds,31*86400)
  assert.match(s.getGeminiBriefText(),/打坐结束后.*<panel id="1"\/>/)
  assert.match(s.getGeminiBriefText(),/由元婴前期突破至元婴中期/)
  const rawProse='打坐突破。<panel id="1"/>'
  const restored=session({restoredDraft:reload(s.exportRecoveryDraft({rawProse}))})
  const pkg=commit(restored,rawProse)
  const next=session({previousStat:pkg.finalSave})
  assert.match(next.buildPlanningUserMessage(),/玩家 · 元婴中期/)
  assert.equal(state(next).人物.沈青舟.寿元.寿命,p.寿元.寿命+80)
  assert.equal(state(next).人物.沈青舟.修炼进度.修炼进度,full.result.修炼进度)
  assert.equal(pkg.panels['1'].type,'cultivation')
  const el={}
  renderProseWithBattlePanels(el,rawProse,'',1,pkg.panels)
  assert.match(el.innerHTML,/打坐结算.*元婴前期 → 元婴中期.*成功.*强度 96，难度 69.*超出 27 点/)
})

test('重新生成候选、重试和读档都得到相同失败结果，满修为保留，排毒后才晋升',()=>{
  const previousStat=state(session())
  Object.assign(previousStat.人物.沈青舟.修炼进度,{修炼进度:100,丹毒:80,天谴:32})
  const attempt=s=>s.execPlannerTool('attempt_breakthrough',{step:1})
  const s=session({previousStat})
  const a=attempt(s)
  assert.equal(a.accepted,true)
  assert.equal(a.result.突破.成功,false)
  assert.equal(a.result.突破.还差,1)
  assert.deepEqual(attempt(s),a)
  for (let swipe=1;swipe<=12;swipe++) {
    const regenerated=session({previousStat:reload(previousStat),swipe})
    assert.deepEqual(attempt(regenerated),a)
  }
  assert.equal(plan(s,0).accepted,false)
  assert.equal(plan(s,0,'1').elapsedSeconds,0)
  assert.match(s.getGeminiBriefText(),/冲击元婴中期时强度不足，突破失败，仍为元婴前期，修为仍然圆满/)
  const pkg=commit(s)
  const el={}
  renderProseWithBattlePanels(el,'未能破境。','',1,pkg.panels)
  assert.match(el.innerHTML,/突破失败.*还差 1 点.*当前 元婴前期.*进度 100%/)
  assert.doesNotMatch(el.innerHTML,/骰值|成功率|进度 80%/)
  assert.deepEqual(pkg.finalSave.时间,previousStat.时间)
  assert.equal(pkg.finalSave.人物.沈青舟.修炼进度.修炼进度,100)
  assert.deepEqual(attempt(session({previousStat:pkg.finalSave})),a)
  const next=session({previousStat:pkg.finalSave})
  const sitResult=next.execPlannerTool('meditate',{step:1,mode:'detox',duration:{unit:'年',value:2}})
  assert.deepEqual(sitResult.result.修炼.自动突破.map(x=>x.成功),[false,true])
  assert.equal(sitResult.result.修炼.当前境界,'元婴中期')
  assert.equal(sitResult.result.修炼进度,0)
  assert.equal(next.execPlannerTool('attempt_breakthrough',{step:2}).accepted,false)
})

test('切换特殊心法只用已学 ID，拒绝伪造和越阶，草稿、交接面板与存档保留基础五维和心法',()=>{
  const previousStat=state(session()),p=previousStat.人物.沈青舟
  const art={名称:'清心诀',类型:'心法',大境界:'元婴',品质:'凡',五行:'混沌',描述:'行功排毒。',
    基础数值:{修炼速度:1000},特殊效果:[{触发:'运转时',修正:'排毒效率',数值:'+25%'}]}
  Object.assign(previousStat.功法库,{清心:art,逾阶:{...art,大境界:'化神'},未学:art})
  p.持有.功法.push('清心','逾阶')
  p.修炼进度.丹毒=10
  const s=session({previousStat})
  assert.match(s.buildPlanningUserMessage(),/清心诀.*排毒效率\+25%/)
  const change=(artId,extra)=>s.execPlannerTool('switch_heart_method',{step:1,artId,...extra})
  for (const id of ['逾阶','未学',p.运转功法.身法,'',null]) assert.equal(change(id).accepted,false)
  assert.equal(change('清心',{修炼速度:100}).accepted,false)
  const a=change('清心')
  assert.equal(a.result.elapsedSeconds,0)
  assert.deepEqual(change('清心'),a)
  const gain=s.execPlannerTool('meditate',{...sit,step:2})
  assert.ok(gain.result.变化.丹毒<0)
  assert.equal(plan(s,0,'1','2').elapsedSeconds,31*86400)
  assert.match(s.getGeminiBriefText(),/切换心法后.*<panel id="1"\/>/)
  const pkg=commit(s,'运转心法。<panel id="1"/>\n打坐。<panel id="2"/>')
  assert.deepEqual(pkg.finalSave.人物.沈青舟.先天属性,p.先天属性)
  const el={}
  renderProseWithBattlePanels(el,'<panel id="1"/>','',1,pkg.panels)
  assert.match(el.innerHTML,/切换心法.*清心诀.*排毒效率\+25%/)
  const resumed=session({previousStat:pkg.finalSave})
  assert.equal(state(resumed).人物.沈青舟.运转功法.心法,'清心')
  assert.deepEqual(state(resumed).功法库.清心,art)
  assert.ok(resumed.execPlannerTool('meditate',sit).accepted)
})

test('准备查询、状态到期、指定服丹、重复请求和刷新始终以当前库存与灵根为准',()=>{
  const previousStat=state(session()), p=previousStat.人物.沈青舟
  Object.assign(p.修炼进度,{修炼进度:100,丹毒:80,天谴:52})
  p.灵根={品阶:'五灵根',五行:['金','木','水','火','土']}
  p.资源池.常规状态=[{名称:'弱化',层数:2,效果:{突破强度:'-15'}}]
  previousStat.物品库.pill_test={名称:'通脉丹',描述:'试用',大境界:'元婴',品质:'黄',类型:'消耗品',形式:'丹药',效果:{突破强度:5}}
  p.持有.物品.pill_test=2
  const s=session({previousStat})
  const check=()=>s.execPlannerTool('check_breakthrough').result
  const use=()=>s.execPlannerTool('attempt_breakthrough',{step:2,pillId:'pill_test'})
  assert.ok(PLAN_D_PLANNER_TOOLS.some(x=>x.function.name==='check_breakthrough'))
  assert.equal(check().强度,81)
  assert.equal(check().可用丹药[0].服用后.强度,86)
  assert.equal(state(s).人物.沈青舟.持有.物品.pill_test,2)
  assert.equal(s.execPlannerTool('advance_scene',{...wait,duration:{value:2,unit:'秒'}}).panelId,'1')
  assert.equal(check().强度,96)
  const a=use()
  assert.equal(a.result.突破.强度,101)
  assert.equal(a.result.突破.难度,102)
  assert.equal(a.result.突破.成功,false)
  assert.deepEqual(use(),a)
  assert.equal(plan(s,0,'1','2').elapsedSeconds,2)
  assert.match(s.getGeminiBriefText(),/服用一枚通脉丹/)
  const pkg=commit(s)
  const next=state(session({previousStat:pkg.finalSave}))
  assert.equal(next.人物.沈青舟.持有.物品.pill_test,1)
  assert.equal(next.物品库.pill_test.效果.突破强度,5)
  assert.equal(next.人物.沈青舟.修炼进度.修炼进度,100)
  assert.equal(next.人物.沈青舟.灵根.品阶,'五灵根')
  assert.match(pkg.panels['2'].data.变化.join(' '),/通脉丹 1 枚，剩余 1 枚/)
})

test('引气入体可以从零进度发起，规划、交接、面板和下一楼都使用实际境界',()=>{
  const previousStat=state(session()),p=previousStat.人物.沈青舟
  Object.assign(p.修炼进度,{大境界:'凡人',小境界:'凡人',修炼进度:0})
  p.运转功法={}
  p.持有.功法=[]
  p.资源池.气血损失=0
  const s=session({previousStat,playerInput:'引气入体'})
  assert.match(s.buildPlanningUserMessage(),/引气入体必成，可进入炼气前期/)
  assert.equal(s.execPlannerTool('check_breakthrough').result.成功率,100)
  const use=()=>s.execPlannerTool('attempt_breakthrough',{step:1})
  const first=use()
  assert.equal(first.result.突破.成功,true)
  assert.deepEqual(use(),first)
  assert.equal(s.execPlannerTool('attempt_breakthrough',{step:2}).accepted,false)
  assert.equal(plan(s,0,'1').accepted,true)
  assert.match(s.getGeminiBriefText(),/引气入体，由凡人进入炼气前期/)
  const pkg=commit(s,'引气入体。<panel id="1"/>')
  assert.match(pkg.panels['1'].data.标题,/引气入体.*凡人 → 炼气前期/)
  assert.doesNotMatch(pkg.panels['1'].data.变化.join(' '),/undefined|NaN|强度|难度/)
  const next=session({previousStat:pkg.finalSave})
  assert.match(next.buildPlanningUserMessage(),/玩家 · 炼气前期/)
  assert.equal(state(next).人物.沈青舟.寿元.寿命,p.寿元.寿命+10)
})

test('筑基准备只读，正式突破扣三丹，待分配与分次加点跨楼保留，同一步只扣一次',()=>{
  const previousStat=state(session()),p=previousStat.人物.沈青舟
  p.运转功法={} // 测试下调为炼气，原样例的元婴功法不能运转
  Object.assign(p.修炼进度,{大境界:'炼气',小境界:'后期',修炼进度:100})
  previousStat.物品库.test_gate={名称:'筑基丹',描述:'仅供准备',大境界:'筑基',品质:'黄',类型:'消耗品',形式:'丹药',效果:{突破门槛:'筑基'}}
  previousStat.物品库.bonus={...previousStat.物品库.test_gate,名称:'通脉丹',效果:{突破强度:6}}
  p.持有.物品.bonus=1
  previousStat.物品库.assist={...previousStat.物品库.test_gate,名称:'固基丹',效果:{突破辅助:30}}
  p.持有.物品.assist=1
  const without=session({previousStat})
  p.持有.物品.test_gate=1
  const withPill=session({previousStat})
  assert.equal(without.execPlannerTool('check_breakthrough').result.成功率,0)
  assert.equal(without.execPlannerTool('check_breakthrough',{pillId:'bonus'}).result.成功率,0)
  const all={gatePillId:'test_gate',pillId:'bonus',assistPillId:'assist'}
  const r=withPill.execPlannerTool('check_breakthrough',all)
  assert.equal(r.result.选用辅助丹.突破辅助,30)
  assert.equal(r.result.选用门槛丹.名称,'筑基丹')
  assert.equal(r.result.选用加成丹.突破强度,6)
  assert.equal(withPill.execPlannerTool('check_breakthrough',{pillId:['bonus','bonus']}).accepted,false)
  assert.equal(withPill.execPlannerTool('check_breakthrough',{step:1}).accepted,false)
  assert.equal(state(withPill).人物.沈青舟.持有.物品.assist,1)
  assert.equal(state(withPill).人物.沈青舟.持有.物品.bonus,1)
  assert.equal(withPill.execPlannerTool('check_breakthrough').result.筑基丹数量,1)
  assert.equal(withPill.execPlannerTool('attempt_breakthrough',{step:1}).accepted,false)
  assert.equal(state(withPill).人物.沈青舟.持有.物品.test_gate,1)
  assert.deepEqual(Object.keys(withPill.getStats().panelsById),['start'])
  const run=()=>withPill.execPlannerTool('attempt_breakthrough',{step:1,...all})
  const a=run()
  assert.equal(a.accepted,true,a.error)
  assert.equal(a.result.突破.成功,true)
  assert.deepEqual(run(),a)
  assert.equal(plan(withPill,0,'1').accepted,true)
  const pkg=commit(withPill,'道基已成。<panel id="1"/>')
  const next=session({previousStat:pkg.finalSave})
  const after=state(next).人物.沈青舟
  const n=a.result.突破.结算阶段.五维点数
  assert.equal(after.待分配,n)
  assert.deepEqual(after.属性,p.属性)
  for (const id of Object.values(all)) assert.equal(after.持有.物品[id],undefined)
  const add=()=>next.execPlannerTool('allocate_attributes',{step:1,points:{根骨:2}})
  const b=add()
  assert.equal(b.accepted,true,b.error)
  assert.deepEqual(add(),b)
  assert.equal(plan(next,0,'1').accepted,true)
  const pkg2=commit(next,'根骨提升。<panel id="1"/>')
  assert.match(pkg2.panels['1'].data.变化.join(' '),/根骨 \+2/)
  const again=session({previousStat:pkg2.finalSave})
  assert.equal(state(again).人物.沈青舟.待分配,n-2)
  assert.equal(state(again).人物.沈青舟.属性.根骨,p.属性.根骨+2)
  assert.equal(again.execPlannerTool('allocate_attributes',{step:1,points:{根骨:1}}).accepted,false)
})

test('同一回灵丹可在两轮各消费一枚，结丹后剩余库存和物品定义跨楼保留',()=>{
  const previousStat=state(session()),p=previousStat.人物.沈青舟
  p.运转功法={}
  Object.assign(p.修炼进度,{大境界:'筑基',小境界:'后期',修炼进度:100,丹毒:0,天谴:0})
  p.灵根.品阶='单灵根'
  p.属性.悟性=15
  p.资源池.气血损失=p.资源池.灵气损失=0
  p.持有.物品.q=3
  previousStat.物品库.q={名称:'回灵丹',描述:'结丹',大境界:'筑基',品质:'天',类型:'消耗品',形式:'丹药',效果:{恢复灵气:84}}
  const s=session({previousStat})
  const args={firstQiPillId:'q',secondQiPillId:'q'}
  const check=s.execPlannerTool('check_breakthrough',args)
  assert.equal(check.result.回灵丹.find(x=>x.id==='q').数量,3)
  const out=s.execPlannerTool('attempt_breakthrough',{step:1,...args})
  assert.equal(out.accepted,true,out.error)
  assert.deepEqual(out.result.突破.质量阶段,check.result.质量试算)
  assert.equal(plan(s,0,'1').accepted,true)
  const pkg=commit(s,'丹成。<panel id="1"/>')
  const next=state(session({previousStat:pkg.finalSave}))
  assert.equal(next.物品库.q.效果.恢复灵气,84)
  assert.equal(next.人物.沈青舟.持有.物品.q,1)
  assert.equal(next.人物.沈青舟.修炼进度.大境界,'金丹')
})

test('凡界反噬预警不扣费，强冲重试、交接和读档只扣一次',()=>{
  const previousStat=state(session()),p=previousStat.人物.沈青舟
  Object.assign(p.修炼进度,{大境界:'化神',小境界:'后期',修炼进度:100})
  previousStat.物品库.bonus={名称:'试用丹',描述:'试算',大境界:'炼虚',品质:'天',类型:'消耗品',形式:'丹药',效果:{突破强度:12}}
  p.持有.物品.bonus=2
  const s=session({previousStat,playerInput:'在凡界强行冲击炼虚，服一枚试用丹。'})
  const old=state(s)
  assert.match(s.buildPlanningUserMessage(),/凡界.*必败/)
  const preview=s.execPlannerTool('check_breakthrough').result
  assert.equal(preview.凡界反噬.损寿,5)
  assert.deepEqual(state(s),old)
  const run=()=>s.execPlannerTool('attempt_breakthrough',{step:1,pillId:'bonus'})
  const a=run()
  assert.equal(a.result.突破.成功,false)
  assert.deepEqual(run(),a)
  assert.equal(plan(s,0,'1').accepted,true)
  assert.match(s.getGeminiBriefText(),/凡界强冲炼虚前期失败.*反噬损寿5年/)
  const pkg=commit(s,'强冲失败。<panel id="1"/>')
  assert.doesNotMatch(pkg.panels['1'].data.变化.join(' '),/NaN|undefined|强度/)
  const after=state(session({previousStat:pkg.finalSave})).人物.沈青舟
  assert.equal(after.寿元.寿命,p.寿元.寿命-5)
  assert.equal(after.资源池.气血损失,p.资源池.气血损失+preview.凡界反噬.损血)
  assert.equal(after.持有.物品.bonus,1)
})

test('凡界反噬可以寿尽，气血保底不能免除寿尽，交接后仍不可继续突破',()=>{
  const previousStat=state(session()),p=previousStat.人物.沈青舟
  Object.assign(p.修炼进度,{大境界:'化神',小境界:'后期',修炼进度:100})
  p.寿元.寿命=p.寿元.年龄+4
  const s=session({previousStat,playerInput:'在凡界强冲炼虚。'})
  const preview=s.execPlannerTool('check_breakthrough').result
  assert.equal(preview.凡界反噬.寿尽,true)
  const a=s.execPlannerTool('attempt_breakthrough',{step:1})
  assert.equal(a.result.reason,'寿尽')
  assert.ok(a.result.突破.凡界反噬.剩余气血>=1)
  assert.equal(s.execPlannerTool('advance_battle',battle).accepted,false)
  assert.equal(s.execPlannerTool('advance_scene',{...wait,step:2}).accepted,false)
  assert.equal(plan(s,0,'1').accepted,true)
  assert.match(s.getGeminiBriefText(),/已寿尽，立即停笔/)
  const pkg=commit(s,'寿尽。<panel id="1"/>')
  const next=session({previousStat:pkg.finalSave})
  assert.match(next.execPlannerTool('attempt_breakthrough',{step:1}).error,/寿尽/)
})

test('化神发奖、分点、提交、读档和散功贯通。五维独立保存，只撤回实发奖励',()=>{
  const base=state(session()),p=base.人物.沈青舟
  Object.assign(p.修炼进度,{小境界:'后期',修炼进度:100})
  Object.assign(p.技艺.生产类,{医术:125595,炼丹:376785})
  p.技艺.战斗类.神识=1004760
  base.物品库.aid={名称:'悟道丹',描述:'试算',大境界:'化神',品质:'天',类型:'消耗品',形式:'丹药',效果:{突破辅助:40}}
  p.持有.物品.aid=1
  const s=session({previousStat:base})
  const breakthrough=s.execPlannerTool('attempt_breakthrough',{step:1,intentSkills:['医术','炼丹','神识'],assistPillId:'aid'})
  assert.ok(breakthrough.accepted,breakthrough.error)
  assert.ok(s.execPlannerTool('allocate_attributes',{step:2,points:{根骨:2,机敏:2,神魂:2,悟性:2}}).accepted)
  assert.ok(plan(s,0,'1','2').accepted)
  const save=commit(s,'化神。<panel id="1"/>分点。<panel id="2"/>').finalSave
  save.presentNpcIds=['npc_fj_04_002']
  const q=save.人物.沈青舟
  assert.deepEqual(q.先天属性,p.先天属性)
  assert.notDeepEqual(q.属性,q.先天属性)
  assert.equal(q.待分配,0)
  assert.deepEqual(q.突破记录.化神.技艺奖励,{医术:25119,炼丹:50238,神识:100476})
  assert.equal(q.技艺.生产类.医术,150714)
  q.技艺.生产类.医术+=27
  const toName='沈青舟'
  const next=session({previousStat:reload(save)})
  assert.ok(next.execPlannerTool('disperse_cultivation',{step:1,toName}).accepted)
  assert.ok(plan(next,0,'1').accepted)
  const after=state(session({previousStat:commit(next,'散功。<panel id="1"/>').finalSave})).人物.沈青舟
  assert.deepEqual(after.属性,p.先天属性)
  assert.equal(after.待分配,0)
  assert.deepEqual(after.突破记录,{})
  assert.equal(after.技艺.生产类.医术,125622)
  assert.equal(after.技艺.生产类.炼丹,376785)
  assert.equal(after.技艺.战斗类.神识,1004760)
})

test('化神准备仅取三段不同的已知旧事，意境分配与药效只读',()=>{
  const previousStat=state(session()),p=previousStat.人物.沈青舟
  Object.assign(p.修炼进度,{小境界:'后期',修炼进度:100})
  Object.assign(p.技艺.生产类,{医术:125595,炼丹:376785})
  p.技艺.战斗类.神识=1004760
  previousStat.物品库.aid={名称:'悟道丹',描述:'试算',大境界:'化神',品质:'天',类型:'消耗品',形式:'丹药',效果:{突破辅助:40}}
  p.持有.物品.aid=1
  const ev=(id,floor,type,extra={})=>({id,summary:id,floor,type,status:'active',knownBy:['player'],...extra})
  const memoryArchive={events:[ev('往事',1,'见闻'),ev('约定',2,'约定'),ev('故人',3,'见闻',{importance:'高'}),
    ev('秘密',4,'借物',{knownBy:['npc']}),ev('撤销',5,'借物',{status:'corrected'}),ev('未来',99999,'见闻')]}
  const s=session({previousStat,memoryArchive})
  const before=state(s)
  const query=args=>s.execPlannerTool('check_breakthrough',args)
  const args={intentSkills:['医术','炼丹','神识'],assistPillId:'aid'}
  assert.deepEqual(query().result.考验.map(x=>x.回忆.事件ID),['往事','约定','故人'])
  assert.equal(query(args).result.质量试算.档,3)
  assert.equal(query({...args,intentSkills:['医术','医术','神识']}).accepted,false)
  assert.deepEqual(state(s),before)
  const empty=session({previousStat,memoryArchive:{events:[]}})
  assert.ok(empty.execPlannerTool('check_breakthrough').result.考验.every(x=>x.回忆===null))
  const a=s.execPlannerTool('attempt_breakthrough',{step:1,...args})
  assert.equal(a.accepted,true,a.error)
  assert.equal(a.result.突破.结算阶段.待分配,8)
  assert.equal(plan(s,0,'1').accepted,true)
  const brief=s.getGeminiBriefText()
  assert.match(brief,/所忆旧事为「约定」/)
  assert.doesNotMatch(brief,/所忆旧事为「(秘密|撤销|未来)」/)
  const pkg=commit(s,'旧事纷至。<panel id="1"/>')
  const next=state(session({previousStat:pkg.finalSave})).人物.沈青舟
  assert.equal(next.技艺.生产类.医术,125595+25119)
  assert.equal(next.技艺.生产类.炼丹,376785+50238)
  assert.equal(next.技艺.战斗类.神识,1004760+100476)
  assert.equal(next.修炼进度.大境界,'化神')
  assert.equal(next.持有.物品.aid,undefined)
})

test('元婴准备使用真实人物战斗读数，辅助丹作用于幻术和神识六击',()=>{
  const previousStat=state(session()),p=previousStat.人物.沈青舟
  Object.assign(p.修炼进度,{大境界:'金丹',小境界:'后期',修炼进度:100})
  p.运转功法={}
  p.持有.功法=[]
  previousStat.物品库.aid={名称:'护心丹',描述:'试算',大境界:'元婴',品质:'天',类型:'消耗品',形式:'丹药',效果:{突破辅助:5}}
  p.持有.物品.aid=1
  const s=session({previousStat})
  const r=s.execPlannerTool('check_breakthrough',{assistPillId:'aid'})
  assert.equal(r.accepted,true,r.error)
  assert.equal(r.result.质量试算.记录.length,6)
  assert.ok(r.result.质量试算.记录.every(x=>x.原攻分-x.攻分===5))
  assert.equal(state(s).人物.沈青舟.持有.物品.aid,1)
  const a=s.execPlannerTool('attempt_breakthrough',{step:1,assistPillId:'aid'})
  assert.equal(a.accepted,true,a.error)
  assert.deepEqual(a.result.突破.质量阶段,r.result.质量试算)
  assert.equal(state(s).人物.沈青舟.持有.物品.aid,undefined)
})

test('在场 NPC 化神只消耗自己的药，自动加点并持久化，玩家资产和记忆隔离',()=>{
  const previousStat=state(session()),p=previousStat.人物.韩映雪
  previousStat.presentNpcIds=[p.人物ID]
  Object.assign(p.修炼进度,{大境界:'元婴',小境界:'后期',修炼进度:100,丹毒:0,天谴:0})
  p.属性.悟性=25
  p.灵根.品阶='单灵根'
  p.技艺.战斗类.炼体=100000000
  previousStat.物品库.aid={名称:'悟道丹',描述:'试算',大境界:'化神',品质:'天',类型:'消耗品',形式:'丹药',效果:{突破辅助:40}}
  p.持有.物品.aid=1
  const s=session({previousStat}),args={npcName:'韩映雪',assistPillId:'aid'}
  const player=structuredClone(state(s).人物.沈青舟)
  assert.equal(s.execPlannerTool('check_breakthrough',{npcName:'厉无常'}).accepted,false)
  assert.equal(s.execPlannerTool('check_breakthrough',{npcName:'沈青舟'}).accepted,false)
  const q=s.execPlannerTool('check_breakthrough',args)
  assert.equal(q.accepted,true,q.error)
  assert.ok(q.result.考验.every(x=>!x.回忆))
  const run=()=>s.execPlannerTool('attempt_breakthrough',{step:1,...args})
  const out=run()
  assert.equal(out.accepted,true,out.error)
  assert.deepEqual(run(),out)
  const r=out.result.突破.结算阶段
  assert.equal(r.自动分配.根骨,2)
  assert.equal(Object.values(r.自动分配).reduce((a,b)=>a+b),r.五维点数)
  assert.deepEqual(state(s).人物.沈青舟,player)
  assert.equal(plan(s,0,'1').accepted,true)
  assert.match(s.getGeminiBriefText(),/韩映雪由元婴后期突破至化神前期/)
  const pkg=commit(s,'韩映雪突破。<panel id="1"/>')
  const next=state(session({previousStat:pkg.finalSave})).人物.韩映雪
  assert.equal(next.属性.根骨,p.属性.根骨+2)
  assert.equal(next.待分配,0)
  assert.equal(next.持有.物品.aid,undefined)
  assert.equal(next.修炼进度.大境界,'化神')
  assert.deepEqual(next.突破记录.化神.技艺奖励,r.技艺奖励)
  const again=session({previousStat:{...pkg.finalSave,presentNpcIds:[p.人物ID]}})
  const reset=again.execPlannerTool('disperse_cultivation',{step:1,toName:'韩映雪'})
  assert.ok(reset.accepted,reset.error)
  const back=state(again).人物.韩映雪
  assert.deepEqual(back.属性,p.先天属性)
  assert.deepEqual(back.技艺,p.技艺)
  assert.equal(back.待分配,0)
  assert.deepEqual(back.突破记录,{})
})

test('化神未选三门意境时不生成突破面板',()=>{
  const previousStat=state(session())
  Object.assign(previousStat.人物.沈青舟.修炼进度,{小境界:'后期',修炼进度:100})
  const s=session({previousStat})
  assert.match(s.buildPlanningUserMessage(),/化神须按忆旧、偿缘、问心选择三门不同技艺/)
  const result=s.execPlannerTool('attempt_breakthrough',{step:1})
  assert.equal(result.accepted,false)
  assert.equal(result.panelId,null)
  assert.equal(plan(s,0).accepted,true)
  assert.deepEqual(Object.keys(s.getStats().panelsById),['start'])
  assert.deepEqual(state(s).人物.沈青舟.修炼进度,previousStat.人物.沈青舟.修炼进度)
})

test('先转场再战斗，战斗改参仅重算战斗，跨楼保留时钟与未结束的战况',()=>{
  const s=session()
  assert.equal(s.execPlannerTool('advance_scene',local).accepted,true)
  s.execPlannerTool('advance_battle',{...battle,rounds:2})
  const r=s.execPlannerTool('advance_battle',battle)
  assert.equal(r.panelId,'2')
  assert.equal(s.execPlannerTool('advance_scene',{...wait,step:2}).accepted,false)
  assert.equal(plan(s,0,'1','2').elapsedSeconds,901)
  assert.equal(state(s).地点.具体地点,local.specificPlace)
  const pkg=commit(s)
  const next=session({previousStat:pkg.finalSave})
  assert.equal(state(next).战况.已过轮数,1)
  assert.equal(next.execPlannerTool('advance_scene',travel).accepted,false)
  const nextReport=next.execPlannerTool('advance_battle',battle)
  assert.equal(nextReport.elapsedSeconds,1)
  assert.equal(state(next).时间.秒,pkg.finalSave.时间.秒+1)
})

test('普通对话遇状态到期先返回规划，试算不写入，改走显式等待只扣一次',()=>{
  const baseline=state(session())
  const pool=baseline.人物.沈青舟.资源池
  pool.气血损失=100
  pool.常规状态=[{名称:'回春',层数:2,效果:{每秒气血:'+20'}}]
  const s=session({previousStat:baseline})
  assert.equal(plan(s,5).accepted,false)
  assert.equal(state(s).人物.沈青舟.资源池.气血损失,100)
  const r=s.execPlannerTool('advance_scene',{...wait,duration:{unit:'秒',value:5}})
  assert.equal(r.result.变化.气血,40)
  assert.equal(plan(s,0,r.panelId).elapsedSeconds,5)
  assert.equal(state(s).人物.沈青舟.资源池.气血损失,60)
})

test('真实节点转场和面板按候选恢复，首段不重复时空栏，漏标只补显示',()=>{
  const s=session()
  const before=state(s)
  assert.equal(s.execPlannerTool('advance_scene',{...travel,nodeId:'unknown'}).accepted,false)
  assert.deepEqual(state(s),before)
  const r=s.execPlannerTool('advance_scene',travel)
  assert.equal(plan(s,0,r.panelId).elapsedSeconds,122053)
  const pkg=commit(s)
  const resume=session({previousStat:pkg.finalSave})
  assert.match(resume.buildPlanningUserMessage(),/剑麓迎仙镇/)
  assert.doesNotMatch(resume.buildPlanningUserMessage(),/【敌方·厉无常/)
  const el={}
  pkg.panels['1'].data.天气='<script>坏</script>'
  for (const prose of ['正文','<panel id="1"/>抵达。<panel id="1"/>','正文<panel id="999"/>']) {
    renderProseWithBattlePanels(el,prose,'',1,pkg.panels)
    assert.equal((el.innerHTML.match(/剑麓迎仙镇/g)||[]).length,1)
    assert.doesNotMatch(el.innerHTML,/<script>|<panel/)
    assert.equal(el.innerHTML.includes('外山雪谷'),!prose.startsWith('<panel'))
  }
})
