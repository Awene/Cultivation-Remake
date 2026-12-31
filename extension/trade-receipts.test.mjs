import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createPlanDTurnSession} from './cultivation-remake/src/slice-session.mjs'
import {dataFiles} from './cultivation-remake/src/release-context.mjs'
import {hand,settle,han,li,tradeSteps,debit} from './qa-live/fixtures.mjs'
import {actionClauses} from './cultivation-remake/src/action-intent.mjs'

const data=Object.fromEntries(Object.entries(dataFiles).map(([key,file])=>[key,
  JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+file+'.json',import.meta.url)))]))
const create=playerInput=>createPlanDTurnSession(data,{playerInput})
const send=(session,cmd)=>session.execPlannerTool(...cmd)
const ok=(s,cmd)=>{
  const r=send(s,cmd)
  assert.ok(r.accepted,r.error)
  return r
}
const snapshot=s=>s.exportRecoveryDraft().stagedSave
const total=(s,name='沈青舟')=>s.人物[name].持有.灵石
function result(s,text){
  s.buildSettlementUserMessage(text)
  return s.execSettlementTool(...settle())
}
function resume(s){
  const restoredDraft=JSON.parse(JSON.stringify(s.exportRecoveryDraft()))
  return createPlanDTurnSession(data,{restoredDraft})
}

test('授权以目标和步骤为准。改错收款人后同一步可重试，草稿重载不改双方净额',()=>{
  const s=create('我付给韩映雪十一枚灵石，随后付给厉无常四枚灵石。')
  const start=snapshot(s)
  for(const cmd of [debit(1,-11,'厉无常'),debit(1,11,'韩映雪'),debit(1,-11)]){
    assert.equal(send(s,cmd).accepted,false)
    assert.deepEqual(snapshot(s),start)
  }
  const first=debit(1,-11,'韩映雪')
  assert.deepEqual(ok(s,first),ok(s,first))
  assert.equal(send(s,debit(2,-11,'韩映雪')).accepted,false)
  ok(s,debit(2,-4,'厉无常'))
  ok(s,hand([han,li],2))
  const cold=resume(s)
  assert.equal(result(cold,'韩映雪收下十一枚，厉无常收下四枚。').action,'READY_TO_COMMIT')
  const after=cold.getCommitCandidate().finalSave
  assert.deepEqual(['沈青舟','韩映雪','厉无常'].map(n=>total(after,n)-total(start,n)),[-15,11,4])
  assert.equal(result(resume(s),'韩映雪收下四枚，厉无常收下十一枚。').action,'PAUSE_HARD_CONFLICT')
})

test('撤回、询问和转述不能借交易理由扣款，澄清仍可正常通过',()=>{
  for(const input of ['我先付给韩映雪四枚灵石。等等，撤回刚才的决定。','听说我付给韩映雪四枚灵石。','我问她：“若给你四枚灵石，行吗？”']){
    const s=create(input),before=snapshot(s)
    assert.equal(send(s,debit(1,-4,'韩映雪')).accepted,false,input)
    assert.deepEqual(snapshot(s),before)
    ok(s,hand([han]))
    assert.equal(result(s,'你向她询问，并没有付款。').action,'READY_TO_COMMIT')
    assert.equal(total(s.getCommitCandidate().finalSave),total(before))
  }
})

test('交割量与金额分别核对，正确金额不掩盖商品数量变化',()=>{
  const s=create('我付清六枚灵石，拿到三张空白符纸，交易完成。')
  const {quote}=tradeSteps()
  const ref=ok(s,quote).result.背包.明细[0].ref
  ok(s,['change_assets',{step:2,reason:'成交',currency:-6,items:[{action:'获得',ref,quantity:3}]}])
  ok(s,hand([],2))
  assert.equal(result(resume(s),'你支付六枚灵石，买下五张空白符纸。').action,'PAUSE_HARD_CONFLICT')
  assert.equal(result(resume(s),'你支付六枚灵石，买下三张空白符纸。').action,'READY_TO_COMMIT')
})

