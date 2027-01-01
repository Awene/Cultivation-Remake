import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { EventEmitter } from 'node:events'
import {currentRecord,runningRecord} from './cultivation-remake/ui/control/records.mjs'
import {greeting} from './cultivation-remake/src/entrance.mjs'
import {presetChoices} from './cultivation-remake/ui/opening/choices.mjs'
import { createPlanDController, previousCommittedProse, recoveryIdentity } from './cultivation-remake/src/host-tt.mjs'
import { createPlanDTurnSession, createLocalRecoveryStore, PLAN_D_PLANNER_PROMPT, PLAN_D_SETTLEMENT_PROMPT } from './cultivation-remake/src/slice-session.mjs'
import { readMemoryBranch } from './cultivation-remake/lib/memory/branch.mjs'
import { hashText } from './cultivation-remake/lib/settlement/mvu-commit.mjs'
import { bindSnapshot } from './cultivation-remake/src/snapshot.mjs'
import { stateHash } from './cultivation-remake/src/opening-state.mjs'
import { bindAction, currentRoster, rosterBackground, checkConnections } from './cultivation-remake/src/ui.mjs'
import { prepareHistory } from './cultivation-remake/src/history.mjs'
import { selectCutaways } from './cultivation-remake/lib/npc/cutaways.mjs'
import { 加时 } from './cultivation-remake/lib/growth/clock.mjs'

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
  prepare(s)
  s.buildSettlementUserMessage(raw)
  assert.equal(s.execSettlementTool('search_memory',{query:'作废的约定'}).items.some(e=>e.id==='other'),false)
  assert.ok(settle(s,{updateEvents:[{id:'e',addKnownBy:[han],quote:raw}]}).accepted)
  assert.deepEqual(s.getCommitCandidate().memoryDelta.updatedEvents,[])
})

function hostFixture(t,releases,messageFormatter) {
  const bus=new EventEmitter(), events=new Proxy({},{get:(_,key)=>String(key)})
  const st={chat:[{mes:'初始剧情'}],event_types:events,eventSource:bus,async saveChatConditional(){}}
  const storage=new Map(),store=createLocalRecoveryStore({getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)})
  const input={},output={},queue=[],requests=[],briefs=[],selections=[]
  const profile={id:'test',api:'custom',mode:'cc',model:'deepseek-flash','api-url':'http://localhost/fixture','secret-id':'fixture'}
  const ctx={messageFormatter,characterId:0,characters:[{name:'雪谷'}],getCurrentChatId:()=>'chat',
    mainApi:'openai',chatCompletionSettings:{chat_completion_source:'openai',openai_model:'writer'},
    extensionSettings:{connectionManager:{selectedProfile:'story',profiles:[profile,{id:'story',api:'openai',model:'writer','secret-id':'story-ref'}]},cultivationRemakePlanD:{storyProfileId:'story',profileId:'test',boundCharacters:{雪谷:true}}},
    ConnectionManagerRequestService:{async sendRequest(_,messages,maxTokens,options,{tools}){
      if (tools.length===1 && tools[0].function.name==='load_tool_groups') {
        const groups=queue[0]?.[0]==='load_tool_groups'?queue.shift()[1].groups:[]
        selections.push({messages:structuredClone(messages),groups})
        return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls:[{
          id:'choose'+selections.length,type:'function',function:{name:'load_tool_groups',arguments:JSON.stringify({groups})}
        }]}}]}
      }
      const [name,args,gate]=queue.shift()
      requests.push([name,structuredClone(messages)])
      if (gate) await gate.promise
      const reply=typeof args==='function'?args(messages):args
      return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,
        tool_calls:[{id:'call'+requests.length,type:'function',function:{name,arguments:JSON.stringify(reply)}}]}}]}
    }}}
  let story
  st.Generate=async()=>{
    const payload={chat_completion_source:'openai',model:'writer',messages:[{role:'user',content:input.value}]}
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
  const controller=createPlanDController({st,releases,getStaticData:releases?.load??(async()=>data),recoveryStore:store})
  async function scriptedTurn(order,text,...calls){
    story=text
    queue.push(...calls)
    return controller.runFullTurn(order)
  }
  const turn=(text,plan,settlement,...after)=>scriptedTurn('我停下来。',text,['submit_plan_handoff',plan],['submit_settlement',settlement],...after)
  return {ctx,st,store:store.forScope(recoveryIdentity(ctx)),rootStore:store,storage,controller,requests,briefs,queue,turn,scriptedTurn,selections}
}

test('宿主按当前候选保存私密档案，重载沿用校改，规划和结算不收到正文专用信息',async t=>{
  const {st,ctx,turn,briefs,requests,selections,controller}=hostFixture(t)
  const slot=()=>st.chat.at(-1).variables[0]
  const first=await turn('韩映雪停步。',planArgs(),{verdict:'OK'})
  assert.ok(first.ok,first.error)
  const original=data.hanLore.layers.nsfw
  assert.deepEqual(slot().stat_data.人物.韩映雪.私密档案,original)
  assert.ok(!briefs[0].includes(original.oral))
  const target={chatId:'chat',slot:slot(),id:han,expectedHash:slot().remake_meta.statHash}
  const draft=await controller.readProfile(target)
  assert.deepEqual(draft.私密档案,original)
  await controller.setProfile({...target,changes:{'私密档案.oral':'本档改写标记','体质.元阴':'已损'}})
  assert.deepEqual(target.slot.stat_data.人物.韩映雪.私密档案,original)
  assert.deepEqual(slot().stat_data.人物.韩映雪.私密档案.gate,original.gate)
  assert.equal(slot().stat_data.人物.韩映雪.体质.元阴,false)
  assert.equal(slot().remake_meta.statHash,stateHash(slot()))
  await assert.rejects(controller.setProfile({...target,changes:{'私密档案.oral':'旧稿'}}),/候选已改变/)
  st.chat=JSON.parse(JSON.stringify(st.chat))
  const plan=planArgs()
  plan.scene.nsfwActive=true
  plan.refs.characters[0].fields=['nsfw']
  ctx.extensionSettings.cultivationRemakePlanD.allowNsfw=true
  const second=await turn('韩映雪点头。',plan,{verdict:'OK'})
  assert.ok(second.ok,second.error)
  assert.match(briefs[1],/本档改写标记/)
  assert.ok(briefs[1].includes(original.virginityNote.lost))
  assert.ok(!briefs[1].includes(original.virginityNote.intact))
  ctx.extensionSettings.cultivationRemakePlanD.allowNsfw=false
  const third=await turn('两人继续赶路。',planArgs(),{verdict:'OK'})
  assert.ok(third.ok,third.error)
  assert.doesNotMatch(briefs[2],/本档改写标记/)
  assert.doesNotMatch(JSON.stringify([requests,selections,slot().remake_meta]),/本档改写标记/)
  assert.equal(slot().stat_data.人物.韩映雪.私密档案.oral,'本档改写标记')
  assert.equal(slot().remake_meta.statHash,stateHash(slot()))
  assert.notEqual(original.oral,'本档改写标记')
})

test('宿主串联选组、移除伙伴和第三步查询补录，重载下一楼只生效一次',async t=>{
  const {st,scriptedTurn,requests,turn}=hostFixture(t)
  const order='我牺牲两年寿命点灯。',quote='你折寿两年，寿命减至598岁。'
  const edit={id:'player',field:'寿元.寿命',before:600,after:598,order,quote}
  const plan=planArgs()
  plan.beats=[{order:1,summary:'放生乘风',panelId:'1'},{order:2,summary:'折寿点灯'}]
  const r=await scriptedTurn('我放生乘风。'+order,'你放生了乘风。'+quote,
    ['load_tool_groups',{groups:['伙伴器灵']}],
    ['remove_companion',{step:1,target:'乘风',kind:'灵兽'}],
    ['submit_plan_handoff',plan],
    ['inspect_settlement',{section:'人物',search:'寿命'}],
    ['submit_settlement',{verdict:'OK',mvuChanges:[edit]}])
  assert.ok(r.ok,r.error)
  const result=requests.at(-1)[1].find(m=>m.role==='tool')
  assert.equal(JSON.parse(result.content).entries[0].before,600)
  const slot=()=>st.chat.at(-1).variables[0]
  assert.deepEqual(slot().remake_meta.fallbackChanges,[edit])
  st.chat=JSON.parse(JSON.stringify(st.chat))
  assert.ok((await turn('你静候片刻。',planArgs(),{verdict:'OK'})).ok)
  const p=slot().stat_data.人物.沈青舟
  assert.equal(p.寿元.寿命,598)
  assert.ok(!p.持有.灵兽.乘风)
  assert.equal(slot().remake_meta.fallbackChanges,undefined)
})

// 生成可核对的起始样本。单独的损坏测试不重签。
function reseal(slot) {
  const m=slot.remake_meta
  m.statHash=stateHash(slot)
  bindSnapshot(m,m,m.operationId)
}

async function rosterFixture(t) {
  const f=hostFixture(t)
  assert.ok((await f.turn('你沿石阶上山。',planArgs(),{verdict:'OK'})).ok)
  const slot=()=>f.st.chat.at(-1).variables[f.st.chat.at(-1).swipe_id]
  const star=(follow=true,id=han,source=slot())=>f.controller.setNpcFollow({chatId:'chat',slot:source,id,follow})
  return {...f,slot,star}
}

test('校录只更新本人和所选候选，保留未详与空值，不允许改门控、暗写或跨候选覆盖',async t=>{
  const {st,controller,slot,requests}=await rosterFixture(t)
  const msg=st.chat.at(-1),source=slot(),before=requests.length
  msg.swipes.push(msg.mes)
  msg.variables.push(structuredClone(source))
  msg.swipe_id=1
  slot().remake_meta.swipe=1
  const arg=(id=han)=>({chatId:'chat',slot:slot(),id,expectedHash:slot().remake_meta.statHash})
  const apply=(changes,id)=>controller.setProfile({...arg(id),changes})
  delete slot().stat_data.人物.韩映雪.私密档案
  reseal(slot())
  const draft=await controller.readProfile(arg())
  assert.deepEqual(draft.私密档案,data.hanLore.layers.nsfw)
  assert.equal(slot().stat_data.人物.韩映雪.私密档案,undefined)
  for(const path of ['私密档案.gate.nsfwOnly','私密档案.__proto__.x','npc信息.好感度','体质.品阶'])
    await assert.rejects(apply({[path]:'错误'}),/无法修改/)
  await assert.rejects(apply({'体质.元阳':false}),/核对/)
  await assert.rejects(apply({'私密档案.anal':'文'.repeat(12001)}),/12000/)
  await apply({'私密档案.virginityNote.intact':'','私密档案.virginityNote.lost':'本次校录','体质.元阳':'未详'})
  const revised=slot().stat_data.人物.韩映雪
  assert.deepEqual(revised.私密档案.virginityNote,{intact:'',lost:'本次校录'})
  assert.equal(Object.hasOwn(revised.体质,'元阳'),false)
  assert.deepEqual(source.stat_data.人物.韩映雪.私密档案,data.hanLore.layers.nsfw)
  await apply({'体质.元阳':'不具备','私密档案.responseStyle':'主角补录'},'player')
  const self=slot().stat_data.人物.沈青舟
  assert.equal(self.体质.元阳,null)
  assert.equal(self.私密档案.responseStyle,'主角补录')
  assert.deepEqual(slot().stat_data.人物.韩映雪,revised)
  const old=slot()
  st.saveChatConditional=async()=>false
  await assert.rejects(apply({'私密档案.oral':'写盘失败'}),/未能保存/)
  assert.equal(slot(),old)
  slot().stat_data.人物.韩映雪.寿元.年龄=17
  reseal(slot())
  assert.equal((await controller.readProfile(arg())).私密档案,undefined)
  await assert.rejects(apply({'私密档案.oral':'不可写'}),/未确认成年/)
  assert.equal(requests.length,before)
})

test('星标只改所选候选的 MVU 和校验，重载续玩保留关注，取消不影响旧楼、事件或玩家草稿',async t=>{
  const {st,requests,turn,slot,star}=await rosterFixture(t)
  const msg=st.chat.at(-1), input=document.querySelector('#send_textarea')
  input.value='山道上还有什么？\n（锁定韩映雪人物重要性）'
  msg.swipes.push(msg.mes)
  msg.variables.push(structuredClone(slot()))
  msg.swipe_id=1
  slot().remake_meta.swipe=1
  slot().thirdParty={keep:42}
  const before=structuredClone(st.chat), key=readMemoryBranch(st.chat).key
  st.saveChatConditional=async()=>{st.disk=JSON.parse(JSON.stringify(st.chat))}
  await star()
  const expected=before.at(-1).variables[1]
  expected.stat_data.人物.韩映雪.npc信息.特别关注=true
  expected.remake_meta.statHash=stateHash(expected)
  const meta=slot().remake_meta
  assert.equal(meta.revision,1)
  assert.equal(meta.changes[0].kind,'follow')
  assert.equal(meta.changes[0].fields[0].after.value,true)
  assert.notEqual(meta.bindingHash,expected.remake_meta.bindingHash)
  Object.assign(expected.remake_meta,{revision:1,changes:meta.changes,bindingHash:meta.bindingHash})
  assert.deepEqual(st.chat,before)
  assert.equal(readMemoryBranch(st.chat).key,key)
  assert.equal(input.value,'山道上还有什么？\n（锁定韩映雪人物重要性）')
  assert.equal(requests.length,2)
  st.chat=st.disk
  const followed=()=>currentRoster(st.chat).find(x=>x.id===han).followed
  assert.ok(followed())
  st.chat.at(-1).swipe_id=0
  assert.ok(!followed())
  st.chat.at(-1).swipe_id=1
  assert.ok((await turn('山风吹过。',planArgs(),{verdict:'OK'})).ok)
  assert.ok(followed())
  await star(false)
  assert.ok(!followed())
  assert.equal(st.chat[2].variables[1].stat_data.人物.韩映雪.npc信息.特别关注,true)
})

test('同称呼按人物 ID 关注，下回合离场近况按星标排序，重复编号拒写',async t=>{
  const {slot,star}=await rosterFixture(t)
  const save=slot().stat_data
  const start={time:save.时间,present:[],contacts:[],battle:[]}
  save.时间=加时(start.time,365*86400)
  for(const name of ['韩映雪','厉无常']){
    const info=save.人物[name].npc信息
    info.称呼='青衣客'
    info.离场={状态:'离场',离场时间:start.time,结算至:save.时间}
  }
  save.人物.韩映雪.npc信息.道侣=true
  reseal(slot())
  const first=()=>selectCutaways(slot().stat_data,{start,plan:{}})[0].id
  assert.equal(first(),han)
  await star(true,enemy)
  assert.equal(first(),enemy)
  assert.ok(!slot().stat_data.人物.韩映雪.npc信息.特别关注)
  slot().stat_data.人物.另一人=structuredClone(slot().stat_data.人物.厉无常)
  reseal(slot())
  await assert.rejects(star(false,enemy),/身份缺失或重复|唯一识别/)
})

test('关注保存失败、读回损坏可回滚，写盘时不接受第二次点击，不覆盖替换后的候选',async t=>{
  const {st,slot,star,controller}=await rosterFixture(t)
  const old=slot(), gate=Promise.withResolvers(), writing=Promise.withResolvers()
  st.saveChatConditional=()=>{writing.resolve();return gate.promise}
  const saving=star()
  await writing.promise
  await assert.rejects(star(),{code:'CONCURRENT_TURN'})
  gate.resolve(false)
  await assert.rejects(saving,/未能保存/)
  assert.equal(slot(),old)
  assert.ok(!controller.isRunning())
  st.saveChatConditional=async()=>{delete slot().stat_data.人物.韩映雪.npc信息.特别关注}
  await assert.rejects(star(),/核对失败/)
  assert.equal(slot(),old)
  const other=structuredClone(old)
  st.saveChatConditional=async()=>{st.chat.at(-1).variables[0]=other;throw Error('写盘失败')}
  await assert.rejects(star(),/写盘失败/)
  assert.equal(slot(),other)
})

test('切聊天、切候选、解绑、改文、待结算或数值失配均不得写关注',async t=>{
  const {ctx,st,store,slot,star}=await rosterFixture(t)
  const msg=st.chat.at(-1),old=slot(), text=msg.mes
  let saves=0
  st.saveChatConditional=()=>{saves++}
  const switched=star()
  msg.swipe_id=1
  await assert.rejects(switched,/候选/)
  await assert.rejects(star(true,han,old),/候选/)
  msg.swipe_id=0
  const changed=star()
  ctx.getCurrentChatId=()=>'其他聊天'
  st.eventSource.emit('CHAT_CHANGED')
  await assert.rejects(changed,{code:'ABORTED'})
  ctx.getCurrentChatId=()=>'chat'
  st.eventSource.emit('CHAT_CHANGED')
  ctx.groupId='group'
  await assert.rejects(star())
  delete ctx.groupId
  ctx.extensionSettings.cultivationRemakePlanD.boundCharacters.雪谷=false
  await assert.rejects(star())
  ctx.extensionSettings.cultivationRemakePlanD.boundCharacters.雪谷=true
  st.isGenerating=()=>true
  await assert.rejects(star(),/回合/)
  st.isGenerating=()=>false
  msg.mes+='改文'
  assert.deepEqual(currentRoster(st.chat),[])
  await assert.rejects(star(),{code:'MISSING_TURN_STATE'})
  msg.mes=text
  old.remake_pending=true
  await assert.rejects(star(),/结算/)
  delete old.remake_pending
  store.saveDraft('chat',{chatId:'chat',basis:{identity:recoveryIdentity(ctx)},operationId:'test',
    binding:{candidateId:'a'},targetFloor:2,targetSwipe:0,playerInput:st.chat[1].mes,cleanProse:text,candidate:{}})
  await assert.rejects(star(),/结算/)
  store.clearDraft('chat',2,0)
  old.stat_data.人物.韩映雪.npc信息.好感度++
  await assert.rejects(star(),{code:'MISSING_TURN_STATE'})
  assert.equal(saves,0)
})

test('删楼回到压缩候选也能关注，写盘后可重新核验',async t=>{
  const {st,slot,star}=await rosterFixture(t)
  for(let i=0;i<5;i++){
    const msg=structuredClone(st.chat[2])
    msg.variables[0].remake_meta.floor=st.chat.length+1
    st.chat.push(st.chat[1],msg)
  }
  ;(await prepareHistory(st.chat)).apply()
  st.chat.length=3
  assert.ok(slot().remake_gzip)
  await star()
  assert.ok(!slot().remake_gzip)
  assert.equal(slot().remake_meta.statHash,stateHash(slot()))
  assert.ok(slot().stat_data.人物.韩映雪.npc信息.特别关注)
})

test('人物志只读已公开的背景，隐藏预设外貌、私人资料与未认可字段',()=>{
  const info={关系:'同门',外貌:'银发',着装:'白衣',重要性:'核心人物',性格:'内部人设',背景:'私人经历'}
  assert.deepEqual(rosterBackground(info),[['关系','同门'],['外貌','银发'],['着装','白衣']])
  info.隐藏预设外貌=true
  info.公开档案={行事习惯:'倚阶听雪',秘密:'尚未透露'}
  assert.deepEqual(rosterBackground(info),[['关系','同门'],['着装','白衣'],['行事习惯','倚阶听雪']])
  const save={开局:{雪谷同行:true},人物:{厉无常:{人物ID:enemy,npc信息:{重要性:'普通人物',关系:'千形宗伏击执事'}}}}
  const [stranger]=currentRoster([{variables:[{remake_meta:{commitVersion:'v1',swipe:0},stat_data:save}]}])
  assert.equal(stranger.label,'绿衫修士')
  assert.deepEqual(stranger.actions,[])
  assert.doesNotMatch(JSON.stringify(stranger),/厉无常|千形宗/)
})

function openingFixture(t,preset=1,releases) {
  const f=hostFixture(t,releases),{ctx,st,controller,briefs,queue}=f
  ctx.characters[0].data={extensions:{cultivation_remake_opening:true}}
  st.chat=[{mes:greeting}]
  st.replaceChatContents=rows=>{st.chat=rows}
  st.saveChatConditional=async()=>{st.disk=structuredClone(st.chat)}
  st.reloadCurrentChat=async()=>{st.chat=structuredClone(st.disk)}
  const generate=st.Generate
  queue.push(['submit_plan_handoff',planArgs([],preset===0?[han,enemy]:[])],['submit_settlement',{verdict:'OK'}])
  st.Generate=async (type,options)=>{
    st.Generate=generate
    assert.equal(type,'regenerate')
    assert.equal(st.chat.length,2)
    assert.equal(st.chat[1].is_user,true)
    assert.deepEqual(st.chat,st.disk)
    assert.equal(f.closed,true)
    st.eventSource.emit('GENERATION_STARTED',type,options,false)
    await controller.interceptGeneration([],1024,()=>assert.fail(),type)
    const payload={chat_completion_source:'openai',model:'writer',messages:[{role:'user',content:st.chat[1].mes}]}
    st.eventSource.emit('CHAT_COMPLETION_SETTINGS_READY',payload)
    briefs.push(payload.messages[0].content)
    const mes=(f.story??(preset===0?'韩映雪在雪中停步。':'掌柜伸手将灯芯挑亮。'))+'<story_end/>'
    st.chat.push({mes,swipes:[mes],swipe_id:0})
    f.beforeReceive?.()
    st.eventSource.emit('MESSAGE_RECEIVED',2,type)
    f.afterReceive?.()
    return mes
  }
  f.begin=()=>controller.startOpening({...presetChoices(preset),name:'柳听雪'},'chat',()=>{f.closed=true})
  return f
}

test('TT 开局在原聊天自动执行首轮规划、正文、结算，连点也只发一条设定',async t=>{
  const f=openingFixture(t),{st,controller,requests,briefs}=f
  const first=f.begin()
  await assert.rejects(f.begin(),/当前回合/)
  const outcome=await first
  assert.ok(outcome.ok,outcome.error?.stack||outcome.status)
  assert.equal(controller.isRunning(),false)
  assert.equal(briefs.length,1)
  assert.equal(st.chat.length,3)
  assert.equal(st.chat.filter(m=>m.is_user).length,1)
  const text=st.chat[1].mes
  assert.match(text,/柳听雪/)
  assert.match(text,/客店正逢换班/)
  assert.ok(requests[0][1].some(m=>m.content?.includes(text)))
  assert.equal(briefs[0].split(text).length,2)
  assert.equal(st.disk[0].variables[0].stat_data.玩家名,'柳听雪')
  assert.equal(st.disk[2].variables[0].stat_data.玩家名,'柳听雪')
  assert.equal(previousCommittedProse(st.disk[2]),'掌柜伸手将灯芯挑亮。')
  assert.equal(st.disk[2].variables[0].remake_meta.inputHash,hashText(text))
})

test('未配置连接也能在原聊天保留设定，恢复后留空补开篇不会再追加玩家楼',async t=>{
  const f=openingFixture(t),{ctx,st,controller,briefs}=f
  ctx.extensionSettings.cultivationRemakePlanD.profileId=''
  const paused=await f.begin()
  assert.equal(paused.error?.code,'ROUTE_NOT_SELECTED')
  assert.equal(st.disk.length,2)
  assert.equal(briefs.length,0)
  assert.equal(f.closed,true)
  ctx.extensionSettings.cultivationRemakePlanD.profileId='test'
  assert.ok((await controller.runFullTurn('')).ok)
  assert.equal(briefs.length,1)
  assert.equal(st.disk.length,3)
  assert.equal(st.disk.filter(m=>m.is_user).length,1)
})

test('开局在保存期间切换聊天，停止自动生成，不碰新聊天',async t=>{
  const f=openingFixture(t),{ctx,st}=f
  st.saveChatConditional=async()=>{ctx.getCurrentChatId=()=>'其他';st.chat=[{mes:'其他聊天'}]}
  await assert.rejects(f.begin(),/聊天已改变/)
  assert.equal(f.requests.length,0)
  assert.equal(f.briefs.length,0)
  assert.deepEqual(st.chat,[{mes:'其他聊天'}])
})

