import assert from 'node:assert/strict'
import test from 'node:test'
import {battleIntent,authorizeBattle} from './cultivation-remake/src/battle-receipts.mjs'
import {waitingOrders} from './cultivation-remake/src/battle-intent.mjs'
import {captureBattleFacts,battleDifference,verifyCombatClaims} from './cultivation-remake/src/battle-claims.mjs'
import {combat} from './cultivation-remake/src/turn-encounters.mjs'
const player='云深',other='南枝',third='林九'
const initial={人物:{云深:{人物ID:'player'},南枝:{人物ID:'n'},林九:{人物ID:'l'}},功法库:{x:{名称:'流云阵',类型:'阵法'}}}
const state={参战:initial.人物}
const people=Object.entries(initial.人物).map(([name,p])=>({id:p.人物ID,name}))
const battle='我和南枝切磋一轮，'
const idle={类型:'跳过'}
const strike=(id='player',target='n',type='留手')=>({id,主要:{类型:type,目标:target}})
const advance=(input,orders,rounds=1)=>authorizeBattle({name:'advance_battle',input,player,initial,before:initial,state,args:{orders,rounds}})
const intent=input=>battleIntent(input,player,initial)
const act={id:'player',主要:idle,额外:idle}
const tool={id:'player',主要:idle,额外:{类型:'使用',物品:'q',目标:'n'}}

test('参战观察与拒绝参战分离，主角漏填的动作不能被托管补成攻击',()=>{
  const npc=strike('n','player','精准')
  for(const line of ['我原地观察','我只在原地看她布阵','我只观察她攻击','我看着对方出招','我不出手','我留手观望',
    '我默许她进攻','我不参与攻击','我什么也不做','我先按兵不动','我在原地等待对方动手']){
    const input=battle+line+'。'
    const policy=intent(input)
    assert.equal(policy.spectator,false,line)
    assert.ok(policy.defend,line)
    for(const a of [strike(),strike('player','n','攻击'),tool])assert.throws(()=>advance(input,[a,npc]),/观察|出手/,line)
    const args={orders:[npc]}
    advance(input,args.orders)
    const result=waitingOrders(policy,args)
    assert.deepEqual(result.orders,[npc,act])
    assert.deepEqual(args.orders,[npc])
    assert.deepEqual(waitingOrders(policy,result),result)
  }
})

test('不同人、不同轮和撤回改口各自绑定，留手进攻仍是明确出招',()=>{
  for(const tail of ['我观察，改为留手进攻她','我留手攻击南枝','我原地观察后我攻击南枝','我不出手。现在我主动攻击南枝']){
    advance(battle+tail,[strike()])
  }
  for(const tail of ['她原地观察','南枝在旁观察','他说：“我原地观察。”','我昨天只观察','假如我只观察','我要求南枝观察对方']){
    advance(battle+tail,[strike()])
  }
  assert.throws(()=>advance(battle+'我原地观察，改为攻击她。撤回上一步。',[strike()]),/观察/)
  assert.throws(()=>advance(battle+'我留手攻击南枝',[strike('player','l')]),/目标/)
  assert.throws(()=>advance(battle+'我留手攻击南枝',[strike('player','n','攻击')]),/留手/)
  assert.throws(()=>advance(battle+'我攻击南枝',[act]),/攻击/)
  assert.throws(()=>advance('我和南枝交手两轮，我先观察，第二轮我们谁都不出手。',[act],2),/托管/)
  advance('我和南枝交手两轮，我先观察，第二轮双方自由行动。',[act],2)
  const open=participants=>authorizeBattle({name:'create_battle',initial,player,input:battle+'我观察',args:{battleType:'切磋',participants}})
  open([{id:'player',team:1},{id:'n',team:2}])
  assert.throws(()=>open([{id:'player',team:1},{id:'l',team:2}]),/对手/)
})

test('阵法提议、约定、实际注灵和本人指定的额外动作分开',()=>{
  const agreed=intent(battle+'南枝已经同意由她结流云阵，我先观察。')
  const npc={id:'n',战斗目标:{类型:'自主'}}
  const proof=events=>captureBattleFacts({逐轮:[{耗时秒:1,战报:events}]},people,0,initial.功法库,{})
  assert.match(battleDifference(agreed,proof([]),[npc]),/未指定结阵/)
  assert.equal(battleDifference(intent(battle+'我请南枝布流云阵'),proof([]),[npc]),undefined)
  const events=[{行动者:other,阶段:'额外',事件:'结阵',功法:'x',注灵:12,结成:false}]
  assert.equal(battleDifference(agreed,proof(events),[npc]),undefined)
  const input=battle+'我结流云阵。'
  assert.throws(()=>advance(input,[act]),/结阵/)
  advance(input,[{...act,额外:{类型:'结阵',功法:'x'}}])
  assert.throws(()=>combat.plan({input,intent:input,summary:'山风拂面。',initial,player}),/战报/)
})

test('逐人逐轮对照实际扣符、目标及主动出招，不能跨阵营借用，也不把未命中当作没出手',()=>{
  const facts=captureBattleFacts({逐轮:[{耗时秒:1,战报:[
    {行动者:other,阶段:'额外',事件:'物品',物品:'q',剩余:0},
    {行动者:other,阶段:'额外',事件:'命中',目标:player,结果:'未命中'},
    {行动者:player,阶段:'主要',事件:'跳过'}]}]},people,0,{}, {q:{名称:'紫云符',形式:'符箓'}})
  for(const stage of ['交接','正文','记忆']){
    const run=text=>verifyCombatClaims({facts,roundsSettled:1},[text],stage)
    run('南枝打出一张紫云符。你原地观察。南枝攻击云深，却未命中。')
    run('你未消耗符箓。南枝只是在回忆她昨日的战斗。')
    for(const s of ['你用掉一张紫云符。','南枝使用了两张紫云符。','南枝没使用符箓。','南枝祭出一张白虹符。',
      '南枝始终原地观察。','你留手进攻南枝。','南枝攻击林九。'])assert.throws(()=>run(s),{code:'RECEIPT_CONFLICT'},s)
  }
})
