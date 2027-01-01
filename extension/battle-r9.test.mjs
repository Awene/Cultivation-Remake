import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {battleIntent,authorizeBattle} from './cultivation-remake/src/battle-receipts.mjs'
import {waitingOrders} from './cultivation-remake/src/battle-intent.mjs'
import {combat} from './cultivation-remake/src/turn-encounters.mjs'
import {createPlanDTurnSession} from './cultivation-remake/src/slice-session.mjs'

const initial={人物:{谢云桥:{人物ID:'player'},林弦:{人物ID:'lin'}}}
const player='谢云桥',state={类型:'切磋',参战:initial.人物}
const duel='既然架势已摆好，我决定现在就和林弦正式开始切磋，双方点到为止。'
const wait=duel+'开场先相互观察，第一招留给下一步。'
const end='我收势抱拳：“今天就切磋到这里，咱们停手吧。”林弦也同意停战，双方立即收手，结束这场切磋，不再出招。'
const members=[{id:'player',team:1},{id:'lin',team:2}]
const battle={battleType:'切磋',participants:members}
const hit={id:'player',主要:{类型:'攻击',目标:'lin'}}
const enemy={id:'lin',主要:{类型:'攻击',目标:'player'}}
const idle={id:'player',主要:{类型:'跳过'},额外:{类型:'跳过'}}
const move=(input,args={})=>authorizeBattle({name:'advance_battle',initial,player,state,input,args})
test('暂不交锋只登记阵容，自动选招、留空、跳过、聚气和直接攻击都不启动首轮',()=>{
  for(const input of [wait,duel+'第一招留给下一步。',duel+'我把第一招留给下一步。',duel+'下一步再交手。',duel+'开场先相互观察。',duel+'我们先互相观察，下一回合再过招。',
    duel+'双方都先不出手。',duel+'两人只摆好架势，首招放到下回。',duel+'第一轮交锋推迟到下一次。',duel+'第一招留给下一步，我只观察。',
    '双方先观察，我等她率先动手。','双方先观察，我先观察她率先出手。','我和林弦只摆好架势，还不动手。',wait+'现在我主动攻击林弦。撤回上一步。']){
    authorizeBattle({name:'create_battle',initial,player,input,args:battle})
    for(const args of [{},{orders:[idle]},{orders:[hit]},{orders:[{id:'player',额外:{类型:'聚气'}}]}]){
      assert.throws(()=>move(input,args),/交锋|交手/,input)
    }
  }
})
test('没有共同等待意图时，保留当前出招、真托管、改口、引述、历史、条件及后续轮次',()=>{
  for(const input of [duel,duel+'我主动攻击林弦。',duel+'首轮自主打一轮。',duel+'我先观察，接着我攻击林弦。',
    wait+'我改主意了。现在我主动攻击林弦。',duel+'林弦说：“第一招留给下一步。”',
    '上次双方只摆好架势。'+duel,'假如双方只摆好架势会怎样？'+duel,
    '我与林弦切磋一轮，下一轮再观察。','双方互相观察后我主动攻击林弦。',wait+'现在双方正式交手一轮。',duel+'开场先互相观察，随后交手一轮。',
    '双方先观察，接着我率先出手。','双方先观察，然后我先手攻击。','双方先观察。现在改成双方自由出招。','我们先观察敌情。敌人突然杀来，我迎战。']){
    assert.doesNotThrow(()=>move(input,{orders:[hit]}),input)
  }
})
test('本人等待不限制独立对手。明确对手先攻时主角自动补跳过',()=>{
  for(const input of [duel+'我的第一招留到下一步。林弦先出手。',duel+'我只观察林弦的出招。',duel+'我先不出招，林弦向我进攻。',duel+'开场先互相观察。林弦突然向我出手。',duel+'我下一轮才出手，林弦率先进攻。','我们先摆好架势。林弦攻击我。']){
    const args={orders:[enemy]}
    assert.doesNotThrow(()=>move(input,args),input)
    assert.deepEqual(waitingOrders(battleIntent(input,player,initial),args).orders,[enemy,idle],input)
    assert.throws(()=>move(input,{orders:[hit,enemy]}),/观察|出手/,input)
  }
})
const receipt={ended:true,ending:{结束原因:'停战'},elapsedSeconds:0,roundsSettled:0,panelId:'1',participants:members}
const panels={1:{type:'battle',rounds:['停战']}}
const plan=(input,summary,battle=receipt,extra={})=>combat.plan({input,intent:input,summary,battle,initial:{...initial,战况:state},player,panels,...extra})
test('既有战况的停战只认实际终局和战报，不能捏造交手或继续推进',()=>{
  for(const input of [end,'双方同意结束本次比试。','到此为止，结束这场战斗。','我们立即停战。']){
    move(input,{event:'停战'})
    assert.throws(()=>move(input,{orders:[hit]}),/停战/,input)
    const proof=plan(input,'两人同意结束这场切磋，收势抱拳。')
    assert.equal(proof.roundsSettled,0)
    assert.throws(()=>combat.story(proof,{text:'本轮双方交手一轮。'}),/轮/)
    assert.throws(()=>plan(input,'这次交手了一轮。'),/轮/)
    assert.throws(()=>plan(input,'结束这场切磋。',receipt,{panels:{}}),/战报|轮报/)
  }
  assert.throws(()=>plan(end,'双方停战。',null),/停战|战报/)
  assert.throws(()=>plan('我与林弦切磋一轮。','双方停战。'),/战报|轮报/)
  assert.doesNotThrow(()=>move('我不打算结束这场切磋，继续打。',{orders:[hit]}))
  assert.doesNotThrow(()=>move('我先和林弦交手一轮，然后结束这场切磋。',{orders:[hit]}))
})
test('零轮不接受已推进的回执，也不允许交接谎报首轮',()=>{
  assert.throws(()=>plan(wait,'二人相互观察。',{...receipt,ended:false,ending:null,roundsSettled:1,elapsedSeconds:1}),/交手|交锋/)
  assert.throws(()=>plan(wait,'二人交手了一轮。',null),/轮|战报/)
  const proof=plan(wait,'两人等候，下一步交手一轮。',null)
  assert.throws(()=>combat.story(proof,{text:'两人交手一轮。'}),/轮/)
  assert.doesNotThrow(()=>combat.story(proof,{text:'两人对峙，下一步才交手一轮。'}))
})
const data=Object.fromEntries(Object.entries({rawGraph:'fanjie_graph',loreDomains:'lore_domains',hanPreset:'preset_han',hanLore:'lore_han',npcCatalog:'characters'})
  .map(([k,n])=>[k,JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url)))]))
