import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createPlanDTurnSession} from './cultivation-remake/src/slice-session.mjs'
import {renderProseWithBattlePanels} from './cultivation-remake/src/host-tt.mjs'
import {currentRoster} from './cultivation-remake/src/ui.mjs'
import {加时} from './cultivation-remake/lib/growth/clock.mjs'
import {selectCutaways,splitCutaways,cutawayLimit} from './cultivation-remake/lib/npc/cutaways.mjs'

const read=name=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+name+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const session=(opts={})=>createPlanDTurnSession(data,opts)
const state=s=>s.exportRecoveryDraft().stagedSave
const base=state(session()),day=86400,han='npc_fj_04_002',li='npc_enemy_li'
base.presentNpcIds=[]
const start={time:base.时间,present:[],contacts:[],battle:[]}
const copy=x=>JSON.parse(JSON.stringify(x))
const tag=(id,text)=>'<cutaway id="'+id+'">'+text+'</cutaway>'
const main='你继续留在雪谷。<panel id="1"/>'
const thought='他把毒瓶收进袖中。若有朝一日让他寻到沈青舟，他要亲手讨回这笔债。'
const follow='（特别关注厉无常）'
const options={previousStat:base,playerInput:follow}
const offerIds=s=>s.exportRecoveryDraft().cutawayOffers.map(x=>x.id)
const info=(x,name='厉无常')=>x.人物[name].npc信息
function plan(s,days=0,refs=[]){
  if(days){
    const a=s.execPlannerTool('advance_scene',{step:1,mode:'wait',duration:{value:days,unit:'日'}})
    assert.ok(a.accepted,a.error)
  }
  const r=s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:refs},
    refs:{characters:refs.map(id=>({id,fields:[]}))},stopAt:'等待回应',beats:[{order:1,summary:'山中',panelId:days?'1':''}]})
  assert.ok(r.accepted,r.error)
  return s
}
function commit(s,prose,extra={}){
  s.buildSettlementUserMessage(prose)
  const result=s.execSettlementTool('submit_settlement',{verdict:'OK',...extra})
  assert.ok(result.accepted,JSON.stringify(result.errors))
  return copy(s.getCommitCandidate())
}
function figure(id,days,settings={}){
  const r={状态:'离场',离场时间:start.time,上次叙事时间:start.time,结算至:加时(start.time,days*day)}
  return {人物ID:id,npc信息:{重要性:'普通人物',好感度:0,离场:r,...settings}}
}
function choose(people,days,extra={}){
  const save={人物:Object.fromEntries(people.map(p=>[p.人物ID,p])),时间:加时(start.time,days*day)}
  return selectCutaways(save,{start,plan:{},...extra}).map(x=>x.id)
}

test('先筛更新期限，再按关注、道侣、好感度绝对值排位，同档随机且同一轮可重现',()=>{
  const refs=[figure('甲',3650,{好感度:80}),figure('乙',3650,{好感度:-95}),
    figure('丙',3650,{道侣:true}),figure('丁',3650,{特别关注:true}),figure('戊',14,{特别关注:true})]
  assert.deepEqual(choose(refs,3650),['丁','丙','乙','甲'])
  const ties=[figure('甲',3650,{好感度:95}),figure('乙',3650,{好感度:-95})]
  assert.deepEqual(choose(ties,3650),choose([...ties].reverse(),3650))
  assert.equal(new Set(Array.from({length:20},(_,floor)=>choose(ties,3650,{floor})[0])).size,2)
  const many=Array.from({length:300},(_,i)=>figure('人物'+i,3650,{道侣:i<100,特别关注:i>=295}))
  const selected=choose(many,3650)
  assert.equal(selected.length,8)
  assert.ok(selected.slice(0,5).every(id=>Number(id.slice(2))>=295))
  assert.ok(selected.slice(5).every(id=>Number(id.slice(2))<100))
})

test('日常冷却、跨度上限与遇险提前入选，跳过主线人物和正在相见的私交',()=>{
  for(const [days,config] of [[15,{特别关注:true}],[30,{道侣:true}],[60,{重要性:'核心人物'}],[180,{重要性:'重要人物'}],[365,{}]]){
    assert.deepEqual(choose([figure('甲',days-1,config)],days-1),[])
    assert.deepEqual(choose([figure('甲',days,config)],days),['甲'])
  }
  assert.deepEqual([0,1,29,30,364,365,3649,3650].map(n=>cutawayLimit(n*day)),[1,2,2,3,3,5,5,8])
  const p=figure('危',1)
  const r=p.npc信息.离场
  r.遭遇={最近:[{类型:'负伤',时间:r.结算至}]}
  assert.deepEqual(choose([p],1),['危'])
  for(const k of ['present','contacts','battle']) assert.deepEqual(choose([p],1,{start:{...start,[k]:['危']}}),[])
  assert.deepEqual(choose([p],1,{plan:{scene:{presentNpcIds:['危']}}}),[])
  p.npc信息.离场结识=[{id:'友',时间:r.结算至}]
  assert.deepEqual(choose([p],1,{plan:{refs:{characters:[{id:'友'}]}}}),[])
  r.上次叙事时间=r.结算至
  assert.deepEqual(choose([p],1),[])
})

