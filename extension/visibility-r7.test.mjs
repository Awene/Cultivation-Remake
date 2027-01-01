import test from 'node:test'
import assert from 'node:assert/strict'
import {checkSceneMemory,checkSceneStory,sceneAudience} from './cultivation-remake/src/scene-visibility.mjs'
import {grantRelic} from './cultivation-remake/lib/character/relics.mjs'
import {verifyDisclosures} from './cultivation-remake/lib/memory/disclosure.mjs'
import {createPlanDTurnSession} from './cultivation-remake/src/slice-session.mjs'
import {readFileSync} from 'node:fs'

const player='沈青舟',han='npc_fj_04_002',li='npc_enemy_li',party=['player',han,li]
const save={玩家名:player,人物:{[player]:{},韩映雪:{人物ID:han,npc信息:{称呼:'韩姑娘'}},厉无常:{人物ID:li,npc信息:{称呼:'厉先生'}}}}
grantRelic(save,player,'ring')
const input='我借魔戒隐身，把铜盘翻个面。等她看完，我才现身。'
const action='沈青舟隐身，伸手捏住铜盘边缘。韩映雪只见铜盘歪了。'
const plan={beats:[{order:1,summary:action,observableBy:party},{order:2,summary:'沈青舟随后现身招呼。',observableBy:party}]}
const text='我戴着魔戒，身形隐在暗处。蹲下身，伸手捏住铜盘边缘。铜盘歪了。韩映雪四处张望。我这才现身打招呼。'
const ctx={save,input,text,player,plan}
const event=(summary,knownBy=['player',han],fields={})=>({type:'见闻',summary,knownBy,participants:knownBy,keywords:[],...fields})
const run=(summary,options={},extra={})=>checkSceneMemory({...ctx,...options},{newEvents:[event(summary,undefined,extra)]})
const reject=(...args)=>assert.throws(()=>run(...args),/拆成独立事件/)