// TT 2.5.1 菜单先删末楼，右滑先移动下标。流式的 ENDED 会早于收信，
// 非流式的 RECEIVED 又可能早于 swipes 初始化。模型请求全由 hostFixture 应答。
function nativeFixture(t,releases) {
  const f=hostFixture(t,releases)
  const {st,controller,queue}=f
  const emit=(event,...args)=>st.eventSource.emit(event,...args)
  const removeFrom=i=>{st.chat.length=i;emit('MESSAGE_DELETED',i)}
  const time=()=>st.chat.at(-1).variables[st.chat.at(-1).swipe_id].stat_data.时间.秒
  const select=i=>{
    const msg=st.chat.at(-1)
    msg.swipe_id=i
    msg.mes=msg.swipes[i]
    emit('MESSAGE_SWIPED',st.chat.length-1)
  }
  async function roll(type,seconds,{text='你重新望向山道。',settlement={verdict:'OK'},interrupt,blocked=false}={}) {
    const idle=Promise.withResolvers()
    st.waitForGenerationIdle=()=>idle.promise
    const swipe=type==='swipe'
    if (swipe) {
      st.chat.at(-1).swipe_id=st.chat.at(-1).swipes.length
      emit('MESSAGE_SWIPED',st.chat.length-1)
    }
    for (const fn of st.eventSource.listeners('GENERATION_STARTED')) await fn(type,{},false)
    if (!swipe && !st.chat.at(-1).is_user) removeFrom(st.chat.length-1)
    const input=st.chat.at(swipe?-2:-1)?.mes
    if (!blocked) queue.push(['submit_plan_handoff',{...planArgs(),elapsedSeconds:seconds}])
    let aborted=false
    try {
      await controller.interceptGeneration([],1024,()=>{aborted=true},type)
      assert.equal(aborted,blocked)
      if (!aborted) {
        const payload={chat_completion_source:'openai',model:'writer',messages:[{role:'user',content:input}]}
        emit('CHAT_COMPLETION_SETTINGS_READY',payload)
        assert.ok(payload.messages[0].content.length>input.length)
        if (interrupt) interrupt()
        else {
          queue.push(['submit_settlement',settlement])
          const mes=text+'<story_end/>'
          if (swipe) {
            const msg=st.chat.at(-1)
            msg.mes=mes
            msg.swipes.push(mes)
          } else st.chat.push({mes})
          emit('GENERATION_ENDED',st.chat.length)
          emit('MESSAGE_RECEIVED',st.chat.length-1,swipe?'swipe':'normal')
          const msg=st.chat.at(-1)
          msg.swipe_id??=0
          msg.swipes??=[mes]
          msg.swipes[msg.swipe_id]=msg.mes
        }
      }
    } finally { idle.resolve() }
    for(let i=0;i<50 && controller.isRunning();i++) await new Promise(r=>setImmediate(r))
    await new Promise(r=>setImmediate(r))
    assert.equal(controller.isRunning(),false)
    assert.equal(queue.length,0)
  }
  return {...f,roll,time,select,removeFrom,emit}
}

test('TT 菜单重生成与右滑都从同一父档重新规划，不重复发言，保留原候选和第三方变量',async t=>{
  const {st,turn,select,time,roll,requests}=nativeFixture(t)
  await turn('上山。',{...planArgs(),elapsedSeconds:10},{verdict:'OK'})
  await turn('原文。',{...planArgs(),elapsedSeconds:25},{verdict:'OK'})
  st.chat.at(-1).variables[0].other={v:5}
  const old=structuredClone(st.chat.at(-1).variables[0])
  await roll('regenerate',3)
  assert.equal(st.chat.length,5)
  assert.deepEqual(st.chat.at(-1).swipes,['原文。','你重新望向山道。'])
  assert.equal(time(),6613)
  await roll('swipe',7,{text:'你抬眼。'})
  assert.equal(time(),6617)
  assert.equal(st.chat.at(-1).swipe_id,2)
  assert.deepEqual(st.chat.at(-1).variables[0],old)
  assert.equal(requests.length,8)
  select(0)
  assert.equal(time(),6635)
  await turn('继续。',{...planArgs(),elapsedSeconds:1},{verdict:'OK'})
  assert.equal(time(),6636)
})

test('TT 删除末条回复后菜单补生成，整轮删除后从保留回复继续，原开局不可重生成',async t=>{
  const {st,turn,roll,removeFrom,time,requests}=nativeFixture(t)
  await roll('regenerate',0,{blocked:true})
  assert.equal(st.chat[0].mes,'初始剧情')
  assert.equal(requests.length,0)
  await turn('等候。',{...planArgs(),elapsedSeconds:10},{verdict:'OK'})
  await turn('下山。',{...planArgs(),elapsedSeconds:100},{verdict:'OK'})
  removeFrom(4)
  await roll('regenerate',4)
  assert.equal(st.chat.length,5)
  assert.equal(time(),6614)
  removeFrom(3)
  await turn('再等。',{...planArgs(),elapsedSeconds:2},{verdict:'OK'})
  assert.equal(time(),6612)
})

test('TT 只删 AI 后留空用本格行动，无需再发一条玩家消息',async t=>{
  const {st,turn,removeFrom,controller,queue,emit,time}=nativeFixture(t)
  await turn('等待。',{...planArgs(),elapsedSeconds:10},{verdict:'OK'})
  removeFrom(2)
  await assert.rejects(controller.runFullTurn('不同的行动。'),{code:'INPUT_EXISTS'})
  queue.push(['submit_plan_handoff',{...planArgs(),elapsedSeconds:21}],['submit_settlement',{verdict:'OK'}])
  st.Generate=async (type,options)=>{
    assert.equal(type,'regenerate')
    emit('GENERATION_STARTED',type,options,false)
    await controller.interceptGeneration([],1024,()=>assert.fail(),type)
    emit('CHAT_COMPLETION_SETTINGS_READY',{chat_completion_source:'openai',model:'writer',messages:[{role:'user',content:st.chat.at(-1).mes}]})
    const mes='你走出三步。<story_end/>'
    st.chat.push({mes,swipes:[mes],swipe_id:0})
    emit('MESSAGE_RECEIVED',2,'normal')
    return mes
  }
  assert.ok((await controller.runFullTurn('')).ok)
  assert.equal(st.chat.length,3)
  assert.equal(time(),6621)
})

test('TT 删除一个候选后保留其余结算、待重试草稿和原判定，整楼删除清理草稿',async t=>{
  const {st,turn,roll,emit,controller,store,queue,removeFrom,time}=nativeFixture(t)
  await turn('原文。',{...planArgs(),elapsedSeconds:5},{verdict:'OK'})
  await roll('swipe',7)
  await roll('swipe',13,{settlement:{verdict:'HARD_CONFLICT',conflicts:['等待']}})
  assert.ok(controller.hasPendingDraft())
  const msg=st.chat.at(-1)
  const retained=msg.variables[1].remake_meta.candidateId
  const incomplete=store.loadDraft('chat',2,2).binding.candidateId
  msg.swipes.splice(0,1)
  msg.swipe_id=1
  emit('MESSAGE_SWIPE_DELETED',{messageId:2,swipeId:0,newSwipeId:1})
  assert.ok(retained && incomplete && retained!==incomplete)
  assert.equal(msg.variables[0].remake_meta.candidateId,retained)
  assert.equal(store.loadDraft('chat',2,1).binding.candidateId,incomplete)
  assert.equal(msg.variables[0].remake_meta.swipe,0)
  assert.equal(msg.variables[0].stat_data.时间.秒,6607)
  assert.equal(store.loadDraft('chat',2,1).storySwipe,2)
  queue.push(['submit_settlement',{verdict:'OK'}])
  assert.ok((await controller.retrySettlementOnly()).ok)
  assert.equal(time(),6613)
  await roll('regenerate',9,{settlement:{verdict:'HARD_CONFLICT',conflicts:['等待']}})
  assert.ok(controller.hasPendingDraft())
  removeFrom(1)
  assert.equal(store.loadDraft('chat'),null)
})

test('TT 重生成缺连接或停止时保留原候选，手动再删玩家楼不会复活已删除的回复',async t=>{
  const {st,ctx,turn,roll,emit,removeFrom}=nativeFixture(t)
  await turn('等候。',planArgs(),{verdict:'OK'})
  const orig=st.chat.at(-1)
  ctx.extensionSettings.cultivationRemakePlanD.profileId=''
  await roll('regenerate',0,{blocked:true})
  assert.equal(st.chat.at(-1),orig)
  ctx.extensionSettings.cultivationRemakePlanD.profileId='test'
  await roll('regenerate',2,{interrupt:()=>emit('GENERATION_STOPPED')})
  assert.equal(st.chat.at(-1),orig)
  await roll('regenerate',3,{interrupt:()=>removeFrom(1)})
  assert.equal(st.chat.length,1)
})

test('TT 已由酒馆助手移位的变量不再删除第二次，重载后另开分支不改原档',async t=>{
  const {st,ctx,turn,roll,emit,time}=nativeFixture(t)
  await turn('原文。',{...planArgs(),elapsedSeconds:12},{verdict:'OK'})
  await roll('swipe',30)
  const msg=st.chat.at(-1)
  msg.swipes.shift()
  msg.variables.shift()
  msg.swipe_id=0
  emit('MESSAGE_SWIPE_DELETED',{message_id:2,swipe_id:0})
  assert.equal(msg.variables.length,1)
  assert.equal(msg.variables[0].remake_meta.swipe,0)
  assert.equal(time(),6630)
  const original=st.chat
  st.chat=JSON.parse(JSON.stringify(original))
  ctx.getCurrentChatId=()=>'chat-branch'
  emit('CHAT_CHANGED')
  await turn('旧楼续写。',{...planArgs(),elapsedSeconds:2},{verdict:'OK'})
  assert.equal(time(),6632)
  assert.equal(original.length,3)
  assert.equal(original[2].variables[0].stat_data.时间.秒,6630)
})

test('TT 不能确认玩家楼时拦截普通发送，后台请求、群聊和无关角色不接管',async t=>{
  const {ctx,controller,requests,emit}=nativeFixture(t)
  const bypass=async type=>{
    emit('GENERATION_STARTED',type,{},false)
    await controller.interceptGeneration([],1024,()=>assert.fail(type),type)
  }
  let stopped=0
  emit('GENERATION_STARTED','normal',{},false)
  await controller.interceptGeneration([],1024,()=>stopped++,'normal')
  assert.equal(stopped,1)
  await bypass('quiet')
  ctx.groupId='group'
  await bypass('normal')
  await bypass('regenerate')
  delete ctx.groupId
  ctx.characters[0].name='其他卡'
  await bypass('swipe')
  assert.equal(requests.length,0)
})

test('TT 正文显示只隐藏结构化档案及结束标记，保护原文、玩家、其他卡与自然描述',t=>{
  let format
  const {ctx,st}=hostFixture(t,undefined,{stage:{AFTER_MARKDOWN:1},addHook:fn=>{format=fn}})
  const text='店家问了他的身份和性格，细说外观与背景剧情。'
  const raw=text+'<character_profile id="a"><background>后台资料</background></character_profile><story_end/>'
  st.chat.push({mes:'看一看。',is_user:true},{mes:raw})
  assert.equal(format(raw,{messageId:2}),text)
  assert.equal(format(text+'<character_profile id="a"><background>流式片段',{messageId:2}),text)
  assert.equal(st.chat[2].mes,raw)
  assert.equal(format(raw,{messageId:1,isUser:true}),raw)
  ctx.characters[0].name='无关卡'
  assert.equal(format(raw,{messageId:2}),raw)
})

for(const when of ['收信前','收信后','共用数组'])test('TT 药铺开局分离继承的父档，档案不露出且只提交当前候选 · '+when,async t=>{
  const f=openingFixture(t,2),{st,controller}=f
  const prose='药铺里谈起外观、性格和背景剧情。'
  f.story=prose+'<character_profile id="synthetic"><appearance>应隐藏的衣装</appearance></character_profile>'+
    '<character_profile id="other"><identity>应隐藏的身世</identity></character_profile>'
  let old
  const copy=()=>{
    const parent=st.chat[0],user=st.chat[1],reply=st.chat[2]
    old=structuredClone(parent.variables)
    user.variables=structuredClone(old)
    if(when==='共用数组')reply.variables=parent.variables
    else reply.variables=[{...structuredClone(old[0]),thirdParty:'保留'}]
    assert.equal(currentRecord({st,controller:{getDiagnostics:controller.getDiagnostics}}).empty,'无法核对')
  }
  f[when==='收信后'?'afterReceive':'beforeReceive']=copy
  const done=await f.begin()
  assert.ok(done.ok,done.error?.stack??done.status)
  const v=st.chat[2].variables[0],prev=st.chat[0].variables[0]
  assert.notEqual(v,prev)
  assert.equal(v.remake_meta.floor,2)
  assert.equal(v.remake_meta.parentCandidateId,old[0].remake_meta.candidateId)
  assert.notEqual(v.remake_meta.operationId,old[0].remake_meta.operationId)
  assert.deepEqual(st.chat[0].variables,old)
  assert.deepEqual(st.chat[1].variables,old)
  if(when!=='共用数组')assert.equal(v.thirdParty,'保留')
  assert.equal(st.chat[2].mes,prose)
  assert.equal(st.chat[2].swipes[0],prose)
  assert.ok(st.disk[2].variables[0].remake_meta.commitVersion)
  assert.deepEqual(currentRecord(f).counts,{plan:2,write:1,settle:1})
})

for(const mismatch of ['修订','变量','待结算','其他候选'])test('TT 未确认的跨楼变量拒绝覆盖 · '+mismatch,async t=>{
  const f=openingFixture(t,2),{st,requests}=f
  let original
  f.beforeReceive=()=>{
    const copy=structuredClone(st.chat[0].variables[0])
    if(mismatch==='修订')copy.remake_meta.commitVersion='changed'
    if(mismatch==='变量')copy.stat_data.玩家名='其他'
    if(mismatch==='待结算')copy.remake_pending=true
    if(mismatch==='其他候选')copy.remake_meta.swipe++
    st.chat[2].variables=[copy]
    original=structuredClone(copy)
  }
  const done=await f.begin()
  assert.equal(done.ok,false)
  assert.equal(done.error?.code,'TARGET_CHANGED')
  assert.deepEqual(st.chat[2].variables[0],original)
  assert.equal(requests.length,1)
})

test('TT 开局选组后 stop 不创建裸楼。回执对应原设定，重试不重复开局和结算',async t=>{
  const f=openingFixture(t),{ctx,st,controller,briefs}=f
  const svc=ctx.ConnectionManagerRequestService,send=svc.sendRequest
  let n=0
  svc.sendRequest=async(...args)=>{
    if(++n===2)return {choices:[{finish_reason:'stop',message:{role:'assistant',content:'不应显示的服务原文'}}]}
    return send(...args)
  }
  const outcome=await f.begin()
  assert.equal(outcome.result?.status,'PAUSED_NO_TERMINAL_TOOL',outcome.error?.stack)
  assert.equal(st.disk.length,2)
  assert.equal(st.chat.length,2)
  assert.equal(briefs.length,0)
  assert.equal(n,2)
  const receipt=currentRecord(f)
  assert.equal(receipt.phase,'plan')
  assert.deepEqual(receipt.counts,{plan:2})
  assert.match(receipt.detail,/未收到规划交接工具.*未生成正文/)
  const saved=()=>currentRecord({st,controller:{getDiagnostics:controller.getDiagnostics}})
  assert.equal(saved().phase,'plan')
  assert.equal(saved().floor,2) // 预期的目标楼
  assert.doesNotMatch(JSON.stringify(controller.getDiagnostics()),/服务原文|柳听雪/)
  assert.match(controller.getDiagnostics()[0].summary,/自动选工具 · stop/)
  const original=st.chat[1].mes
  st.chat[1].mes='另一行动'
  assert.equal(saved().phase,undefined)
  st.chat[1].mes=original
  const retry=controller.turnStatus().retry
  const done=retry()
  assert.equal(await retry(),undefined)
  assert.ok((await done).ok)
  assert.equal(st.disk.length,3)
  assert.equal(st.chat[1].mes,original)
  assert.equal(briefs.length,1)
  assert.deepEqual(currentRecord(f).counts,{plan:2,write:1,settle:1})
  assert.equal(st.disk[2].variables[0].stat_data.玩家名,'柳听雪')
})

test('TT normal 原生入口在玩家楼写入后接管，不递归生成，有且仅有一份 MVU',async t=>{
  const f=nativeFixture(t),{st,queue,controller,emit,requests}=f
  const idle=Promise.withResolvers()
  st.waitForGenerationIdle=()=>idle.promise
  st.Generate=()=>assert.fail('禁止递归 Generate')
  emit('GENERATION_STARTED','normal',{},false)
  const input='风从何处来？'
  st.chat.push({is_user:true,mes:input})
  queue.push(['submit_plan_handoff',planArgs()],['submit_settlement',{verdict:'OK'}])
  await controller.interceptGeneration([],1024,()=>assert.fail('错误中止'),'normal')
  assert.equal(currentRecord(f).phase,'write')
  const payload={type:'normal',chat_completion_source:'openai',model:'writer',messages:[{role:'user',content:input}]}
  emit('CHAT_COMPLETION_SETTINGS_READY',payload)
  assert.ok(payload.messages[0].content.length>input.length)
  const mes='你望向江面。<story_end/>'
  st.chat.push({mes,swipe_id:0,swipes:[mes]})
  emit('MESSAGE_RECEIVED',2,'normal')
  idle.resolve()
  for(let i=0;i<100&&controller.isRunning();i++)await new Promise(r=>setImmediate(r))
  assert.equal(controller.isRunning(),false)
  assert.deepEqual(requests.map(r=>r[0]),['submit_plan_handoff','submit_settlement'])
  assert.equal(st.chat.length,3)
  assert.equal(st.chat[2].variables[0].remake_meta.inputHash,hashText(input))
  assert.deepEqual(currentRecord(f).counts,{plan:2,write:1,settle:1})
  st.chat[2].swipe_id=1
  assert.equal(currentRecord(f).empty,'无法核对')
})

test('TT normal 规划失败中止宿主，保留玩家原话。无拦截器时最后一道检查只保护本格卡',async t=>{
  const f=nativeFixture(t),{ctx,st,controller,emit}=f
  const idle=Promise.withResolvers()
  st.waitForGenerationIdle=()=>idle.promise
  const input='有人急声唤医。'
  const svc=ctx.ConnectionManagerRequestService,send=svc.sendRequest
  let stopped=0,n=0
  svc.sendRequest=async(...args)=>++n===1?send(...args):{choices:[{finish_reason:'length',message:{role:'assistant',content:''}}]}
  emit('GENERATION_STARTED','normal',{},false)
  st.chat.push({mes:input,is_user:true})
  await controller.interceptGeneration([],1024,value=>{assert.equal(value,true);stopped++},'normal')
  idle.resolve()
  assert.equal(stopped,1)
  assert.equal(n,2)
  assert.equal(st.chat.length,2)
  assert.match(controller.turnStatus().text,/达到长度上限/)
  assert.equal(typeof controller.turnStatus().retry,'function')
  assert.equal(st.chat[1].mes,input)
  st.stopGeneration=()=>stopped++
  emit('CHAT_COMPLETION_SETTINGS_READY',{type:'normal'})
  emit('CHAT_COMPLETION_SETTINGS_READY',{type:'quiet'})
  assert.equal(stopped,2)
  await controller.interceptGeneration([],1024,()=>stopped++,'continue')
  assert.equal(stopped,3)
  ctx.characters[0].name='别的卡'
  emit('CHAT_COMPLETION_SETTINGS_READY',{type:'normal'})
  assert.equal(stopped,3)
})

test('TT 本格行动内部 normal 只消费一次许可，正文前不覆盖玩家刚输入的新草稿',async t=>{
  const f=nativeFixture(t),{st,controller,emit,turn}=f
  const generate=st.Generate
  st.Generate=async(type,options)=>{
    assert.equal(type,'normal')
    emit('GENERATION_STARTED',type,options,false)
    await controller.interceptGeneration([],1024,()=>assert.fail(),type)
    let stopped=0
    await controller.interceptGeneration([],1024,()=>stopped++,type)
    assert.equal(stopped,1)
    return generate()
  }
  assert.ok((await turn('你止步。',planArgs(),{verdict:'OK'})).ok)
  const box=document.querySelector('#send_textarea')
  const svc=f.ctx.ConnectionManagerRequestService,send=svc.sendRequest
  svc.sendRequest=async(...args)=>{box.value='新草稿';return send(...args)}
  await assert.rejects(turn('尚未生成',planArgs(),{verdict:'OK'}),{code:'INPUT_CHANGED'})
  assert.equal(st.chat.length,3)
  assert.equal(box.value,'新草稿')
})

test('TT 发送按钮、Enter、本格行动连同真实事件处理器和面板回执走一条链，连点无重复',async t=>{
  const f=nativeFixture(t),{st,queue,controller,emit,requests}=f
  const doc=globalThis.document,box=doc.querySelector('#send_textarea'),handlers={}
  doc.addEventListener=(event,fn)=>{handlers[event]=fn}
  doc.querySelector=s=>s==='#send_textarea'?box:null
  const wrapper=()=>({style:{},children:[],append(el){this.children.push(el)}})
  doc.createElement=wrapper
  const panel=()=>{
    const root=wrapper(),watch=new AbortController()
    runningRecord({...f,root,signal:watch.signal})
    watch.abort()
    const show=el=>[el.textContent,...el.children.map(show)].filter(Boolean).join(' ')
    return show(root)
  }
  let active,startCount=0
  const action={disabled:false,click(){if(!this.disabled)active=this.onclick({currentTarget:this})}}
  bindAction({doc,enabled:()=>true,enter:()=>true,action,st,controller,refreshUI:()=>{action.disabled=false}})
  const native=event=>handlers[event]({type:event,target:event==='click'?{closest:()=>true}:box,key:'Enter',
    preventDefault(){},stopImmediatePropagation(){}})
  st.stopGeneration=()=>assert.fail('不应中断本轮')
  st.Generate=async(type,options)=>{
    assert.equal(options.signal,undefined)
    startCount++
    emit('GENERATION_STARTED',type,options,false)
    const mes='江面微澜。<story_end/>',input=box.value
    st.chat.push({mes:input,is_user:true})
    box.value=''
    await controller.interceptGeneration([],1024,()=>assert.fail('不应递归接管内部正文'),type)
    const payload={type,chat_completion_source:'openai',model:'writer',messages:[{role:'user',content:input}]}
    emit('CHAT_COMPLETION_SETTINGS_READY',payload)
    assert.ok(payload.messages[0].content.length>input.length)
    assert.match(panel(),/② 正文生成 进行中 · 1 次/)
    st.chat.push({mes,swipes:[mes],swipe_id:0})
    emit('MESSAGE_RECEIVED',st.chat.length-1,type)
    return mes
  }
  for(const method of ['click','keydown','action']){
    box.value='停下。'+method
    queue.push(['submit_plan_handoff',planArgs()],['submit_settlement',{verdict:'OK'}])
    if(method==='action')action.click()
    else {native(method);native(method)}
    await active
    assert.equal(controller.turnStatus().failed,false,controller.turnStatus().text)
    assert.match(panel(),/① Agent 规划 已完成 · 2 次.*② 正文生成 已完成 · 1 次.*③ Agent 结算 已完成 · 1 次/)
    assert.ok(st.chat.at(-1).variables[0].stat_data)
  }
  assert.equal(st.chat.length,7)
  assert.equal(startCount,3)
  assert.equal(requests.length,6)
})

test('TT 原生正文取消同步停止，下一次使用新的宿主控制器，错误连接不被标成用户取消',async t=>{
  const f=nativeFixture(t),{st,turn,emit,controller}=f
  let stopped=0,mode='取消'
  st.stopGeneration=()=>{stopped++;emit('GENERATION_STOPPED')}
  const generate=st.Generate
  st.Generate=async(type,opts)=>{
    assert.equal(opts.signal,undefined)
    emit('GENERATION_STARTED',type,opts,false)
    await controller.interceptGeneration([],1024,()=>assert.fail(),type)
    if(!mode)return generate()
    emit('CHAT_COMPLETION_SETTINGS_READY',{type,chat_completion_source:'openai',model:mode==='取消'?'writer':'错误模型',
      messages:[{role:'user',content:document.querySelector('#send_textarea').value}]})
    if(mode==='取消')controller.cancel()
  }
  await assert.rejects(turn('取消。',planArgs(),{verdict:'OK'}),{code:'ABORTED'})
  assert.equal(stopped,1)
  assert.ok(controller.turnStatus().cancelled)
  f.queue.length=0
  mode='路由变更'
  await assert.rejects(turn('未发送。',planArgs(),{verdict:'OK'}),{code:'ROUTE_STORY_MISMATCH'})
  assert.equal(stopped,2)
  assert.equal(controller.turnStatus().failed,true)
  assert.equal(st.chat.length,1)
  mode=''
  const done=await controller.turnStatus().retry()
  assert.ok(done.ok)
  assert.equal(st.chat.length,3)
  assert.equal(stopped,2)
})

test('TT 结算未调用工具只记待结算，单独重试继承前两步回执且不重复请求正文',async t=>{
  const f=nativeFixture(t),{st,controller,turn,ctx,briefs}=f
  const svc=ctx.ConnectionManagerRequestService,send=svc.sendRequest
  let n=0
  svc.sendRequest=async(...args)=>++n===3?{choices:[{finish_reason:'stop',message:{role:'assistant',content:'仅有文字'}}]}:send(...args)
  assert.equal((await turn('你停下来。',planArgs(),{verdict:'OK'})).ok,false)
  assert.equal(st.chat.at(-1).variables[0].remake_pending,true)
  assert.equal(st.chat.at(-1).variables[0].stat_data,undefined)
  const receipt=currentRecord(f)
  assert.equal(receipt.phase,'settle')
  assert.match(receipt.detail,/未收到结算结果工具/)
  const retry=controller.turnStatus(controller.recoveryStatus()).retry
  assert.ok((await retry()).ok)
  assert.equal(await retry(),undefined)
  assert.ok(st.chat.at(-1).variables[0].stat_data)
  assert.deepEqual(currentRecord(f).counts,{plan:2,write:1,settle:1})
  assert.equal(briefs.length,1)
  assert.equal(n,4)
})

