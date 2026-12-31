import test from 'node:test'
import assert from 'node:assert/strict'
import {questOrder,verifyReward,pickupLimit,checkPickup,verifyPickup} from './cultivation-remake/src/quest-receipts.mjs'
import {createTurnConsistency} from './cultivation-remake/src/turn-consistency.mjs'
import {requirements} from './cultivation-remake/src/turn-requirements.mjs'

const player='齐修',people=[player,'姚顾','李夏']
const order=input=>questOrder(input,player,people)
const get=input=>pickupLimit(input,player,people)
const items={a:{名称:'铜符',描述:'一面刻着雪峰图'},b:{名称:'铜符',描述:'另一面刻有寒江图'}}

test('接单只参考当前说话人，撤回、重申、改约与其他交易分开',()=>{
  assert.equal(order('我重复旁人的话：“我接下了委托。”我本人明确谢绝。').take,false)
  assert.equal(order('我接下委托。随后撤回接取。').take,false)
  assert.equal(order('我接下委托。随后撤回接取。考虑清楚了，我正式接受这份委托。').take,true)
  assert.equal(order('我接下任务，报酬原为二枚灵石，双方改定为七枚灵石。李夏另付十枚灵石的货款。').amount,'七')
  assert.equal(order('上回谈妥的酬金是四枚灵石，现在双方约定改为8枚灵石。').amount,'8')
  assert.equal(order('我正式接单，报酬为三枚灵石。另付一枚灵石买茶。').amount,'三')
})

test('接取回执限制目标及报酬，其他委托、旧事与假设不能触发误拦',()=>{
  const rows=[{op:'接取',reward:7,goal:'找回雪峰图铜符',client:'姚顾'}]
  verifyReward(rows,'我没有接下寻找书印的另一份委托。昨日姚顾承诺八枚灵石。你接下寻找雪峰图铜符的委托。')
  verifyReward(rows,'假如任务目标是寒江图铜符呢？姚顾承诺七枚灵石。')
  assert.throws(()=>verifyReward(rows,'你接下寻找寒江图铜符的委托。'),/目标/)
  assert.throws(()=>verifyReward(rows,'主角需要交还的是寒江图铜符。'),/目标/)
  assert.throws(()=>verifyReward(rows,'雪峰图并非委托目标。'),/目标/)
  assert.throws(()=>verifyReward(rows,'姚顾承诺9枚灵石。'),/报酬/)
})

test('两次拾取撤回任意一次，不误删另一件；指示牌只能指出物品，不能授权拾取',()=>{
  for(const [n,keep,drop] of [['一','b','a'],['二','a','b']]){
    const limit=get('我拾起雪峰图铜符，又捡起寒江图铜符。我撤回第'+n+'个动作。')
    assert.throws(()=>checkPickup(limit,items[drop],1),{code:'ACTION_DENIED'})
    checkPickup(limit,items[keep],1)
  }
  const no=get('姚顾念出：“请取走两枚铜符。”我只看，什么也没碰。')
  assert.throws(()=>checkPickup(no,items.a,1),{code:'ACTION_DENIED'})
  const yes=get('我只拾起了刻有雪峰图的铜符。')
  checkPickup(yes,items.a,1)
  assert.throws(()=>checkPickup(yes,items.b,1),{code:'ACTION_DENIED'})
})

test('单件特征与实际物品 ID 绑定，恢复后再查正文、被动句和记忆补录',()=>{
  const input='我只拿走了寒江图铜符。'
  const initial={人物:{齐修:{持有:{物品:{}}}},物品库:items}
  const save=structuredClone(initial)
  save.人物.齐修.持有.物品.b=1
  const rules=requirements.filter(r=>r.id==='pairedItems')
  const c=createTurnConsistency(rules)
  const missed=createTurnConsistency(rules)
  missed.plan({input,intent:input,player,initial,save:initial,summary:'你伸手试探。'})
  missed.verify('story',{text:'你没有拿走寒江图铜符。'})
  assert.throws(()=>missed.verify('story',{text:'你拾起寒江图铜符。'}),/没有入账/)
  const receipt={result:{背包:{明细:[{物品ID:'b'}]}}}
  c.record({name:'generate_item',input,intent:input,player,initial,before:initial,after:save,receipt})
  c.plan({input,intent:input,player,initial,save,summary:'你拾起寒江图铜符。'})
  const proof=JSON.parse(JSON.stringify(c.export()))
  assert.deepEqual(proof.rows[0].value.ids,['b'])
  const v=createTurnConsistency(rules,proof)
  v.verify('story',{text:'你只拾起了寒江图铜符。你没有取走雪峰图铜符。'})
  v.verify('story',{text:'姚顾拿走了雪峰图铜符。你只拾起寒江图铜符。'})
  assert.throws(()=>v.verify('story',{text:'雪峰图铜符被你取走。'}),/拾取特征/)
  for(const key of ['newEvents','updatedEvents'])
    assert.throws(()=>v.verify('check',{save,memory:{[key]:[{summary:'齐修拾起雪峰图铜符。'}]}}),/拾取特征/)
  save.人物.齐修.持有.物品.b=0
  assert.throws(()=>v.verify('check',{save}),/实例/)
  verifyPickup({name:'铜符',marks:['雪峰图','寒江图']},'你捡起两枚铜符。')
})