for(const lead of ['我戴着魔戒，身形隐在暗处','你隐身','沈青舟借魔戒隐去身形','借魔戒隐身','我戴上了魔戒，踪迹悄然消失']){
  test('隐身开始后的省略主语、跨句及反序摘要 '+lead,()=>{
    const opts={text:text.replace('我戴着魔戒，身形隐在暗处',lead)}
    for(const actor of [player,'我','你','主角']){
      reject('韩映雪只见铜盘歪了。'+actor+'伸手捏住铜盘边缘。',opts)
      reject(actor+'把铜盘翻了面，韩映雪听见响声。',opts)
      reject(actor+'隐身翻动铜盘。',opts)
      reject('韩映雪看到'+actor+'捏住铜盘边缘。',opts)
    }
    run('韩映雪只见铜盘翻面，四下张望。沈青舟随后现身打招呼。',opts)
  })
}
test('受众不整拍继承。未写动作的公开关键词、角色独立推测和第三人仍可见',()=>{
  assert.deepEqual([...sceneAudience(ctx)],[1])
  reject('韩映雪看到铜盘歪了。',{},{quote:'我蹲下身，伸手捏住铜盘边缘。'})
  reject('铜盘歪了。',{},{keywords:['铜盘','隐身']})
  reject('沈青舟伸手捏住铜盘边缘。',{plan:{beats:[]}})
  reject('沈青舟隐身拨动铜盘。',{text:'我绕到后面，伸手捏住铜盘边缘。韩映雪只见铜盘歪了。'})
  run('韩映雪怀疑沈青舟借魔戒隐身，找不到实证。')
  run('韩姑娘推测沈青舟曾拨动铜盘。',{},{keywords:['铜盘','怀疑']})
  run('厉先生隐身后挪了铜盘。韩姑娘独自隐身。')
  run('韩映雪看到厉无常伸手捏住铜盘边缘。')
  run('韩映雪看到铜盘被翻了面。沈青舟在门外现身。')
  run('韩映雪听到异响，朝沈青舟躲着的方向望去。')
  run('沈青舟现身后打招呼。')
})
test('同句否定失败、同一动作再次公开演示、只记后果与事后归因分开核实',()=>{
  reject('沈青舟隐身翻动铜盘但没有成功。')
  reject('我先伸手捏住铜盘边缘再现身。')
  reject('沈青舟现身后招呼，原来是他隐身挪动铜盘。')
  reject('沈青舟隐身后翻了铜盘。',{text:'我隐身翻铜盘后现身。'})
  run('沈青舟现身后当面捏住铜盘边缘。',{text:text+'我又当面捏住铜盘边缘。'})
  run('沈青舟没有隐身，捏住铜盘边缘。',{text:'我并没有隐身，直接捏住铜盘边缘。'})
  run('厉无常借魔戒隐身。',{text:'厉无常隐身，我只是看了一眼。',input:'我没有隐身。'})
})
test('时段与动作分别授权。只承认用了魔戒不等于承认自己接触铜盘',()=>{
  const msg='沈青舟低声向韩映雪解释：“刚才是我借魔戒隐身，捏住铜盘边缘。”'
  const entry='沈青舟隐身并捏住铜盘边缘。'
  const reveal={text:text+msg,input:input+'我把刚才的动作向韩映雪解释清楚。'}
  run(entry,reveal)
  reject(entry,{...reveal,text:text+msg.replace('，捏住铜盘边缘','')})
  reject(entry,{...reveal,text:text+msg.replace('韩映雪','厉无常')})
  reject(entry,{...reveal,text:text+msg+'韩映雪未能听清。'})
  reject(entry,{...reveal,text:text+msg.replace('我借','厉无常借')})
  reject('沈青舟借魔戒隐身。',{...reveal,text:text+msg.replace('借魔戒','')})
})
test('正文直接看破在第一与第三人称也暂停，反应、推测和现身后看见可继续',()=>{
  for(const actor of ['我','你',player]){
    assert.throws(()=>checkSceneStory({...ctx,text:'韩映雪看见仍在隐身中的'+actor+'。'}),{code:'RECEIPT_CONFLICT'})
    for(const t of ['韩映雪未曾看见仍在隐身中的','韩映雪看见刚刚现身的','韩映雪猜测是'])
      checkSceneStory({...ctx,text:t+actor+'。'})
  }
})
test('有隐匿终判时正文无需复述施术。带凭据草稿恢复仍限制整拍知情，旧草稿不倒填',()=>{
  const read=n=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url)))
  const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
  const stat=createPlanDTurnSession(data).exportRecoveryDraft().stagedSave
  stat.presentNpcIds=[han];grantRelic(stat,player,'ring')
  const s=createPlanDTurnSession(data,{previousStat:stat,playerInput:'我避开她的视线，翻转铜盘。'})
  const check=s.execPlannerTool('noncombat_check',{step:1,scene:'隐匿',targetName:'韩映雪'})
  assert.equal(check.result.非战斗.改判.来源,'ring')
  const hand=s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:[han]},refs:{characters:[{id:han}],events:[]},
    beats:[{order:1,panelId:'1',summary:'沈青舟伸手翻转铜盘。韩映雪抬头。',observableBy:['player',han]}],stopAt:'等答复'})
  assert.ok(hand.accepted,hand.error)
  const rawProse='我翻转铜盘。韩映雪抬头。<panel id="1"/>'
  s.buildSettlementUserMessage(rawProse)
  const d=JSON.parse(JSON.stringify(s.exportRecoveryDraft({rawProse,status:'PENDING_SETTLEMENT'})))
  assert.deepEqual(d.ringChecks,['1'])
  for(const st of [s,createPlanDTurnSession(data,{restoredDraft:d})]){
    assert.match(st.buildSettlementUserMessage(rawProse),/可见后果限/)
    const commit=(...addEvents)=>st.execSettlementTool('submit_settlement',{verdict:'OK',memoryOps:{addEvents}})
    const bad=commit(event('沈青舟翻转铜盘。'))
    assert.match(JSON.stringify(bad.errors),/拆成独立事件/)
    const ok=commit(event('沈青舟翻转铜盘。',['player']),event('铜盘翻转。韩映雪抬头。'))
    assert.equal(ok.action,'READY_TO_COMMIT',JSON.stringify(ok))
    assert.deepEqual(st.getCommitCandidate().memoryDelta.newEvents.map(e=>e.knownBy),[['player'],['player',han]])
  }
  delete d.ringChecks
  const old=createPlanDTurnSession(data,{restoredDraft:d})
  assert.equal(old.exportRecoveryDraft().ringChecks,undefined)
})

const whisper='我低声对厉无常说：“假如你问起昨晚的暗号，我也不会说。”'
const dialogue='沈青舟朝厉无常走去，压低声音开口：“假如你问起昨晚的暗号，我也不会说。”韩映雪在旁，只见两人低语，却听不清半个字。厉无常放声回道：“不说拉倒。”'
const beats=[
  {summary:'沈青舟只对厉无常明言，纵使他问起昨夜暗号也不会说。',observableBy:['player',li]},
  {summary:'厉无常哼了一声，韩映雪在旁。',observableBy:party}
]
const pledge='沈青舟对厉无常表示，纵使他问起昨夜暗号也不会说。'
const reply='厉无常放声回道：“不说拉倒。”'
const speak=(events,text=dialogue,more={})=>verifyDisclosures({events:[]},{newEvents:events,...more},save,text,whisper,beats)
test('拒说的原意不是暗号值，也不是所有人听见的回应',()=>{
  for(const line of [pledge,'沈青舟拒绝向厉无常透露口令。','沈青舟拒答昨夜的暗号。','沈青舟称暗号一事无可奉告。']){
    assert.throws(()=>speak([event(line+reply,party)]),/私语/)
    assert.throws(()=>speak([event(reply+line,party)]),/私语/)
    speak([event(line,['player',li]),event(reply,party)])
  }
  speak([event('韩映雪见两人交谈，没听清内容。',party)])
  speak([event('厉无常当众表示自己不会说出暗号。',party)],dialogue+'厉无常当众说：“我也不会说出暗号。”')
  assert.throws(()=>speak([],dialogue,{milestones:[{text:pledge,npcId:han}]}),/私语/)
})
test('明确后来转告只增加收到同一发话内容的人，简单点头和别的口信都不行',()=>{
  const msg=event(pledge,party)
  speak([msg],dialogue+'沈青舟对韩映雪说：“我刚才拒绝向厉无常透露口令。”')
  for(const rest of ['韩映雪点了点头。','我对韩映雪说：“她明日还来。”','沈青舟对韩映雪说：“我拒绝透露口令。”韩映雪没听到。'])
    assert.throws(()=>speak([msg],dialogue+rest),/私语/)
})
test('同一场景不同话题的发话按内容归属，换序和转述仍限制实际听众',()=>{
  const line='你向厉无常传音：“今晚去东门等我。”你向韩映雪传音：“记得收好金印。”'
  const a='沈青舟让厉无常今晚到东门等候。',b='沈青舟提醒韩映雪收好那枚金印。'
  assert.throws(()=>speak([event(a+b,['player',li])],line),/私语/)
  assert.throws(()=>speak([event(b+a,['player',han])],line),/私语/)
  speak([event(a,['player',li]),event(b,['player',han])],line)
})

