import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { EventEmitter } from 'node:events'
import { createPlanDController, previousCommittedProse } from './cultivation-remake/src/host-tt.mjs'
import { createPlanDTurnSession, createLocalRecoveryStore, PLAN_D_PLANNER_PROMPT, PLAN_D_SETTLEMENT_PROMPT } from './cultivation-remake/src/slice-session.mjs'
import { readMemoryBranch } from './cultivation-remake/lib/memory/branch.mjs'
import { hashText } from './cultivation-remake/lib/settlement/mvu-commit.mjs'

const read=n=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const han='npc_fj_04_002',enemy='npc_enemy_li'
const secret='密信藏在后院枯井的第三块砖下'
const promise='重阳在断虹亭归还七星簪'
const ev=(extra={})=>({id:'e',floor:1,type:'秘密',keywords:['密信','枯井'],status:'active',summary:secret,
  participants:[han],knownBy:[han],...extra})
const session=(events=[],opts={})=>createPlanDTurnSession(data,{memoryArchive:{events},...opts})
function planArgs(events=[],ids=[han]){
  return {elapsedSeconds:0,scene:{presentNpcIds:ids},refs:{characters:ids.map(id=>({id,fields:[]})),events},
    beats:[{order:1,summary:'停下脚步。'}],stopAt:'等待回应'}
}
function prepare(s,events=[],ids) {
  const r=s.execPlannerTool('submit_plan_handoff',planArgs(events,ids))
  assert.ok(r.accepted,r.error)
  return s.getGeminiBriefText()
}
const settle=(s,memoryOps)=>s.execSettlementTool('submit_settlement',{verdict:'OK',memoryOps})
const ref=(audience,extra={})=>({id:'e',mode:'summary',audience,...extra})
function candidate(floor,swipe,mes,memoryDelta,parent) {
  const meta={floor,swipe,commitVersion:'v'+floor+'.'+swipe,textHash:hashText(mes),memoryDelta}
  if (parent!==undefined) meta.memoryParent=parent
  return {remake_meta:meta}
}

test('主角、出场人物都须知情，切镜不授权主角，越权、空受众、失效旧版和伪引文都不透出',()=>{
  const brief=(events,refs,ids)=>prepare(session(events),refs,ids)
  assert.doesNotMatch(brief([ev()],[ref(['player'])]),/枯井/)
  assert.doesNotMatch(brief([ev()],[ref([han])]),/枯井/)
  assert.doesNotMatch(brief([ev()],[ref([han],{cutawayNpcId:han})],[]),/枯井/)
  const cut=brief([ev()],[ref([han,'player'],{cutawayNpcId:han})])
  assert.match(cut,/仅限切镜中的韩映雪.*不可转为主角认知.*枯井/)
  const allowed=ev({knownBy:['player',han],quote:'井底有信'})
  assert.doesNotMatch(brief([allowed],[ref([])]),/枯井/)
  assert.doesNotMatch(brief([allowed],[ref([enemy])],[enemy]),/枯井/)
  assert.doesNotMatch(brief([allowed],[ref([han])],[]),/枯井/)
  assert.doesNotMatch(brief([{...allowed,status:'corrected'}],[ref(['player'])]),/枯井/)
  assert.doesNotMatch(brief([{...allowed,floor:99999}],[ref(['player'])]),/枯井/)
  const mixed=brief([allowed],[ref([enemy,'player'],{mode:'quote',quote:'我自己捏造的原文'})],[enemy])
  assert.match(mixed,/仅限主角调用.*枯井/)
  assert.doesNotMatch(mixed,/捏造的原文|井底有信/)
  assert.match(brief([allowed],[ref(['player',han],{mode:'quote',quote:'井底有信'})]),/主角、韩映雪.*井底有信/)
  assert.match(PLAN_D_PLANNER_PROMPT,/knownBy/)
  assert.match(PLAN_D_SETTLEMENT_PROMPT,/addKnownBy/)
})