test('TT 雪谷破阵面板与候选一起存入 JSON，重生成、重载和回退均不重发阵法熟练度',async t=>{
  const {st,queue,turn,roll,select,emit,removeFrom}=nativeFixture(t)
  queue.push(['noncombat_check',{step:1,scene:'破解阵法',realm:'元婴',stage:'前期',difficulty:'寻常'}])
  const plan=planArgs()
  plan.beats[0].panelId='1'
  const prose='你点中阵眼。<panel id="1"/>石门洞开。'
  assert.ok((await turn(prose,plan,{verdict:'OK'})).ok)
  const panel=structuredClone(st.chat[2].variables[0].remake_meta.panels[1])
  assert.equal(panel.type,'noncombat')
  const check=()=>{
    const msg=st.chat[2], slot=msg.variables[msg.swipe_id]
    assert.equal(msg.mes,prose)
    assert.deepEqual(slot.remake_meta.panels[1],panel)
    assert.equal(slot.stat_data.人物.沈青舟.技艺.战斗类.阵法,1000)
    assert.match(document.querySelector('.mes_text').innerHTML,/data-cr-check=.*阵法 \+1000/)
  }
  await roll('regenerate',2)
  assert.equal(st.chat[2].variables[1].remake_meta.panels[1],undefined)
  assert.equal(st.chat[2].variables[1].stat_data.人物.沈青舟.技艺.战斗类.阵法,0)
  st.chat=JSON.parse(JSON.stringify(st.chat))
  select(0)
  check()
  select(1)
  assert.doesNotMatch(document.querySelector('.mes_text').innerHTML,/阵法 \+1000/)
  select(0)
  await turn('你又看了看石门。',planArgs(),{verdict:'OK'})
  removeFrom(3)
  emit('CHARACTER_MESSAGE_RENDERED',2)
  check()
  await turn('你走进山洞。',planArgs(),{verdict:'OK'})
  assert.equal(st.chat[4].variables[0].stat_data.人物.沈青舟.技艺.战斗类.阵法,1000)
})

test('TT 保存中遗失面板时从同一份待保存包补回，不重算，不覆盖被改写的存档',async t=>{
  const {st,turn,controller,requests}=hostFixture(t)
  let count=0
  st.saveChatConditional=async()=>{
    if (++count===2) delete st.chat[2].variables[0].remake_meta.panels
  }
  await assert.rejects(turn('你稍候。',planArgs(),{verdict:'OK'}),{code:'SAVE_READBACK_MISMATCH'})
  st.chat=JSON.parse(JSON.stringify(st.chat))
  const slot=st.chat[2].variables[0]
  slot.stat_data.人物.沈青舟.持有.灵石++
  await assert.rejects(controller.retrySettlementOnly(),{code:'SAVE_READBACK_MISMATCH'})
  assert.equal(slot.remake_meta.panels,undefined)
  slot.stat_data.人物.沈青舟.持有.灵石--
  assert.ok((await controller.retrySettlementOnly()).ok)
  assert.equal(slot.remake_meta.panels.start.type,'scene')
  assert.equal(requests.length,2)
})

test('结算暂停并重载后拒绝下一轮，保留草稿。仅重试成功后从原进度继续',async t=>{
  const {st,store,controller,requests,briefs,queue,turn}=hostFixture(t)
  const time=()=>st.chat.at(-1).variables[0].stat_data.时间
  assert.ok((await turn('你驻足片刻。',{...planArgs(),elapsedSeconds:301},{verdict:'OK'})).ok)
  assert.equal(time().秒,6901)
  const fail=await turn('雪停了。',{...planArgs(),elapsedSeconds:12},{verdict:'HARD_CONFLICT',conflicts:['模拟暂停']})
  assert.equal(fail.ok,false)
  const draft=store.loadDraft('chat')
  st.chat=JSON.parse(JSON.stringify(st.chat))
  const original=structuredClone(st.chat)
  assert.ok(controller.hasPendingDraft())
  await assert.rejects(controller.runFullTurn('继续'),{code:'PENDING_SETTLEMENT'})
  assert.equal(requests.length,4)
  assert.equal(briefs.length,2)
  assert.deepEqual(st.chat,original)
  assert.deepEqual(store.loadDraft('chat'),draft)
  queue.push(['submit_settlement',{verdict:'OK'}])
  assert.ok((await controller.retrySettlementOnly()).ok)
  assert.equal(time().秒,6913)
  assert.equal(controller.hasPendingDraft(),false)
  assert.ok((await turn('你仍在等。',planArgs(),{verdict:'OK'})).ok)
  assert.equal(time().秒,6913)
  assert.equal(briefs.length,3)
})

test('有存档的聊天缺少当前候选结算或缺少 MVU，都不能退回雪谷初始值',async t=>{
  const {st,controller,turn,requests,storage}=hostFixture(t)
  await turn('你驻足片刻。',{...planArgs(),elapsedSeconds:301},{verdict:'OK'})
  const msg=st.chat.at(-1)
  msg.swipe_id=1
  await assert.rejects(controller.runFullTurn('继续'),{code:'MISSING_TURN_STATE'})
  msg.swipe_id=0
  const stat=msg.variables[0].stat_data
  delete msg.variables[0].stat_data
  await assert.rejects(controller.runFullTurn('继续'),{code:'MISSING_TURN_STATE'})
  msg.variables[0].stat_data=stat
  await turn('风雪渐止。',planArgs(),{verdict:'HARD_CONFLICT',conflicts:['模拟暂停']})
  storage.clear()
  await assert.rejects(controller.runFullTurn('继续'),{code:'MISSING_TURN_STATE'})
  assert.equal(requests.length,4)
})

test('未结算的候选单独保留草稿，切到已提交候选可继续，切回来仍可重试',async t=>{
  const {st,store,controller,queue,turn,requests}=hostFixture(t)
  await turn('你原地等候。',{...planArgs(),elapsedSeconds:301},{verdict:'OK'})
  const good=st.chat.at(-1)
  st.chat.length=1
  await turn('你侧耳倾听。',{...planArgs(),elapsedSeconds:15},{verdict:'HARD_CONFLICT',conflicts:['模拟暂停']})
  const msg=st.chat.at(-1), draft=store.loadDraft('chat')
  const select=i=>{msg.swipe_id=i;msg.mes=msg.swipes[i]}
  msg.swipes.push(good.mes)
  msg.variables=[msg.variables[0],good.variables[0]]
  msg.variables[1].remake_meta.swipe=1
  select(1)
  assert.equal(controller.hasPendingDraft(),false)
  await assert.rejects(controller.retrySettlementOnly(),{code:'NO_PENDING_DRAFT'})
  assert.equal(requests.length,4)
  assert.ok((await turn('又过了片刻。',planArgs(),{verdict:'OK'})).ok)
  assert.equal(st.chat.at(-1).variables[0].stat_data.时间.秒,6901)
  st.chat.length=3
  select(0)
  assert.deepEqual(store.loadDraft('chat'),draft)
  assert.ok(controller.hasPendingDraft())
  const pending=msg.variables[0]
  msg.variables[0]=null
  await assert.rejects(controller.retrySettlementOnly(),{code:'TARGET_CHANGED'})
  assert.equal(store.loadDraft('chat').operationId,draft.operationId)
  msg.variables[0]=pending
  queue.push(['submit_settlement',{verdict:'OK'}])
  assert.ok((await controller.retrySettlementOnly()).ok)
  assert.equal(msg.variables[0].stat_data.时间.秒,6615)
  assert.equal(msg.variables[1].stat_data.时间.秒,6901)
})

test('正文第一次保存失败也保有恢复草稿，重试只运行第三步',async t=>{
  const {st,controller,queue,turn,requests,briefs}=hostFixture(t)
  st.saveChatConditional=async()=>{throw Error('模拟正文保存断线')}
  await assert.rejects(turn('风雪渐止。',planArgs(),{verdict:'OK'}),/模拟正文保存断线/)
  assert.ok(controller.hasPendingDraft())
  await assert.rejects(controller.runFullTurn('继续'),{code:'PENDING_SETTLEMENT'})
  st.saveChatConditional=async()=>{}
  // 首次保存失败时，模拟队列中的结算回复还没用过。
  assert.equal(queue.length,1)
  assert.ok((await controller.retrySettlementOnly()).ok)
  assert.equal(requests.length,2)
  assert.equal(briefs.length,1)
})

test('编辑了待结算正文不能沿用旧回执，恢复原文可继续重试',async t=>{
  const {st,controller,store,requests,turn}=hostFixture(t)
  await turn('你在风中站定。',planArgs(),{verdict:'HARD_CONFLICT',conflicts:['模拟暂停']})
  const msg=st.chat.at(-1), old=msg.mes
  msg.mes='改写后的剧情。'
  assert.equal(controller.hasPendingDraft(),false)
  await assert.rejects(controller.retrySettlementOnly(),{code:'NO_PENDING_DRAFT'})
  await assert.rejects(controller.runFullTurn('继续'),{code:'MISSING_TURN_STATE'})
  assert.equal(requests.length,2)
  assert.equal(store.loadDraft('chat').cleanProse,old)
  msg.mes=old
  assert.equal(controller.hasPendingDraft(),true)
})

test('浏览器拒写本地存储时提示不要刷新，并保留本页重试能力',async t=>{
  const {controller,storage,turn,requests,briefs}=hostFixture(t)
  const set=storage.set.bind(storage)
  storage.set=()=>{throw Error('模拟空间不足')}
  await assert.rejects(turn('风雪渐止。',planArgs(),{verdict:'OK'}),{code:'RECOVERY_UNAVAILABLE'})
  assert.ok(controller.hasPendingDraft())
  await assert.rejects(controller.runFullTurn('继续'),/请勿刷新/)
  await assert.rejects(controller.retrySettlementOnly(),{code:'RECOVERY_UNAVAILABLE'})
  assert.equal(requests.length,1)
  assert.equal(controller.exportPending().draft.status,'PENDING_SETTLEMENT')
  storage.set=set
  assert.ok((await controller.retrySettlementOnly()).ok)
  assert.equal(requests.length,2)
  assert.equal(controller.hasPendingDraft(),false)
  assert.equal(briefs.length,1)
})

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
  queue.push(['load_tool_groups',{groups:['地点回查']}],['search_chapters',{query:'断桥',volumeIndex:1}])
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
  const shared=summary=>({type:'见闻',summary,participants:['player',han],knownBy:['player',han],keywords:['桂花茶']})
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
  assert.match(briefs.at(-1),/往事，按需取用/)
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
  assert.ok((await turn('韩映雪告辞。你独自在山中行走。',planArgs([],[]),{verdict:'OK',
    presenceReviews:[{id:han,status:'离场',quote:'韩映雪告辞'}]})).ok)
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
  const event={type:'秘密',summary:secret,participants:[han],knownBy:[han],keywords:['密信']}
  const bad=settle(s,{addEvents:[event],milestones:[{npcId:han,newEvent:1}]})
  assert.equal(bad.accepted,false)
  assert.equal(bad.errors[0].path,'memoryOps.milestones')
  assert.ok(settle(s,{addEvents:[event]}).accepted)
  assert.equal(s.getCommitCandidate().memoryDelta.milestones,undefined)
  for (const [status,label] of [['fulfilled','已履行'],['expired','已失效']]) {
    const memoryArchive={events:[ev({status,knownBy:['player',han],summary:promise,note:secret})],
      npcMilestones:{[han]:[{id:'m',eventIds:['e'],text:promise,floor:2}]}}
    const brief=prepare(session([],{memoryArchive,floor:3}),[])
    assert.ok(brief.includes(promise+'（'+label+'）'))
    assert.doesNotMatch(brief,/枯井/)
  }
  for (const extra of [{knownBy:[han]},{knownBy:['player',han],status:'corrected'}]) {
    const memoryArchive={events:[ev(extra)],npcMilestones:{[han]:[{id:'m',eventIds:['e'],text:secret,floor:2}]}}
    assert.doesNotMatch(prepare(session([],{memoryArchive,floor:3}),[]),/枯井/)
  }
})

for(const lost of [false,true]) test('已核验后保存断线只补存原包，重载仅有正文='+lost,async t=>{
  const {st,turn,store,controller,requests,briefs}=hostFixture(t)
  let saves=0,prose
  st.saveChatConditional=async()=>{
    if(++saves===1)prose=JSON.stringify(st.chat)
    else if(saves===2)throw Error('落盘断线')
  }
  await assert.rejects(turn('你许下诺言，'+promise+'。',{...planArgs(),elapsedSeconds:301},{verdict:'OK',
    memoryOps:{addEvents:[{type:'约定',participants:['player'],knownBy:['player'],summary:promise,quote:promise,keywords:['七星簪']}]}}),/落盘断线/)
  const expected=JSON.parse(JSON.stringify(st.chat.at(-1).variables[0]))
  st.chat=JSON.parse(lost?prose:JSON.stringify(st.chat))
  assert.ok(controller.hasPendingDraft())
  await assert.rejects(controller.runFullTurn('继续'),{code:'PENDING_SETTLEMENT'})
  const out=await controller.retrySettlementOnly()
  assert.equal(out.ok,true)
  assert.equal(requests.length,2)
  assert.equal(briefs.length,1)
  assert.equal(out.alreadyCommitted,!lost)
  assert.equal(saves,lost?3:2) // 已读到完整回执时，不能再保存一次。
  const saved=JSON.parse(JSON.stringify(st.chat.at(-1).variables[0]))
  assert.deepEqual(saved,expected)
  assert.equal(saved.stat_data.时间.秒,6901)
  assert.equal(readMemoryBranch(st.chat).archive.events.length,1)
  assert.equal(store.loadDraft('chat'),null)
  assert.ok((await turn('继续。',planArgs(),{verdict:'OK'})).ok)
  assert.equal(st.chat.at(-1).variables[0].stat_data.时间.秒,6901)
})

test('首次和二次保存返回 false 都保留恢复入口，外部版本不得覆盖',async t=>{
  const {st,turn,controller,requests}=hostFixture(t)
  st.saveChatConditional=async()=>false
  await assert.rejects(turn('等待。',planArgs(),{verdict:'OK'}),{code:'SAVE_FAILED'})
  assert.equal(requests.length,1)
  await assert.rejects(controller.retrySettlementOnly(),{code:'SAVE_FAILED'})
  const slot=st.chat.at(-1).variables[0]
  const version=slot.remake_meta.commitVersion
  slot.remake_meta.commitVersion='其他版本'
  st.saveChatConditional=async()=>{}
  assert.equal((await controller.retrySettlementOnly()).status,'VERSION_CONFLICT')
  assert.equal(slot.remake_meta.commitVersion,'其他版本')
  slot.remake_meta.commitVersion=version
  assert.ok((await controller.retrySettlementOnly()).ok)
  assert.equal(requests.length,2)
})

test('首轮暂停遗失本地草稿，或当前存档丢背包、缺动态数据时阻止静默重开',async t=>{
  const {st,turn,controller,requests,storage}=hostFixture(t)
  await turn('风雪渐止。',planArgs(),{verdict:'HARD_CONFLICT',conflicts:['模拟暂停']})
  storage.clear()
  st.chat=JSON.parse(JSON.stringify(st.chat))
  await assert.rejects(controller.runFullTurn('继续'),{code:'MISSING_TURN_STATE'})
  st.chat.length=1
  await turn('重开。',planArgs(),{verdict:'OK'})
  const slot=st.chat.at(-1).variables[0],original=structuredClone(slot.stat_data)
  for(const drop of [s=>delete s.人物.沈青舟.持有,s=>delete s.人物.沈青舟.持有.灵石,s=>delete s.人物.韩映雪,s=>delete s.物品库]){
    slot.stat_data=structuredClone(original)
    drop(slot.stat_data)
    await assert.rejects(controller.runFullTurn('继续'),{code:'MISSING_TURN_STATE'})
  }
  assert.equal(requests.length,4)
})

test('重试对照本轮玩家身份与原话，改回后只运行第三步',async t=>{
  const {st,turn,controller,requests,queue}=hostFixture(t)
  await turn('停下。',planArgs(),{verdict:'HARD_CONFLICT',conflicts:['暂停']})
  const sent=st.chat.at(-2),old={...sent}
  for(const change of [{mes:'改成动身。'},{is_user:false},{is_system:true}]){
    Object.assign(sent,{...old,is_system:false,...change})
    assert.equal(controller.hasPendingDraft(),false)
    await assert.rejects(controller.retrySettlementOnly(),{code:'NO_PENDING_DRAFT'})
  }
  assert.equal(requests.length,2)
  Object.assign(sent,old,{is_system:false})
  queue.push(['submit_settlement',{verdict:'OK'}])
  assert.ok((await controller.retrySettlementOnly()).ok)
})

test('仅重试期间切走再切回也失效，原草稿待后续重试',async t=>{
  const {st,turn,controller,queue}=hostFixture(t)
  await turn('停下。',planArgs(),{verdict:'HARD_CONFLICT',conflicts:['暂停']})
  const gate=Promise.withResolvers()
  queue.push(['submit_settlement',{verdict:'OK'},gate])
  const run=controller.retrySettlementOnly()
  await new Promise(resolve=>setImmediate(resolve))
  for(const id of [1,0]){st.chat.at(-1).swipe_id=id;st.eventSource.emit(st.event_types.MESSAGE_SWIPED)}
  gate.resolve()
  await assert.rejects(run,{code:'ABORTED'})
  assert.ok(controller.hasPendingDraft())
  assert.equal(st.chat.at(-1).variables?.[0]?.remake_meta?.commitVersion,undefined)
})

for(const mode of ['edit','append','swipeSave'])test('异步结算与保存重新核对目标 '+mode,async t=>{
  const {st,turn,controller}=hostFixture(t)
  const el=globalThis.document.querySelector('.mes_text')
  let saves=0
  st.saveChatConditional=async()=>{
    if(++saves===2&&mode==='swipeSave'){
      st.chat.at(-1).swipe_id=1
      st.chat.at(-1).mes='另一候选'
      el.innerHTML='另一候选'
      st.eventSource.emit(st.event_types.MESSAGE_SWIPED)
    }
  }
  const svc=globalThis.SillyTavern.getContext().ConnectionManagerRequestService,send=svc.sendRequest
  svc.sendRequest=async(...args)=>{
    const res=await send(...args)
    if(args[4].tools.some(t=>t.function.name==='submit_settlement')){
      if(mode==='edit')st.chat[1].mes='改了想法。'
      if(mode==='append')st.chat.push({is_user:true,mes:'插楼。'})
    }
    return res
  }
  await assert.rejects(turn('原候选。',planArgs(),{verdict:'OK'}),e=>['ABORTED','TARGET_CHANGED'].includes(e.code))
  if(mode==='swipeSave'){
    assert.equal(el.innerHTML,'另一候选')
    assert.equal(controller.hasPendingDraft(),false)
  }else assert.equal(st.chat[2].variables?.[0]?.remake_meta?.commitVersion,undefined)
})

for (const stage of ['选组','规划']) for (const change of ['解绑','清空连接']) test(stage+'请求返回前'+change+'，丢弃回包且不再发送正文和结算',async t=>{
  const {turn,ctx,requests,briefs,st,selections}=hostFixture(t)
  const svc=ctx.ConnectionManagerRequestService,original=svc.sendRequest
  svc.sendRequest=async(...args)=>{
    const result=await original(...args)
    if (stage==='规划' && !requests.length) return result
    const cfg=ctx.extensionSettings.cultivationRemakePlanD
    if(change==='解绑') cfg.boundCharacters.雪谷=false
    else cfg.profileId=''
    return result
  }
  const r=await turn('此文不应生成。',planArgs(),{verdict:'OK'})
  assert.equal(r.result.status,'ROUTE_CHANGED')
  assert.equal(selections.length,1)
  assert.equal(requests.length,stage==='选组'?0:1)
  assert.equal(briefs.length,0)
  assert.equal(st.chat.length,1)
})

test('第一楼主线事实的来源采用实际聊天下标，姓名检索与参与人 ID 一致',async t=>{
  const {turn,st}=hostFixture(t)
  const r=await turn('你们约好明晨去断桥。',planArgs(),{verdict:'OK',memoryOps:{addEvents:[
    {type:'约定',summary:'明晨一同前往断桥赴约',participants:[han,'player'],knownBy:[han,'player'],keywords:['断桥']},
    {type:'见闻',summary:'你独自回想韩映雪的传闻',participants:['player'],knownBy:['player'],keywords:['传闻']}
  ]}})
  assert.ok(r.ok)
  const {archive}=readMemoryBranch(st.chat)
  assert.equal(archive.events[0].floor,st.chat.length-1)
  const s=session(archive.events,{floor:4})
  const find=participant=>s.execPlannerTool('search_memory',{query:'',participant}).items
  assert.deepEqual(find('韩映雪'),find(han))
  assert.equal(find(han).length,1)
  assert.equal(find(han)[0].floor,2)
})

test('同一人不能拆单叠加好感，字符串不能写成道侣，修正后按每轮总量钳制',()=>{
  const s=session()
  prepare(s)
  s.buildSettlementUserMessage('韩映雪与你相谈甚欢。')
  const u={name:'韩映雪',affinityDelta:10}
  const submit=npcUpdates=>s.execSettlementTool('submit_settlement',{verdict:'OK',npcUpdates})
  assert.equal(submit([u,u]).accepted,false)
  assert.equal(submit([{...u,fields:{道侣:'false'}}]).accepted,false)
  assert.ok(submit([{...u,affinityDelta:20,fields:{道侣:false}}]).accepted)
  const p=s.getCommitCandidate().finalSave.人物.韩映雪.npc信息
  assert.equal(p.好感度,62)
  assert.equal(p.道侣,false)
})

test('错误事件表和超额事件均明确驳回，重提只保存选中的两条',()=>{
  const s=session()
  prepare(s)
  s.buildSettlementUserMessage('你约好接下来几日都去断桥。')
  const events=[1,2,3,4].map(i=>({type:'约定',summary:'主角约定第'+i+'日前往断桥赴约',
    participants:['player'],knownBy:['player'],keywords:['约定']}))
  assert.equal(settle(s,{addEvents:{}}).accepted,false)
  assert.equal(settle(s,{addEvents:events}).accepted,false)
  assert.ok(settle(s,{addEvents:events.slice(2)}).accepted)
  assert.deepEqual(s.getCommitCandidate().memoryDelta.newEvents.map(x=>x.summary),events.slice(2).map(x=>x.summary))
})

test('只含档案或未分配编号的正文不进入第三步',async t=>{
  const {turn,requests,st}=hostFixture(t)
  await assert.rejects(turn('山中。<panel id="99"/>',planArgs(),{verdict:'OK'}),/未分配/)
  assert.equal(requests.length,1)
  assert.equal(st.chat.at(-1).variables?.[0]?.stat_data,undefined)
  const s=session()
  prepare(s)
  assert.throws(()=>s.parseStory('<character_profile id="npc_enemy_li"><appearance>黑衣</appearance></character_profile>'),/主线正文/)
  assert.throws(()=>s.parseStory('<panel id="99"/>'),/主线正文/)
})

test('待保存原包损坏或上一楼行动被改写时，拒绝重试且不再发送模型请求',async t=>{
  const {st,controller,turn,storage,requests}=hostFixture(t)
  assert.ok((await turn('你在雪中稍作停留。',planArgs(),{verdict:'OK'})).ok)
  let saves=0
  st.saveChatConditional=async()=>++saves!==2
  await assert.rejects(turn('你继续等待。',planArgs(),{verdict:'OK'}),{code:'SAVE_FAILED'})
  const key=[...storage.keys()].find(k=>k.endsWith(':draft:chat'))
  const original=storage.get(key),draft=JSON.parse(original)
  draft.candidate.finalSave.人物.沈青舟.持有.灵石=123456
  storage.set(key,JSON.stringify(draft))
  await assert.rejects(controller.retrySettlementOnly(),{code:'DRAFT_CHANGED'})
  storage.set(key,original)
  st.chat[1].mes='改过的上轮行动'
  await assert.rejects(controller.retrySettlementOnly(),/玩家行动已变更/)
  st.chat[1].mes='我停下来。'
  assert.ok((await controller.retrySettlementOnly()).ok)
  assert.equal(requests.length,4)
  assert.equal(saves,3)
  assert.notEqual(st.chat.at(-1).variables[0].stat_data.人物.沈青舟.持有.灵石,123456)
})

test('没有聊天 ID 不发请求，卡片内置绑定仍允许用户显式解绑',async t=>{
  const {ctx,controller,requests}=hostFixture(t)
  ctx.getCurrentChatId=()=>''
  await assert.rejects(controller.runFullTurn('我停下'),{code:'NO_CHAT'})
  await assert.rejects(controller.retrySettlementOnly(),{code:'NO_CHAT'})
  ctx.characters[0].data={extensions:{cultivation_remake_bound:true}}
  ctx.extensionSettings.cultivationRemakePlanD.boundCharacters.雪谷=false
  await assert.rejects(controller.runFullTurn('我停下'),{code:'UNBOUND_CHAT'})
  assert.equal(requests.length,0)
})

test('场外 NPC 不能凭空修改关系，实际重逢后允许凭正文更新',()=>{
  const previousStat=session().exportRecoveryDraft().stagedSave
  previousStat.presentNpcIds=[]
  const s=session([],{previousStat})
  prepare(s,[],[])
  s.buildSettlementUserMessage('你独自望着山间的积雪。')
  const npcUpdates=[{name:'韩映雪',fields:{关系:'并肩同行'}}]
  assert.equal(s.execSettlementTool('submit_settlement',{verdict:'OK',npcUpdates}).accepted,false)
  const u=session([],{previousStat})
  assert.ok(u.execPlannerTool('prepare_character',{id:han}).accepted)
  prepare(u)
  const quote='韩映雪走到你身旁'
  u.buildSettlementUserMessage(quote+'，与你并肩同行。')
  const r=u.execSettlementTool('submit_settlement',{verdict:'OK',presenceReviews:[{id:han,status:'在场',quote}],npcUpdates})
  assert.ok(r.accepted,JSON.stringify(r.errors))
})

