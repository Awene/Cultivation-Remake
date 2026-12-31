import test from 'node:test'
import assert from 'node:assert/strict'
import {questOrder,authorizeQuest,checkQuestObject,verifyReward,pickupLimit,checkPickup,verifyPickup} from './cultivation-remake/src/quest-receipts.mjs'
import {createTurnConsistency} from './cultivation-remake/src/turn-consistency.mjs'
import {requirements} from './cultivation-remake/src/turn-requirements.mjs'

const player='许仪',client='叶平'
const initial={人物:{许仪:{持有:{物品:{}}},叶平:{持有:{物品:{}}}},
  物品库:{a:{名称:'铜符',描述:'刻有杏花'},b:{名称:'铜符',描述:'刻有梨花'},c:{名称:'木剑'}},
  历练:{旧约:{委托方:client,目标:'取回梨花铜符'}}}
const order=s=>questOrder(s,player,Object.keys(initial.人物))
const auth=(input,op='接取')=>authorizeQuest({input,name:'manage_quest',initial,player,args:{op}})
const denied={code:'ACTION_DENIED'}

test('委托只认本人决定，撤回上一步不影响其他已办事项，接取与交付分开',()=>{
  for(const input of ['我只问接受这项差事要等几天？','叶平接下这件差事。','我朗读：“我接下委托。”','我接下任务。撤回上一步。'])
    assert.throws(()=>auth(input),denied)
  assert.deepEqual(order('我接下委托。随后我付给叶平三枚灵石。撤回上一步。'),{take:true,deliver:undefined})
  assert.deepEqual(order('先不接单。之后我正式接受这份委托，暂不交付。'),{take:true,deliver:false})
  assert.equal(order('我交差。算了。').deliver,false)
  assert.equal(order('我交差。委托已经结清。').deliver,true)
  auth('我不接新任务，按上次的约定交差。','交付')
  auth('叶平推辞了差事，我决定接下委托。')
})

test('不交货仅限制委托对象。寻物目标比较完整特征，交付栏不能遮住错误的目标',()=>{
  const send=(id,npcName)=>authorizeQuest({input:'我今天不交差。',name:'manage_inventory',initial,player,
    args:{actions:[{op:'交给',kind:'物品',id,npcName}]}})
  assert.throws(()=>send('b',client),denied)
  send('b','姚星')
  send('c',client)
  checkQuestObject('我替她寻找一枚刻有梨花的铜符，今日启程',{目标:'寻回梨花铜符'})
  assert.throws(()=>checkQuestObject('我帮她寻回梨花铜符',{目标:'寻回杏花铜符',交付:'交还梨花铜符'}),denied)
  assert.throws(()=>checkQuestObject('我正式接下寻找梨花铜符的委托',{目标:'找回杏花铜符'}),denied)
})

test('报酬按约定或交付回执核对，历史、假设、另行赠付及旧版无金额草稿不补判',()=>{
  const take=[{op:'接取',client,reward:7}]
  const paid=[{op:'交付',client,reward:7}]
  assert.throws(()=>verifyReward(take,'叶平许诺给你九枚灵石作报酬。'),/报酬/)
  assert.throws(()=>verifyReward(paid,'叶平付给你4枚灵石。'),/报酬/)
  assert.throws(()=>verifyReward(paid,'他拒绝付款。'),/欠付/)
  verifyReward(paid,'上次他只付给你一枚灵石。如果他给你五枚灵石呢？叶平按约支付七枚灵石，另外赠送一枚。')
  verifyReward(paid,'过路人给你五枚灵石。你支付了三枚灵石的饭钱。')
  verifyReward([{op:'交付'}],'叶平付给你九枚灵石。')
})

test('未取物约束点名物品。核对被动句、旁人、引文、玩家姓名和新旧事件',()=>{
  const input='我不拿走铜符，拿走木剑。'
  const limit=pickupLimit(input,player)
  assert.deepEqual(limit,{untouched:'铜符'})
  checkPickup(limit,initial.物品库.c,1)
  assert.throws(()=>checkPickup(limit,initial.物品库.b,1),denied)
  const proof={...limit,player}
  verifyPickup(proof,'叶平拾起铜符。你提醒他：“不要拿走铜符。”你收起木剑。')
  assert.throws(()=>verifyPickup(proof,'铜符被你装进口袋。'),/没有入账/)
  const rules=requirements.filter(x=>x.id==='pairedItems')
  const c=createTurnConsistency(rules)
  c.plan({input,player,initial,save:initial})
  const resumed=createTurnConsistency(rules,JSON.parse(JSON.stringify(c.export())))
  for(const k of ['newEvents','updatedEvents'])
    assert.throws(()=>resumed.verify('check',{save:initial,memory:{[k]:[{summary:'许仪收下铜符。'}]}}),/没有入账/)
  const changed=structuredClone(initial)
  changed.人物[player].持有.物品.c=1
  resumed.verify('check',{save:changed})
  changed.人物[player].持有.物品.a=1
  assert.throws(()=>resumed.verify('check',{save:changed}),/持有记录/)
})

test('相同物名按特征及数量核对，未指定的物品不可冒领',()=>{
  const limit=pickupLimit('我仅拿走梨花铜符。',player)
  assert.throws(()=>checkPickup(limit,initial.物品库.a,1),denied)
  assert.throws(()=>checkPickup(limit,initial.物品库.b,2),denied)
  checkPickup(limit,initial.物品库.b,1)
  const pair={name:'铜符',marks:['梨花','杏花']}
  verifyPickup(pair,'你没有拾起竹简。两枚铜符均已收下。')
  assert.throws(()=>verifyPickup(pair,'你只拿走杏花铜符。'),/入袋/)
  assert.throws(()=>verifyPickup(pair,'两枚铜符都原封未动。'),/入袋/)
})