test('记忆核验区分参与和知情，引用必须来自可见正文，不能把秘密、失败提案或改文当作告知',()=>{
  const s=session()
  prepare(s)
  const line='韩映雪独自看完了密信。'
  s.buildSettlementUserMessage(line+'<character_profile id="other"><identity>你也知道内情</identity></character_profile>')
  const event={type:'秘密',participants:['player',han],summary:'韩映雪调查了主角的过往身世',keywords:['过往']}
  assert.equal(settle(s,{addEvents:[event]}).accepted,false)
  assert.equal(settle(s,{addEvents:[{...event,knownBy:[han],quote:'你也知道内情'}]}).accepted,false)
  assert.ok(settle(s,{addEvents:[{...event,knownBy:[han],quote:line},{...event,knownBy:[]}]}).accepted)
  const delta=s.getCommitCandidate().memoryDelta
  assert.deepEqual(delta.newEvents.map(e=>e.knownBy),[[han],[]])
  assert.equal(delta.newEvents[0].quote,line)
  const t=session([ev()],{maxSettlementAttempts:8})
  prepare(t)
  const spoken='韩映雪把密信的位置一五一十告诉了你。'
  t.buildSettlementUserMessage(spoken)
  const update=extra=>settle(t,{updateEvents:[{id:'e',...extra}]})
  for(const bad of [{id:'错分支',addKnownBy:['player'],quote:spoken},{addKnownBy:['player']},
      {addKnownBy:['player'],quote:'主角早就知道了'},{addKnownBy:['unknown'],quote:spoken},
      {knownBy:['player'],status:'fulfilled'},{status:'corrected',addKnownBy:['player'],quote:spoken}])
    assert.equal(update(bad).accepted,false,JSON.stringify(bad))
  assert.equal(update({addKnownBy:['player','player',han],quote:spoken}).accepted,true)
  assert.deepEqual(t.mem.eventById.get('e').knownBy,[han])
  assert.deepEqual(t.getCommitCandidate().memoryDelta.updatedEvents,[{id:'e',addKnownBy:['player'],quote:spoken}])
})

test('切候选只重放当前分支的状态和知情增量，保留共同祖先，改文和无效来源不参与索引',()=>{
  const creation='她看了密信。',spoken='她告诉了你整件事。',other='她只说后院有口井。'
  const chat=[{is_user:true,mes:'问询'},{mes:creation,variables:[candidate(1,0,creation,{newEvents:[ev()]},null)]}]
  const root=readMemoryBranch(chat)
  chat.push({is_user:true,mes:'然后呢'},{mes:spoken,swipe_id:0,variables:[
    candidate(3,0,spoken,{updatedEvents:[{id:'e',status:'fulfilled',addKnownBy:['player'],quote:spoken}]},root.key),
    candidate(3,1,other,{newEvents:[ev({id:'rumor',summary:other,knownBy:['player',han]})]},root.key)
  ]})
  const yes=readMemoryBranch(chat)
  assert.equal(yes.archive.events[0].status,'fulfilled')
  assert.deepEqual(yes.archive.events[0].knownBy,[han,'player'])
  assert.deepEqual(root.archive.events[0].knownBy,[han])
  assert.deepEqual(readMemoryBranch(structuredClone(chat)),yes)
  assert.deepEqual(readMemoryBranch(chat,2),root)
  Object.assign(chat[3],{swipe_id:1,mes:other})
  const no=readMemoryBranch(chat)
  assert.notEqual(no.key,yes.key)
  assert.equal(no.archive.events[0].status,'active')
  assert.deepEqual(no.archive.events[0].knownBy,[han])
  const text=prepare(session(no.archive.events),[ref(['player']),{id:'rumor',mode:'summary',audience:['player']}])
  assert.match(text,/只说后院有口井/)
  assert.doesNotMatch(text,/第三块砖/)
  chat.push({is_user:true},{mes:'新楼',variables:[candidate(5,0,'新楼',{newEvents:[]},yes.key)]})
  assert.throws(()=>readMemoryBranch(chat),/分支/)
  chat[3].mes='改过的原文。'
  assert.deepEqual(readMemoryBranch(chat,4),root)
  chat[3].mes=other
  chat[3].variables[1].remake_meta.swipe=0
  assert.deepEqual(readMemoryBranch(chat,4),root)
  chat[3].variables=[]
  assert.deepEqual(readMemoryBranch(chat,4),root)
})