test('实际支出后第二次保存失败，重载补存恰好一次，下一轮简报和余额均为零',async t=>{
  const {st,turn,queue,controller,requests,briefs}=hostFixture(t)
  const gold=session().exportRecoveryDraft().stagedSave.人物.沈青舟.持有.灵石
  queue.push(['load_tool_groups',{groups:['物品交易']}],['change_assets',{step:1,reason:'偿还所有欠款',currency:-gold}])
  const hand=planArgs()
  hand.beats[0].panelId='1'
  let saves=0,first
  st.saveChatConditional=async()=>{
    if(++saves===1) first=JSON.stringify(st.chat)
    if(saves===2) throw Error('结算断线')
  }
  await assert.rejects(turn('你偿清了欠款。<panel id="1"/>',hand,{verdict:'OK'}),/结算断线/)
  st.chat=JSON.parse(first)
  assert.ok((await controller.retrySettlementOnly()).ok)
  assert.equal(requests.length,3)
  assert.equal(st.chat.at(-1).variables[0].stat_data.人物.沈青舟.持有.灵石,0)
  assert.ok((await turn('你收起空钱袋。',planArgs(),{verdict:'OK'})).ok)
  assert.equal(st.chat.at(-1).variables[0].stat_data.人物.沈青舟.持有.灵石,0)
  for(const brief of briefs) assert.match(brief,/灵石余量：已无灵石/)
})

test('存档键顺序重排不影响读取，修改记忆增量或资产内容拒绝续玩',async t=>{
  const {st,turn,controller,requests}=hostFixture(t)
  assert.ok((await turn('你停下脚步。',planArgs(),{verdict:'OK'})).ok)
  const slot=st.chat.at(-1).variables[0]
  slot.stat_data=Object.fromEntries(Object.entries(slot.stat_data).reverse())
  slot.remake_meta.memoryDelta.newEvents.push({summary:'伪造记忆'})
  await assert.rejects(controller.runFullTurn('等候'),{code:'MISSING_TURN_STATE'})
  slot.remake_meta.memoryDelta.newEvents.pop()
  slot.stat_data.人物.沈青舟.持有.灵石++
  await assert.rejects(controller.runFullTurn('等候'),{code:'MISSING_TURN_STATE'})
  slot.stat_data.人物.沈青舟.持有.灵石--
  assert.equal(requests.length,2)
  assert.ok((await turn('你抬起头。',planArgs(),{verdict:'OK'})).ok)
})

test('宿主三轮模拟。正文诞生器灵，下轮回查后离体，重载归器且物品与身份不丢失',async t=>{
  const {st,queue,requests,turn,selections,briefs,controller}=hostFixture(t)
  const save=()=>st.chat.at(-1).variables[0].stat_data
  const quote='你的赤霞玉折扇里诞生了器灵凝霜。',title='你获任外门执事。'
  const equipmentId='沈青舟/武器一'
  const first=await turn(quote+title,planArgs(),{verdict:'OK',
    spiritBirths:[{id:'player',name:'凝霜',equipmentId,quote}],
    identityChanges:[{id:'player',add:['外门执事'],quote:title}]})
  assert.ok(first.ok,first.error)
  const id=save().人物.凝霜.人物ID
  const key=save().人物.凝霜.本源ID
  assert.equal(save().人物.沈青舟.持有.装备[equipmentId].本源ID,key)
  for(const op of ['离体','归器']) {
    st.chat=JSON.parse(JSON.stringify(st.chat))
    queue.push(['load_tool_groups',{groups:op==='离体'?['地点回查','伙伴器灵']:['伙伴器灵']}])
    if(op==='离体') queue.push(['get_floor_excerpt',{floor:2}])
    queue.push(['set_artifact_spirit',{step:1,npcName:'凝霜',op}])
    const args=planArgs([],[han,id])
    args.beats[0]={order:1,summary:'凝霜'+op,panelId:'1'}
    const r=await turn('凝霜'+op+'。<panel id="1"/>',args,{verdict:'OK'})
    assert.ok(r.ok,r.error)
    const people=save().人物
    assert.equal(people.凝霜.人物ID,id)
    assert.deepEqual(people.沈青舟.身份,['外门执事'])
    const item=people.沈青舟.持有.装备[equipmentId]
    if(op==='离体') {
      assert.ok(!item)
      assert.equal(people.凝霜.离体本源.装备.本源ID,key)
      const row=requests.at(-2)[1].find(m=>m.role==='tool')
      assert.equal(JSON.parse(row.content).text,quote+title)
    } else {
      assert.equal(item.本源ID,key)
      assert.ok(!people.凝霜.离体本源)
    }
  }
  const summaries=controller.getDiagnostics().map(row=>row.summary)
  assert.ok(summaries.some(line=>line.includes('选组 仅常驻')))
  assert.ok(summaries.some(line=>line.includes('选组 地点回查、伙伴器灵')))
  assert.doesNotMatch(summaries.join(' '),/赤霞玉折扇|凝霜|外门执事/)
  assert.equal(selections.length,3)
  assert.deepEqual(selections[0].groups,[])
  assert.equal(JSON.parse(selections[1].messages[1].content).上轮已选正文,quote+title)
  assert.doesNotMatch(JSON.stringify(briefs),/load_tool_groups|【可补选目录】/)
  assert.ok(requests.filter(([name])=>name==='submit_settlement').every(([,m])=>!JSON.stringify(m).includes('load_tool_groups')))
  const branch=readMemoryBranch(st.chat,st.chat.length,{canRead:()=>true})
  assert.equal(branch.readFloor.get(2).text,quote+title)
  assert.match(branch.readFloor.get(6).text,/凝霜归器/)
  assert.ok(!branch.readFloor.has(5))
})

test('第六轮写盘失败恢复未压缩历史，重试只补存。重载删尾后用压缩父档续玩和重生成',async t=>{
  const {st,turn,controller,requests,removeFrom,roll,time}=nativeFixture(t)
  const wait=(n=1)=>turn('等候。',{...planArgs(),elapsedSeconds:n},{verdict:'OK'})
  for(let n=0;n<5;n++)assert.ok((await wait()).ok)
  let saves=0,disk
  st.saveChatConditional=async()=>{
    if(++saves===2){
      assert.ok(st.chat[2].variables[0].remake_gzip)
      return false
    }
    disk=JSON.stringify(st.chat)
  }
  await assert.rejects(wait(),{code:'SAVE_FAILED'})
  assert.ok(st.chat[2].variables[0].stat_data)
  const count=requests.length
  assert.ok((await controller.retrySettlementOnly()).ok)
  assert.equal(requests.length,count)
  st.chat=JSON.parse(disk)
  assert.ok(st.chat[2].variables[0].remake_gzip)
  removeFrom(3)
  assert.ok((await wait(14)).ok)
  assert.equal(time(),6615)
  await roll('regenerate',8)
  assert.equal(time(),6609)
  assert.ok(st.chat[2].variables[0].remake_gzip)
  removeFrom(3)
  const v=st.chat[2].variables[0]
  v.remake_gzip='broken'
  await assert.rejects(controller.runFullTurn('继续'),/损坏/)
  delete v.remake_gzip
  v.remake_expired=true
  await assert.rejects(controller.runFullTurn('继续'),{code:'HISTORY_EXPIRED'})
})

for(const [label,preset] of [['自定义雪谷同行',0],['固定雪谷精简档',null],['普通自定义',1]]){
  test('S0 '+label+'：谢衡山初见、青玉芝交接、草稿恢复、重载重逢',async t=>{
    const f=preset===null?nativeFixture(t):openingFixture(t,preset)
    const {st,scriptedTurn,requests,queue,controller,briefs,store}=f
    const opening=preset===null?await f.turn('韩映雪停下脚步。',planArgs(),{verdict:'OK'}):await f.begin()
    assert.ok(opening.ok,opening.error?.stack||opening.status)
    const slot=()=>st.chat.at(-1).variables[st.chat.at(-1).swipe_id]
    const reload=()=>{st.chat=JSON.parse(JSON.stringify(st.chat))}
    const base=slot().stat_data,parent=readMemoryBranch(st.chat).key
    const companion=preset!==1,player=preset===null?'沈青舟':'柳听雪'
    assert.equal(base.玩家名,preset===null?undefined:player)
    assert.equal(!!base.人物.韩映雪,companion)
    assert.equal(base.人物.谢衡山,undefined)

    const {id}=data.npcCatalog.find(c=>c.name==='谢衡山')
    const ids=companion?[han,id]:[id]
    const quote='谢衡山走上前来'
    const action='采下六株青玉芝，'+(companion?'交给韩映雪两株，':'')+'丢弃一株。'
    const prose=quote+'。你'+action+'<panel id="1"/><panel id="2"/>'
    const plan={...planArgs([],ids),elapsedSeconds:30,beats:[
      {order:1,summary:'谢衡山走近，辨认青玉芝。',panelId:'1'},
      {order:2,summary:action,panelId:'2'}
    ]}
    const toolsBeforeHandoff=()=>requests.at(-2)[1].filter(m=>m.role==='tool').map(m=>JSON.parse(m.content))
    let herb,transfer
    const first=await scriptedTurn('我'+action,prose,
      ['load_tool_groups',{groups:['物品交易']}],
      ['search_character',{query:'谢衡山'}],
      ['prepare_character',{id}],
      ['generate_item',{step:1,realm:'筑基',quality:'玄',form:'素材',element:'木',name:'青玉芝'}],
      ['manage_inventory',messages=>{
        // 物品编号取自本档的生成回执，三个开局的原有物品库不同。
        herb=JSON.parse(messages.at(-1).content).result.背包.明细[0].物品ID
        const actions=[{op:'获得',id:herb,quantity:6,origin:'采集'}]
        if(companion) actions.push({op:'交给',kind:'物品',id:herb,npcName:'韩映雪',quantity:2})
        actions.push({op:'丢弃',kind:'物品',id:herb})
        transfer={step:2,actions}
        return transfer
      }],
      ['manage_inventory',()=>transfer],
      ['submit_plan_handoff',plan],
      ['submit_settlement',{verdict:'HARD_CONFLICT',conflicts:['模拟中断']}])
    assert.equal(first.status,'PAUSED_HARD_CONFLICT')
    assert.ok(controller.hasPendingDraft())
    const [search,preview,sample,moved,repeated]=toolsBeforeHandoff()
    assert.equal(search.result.items.find(c=>c.id===id).已登场,false)
    assert.equal(preview.result.已登场,false)
    assert.equal(sample.panelId,'1')
    assert.equal(moved.panelId,'2')
    assert.deepEqual(repeated,moved)
    assert.match(briefs.at(-1),/谢衡山/)
    assert.match(briefs.at(-1),/青玉芝/)
    const draft=store.loadDraft('chat')
    assert.deepEqual(draft.debuts.map(c=>c.id),[id])
    assert.equal(draft.cleanProse,prose)
    assert.equal(base.人物.谢衡山,undefined)
    assert.equal(base.物品库[herb],undefined)
    const checkStock=(save,remaining)=>{
      assert.equal(save.玩家名,base.玩家名)
      assert.ok(save.人物[player])
      if(preset!==null) assert.equal(save.人物[player].姓名,player)
      assert.equal(!!save.人物.韩映雪,companion)
      assert.equal(save.物品库[herb].名称,'青玉芝')
      assert.deepEqual(save.物品库[herb],draft.stagedSave.物品库[herb])
      assert.equal(save.人物[player].持有.物品[herb],5-remaining)
      assert.equal(save.人物.韩映雪?.持有.物品[herb]??0,remaining)
    }
    checkStock(draft.stagedSave,companion?2:0)
    reload()
    const summary=quote+'，看见你采下六株青玉芝。'
    queue.push(['submit_settlement',{verdict:'OK',appearanceReviews:[{id,quote}],memoryOps:{
      addEvents:[{type:'见闻',summary,participants:['player',id],knownBy:['player',id],keywords:['青玉芝']}]
    }}])
    const retry=await controller.retrySettlementOnly()
    assert.ok(retry.ok,retry.error||retry.status)
    assert.equal(controller.hasPendingDraft(),false)
    assert.deepEqual(requests.slice(2).map(([name])=>name),[
      'search_character','prepare_character','generate_item','manage_inventory','manage_inventory',
      'submit_plan_handoff','submit_settlement','submit_settlement'
    ])
    assert.equal(briefs.length,2)
    const meetingKey=readMemoryBranch(st.chat).key,hash=stateHash(slot())
    reload()
    const {stat_data:met,remake_meta:meta}=slot()
    assert.equal(stateHash(slot()),hash)
    checkStock(met,companion?2:0)
    // 直接把重载后的选中槽交给正式状态栏，覆盖雪谷精简档和自定义完整档。
    const {selected,readFloor}=await import('./cultivation-remake/ui/status/read.mjs')
    async function checkStatus(stock) {
      const before=JSON.stringify(st.chat)
      const view=await readFloor(selected(st.chat,st.chat.length-1),async()=>data)
      assert.equal(view.姓名,player)
      assert.deepEqual(view.时间,slot().stat_data.时间)
      assert.equal(view.物品.filter(x=>x.名称==='青玉芝').reduce((n,x)=>n+x.数量,0),stock)
      assert.equal(JSON.stringify(st.chat),before)
    }
    await checkStatus(companion?3:5)
    assert.equal(met.人物.谢衡山.人物ID,id)
    assert.deepEqual(met.人物.谢衡山.体质,draft.debuts[0].人物.体质)
    assert.deepEqual(met.时间,加时(base.时间,30))
    assert.equal(st.chat.at(-1).mes,prose)
    for(const [key,panel] of Object.entries(draft.panelsById)) assert.deepEqual(meta.panels[key],panel)
    assert.ok(Object.values(meta.panels).some(p=>p.type==='character'&&p.data.称呼==='谢衡山'))
    assert.equal(meta.panels[2].data.标题,'物品变动')
    assert.deepEqual(meta.memoryDelta.newEvents.map(e=>e.summary),[summary])
    assert.equal(meta.memoryParent,parent)
    assert.equal(readMemoryBranch(st.chat).key,meetingKey)

    const collect='从韩映雪手中收回两株青玉芝。'
    const calls=[]
    const again={...planArgs([],ids),elapsedSeconds:10}
    if(companion){
      calls.push(['manage_inventory',{step:1,actions:[{op:'收取',kind:'物品',id:herb,npcName:'韩映雪',quantity:2}]}])
      again.beats=[{order:1,summary:collect,panelId:'1'}]
    }
    const next=await scriptedTurn(companion?'我'+collect:'我向谢衡山问好。',
      '谢衡山向你点头。'+(companion?'你'+collect+'<panel id="1"/>':''),
      ['load_tool_groups',{groups:companion?['物品交易']:[]}],['prepare_character',{id}],...calls,
      ['submit_plan_handoff',again],['submit_settlement',{verdict:'OK'}])
    assert.ok(next.ok,next.error||next.status)
    const reunion=toolsBeforeHandoff()[0].result
    assert.equal(reunion.已登场,true)
    assert.equal(reunion.id,id)
    assert.equal(slot().remake_meta.memoryParent,meetingKey)
    assert.deepEqual(slot().stat_data.时间,加时(met.时间,10))
    assert.equal(slot().stat_data.人物.谢衡山.人物ID,id)
    assert.deepEqual(readMemoryBranch(st.chat).archive.events.map(e=>e.summary),[summary])
    checkStock(slot().stat_data,0)
    await checkStatus(5)

    if(preset===null){
      const original=readMemoryBranch(st.chat).key
      await f.roll('swipe',7,{text:'你暂时没有收回青玉芝。'})
      assert.equal(slot().remake_meta.memoryParent,meetingKey)
      assert.notEqual(readMemoryBranch(st.chat).key,original)
      assert.deepEqual(slot().stat_data.时间,加时(met.时间,7))
      checkStock(slot().stat_data,2)
      f.select(0)
      assert.equal(readMemoryBranch(st.chat).key,original)
      checkStock(slot().stat_data,0)
    }
  })
}

for (const replace of [false,true]) for (const save of [false,true]) {
  test('S1 父楼修订变更 / 已核验 '+[replace,save],async t=>{
    const {st,store,controller,queue,turn,requests}=hostFixture(t)
    await turn('一。',planArgs(),{verdict:'OK'})
    const slot=st.chat[2].variables[0], key=readMemoryBranch(st.chat).key
    const a=structuredClone(st.chat)
    await controller.setNpcFollow({chatId:'chat',slot,id:han,follow:true})
    const revised=structuredClone(st.chat[2].variables[0])
    assert.equal(key,readMemoryBranch(st.chat).key)
    assert.equal(revised.remake_meta.commitVersion,slot.remake_meta.commitVersion)
    assert.notEqual(revised.remake_meta.statHash,slot.remake_meta.statHash)
    st.chat=a
    let count=0,disk
    st.saveChatConditional=async()=>{
      if(++count===2 && save) return false
      disk=structuredClone(st.chat)
    }
    try {
      await turn('二。',planArgs(),save?{verdict:'OK'}:{verdict:'HARD_CONFLICT',conflicts:['暂停']})
    } catch(e) { assert.equal(e.code,'SAVE_FAILED') }
    st.chat=JSON.parse(JSON.stringify(disk))
    if(replace) st.chat[2].variables[0]=revised
    const draft=store.loadDraft('chat')
    assert.equal(draft.basis.statHash,slot.remake_meta.statHash)
    assert.equal(draft.candidate!=null,save)
    const n=requests.length, writes=count
    if (!save) queue.push(['submit_settlement',{verdict:'OK'}])
    if (replace) {
      await assert.rejects(controller.retrySettlementOnly(),{code:'TARGET_CHANGED'})
      assert.equal(controller.recoveryStatus().canRetry,false)
      assert.deepEqual(store.loadDraft('chat'),draft)
      assert.equal(requests.length,n)
      assert.equal(count,writes)
      assert.equal(st.chat[2].variables[0].stat_data.人物.韩映雪.npc信息.特别关注,true)
      assert.equal(st.chat[4].variables[0].remake_meta,undefined)
      st.chat[2].variables[0]=slot
    }
    const result=await controller.retrySettlementOnly()
    assert.ok(result.ok)
    assert.equal(requests.length,n+Number(!save))
    assert.equal(st.chat[4].variables[0].remake_meta.operationId,draft.operationId)
    assert.equal(count,writes+1)
  })
}

test('S1 双写失败后刷新只剩进行中标志，未确认不得重新核验',async t=>{
  const {st,controller,store,storage,queue,requests,turn}=hostFixture(t)
  await turn('一。',planArgs(),{verdict:'OK'})
  const set=storage.set.bind(storage)
  storage.set=(k,v)=>{
    if(k.includes(':draft:') && v.includes('PENDING_SAVE')) throw Error('模拟空间不足')
    return set(k,v)
  }
  let count=0,disk
  st.saveChatConditional=async()=>{
    if(++count===2) return false
    disk=structuredClone(st.chat)
  }
  try { await turn('二。',planArgs(),{verdict:'OK'}) }
  catch(e) { assert.equal(e.code,'SAVE_FAILED') }
  st.chat=structuredClone(disk)
  storage.set=set
  const reboot=createLocalRecoveryStore({getItem:k=>storage.get(k),setItem:set,removeItem:k=>storage.delete(k)}).forScope(recoveryIdentity(SillyTavern.getContext()))
  assert.equal(store.loadDraft('chat').status,'PENDING_SAVE')
  assert.equal(controller.recoveryStatus().memoryOnly,true)
  assert.match(controller.recoveryStatus().message,/请勿刷新/)
  const exported=controller.exportPending()
  assert.equal(exported.draft.status,'PENDING_SAVE')
  assert.doesNotMatch(JSON.stringify(exported),/fixture|secret-id|http:\/\/localhost/)
  const marker=reboot.loadDraft('chat')
  assert.equal(marker.status,'SETTLING')
  assert.equal(marker.operationId,exported.draft.operationId)
  const fresh=createPlanDController({st,getStaticData:async()=>data,recoveryStore:reboot})
  const n=requests.length
  assert.equal(fresh.recoveryStatus().interrupted,true)
  await assert.rejects(fresh.retrySettlementOnly(),{code:'SETTLEMENT_INTERRUPTED'})
  assert.equal(requests.length,n)
  assert.equal(count,2)
  assert.equal(st.chat[4].variables[0].remake_meta,undefined)
  queue.push(['submit_settlement',{verdict:'OK'}])
  assert.ok((await fresh.retrySettlementOnly({restartInterrupted:true})).ok)
  assert.equal(requests.length,n+1)
  assert.equal(count,3)
})

for (const mode of ['清理失败','本地新包拒写','响应丢失']) test('S1 重开后以同操作的宿主回执确认，零请求零重写 '+mode,async t=>{
  const {st,ctx,store,storage,controller,turn,requests}=hostFixture(t)
  const write=storage.set.bind(storage), remove=storage.delete.bind(storage)
  storage.set=(k,v)=>{
    if(mode==='本地新包拒写' && k.includes(':draft:') && v.includes('PENDING_SAVE')) return
    return write(k,v)
  }
  storage.delete=k=>mode!=='清理失败' && remove(k)
  let disk,count=0
  st.saveChatConditional=async()=>{
    if (++count===1) st.chat[2].variables[0].foreign={enabled:false,count:0}
    disk=JSON.stringify(st.chat)
    if(count===2 && mode!=='清理失败') throw Error('模拟丢回包')
  }
  const result=turn('我记下'+promise+'。',planArgs(),{verdict:'OK',memoryOps:{addEvents:[
    {type:'约定',participants:['player'],knownBy:['player'],summary:promise,quote:promise,keywords:['七星簪']}
  ]}})
  if(mode==='清理失败') assert.ok((await result).ok)
  else {
    await assert.rejects(result,/模拟丢回包/)
    await assert.rejects(controller.retrySettlementOnly(),{code:'SAVE_UNCONFIRMED'})
    assert.match(controller.recoveryStatus().message,/待确认/)
    assert.equal(store.loadDraft('chat').status,'PENDING_SAVE')
  }
  const reboot=createLocalRecoveryStore({getItem:k=>storage.get(k),setItem:write,removeItem:remove}).forScope(recoveryIdentity(SillyTavern.getContext()))
  ctx.extensionSettings.cultivationRemakePlanD.profileId=''
  st.chat=JSON.parse(disk)
  const restored=createPlanDController({st,getStaticData:async()=>assert.fail('不应加载静态资料'),recoveryStore:reboot})
  assert.equal(reboot.loadDraft('chat').status,mode==='本地新包拒写'?'SETTLING':'PENDING_SAVE')
  const out=await restored.retrySettlementOnly()
  assert.ok(out.ok && out.alreadyCommitted)
  assert.equal(reboot.loadDraft('chat'),null)
  assert.equal(count,2)
  assert.equal(requests.length,2)
  assert.equal(JSON.stringify(st.chat),disk)
  assert.deepEqual(st.chat[2].variables[0].foreign,{enabled:false,count:0})
  assert.equal(readMemoryBranch(st.chat).archive.events.length,1)
})

test('S1 恢复仓原地失效时保留可导出的本页候选，重试不再读模型',async t=>{
  const {st,storage,controller,turn,requests}=hostFixture(t)
  const write=storage.set.bind(storage)
  storage.set=(k,v)=>{
    if(k.includes(':draft:') && v.includes('PENDING_SAVE')) throw Error('满')
    return write(k,v)
  }
  let count=0
  st.saveChatConditional=async()=>++count!==2
  await assert.rejects(turn('原地。',planArgs(),{verdict:'OK'}),{code:'SAVE_FAILED'})
  const {draft}=controller.exportPending()
  assert.ok(controller.recoveryStatus().memoryOnly)
  const out=await controller.retrySettlementOnly()
  assert.equal(out.commitVersion,draft.candidate.commitVersion)
  assert.equal(count,3)
  assert.equal(requests.length,2)
})

test('S1 已确认后绘制失败只影响显示',async t=>{
  const {st,store,controller,turn}=hostFixture(t)
  const find=document.querySelector
  document.querySelector=key=>{
    if (key.includes('mesid')) throw Error('模拟渲染失败')
    return find(key)
  }
  assert.ok((await turn('路旁。',planArgs(),{verdict:'OK'})).ok)
  assert.ok(st.chat[2].variables[0].remake_meta.statHash)
  assert.equal(store.loadDraft('chat'),null)
  await assert.rejects(controller.retrySettlementOnly(),{code:'NO_PENDING_DRAFT'})
})