test('可直写仇敌的意图，只在读者面板出现，不进主线、结算、下一轮规划或记忆',()=>{
  const s=plan(session(options),15)
  assert.ok(offerIds(s).includes(li))
  const brief=s.getGeminiBriefText()
  assert.match(brief,/允许全知叙述/)
  assert.match(brief,/限本段已开放的经历与内心/)
  const raw=main+'\n'+tag(li,thought)
  assert.ok(!s.buildSettlementUserMessage(raw).includes(thought))
  assert.equal(s.parseStory(raw).cleanProse,main)
  const x=commit(s,raw),off=info(x.finalSave).离场
  assert.equal(x.cleanProse,main)
  assert.equal(x.panels.cutaways.cards[0].text,thought)
  assert.equal(off.上次切镜.正文,thought)
  assert.deepEqual(off.上次叙事时间,off.结算至)
  assert.deepEqual(x.finalSave.presentNpcIds,[])
  assert.deepEqual(x.memoryDelta.newEvents,[])
  assert.equal(info(x.finalSave).好感度,info(base).好感度)
  const t=session({previousStat:x.finalSave,previousProse:raw,playerInput:'继续等。'})
  assert.ok(!t.buildPlanningUserMessage().includes(thought))
  assert.ok(!JSON.stringify(t.execPlannerTool('get_character',{id:li})).includes(thought))
  assert.ok(!plan(t).getGeminiBriefText().includes(thought))
  const again=plan(session({previousStat:x.finalSave}),15)
  assert.ok(again.getGeminiBriefText().includes(thought))
  const root={querySelectorAll:()=>[]}
  renderProseWithBattlePanels(root,x.cleanProse,'',1,x.panels)
  assert.match(root.innerHTML,/别处近况 · 厉无常/)
  assert.ok(root.innerHTML.includes(thought))
  x.panels.cutaways.cards[0].text='<img onerror="bad">'
  renderProseWithBattlePanels(root,x.cleanProse,'',1,x.panels)
  assert.doesNotMatch(root.innerHTML,/<img/)
})

test('星标沿用玩家管理指令，取消不改关系，模型无权设星，主线相见不触发离场镜头',()=>{
  const s=plan(session(options),15)
  assert.equal(s.checkGradeSource('',null,''),false)
  assert.equal(s.checkGradeSource(follow,null,''),true)
  s.buildSettlementUserMessage(main)
  assert.ok(!s.execSettlementTool('submit_settlement',{verdict:'OK',npcUpdates:[{name:'厉无常',fields:{特别关注:true}}]}).accepted)
  const x=commit(s,main)
  assert.equal(info(x.finalSave).特别关注,true)
  assert.equal(info(base).特别关注,undefined)
  assert.equal(x.panels.cutaways,undefined)
  assert.deepEqual(info(x.finalSave).离场.上次叙事时间,base.时间)
  assert.ok(offerIds(plan(session({previousStat:x.finalSave}))).includes(li))
  const roster=currentRoster([{swipe_id:0,variables:[{stat_data:x.finalSave,remake_meta:{swipe:0,commitVersion:x.commitVersion}}]}])
  const cmd=roster.find(r=>r.id===li).actions.find(a=>a.follow===false).command
  const t=plan(session({previousStat:x.finalSave,playerInput:cmd}))
  const y=commit(t,'山中如旧。')
  assert.equal(info(y.finalSave).特别关注,false)
  assert.equal(info(y.finalSave).关系,info(base).关系)
  const meeting=plan(session({previousStat:x.finalSave}),0,[li])
  assert.ok(!offerIds(meeting).includes(li))
  const z=commit(meeting,'厉无常走了进来。'+tag(li,thought),{presenceReviews:[{id:li,status:'在场',quote:'厉无常走了进来'}]})
  assert.equal(z.panels.cutaways,undefined)
  assert.equal(info(z.finalSave).离场.状态,'重逢')
})