test('问句、发令否定与动作否定分开判定，保留完整引文',()=>{
  const input='我说：“你要不要停手，想好了吗？”我不命令甲停手。我命令甲不要出手。'
  const clauses=actionClauses(input)
  assert.deepEqual(clauses.map(c=>c.mode),['conditional','negative','act'])
  assert.equal(clauses[0].text,'我说：“你要不要停手，想好了吗？”')
})

test('只授权一人时不能把收款写给另一人、倒转方向或用记忆换人',()=>{
  const s=create('我付给韩映雪九枚灵石。')
  ok(s,debit(1,-9,'韩映雪'))
  ok(s,hand([han,li],1))
  for(const text of ['厉无常收下九枚灵石。','你收到九枚灵石。'])
    assert.equal(result(resume(s),text).action,'PAUSE_HARD_CONFLICT')
  const cold=resume(s)
  cold.buildSettlementUserMessage('韩映雪收下九枚灵石。')
  const memoryOps={addEvents:[{type:'见闻',summary:'厉无常收下九枚灵石。',participants:['player',li],knownBy:['player',li],keywords:['灵石']}]}
  const failed=cold.execSettlementTool(...settle({memoryOps}))
  assert.equal(failed.accepted,false)
  assert.match(failed.errors[0].reason,/收款人/)
  assert.equal(cold.execSettlementTool(...settle()).action,'READY_TO_COMMIT')
})

test('报价不交割。错货与少货均不消耗展示，按原步骤纠正后正文也须引用原物',()=>{
  const s=create('我付清六枚灵石，买下三张空白符纸。')
  const {quote}=tradeSteps()
  quote[1].items.push({...quote[1].items[0],name:'染色符纸'})
  const [target,other]=ok(s,quote).result.背包.明细
  const buy=(ref,quantity)=>['change_assets',{step:2,reason:'成交',currency:-6,items:[{action:'获得',ref,quantity}]}]
  const before=snapshot(s)
  for(const cmd of [buy(other.ref,3),buy(target.ref,1)]){
    assert.equal(send(s,cmd).accepted,false)
    assert.deepEqual(snapshot(s),before)
  }
  ok(s,buy(target.ref,3))
  ok(s,hand([],2))
  assert.equal(result(resume(s),'你付清六枚灵石，拿到三张染色符纸。').action,'PAUSE_HARD_CONFLICT')
  assert.equal(result(resume(s),'你付清六枚灵石，拿到三张空白符纸。').action,'READY_TO_COMMIT')
})

test('同句分付后撤回上一笔仅保留第一笔，换人、漏填和重复均不能交割',()=>{
  const s=create('我交给韩映雪六枚灵石再付给厉无常九枚灵石，两人都当面收下。等等，撤回上一笔。')
  const start=snapshot(s)
  ok(s,debit(1,-6,'韩映雪'))
  for(const cmd of [debit(2,-6,'韩映雪'),debit(2,-9,'厉无常'),debit(2,-9)])
    assert.equal(send(s,cmd).accepted,false)
  ok(s,hand([han,li],1))
  assert.equal(result(s,'韩映雪收到六枚灵石。厉无常没有收钱。').action,'READY_TO_COMMIT')
  const end=s.getCommitCandidate().finalSave
  assert.equal(total(end,'韩映雪'),total(start,'韩映雪')+6)
  assert.equal(total(end,'厉无常'),total(start,'厉无常'))
})

test('两次同收款人可核对合计，旧账不算新支付。当前合计写多则暂停',()=>{
  const s=create('我先交给韩映雪两枚灵石，随后又给她三枚灵石。')
  ok(s,debit(1,-2,'韩映雪'))
  ok(s,debit(2,-3,'韩映雪'))
  ok(s,hand([han],2))
  assert.equal(result(resume(s),'上次韩映雪收了八枚。这次韩映雪一共收到五枚灵石。').action,'READY_TO_COMMIT')
  assert.equal(result(resume(s),'韩映雪合计收到七枚灵石。').action,'PAUSE_HARD_CONFLICT')
})