test('兼容原有候选，履约与过期状态可查，已更正事件不再被预捞，旧告知不重复入账',()=>{
  const raw='韩映雪知晓了旧约。'
  const chat=[{mes:raw,variables:[candidate(0,0,raw,{newEvents:[ev({knownBy:['player']}),ev({id:'other',summary:'作废的约定'})]})]},
    {mes:raw,variables:[candidate(1,0,raw,{updatedEvents:[{id:'e',status:'expired',note:'过期作废',addKnownBy:[han],quote:raw},{id:'other',status:'corrected'}]})]}]
  const s=session(readMemoryBranch(chat).archive.events,{playerInput:'我想起密信'})
  const result=s.execPlannerTool('search_memory',{query:'密信',status:'expired'})
  assert.equal(result.totalMatched,1)
  assert.equal(result.items[0].note,'过期作废')
  assert.match(s.buildPlanningUserMessage(),/已失效.*knownBy:player、npc_fj_04_002/)
  assert.doesNotMatch(s.buildPlanningUserMessage(),/作废的约定/)
  assert.equal(s.execSettlementTool('search_memory',{query:'作废的约定'}).items.some(e=>e.id==='other'),false)
  prepare(s)
  s.buildSettlementUserMessage(raw)
  assert.ok(settle(s,{updateEvents:[{id:'e',addKnownBy:[han],quote:raw}]}).accepted)
  assert.deepEqual(s.getCommitCandidate().memoryDelta.updatedEvents,[])
})

function hostFixture(t) {
  const bus=new EventEmitter(), events=new Proxy({},{get:(_,key)=>String(key)})
  const st={chat:[{mes:'初始剧情'}],event_types:events,eventSource:bus,async saveChatConditional(){}}
  const storage=new Map(),store=createLocalRecoveryStore({getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)})
  const input={},output={},queue=[],requests=[],briefs=[]
  const profile={id:'test',api:'custom',mode:'cc',model:'deepseek-flash','api-url':'http://localhost/fixture','secret-id':'fixture'}
  const ctx={characterId:0,characters:[{name:'雪谷'}],getCurrentChatId:()=>'chat',
    extensionSettings:{connectionManager:{profiles:[profile]},cultivationRemakePlanD:{profileId:'test',boundCharacters:{雪谷:true}}},
    ConnectionManagerRequestService:{async sendRequest(_,messages){
      const [name,args,gate]=queue.shift()
      requests.push([name,structuredClone(messages)])
      if (gate) await gate.promise
      return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,
        tool_calls:[{id:'call'+requests.length,type:'function',function:{name,arguments:JSON.stringify(args)}}]}}]}
    }}}
  let story
  st.Generate=async()=>{
    const payload={messages:[{role:'user',content:input.value}]}
    bus.emit(events.CHAT_COMPLETION_SETTINGS_READY,payload)
    briefs.push(payload.messages[0].content)
    const mes=story+'<story_end/>'
    st.chat.push({is_user:true,mes:input.value},{mes,swipe_id:0,swipes:[mes]})
    bus.emit(events.MESSAGE_RECEIVED,st.chat.length-1,'normal')
    return mes
  }
  const original={document:globalThis.document,st:globalThis.SillyTavern}
  globalThis.document={querySelector:key=>key==='#send_textarea'?input:output}
  globalThis.SillyTavern={getContext:()=>ctx}
  t.after(()=>{globalThis.document=original.document;globalThis.SillyTavern=original.st})
  const controller=createPlanDController({st,getStaticData:async()=>data,recoveryStore:store})
  async function turn(text,plan,settlement,...after){
    story=text
    queue.push(['submit_plan_handoff',plan],['submit_settlement',settlement],...after)
    return controller.runFullTurn('我停下来。')
  }
  return {st,store,storage,controller,requests,briefs,queue,turn}
}