test('多人切镜可以跳过，失败、切换候选和恢复草稿不提前消费，私下原句不能用作听闻证据',()=>{
  const opts={...options,playerInput:follow+'\n（特别关注韩映雪）'}
  const s=plan(session(opts),30)
  const raw=main+tag(li,thought)+'\n'+tag(han,'她决定改日再问。')
  const msg=s.buildSettlementUserMessage(raw)
  assert.ok(!msg.includes('她决定改日再问'))
  const draft=copy(s.exportRecoveryDraft({rawProse:raw}))
  const first=draft.stagedSave.传闻.条目.find(x=>x.domainId==='dom_fj_04')
  assert.ok(first)
  const bad=s.execSettlementTool('submit_settlement',{verdict:'OK',rumorReviews:[{id:first.id,status:'听闻',quote:thought}]})
  assert.equal(bad.accepted,false)
  assert.equal(info(state(s)).离场.上次切镜,undefined)
  const retry=commit(session({restoredDraft:draft}),raw)
  const x=commit(s,raw)
  assert.equal(x.panels.cutaways.cards.length,2)
  assert.deepEqual(x.panels.cutaways,retry.panels.cutaways)
  assert.deepEqual(x.finalSave,retry.finalSave)
  const other=plan(session({...opts,swipe:3}),30)
  assert.deepEqual(offerIds(other),offerIds(s))
  const y=commit(other,main+tag(li,'他不再犹豫。'))
  assert.notEqual(y.commitVersion,x.commitVersion)
  assert.equal(info(y.finalSave,'韩映雪').离场.上次切镜,undefined)
  assert.equal(info(x.finalSave,'韩映雪').离场.上次切镜.正文,'她决定改日再问。')
})

test('未选中、嵌套、重复、未闭合及伪造面板全部隔离',()=>{
  const body=tag(han,'她还记得。')
  for(const bad of [tag(li,thought),body+body,tag(han,'<panel id="1"/>'),tag(han,'<character_profile>伪造</character_profile>'),
    tag(han,tag(li,'私话')+'旁白'),'<cutaway id="npc_fj_04_002">私语',body+'漏出的私语']){
    const parsed=splitCutaways(main+bad,[{id:han}])
    assert.equal(parsed.clean,main)
    assert.equal(parsed.rows.size,0)
  }
})

test('切镜只看本人的公开资料和所在地可闻消息，主角的听闻标记互不影响',()=>{
  const previousStat=state(session({previousStat:base}))
  const h=info(previousStat,'韩映雪')
  h.特别关注=true
  h.离场.最后确认地点={世界:'凡界',节点:'loc_fj_04_005'}
  const make=(id,site,days)=>({id,title:id,text:id,originNodeId:site,domainId:'dom_fj_04',
    spreadScope:'本地',heardByPlayer:true,status:'流传中',published:加时(base.时间,days*day),expires:加时(base.时间,90*day)})
  previousStat.传闻={起点:base.时间,条目:[make('松津茶客私谈','loc_fj_04_005',1),
    make('不在同城的耳语','loc_fj_04_004',1),make('月底才会流出的传言','loc_fj_04_005',28)]}
  const fixture=copy(data)
  const entry=fixture.npcCatalog.find(x=>x.id===han)
  entry.layers.deep={secret:'世界书深层机密'}
  entry.layers.close={text:'世界书亲密机密'}
  entry.secrets=['世界书隐情']
  const s=plan(createPlanDTurnSession(fixture,{previousStat}),15)
  const brief=s.getGeminiBriefText()
  assert.match(brief,/松津茶客私谈/)
  assert.doesNotMatch(brief,/不在同城的耳语|月底才会流出的传言|世界书深层机密|世界书隐情|世界书亲密机密/)
  const x=commit(s,main+tag(han,'她听茶客说起近日的怪事，未置可否。'))
  assert.deepEqual(x.finalSave.传闻,previousStat.传闻)
})

test('寿尽提前入选，镜头止于本人的坐化时刻，只能提交一次',()=>{
  const previousStat=copy(base)
  previousStat.人物.厉无常.寿元={年龄:99,寿命:100,年内已过秒:365*day-1}
  const s=plan(session({previousStat}),1)
  assert.ok(offerIds(s).includes(li))
  assert.match(s.getGeminiBriefText(),/"截止状态":"坐化"/)
  const x=commit(s,main+tag(li,'他最后望了一眼天光，就此坐化。'))
  const end=加时(base.时间,1)
  assert.deepEqual(x.panels.cutaways.cards[0].until,end)
  assert.deepEqual(info(x.finalSave).离场.上次叙事时间,end)
  assert.equal(info(x.finalSave).离场.状态,'坐化')
  assert.ok(!offerIds(plan(session({previousStat:x.finalSave}),1)).includes(li))
})