const han='npc_fj_04_002'
const create=(previousStat,playerInput)=>createPlanDTurnSession(data,{previousStat,playerInput})
const seed=()=>{const s=create().exportRecoveryDraft().stagedSave;s.presentNpcIds=[han];delete s.人物.沈青舟.出战配置;return s}
const open=s=>s.execPlannerTool('create_battle',{battleType:'切磋',participants:[members[0],{id:han,team:2}]})
const play=(s,args)=>s.execPlannerTool('advance_battle',args)
function commit(s,summary,panel){
  const r=s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:[han]},refs:{characters:[{id:han}]},
    beats:[{order:1,summary,...(panel?{panelId:panel}:{})}],stopAt:'等候回应'})
  assert.ok(r.accepted,r.error)
  s.buildSettlementUserMessage(summary+(panel?'<panel id="'+panel+'"/>':''))
  const v=s.execSettlementTool('submit_settlement',{verdict:'OK'})
  assert.ok(v.accepted,JSON.stringify(v.errors))
  return JSON.parse(JSON.stringify(s.getCommitCandidate().finalSave))
}
test('跨楼模拟，双方观察、下一楼实际推进、再下一楼零秒停战、冷读不复战',()=>{
  const before=seed(),s=create(before,wait.replaceAll('林弦','韩映雪'))
  assert.ok(open(s).accepted)
  const draft=s.exportRecoveryDraft().stagedSave
  const deny=play(s,{orders:[{id:'player',额外:{类型:'聚气'}},{id:han,战斗目标:{类型:'自主'}}]})
  assert.equal(deny.accepted,false)
  assert.deepEqual(s.exportRecoveryDraft().stagedSave,draft)
  const waiting=commit(s,'两人摆好架势，相互观察。')
  assert.ok(!waiting.战况)
  assert.deepEqual(waiting.时间,before.时间)
  const active=create(waiting,'我和韩映雪开始切磋一轮，我先观察她出招。')
  assert.ok(open(active).accepted)
  const hitNow=play(active,{orders:[{id:han,主要:{类型:'攻击',方式:'近身',装备:'徒手',目标:'player'},额外:{类型:'跳过'}}]})
  assert.equal(hitNow.roundsSettled,1,hitNow.error)
  const running=commit(active,'韩映雪出手，沈青舟原地观察。',hitNow.panelId)
  assert.equal(running.战况.已过轮数,1)
  const stop=create(running,end.replaceAll('林弦','韩映雪'))
  const truce=play(stop,{event:'停战'})
  assert.ok(truce.ended,truce.error)
  assert.equal(truce.roundsSettled,0)
  assert.equal(truce.elapsedSeconds,0)
  const after=commit(stop,'双方同意结束这场切磋，各自收手。',truce.panelId)
  assert.ok(!after.战况)
  assert.deepEqual(after.时间,running.时间)
  assert.equal(create(after,'我歇一会。').execPlannerTool('inspect_battle',{}).result.状态,'未开战')
})
