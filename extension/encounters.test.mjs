import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createPlanDTurnSession} from './cultivation-remake/src/slice-session.mjs'
import {加时,时间戳,战外读数} from './cultivation-remake/lib/growth/clock.mjs'
import {每年秒数} from './cultivation-remake/lib/growth/cultivation.mjs'
import {startEncounters,resolveIncident} from './cultivation-remake/lib/npc/encounters.mjs'
import {nameConnections} from './cultivation-remake/lib/npc/connections.mjs'
import {操作} from './cultivation-remake/lib/inventory/tools.mjs'

const read=n=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const session=(opts={})=>createPlanDTurnSession(data,opts)
const reload=x=>JSON.parse(JSON.stringify(x))
const state=s=>s.exportRecoveryDraft().stagedSave
const han='npc_fj_04_002',day=86400
const person=x=>x.人物.韩映雪
const record=x=>person(x).npc信息.离场
const review={id:han,status:'离场',quote:'韩映雪告辞',task:{activity:'赶路',days:365,quote:'独自赶路一年'}}
const departure='韩映雪告辞，独自赶路一年。'
function tool(s,method,args){
  const result=s.execPlannerTool(method,args)
  assert.ok(result.accepted,result.error)
  return result.result
}
function plan(s,refs=[],ids=refs,panels=[]){
  return s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:ids},
    refs:{characters:refs.map(id=>({id,fields:[]}))},
    stopAt:'等待回应',beats:(panels.length?panels:['']).map((panelId,i)=>({order:i+1,summary:'山中',panelId}))})
}
function commit(s,prose,extra={}){
  s.buildSettlementUserMessage(prose)
  const v=s.execSettlementTool('submit_settlement',{verdict:'OK',...extra})
  assert.ok(v.accepted,JSON.stringify(v.errors))
  return reload(s.getCommitCandidate())
}
// 同一人物用不同游戏时刻分别，覆盖各条可重放的路径。模型不能指定种子或遭遇类型。
function journey(offset,setup=()=>{}){
  const previousStat=state(session())
  previousStat.presentNpcIds=[han]
  previousStat.时间=加时(previousStat.时间,offset)
  setup(person(previousStat))
  const s=session({previousStat})
  assert.ok(plan(s,[han],[]).accepted)
  return commit(s,departure,{presenceReviews:[review]}).finalSave
}
const wait=(s,n)=>tool(s,'advance_scene',{step:1,mode:'wait',duration:{unit:'秒',value:n}})
function go(previousStat,n,swipe=0){
  const s=session({previousStat,swipe})
  wait(s,n)
  assert.ok(plan(s,[],[],['1']).accepted)
  return commit(s,'你留在山中。<panel id="1"/>').finalSave
}
const span=(a,b)=>时间戳(b)-时间戳(a)

test('一段行程只遇阻一次，延误随时间抵扣，重试、草稿与候选均不能重掷或提前扣工时',()=>{
  const away=journey(1),snapshot=reload(away)
  const at=go(away,5*day)
  const a=record(at)
  assert.equal(a.遭遇.最近[0].类型,'耽搁')
  assert.equal(a.累计秒.赶路,5*day)
  const {耽搁秒}=a.遭遇.累计
  assert.ok(耽搁秒>=day && 耽搁秒<=3*day)
  const mid=go(at,100)
  assert.equal(record(mid).累计秒.耽搁,100)
  assert.equal(record(mid).累计秒.赶路,5*day)
  const s=session({previousStat:away})
  const receipt=wait(s,30*day)
  assert.deepEqual(wait(s,30*day),receipt)
  assert.doesNotMatch(JSON.stringify(receipt),/塌方|离场结算|韩映雪/)
  assert.ok(plan(s,[],[],['1']).accepted)
  const prose='你留在山中。<panel id="1"/>'
  const restored=session({restoredDraft:reload(s.exportRecoveryDraft({rawProse:prose}))})
  const pkg=commit(s,prose),whole=pkg.finalSave
  assert.deepEqual(commit(restored,prose).finalSave,whole)
  assert.deepEqual(person(go(mid,25*day-100)),person(whole))
  assert.deepEqual(person(go(away,30*day,3)),person(whole))
  assert.equal(record(whole).累计秒.赶路,30*day-耽搁秒)
  assert.equal(record(whole).遭遇.最近.length,1)
  assert.equal(span(away.时间,whole.时间),30*day)
  assert.deepEqual(pkg.memoryDelta.newEvents,[])
  assert.deepEqual(away,snapshot)
})

