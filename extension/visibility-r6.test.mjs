import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {checkSceneMemory,checkSceneStory} from './cultivation-remake/src/scene-visibility.mjs'
import {verifyDisclosures} from './cultivation-remake/lib/memory/disclosure.mjs'
import {createPlanDTurnSession} from './cultivation-remake/src/slice-session.mjs'
import {grantRelic} from './cultivation-remake/lib/character/relics.mjs'

const player='沈青舟',a='npc_fj_04_002',b='other'
const npc=(人物ID,称呼)=>({人物ID,npc信息:{称呼}})
const input='我借魔戒隐身，挪开铜铃，再现身向韩映雪点头。'
const text='你借魔戒隐身，挪开铜铃。韩映雪只见铜铃移了位置。你现身后点头。'
const privateFact='沈青舟借魔戒隐身，挪开铜铃。'
const result='韩映雪只看见铜铃移位，沈青舟随后点头。'
const heard='你对韩映雪说：“刚才是我借魔戒隐身，挪开铜铃。”'
const event=(summary,knownBy=['player',a],fields={})=>({summary,knownBy,keywords:['铜铃'],participants:['player',a],type:'见闻',...fields})
function scope(kind='ring',opts={}){
  const save={玩家名:player,人物:{[player]:{},韩映雪:npc(a,'韩姑娘'),乔青:npc(b,'乔大夫')}}
  if(kind)grantRelic(save,player,kind)
  return {input,player,save,text,plan:{beats:[{summary:privateFact,observableBy:['player']},{summary:result,observableBy:['player',a]}]},...opts}
}
const run=(entry,opts={})=>checkSceneMemory(scope('ring',opts),{newEvents:[entry]})
const reject=(entry,opts)=>assert.throws(()=>run(entry,opts),/拆成独立事件/)
const storyBad=(ctx)=>assert.throws(()=>checkSceneStory(ctx),{code:'RECEIPT_CONFLICT'})
const told={input:input+'我告诉韩映雪我的隐身手法。',text:text+heard}
const archive={events:[event(privateFact,['player'],{id:'x',status:'active',keywords:['魔戒','铜铃']}),event(result,undefined,{id:'y'})]}

