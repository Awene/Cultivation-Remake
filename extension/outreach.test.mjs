import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {时间戳,加时} from './cultivation-remake/lib/growth/clock.mjs'
import {planOutreach,settleOutreach,takeDeliveries} from './cultivation-remake/lib/npc/outreach.mjs'
import { createPlanDTurnSession } from './cultivation-remake/src/slice-session.mjs'
const read=n=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const session=(opts={})=>createPlanDTurnSession(data,opts)
const state=s=>s.exportRecoveryDraft().stagedSave
const han='npc_fj_04_002', li='npc_enemy_li'
const base=state(session())
base.presentNpcIds=[han]
const day=86400,town='loc_fj_04_017'
function step(s,n,a){
 const r=s.execPlannerTool(n,a); if(!r.accepted) throw Error(JSON.stringify(r).slice(0,350));return r
}
function plan(s,move,refs=[]){
 if(move)step(s,'advance_scene',{step:1,...(typeof move==='number'?{mode:'wait',duration:{value:move,unit:'秒'}}:move)})
 step(s,'submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:[]},refs:{characters:refs.map(id=>({id,fields:[]}))},stopAt:'等待回应',beats:[{order:1,summary:'谷中小憩',panelId:move?'1':''}]})
 return s
}
function submit(s,prose,reviews=[]){
 s.buildSettlementUserMessage(prose)
 const result=s.execSettlementTool('submit_settlement',{verdict:'OK',presenceReviews:reviews})
 if(!result.accepted) throw Error(JSON.stringify(result).slice(0,400))
 return JSON.parse(JSON.stringify(s.getCommitCandidate()))
}
function depart(contact,task,who=base){
 const s=plan(session({previousStat:who}),0,[han])
 const quote='韩映雪挥手辞别。'
 return submit(s,quote+(contact?.quote??'')+(task?.quote??''),[{id:han,status:'离场',quote,...(contact&&{contact}),...(task&&{task})}]).finalSave
}
const work={activity:'修炼',days:3,quote:'她打算独自修炼三日。'}
const wait=(previousStat,seconds)=>plan(session({previousStat}),seconds)
const remit={channel:'十万里传音符',nodeId:town,quote:'我们约好用十万里传音符联系，留好气机印记，送到剑麓迎仙镇。'}
const text='你在谷中。<panel id="1"/>'
const tag=(body,id=han)=>'<contact id="'+id+'">'+body+'</contact>'
const events=s=>s.exportRecoveryDraft().outreach

const record=s=>s.人物.韩映雪.npc信息.离场
const travel=x=>plan(session({previousStat:x}),{mode:'travel',nodeId:town,method:'御空'})
const {world}=session()
const preview=(save,time)=>planOutreach(save,{world,plan:{},start:{time,present:[],contacts:[],battle:[]},dead:p=>!!p.dead})

test('约定异地符信，三日修炼结束后寄出。提前一秒不泄露，听讯不重逢，重试不再计次',()=>{
  const x=depart(remit,work)
  const y=submit(travel(x),'你抵达镇口。<panel id="1"/>').finalSave
  const t=wait(y,3*day-(时间戳(y.时间)-时间戳(x.时间)))
  assert.equal(events(t).pending.动机,'邀约')
  assert.equal(events(t).offers.length,0)
  const z=submit(t,text).finalSave
  assert.equal(时间戳(z.联络.在途.送抵)-时间戳(z.时间),2700)
  const early=wait(z,2699)
  assert.doesNotMatch(early.getGeminiBriefText(),/本轮主线末尾的来讯/)
  assert.doesNotMatch(early.buildPlanningUserMessage(),/预定时段结束/)
  const a=submit(early,text+tag('不应提前收到')).finalSave
  const due=wait(a,1)
  assert.equal(events(due).offers[0].人物ID,han)
  assert.match(due.getGeminiBriefText(),/本轮主线末尾的来讯/)
  assert.ok(due.getGeminiBriefText().includes('<contact id="'+han+'">'))
  assert.ok(!due.getGeminiBriefText().includes('<contact id="人物ID">'))
  assert.ok(!due.exportRecoveryDraft().cutawayOffers.some(x=>x.id===han))
  const raw=text+tag('剑练完了。你若有空，来吃碗面？')
  const draft=JSON.parse(JSON.stringify(due.exportRecoveryDraft({rawProse:raw})))
  const invalid=due.buildSettlementUserMessage(raw)
  assert.match(invalid,/来讯或候见只表示通知到达/)
  assert.equal(due.execSettlementTool('submit_settlement',{verdict:'OK',
    presenceReviews:[{id:han,status:'在场',quote:'剑练完了。'}]}).accepted,false)
  assert.ok(!state(due).联络.上次)
  const pkg=submit(due,raw)
  const retry=submit(session({restoredDraft:draft}),raw)
  assert.equal(pkg.commitVersion,retry.commitVersion)
  assert.match(pkg.cleanProse,/【韩映雪 · 十万里传音符】剑练完了/)
  assert.doesNotMatch(pkg.cleanProse,/<contact/)
  const out=pkg.finalSave
  assert.equal(out.联络.间隔回合,0)
  assert.equal(out.联络.在途,undefined)
  assert.deepEqual(out.人物.韩映雪.npc信息.上次主动联系,out.时间)
  assert.deepEqual(out.presentNpcIds,[])
  assert.equal(record(out).状态,'离场')
  assert.deepEqual(out.人物.沈青舟.持有.物品,y.人物.沈青舟.持有.物品)
  assert.doesNotMatch(JSON.stringify(out),/来吃碗面/)
  assert.match(session({previousStat:out,previousProse:pkg.cleanProse}).buildPlanningUserMessage(),/来吃碗面/)
})

test('没有约定只能到上次分别处求见。主动邀约不追踪改道者，不计入角色相见',()=>{
  const x=depart(undefined,work)
  const s=wait(x,4*day)
  assert.equal(events(s).offers[0].渠道,'亲访')
  const pkg=submit(s,text+tag('谷外传来韩映雪求见的声音。'))
  assert.deepEqual(pkg.finalSave.presentNpcIds,[])
  assert.equal(record(pkg.finalSave).状态,'离场')
  const away=structuredClone(x)
  away.地点.具体地点='远山洞府'
  assert.deepEqual(events(wait(away,4*day)).offers,[])
  const missing=structuredClone(x)
  record(missing).最后确认地点=null
  assert.deepEqual(events(wait(missing,4*day)).offers,[])
  const rival=structuredClone(x)
  rival.人物.韩映雪.npc信息.好感度=-85
  assert.deepEqual(events(wait(rival,4*day)).offers,[])
})

test('在途时改道、相见或身故不再投递。漏写、冒名、重复、夹带面板和切镜不消耗冷却',()=>{
  const x=depart(undefined,work)
  const sent=submit(wait(x,3*day),text).finalSave
  assert.ok(sent.联络.在途)
  for(const change of [x=>x.地点.具体地点='远山洞府',x=>x.presentNpcIds=[han],x=>record(x).状态='坐化']){
    const variant=structuredClone(sent)
    change(variant)
    const s=wait(variant,day)
    assert.equal(events(s).offers.length,0)
    assert.ok(!submit(s,text).finalSave.联络?.在途)
  }
  const due=wait(sent,day),offer=events(due)
  for(const bad of [tag('此处写40至100字纯文本短讯'),tag('假的',li),tag('甲')+tag('乙'),tag('<panel id="1"/>'),tag(tag('夹带')),'<contact id="x">残片']){
    assert.deepEqual(takeDeliveries(text+bad,offer),{text,delivered:[]})
  }
  const ignored=submit(due,text+'<cutaway id="'+han+'">'+tag('不可见')+'</cutaway>')
  assert.equal(ignored.cleanProse,text)
  assert.ok(!ignored.finalSave.联络?.上次)
  assert.equal(events(wait(ignored.finalSave,day)).offers.length,0)
})

test('主线必须有约定凭据，误报配对、跨地伪造距离、越级符、错期或借用切镜均不能入档',()=>{
  for(const bad of [{...remit,channel:'配对传讯玉简'},{...remit,localLi:1},
      {...remit,channel:'万里传音符',quote:'约定万里传音符发往剑麓迎仙镇。'},
      {...remit,days:3},{...remit,nodeId:'loc_fj_04_005'},{...remit,fee:4}]){
    assert.throws(()=>depart(bad),/presenceReviews/)
  }
  const s=plan(session({previousStat:base}),0,[han])
  s.buildSettlementUserMessage('她挥手告别。<cutaway id="'+li+'">'+remit.quote+'</cutaway>')
  const result=s.execSettlementTool('submit_settlement',{verdict:'OK',
    presenceReviews:[{id:han,status:'离场',quote:'她挥手告别',contact:remit}]})
  assert.equal(result.accepted,false)
})

test('明确约期独立于普通联系。两日后到镇外候见，要实际计入赶路工时，不能直接加入在场名单',()=>{
  const x=depart({channel:'亲访',nodeId:town,days:2,quote:'二日后，我亲自去剑麓迎仙镇赴约。'})
  x.联络={上次:x.时间,间隔回合:0}
  const trip=record(x).优先事务
  assert.equal(trip.活动,'赶路')
  assert.equal(trip.时长秒,122053)
  const moved=travel(x)
  assert.deepEqual(events(moved).offers,[])
  const y=submit(moved,text).finalSave
  const t=wait(y,2*day-trip.时长秒)
  assert.equal(record(state(t)).累计秒.赶路,trip.时长秒)
  assert.ok(events(t).offers[0].履约)
  const pkg=submit(t,text+tag('韩映雪按约到了镇口，正在外面等候。'))
  assert.equal(record(pkg.finalSave).联络.已履约,true)
  assert.deepEqual(pkg.finalSave.联络.上次,x.时间)
  assert.deepEqual(pkg.finalSave.presentNpcIds,[])
  assert.deepEqual(events(wait(pkg.finalSave,day)).offers,[])
})

test('玉简和书信分别按约定发信日和运输时间送达，未入包、未挤占普通名额',()=>{
  for(const [channel,quote,seconds] of [
    ['配对传讯玉简','我们各执一枚配对传讯玉简，三日后传讯到剑麓迎仙镇。',0],
    ['青鸟信驿','三日后通过青鸟信驿寄到剑麓迎仙镇，已安排妥当。',day],
  ]){
    const x=depart({channel,quote,nodeId:town,days:3})
    const y=submit(travel(x),text).finalSave
    const early=wait(y,3*day+seconds-122053-1)
    assert.deepEqual(events(early).offers,[])
    const ontime=wait(submit(early,text).finalSave,1)
    assert.equal(events(ontime).offers[0].渠道,channel)
    const result=submit(ontime,text+tag('有一则新消息待查。')).finalSave
    assert.ok(!result.联络.上次)
    assert.deepEqual(result.人物.沈青舟.持有.物品,x.人物.沈青舟.持有.物品)
  }
})

function crowd(n){
  const save={时间:base.时间,地点:base.地点,人物:{沈青舟:{}}}
  for(let i=0;i<n;i++){
    const id='友人'+i
    save.人物[id]={人物ID:id,npc信息:{道侣:true,离场:{状态:'离场',离场时间:base.时间,
      最后确认地点:base.地点,联络:{渠道:'配对传讯玉简',节点:base.地点.节点,耗时秒:0},
      遭遇:{最近:[]}}}}
  }
  return save
}
function simulate(count,n,span){
  const save=crowd(count),turns=[]
  for(let i=1;i<=n;i++){
    const before=save.时间
    save.时间=加时(before,span)
    for(const p of Object.values(save.人物).slice(1)) p.npc信息.离场.遭遇.最近=[
      {类型:'负伤',时间:save.时间,事由:'脱险后报平安'}]
    const plan=preview(save,before)
    assert.ok(plan.offers.length<=1)
    if(plan.offers.length) turns.push(i)
    settleOutreach(save,plan,plan.offers)
  }
  return turns
}
test('百人压力测试，个人三十日，全局十日与五轮必须同时满足',()=>{
  assert.deepEqual(simulate(100,30,day),[1,11,21])
  assert.deepEqual(simulate(100,30,30*day),[1,6,11,16,21,26])
  assert.deepEqual(simulate(100,100,60),[1])
  assert.deepEqual(simulate(1,35,day),[1,31])
})

test('无变化、旧事、战斗、在途和身亡均不打扰。有新事时按影响与上次联系时间择一',()=>{
  const x=crowd(3),before=x.时间
  x.时间=加时(before,3650*day)
  assert.equal(preview(x,before).offers.length,0)
  for(const p of Object.values(x.人物).slice(1)) p.npc信息.离场.遭遇.最近=[
    {类型:'交友',时间:加时(before,20*day),事由:'十年前交友'}]
  assert.equal(preview(x,before).offers.length,0)
  const changes=['交友','负伤','损寿']
  for(let i=0;i<3;i++) x.人物['友人'+i].npc信息.离场.遭遇.最近.push({类型:changes[i],时间:x.时间,事由:'新事'})
  assert.equal(preview(x,before).offers[0].动机,'求助')
  for(const blocked of [{在途:{}},{战况:{}}]) assert.deepEqual(preview({...x,...blocked},before).offers,[])
  x.人物.友人2.dead=true
  assert.equal(preview(x,before).offers[0].动机,'报平安')
})

test('同一节点的神识传音须明示距离和感知，约定时点之前无来讯，送达后不自动再次履约',()=>{
  const link={channel:'神识传音',days:1,localLi:1000,quote:'我们相隔一千里仍可感知对方，约好一日后神识传音。'}
  assert.throws(()=>depart({...link,localLi:undefined}),/presenceReviews/)
  assert.throws(()=>depart({...link,quote:'相隔一千里，约好一日后神识传音。'}),/presenceReviews/)
  assert.throws(()=>depart({...link,localLi:1001,quote:link.quote.replace('一千里','一千零一里')}),/presenceReviews/)
  const x=depart(link)
  const s=wait(x,day-1)
  assert.deepEqual(events(s).offers,[])
  const due=wait(submit(s,text).finalSave,1)
  assert.equal(events(due).offers[0].渠道,'神识传音')
  const pkg=submit(due,text+tag('神识里传来一句平安。'))
  assert.ok(record(pkg.finalSave).联络.已履约)
  assert.equal(events(wait(pkg.finalSave,day)).offers.length,0)
})

test('首批新素材可引发相助，提及材料不改变归属，也不重复邀请',()=>{
  const site=structuredClone(base)
  site.地点={...site.地点,节点:'loc_fj_04_080',节点名:'冰隙苔原',具体地点:'冰隙苔原'}
  const x=depart(undefined,{activity:'采集游历',days:120,quote:'她要采集一百二十日。'},site)
  const s=wait(x,31*day)
  const [offer]=events(s).offers
  assert.equal(offer.动机,'主动相助')
  assert.match(offer.事由,/冰隙灵苔/)
  const out=submit(s,text+tag('韩映雪在外边递了句话，问你可缺冰隙灵苔。')).finalSave
  const item=record(out).收益.素材.物品ID
  assert.equal(out.人物.沈青舟.持有.物品[item],undefined)
  assert.equal(out.人物.韩映雪.持有.物品[item],1)
  assert.deepEqual(events(wait(out,day)).offers,[])
})

test('同时到期的几份承诺在同一轮露面，原有问候额度不变，未呈现的承诺继续保留',()=>{
  const x=crowd(3),before=x.时间
  x.时间=加时(before,day)
  x.联络={上次:before,间隔回合:0}
  for(const p of Object.values(x.人物).slice(1))
    Object.assign(p.npc信息.离场.联络,{约期日:1,依据:'一日后传讯。'})
  const plan=preview(x,before)
  assert.equal(plan.offers.length,3)
  const parsed=takeDeliveries(text+tag('安好','友人0')+tag('我也安好','友人2'),plan)
  settleOutreach(x,plan,parsed.delivered)
  assert.deepEqual(x.联络.上次,before)
  assert.equal(x.联络.上轮.length,2)
  assert.deepEqual(preview(x,x.时间).offers.map(x=>x.人物ID),['友人1'])
})
