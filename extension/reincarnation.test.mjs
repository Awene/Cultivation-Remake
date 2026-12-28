import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createPlanDTurnSession,PLAN_D_PLANNER_PROMPT,PLAN_D_SETTLEMENT_PROMPT} from './cultivation-remake/src/slice-session.mjs'
import {renderProseWithBattlePanels,createPlanDController} from './cultivation-remake/src/host-tt.mjs'
import {战外读数} from './cultivation-remake/lib/growth/clock.mjs'

const read=n=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const session=opts=>createPlanDTurnSession(data,opts)
const reload=x=>JSON.parse(JSON.stringify(x))
const setup=()=>{
  const save=session().exportRecoveryDraft().stagedSave
  save.presentNpcIds=['npc_fj_04_002','npc_enemy_li']
  return save
}
const drain={step:1,fromName:'沈青舟',toName:'厉无常',amount:100,untilDeath:true}
const wait={mode:'wait',step:1,duration:{value:1,unit:'日'}}
const ending=s=>s.exportRecoveryDraft().panelsById.reincarnation
function plan(s){
  const r=s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,scene:{},stopAt:'来人携仙丹救走主角',
    beats:[{order:1,summary:'事已至此',panelId:'1'},{order:2,summary:'山下的援兵赶到'}]})
  assert.ok(r.accepted,r.error)
}
function commit(s,prose){
  const prompt=s.buildSettlementUserMessage(prose)
  assert.match(prompt,/玩家死亡是已结算的结局/)
  const check=s.execSettlementTool('submit_settlement',{verdict:'OK'})
  assert.ok(check.accepted,JSON.stringify(check.errors))
  return reload(s.getCommitCandidate())
}
function render(pkg,text){
  const el={}
  assert.ok(renderProseWithBattlePanels(el,text,'',1,pkg.panels))
  return el.innerHTML
}

test('被夺灵致死后锁定结果，DS 交接、Gemini 收尾、结算恢复与候选重绘共用同一张轮回面板',()=>{
  const s=session()
  assert.match(PLAN_D_PLANNER_PROMPT,/不为延续剧情临时安排援军/)
  assert.match(PLAN_D_SETTLEMENT_PROMPT,/推翻死亡/)
  const {step,...query}=drain
  const check=s.execPlannerTool('check_cultivation_transfer',{...query,method:'drain_cultivation'})
  assert.ok(check.accepted,check.error)
  assert.ok(check.result.修为转移.来源死亡)
  assert.equal(ending(s),undefined)
  const a=s.execPlannerTool('drain_cultivation',drain)
  assert.equal(a.result.玩家死亡.死因,'被夺灵致死')
  assert.match(a.result.玩家死亡.指引,/submit_plan_handoff/)
  assert.deepEqual(s.execPlannerTool('drain_cultivation',{...query,step}),a)
  for(const [name,params] of [['advance_scene',{...wait,step:2}],['prepare_character',{create:{姓名:'救兵',L:4}}],
    ['drain_cultivation',{...drain,amount:0.1}],['advance_battle',{rounds:1,battleType:'死斗',allyJoin:true}]]){
    assert.equal(s.execPlannerTool(name,params).accepted,false)
  }
  plan(s)
  const brief=s.getGeminiBriefText()
  assert.match(brief,/沈青舟被夺灵抽尽修为，当场死亡/)
  assert.match(brief,/本世终结。写清死因/)
  assert.doesNotMatch(brief,/携仙丹救走主角|山下的援兵赶到|<panel id="reincarnation"/)
  const prose='沈青舟被抽尽修为，气息断绝。<panel id="1"/>'
  const restored=session({restoredDraft:reload(s.exportRecoveryDraft({rawProse:prose}))})
  const pkg=commit(restored,prose)
  assert.deepEqual(pkg.panels.reincarnation,ending(s))
  assert.equal(pkg.finalSave.人物.沈青舟.修炼进度.修炼进度,0)
  assert.equal(pkg.finalSave.轮回,undefined)
  for(const text of [prose,prose+'<panel id="reincarnation"/>','只余风声。']){
    const html=render(pkg,text)
    assert.equal(html.match(/class="remake-reincarnation"/g)?.length,1)
    assert.ok(html.indexOf('夺灵结算')<html.indexOf('此世已终'))
    assert.match(html,/沈青舟.*被夺灵致死.*轮回尚未开放/)
    assert.doesNotMatch(html,/<button/)
  }
  const next=session({previousStat:pkg.finalSave})
  assert.match(next.buildPlanningUserMessage(),/此世已终/)
  assert.equal(next.execPlannerTool('submit_plan_handoff',{scene:{},elapsedSeconds:0}).accepted,false)
  assert.equal(ending(session()),undefined)
})