for (const change of ['规则','依据','卡','账号','操作']) test('S1 拒绝错用原恢复草稿 '+change,async t=>{
  const {st,ctx,store,rootStore,controller,turn,requests}=hostFixture(t)
  await turn('路旁。',planArgs(),{verdict:'HARD_CONFLICT',conflicts:['暂停']})
  const {recoveryHash,...d}=store.loadDraft('chat')
  const {draftHash}=await import('./cultivation-remake/src/turn-target.mjs')
  if(change==='卡') {
    ctx.characters[0].avatar='另一张.png'
    ctx.extensionSettings.cultivationRemakePlanD.boundCharacters['另一张.png']=true
  }
  if(change==='账号')ctx.userHandle='另一个账号'
  if(change==='操作')st.chat[2].variables[0].remake_operation='另一笔'
  if(change==='规则') {
    d.rulesVersion='future'
    assert.throws(()=>createPlanDTurnSession(data,{restoredDraft:d}),/版本/)
  }
  if(change==='依据'){
    store.clearDraft('chat',d.targetFloor,d.targetSwipe,d.operationId,d.binding.candidateId)
    delete d.basis
    delete d.binding
    rootStore.saveDraft('chat',{...d,recoveryHash:draftHash(d)})
    assert.equal(controller.recoveryStatus().canRetry,false)
  } else store.saveDraft('chat',{...d,recoveryHash:draftHash(d)})
  const incompatible=change==='规则'||change==='依据'
  const code=change==='规则'?'DRAFT_VERSION':change==='操作'?'TARGET_CHANGED':'NO_PENDING_DRAFT'
  await assert.rejects(controller.retrySettlementOnly(),{code})
  if (incompatible) assert.equal(controller.exportPending().draft.operationId,d.operationId)
  if (change==='卡'||change==='账号')assert.throws(()=>controller.exportPending())
  assert.equal(requests.length,2)
  assert.equal(st.chat[2].variables[0].remake_meta,undefined)
})

test('S1 只读页可查看，开局、校录、关注、行动和原生重生成均无法写入',async t=>{
  const {st,turn,store,requests}=hostFixture(t)
  await turn('路旁。',planArgs(),{verdict:'OK'})
  // 第二页使用独立事件源。检查它不能发送模型请求或调用宿主保存。
  const bus=new EventEmitter(),idle=Promise.withResolvers(), chat=structuredClone(st.chat)
  let saves=0
  const view={...st,chat,eventSource:bus,waitForGenerationIdle:()=>idle.promise,saveChatConditional:async()=>{saves++}}
  const second=createPlanDController({st:view,getStaticData:async()=>data,recoveryStore:store,
    ownerOptions:{locks:{request:async(_key,_opts,cb)=>cb(null)}}})
  await second.syncOwner()
  assert.match(second.recoveryStatus().message,/只读/)
  const slot=chat[2].variables[0], target={chatId:'chat',slot,id:han}
  assert.ok(await second.readProfile(target))
  const blocked={code:'READ_ONLY'}
  await assert.rejects(second.setNpcFollow({...target,follow:true}),blocked)
  await assert.rejects(second.setProfile({...target,changes:{'体质.元阴':'已损'},expectedHash:slot.remake_meta.statHash}),blocked)
  await assert.rejects(second.startOpening({},'chat'),blocked)
  await assert.rejects(second.runFullTurn('下一轮。'),blocked)
  await assert.rejects(second.retrySettlementOnly(),blocked)
  bus.emit('GENERATION_STARTED','regenerate',{},false)
  chat.pop()
  bus.emit('MESSAGE_DELETED',2)
  let aborted=false
  await second.interceptGeneration([],1024,()=>{aborted=true},'regenerate')
  assert.ok(aborted)
  idle.resolve()
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(chat,st.chat)
  assert.equal(saves,0)
  assert.equal(requests.length,2)
})

for (const stage of ['规划','正文','核验']) test('S1 '+stage+'期间同父版本被校改，停止原操作',async t=>{
  const {st,turn,store,ctx,controller,requests,briefs}=hostFixture(t)
  await turn('一。',planArgs(),{verdict:'OK'})
  const slot=st.chat[2].variables[0]
  const parent=slot.remake_meta.commitVersion
  function edit() {
    slot.stat_data.人物.韩映雪.npc信息.特别关注=true
    reseal(slot)
  }
  if(stage==='正文'){
    const generate=st.Generate
    st.Generate=async(...args)=>{const result=await generate(...args);edit();return result}
  }else{
    const svc=ctx.ConnectionManagerRequestService,send=svc.sendRequest
    svc.sendRequest=async(...args)=>{
      const result=await send(...args)
      if (result.choices[0].message.tool_calls[0].function.name===(stage==='规划'?'submit_plan_handoff':'submit_settlement')) edit()
      return result
    }
  }
  await assert.rejects(turn('二。',planArgs(),{verdict:'OK'}),{code:'TARGET_CHANGED'})
  assert.equal(slot.remake_meta.commitVersion,parent)
  assert.equal(st.chat[4]?.variables?.[0]?.remake_meta,undefined)
  assert.equal(briefs.length,stage==='规划'?1:2)
  assert.equal(requests.length,stage==='核验'?4:3)
  if(stage==='核验'){
    assert.equal(store.loadDraft('chat').status,'PENDING_SAVE')
    assert.equal(st.chat[4].variables[0].remake_pending,true)
    await assert.rejects(controller.retrySettlementOnly(),{code:'TARGET_CHANGED'})
    assert.equal(requests.length,4)
  }
})

test('S1 同一候选补存前存储恢复，第二次拒写后刷新仍有完整包',async t=>{
  const {st,storage,turn,controller,requests}=hostFixture(t)
  const write=storage.set.bind(storage)
  storage.set=(k,v)=>{
    if(k.includes(':draft:') && v.includes('PENDING_SAVE')) throw Error('模拟拒写')
    return write(k,v)
  }
  let disk,count=0
  st.saveChatConditional=async()=>{
    if(++count===1)disk=structuredClone(st.chat)
    return count===1 || count===4
  }
  await assert.rejects(turn('原地。',planArgs(),{verdict:'OK'}),{code:'SAVE_FAILED'})
  storage.set=write
  await assert.rejects(controller.retrySettlementOnly(),{code:'SAVE_FAILED'})
  assert.equal(controller.recoveryStatus().memoryOnly,false)
  st.chat=disk
  const reboot=createLocalRecoveryStore({getItem:k=>storage.get(k),setItem:write,removeItem:k=>storage.delete(k)}).forScope(recoveryIdentity(SillyTavern.getContext()))
  const next=createPlanDController({st,recoveryStore:reboot})
  assert.equal(reboot.loadDraft('chat').status,'PENDING_SAVE')
  assert.ok((await next.retrySettlementOnly()).ok)
  assert.equal(count,4)
  assert.equal(requests.length,2)
})

test('S1 已发起保存才切到另一聊天，重开原聊天只确认原包',async t=>{
  const {st,ctx,turn,store,controller,requests}=hostFixture(t)
  let disk,count=0
  const other=[{mes:'新聊天'}]
  st.saveChatConditional=async()=>{
    if(++count===2){
      disk=JSON.stringify(st.chat)
      ctx.getCurrentChatId=()=>'新聊天'
      st.chat=other
      st.eventSource.emit('CHAT_CHANGED')
    }
  }
  await assert.rejects(turn('留在原楼。',planArgs(),{verdict:'OK'}),{code:'ABORTED'})
  assert.equal(store.loadDraft('chat').status,'PENDING_SAVE')
  assert.equal(controller.hasPendingDraft(),false)
  await assert.rejects(controller.retrySettlementOnly(),{code:'NO_PENDING_DRAFT'})
  assert.deepEqual(other,[{mes:'新聊天'}])
  st.chat=JSON.parse(disk)
  ctx.getCurrentChatId=()=>'chat'
  st.eventSource.emit('CHAT_CHANGED')
  assert.ok((await controller.retrySettlementOnly()).alreadyCommitted)
  assert.equal(count,2)
  assert.equal(requests.length,2)
})

test('S1 关注写盘时换聊天，提示核对原候选，不向新聊天重写',async t=>{
  const {st,ctx,star}=await rosterFixture(t)
  const original=st.chat
  let saves=0
  st.saveChatConditional=async()=>{
    saves++
    ctx.getCurrentChatId=()=>'新聊天'
    st.chat=[{mes:'新聊天'}]
    st.eventSource.emit('CHAT_CHANGED')
  }
  await assert.rejects(star(),{code:'SAVE_UNCONFIRMED'})
  assert.equal(original[2].variables[0].stat_data.人物.韩映雪.npc信息.特别关注,true)
  assert.deepEqual(st.chat,[{mes:'新聊天'}])
  assert.equal(saves,1)
})

test('S1 当前局只读核对选中快照和缺失资料，异步切聊天后不展示旧结果',async t=>{
  const {st,ctx,store,turn,requests}=hostFixture(t)
  await turn('原楼。',planArgs(),{verdict:'OK'})
  const input=JSON.stringify(st.chat)
  const gate=Promise.withResolvers()
  let loads=0,saves=0
  st.saveChatConditional=async()=>{saves++}
  const view=createPlanDController({st,recoveryStore:store,getStaticData:async()=>{
    if (++loads===1) throw Error('缺少文件')
    return gate.promise
  }})
  const rows=Object.fromEntries(await view.inspectChat())
  assert.match(rows.内容来源,/读取失败/)
  assert.match(rows.最近可核对快照,/楼 2 · 候选 1 · 修订/)
  assert.match(rows.回退范围,/1 条/)
  const reading=view.inspectChat()
  await new Promise(resolve=>setImmediate(resolve))
  ctx.getCurrentChatId=()=>'另一个聊天'
  gate.resolve(data)
  assert.equal(await reading,undefined)
  assert.equal(requests.length,2)
  assert.equal(saves,0)
  assert.equal(JSON.stringify(st.chat),input)
  assert.equal(store.loadDraft('chat'),null)
})

test('S1 核验中原草稿被外部清理，保留本页已核验包供导出，不覆盖仓库',async t=>{
  const {st,ctx,turn,controller,storage,requests}=hostFixture(t)
  const svc=ctx.ConnectionManagerRequestService,send=svc.sendRequest
  svc.sendRequest=async(...args)=>{
    const response=await send(...args)
    if (response.choices[0].message.tool_calls[0].function.name==='submit_settlement') storage.clear()
    return response
  }
  await assert.rejects(turn('原地。',planArgs(),{verdict:'OK'}),{code:'RECOVERY_CONFLICT'})
  assert.ok(controller.recoveryStatus().memoryOnly)
  assert.equal(controller.exportPending().draft.status,'PENDING_SAVE')
  await assert.rejects(controller.retrySettlementOnly(),{code:'RECOVERY_CONFLICT'})
  assert.equal(st.chat[2].variables[0].remake_pending,true)
  assert.equal(requests.length,2)
  assert.equal(storage.size,0)
})

test('S2 旧雪谷只读解码，确认下一轮后只有新楼写完整实例，导出不含其他候选和连接',async t=>{
  const {st,turn,controller}=hostFixture(t)
  const {encodeStat}=await import('./cultivation-remake/src/save-codec.mjs')
  const {readFloor}=await import('./cultivation-remake/ui/status/read.mjs')
  await turn('旧雪谷。',planArgs(),{verdict:'OK'})
  const old=st.chat[2].variables[0],m=old.remake_meta
  old.stat_data=encodeStat(old.stat_data)
  for(const k of ['saveSchema','releaseId','contentSetId','dependencyHash','requiredCapabilities','candidateId',
    'parentCandidateId','parentRevision','changes','revision','source','bindingHash','rulesVersion']) delete m[k]
  m.statHash=stateHash(old)
  const initial=JSON.stringify(old)
  assert.equal((await controller.exportPoint()).format,'legacy-valley')
  await readFloor(old,async()=>data)
  await turn('新一轮。',planArgs(),{verdict:'OK'})
  assert.equal(JSON.stringify(old),initial)
  const row=st.chat[4],v=row.variables[0]
  assert.equal(v.remake_meta.parentRevision,m.statHash)
  assert.equal(v.remake_meta.saveSchema,1)
  await readFloor(v,()=>assert.fail('完整档不需要重建预设'))
  row.swipes.push('不可混入')
  row.variables.push({stat_data:'不可混入'})
  v.thirdParty='不可混入'
  const point=await controller.exportPoint()
  assert.ok(point.verified)
  assert.deepEqual(point.chat[4].variables[0].stat_data,JSON.parse(JSON.stringify(v.stat_data)))
  assert.doesNotMatch(JSON.stringify(point),/不可混入|secret-id|localhost\/fixture/)
  assert.equal((await controller.exportPoint(controller.listPoints()[1])).chat.length,3)
})

test('S2 管理修订锁住恢复点和后继候选，改写旧楼会截断新回合',async t=>{
  const {st,controller,turn,star,slot,requests}=await rosterFixture(t)
  const before=controller.listPoints()[0],a=slot()
  await star()
  const b=slot().remake_meta
  assert.equal(b.revision,1)
  assert.equal(b.changes[0].fields[0].after.value,true)
  assert.equal(b.changes[0].previousHash,a.remake_meta.statHash)
  await assert.rejects(controller.exportPoint(before),/变化/)
  await turn('继续上山。',planArgs(),{verdict:'OK'})
  const c=slot().remake_meta
  assert.equal(c.parentCandidateId,b.candidateId)
  assert.equal(c.parentRevision,b.bindingHash)
  assert.notEqual(c.candidateId,b.candidateId)
  st.chat[2].variables[0]=a
  await assert.rejects(controller.runFullTurn('继续。'),{code:'SNAPSHOT_CHANGED'})
  assert.equal((await controller.exportPoint()).verified,false)
  assert.equal(requests.length,4)
})

test('S2 资料漂移、未知格式或必需能力均只读保全，拒绝发起规划',async t=>{
  const {st,rootStore,slot,requests,controller}=await rosterFixture(t)
  const view=createPlanDController({st,getStaticData:async()=>({...data,hanPreset:{...data.hanPreset,标记:'changed'}}),recoveryStore:rootStore})
  await assert.rejects(view.runFullTurn('继续。'),{code:'CONTENT_CHANGED'})
  assert.equal((await view.exportPoint()).issue,'CONTENT_CHANGED')
  const a=slot().remake_meta
  for (const change of [{saveSchema:923},{requiredCapabilities:['unknown']}]) {
    slot().remake_meta={...a,...change}
    await assert.rejects(controller.runFullTurn('继续。'),{code:'UNSUPPORTED_SCHEMA'})
    assert.equal(controller.recoveryStatus().readOnly,true)
    const preserved=await controller.exportPoint()
    assert.equal(preserved.issue,'UNSUPPORTED_SCHEMA')
    assert.equal(preserved.verified,false)
  }
  assert.equal(requests.length,2)
})

test('选版入口卡只决定新局，首轮按所选版写档，旧档优先且不改全局默认',async t=>{
  const {createReleases,describeRelease,planD}=await import('./cultivation-remake/src/release-context.mjs')
  const {versionedEntry}=await import('./cultivation-remake/src/entry-template.mjs')
  const changed=structuredClone(data),settings={}
  changed.npcCatalog[0].name='选版角色'
  const a=await describeRelease(data,{name:'甲'}),b=await describeRelease(changed,{name:'乙'})
  const registry=createReleases({currentGeneration:1,initial:a.releaseId,settings,entries:[
    {manifest:a,load:async()=>data,engine:planD},
    {manifest:b,load:async()=>changed,engine:planD}
  ]})
  const {ctx,controller,st,turn,begin}=openingFixture(t,1,registry)
  const card=ctx.characters[0]
  card.data=versionedEntry(b)
  assert.equal(controller.openingSource().ref,b.releaseId)
  assert.equal((await controller.controlSnapshot()).ref.releaseId,b.releaseId)
  const first=await begin()
  assert.equal(st.disk[0].variables[0].remake_meta.releaseId,b.releaseId)
  assert.ok(first.ok,first.error)
  assert.equal(st.chat.at(-1).variables[0].remake_meta.releaseId,b.releaseId)
  assert.equal(settings.newGameRelease,undefined)
  card.data=versionedEntry(a)
  assert.equal(controller.openingSource().ref.releaseId,b.releaseId)
  const second=await turn('掌柜点了点头。',planArgs([],[]),{verdict:'OK'})
  assert.ok(second.ok,second.error)
  assert.equal(st.chat.at(-1).variables[0].remake_meta.releaseId,b.releaseId)
  st.chat=[{mes:'新局'}]
  assert.equal(controller.openingSource().ref,a.releaseId)
  card.data.extensions.cultivation_remake_release='official/'+'0'.repeat(64)
  await assert.rejects(controller.openingSource().preview(),/未安装/)
  card.data.extensions.cultivation_remake_release='unknown'
  assert.throws(()=>controller.openingSource(),/标识无效/)
  assert.throws(()=>versionedEntry({...a,entryRevision:'9.0'}),/模板/)
})

test('S3 两局交替读取，开局、规划、回执和旧草稿均固定运行入口，不按新局默认顶替',async t=>{
  const {createReleases,describeRelease,planD}=await import('./cultivation-remake/src/release-context.mjs')
  const changed=structuredClone(data),calls=[]
  changed.hanLore.layers.public.manner='乙版验证做派'
  changed.hanPreset.签名覆写.物品['韩映雪/武器一'].名称='乙版霜刃'
  changed.npcCatalog[0].name='乙版名册'
  const [a,b]=await Promise.all([describeRelease(data,{name:'甲'}),describeRelease(changed,{name:'乙',engineId:'beta',rulesVersion:'test-b'})])
  let available=true
  const registry=createReleases({currentGeneration:1,initial:a.releaseId,entries:[
    {manifest:a,load:async()=>data,engine:planD},
    {manifest:b,load:async()=>{if(!available)throw Error('乙版缺包');return changed},
      engine:{...planD,createPlanDTurnSession(...args){calls.push('乙');return createPlanDTurnSession(...args)}}}
  ]})
  const {controller,st,turn,requests,queue,briefs}=hostFixture(t,registry)
  await turn('甲一。',planArgs(),{verdict:'OK'})
  const first=structuredClone(st.chat)
  await registry.choose(b.releaseId)
  assert.notEqual((await controller.openingSource().preview()).catalog[0].name,'乙版名册')
  st.chat=[{mes:'另一段初始剧情'}]
  assert.equal((await controller.openingSource().preview()).catalog[0].name,'乙版名册')
  await turn('乙一。',planArgs(),{verdict:'OK'})
  const second=structuredClone(st.chat),v=second[2].variables[0]
  assert.equal(v.remake_meta.releaseId,b.releaseId)
  assert.equal(v.stat_data.物品库['韩映雪/武器一'].名称,'乙版霜刃')
  assert.match(JSON.stringify(requests[2]),/乙版验证做派/)
  assert.match(JSON.stringify(briefs[1]),/乙版霜刃|乙版验证做派/)
  st.chat=first
  await turn('甲二。',planArgs(),{verdict:'HARD_CONFLICT',conflicts:['核对']})
  assert.equal(controller.exportPending().draft.binding.releaseId,a.releaseId)
  queue.push(['submit_settlement',{verdict:'OK'}])
  assert.ok((await controller.retrySettlementOnly()).ok)
  assert.equal(st.chat.at(-1).variables[0].remake_meta.releaseId,a.releaseId)
  assert.doesNotMatch(JSON.stringify(requests.slice(4)),/乙版/)
  assert.deepEqual(calls,['乙'])
  available=false
  registry.invalidate(b.releaseId)
  st.chat=second
  await assert.rejects(controller.runFullTurn('继续。'),/乙版缺包/)
  assert.equal((await controller.exportPoint()).verified,false)
  st.chat=first
  await turn('甲三。',planArgs(),{verdict:'OK'})
  assert.equal(st.chat.at(-1).variables[0].remake_meta.releaseId,a.releaseId)
})

async function backupFixture(t,storage={}) {
  const {createReleases,describeRelease,planD}=await import('./cultivation-remake/src/release-context.mjs')
  const a=await describeRelease(data)
  const b=await describeRelease({...data,hanLore:{...data.hanLore,标记:'乙版'}},{name:'乙版'})
  const releases=createReleases({currentGeneration:1,initial:a.releaseId,shelf:storage.shelf,entries:[
    {manifest:a,load:storage.load??(async()=>data),engine:planD},
    {manifest:b,load:async()=>({...data,hanLore:{...data.hanLore,标记:'乙版'}}),engine:planD}],
    migrations:[{from:a.releaseId,to:b.releaseId,summary:'更新未登场人物资料，已登场实例原样保留。'}]})
  const f=nativeFixture(t,releases),{ctx,st,controller,turn}=f
  let writes=0,persisted
  st.reloadCurrentChat=async()=>{st.chat=structuredClone(persisted)}
  st.replaceChatContents=rows=>{st.chat=structuredClone(rows)}
  st.saveChatConditional=async()=>{writes++;persisted=structuredClone(st.chat)}
  await turn('山林之外。',planArgs(),{verdict:'OK'})
  await f.roll('swipe',9,{text:'山林之中。'})
  await turn('继续前行。',planArgs(),{verdict:'OK'})
  const original=st.chat
  const change=async id=>{
    ctx.getCurrentChatId=()=>id
    st.chat=[{mes:'',variables:[{otherPlugin:{hello:1}}]}]
    await controller.syncOwner()
  }
  return {...f,original,change,releases,api:controller.backup,writes:()=>writes,a,b}
}

test('S4 人物志校录灵石、时地和境界后可导出、预检、导入并继续一轮',async t=>{
  const {api,controller,st,change,turn}=await backupFixture(t)
  const tail=()=>st.chat.at(-1).variables[0]
  const year=tail().stat_data.时间.年+1
  for(const fields of [{purse:125},{name:'山中客',rank:'化神前期','time.year':year,'time.weather':'薄雨'}]){
    const slot=tail()
    await controller.setFolio({chatId:'chat',slot,id:'player',expectedHash:slot.remake_meta.statHash,operation:{type:'edit',fields}})
    const info=await api.inspectFile(JSON.stringify((await api.exportChat()).file))
    assert.ok(info.verified,JSON.stringify(info))
  }
  const file=JSON.stringify((await api.exportChat()).file)
  await change('校录副本')
  await api.importCopy((await api.inspectFile(file)).token)
  assert.equal(tail().stat_data.人物.沈青舟.持有.灵石,125)
  assert.equal(tail().stat_data.时间.年,year)
  assert.ok((await turn('继续。',planArgs(),{verdict:'OK'})).ok)
})

test('S4 仅导入后重开原目标的 CHAT_CHANGED 可以继续核对，切走再切回、停止和切候选仍须中断',async t=>{
  const {api,st,ctx,change}=await backupFixture(t)
  const file=JSON.stringify((await api.exportChat()).file),reload=st.reloadCurrentChat
  for(const mode of ['同聊天','切走再切回','GENERATION_STOPPED','MESSAGE_SWIPED','读回不符']){
    await change(mode)
    const info=await api.inspectFile(file)
    assert.ok(info.canImport,JSON.stringify(info))
    st.reloadCurrentChat=async()=>{
      await reload()
      if(mode==='切走再切回'){
        ctx.getCurrentChatId=()=> '别处'
        st.eventSource.emit('CHAT_CHANGED','别处')
        ctx.getCurrentChatId=()=>mode
      }
      if(mode.includes('_'))st.eventSource.emit(mode)
      if(mode==='读回不符')st.chat[2].mes='被修改'
      st.eventSource.emit('CHAT_CHANGED',mode)
    }
    if(mode==='同聊天')assert.match(await api.importCopy(info.token),/重开核对/)
    else await assert.rejects(api.importCopy(info.token),mode==='读回不符'?/不符/:/撤销|未能确认|取消|变化/)
  }
})

for (const kind of ['chat','offline','point']) test('S4 '+kind+' 导出、异地预检、空聊天恢复、重开和下一轮',async t=>{
  const {api,change,original,controller,st,turn,requests,writes}=await backupFixture(t)
  const before=JSON.stringify(original)
  assert.match(await api.saveCurrent(),/内存读回/)
  const n=requests.length,prev=writes()
  const point=kind==='point'?await controller.exportPoint():undefined
  const result=await api.exportChat({offline:kind==='offline',point})
  assert.deepEqual(result.issues,[])
  const body=JSON.stringify(result.file)
  assert.doesNotMatch(body,/secret-id|localhost\/fixture/)
  const same=await api.inspectFile(body)
  assert.equal(same.canImport,false)
  assert.ok(same.verified,JSON.stringify(same))
  await change('副本')
  const info=await api.inspectFile(body)
  assert.ok(info.canImport,JSON.stringify(info))
  assert.equal(info.turns,2)
  assert.equal(info.candidates,kind==='point'?2:3)
  assert.equal(writes(),prev)
  await api.importCopy(info.token)
  assert.equal(writes(),prev+1)
  assert.equal(st.chat[0].variables[0].otherPlugin.hello,1)
  assert.equal(st.chat[2].swipe_id,kind==='point'?0:1)
  assert.equal(st.chat[2].mes,original[2].mes)
  assert.equal(st.chat[4].variables[0].remake_meta.candidateId,original[4].variables[0].remake_meta.candidateId)
  assert.deepEqual(st.chat[4].variables[0].stat_data,JSON.parse(JSON.stringify(original[4].variables[0].stat_data)))
  await assert.rejects(api.importCopy(info.token))
  assert.equal(requests.length,n)
  assert.ok((await turn('继续。',planArgs(),{verdict:'OK'})).ok)
  assert.equal(JSON.stringify(original),before)
})

test('S4 空聊天改变、写入失败和重开读回不符不能报成功，冷候选只保全',async t=>{
  const {api,change,original,st,writes}=await backupFixture(t)
  const file=JSON.stringify((await api.exportChat()).file)
  original[2].tt_swipe_cold=true
  assert.match((await api.exportChat()).issues.join(''),/载入/)
  delete original[2].tt_swipe_cold
  const before=JSON.stringify(original),n=writes()
  await change('空白')
  const info=await api.inspectFile(file)
  assert.ok(info.canImport,JSON.stringify(info))
  st.chat[0].variables[0].otherPlugin={changed:1}
  await assert.rejects(api.importCopy(info.token),/变化/)
  assert.equal(writes(),n)
  const another=await api.inspectFile(file)
  await change('另一局')
  await assert.rejects(api.importCopy(another.token),/失效/)
  const save=st.saveChatConditional
  st.saveChatConditional=async()=>false
  await assert.rejects(api.importCopy((await api.inspectFile(file)).token),/拒绝/)
  assert.equal(st.chat.length,1)
  st.saveChatConditional=save
  st.reloadCurrentChat=async()=>{st.chat[2].mes='损坏副本'}
  await assert.rejects(api.importCopy((await api.inspectFile(file)).token),/不符/)
  assert.equal(JSON.stringify(original),before)
})

