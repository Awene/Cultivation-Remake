import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createPlanDTurnSession} from './cultivation-remake/src/slice-session.mjs'
import {renderProseWithBattlePanels} from './cultivation-remake/src/host-tt.mjs'
import {advanceRumors,localNews,settleRumors} from './cultivation-remake/lib/world/rumors.mjs'
import {时间戳,加时} from './cultivation-remake/lib/growth/clock.mjs'

const read=name=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+name+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const session=(opts={})=>createPlanDTurnSession(data,opts)
const state=s=>s.exportRecoveryDraft().stagedSave
const initial=session(),world=initial.world,base=state(initial),day=86400
const plain='你在谷中静坐。'
const spent=plain+'<panel id="1"/>'
const copy=x=>JSON.parse(JSON.stringify(x))
function pass(x,days){
  const y={地点:copy(x.地点),时间:加时(x.时间,day*days),传闻:x.传闻&&copy(x.传闻)}
  advanceRumors(y,x.时间,world)
  return y
}
function plan(s,days=0,rumors=[]) {
  if(days){
    const result=s.execPlannerTool('advance_scene',{mode:'wait',step:1,duration:{unit:'日',value:days}})
    assert.ok(result.accepted,result.error)
  }
  const r=s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,scene:{},refs:{rumors},stopAt:'等待回应',beats:[{order:1,summary:'山中',panelId:days?'1':''}]})
  assert.ok(r.accepted,r.error)
  return s
}
function commit(s,prose,extra={}){
  s.buildSettlementUserMessage(prose)
  const v=s.execSettlementTool('submit_settlement',{verdict:'OK',...extra})
  assert.ok(v.accepted,JSON.stringify(v.errors))
  return copy(s.getCommitCandidate())
}

test('时间到了才有新消息。忽略不会接委托、发奖励或让主角知道，不往聊天原文追加面板',()=>{
  const s=session()
  const before=s.buildPlanningUserMessage()
  plan(s,30)
  const [news]=localNews(state(s),world)
  assert.ok(news)
  assert.ok(!before.includes(news.text))
  assert.ok(s.getGeminiBriefText().includes(news.text))
  assert.ok(s.buildSettlementUserMessage(spent).includes(news.id))
  const x=commit(s,spent)
  assert.equal(x.cleanProse,spent)
  assert.deepEqual(x.memoryDelta.newEvents,[])
  assert.deepEqual(x.finalSave.历练,base.历练)
  assert.deepEqual(x.finalSave.人物.沈青舟.持有.灵石,base.人物.沈青舟.持有.灵石)
  assert.equal(x.panels.rumor.text,news.text)
  assert.equal(localNews(x.finalSave,world)[0].heardByPlayer,false)
  const t=session({previousStat:x.finalSave})
  assert.equal(t.buildPlanningUserMessage().split(news.text).length,2)
  const y=commit(plan(t),plain)
  assert.deepEqual(y.finalSave.传闻,x.finalSave.传闻)
  assert.equal(y.panels.rumor,undefined)
  const el={querySelectorAll:()=>[]}
  for(let i=0;i<2;i++) renderProseWithBattlePanels(el,spent,'',1,x.panels)
  assert.ok(el.innerHTML.includes(news.text))
  assert.equal(el.innerHTML.split('坊间传闻').length,2)
  assert.match(el.innerHTML,/<details class="remake-time-panel remake-rumor">/)
  assert.ok(el.innerHTML.indexOf('坊间传闻')>el.innerHTML.indexOf(plain))
  x.panels.rumor.text='<img onerror="err">'
  renderProseWithBattlePanels(el,spent,'',1,x.panels)
  assert.doesNotMatch(el.innerHTML,/<img/)
})

test('只有主线原句可以核验听闻，听闻后不复读，规划可按编号追查代词所指并结案',()=>{
  const s=plan(session(),30),[news]=localNews(state(s),world)
  const quote='你听见脚夫们在谈论「'+news.title+'」'
  const story=spent+quote+'，谁也说不清真伪。'
  s.buildSettlementUserMessage(story)
  const heard={id:news.id,status:'听闻',quote}
  for(const bad of [{...heard,quote:news.text},{...heard,id:'rumor_unknown'}]){
    const r=s.execSettlementTool('submit_settlement',{verdict:'OK',rumorReviews:[bad]})
    assert.equal(r.accepted,false)
    assert.equal(r.errors[0].path,'rumorReviews')
    assert.equal(localNews(state(s),world)[0].heardByPlayer,false)
  }
  const x=commit(s,story,{rumorReviews:[heard]})
  assert.equal(x.panels.rumor,undefined)
  assert.equal(x.finalSave.传闻.条目.find(r=>r.id===news.id).heardByPlayer,true)
  const quiet=session({previousStat:x.finalSave})
  assert.ok(quiet.buildPlanningUserMessage().includes(news.id))
  assert.ok(!plan(quiet).getGeminiBriefText().includes(news.text))
  const deny=session({previousStat:x.finalSave,playerInput:'暂时不去追查'+news.title})
  assert.ok(!plan(deny).getGeminiBriefText().includes(news.text))
  const t=session({previousStat:x.finalSave,playerInput:'查查上次说的那件事'})
  assert.ok(t.buildPlanningUserMessage().includes(news.text))
  assert.ok(plan(t,0,[news.id]).getGeminiBriefText().includes(news.text))
  const done='你向当事人核实了「'+news.title+'」的原委'
  const y=commit(t,done+'。',{rumorReviews:[{...heard,status:'解决',quote:done}]})
  assert.equal(y.finalSave.传闻.条目.find(r=>r.id===news.id).status,'已解决')
  assert.ok(!session({previousStat:y.finalSave,playerInput:news.title}).buildPlanningUserMessage().includes(news.text))
})