test('损寿允许当场坐化和提前寿尽，先自然寿尽时不触发险情，主角走完计划时长',()=>{
  const run=(age,passed)=>{
    const x=journey(10,p=>{p.寿元={年龄:age,寿命:100,年内已过秒:passed*day}})
    const y=go(x,2*每年秒数)
    assert.equal(span(x.时间,y.时间),2*每年秒数)
    const r=record(y)
    assert.equal(r.状态,'坐化')
    assert.equal(span(x.时间,r.结算至),Object.values(r.累计秒).reduce((a,b)=>a+b))
    assert.deepEqual(person(go(y,day)),person(y))
    return {x,y,r}
  }
  const direct=run(99,78)
  assert.equal(direct.r.遭遇.累计.寿命,1)
  assert.equal(direct.r.遭遇.损寿回执.坐化,true)
  assert.deepEqual(direct.r.遭遇.损寿回执.时间,direct.r.结算至)
  assert.equal(span(direct.x.时间,direct.r.结算至),12*day)
  assert.equal(person(direct.y).寿元.年内已过秒,90*day)
  const later=run(98,78)
  assert.equal(span(later.r.遭遇.损寿回执.时间,later.r.结算至),275*day)
  assert.equal(person(later.y).寿元.寿命,99)
  const natural=run(99,353)
  assert.equal(natural.r.遭遇.序号,0)
  assert.equal(person(natural.y).寿元.寿命,100)
})

test('持续离场共用损失上限，回血、换年均不重置。低气血、原伤及随身装备受保护',()=>{
  const x=journey(9),original=reload(person(x).持有)
  const y=go(x,9*day)
  const p=person(y),r=record(y),log=r.遭遇
  assert.equal(log.最近[0].类型,'负伤')
  assert.ok(p.资源池.气血损失>0)
  const limits=战外读数(state(session({previousStat:y})),'韩映雪')()
  const next=go(y,4*day)
  assert.equal(person(next).资源池.气血损失,0)
  assert.deepEqual(record(next).遭遇.累计,log.累计)
  const apply=k=>resolveIncident(y,p,r,limits,k,'same',9*day)
  const hp=limits.气血上限
  p.资源池.气血损失=hp-Math.ceil(hp*0.3)-1
  assert.equal(apply('负伤').气血,1)
  p.资源池.气血损失=hp-1
  assert.equal(apply('负伤'),undefined)
  assert.equal(p.资源池.气血损失,hp-1)
  p.资源池.气血损失=0
  p.资源池.常规状态=[{名称:'中毒',层数:2}]
  assert.equal(apply('负伤'),undefined)
  p.资源池.常规状态=[]
  for(let i=0;i<10;i++){
    p.资源池.气血损失=0
    p.资源池.灵气损失=0
    apply('负伤')
    apply('耗灵')
    apply('损寿')
  }
  assert.equal(log.累计.气血,Math.floor(hp*3/10))
  assert.equal(log.累计.灵气,Math.floor(limits.灵气上限/2))
  assert.equal(log.累计.寿命,1)
  assert.deepEqual(p.持有,original)
  assert.deepEqual(p.战斗配装,person(x).战斗配装)
  assert.equal(apply('永久残疾'),undefined)
  assert.equal(apply('随机死亡'),undefined)
  const elapsed=go(next,2*每年秒数)
  assert.ok(record(elapsed).遭遇.累计.气血>=record(next).遭遇.累计.气血)
  assert.ok(record(elapsed).遭遇.累计.气血<=log.上限.气血)
})