test('S4 已由旧版恢复的异常末楼在选组前停止，不覆盖旧档或发出模型请求',async t=>{
  const {volumeFixture}=await import('./qa-backup-fixture.mjs')
  const {sample}=await volumeFixture()
  const {grantRelic,useGu}=await import('./cultivation-remake/lib/character/relics.mjs')
  const {gzipSync}=await import('node:zlib')
  const {st,controller,requests,selections,briefs}=hostFixture(t)
  let writes=0
  st.saveChatConditional=async()=>{writes++}
  const {chat}=sample(2,1,false)
  let prior
  for(const i of [2,4]){
    const slot=chat[i].variables[0],m=slot.remake_meta
    const state=slot.stat_data=structuredClone(slot.stat_data)
    grantRelic(state,'沈青舟','gu')
    if(i===2)useGu(state,'沈青舟',han)
    m.statHash=stateHash(slot)
    bindSnapshot(m,{parentRevision:prior?.bindingHash??null},m.operationId)
    prior=m
  }
  st.chat=chat
  for(const i of [0,2,4]){
    if(i){
      const slot=chat[i].variables[0]
      slot.remake_gzip=gzipSync(JSON.stringify(slot.stat_data)).toString('base64')
      delete slot.stat_data
    }
    const before=JSON.stringify(chat)
    await assert.rejects(controller.runFullTurn('我对韩映雪使用问心蛊。'),{code:'RELIC_TRANSITION'})
    assert.equal(JSON.stringify(st.chat),before)
    assert.equal(writes+requests.length+selections.length+briefs.length,0)
  }
})

// 真实宿主中已经载入的旧聊天不会再走备份预检。重签整条链，确保失败点是本世授权。
for(const [variant,before,after] of [
  ['多一楼','used','gu'],['过期缺口','used','gu'],['冷祖先','used','gu'],
  ['中途获得',null,'ring'],['中途丢失','ring',null],['中途换宝','ring','field']
])test('S4 已加载历史 · '+variant+' 在选组和校录前拒绝，未选候选隔离',async t=>{
  const {volumeFixture}=await import('./qa-backup-fixture.mjs')
  const {sample,readStat}=await volumeFixture()
  const {grantRelic,useGu}=await import('./cultivation-remake/lib/character/relics.mjs')
  const {gzipSync}=await import('node:zlib')
  const {createReleases,describeRelease,planD}=await import('./cultivation-remake/src/release-context.mjs')
  const manifest=await describeRelease(data)
  const releases=createReleases({currentGeneration:1,initial:manifest.releaseId,entries:[{manifest,engine:planD,load:async()=>data}]})
  const {st,controller,selections,briefs,requests,turn}=hostFixture(t,releases)
  let writes=0
  st.saveChatConditional=async()=>{writes++}
  const n=variant==='冷祖先'?10:4
  const rows=st.chat=JSON.parse(JSON.stringify(sample(n,2,false).chat))
  const slot=i=>rows[2*i].variables[1]
  // 未选中的候选从未获得灵宝。它们既不能掩盖异常，也不能阻止恢复完好的选择。
  const valid=structuredClone(rows)
  let prior
  for(let i=1;i<=n;i++){
    const v=slot(i),m=v.remake_meta,stat=structuredClone(await readStat(v))
    const power=i<3?before:after
    if(power)grantRelic(stat,'沈青舟',power==='used'?'gu':power)
    if(power==='used')useGu(stat,'沈青舟',han)
    m.statHash=stateHash({stat_data:stat,remake_meta:m})
    bindSnapshot(m,{parentRevision:prior?.bindingHash??null},m.operationId)
    if(variant==='过期缺口'&&i===3){
      delete v.stat_data
      v.remake_expired=true
    }else if(v.remake_gzip)v.remake_gzip=gzipSync(JSON.stringify(stat)).toString('base64')
    else v.stat_data=stat
    prior=m
  }
  await readStat(slot(2))
  const beforeWrite=JSON.stringify(rows)
  await assert.rejects(controller.runFullTurn('我停下来。'),{code:'RELIC_TRANSITION'})
  await assert.rejects(controller.setNpcFollow({chatId:'chat',slot:slot(n),id:han,follow:true}),{code:'RELIC_TRANSITION'})
  assert.equal(JSON.stringify(st.chat),beforeWrite)
  assert.equal(writes+requests.length+selections.length+briefs.length,0)
  // 保留违规末候选为未选兄弟，重新选用完好的链。若扫描了全部分支，这一步会被误拦。
  valid.at(-1).variables[0].remake_gzip='damaged-other-swipe'
  delete valid.at(-1).variables[0].stat_data
  st.chat=valid
  const sibling=JSON.stringify(valid.at(-1).variables[0])
  const result=await turn('他停了下来。',planArgs(),{verdict:'OK'})
  assert.ok(result.ok,result.error)
  assert.equal(JSON.stringify(st.chat[2*n].variables[0]),sibling)
  assert.equal(st.chat.at(-1).variables[0].remake_meta.parentCandidateId,valid[2*n].variables[1].remake_meta.candidateId)
})

test('S4 选组期间旧楼灵宝原地变化，规划工具和正文不再运行',async t=>{
  const {grantRelic}=await import('./cultivation-remake/lib/character/relics.mjs')
  const {st,ctx,turn,selections,requests,briefs}=hostFixture(t)
  for(let i=0;i<4;i++)assert.ok((await turn('山谷无声。',planArgs(),{verdict:'OK'})).ok)
  const service=ctx.ConnectionManagerRequestService,send=service.sendRequest
  let writes=0
  st.saveChatConditional=async()=>{writes++}
  service.sendRequest=async(...args)=>{
    const res=await send(...args)
    grantRelic(st.chat[2].variables[0].stat_data,'沈青舟','ring')
    return res
  }
  const counts=[selections.length+1,requests.length,briefs.length]
  await assert.rejects(turn('他停下脚步。',planArgs(),{verdict:'OK'}),{code:'TARGET_CHANGED'})
  assert.deepEqual([selections.length,requests.length,briefs.length],counts)
  assert.equal(writes,0)
  assert.equal(st.chat.length,9)
})

test('S4 断线后补存也核对远祖，旧楼原地损坏时保留草稿，修复后只补存一次',async t=>{
  const {grantRelic}=await import('./cultivation-remake/lib/character/relics.mjs')
  const {st,controller,turn,requests,store}=hostFixture(t)
  for(let i=0;i<4;i++)assert.ok((await turn('雪落无声。',planArgs(),{verdict:'OK'})).ok)
  let writes=0
  st.saveChatConditional=async()=>++writes!==2
  await assert.rejects(turn('山风吹过。',planArgs(),{verdict:'OK'}),{code:'SAVE_FAILED'})
  const draft=structuredClone(store.loadDraft('chat')),count=requests.length
  assert.equal(draft.status,'PENDING_SAVE')
  const old=st.chat[2].variables[0].stat_data
  grantRelic(old,'沈青舟','ring')
  const before=JSON.stringify(st.chat)
  await assert.rejects(controller.retrySettlementOnly(),{code:'TARGET_CHANGED'})
  assert.equal(JSON.stringify(st.chat),before)
  assert.equal(writes,2)
  assert.deepEqual(store.loadDraft('chat'),draft)
  delete old.天地灵宝
  assert.ok((await controller.retrySettlementOnly()).ok)
  assert.equal(writes,3)
  assert.equal(requests.length,count)
  assert.equal(st.chat.at(-1).variables[0].remake_meta.operationId,draft.operationId)
})

test('S4 正常提交及断线补存都不能从无灵宝的父楼获得灵宝',async t=>{
  const {createReleases,describeRelease,planD}=await import('./cultivation-remake/src/release-context.mjs')
  const {grantRelic}=await import('./cultivation-remake/lib/character/relics.mjs')
  const manifest=await describeRelease(data)
  let inject=false
  const engine={...planD,createPlanDTurnSession(...args){
    const s=planD.createPlanDTurnSession(...args)
    return {...s,getCommitCandidate(){
      const candidate=structuredClone(s.getCommitCandidate())
      if(inject)grantRelic(candidate.finalSave,'沈青舟','field')
      return candidate
    }}
  }}
  const releases=createReleases({currentGeneration:1,initial:manifest.releaseId,entries:[{manifest,engine,load:async()=>data}]})
  const {turn,controller,st,requests}=hostFixture(t,releases)
  let disk
  st.saveChatConditional=async()=>{disk=JSON.stringify(st.chat)}
  assert.ok((await turn('山谷无声。',planArgs(),{verdict:'OK'})).ok)
  const previous=JSON.stringify(st.chat[2])
  inject=true
  const mismatch={code:'RELIC_TRANSITION'}
  await assert.rejects(turn('山风吹过。',planArgs(),{verdict:'OK'}),mismatch)
  const count=requests.length
  await assert.rejects(controller.retrySettlementOnly(),mismatch)
  assert.equal(requests.length,count)
  assert.equal(JSON.stringify(st.chat[2]),previous)
  assert.equal(st.chat[4].variables[0].remake_meta,undefined)
  assert.equal(st.chat[4].variables[0].stat_data,undefined)
  assert.ok(!disk.includes('天地灵宝'))
})

test('S4 迁移只在指定副本尾楼生效，下一轮换版，旧回执与库存不改，重复导入不发奖',async t=>{
  const {api,change,original,st,turn,a,b}=await backupFixture(t)
  const file=JSON.stringify((await api.exportChat()).file)
  const last=original.at(-1).variables[0],prior=JSON.stringify(last)
  await change('乙版副本')
  const check=await api.inspectFile(file)
  assert.equal(check.upgrades[0].id,b.releaseId)
  await api.importCopy(check.token,b.releaseId)
  const slot=st.chat.at(-1).variables[0]
  assert.equal(slot.remake_meta.releaseId,a.releaseId)
  assert.equal(slot.remake_meta.nextRelease.releaseId,b.releaseId)
  assert.equal(slot.remake_meta.statHash,last.remake_meta.statHash)
  assert.equal(slot.remake_meta.revision,last.remake_meta.revision+1)
  assert.equal(JSON.stringify(last),prior)
  const migrated=JSON.stringify((await api.exportChat()).file)
  await change('重新导入')
  const again=await api.inspectFile(migrated)
  assert.ok(again.canImport,JSON.stringify(again))
  assert.deepEqual(again.upgrades,[])
  await api.importCopy(again.token)
  assert.equal(st.chat.at(-1).variables[0].remake_meta.statHash,last.remake_meta.statHash)
  assert.ok((await turn('改版后。',planArgs(),{verdict:'OK'})).ok)
  assert.equal(st.chat.at(-1).variables[0].remake_meta.releaseId,b.releaseId)
  const mixed=JSON.stringify((await api.exportChat()).file)
  await change('混合历史')
  const ok=await api.inspectFile(mixed)
  assert.ok(ok.canImport,JSON.stringify(ok))
})

test('S4 不把待核验内容、第三方变量或连接写进文件，恢复点排除其他候选',async t=>{
  const {api,st,turn,controller}=await backupFixture(t)
  st.chat[2].variables[0].pluginSecret='私密连接档案'
  await turn('不可混入正文。',planArgs(),{verdict:'HARD_CONFLICT',conflicts:['等待']})
  const result=await api.exportChat()
  assert.match(result.issues.join(''),/第三方/)
  assert.match(result.issues.join(''),/未确认/)
  assert.doesNotMatch(JSON.stringify(result.file),/不可混入正文|私密连接档案|secret-id/)
  assert.equal((await api.inspectFile(JSON.stringify(result.file))).canImport,false)
  assert.equal(controller.exportPending().draft.cleanProse,'不可混入正文。')
  assert.equal((await controller.exportPoint()).selected.floor,4)
})

test('S4 缺件时离线资料仅预检，确认恢复后才补回原版，不能从普通文件凭空重建',async t=>{
  let missing=false,local,kept=0
  const storage={load:async()=>{if(missing)throw Error('缺包');return data},shelf:{list:async()=>[],
    keep:async(m,d)=>{kept++;local=structuredClone(d)},load:async()=>{if(!local)throw Error('无缓存');return structuredClone(local)}}}
  const {api,change,releases,a,turn}=await backupFixture(t,storage)
  const offline=JSON.stringify((await api.exportChat({offline:true})).file)
  const basic=JSON.stringify((await api.exportChat()).file)
  missing=true
  local=null
  releases.invalidate(a.releaseId)
  const n=kept
  await change('离线补件')
  assert.equal((await api.inspectFile(basic)).canImport,false)
  const plan=await api.inspectFile(offline)
  assert.equal(plan.canImport,true,JSON.stringify(plan))
  assert.equal(kept,n)
  await api.importCopy(plan.token)
  assert.equal(kept,n+1)
  assert.ok((await turn('恢复后。',planArgs(),{verdict:'OK'})).ok)
})
test('山河人物志校录只写当前候选，拒绝过期表单，写盘失败恢复原候选并能重试',async t=>{
  const {st,controller,slot,requests}=await rosterFixture(t)
  const msg=st.chat.at(-1),source=slot(),count=requests.length
  msg.swipes.push(msg.mes)
  msg.variables.push(structuredClone(source))
  msg.swipe_id=1
  slot().remake_meta.swipe=1
  const untouched=structuredClone(st.chat)
  const args=(fields,id='player')=>({chatId:'chat',slot:slot(),id,expectedHash:slot().remake_meta.statHash,operation:{type:'edit',fields}})
  const first=args({name:'新称呼','time.weather':'晴','bag.0.3':'随身说明'})
  st.saveChatConditional=async()=>false
  await assert.rejects(controller.setFolio(first),/未能保存/)
  assert.deepEqual(st.chat,untouched)
  st.saveChatConditional=async()=>{st.disk=JSON.parse(JSON.stringify(st.chat))}
  await controller.setFolio(first)
  assert.equal(slot().stat_data.人物.沈青舟.本局校录.称呼,'新称呼')
  assert.equal(slot().stat_data.天气,'晴')
  assert.equal(slot().remake_meta.statHash,stateHash(slot()))
  assert.deepEqual(st.chat.slice(0,-1),untouched.slice(0,-1))
  assert.deepEqual(msg.variables[0],untouched.at(-1).variables[0])
  assert.deepEqual(slot().stat_data.物品库,source.stat_data.物品库)
  assert.deepEqual(slot().stat_data.功法库,source.stat_data.功法库)
  assert.equal(slot().remake_meta.commitVersion,source.remake_meta.commitVersion)
  await assert.rejects(controller.setFolio(first),/候选/)
  await assert.rejects(controller.setFolio({...args({name:'旧表单'}),expectedHash:first.expectedHash}),/存档已更新/)
  await controller.setFolio(args({favor:23},han))
  assert.equal(slot().stat_data.人物.韩映雪.npc信息.好感度,23)
  assert.equal(requests.length,count)
})

test('异地未送达的传闻不扩散秘密，拒绝新增和追加知情者',()=>{
  const previousStat=session().exportRecoveryDraft().stagedSave
  previousStat.presentNpcIds=[han]
  const s=session([ev()],{previousStat,maxSettlementAttempts:5})
  prepare(s)
  const quote='韩映雪把密信的位置告诉了你。'
  s.buildSettlementUserMessage(quote)
  for(const memoryOps of [{addEvents:[{type:'秘密',knownBy:[enemy],participants:[han],summary:secret,keywords:['密信'],quote}]},
    {updateEvents:[{id:'e',addKnownBy:[enemy],quote}]}]){
    const result=settle(s,memoryOps)
    assert.equal(result.accepted,false)
    assert.match(JSON.stringify(result.errors),/异地/)
  }
  assert.ok(settle(s,{updateEvents:[{id:'e',addKnownBy:['player'],quote}]}).accepted)
})

test('控制台世界书锁版本和候选，预演与真实回合沿用个人设定，原件及历史不动',async t=>{
  const {controller,slot,turn,requests,briefs,st}=await rosterFixture(t)
  const {personalBook}=await import('./cultivation-remake/src/control-data.mjs')
  const first=await controller.controlSnapshot()
  assert.ok(!first.readOnly)
  const book=personalBook(first.ref,'雪中记')
  book.entries=[{id:'base-rule-0',kind:'global',name:'凡界与三陆',fields:{常驻正文:'梅林地处东岸，风雪不息。'}}]
  const old=slot()
  await controller.changeControl({...first,operation:{type:'book',book}})
  assert.notEqual(old,slot())
  assert.equal(old.stat_data.人物.沈青舟.本局管理,undefined)
  await assert.rejects(controller.changeControl({...first,operation:{type:'book',book:null}}))
  const current=await controller.controlSnapshot()
  assert.ok(current.preview('沿溪而上。').worldRules.startsWith(book.entries[0].fields.常驻正文))
  await assert.rejects(controller.changeControl({...current,operation:{type:'book',book:{...book,version:'错版'}}}))
  assert.ok((await turn('你沿溪而上。',planArgs(),{verdict:'OK'})).ok)
  assert.ok(JSON.stringify(requests.at(-2)).includes('梅林地处东岸'))
  assert.match(briefs.at(-1),/梅林地处东岸/)
  assert.ok(controller.traceFor(slot())?.brief.includes('梅林地处东岸'))
  assert.equal(controller.getDiagnostics()[0].floor,st.chat.length-1)
})
test('控制台只改当前分支确认的记忆文字，不重放知情或改原文，保存失败可重试',async t=>{
  const {controller,turn,st}=hostFixture(t)
  const {memoryRows}=await import('./cultivation-remake/src/control-data.mjs')
  const entry={type:'见闻',participants:['player',han],knownBy:['player'],summary:'山中留下了青色的脚印。',keywords:['山中']}
  assert.ok((await turn('你看到青色的脚印。',planArgs(),{verdict:'OK',memoryOps:{addEvents:[entry]}})).ok)
  const before=await controller.controlSnapshot(),[row]=memoryRows(before.archive)
  const operation={type:'memory',id:row.id,source:row.source,value:{title:'山间脚印',summary:'溪边留下了蓝绿色的脚印。',keywords:['溪边']}}
  const prior=st.saveChatConditional
  st.saveChatConditional=async()=>false
  await assert.rejects(controller.changeControl({...before,operation}))
  assert.equal((await controller.controlSnapshot()).slot,before.slot)
  st.saveChatConditional=prior
  await controller.changeControl({...before,operation})
  const after=await controller.controlSnapshot()
  assert.equal(after.archive.events[0].summary,entry.summary)
  const actual=after.preview('脚印').mem.archive.events[0]
  assert.deepEqual(actual.knownBy,entry.knownBy)
  assert.equal(actual.summary,operation.value.summary)
  await assert.rejects(controller.changeControl({...after,operation}))
  await controller.changeControl({...after,operation:{...operation,before:after.controls.memory[row.id],reset:true}})
  assert.equal((await controller.controlSnapshot()).preview('雪').mem.archive.events[0].summary,entry.summary)
})

// B02/B10 沿用正式宿主的候选、控制台、规划、正文和核验，只替换外部模型与磁盘。
const personalEvent={type:'见闻',participants:['player',han],knownBy:['player'],summary:'冰湖下藏着一只旧灯。',keywords:['冰湖']}
const revisedEvent={title:'遗灯',summary:'冰湖下藏着一盏紫铜灯。',keywords:['冰湖','紫铜灯']}
const witness=event=>({verdict:'OK',memoryOps:{addEvents:[event]}})
async function reviseLighting(controller) {
  const {memoryRows}=await import('./cultivation-remake/src/control-data.mjs')
  const a=await controller.controlSnapshot()
  const row=memoryRows(a.archive).find(r=>r.original.summary===personalEvent.summary)
  assert.ok(row)
  await controller.changeControl({...a,operation:{type:'memory',id:row.id,source:row.source,value:revisedEvent}})
  return controller.controlSnapshot()
}
async function stampBook(controller,changes) {
  const {personalBook,officialRows}=await import('./cultivation-remake/src/control-data.mjs')
  const a=await controller.controlSnapshot(),book=personalBook(a.ref,'冰湖记')
  const rows=officialRows(a.data)
  book.entries=Object.entries(changes).map(([id,patch])=>{
    const {name,fields,kind}=rows.find(r=>r.id===id)
    return {name,id,kind,fields:{...fields,...patch}}
  })
  await controller.changeControl({...a,operation:{type:'book',book}})
  return controller.controlSnapshot()
}
test('扩测 B02 两候选交替登场、重生成及删回，世界书、地志与知情记忆均按所在分支读取',async t=>{
  const {st,controller,turn,roll,scriptedTurn,select,removeFrom,requests,briefs}=nativeFixture(t)
  const npc=data.npcCatalog.find(n=>n.name==='谢衡山')
  const {id,name,homeNodeId}=npc
  const ice='湖上只有旧灯的倒影。'
  assert.ok((await turn(ice,planArgs(),witness(personalEvent))).ok)
  await roll('swipe',7,{text:'湖上只余月影。',settlement:witness(personalEvent)})
  const floor=st.chat.at(-1),both=structuredClone(floor.swipes),untouched=structuredClone(floor.variables[1])
  select(0)
  const before=await controller.controlSnapshot()
  const hanBefore=structuredClone(before.save.人物.韩映雪)
  const placeBefore=before.save.地点.节点
  assert.equal(placeBefore,homeNodeId)
  await stampBook(controller,{
    [homeNodeId]:{简述:'古渡口旁有三重石桥。'},
    [han]:{相貌:'存量不应改成七彩眉'},
    [id]:{身份:'铸剑阁守炉长老',相貌:'眉间一粒青玉痣'}
  })
  const a=await reviseLighting(controller)
  assert.deepEqual(a.save.人物.韩映雪,hanBefore)
  assert.equal(a.archive.events[0].summary,personalEvent.summary)
  const base=structuredClone(floor.variables[0])
  for (const choice of [1,0,1]) {
    select(choice)
    const custom=choice===0
    const view=await controller.controlSnapshot()
    const event=view.archive.events[0],expected=custom?revisedEvent.summary:personalEvent.summary
    const preview=view.preview('冰湖与谢衡山')
    assert.deepEqual(preview.mem.archive.events[0].knownBy,['player'])
    assert.equal(preview.mem.archive.events[0].summary,expected)
    assert.equal(view.save.人物[name],undefined)
    assert.equal(!!view.controls.book,custom)
    assert.equal(preview.buildPlanningUserMessage().includes('三重石桥'),custom)
    const plan=planArgs([{id:event.id,mode:'summary',audience:['player',han]}],[id,han])
    plan.refs.characters[0].fields=['appearance']
    const quote='谢衡山走上前来'
    const result=await scriptedTurn('我想起冰湖的旧事，再看向谢衡山。',quote+'。',
      ['prepare_character',{id}],['submit_plan_handoff',plan],
      ['submit_settlement',{verdict:'OK',appearanceReviews:[{id,quote}]}])
    assert.ok(result.ok,result.error||result.status)
    const planning=JSON.stringify(requests.at(-2)),brief=briefs.at(-1)
    for(const text of [planning,brief]){
      for (const term of ['三重石桥','铸剑阁守炉长老','青玉痣']) assert.equal(text.includes(term),custom,term)
      assert.doesNotMatch(text,/七彩眉/)
    }
    assert.ok(brief.includes(expected))
    assert.match(brief,/仅限主角调用/)
    const spawned=(await controller.controlSnapshot()).save.人物[name]
    assert.equal(spawned.人物ID,id)
    assert.equal(spawned.npc信息.外貌.includes('青玉痣'),custom)
    assert.deepEqual(readMemoryBranch(st.chat).archive.events[0].knownBy,['player'])
    if (custom) {
      const edited=await stampBook(controller,{[id]:{相貌:'新写的金色眉毛'}})
      const existing=edited.preview('再遇谢衡山').execPlannerTool('prepare_character',{id}).result
      assert.equal(existing.已登场,true)
      assert.equal(existing.外貌,spawned.npc信息.外貌)
      await roll('swipe',8)
      assert.equal((await controller.controlSnapshot()).save.人物[name],undefined)
      select(0)
      assert.equal((await controller.controlSnapshot()).save.人物[name].npc信息.外貌,spawned.npc信息.外貌)
    }
    removeFrom(3)
    assert.deepEqual(floor.variables[1],untouched)
    assert.deepEqual(floor.variables[0],base)
    assert.deepEqual(floor.swipes,both)
  }
})