for(const [key,fact] of Object.entries({
  '混合摘要':event(privateFact+result),'引文':event(result,undefined,{quote:'你借魔戒隐身，挪开铜铃。'}),
  '关键词':event(result,undefined,{keywords:['魔戒','铜铃']}),'隐藏施动者':event('沈青舟挪开铜铃。'),
  '别称':event('主角隐去身形，移走铜铃。')
}))test('私有原因不得进入公共'+key,()=>reject(fact))
test('分开的可见后果和私有原因均成立，无需改写知情人',()=>{
  const d={newEvents:[event(privateFact,['player']),event(result)]},before=structuredClone(d)
  checkSceneMemory(scope(),d);assert.deepEqual(d,before)
  run(event('韩映雪猜测沈青舟挪开铜铃。'))
  run(event('沈青舟现身后和韩映雪商量明日行程。'))
})
test('战外魔戒高于计划错误填写的可观察人，计划漏标仍用正文',()=>{
  for(const beats of [[],[{summary:privateFact,observableBy:['player',a]}]])reject(event(privateFact),{plan:{beats}})
})
test('同轮可记录第三人施法、普通法器，不可用漏标交接绕过私有施动者',()=>{
  run(event('韩映雪看见乔青隐身。'))
  run(event('你现身后递给韩映雪一张隐身符。'))
  reject(event('沈青舟挪开铜铃。'),{plan:{beats:[]}})
})
test('他人隐身、未执行计划、角色猜想不自动套用主角魔戒',()=>{
  const empty={plan:{beats:[]}}
  for(const phrase of ['韩映雪借符隐身。','你没有隐身。','你问韩映雪：“你能隐身吗？”'])
    run(event(phrase),{...empty,text:phrase,input:phrase})
})
test('独立隐匿行为保留明确直接观察者，并保护未在听众中的旁观者',()=>{
  const plain='沈青舟隐去身形，悄悄放下一盏灯。'
  const c=scope('',{text:plain,input:'我隐去身形。',plan:{beats:[{summary:plain,observableBy:['player',a]}]}})
  checkSceneMemory(c,{newEvents:[event(plain)]})
  assert.throws(()=>checkSceneMemory(c,{newEvents:[event(plain,['player',b])]}),/拆成/)
  checkSceneMemory({...c,plan:{beats:[]}},{newEvents:[event(plain,['player',b])]})
})
test('普通隐匿被旁人当场识破时采信正文，不能拿未发生的计划覆盖事实',()=>{
  const plain='你隐去身形。韩映雪当场看破了你的隐身。'
  const ctx=scope('',{input:'我隐去身形。',text:plain,plan:{beats:[{summary:'你隐去身形。',observableBy:['player']}]}})
  checkSceneMemory(ctx,{newEvents:[event(plain)]})
  const cancelled=scope('ring',{input:'我先想隐身，改口不隐身了。',text:'你没有隐身，只和她打了招呼。'})
  checkSceneMemory(cancelled,{newEvents:[event('你没有隐身，只打招呼。')]})
})
test('明确告知只解锁收件人，不能连带旁听者或混淆手段和后果',()=>{
  run(event(privateFact),told)
  run(event(privateFact),{...told,text:text+heard.replace('韩映雪','韩姑娘')})
  reject(event(privateFact,['player',a,b]),told)
  reject(event(privateFact),{...told,text:text+'你对韩映雪说：“我挪了铜铃。”'})
  reject(event(privateFact),{...told,text:text+'你对韩映雪说：“我刚才隐身了。”'})
  reject(event(privateFact),{...told,text:text+'你对韩映雪说：“如果我借魔戒隐身会怎样？”'})
  reject(event(privateFact),{...told,text:text+'你对韩映雪说：“乔青借魔戒隐身。”'})
  reject(event(privateFact),{...told,text:text+'乔青向韩映雪说：“他借魔戒隐身。”'})
  reject(event(privateFact),{...told,text:told.text+'韩映雪没有听见。'})
})
test('拒说、撤回和改口不能被核验中的私授盖过，重新明确许可可以恢复',()=>{
  for(const decision of ['我不告诉韩映雪隐身的事。','我告诉韩映雪我借魔戒隐身，等等，撤回。','我告诉韩映雪我的隐身手法，改口只告诉乔青。'])
    reject(event(privateFact),{...told,input:input+decision})
  run(event(privateFact),{...told,input:input+'我先不说，改口告诉韩映雪我用了魔戒隐身。'})
})
test('附注、合并里程碑与旧事件追加知情都要核对完整私因',()=>{
  const ctx=scope('ring',{archive})
  for(const d of [
    {updatedEvents:[{id:'y',status:'fulfilled',note:privateFact}]},
    {milestones:[{npcId:a,text:privateFact}]},
    {updatedEvents:[{id:'x',addKnownBy:[a],quote:'你对韩映雪说：“铜铃。”'}]}
  ])assert.throws(()=>checkSceneMemory(ctx,d),/拆成/)
})
test('跨楼不能靠同一个物件关键词解锁整件私事，完整传达允许增知',()=>{
  for(const [quote,pass] of [['你对韩映雪说：“铜铃。”',false],[heard,true]]){
    const ctx=scope('ring',{plan:{beats:[]},archive:{events:[archive.events[0]]},text:quote,input:'我向韩映雪说明先前的事。'})
    const d={updatedEvents:[{id:'x',addKnownBy:[a],quote}]}
    verifyDisclosures(ctx.archive,d,ctx.save,quote,ctx.input)
    if(pass)checkSceneMemory(ctx,d)
    else assert.throws(()=>checkSceneMemory(ctx,d),/拆成/)
  }
})
test('当前未采取新隐身行动时，已公开的往事可重述，私密往事不能重新包装成公共见闻',()=>{
  const ctx={archive,plan:{beats:[]},input:'我向她点头。',text:'你点了点头。'}
  reject(event(privateFact),ctx)
  run(event(privateFact),{...ctx,archive:{events:[event(privateFact)]}})
  const separate=event('沈青舟曾经借魔戒隐身避雨。')
  reject(event(privateFact),{...ctx,archive:{events:[...archive.events,separate]}})
  run(separate,{...ctx,archive:{events:[...archive.events,separate]}})
})
test('明确看破、看见隐身主体或对其反击才暂停，普通怀疑和明确显露后不暂停',()=>{
  for(const t of ['韩映雪看破你的魔戒隐身，在你仍隐身时立刻拔剑反击。','韩映雪看见了仍在隐身中的你。','你仍隐身时她向你反击。'])
    storyBad(scope('ring',{text:t}))
  for(const t of ['韩映雪并未看破你的魔戒隐身。','韩映雪没看破你的魔戒隐身。','韩映雪未发现隐身中的你。','韩映雪说：“我看破你的魔戒隐身了。”','她想知道是否能看破你的魔戒隐身。','她发现了隐身中的你挪开的铜铃。','韩映雪发现了隐身中的你的脚印。','你显露身形后韩映雪才发现了你。','你还在隐身时，她拔剑砍向乱动的铜铃。','韩映雪怀疑你刚才用了魔戒。'])
    checkSceneStory(scope('ring',{text:t}))
  for(const ctx of [scope(''),scope('field'),scope('ring',{battle:true}),scope('ring',{input:'我不隐身，只点头。'})])
    checkSceneStory({...ctx,text:'她看破你的魔戒隐身。'})
})
test('平然立场不赋予知识和数值，独立来源、动物和普通态度保留',()=>{
  for(const t of ['平然立场令韩映雪凭空知道你的师承。','因为平然立场直接增加好感。']){
    storyBad(scope('field',{text:t}))
    assert.throws(()=>checkSceneMemory(scope('field'),{newEvents:[event(t)]}),/平然立场/)
  }
  for(const t of ['韩映雪从别人口中得知你的姓名。','韩映雪愿意帮你看守行李，猫仍躲着。','平然立场不会令她凭空知道你的姓名。','韩映雪因你帮忙而生出好感。'])
    checkSceneStory(scope('field',{text:t}))
})
test('正式回合接口拒绝混写后可重提，提交的事件仅包含获准的人物',()=>{
  const read=n=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url)))
  const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
  const stat=createPlanDTurnSession(data).exportRecoveryDraft().stagedSave
  stat.presentNpcIds=[a];grantRelic(stat,player,'ring')
  const s=createPlanDTurnSession(data,{playerInput:input,previousStat:stat})
  const plan={elapsedSeconds:0,scene:{presentNpcIds:[a]},refs:{characters:[{id:a}],events:[]},stopAt:'等候答复',
    beats:scope().plan.beats.map((b,i)=>({...b,order:i+1}))}
  const h=s.execPlannerTool('submit_plan_handoff',plan)
  assert.ok(h.accepted,h.error)
  s.buildSettlementUserMessage(text)
  const settle=(...addEvents)=>s.execSettlementTool('submit_settlement',{verdict:'OK',memoryOps:{addEvents}})
  const bad=settle(event(privateFact+result))
  assert.equal(bad.accepted,false)
  assert.match(JSON.stringify(bad.errors),/拆成独立事件/)
  const fixed=settle(event(privateFact,['player']),event(result))
  assert.equal(fixed.action,'READY_TO_COMMIT',JSON.stringify(fixed))
  assert.deepEqual(s.getCommitCandidate().memoryDelta.newEvents.map(x=>x.knownBy),[['player'],['player',a]])
})