test('按传播范围、期限和已听闻标记过滤。切换地点不改变池，战斗、在途和过时消息不弹卡',()=>{
  const x=pass(base,30),item=localNews(x,world)[0]
  x.传闻.条目=[item]
  item.spreadScope='本地'
  assert.deepEqual(localNews(x,world),[])
  x.地点.节点=item.originNodeId
  assert.equal(localNews(x,world)[0].id,item.id)
  item.spreadScope='本州'
  x.地点.节点='loc_fj_17_001'
  assert.deepEqual(localNews(x,world),[])
  item.spreadScope='全凡界'
  assert.equal(localNews(x,world)[0].id,item.id)
  for(const k of ['战况','在途']){
    assert.equal(settleRumors({...x,[k]:{}},base.时间,[item],plain),undefined)
  }
  assert.equal(settleRumors(x,x.时间,[item],plain),undefined)
  x.时间=item.expires
  assert.deepEqual(localNews(x,world),[])
  x.时间=base.时间
  assert.deepEqual(localNews(x,world),[])
})

test('分楼、重试和换候选沿用同一批消息，闭关五百年最多展开最近三期',()=>{
  const s=plan(session(),30)
  const draft=copy(s.exportRecoveryDraft({rawProse:spent}))
  const x=commit(s,spent)
  const retry=commit(session({restoredDraft:draft}),spent)
  const alt=commit(plan(session({swipe:3}),30),spent)
  const pre=commit(plan(session(),29),spent)
  assert.equal(pre.panels.rumor,undefined)
  const split=commit(plan(session({previousStat:pre.finalSave}),1),spent)
  for(const result of [retry,alt,split]){
    assert.deepEqual(result.finalSave.传闻,x.finalSave.传闻)
    assert.deepEqual(result.panels.rumor,x.panels.rumor)
  }
  const leap=pass(base,500*365)
  assert.deepEqual(pass(pass(base,500*365-47),47).传闻,leap.传闻)
  assert.ok(leap.传闻.条目.length<=Object.keys(world.lore.pack.domains).length*3)
  for(const r of leap.传闻.条目){
    assert.ok(时间戳(r.expires)>时间戳(leap.时间))
    assert.ok(时间戳(r.published)<=时间戳(leap.时间))
  }
  assert.ok(!pass(x.finalSave,90).传闻.条目.some(e=>e.id===x.finalSave.传闻.条目[0].id))
})

test('外地消息与本州同题不连弹，不同标题可并存，长时间跳过仍只有一张读者面板',()=>{
  const x=pass(base,30),older=localNews(x,world)[0]
  older.spreadScope='全凡界'
  older.domainId='dom_fj_17'
  older.originNodeId='loc_fj_17_008'
  const y=pass(x,30)
  const other=localNews(y,world).find(r=>r.domainId==='dom_fj_04')
  const newer={...other,id:'another',title:older.title,text:older.text}
  y.传闻.条目=[newer,other,older]
  assert.deepEqual(localNews(y,world).map(r=>r.id),[other.id,older.id])
  const panel=settleRumors(y,x.时间,localNews(y,world),plain)
  assert.equal(panel.text,other.text)
  const jump=commit(plan(session(),90),spent)
  assert.ok(localNews(jump.finalSave,world).length>1)
  assert.equal(Object.values(jump.panels).filter(p=>p.type==='rumor').length,1)
  assert.equal(jump.panels.rumor.text,localNews(jump.finalSave,world)[0].text)
})

test('只从公开节点选题，GM 矛盾和秘密不进入面板或 Gemini 简报，无公开来源就不生消息',()=>{
  const s=plan(session(),30),x=commit(s,spent)
  const dataText=JSON.stringify(x.panels.rumor)+s.getGeminiBriefText()
  for(const row of x.finalSave.传闻.条目){
    const place=world.lore.pack.nodes[row.originNodeId]
    assert.ok(!place.hidden && !world.graph.nodeById.get(row.originNodeId).hidden)
    for(const secret of place.gm.tension??[]) assert.ok(!dataText.includes(secret))
  }
  const empty={地点:base.地点,时间:加时(base.时间,365*day)}
  const hidden={graph:world.graph,lore:{pack:{nodes:{hidden:{id:'loc_fj_04_001',template:'势力宗门',hidden:true}}}}}
  advanceRumors(empty,base.时间,hidden)
  assert.deepEqual(empty.传闻.条目,[])
})
