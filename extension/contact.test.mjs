import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createPlanDTurnSession,PLAN_D_PLANNER_TOOLS,PLAN_D_SETTLEMENT_TOOLS} from './cultivation-remake/src/slice-session.mjs'
import {queryContact} from './cultivation-remake/lib/npc/contact.mjs'
import {时间戳} from './cultivation-remake/lib/growth/clock.mjs'

const read=name=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+name+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const session=(opts={})=>createPlanDTurnSession(data,opts)
const state=s=>s.exportRecoveryDraft().stagedSave
const {world}=session()
const sect='loc_fj_04_001',town='loc_fj_04_017'
const route={fromNodeId:sect,toNodeId:town,realm:'元婴'}
const local=(realm,localLi,extra={},node=sect)=>queryContact(world,{fromNodeId:node,toNodeId:node,realm,localLi,...extra})

test('试算只在第一阶段开放，反复查询不扣物、不推进时间，御空与实际赶路用时一致',()=>{
  assert.ok(PLAN_D_PLANNER_TOOLS.some(t=>t.function.name==='query_contact'))
  assert.ok(!PLAN_D_SETTLEMENT_TOOLS.some(t=>t.function.name==='query_contact'))
  const s=session(),before=structuredClone(state(s))
  const a=s.execPlannerTool('query_contact',route)
  assert.ok(a.accepted,a.error)
  assert.deepEqual(s.execPlannerTool('query_contact',route),a)
  assert.deepEqual(state(s),before)
  assert.equal(a.result.直线里数,28253)
  assert.equal(a.result.建议,'十万里传音符')
  assert.equal(a.result.耗时秒,3*900)
  assert.equal(a.result.本人赶路.方式,'御空')
  const trip=s.execPlannerTool('advance_scene',{step:1,mode:'travel',nodeId:town,method:'御空'})
  assert.ok(trip.accepted,trip.error)
  assert.equal(时间戳(state(s).时间)-时间戳(before.时间),a.result.本人赶路.耗时秒)
})

test('同城不推定邻近，各境界神识上限与符信分档均含边界',()=>{
  assert.equal(local('元婴').直线里数,null)
  assert.match(local('元婴',undefined,{paired:true}).限制.join(''),/间距未知/)
  assert.equal(local('凡人',0).建议,'当面交谈或手势')
  for(const [realm,limit] of Object.entries({炼气:1,筑基:10,金丹:100,元婴:1000,化神:10000})){
    assert.equal(local(realm,limit).建议,'神识传音')
    assert.notEqual(local(realm,limit+1).建议,'神识传音')
  }
  assert.equal(local('炼气',10000).建议,'万里传音符')
  assert.equal(local('炼气',10001).耗时秒,1800)
  assert.equal(local('炼气',100000).建议,'十万里传音符')
  assert.match(local('炼气',100001).建议,/托人/)
  assert.equal(local('炼气',500000,{paired:true}).建议,'配对传讯玉简')
  assert.match(local('炼气',500001,{paired:true}).建议,/托人/)
})

test('配对和封讯限制不互相抵消，留音石按实物走驿路，凡人不能凭空用符',()=>{
  const a={...route,toNodeId:'loc_fj_04_005'}
  assert.equal(queryContact(world,a).建议,'青鸟信驿寄送书信')
  assert.equal(queryContact(world,{...a,paired:true}).建议,'配对传讯玉简')
  assert.equal(queryContact(world,{...route,paired:true,sealed:true}).建议,'青鸟信驿寄送书信')
  assert.equal(queryContact(world,{...route,realm:'凡人',paired:true}).建议,'青鸟信驿寄送书信')
  assert.equal(queryContact(world,{...route,paired:true,purpose:'留音'}).建议,'青鸟信驿寄送留音石')
  const post=queryContact(world,{...route,fromNodeId:'loc_fj_15_015',toNodeId:'loc_fj_08_003',purpose:'留音'})
  assert.equal(post.驿路估计日数,4)
  assert.match(post.前提,/收信地址/)
})

test('潮声、磁扰、禁符和不夜罅的干扰分别影响对应手段',()=>{
  assert.notEqual(local('筑基',5,{},'loc_fj_04_056').建议,'神识传音')
  assert.equal(local('炼气',500,{},'loc_fj_04_048').建议,'十万里传音符')
  assert.match(local('炼气',500,{},'loc_fj_06_009').建议,/托人/)
  assert.equal(local('金丹',40,{},'loc_fj_06_007').建议,'神识传音')
  assert.equal(local('炼气',4001,{},'loc_fj_06_007').建议,'十万里传音符')
  assert.match(local('炼气',40001,{},'loc_fj_06_007').建议,/托人/)
})

test('本人到场不能用短讯代替，陆海通路受限时不承诺到达',()=>{
  const args={...route,realm:'炼气',purpose:'本人到场',paired:true}
  const trip=queryContact(world,args)
  assert.equal(trip.建议,'亲自赶来')
  assert.equal(trip.本人赶路.方式,'陆海通行')
  const blocked={...world.tools,queryTravel(args){
    const r=world.tools.queryTravel(args)
    return {...r,commercial:{...r.commercial,usedRestricted:true}}
  }}
  const unavailable=queryContact({...world,tools:blocked},args)
  assert.equal(unavailable.本人赶路.方式,'暂不可达')
  assert.equal(unavailable.本人赶路.耗时秒,undefined)
})

test('不能用姓名定位、猜隐藏地点、伪造跨节点距离或绕过参数类型',()=>{
  const s=session()
  for(const extra of [{toNodeId:'韩映雪'},{npcName:'韩映雪'},{localLi:0},{realm:['金丹']},
    {realm:'仙人'},{purpose:'定位'},{paired:'否'},{toNodeId:sect,localLi:-1}])
    assert.equal(s.execPlannerTool('query_contact',{...route,...extra}).accepted,false)
  const tools={...world.tools,getLocation:()=>({ok:false})}
  assert.throws(()=>queryContact({...world,tools},route),/未公开/)
})

test('临时符信的正文和结算约束一致，不把收信当成重逢或赠物',()=>{
  const previousStat=state(session())
  previousStat.presentNpcIds=[]
  const s=session({previousStat,playerInput:'我听一听传音符。'})
  const plan=s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:[]},
    beats:[{order:1,summary:'传音符捎来问候',panelId:''}]})
  assert.ok(plan.accepted,plan.error)
  assert.match(s.getGeminiBriefText(),/阅后即焚/)
  assert.match(s.buildSettlementUserMessage('你听完传音符的口信，符纸化为灰烬。'),/不记残符/)
  const result=s.execSettlementTool('submit_settlement',{verdict:'OK'})
  assert.ok(result.accepted,JSON.stringify(result.errors))
  const pkg=s.getCommitCandidate()
  assert.deepEqual(pkg.finalSave.presentNpcIds,[])
  assert.deepEqual(pkg.finalSave.人物.沈青舟.持有.物品,previousStat.人物.沈青舟.持有.物品)
  assert.deepEqual(pkg.memoryDelta.newEvents,[])
})