test('告知手段不赠送施动信息，另一次隐身不能解锁前事',()=>{
  const hidden='沈青舟借魔戒隐身捏住铜盘边缘。'
  const quote='你对韩映雪说：“刚才是我借魔戒隐身。”'
  const consent='我向韩映雪坦承刚才曾用魔戒隐身。'
  reject(hidden,{input:input+consent,text:text+quote})
  const prior=event(hidden,['player'],{id:'x',status:'active',keywords:['魔戒','铜盘']})
  const archive={events:[prior]}
  const update={updatedEvents:[{id:'x',addKnownBy:[han],quote}]}
  assert.throws(()=>checkSceneMemory({...ctx,archive,plan:{beats:[]},input:consent,text:quote},update),/拆成/)
  const another='你对韩映雪说：“我借魔戒隐身取走了花瓶。”'
  reject(hidden,{archive,plan:{beats:[]},text:another,input:consent})
})
test('有话题重叠的独立私语不能串听众，旁观者不继承别人表态',()=>{
  const t=dialogue+'沈青舟对韩映雪说：“厉无常今天不会说出口令。”'
  assert.throws(()=>speak([event(pledge,party)],t),/私语/)
  const u=dialogue+'沈青舟对韩映雪说：“我不会说出别的口令。”'
  assert.throws(()=>speak([event(pledge,party)],u),/私语/)
})
test('一个物件不能证明同一动作。后来现身交谈未披露动作，隐匿阶段的条件句不作事实',()=>{
  run('沈青舟现身后站在铜盘边，韩映雪朝他望了一眼。')
  run('韩映雪猜测，或许沈青舟隐身捏过铜盘边缘。')
  run('厉无常说：“我借魔戒隐身捏了铜盘。”')
  reject('沈青舟捏住铜盘后隐身，韩映雪听到响声。',{text:'我隐身捏住铜盘，韩映雪听到响声。'})
})

test('具名主语后的代词、省略与同句转场，接触和显露分属两段',()=>{
  const narration='沈青舟隐去身形。他先捏住铜盘边缘，随后现身。韩映雪看见他挥手。'
  reject('沈青舟走到台前。他先捏住铜盘边缘。',{text:narration})
  reject('沈青舟走到台前，先捏住铜盘边缘。',{text:narration})
  run('沈青舟走到台前。厉无常先捏住铜盘边缘。',{text:narration})
  run('韩映雪见铜盘歪倒，随后她把铜盘翻了面。',{text:narration})
})
test('公开结果不要求另交一条隐身事件，公开说明不误当成当轮行动',()=>{
  const t='韩映雪看见铜盘翻转。厉无常站在门外。沈青舟随后出现。'
  run(t,{text:t})
  const recap='我对韩映雪说：“先前我借魔戒隐身捏住铜盘边缘。”'
  run('韩映雪听沈青舟说起曾经借魔戒隐身。',{input:'我向韩映雪说明旧事。',text:recap,plan:{beats:[]}})
})
test('没听清一句私语的旁观者仍能知道另一件独立发生的事',()=>{
  const second='韩映雪当众表示，无论厉无常如何追问，她也不会说出口令。'
  speak([event(second,party)],dialogue+'韩映雪朗声表示：“我也不会把口令说出来。”')
})

test('只写可见结果时不能反推计划中的原因，公开改意后可以目击动作',()=>{
  const effect='韩映雪只见铜盘翻面。'
  run(effect,{text:effect})
  reject('沈青舟隐身捏住铜盘边缘。韩映雪回头。',{text:effect})
  reject('沈青舟捏住铜盘边缘。',{text:effect})
  run('沈青舟当面捏住铜盘边缘。',{input:'我本想隐身，改为当面示范。',text:'沈青舟当面捏住铜盘边缘。'})
  run('沈青舟当面捏住铜盘边缘。',{input:'我借魔戒隐身，等等，不隐身了，我直接当面做。',text:'我当着她的面捏住铜盘边缘。'})
})