test('只扣本人普通随身补给一件，借还、稀有、突破、用途不明和外来品均跳过',()=>{
  const x=journey(22),id='韩映雪/随身1'
  person(x).持有.物品[id]=3
  const after=go(x,19*day)
  assert.equal(person(after).持有.物品[id],2)
  assert.equal(record(after).遭遇.累计.消耗品.数量,1)
  assert.equal(person(x).持有.物品[id],3)
  const p=person(x),r=record(x)
  const limits=战外读数(state(session({previousStat:x})),'韩映雪')()
  startEncounters(p,r,limits)
  const lose=()=>resolveIncident(x,p,r,limits,'耗物','k',day)
  const stock=x.物品库[id]
  for(const change of [{品质:'天'},{信物:true},{效果:{突破强度:5}},{名称:'托付的信物'},{描述:'向师父借来的丹药。'},{效果:{未知:true}}]) {
    x.物品库[id]={...stock,...change}
    assert.equal(lose(),undefined)
  }
  x.物品库[id]=stock
  const player=x.人物.沈青舟,move=op=>操作(x,player,{op,id,kind:'物品',npcName:'韩映雪'},[han])
  move('收取')
  move('交给')
  assert.deepEqual(p.npc信息.外来随身品,[id])
  assert.equal(lose(),undefined)
  assert.equal(p.持有.物品[id],3)
  const q=person(after)
  assert.equal(resolveIncident(after,q,record(after),limits,'耗物','second',20*day),undefined)
  assert.equal(q.持有.物品[id],2)
})

test('交友、收徒、新仇敌只生成独立轻量人物。精确查档、实际初见和重逢沿用同一编号',()=>{
  for(const [offset,days,role] of [[0,15,'仇敌'],[2,9,'弟子'],[11,10,'友人']]){
    const away=journey(offset)
    const y=go(away,days*day)
    const info=person(y).npc信息,link=info.离场结识[0]
    assert.equal(link.关系,role)
    assert.equal(info.关系,person(away).npc信息.关系)
    assert.equal(info.道侣,person(away).npc信息.道侣)
    assert.equal(info.重要性,person(away).npc信息.重要性)
    assert.equal(y.人物[link.姓名],undefined)
    assert.ok(!data.npcCatalog.some(e=>e.id===link.id||[e.name,e.title,...e.aliases??[]].includes(link.姓名)))
    assert.deepEqual(y.presentNpcIds,[])
    const t=session({previousStat:y})
    assert.ok(!t.buildPlanningUserMessage().includes(link.姓名))
    const details=tool(t,'get_character',{id:han})
    assert.equal(details.离场结识[0].id,link.id)
    assert.equal(details.离场结算.遭遇.下次,undefined)
    assert.equal(tool(t,'search_character',{query:link.姓名}).items[0].id,link.id)
    assert.equal(tool(t,'get_character',{id:link.id}).结识来历.关系,role==='弟子'?'师父':role)
    assert.equal(t.execPlannerTool('prepare_character',{create:{姓名:link.姓名,L:1}}).accepted,false)
    const d=tool(t,'prepare_character',{id:link.id})
    assert.equal(d.关系,'初见')
    const other=session({previousStat:y,swipe:2})
    assert.deepEqual(tool(other,'prepare_character',{id:link.id}),d)
    assert.ok(plan(t,[link.id]).accepted)
    assert.ok(!t.getGeminiBriefText().includes(link.事由))
    const quote=link.姓名+'推门而入'
    const z=commit(t,quote+'。<panel id="1"/>',{appearanceReviews:[{id:link.id,quote}]}).finalSave
    assert.equal(z.人物[link.姓名].人物ID,link.id)
    assert.equal(z.人物[link.姓名].npc信息.结识来历.人物ID,han)
    assert.equal(z.人物[link.姓名].npc信息.关系,'初见')
    assert.equal(tool(session({previousStat:z}),'prepare_character',{id:link.id}).已登场,true)
  }
})

