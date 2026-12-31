import test from 'node:test'
import assert from 'node:assert/strict'
import {authorizeBattle,normalizeBattleHandoff,verifyRounds} from './cultivation-remake/src/battle-receipts.mjs'

const player='石磊'
const initial={人物:{石磊:{},胡青:{}}}
const state={参战:initial.人物}
const move=(input,args)=>authorizeBattle({name:'advance_battle',initial,state,player,input,args})
const strike={id:'player',主要:{类型:'精准'}}
const guard={id:'player',主要:{类型:'跳过'}}

test('撤回、重申、限轮与停战按当次行动判断，旁人引文不改授权',()=>{
  assert.throws(()=>move('我们只比试两回合。',{rounds:3}),/轮/)
  assert.throws(()=>move('切磋一轮。算了，我收回刚才的提议。',{}),/撤回/)
  move('我和胡青切磋一轮。我命令胡青停手。撤回刚才的命令。',{orders:[strike]})
  move('我和胡青切磋一轮。我撤销对同伴的命令。',{orders:[strike]})
  move('我和胡青切磋一轮。我先给他五枚灵石。撤回上一步。',{orders:[strike]})
  assert.throws(()=>move('我与胡青交手两轮。等等，我撤回上一步。',{orders:[strike]}),/撤回/)
  move('我取消切磋。转而决定重新与胡青比试两轮。',{rounds:2})
  move('胡青问我：“要停战吗？”我不打算停战，接着打。',{orders:[strike]})
  assert.throws(()=>move('我们马上休战。',{orders:[guard]}),/停战/)
  move('我们马上休战。',{event:'停战'})
})

test('只防守约束本人主要动作，未给指令也不能交给托管代攻',()=>{
  const input='我只防守。'
  assert.throws(()=>move(input,{}),/托管/)
  assert.throws(()=>move(input,{orders:[strike]}),/防守/)
  move(input,{orders:[guard,{...strike,id:'unit:飞鹰'}]})
  move('胡青只防守，我主动进攻。',{orders:[strike]})
  move('首轮我只防守，第二轮开始托管。',{orders:[guard],rounds:2})
})

test('交接只校正战报所在节拍的明确数字，历史、假设、计划、引语不变，不改调用参数',()=>{
  const earlier='上一回切磋了五轮。假如切磋两轮，会如何？预计下轮交手七轮。他说：“打满十轮。”'
  const beats=[{panelId:'1',summary:'二人上回交手两轮。'},{panelId:'2',summary:earlier+'这次双方交手了四轮。'}]
  const original=structuredClone(beats)
  const rows=normalizeBattleHandoff(beats,{panelId:'2',roundsSettled:2})
  assert.deepEqual(beats,original)
  assert.equal(rows[0],beats[0])
  assert.equal(rows[1].summary,earlier+'这次双方交手了2轮。')
  verifyRounds(rows[1].summary,2,'交接')
  verifyRounds('上一回没能交手。这次双方交手两轮。',2,'正文')
  assert.throws(()=>verifyRounds('两人比试了五个回合。',2,'记忆'),{code:'RECEIPT_CONFLICT'})
  assert.throws(()=>verifyRounds('二人切磋了1轮。',0,'正文'),/轮数/)
  verifyRounds('停战，双方并未交手。',0,'正文')
})