const chapterFixture={title:'冰上照影',summary:'冰灯再燃，旧渡重开。',keywords:['冰灯']}
const afterBackground=()=>new Promise(resolve=>setImmediate(resolve))
test('扩测 B02 非零候选的分支点恢复后，已成章的修订与原摘要仍可分别检索',async t=>{
  const {api,controller,st,change,turn,requests,briefs}=await backupFixture(t)
  assert.equal(st.chat[2].swipe_id,1)
  const made=await turn('归渡。'.repeat(4000),planArgs(),witness(personalEvent),
    ['submit_chronicle',{chapter:chapterFixture}])
  assert.ok(made.ok)
  await afterBackground()
  const {memoryRows}=await import('./cultivation-remake/src/control-data.mjs')
  const a=await reviseLighting(controller)
  const row=memoryRows(a.archive).find(r=>r.kind==='chapters')
  assert.ok(row)
  const revised={...chapterFixture,summary:'三盏紫铜灯照亮渡口。'}
  await controller.changeControl({...a,operation:{type:'memory',id:row.id,source:row.source,value:revised}})
  const source=await controller.controlSnapshot(),original=st.chat,unchanged=JSON.stringify(original)
  assert.equal(source.preview('冰灯').mem.archive.chapters[0].summary,revised.summary)
  const file=JSON.stringify((await api.exportChat({point:await controller.exportPoint()})).file)
  await change('再赴冰湖')
  const check=await api.inspectFile(file)
  assert.ok(check.canImport,JSON.stringify(check.issues))
  await api.importCopy(check.token)
  const restored=await controller.controlSnapshot()
  assert.equal(restored.archive.chapters.length,1)
  assert.deepEqual(restored.archive,JSON.parse(JSON.stringify(source.archive)))
  const preview=restored.preview('冰灯').mem.archive
  assert.equal(preview.events[0].summary,revisedEvent.summary)
  assert.equal(preview.chapters[0].summary,revised.summary)
  const follow=await turn('你点亮紫铜灯。',planArgs([{id:preview.events[0].id,mode:'summary',audience:['player']}]),{verdict:'OK'})
  assert.ok(follow.ok)
  assert.ok(JSON.stringify(requests.at(-2)).includes(revised.summary))
  assert.ok(briefs.at(-1).includes(revisedEvent.summary))
  assert.ok(!briefs.at(-1).includes(revised.summary))
  assert.equal(requests.filter(([name])=>name==='submit_chronicle').length,1)
  assert.equal(JSON.stringify(original),unchanged)
})

for (const change of ['改名','记忆','切候选','解绑','切聊天']) test('扩测 B04 成章请求返回前'+change+'，不覆盖前台修改或其他分支',async t=>{
  const {st,ctx,controller,roll,turn,requests,emit}=nativeFixture(t)
  const gate=Promise.withResolvers()
  t.after(()=>gate.resolve())
  let writes=0,disk
  st.saveChatConditional=async()=>{writes++;disk=JSON.stringify(st.chat)}
  assert.ok((await turn('冰'.repeat(12000),planArgs(),witness(personalEvent),['submit_chronicle',{chapter:chapterFixture},gate])).ok)
  assert.equal(requests.at(-1)[0],'submit_chronicle')
  const source=await controller.controlSnapshot()
  assert.equal(source.archive.chapters.length,0)
  if(change==='改名')await controller.setFolio({...source,id:'player',expectedHash:source.hash,operation:{type:'edit',fields:{name:'过客'}}})
  if(change==='记忆')await reviseLighting(controller)
  if(change==='切候选')await roll('swipe',5,{text:'你沿冰面向北而去。'})
  if(change==='解绑'){
    ctx.extensionSettings.cultivationRemakePlanD.boundCharacters.雪谷=false
    await controller.syncOwner()
  }
  if(change==='切聊天'){
    ctx.getCurrentChatId=()=>'另一局'
    st.chat=[{mes:'独立聊天'}]
    emit('CHAT_CHANGED')
  }
  const previousWrites=writes,previousJson=JSON.stringify(st.chat)
  gate.resolve()
  await afterBackground()
  assert.equal(requests.filter(([name])=>name==='submit_chronicle').length,1)
  if(change==='改名'||change==='记忆'){
    assert.equal(writes,previousWrites+1)
    assert.equal(disk,JSON.stringify(st.chat))
    st.chat=JSON.parse(disk)
    const now=await controller.controlSnapshot()
    assert.equal(now.archive.chapters[0].summary,chapterFixture.summary)
    assert.equal(now.hash,stateHash(now.slot))
    if(change==='改名')assert.equal(now.save.人物[now.name].本局校录.称呼,'过客')
    else assert.equal(now.preview('冰湖').mem.archive.events[0].summary,revisedEvent.summary)
  }else{
    assert.equal(source.slot.remake_meta.chronicle,undefined)
    assert.equal(writes,previousWrites)
    assert.equal(JSON.stringify(st.chat),previousJson)
  }
})

test('试玩 · 两路配置仅预检，正文未连不发规划，补存不依赖正文模型',async t=>{
  const {ctx,st,rootStore}=hostFixture(t)
  ctx.onlineStatus='no_connection'
  let requests=0
  ctx.ConnectionManagerRequestService.sendRequest=async()=>{requests++;throw Error('不应发送')}
  const controller=createPlanDController({st,getStaticData:async()=>data,recoveryStore:rootStore,checkConnections})
  await assert.rejects(controller.runFullTurn('我出门。'),{code:'STORY_CONNECTION'})
  assert.match(controller.turnStatus().text,/正文模型/)
  assert.equal(requests,0)
  assert.equal(st.chat.length,1)
  ctx.onlineStatus='online'
  ctx.extensionSettings.connectionManager.selectedProfile='test'
  assert.throws(()=>checkConnections(ctx,ctx.extensionSettings.cultivationRemakePlanD),
    {code:'STORY_CONNECTION',message:/正文模型.*切换模型或密钥/})
  assert.doesNotThrow(()=>checkConnections(ctx,ctx.extensionSettings.cultivationRemakePlanD,'settle'))
})

test('试玩 · 规划取消，迟到的请求不得开始正文，切聊天清空旧提示',async t=>{
  const {ctx,st,turn,controller,briefs}=hostFixture(t)
  const gate=Promise.withResolvers(),started=Promise.withResolvers()
  ctx.ConnectionManagerRequestService.sendRequest=()=>{started.resolve();return gate.promise}
  const run=turn('迟到的回复。',planArgs(),{verdict:'OK'})
  await started.promise
  assert.equal(controller.turnStatus().running,true)
  controller.cancel()
  gate.resolve({})
  await assert.rejects(run,{code:'ABORTED'})
  assert.equal(controller.turnStatus().cancelled,true)
  assert.equal(controller.turnStatus().retry,undefined)
  assert.equal(briefs.length,0)
  ctx.getCurrentChatId=()=>'另一个聊天'
  st.eventSource.emit('CHAT_CHANGED')
  assert.deepEqual(controller.turnStatus(),{})
})

test('试玩 · 正文残缺或玩家行动已变，不提供伪续写',async t=>{
  const {controller,turn,st,emit}=nativeFixture(t)
  st.Generate=async()=>{
    const mes='未完成的半句话'
    const order='我停下来。'
    emit('CHAT_COMPLETION_SETTINGS_READY',{chat_completion_source:'openai',model:'writer',messages:[{role:'user',content:order}]})
    st.chat.push({mes:order,is_user:true},{mes,swipes:[mes],swipe_id:0})
    emit('MESSAGE_RECEIVED',2,'normal')
    return mes
  }
  await assert.rejects(turn('残文。',planArgs(),{verdict:'OK'}),{code:'STORY_INCOMPLETE'})
  const state=controller.turnStatus()
  assert.equal(state.phase,'write')
  assert.match(state.text,/结束标记/)
  assert.equal(state.retry,undefined)
  emit('MESSAGE_EDITED',1)
  assert.deepEqual(controller.turnStatus(),{})
})

test('药铺 · 普通人物误报精选、对白和重复到场，三次提交内按回执纠正并保留普通事件',async t=>{
  const {st,controller,briefs,scriptedTurn,requests}=nativeFixture(t)
  const spoken='我是卢七，这是我弟弟周六。',lines=['卢七扶住门框。','被搀着的周六点了点头。']
  const prose='“'+spoken+'”\n'+lines.join('\n')
  let ids
  const propose=step=>{
    const appearanceReviews=ids.map((id,i)=>({id,quote:step===3?lines[i]:spoken}))
    const people=['player',...ids]
    const event={type:'见闻',participants:people,knownBy:people,summary:'两名来者一同来到药铺求医。',keywords:['来人'],quote:lines[0]}
    const memoryOps={addEvents:[event]}
    if(step===1)memoryOps.milestones=ids.map(npcId=>({npcId,newEvent:1}))
    return {verdict:'OK',appearanceReviews,memoryOps,
      ...(step<3&&{presenceReviews:ids.map((id,i)=>({id,status:'在场',quote:lines[i]}))})}
  }
  const last=messages=>JSON.parse(messages.filter(m=>m.role==='tool').at(-1).content)
  const result=await scriptedTurn('我站在门边。',prose,
    ['prepare_character',{create:{姓名:'卢七',L:1}}],['prepare_character',{create:{姓名:'周六',L:1}}],
    ['submit_plan_handoff',messages=>{
      ids=messages.filter(m=>m.role==='tool').map(m=>JSON.parse(m.content)?.result?.id).filter(Boolean)
      assert.equal(ids.length,2)
      return planArgs([],ids)
    }],
    ['submit_settlement',()=>propose(1)],
    ['submit_settlement',messages=>{
      assert.match(last(messages).error,/memoryOps\.milestones.*0 项/)
      return propose(2)
    }],
    ['submit_settlement',messages=>{
      const {hint}=last(messages)
      assert.ok(lines.every(line=>hint.includes(line)))
      assert.match(hint,/presenceReviews\[0\].*presenceReviews\[1\]/)
      return propose(3)
    }])
  assert.ok(result.ok,result.status)
  assert.equal(briefs.length,1)
  assert.equal(requests.filter(([name])=>name==='submit_settlement').length,3)
  st.chat=structuredClone(st.chat)
  const snapshot=st.chat[2].variables[0]
  assert.equal(snapshot.stat_data.人物.卢七.人物ID,ids[0])
  assert.equal(snapshot.stat_data.人物.周六.人物ID,ids[1])
  assert.equal(snapshot.remake_meta.floor,2)
  assert.ok(!snapshot.remake_pending)
  assert.deepEqual(readMemoryBranch(st.chat).archive.events.at(-1).knownBy,['player',...ids])
  assert.equal(controller.hasPendingDraft(),false)
})

test('试玩 · 结算原因只显示本地分类，旧草稿与陌生错误内容不会进入提示',async()=>{
  const {phaseNote,settlementNote}=await import('./cultivation-remake/src/turn-progress.mjs')
  const privateText='测试未公开资料'
  const note=(path,reason=privateText)=>phaseNote('settle',{status:'PAUSED_VALIDATION_FAILED',errors:[{path,reason}]})
  assert.match(note('appearanceReviews','补录'+privateText),/补录字段/)
  assert.match(note('presenceReviews'),/进出场/)
  assert.match(note('memoryOps.addEvents[0].quote'),/事件原话/)
  assert.match(note('memoryOps.addEvents[1].knownBy'),/有效人物/)
  assert.match(note('memoryOps.milestones'),/精选经历/)
  assert.match(phaseNote('settle',{status:'PAUSED_VALIDATION_FAILED',errors:['submit_settlement.memoryOps.milestones 最多允许 0 项']}),/精选经历/)
  assert.match(note('npcUpdates[0]'),/人物档案/)
  assert.match(note('location'),/地点/)
  assert.match(phaseNote('settle',{status:'PAUSED_VALIDATION_FAILED',errors:[privateText]}),/参数格式/)
  for(const input of [privateText,'constructor','__proto__','终止工具 submit_settlement 连续 3 次未通过校验']){
    assert.equal(note(input),settlementNote('rules'))
    assert.equal(settlementNote(input),settlementNote('rules'))
    assert.ok(!settlementNote(input).includes(input))
  }
})

test('试玩 · 初见引文三次被退回时显示本地原因，重开原候选后只重试结算',async t=>{
  const {st,controller,turn,store,requests,queue,scriptedTurn,briefs}=nativeFixture(t)
  assert.ok((await turn('山路无声。',planArgs(),{verdict:'OK'})).ok)
  const {id}=data.npcCatalog.find(n=>n.name==='谢衡山')
  const plan=planArgs([],[han,id])
  const quote='谢衡山踏进门内。',spoken='我是谢衡山。',prose='“'+spoken+'”'+quote
  const wrong=['submit_settlement',{verdict:'OK',appearanceReviews:[{id,quote:spoken}]}]
  const result=await scriptedTurn('我停下脚步。',prose,['prepare_character',{id}],['submit_plan_handoff',plan],wrong,wrong,wrong)
  assert.equal(result.status,'PAUSED_VALIDATION_FAILED')
  assert.equal(result.settleOutcome.terminalAttempts,3)
  const slot=()=>st.chat.at(-1).variables[0]
  assert.ok(slot().remake_pending)
  assert.equal(slot().remake_meta,undefined)
  assert.equal(store.loadDraft('chat',4,0).lastError,'evidence')
  assert.match(controller.turnStatus().text,/初见引文/)
  const diagnostic=controller.getDiagnostics()[0]
  assert.match(diagnostic.summary,/初见引文/)
  assert.doesNotMatch(JSON.stringify(diagnostic),/谢衡山/)
  assert.equal(diagnostic.counts.settle,3)
  assert.equal(diagnostic.floor,4)
  assert.equal(diagnostic.swipe,0)
  const count=requests.length,writes=briefs.length
  st.chat=structuredClone(st.chat)
  const recovery=controller.recoveryStatus()
  assert.match(recovery.message,/初见引文/)
  queue.push(['submit_settlement',{verdict:'OK',appearanceReviews:[{id,quote}]}])
  assert.ok((await controller.turnStatus(recovery).retry()).ok)
  assert.deepEqual(requests.slice(count).map(r=>r[0]),['submit_settlement'])
  assert.equal(briefs.length,writes)
  assert.equal(st.chat.at(-1).mes,prose)
  assert.equal(slot().stat_data.人物.谢衡山.人物ID,id)
  assert.equal(slot().remake_meta.floor,4)
  assert.equal(slot().remake_meta.swipe,0)
  assert.equal(store.loadDraft('chat',4,0),null)
})

test('试玩 · 开局已存，未选 Agent 能从原行动重试规划，连点不追加设定',async t=>{
  const {ctx,begin,controller,st,requests}=openingFixture(t)
  const cfg=ctx.extensionSettings.cultivationRemakePlanD
  cfg.profileId=''
  assert.equal((await begin()).error.code,'ROUTE_NOT_SELECTED')
  const state=controller.turnStatus(controller.recoveryStatus())
  assert.equal(state.phase,'plan')
  assert.match(state.text,/Agent 模型/)
  assert.equal(st.disk.length,2)
  assert.equal(requests.length,0)
  cfg.profileId='test'
  const first=state.retry()
  assert.equal(await state.retry(),undefined)
  assert.ok((await first).ok)
  assert.equal(st.disk.filter(m=>m.is_user).length,1)
  assert.equal(controller.turnStatus().failed,false)
  assert.equal(await state.retry(),undefined)
  assert.deepEqual(requests.map(r=>r[0]),['submit_plan_handoff','submit_settlement'])
})

for(const sent of [false,true])test('试玩 · 沿用已受理规划重试正文，原行动已发送='+sent,async t=>{
  const {st,controller,turn,requests,queue,emit}=nativeFixture(t)
  assert.ok((await turn('你看见渡口。',planArgs(),{verdict:'OK'})).ok)
  const before=structuredClone(st.chat[2].variables[0].stat_data)
  const order='我停下来。',prose='你花十枚灵石买下旧灯。<panel id="1"/>'
  const generate=st.Generate
  let injected
  st.Generate=async()=>{
    const payload={chat_completion_source:'openai',model:'writer',messages:[{role:'user',content:order}]}
    emit('CHAT_COMPLETION_SETTINGS_READY',payload)
    injected=payload.messages[0].content
    if(sent)st.chat.push({is_user:true,mes:order})
    throw Error('fixture-private sk-demo-credential')
  }
  queue.push(['load_tool_groups',{groups:['物品交易']}],['change_assets',{step:1,reason:'购买旧灯',currency:-10}])
  const plan={...planArgs(),elapsedSeconds:23}
  plan.beats[0].panelId='1'
  await assert.rejects(turn(prose,plan,witness(personalEvent)),/fixture-private/)
  const state=controller.turnStatus(controller.recoveryStatus())
  assert.equal(state.phase,'write')
  assert.doesNotMatch(JSON.stringify(state),/fixture-private|credential/)
  assert.match(injected,/旧灯/)
  if(sent)st.Generate=async type=>{
    assert.equal(type,'regenerate')
    const payload={chat_completion_source:'openai',model:'writer',messages:[{role:'user',content:order}]}
    emit('CHAT_COMPLETION_SETTINGS_READY',payload)
    assert.equal(payload.messages[0].content,injected)
    const mes=prose+'<story_end/>'
    st.chat.push({mes,swipes:[mes],swipe_id:0})
    emit('MESSAGE_RECEIVED',4,type)
    return mes
  }
  else st.Generate=generate
  const run=state.retry()
  assert.equal(await state.retry(),undefined)
  assert.ok((await run).ok)
  assert.equal(st.chat.length,5)
  const final=st.chat[4].variables[0].stat_data
  assert.equal(final.人物.沈青舟.持有.灵石,before.人物.沈青舟.持有.灵石-10)
  assert.equal(final.时间.秒,before.时间.秒+23)
  assert.equal(requests.filter(([n])=>n==='change_assets').length,1)
  assert.equal(requests.filter(([n])=>n==='submit_plan_handoff').length,2)
  assert.deepEqual(readMemoryBranch(st.chat).archive.events.map(e=>e.summary),[personalEvent.summary])
  assert.equal(controller.turnStatus().retry,undefined)
})

for(const acknowledgement of ['写入前失败','已持久化后断线'])test('试玩 · '+acknowledgement+'，陈旧按钮跨卡、聊天、候选均不能写入',async t=>{
  const {ctx,st,controller,turn,requests,queue,emit,select}=nativeFixture(t)
  const cfg=ctx.extensionSettings.cultivationRemakePlanD
  ctx.characters=[{name:'同名卡',avatar:'旧版.png'},{name:'同名卡',avatar:'新版.png'}]
  cfg.boundCharacters={'旧版.png':true,'新版.png':true}
  assert.ok((await turn('你看见渡口。',planArgs(),{verdict:'OK'})).ok)
  const before=structuredClone(st.chat[2].variables[0].stat_data)
  const lost=acknowledgement==='已持久化后断线'
  let disk,writes=0
  st.saveChatConditional=async()=>{
    writes++
    if(writes===2&&!lost)return false
    disk=JSON.stringify(st.chat)
    if(writes===2)throw Error('已写入，丢失确认')
  }
  queue.push(['load_tool_groups',{groups:['物品交易']}],['change_assets',{step:1,reason:'购买旧灯',currency:-10}])
  const plan={...planArgs(),elapsedSeconds:23}
  plan.beats[0].panelId='1'
  await assert.rejects(turn('你花十枚灵石买下旧灯。<panel id="1"/>',plan,witness(personalEvent)),lost?/丢失确认/:{code:'SAVE_FAILED'})
  const read=()=>controller.turnStatus(controller.recoveryStatus())
  if(lost)assert.equal(read().retry,undefined)
  st.chat=JSON.parse(disk)
  emit('CHAT_CHANGED')
  assert.equal(controller.recoveryStatus().acknowledged,lost)
  const stale=read().retry
  assert.equal(typeof stale,'function')
  const original=st.chat
  const other=structuredClone(st.chat)
  st.chat=other
  ctx.characterId=1
  emit('CHAT_CHANGED')
  await stale()
  assert.equal(JSON.stringify(other),disk)
  ctx.characterId=0
  st.chat=original
  emit('CHAT_CHANGED')
  const otherChat=read().retry
  ctx.getCurrentChatId=()=>'chat-2'
  await otherChat()
  ctx.getCurrentChatId=()=>'chat'
  const otherSwipe=read().retry
  const last=st.chat.at(-1)
  last.swipes.push('另一候选')
  last.variables.push({foreign:true})
  select(1)
  await otherSwipe()
  select(0)
  await otherSwipe()
  await stale()
  assert.equal(writes,2)
  assert.deepEqual(last.variables[1],{foreign:true})
  const resume=read().retry
  const first=resume()
  assert.equal(await resume(),undefined)
  const result=await first
  assert.ok(result.ok)
  assert.equal(!!result.alreadyCommitted,lost)
  assert.equal(await resume(),undefined)
  assert.equal(writes,lost?2:3)
  assert.equal(requests.filter(([n])=>n==='submit_settlement').length,2)
  assert.equal(requests.filter(([n])=>n==='change_assets').length,1)
  const saved=JSON.parse(disk),slot=saved[4].variables[0]
  assert.equal(slot.stat_data.人物.沈青舟.持有.灵石,before.人物.沈青舟.持有.灵石-10)
  assert.equal(slot.stat_data.时间.秒,before.时间.秒+23)
  assert.equal(Object.values(slot.remake_meta.panels).filter(p=>p.data?.标题==='资产变动'&&p.data.变化[0].includes('灵石 -10')).length,1)
  assert.equal(saved.flatMap(m=>m.variables??[]).filter(v=>v?.remake_meta?.operationId===slot.remake_meta.operationId).length,1)
  assert.deepEqual(readMemoryBranch(saved).archive.events.map(e=>e.summary),[personalEvent.summary])
  assert.equal(read().retry,undefined)
})

for(const stop of ['规划完成','半篇正文','正文落盘','核验落盘失败','回执丢失']) test('扩测 B03 '+stop+'，扣款、时间和事件严格随同一候选提交一次',async t=>{
  const {st,controller,turn,requests,queue,briefs,store,emit,select,removeFrom}=nativeFixture(t)
  assert.ok((await turn('你看见渡口。',planArgs(),{verdict:'OK'})).ok)
  const parent=structuredClone(st.chat[2].variables[0]),before=parent.stat_data
  const order='我停下来。',prose='你花十枚灵石买下旧灯。<panel id="1"/>'
  const start=st.Generate
  let writes=0,disk
  st.saveChatConditional=async()=>{
    writes++
    if(stop==='核验落盘失败'&&writes===2)return false
    disk=JSON.stringify(st.chat)
    if(stop==='正文落盘'&&writes===1)emit('GENERATION_STOPPED')
    if(stop==='回执丢失'&&writes===2)throw Error('模拟写后断线')
  }
  if(stop==='规划完成'||stop==='半篇正文'){
    st.Generate=async()=>{
      if(stop==='规划完成'){
        emit('GENERATION_STOPPED')
        return ''
      }
      const payload={chat_completion_source:'openai',model:'writer',messages:[{role:'user',content:order}]}
      emit('CHAT_COMPLETION_SETTINGS_READY',payload)
      briefs.push(payload.messages[0].content)
      const mes='你花十枚灵石'
      st.chat.push({is_user:true,mes:order},{mes,swipe_id:0,swipes:[mes]})
      emit('MESSAGE_RECEIVED',st.chat.length-1,'normal')
      return mes
    }
  }
  const pay=()=>{
    queue.push(['load_tool_groups',{groups:['物品交易']}],['change_assets',{step:1,reason:'购买旧灯',currency:-10}])
    const plan={...planArgs(),elapsedSeconds:23}
    plan.beats[0].panelId='1'
    return turn(prose,plan,witness(personalEvent))
  }
  const error={'规划完成':{code:'ABORTED'},'半篇正文':/结束标记/,'正文落盘':{code:'ABORTED'},
    '核验落盘失败':{code:'SAVE_FAILED'},'回执丢失':/模拟写后断线/}
  await assert.rejects(pay(),error[stop])
  const retryFromStart=['规划完成','半篇正文'].includes(stop)
  assert.equal(controller.hasPendingDraft(),!retryFromStart)
  if(retryFromStart){
    assert.equal(writes,0)
    assert.equal(st.chat.at(-1).variables?.[0]?.remake_pending,undefined)
    assert.equal(readMemoryBranch(st.chat).archive.events.length,0)
    // 玩家删去残文后重新行动。丢弃未调用的假核验回包，不沿用失败请求。
    removeFrom(3)
    st.Generate=start
    assert.equal(queue.shift()[0],'submit_settlement')
    assert.ok((await pay()).ok)
  }else{
    st.chat=JSON.parse(disk)
    const draft=store.loadDraft('chat')
    assert.equal(draft.status,stop==='正文落盘'?'PENDING_SETTLEMENT':'PENDING_SAVE')
    const msg=st.chat.at(-1)
    msg.swipes.push('另一候选。')
    msg.variables[1]={foreign:'旁支'}
    select(1)
    const count=requests.length
    await assert.rejects(controller.retrySettlementOnly(),{code:'NO_PENDING_DRAFT'})
    assert.deepEqual(msg.variables[1],{foreign:'旁支'})
    assert.equal(requests.length,count)
    select(0)
    const retried=await controller.retrySettlementOnly()
    assert.ok(retried.ok)
    assert.equal(msg.variables[0].remake_meta.operationId,draft.operationId)
    assert.equal(requests.length,count+Number(stop==='正文落盘'))
  }
  assert.deepEqual(st.chat[2].variables[0],JSON.parse(JSON.stringify(parent)))
  assert.equal(controller.hasPendingDraft(),false)
  assert.equal(queue.length,0)
  assert.equal(writes,stop==='核验落盘失败'?3:2)
  const final=st.chat.at(-1).variables[0].stat_data
  assert.equal(final.人物.沈青舟.持有.灵石,before.人物.沈青舟.持有.灵石-10)
  assert.equal(final.时间.秒,before.时间.秒+23)
  assert.deepEqual(readMemoryBranch(st.chat).archive.events.map(e=>e.summary),[personalEvent.summary])
  assert.equal(requests.filter(([n])=>n==='change_assets').length,retryFromStart?2:1)
  assert.equal(requests.filter(([n])=>n==='submit_settlement').length,2)
  assert.equal(briefs.length,stop==='半篇正文'?3:2)
})