test('所有新名避开世界书别名、称呼与同轮占用，不能创建禁止关系或改变已有仇敌',()=>{
  const x=journey(0),p=person(x),r=record(x)
  const limits=战外读数(state(session({previousStat:x})),'韩映雪')()
  startEncounters(p,r,limits)
  for(const k of ['道侣','恋爱','加入宗门','已有仇敌']) {
    assert.equal(resolveIncident(x,p,r,limits,k,han,0),undefined)
  }
  assert.equal(p.npc信息.离场结识,undefined)
  const fresh=resolveIncident(x,p,r,limits,'仇敌',han,0)
  assert.notEqual(fresh.人物ID,han)
  assert.equal(resolveIncident(x,p,r,limits,'仇敌','other',0),undefined)
  nameConnections(x,new Map(),时间戳)
  const row=p.npc信息.离场结识[0],first=row.姓名
  delete row.姓名
  nameConnections(x,new Map([['known',{aliases:[first]}]]),时间戳)
  assert.notEqual(row.姓名,first)
  assert.equal(row.id,fresh.人物ID)
})

test('两名离场人物恰好拟用同一姓名时，整段补算与分段提交得到相同姓名',()=>{
  const start=state(session()).时间
  function run(split){
    const earlier={id:'npc_enc_401',时间:start},later={id:'npc_enc_251',时间:加时(start,1)}
    const a=[],save={人物:{甲:{npc信息:{离场结识:a}},乙:{npc信息:{离场结识:[earlier]}}}}
    if(split) nameConnections(save,new Map(),时间戳)
    a.push(later)
    nameConnections(save,new Map(),时间戳)
    assert.notEqual(earlier.姓名,later.姓名)
    return [earlier.姓名,later.姓名]
  }
  assert.deepEqual(run(false),run(true))
})

test('传讯不刷新连续离场的损失额度，实际重逢后再次告别才重置',()=>{
  const x=go(journey(3),10*day)
  const log=record(x).遭遇
  assert.ok(log.累计.灵气>0)
  const s=session({previousStat:x})
  assert.ok(plan(s,[han]).accepted)
  const remote=commit(s,'你收到韩映雪的传讯。').finalSave
  assert.equal(record(remote).状态,'离场')
  assert.deepEqual(record(remote).遭遇,log)
  const t=session({previousStat:remote})
  assert.ok(plan(t,[han]).accepted)
  const here=commit(t,'韩映雪推门而入。',{presenceReviews:[{id:han,status:'在场',quote:'韩映雪推门而入'}]}).finalSave
  assert.equal(record(here).状态,'重逢')
  const u=session({previousStat:here})
  assert.ok(plan(u,[han],[]).accepted)
  const next=commit(u,departure,{presenceReviews:[review]}).finalSave
  const reset=record(go(next,1)).遭遇
  assert.notEqual(reset.标识,log.标识)
  assert.equal(reset.累计.灵气,0)
})

test('先准备新弟子再闭关，实际照面时复核寿元，未登场者也不会永生',()=>{
  const x=go(journey(2),9*day),link=person(x).npc信息.离场结识[0]
  const s=session({previousStat:x})
  tool(s,'prepare_character',{id:link.id})
  wait(s,(link.寿命-link.年龄)*每年秒数)
  assert.equal(tool(s,'get_character',{id:link.id}).已故,true)
  assert.equal(s.execPlannerTool('prepare_character',{id:link.id}).accepted,false)
  const no=plan(s,[link.id],[link.id],['1'])
  assert.equal(no.accepted,false)
  assert.match(no.error,/寿尽/)
})