test('正式宿主跨楼、重载和仅重试结算读取同一批事件，分支变化阻止陈旧草稿提交',async t=>{
  const {st,store,storage,controller,requests,briefs,queue,turn}=hostFixture(t)
  const a=await turn('你独自许下诺言，'+promise+'。',planArgs(),{verdict:'OK',memoryOps:{addEvents:[
    {type:'约定',participants:['player'],knownBy:['player'],summary:promise,quote:promise,keywords:['七星簪']}
  ]}})
  assert.equal(a.ok,true,JSON.stringify(a))
  const originalMsg=st.chat.at(-1)
  const id=originalMsg.variables[0].remake_meta.memoryDelta.newEvents[0].id
  assert.ok((await turn('只有风吹过。',planArgs(),{verdict:'OK'})).ok)
  st.chat=JSON.parse(JSON.stringify(st.chat))
  storage.clear()
  assert.doesNotMatch(previousCommittedProse(st.chat.at(-1)),/七星簪/)
  queue.push(['search_memory',{query:'七星簪'}])
  const told='你将七星簪的重阳归还之约原原本本告诉韩映雪。'
  const third=await turn(told,planArgs([{id,mode:'summary',audience:[han]}]),{verdict:'HARD_CONFLICT',conflicts:['模拟暂停']})
  assert.equal(third.ok,false)
  assert.match(requests.at(-3)[1][1].content,/七星簪/)
  assert.match(requests.at(-2)[1].find(m=>m.role==='tool').content,/七星簪/)
  assert.doesNotMatch(briefs.at(-1),/七星簪/)
  assert.equal(store.loadDraft('chat').memoryArchive,undefined)
  st.chat[2].mes='篡改的原文'
  await assert.rejects(controller.retrySettlementOnly(),/分支|历史候选/)
  st.chat[2].mes=originalMsg.mes
  queue.push(['submit_settlement',{verdict:'OK',memoryOps:{updateEvents:[{id,addKnownBy:[han],quote:told}]}}])
  assert.ok((await controller.retrySettlementOnly()).ok)
  assert.equal(briefs.length,3)
  assert.equal(readMemoryBranch(st.chat).archive.events.length,1)
  const fourth=await turn('你依约归还。',planArgs([{id,mode:'quote',quote:promise,audience:['player',han]}]),{
    verdict:'OK',memoryOps:{updateEvents:[{id,status:'fulfilled',note:'已归还'}]}})
  assert.ok(fourth.ok)
  assert.match(briefs.at(-1),/仅限主角、韩映雪调用.*七星簪/)
  assert.match(briefs.at(-1),/当时原话/)
  assert.equal(readMemoryBranch(st.chat).archive.events[0].status,'fulfilled')
  assert.equal(requests.length,10)
  assert.equal(briefs.length,4)
  assert.deepEqual(originalMsg.variables[0].remake_meta.memoryDelta.newEvents[0].knownBy,['player'])
})

test('正式回合与重试只在落盘后自动成章，规划能检索，正文与结算不注入后台摘要',async t=>{
  const {st,controller,requests,briefs,queue,turn}=hostFixture(t)
  const gate=Promise.withResolvers()
  const chapter={title:'关山雪',summary:'断桥旧盟',keywords:['断桥']}
  const first=await turn('雪'.repeat(12000),planArgs(),{verdict:'OK'},['submit_chronicle',{chapter},gate])
  assert.ok(first.ok)
  assert.equal(controller.isRunning(),false)
  assert.deepEqual(requests.map(([name])=>name),['submit_plan_handoff','submit_settlement','submit_chronicle'])
  const slot=st.chat.at(-1).variables[0]
  assert.ok(slot.remake_meta.commitVersion)
  assert.equal(slot.remake_meta.chapterOrigin.era,'元婴')
  assert.deepEqual(slot.remake_meta.chapterPosition,{era:'元婴',world:'凡界',year:7217})
  assert.equal(slot.remake_meta.chronicle,undefined)
  const stat=structuredClone(slot.stat_data)
  gate.resolve()
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(slot.stat_data,stat)
  assert.equal(slot.remake_meta.chronicle.chapter.summary,'断桥旧盟')
  st.chat=structuredClone(st.chat)
  queue.push(['search_chapters',{query:'断桥',volumeIndex:1}])
  const failed=await turn('雨'.repeat(12000),planArgs(),{verdict:'HARD_CONFLICT',conflicts:['模拟暂停']})
  assert.equal(failed.ok,false)
  assert.equal(requests.length,6)
  assert.match(requests[3][1][1].content,/断桥旧盟/)
  assert.match(requests[4][1].find(m=>m.role==='tool').content,/断桥旧盟/)
  assert.doesNotMatch(briefs.at(-1),/断桥旧盟/)
  assert.doesNotMatch(JSON.stringify(requests[5][1]),/断桥旧盟/)
  queue.push(['submit_settlement',{verdict:'OK'}],['submit_chronicle',{chapter}])
  assert.ok((await controller.retrySettlementOnly()).ok)
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(briefs.length,2)
  assert.equal(readMemoryBranch(st.chat).archive.chapters.length,2)
  const retained=readMemoryBranch(st.chat)
  delete st.chat[2].variables[0].stat_data
  assert.deepEqual(readMemoryBranch(st.chat),retained)
  assert.deepEqual(requests.slice(-2).map(([name])=>name),['submit_settlement','submit_chronicle'])
  assert.equal(controller.getDiagnostics().filter(d=>d.stage==='chronicle'&&d.status==='SAVED').length,2)
})