test('扩测 B05 双页竞争写入，持有页退出后旧表单不能接管，重开读盘再换装',async t=>{
  const {st,ctx,api,releases,rootStore,requests}=await backupFixture(t)
  const {personalBook}=await import('./cultivation-remake/src/control-data.mjs')
  const file=JSON.stringify((await api.exportChat()).file),calls=requests.length
  ctx.getCurrentChatId=()=>'同一副本'
  let disk=JSON.stringify(st.chat),writes=0
  const held=new Set(),saving=Promise.withResolvers(),resume=Promise.withResolvers()
  const locks={async request(name,options,use){
    assert.deepEqual(options,{mode:'exclusive',ifAvailable:true})
    if(held.has(name))return use(null)
    held.add(name)
    try{await use({name})}finally{held.delete(name)}
  }}
  function open() {
    const page=new EventTarget()
    const host={...st,eventSource:new EventEmitter(),chat:JSON.parse(disk),
      async saveChatConditional(){
        if(++writes===1){saving.resolve();await resume.promise}
        disk=JSON.stringify(host.chat)
      },
      async reloadCurrentChat(){host.chat=JSON.parse(disk)},
      replaceChatContents(rows){host.chat=structuredClone(rows)}}
    const controller=createPlanDController({st:host,releases,getStaticData:releases.load,recoveryStore:rootStore,ownerOptions:{page,locks}})
    const close=()=>page.dispatchEvent(new Event('pagehide'))
    return {controller,host,close}
  }
  const a=open()
  assert.ok(await a.controller.syncOwner())
  const b=open()
  assert.equal(await b.controller.syncOwner(),false)
  const left=await a.controller.controlSnapshot(),right=await b.controller.controlSnapshot()
  assert.equal(right.readOnly,true)
  const book=personalBook(left.ref,'原页题记')
  const save=a.controller.changeControl({...left,operation:{type:'book',book}})
  await Promise.race([saving.promise,save.then(()=>assert.fail('没有进入宿主保存'))])
  const equip=s=>({...s,id:'player',expectedHash:s.hash,operation:{type:'equipment',slot:'武器一',id:'沈青舟/武器一',remove:true}})
  const stale={...right,operation:{type:'book',book:personalBook(right.ref,'过时副本')}}
  try{
    await assert.rejects(b.controller.changeControl(stale),{code:'READ_ONLY'})
    await assert.rejects(b.controller.setFolio(equip(right)),{code:'READ_ONLY'})
    const checked=await b.controller.backup.inspectFile(file)
    assert.ok(checked.verified)
    assert.equal(checked.canImport,false)
    assert.match(checked.issues.join(''),/只读/)
    await assert.rejects(b.controller.backup.importCopy(checked.token),/预检已失效/)
    assert.equal(writes,1)
  }finally{resume.resolve();await save}
  a.close()
  await afterBackground()
  assert.equal(held.size,0)
  assert.equal(await b.controller.syncOwner(),false)
  await assert.rejects(b.controller.changeControl(stale),{code:'READ_ONLY'})
  ctx.getCurrentChatId=()=>'暂时离开'
  await b.controller.syncOwner()
  await b.host.reloadCurrentChat()
  ctx.getCurrentChatId=()=>'同一副本'
  assert.ok(await b.controller.syncOwner())
  await assert.rejects(b.controller.changeControl(stale),/候选/)
  await assert.rejects(b.controller.setFolio(equip(right)),/候选/)
  const fresh=await b.controller.controlSnapshot()
  assert.equal(fresh.controls.book.id,book.id)
  assert.equal(fresh.readOnly,false)
  await b.controller.setFolio(equip(fresh))
  await b.host.reloadCurrentChat()
  const final=await b.controller.controlSnapshot()
  const player=final.save.人物[final.name]
  assert.equal(player.战斗配装.装备栏.武器一,undefined)
  assert.ok(player.持有.装备['沈青舟/武器一'])
  assert.equal(final.controls.book.id,book.id)
  b.close()
  await afterBackground()
  assert.equal(held.size,0)
  assert.equal(writes,2)
  assert.equal(requests.length,calls)
})

// 开发包只有辰州和梵洲。与 pack-tt.mjs 一样按文件名加载全部州，走真实的版本绑定与宿主流程。
let allDomains
async function fullWorldFixture(t){
  const {parseYaml}=await import('../prototype/world/yaml-lite.mjs')
  const {createReleases,describeRelease,planD}=await import('./cultivation-remake/src/release-context.mjs')
  const root=new URL('../lore/fanjie/',import.meta.url)
  allDomains??=fs.readdirSync(root).filter(f=>f.endsWith('.yaml')).sort().map(f=>parseYaml(fs.readFileSync(new URL(f,root),'utf8')))
  const source={...data,loreDomains:allDomains}
  const manifest=await describeRelease(source)
  const releases=createReleases({currentGeneration:1,initial:manifest.releaseId,entries:[{manifest,load:async()=>source,engine:planD}]})
  return hostFixture(t,releases)
}
// 与 npc-blueprint.test.mjs 的全量人物书/原名册比对互补。这里从个人世界书走完整宿主落盘。
for(const [name,key,expected,reason] of [
  ['法蒂玛','元阴',false,'明写与名册相反'],
  ['巴赫拉姆','元阳',false,'明写与名册相同'],
  ['妩烟','元阴',false,'缺省继承否'],
  ['谢衡山','元阳',true,'缺省继承是']
])test('扩测 B10 '+name+'（'+reason+'）个人地志与形象贯穿预演、登场、人物志及重逢',async t=>{
  const {st,turn,controller,scriptedTurn,requests,briefs}=await fullWorldFixture(t)
  const {id,homeNodeId}=data.npcCatalog.find(n=>n.name===name)
  assert.ok((await turn('你在冰面上驻足。',planArgs(),witness(personalEvent))).ok)
  const start=await controller.controlSnapshot()
  await controller.setFolio({...start,id:'player',expectedHash:start.hash,operation:{type:'edit',fields:{'time.sect':homeNodeId}}})
  const look='左眉尾有一道浅银印记'
  await stampBook(controller,{[homeNodeId]:{简述:'溪边悬有银色缎带。'},[id]:{相貌:look}})
  const source=await reviseLighting(controller)
  const preview=source.preview('看清'+name+'的容貌。')
  const local=preview.world.tools.getLocation({nodeId:homeNodeId,mode:'planner'}).node
  assert.equal(local.roster.find(r=>r.npcId===id).args[key],expected)
  const visible=preview.execPlannerTool('prepare_character',{id}).result
  assert.equal(visible.外貌,look)
  assert.equal(visible.已登场,false)
  assert.ok(!Object.hasOwn(visible.体质,key))
  const plan=planArgs([{id:source.archive.events[0].id,mode:'summary',audience:['player']}],[id])
  plan.refs.characters[0].fields=['appearance']
  assert.ok(preview.execPlannerTool('submit_plan_handoff',plan).accepted)
  assert.equal(preview.exportRecoveryDraft().debuts[0].人物.体质[key],expected)
  const quote=name+'在渡口现身'
  const result=await scriptedTurn('我在渡口等待。',quote+'。',
    ['prepare_character',{id}],['submit_plan_handoff',plan],
    ['submit_settlement',{verdict:'OK',appearanceReviews:[{id,quote}]}])
  assert.ok(result.ok,result.error||result.status)
  const prepareResult=JSON.parse(requests.at(-2)[1].find(m=>m.role==='tool').content).result
  assert.equal(prepareResult.外貌,look)
  assert.ok(!Object.hasOwn(prepareResult.体质,key))
  for(const term of [look,'银色缎带',revisedEvent.summary])assert.ok(briefs.at(-1).includes(term),term)
  st.chat=JSON.parse(JSON.stringify(st.chat))
  const saved=await controller.controlSnapshot()
  assert.equal(saved.save.人物[name].体质[key],expected)
  assert.equal(saved.save.人物[name].npc信息.外貌,look)
  assert.equal((await controller.readProfile({...saved,id})).体质[key],expected)
  const after=await stampBook(controller,{[id]:{相貌:'右颊有红痣'}})
  assert.equal(after.preview('重逢').execPlannerTool('prepare_character',{id}).result.外貌,look)
  assert.ok((await turn(name+'在渡口等候。',plan,{verdict:'OK'})).ok)
  assert.equal((await controller.controlSnapshot()).save.人物[name].体质[key],expected)
  assert.ok(briefs.at(-1).includes(look))
  assert.doesNotMatch(briefs.at(-1),/右颊有红痣/)
})

test('扩测 B02 改号不激活原分支已失效的旧章，正文仍可重新成章',async t=>{
  const {api,controller,st,change,turn}=await backupFixture(t)
  assert.ok((await turn('冰'.repeat(12000),planArgs(),{verdict:'OK'},['submit_chronicle',{chapter:chapterFixture}])).ok)
  await afterBackground()
  const stale=st.chat.at(-1).variables[0].remake_meta.chronicle
  assert.equal(stale.chapter.summary,chapterFixture.summary)
  stale.source='已失效'
  assert.equal(readMemoryBranch(st.chat).archive.chapters.length,0)
  const file=JSON.stringify((await api.exportChat({point:await controller.exportPoint()})).file)
  await change('丢弃失效摘要')
  const info=await api.inspectFile(file)
  assert.ok(info.canImport,JSON.stringify(info.issues))
  await api.importCopy(info.token)
  assert.equal(readMemoryBranch(st.chat).archive.chapters.length,0)
  assert.ok(readMemoryBranch(st.chat,st.chat.length,{summarize:true}).pending)
  const updated={...chapterFixture,summary:'旧渡仍未开通。'}
  assert.ok((await turn('你停在渡口。',planArgs(),{verdict:'OK'},['submit_chronicle',{chapter:updated}])).ok)
  await afterBackground()
  assert.deepEqual(readMemoryBranch(st.chat).archive.chapters.map(c=>c.summary),[updated.summary])
})

test('扩测长局 90 回合不中断，封卷后分支点重开，回看首章、找旧事并再走一轮',async t=>{
  const {api,controller,st,turn,change,requests,briefs,queue}=await backupFixture(t)
  // 开头两回合已有一个非零父候选。之后完全沿用正式回合，跨过 5 楼热窗口和 15 章封卷线。
  const parent=await controller.controlSnapshot(),seconds=parent.save.时间.秒
  const node=parent.save.地点.节点
  await stampBook(controller,{[node]:{简述:'河边立有石鱼标。'}})
  const volume={title:'冰原之行',summary:'一路沿石鱼标前往旧渡。'}
  for(let n=3;n<=90;n++){
    const chapter={title:'行记'+n/6,summary:'行至石鱼标第'+n+'段。',keywords:['石鱼标']}
    const calls=n%6===0?[['submit_chronicle',{chapter,...n===90&&{volume}}]]:[]
    const body='你沿河向前走到第'+n+'段。'
    const result=await turn(body,{...planArgs(),elapsedSeconds:2},n===3?witness(personalEvent):{verdict:'OK'},...calls)
    assert.ok(result.ok,n+' '+(result.error||result.status))
    if(n===3)await reviseLighting(controller)
    if(calls.length)await afterBackground()
    assert.equal(queue.length,0,n+' 回合有未消费的预设响应')
  }
  assert.equal(st.chat.length,181)
  assert.ok(st.chat[6].variables[0].remake_gzip)
  assert.equal(requests.filter(([name])=>name==='submit_chronicle').length,15)
  const tip=await controller.controlSnapshot()
  assert.equal(tip.save.时间.秒,seconds+176)
  assert.equal(tip.archive.chapters.length,15)
  assert.equal(tip.archive.volumes[0].summary,volume.summary)
  assert.deepEqual(tip.archive.volumes[0].floorRange,[1,180])
  const text=JSON.stringify((await api.exportChat({point:await controller.exportPoint()})).file)
  await change('封卷副本')
  const info=await api.inspectFile(text)
  assert.ok(info.canImport,JSON.stringify(info.issues))
  assert.equal(info.turns,90)
  await api.importCopy(info.token)
  const restored=await controller.controlSnapshot()
  assert.deepEqual(restored.archive.chapters,tip.archive.chapters)
  assert.deepEqual(restored.archive.volumes,tip.archive.volumes)
  const first=restored.preview('冰湖').mem.archive.events[0]
  assert.equal(first.summary,revisedEvent.summary)
  assert.deepEqual(first.knownBy,['player'])
  queue.push(['load_tool_groups',{groups:['地点回查']}],['search_chapters',{query:'第6段',volumeIndex:1}])
  const next=planArgs([{id:first.id,mode:'summary',audience:['player']}])
  assert.ok((await turn('你取出紫铜灯。',next,{verdict:'OK'})).ok)
  const follow=JSON.stringify(requests.at(-2))
  assert.ok(follow.includes('石鱼标第6段'))
  assert.ok(briefs.at(-1).includes(revisedEvent.summary))
  assert.ok(briefs.at(-1).includes('河边立有石鱼标'))
  assert.equal(requests.filter(([name])=>name==='submit_chronicle').length,15)
})

test('扩测 B03 切磋一合并丢弃物品，写后断线重开只认原回执，灵兽、傀儡、装备均不重演',async t=>{
  const {st,controller,scriptedTurn,requests,briefs,turn}=hostFixture(t)
  assert.ok((await turn('你走近厉无常。',planArgs([],[enemy]),{verdict:'OK'})).ok)
  const before=await controller.controlSnapshot(),ids=['player',enemy]
  const item='沈青舟/随身1'
  assert.equal(before.save.人物.沈青舟.持有.物品[item],1)
  const plan={...planArgs([],[enemy]),beats:[{order:1,summary:'丢弃金露护体丹。',panelId:'1'},
    {order:2,summary:'与厉无常切磋一合。',panelId:'2'}]}
  let disk,writes=0
  st.saveChatConditional=async()=>{
    disk=JSON.stringify(st.chat)
    if(++writes===2)throw Error('模拟战斗回执丢失')
  }
  const summary='你与厉无常切磋一合。沈青舟的灵兽乘风与厉无常的傀儡藏雪同场。'
  const story='你丢掉了金露护体丹。<panel id="1"/>'+summary+'<panel id="2"/>'
  const fight=scriptedTurn('扔掉金露护体丹，再与厉无常切磋一合。',story,
    ['load_tool_groups',{groups:['物品交易','战斗搜刮']}],
    ['manage_inventory',{step:1,actions:[{op:'丢弃',kind:'物品',id:item}]}],
    ['create_battle',{battleType:'切磋',participants:ids.map((id,i)=>({id,team:i+1}))}],
    ['advance_battle',{orders:ids.map(id=>({id,主要:{类型:'跳过'},额外:{类型:'跳过'}}))}],
    ['submit_plan_handoff',plan],
    ['submit_settlement',witness({type:'见闻',summary,keywords:['切磋'],participants:ids,knownBy:ids})])
  await assert.rejects(fight,/模拟战斗回执丢失/)
  const count=requests.length
  st.chat=JSON.parse(disk)
  const receipt=await controller.retrySettlementOnly()
  assert.ok(receipt.ok&&receipt.alreadyCommitted)
  assert.equal(writes,2)
  assert.equal(requests.length,count)
  assert.equal(requests.filter(([name])=>name==='advance_battle').length,1)
  assert.equal(briefs.length,2)
  const {save,archive}=await controller.controlSnapshot()
  const team=save.战况.参战
  assert.equal(save.战况.已过轮数,1)
  assert.equal(save.时间.秒,before.save.时间.秒+1)
  assert.equal(save.人物.沈青舟.持有.物品[item],undefined)
  assert.equal(team.沈青舟.当前出战,'乘风')
  assert.equal(team.乘风.阵营,team.沈青舟.阵营)
  assert.equal(save.人物.沈青舟.持有.灵兽.乘风.种族,'火鸦')
  assert.equal(team.沈青舟.装备栏.武器一,before.save.人物.沈青舟.战斗配装.装备栏.武器一)
  assert.equal(team.厉无常.当前出战,'藏雪')
  assert.equal(team.藏雪.阵营,team.厉无常.阵营)
  assert.notEqual(team.藏雪.阵营,team.乘风.阵营)
  assert.ok(save.人物.厉无常.持有.傀儡.藏雪)
  assert.match(JSON.stringify(requests.at(-1)[1]),/灵兽「乘风」.*傀儡「藏雪」/)
  assert.deepEqual(archive.events.map(e=>e.summary),[summary])
})

test('扩测 G14 长文中同一笔十枚灵石只计一次，另一笔同额支出和中断重试分别核对',async t=>{
  const {st,scriptedTurn,controller,requests,queue,briefs}=hostFixture(t)
  const balance=session().exportRecoveryDraft().stagedSave.人物.沈青舟.持有.灵石
  const first={step:1,currency:-10,reason:'丢进井里'}
  const plan={...planArgs(),beats:[{order:1,summary:'十枚灵石落井。',panelId:'1'},
    {order:2,summary:'另用十枚灵石支付渡资。',panelId:'2'}]}
  const order='先取出十枚灵石，随后把这十枚丢进井里。再另外支付十枚灵石作渡资。'
  const story='你取出十枚灵石。'+'旧渡口的灯火映着远山。'.repeat(700)+'你把这十枚灵石丢进井里。<panel id="1"/>你又另付十枚灵石作渡资。<panel id="2"/>'
  const paused=await scriptedTurn(order,story,['load_tool_groups',{groups:['物品交易']}],
    ['change_assets',first],['change_assets',first],['change_assets',{step:2,currency:-10,reason:'渡资'}],
    ['submit_plan_handoff',plan],['submit_settlement',{verdict:'HARD_CONFLICT',conflicts:['模拟停顿']}])
  assert.equal(paused.status,'PAUSED_HARD_CONFLICT')
  const receipts=requests.at(-2)[1].filter(m=>m.role==='tool').map(m=>JSON.parse(m.content))
  assert.deepEqual(receipts.map(r=>r.panelId),['1','1','2'])
  assert.deepEqual(receipts[0],receipts[1])
  st.chat=JSON.parse(JSON.stringify(st.chat))
  queue.push(['submit_settlement',{verdict:'OK'}])
  assert.ok((await controller.retrySettlementOnly()).ok)
  assert.equal((await controller.controlSnapshot()).save.人物.沈青舟.持有.灵石,balance-20)
  assert.equal(requests.filter(([name])=>name==='change_assets').length,3)
  assert.equal(briefs.length,1)
})

test('主线凭空接单在核验前暂停，原楼仅留草稿。重开重试不花模型调用、不伪造历史',async t=>{
  const {st,turn,requests,controller}=hostFixture(t)
  const result=await turn('你正式接下了这份委托。',planArgs(),{verdict:'OK'})
  assert.equal(result.settleOutcome.status,'PAUSED_HARD_CONFLICT')
  assert.equal(requests.length,1)
  assert.ok(st.chat[2].variables[0].remake_pending)
  assert.equal(st.chat[2].variables[0].remake_meta,undefined)
  const {draft}=controller.exportPending()
  assert.equal(draft.turnEvidence.version,1)
  assert.match(result.settleOutcome.error,/委托/)
  assert.ok(!Object.hasOwn(draft,'lastError'))
  st.chat=JSON.parse(JSON.stringify(st.chat))
  const retry=await controller.retrySettlementOnly()
  assert.equal(retry.status,'PAUSED_HARD_CONFLICT')
  assert.equal(requests.length,1)
  assert.equal(st.chat[2].variables[0].stat_data,undefined)
})

for(const field of ['物品','面板','记忆'])test('保存读回与核验包比对，即使外部另算了合法指纹也不接受变化的'+field,async t=>{
  const {st,scriptedTurn,controller,requests}=hostFixture(t)
  const plan=planArgs()
  plan.beats=[{order:1,panelId:'1',summary:'拾取。'},{order:2,panelId:'2',summary:'收好。'}]
  let saves=0
  st.saveChatConditional=async()=>{
    if(++saves!==2)return
    const slot=st.chat.at(-1).variables[0]
    if(field==='面板')delete slot.remake_meta.panels[1]
    if(field==='记忆')slot.remake_meta.memoryDelta.newEvents.push({summary:'另一次操作。'})
    if(field==='物品'){
      const item=Object.values(slot.stat_data.物品库).find(p=>p.名称==='木简')
      item.描述='不同的刻字'
    }
    reseal(slot)
  }
  await assert.rejects(scriptedTurn('我捡起两件都叫“木简”的物件，一件刻青鸟，另一件刻白鹿。','你拾起青鸟和白鹿两件木简。',
    ['load_tool_groups',{groups:['物品交易']}],
    ...['青鸟','白鹿'].map((description,i)=>['generate_item',{step:i+1,name:'木简',form:'杂物',description,origin:'探索'}]),
    ['submit_plan_handoff',plan],['submit_settlement',{verdict:'OK'}]),{code:'SAVE_READBACK_MISMATCH'})
  assert.equal(requests.length,4)
  const {draft}=controller.exportPending()
  assert.equal(draft.status,'PENDING_SAVE')
  assert.ok(draft.candidate.panels[1])
  assert.deepEqual(draft.candidate.memoryDelta.newEvents,[])
  assert.equal(Object.values(draft.candidate.finalSave.物品库).filter(p=>p.名称==='木简' && /青鸟|白鹿/.test(p.描述)).length,2)
})

test('预演以当前许可为准，规划后或正文注入前撤回都不会发送私档',async t=>{
  const {st,controller,ctx,turn,briefs}=hostFixture(t)
  const cfg=ctx.extensionSettings.cultivationRemakePlanD
  assert.ok((await turn('韩映雪停步。',planArgs(),{verdict:'OK'})).ok)
  const plan=planArgs()
  plan.scene.nsfwActive=true
  plan.refs.characters[0].fields=['nsfw']
  cfg.allowNsfw=true
  const snap=await controller.controlSnapshot()
  const preview=()=>snap.preview('停步。').execPlannerTool('submit_plan_handoff',plan).accepted
  assert.equal(preview(),true)
  cfg.allowNsfw=false
  assert.equal(preview(),false)
  cfg.allowNsfw=true
  await assert.rejects(turn('未到正文阶段。',()=>{cfg.allowNsfw=false;return plan},{verdict:'OK'}),/许可已关闭/)
  assert.equal(briefs.length,1)
  assert.equal(st.chat.length,3)
})
test('正文请求构造过程中撤回许可，注入前再次检查',async t=>{
  const {st,ctx,turn,briefs}=hostFixture(t)
  const cfg=ctx.extensionSettings.cultivationRemakePlanD
  cfg.allowNsfw=true
  const plan=planArgs()
  plan.scene.nsfwActive=true
  plan.refs.characters[0].fields=['nsfw']
  const generate=st.Generate
  st.Generate=()=>{cfg.allowNsfw=false;return generate()}
  await assert.rejects(turn('应被拦截。',plan,{verdict:'OK'}),/许可已关闭/)
  assert.deepEqual(briefs,['我停下来。'])
})

test('控制面板仅为预演读取压缩收据，重载后与正式交接同值，损坏只阻止核账预演',async t=>{
  const {ctx,st,turn,scriptedTurn,briefs,controller}=hostFixture(t)
  const {peekStat,clearHistoryCache}=await import('./cultivation-remake/src/history.mjs')
  ctx.extensionSettings.cultivationRemakePlanD.autoChapters=false
  const pay=planArgs()
  pay.beats[0].panelId='1'
  const result=await scriptedTurn('我把七枚灵石交给韩映雪。','韩映雪收了七枚。<panel id="1"/>',
    ['load_tool_groups',{groups:['物品交易']}],['change_assets',{step:1,currency:-7,npcName:'韩映雪',reason:'交给韩映雪'}],
    ['submit_plan_handoff',pay],['submit_settlement',{verdict:'OK'}])
  assert.ok(result.ok,JSON.stringify(result).slice(0,120))
  for(let i=0;i<5;i++)assert.ok((await turn('你停步。',planArgs(),{verdict:'OK'})).ok)
  st.chat=JSON.parse(JSON.stringify(st.chat))
  const cold=st.chat[2].variables[0]
  assert.ok(cold.remake_gzip&&!cold.stat_data)
  const ask='我问韩映雪收了多少灵石？'
  clearHistoryCache()
  assert.equal((await controller.controlSnapshot({withPreview:false})).preview,undefined)
  assert.equal(peekStat(cold),undefined)
  const view=await controller.controlSnapshot()
  const session=view.preview(ask)
  const cue='韩映雪本人实收7枚灵石'
  assert.ok(session.buildPlanningUserMessage().includes(cue))
  assert.ok(session.execPlannerTool('submit_plan_handoff',planArgs()).accepted)
  assert.ok(session.getGeminiBriefText().includes(cue))
  assert.ok(!cold.stat_data)
  const raw=cold.remake_gzip
  cold.remake_gzip='损坏'
  const bad=await controller.controlSnapshot()
  assert.ok(bad.preview('看风景。'))
  assert.throws(()=>bad.preview(ask),/压缩存档/)
  cold.remake_gzip=raw
  st.chat=JSON.parse(JSON.stringify(st.chat))
  const accepted=await scriptedTurn(ask,'韩映雪说收了七枚。',['submit_plan_handoff',planArgs()],['submit_settlement',{verdict:'OK'}])
  assert.ok(accepted.ok)
  assert.ok(briefs.at(-1).includes(cue))
})