test('玩家抽死 NPC、传尽修为、夺灵吸满提前停手都不结束玩家此世',()=>{
  for(const [method,args] of [
    ['drain_cultivation',{...drain,fromName:'厉无常',toName:'沈青舟'}],
    ['transfer_cultivation',{step:1,fromName:'沈青舟',toName:'厉无常',amount:100}],
    ['drain_cultivation',{step:1,fromName:'沈青舟',toName:'厉无常',amount:100}]
  ]){
    const save=setup()
    if(method==='drain_cultivation'&&args.fromName==='沈青舟'){
      save.人物.厉无常.修炼进度.修炼进度=99
      save.人物.沈青舟.修炼进度.修炼进度=50
    }
    const s=session({previousStat:save})
    const r=s.execPlannerTool(method,args)
    assert.ok(r.accepted,r.error)
    assert.equal(r.result.玩家死亡,undefined)
    if(method==='transfer_cultivation') assert.equal(r.result.修为转移.来源剩余,0)
    else if(args.fromName==='沈青舟') assert.equal(r.result.修为转移.吸满中断,true)
    else assert.equal(r.result.修为转移.来源死亡,true)
    assert.equal(ending(s),undefined)
  }
})

test('战斗以实际离场为准，切磋剩 1 气血不会因四舍五入触发死亡，死斗无法改令救回',()=>{
  const save=setup(),p=save.人物.沈青舟
  p.资源池.气血损失=战外读数(save,'沈青舟')().气血上限-1
  p.资源池.常规状态=[{名称:'中毒',层数:1000000}]
  const open=(s,battleType)=>s.execPlannerTool('create_battle',{battleType,participants:[{id:'player',team:1},{id:'npc_enemy_li',team:2}]})
  const fight=(s,battleType)=>{
    assert.ok(open(s,battleType).accepted)
    return s.execPlannerTool('advance_battle',{rounds:1})
  }
  const t=session({previousStat:save}),r=fight(t,'切磋')
  assert.equal(r.postStatus.沈青舟.curHp,1)
  assert.equal(r.postStatus.沈青舟.mood,'重创垂危')
  assert.equal(ending(t),undefined)
  const s=session({previousStat:save}),death=fight(s,'死斗')
  assert.equal(death.玩家死亡.死因,'战死')
  assert.deepEqual(s.execPlannerTool('advance_battle',{rounds:1}),death)
  assert.equal(open(s,'切磋').accepted,false)
  plan(s)
  const html=render(commit(s,'他倒地身亡。<panel id="1"/>'),'他倒地身亡。<panel id="1"/>')
  assert.match(html,/remake-battle-panel[\s\S]+remake-reincarnation[\s\S]+战死/)
})

test('寿尽、战外中毒死亡和被摘取灵根覆盖同一面板，只有已发生的结果触发',()=>{
  for(const cause of ['寿尽','气血耗尽','被摘取灵根致死']){
    const save=setup(),p=save.人物.沈青舟
    if(cause==='寿尽') Object.assign(p.寿元,{寿命:p.寿元.年龄+1,年内已过秒:365*86400-3})
    if(cause==='气血耗尽') p.资源池.常规状态=[{名称:'中毒',层数:1000000}]
    const s=session({previousStat:save})
    const r=cause==='被摘取灵根致死'?s.execPlannerTool('replace_spiritual_root',{step:1,fromName:'沈青舟',toName:'厉无常'}):
      s.execPlannerTool('advance_scene',wait)
    assert.ok(r.accepted,r.error)
    assert.equal(r.result.玩家死亡.死因,cause)
    assert.equal(ending(s).data.死因,cause)
    if(cause==='寿尽') assert.equal(r.result.elapsedSeconds,3)
    plan(s)
    assert.match(s.getGeminiBriefText(),/沈青舟（玩家）已死亡/)
  }
})

test('正文改写成援军救回时可以报告硬冲突，暂停该次提交',()=>{
  const s=session()
  s.execPlannerTool('drain_cultivation',drain)
  plan(s)
  s.buildSettlementUserMessage('有仙师突然现身，救回了沈青舟。')
  const verdict=s.execSettlementTool('submit_settlement',{verdict:'HARD_CONFLICT',conflicts:['救回了沈青舟']})
  assert.equal(verdict.action,'PAUSE_HARD_CONFLICT')
  assert.equal(s.getCommitCandidate().action,'PAUSE_HARD_CONFLICT')
  assert.equal(s.getCommitCandidate().finalSave,undefined)
})

test('当前候选死亡后扩展在调用模型前停止，其他候选仍可走原流程',async()=>{
  const save=setup()
  save.人物.沈青舟.寿元.寿命=0
  const msg={swipe_id:0,variables:[save,setup()].map(stat_data=>({stat_data,remake_meta:{commitVersion:'v'}}))}
  const st={chat:[msg],eventSource:{on(){}},event_types:{}}
  const ctx={getCurrentChatId:()=>'test',characterId:0,characters:[{name:'测试',data:{extensions:{cultivation_remake_bound:true}}}]}
  const old=globalThis.SillyTavern
  try{
    globalThis.SillyTavern={getContext:()=>ctx}
    const c=createPlanDController({st})
    await assert.rejects(c.runFullTurn('继续'),{code:'LIFE_ENDED'})
    msg.swipe_id=1
    await assert.rejects(c.runFullTurn('继续'),e=>e.code!=='LIFE_ENDED'&&!!e.code)
  }finally{
    if(old===undefined) delete globalThis.SillyTavern
    else globalThis.SillyTavern=old
  }
})