test('里程碑随三段请求提交，重逢自动交给 Gemini，不必逐条 refs.events 授权，也不强制写入正文',async t=>{
  const {st,turn,briefs,requests,controller,queue}=hostFixture(t)
  const snow='韩映雪在雪夜给你留了一盏桂花茶。'
  const tea='你替韩映雪把冷透的茶换成了热茶。'
  const shared=summary=>ev({type:'见闻',summary,participants:['player',han],knownBy:['player',han],keywords:['桂花茶']})
  const select={npcId:han,newEvent:1}
  const a=await turn(snow,planArgs(),{verdict:'OK',memoryOps:{addEvents:[shared(snow)],milestones:[select]}})
  assert.ok(a.ok,JSON.stringify(a))
  const ms=readMemoryBranch(st.chat).archive.npcMilestones[han][0]
  assert.equal(ms.text,snow)
  st.chat=structuredClone(st.chat)
  const b=await turn(tea,planArgs(),{verdict:'HARD_CONFLICT',conflicts:['模拟暂停']})
  assert.equal(b.ok,false)
  assert.match(requests.at(-2)[1][1].content,/共同经历.*\n.*韩映雪.*\n.*桂花茶/)
  assert.match(briefs.at(-1),/主角与韩映雪的共同经历.*\n.*桂花茶/)
  assert.match(briefs.at(-1),/也可完全不提/)
  assert.doesNotMatch(briefs.at(-1),/ms_f\d+|evt_f\d+/)
  assert.ok(requests.at(-1)[1][1].content.includes(ms.id))
  const text='风雪夜两人曾互相留茶。'
  queue.push(['submit_settlement',{verdict:'OK',memoryOps:{
    addEvents:[shared(tea)],milestones:[{...select,mergeIds:[ms.id],text}]
  }}])
  assert.ok((await controller.retrySettlementOnly()).ok)
  const {archive}=readMemoryBranch(st.chat)
  assert.equal(archive.events.length,2)
  assert.deepEqual(archive.npcMilestones[han].map(m=>m.text),[text])
  assert.equal(requests.length,5)
  assert.equal(briefs.length,2)
  assert.ok((await turn('你独自在山中行走。',planArgs([],[]),{verdict:'OK',
    presenceReviews:[{id:han,status:'离场',quote:'你独自在山中行走'}]})).ok)
  assert.doesNotMatch(briefs.at(-1),/互相留茶|桂花茶/)
  const returning=session([],{floor:ms.floor+6,previousStat:st.chat.at(-1).variables[0].stat_data,memoryArchive:archive})
  assert.deepEqual(returning.execPlannerTool('prepare_character',{id:han}).result.与主角的共同经历,[text])
  assert.match(prepare(returning,[]),/互相留茶/)
  assert.ok((await turn('韩映雪从雪中走来。',planArgs(),{verdict:'OK',
    presenceReviews:[{id:han,status:'在场',quote:'韩映雪从雪中走来'}]})).ok)
  assert.match(briefs.at(-1),/互相留茶/)
  assert.equal(requests.length,9)
})

test('结算拒绝借里程碑共享秘密，修正后仅保存原始事件，已更正事件不再自动进入简报',()=>{
  const s=session()
  prepare(s,[])
  s.buildSettlementUserMessage('韩映雪独自读了密信。')
  const bad=settle(s,{addEvents:[ev()],milestones:[{npcId:han,newEvent:1}]})
  assert.equal(bad.accepted,false)
  assert.equal(bad.errors[0].path,'memoryOps.milestones')
  assert.ok(settle(s,{addEvents:[ev()]}).accepted)
  assert.equal(s.getCommitCandidate().memoryDelta.milestones,undefined)
  for (const [status,label] of [['fulfilled','已履行'],['expired','已失效']]) {
    const memoryArchive={events:[ev({status,knownBy:['player',han],summary:promise,note:secret})],
      npcMilestones:{[han]:[{id:'m',eventIds:['e'],text:promise,floor:2}]}}
    const brief=prepare(session([],{memoryArchive}),[])
    assert.ok(brief.includes(promise+'（'+label+'）'))
    assert.doesNotMatch(brief,/枯井/)
  }
  for (const extra of [{knownBy:[han]},{knownBy:['player',han],status:'corrected'}]) {
    const memoryArchive={events:[ev(extra)],npcMilestones:{[han]:[{id:'m',eventIds:['e'],text:secret,floor:2}]}}
    assert.doesNotMatch(prepare(session([],{memoryArchive}),[]),/枯井/)
  }
})
