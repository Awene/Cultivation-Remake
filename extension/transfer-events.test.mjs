import test from 'node:test'
import assert from 'node:assert/strict'
import {actionFrames} from './cultivation-remake/src/action-intent.mjs'
import {tradeIntent} from './cultivation-remake/src/trade-intent.mjs'
import {tradeRule} from './cultivation-remake/src/trade-receipts.mjs'
import {handovers,handoverIntent} from './cultivation-remake/src/item-handover.mjs'
import {answerFacts} from './cultivation-remake/src/turn-answers.mjs'
import {createTurnConsistency} from './cultivation-remake/src/turn-consistency.mjs'

const player='王六',who=['余初','余初阳']
const person=(人物ID,物品={})=>({人物ID,持有:{物品,灵石:100}})
const save={人物:{王六:person('player',{p:9,q:4}),余初:person('a'),余初阳:person('b')},
  物品库:{p:{名称:'还魂丸'},q:{名称:'赤竹扇'}}}
const cash=input=>tradeIntent(input,save,player)?.orders.map(r=>[r.id,r.amount])??[]
const items=input=>handoverIntent(input,save,player)?.orders.map(r=>[r.id,r.name,r.units])??[]
function step(input,key,n=2,item='p',source=save){
  const before=structuredClone(source),after=structuredClone(source)
  const mine=after.人物[player].持有.物品,theirs=after.人物[key].持有.物品
  mine[item]-=n
  theirs[item]=(theirs[item]??0)+n
  const line={物品ID:item,转出后:mine[item],转入后:theirs[item]}
  return {name:'manage_inventory',initial:save,before,after,player,input,
    args:{actions:[{op:'交给',kind:'物品',npcName:key,id:item,quantity:n}]},
    receipt:{panelId:'1',result:{背包:{明细:[line]}}}}
}

for(const [a,b] of [who,[...who].reverse()]){
  const x=save.人物[a].人物ID,y=save.人物[b].人物ID
  for(const join of ['，再给','并给','给','和'])test('同数异物换位 '+a+join+b,()=>{
    const input='我给'+a+'两枚灵石'+join+b+'两枚还魂丸。'
    assert.deepEqual(cash(input),[[x,2]])
    assert.deepEqual(items(input),[[y,'还魂丸',2]])
    const t=createTurnConsistency([handovers])
    for(const row of [step(input,a),step(input,b,3),step(input,b,2,'q')])assert.throws(()=>t.record(row),/物品/)
    const row=step(input,b)
    t.record(row)
    assert.throws(()=>t.record(row),/物品/)
    t.plan({initial:save,input,player,save:row.after,summary:b+'收下两枚还魂丸。'})
    const resumed=createTurnConsistency([handovers],JSON.parse(JSON.stringify(t.export())))
    const panels={'1':{}}
    resumed.verify('snapshot',{panels})
    resumed.verify('publish',{panels})
    assert.equal(panels[1].handovers.length,1)
    const text=a+'收下两枚还魂丸。'
    assert.throws(()=>resumed.verify('story',{save:row.after,text}),/物品/)
    assert.throws(()=>resumed.verify('check',{save:row.after,memory:{updatedEvents:[{summary:text}]}}),/物品/)
    const tampered=structuredClone(row.after)
    tampered.人物[b].持有.物品.p++
    assert.throws(()=>resumed.verify('check',{save:tampered}),/物品/)
  })
  test('同价不同人，多次改口与稳定笔号 '+a,()=>{
    const start='我给'+a+'四枚灵石，给'+b+'四枚灵石，给'+a+'十枚灵石。'
    assert.deepEqual(cash(start+'撤回第一笔。第三笔改为八枚。第三笔改为七枚。'),[[y,4],[x,7]])
    assert.deepEqual(cash(start+'取消给'+a+'的所有付款。'),[[y,4]])
    assert.deepEqual(cash(start+'撤销原先的第一笔，再撤销原先的第三笔。'),[[y,4]])
    assert.deepEqual(cash('我付给'+a+'四枚灵石。改给'+b+'五枚。再改成九枚。'),[[y,9]])
    assert.deepEqual(cash('我给'+a+'两枚灵石，另给他三枚。'),[[x,2],[x,3]])
  })
  test('两件物品，按人物、方向和数量分开 '+a,()=>{
    const order='我给'+a+'三枚还魂丸和'+b+'两把赤竹扇。'
    assert.deepEqual(items(order),[[x,'还魂丸',3],[y,'赤竹扇',2]])
    assert.deepEqual(items(order+'撤回上一笔。'),[[x,'还魂丸',3]])
    const line='我从'+b+'手里收下两枚还魂丸。'
    assert.equal(handoverIntent(line,save,player).orders[0].inbound,true)
    assert.throws(()=>handovers.capture(step(line,b),[]),/方向/)
    assert.deepEqual(items('我给'+a+'两枚灵石，再给他一枚还魂丸。'),[[x,'还魂丸',1]])
    const corrected='我给'+a+'两枚还魂丸。改给'+b+'。'
    assert.deepEqual(items(corrected),[[y,'还魂丸',2]])
  })
}
test('过去、意向、观察、讲解与明确行动的对照',()=>{
  for(const prefix of ['昨天我','我打算明日','我听人说','我目睹他','我只向路人讲解','我不想','我请他','如果我']){
    const order=prefix+'给余初两枚还魂丸。'
    assert.throws(()=>handovers.capture(step(order,'余初'),[]),/物品/,order)
    assert.deepEqual(items(order+'现在我给余初阳两枚还魂丸。'),[['b','还魂丸',2]],order)
  }
  const frames=actionFrames('我向余初讲解使用问心蛊的后果。随后我本人决定动手。',player,who)
  assert.deepEqual(frames.map(f=>f.stage),['explain','current'])
})
test('同名实例无法代选，工具明细必须与双方库存相符',()=>{
  const order='我把两枚还魂丸给余初。'
  const row=step(order,'余初')
  row.receipt.result.背包.明细[0].转入后=0
  assert.throws(()=>handovers.capture(row,[]),/明细/)
  const initial=structuredClone(save)
  initial.物品库.p.描述='银纹'
  initial.物品库.z={名称:'还魂丸',描述:'金纹'}
  initial.人物[player].持有.物品.z=3
  const transfer=step(order,'余初',2,'p',initial)
  transfer.initial=initial
  assert.throws(()=>handovers.capture(transfer,[]),/同名/)
  transfer.input='我把两枚银纹还魂丸给余初。'
  assert.equal(handovers.capture(transfer,[])[0].item,'p')
})
test('同额商品按成对回执核账，叙述可换序，不得更换价款和数量',()=>{
  const input='我先付三枚灵石，买下两枚还魂丸。又付五枚灵石，买下一把赤竹扇。'
  const rows=[{delta:-3,id:null,items:[{name:'还魂丸',id:'p',units:2}]},{delta:-5,id:null,items:[{name:'赤竹扇',id:'q',units:1}]}]
  const evidence=tradeRule.plan({initial:save,save,summary:'已经交割。',input,player},rows)
  tradeRule.story(evidence,{save,text:'你付五枚灵石，买下一把赤竹扇。你付三枚灵石，买下两枚还魂丸。'})
  assert.throws(()=>tradeRule.story(evidence,{save,text:'你付三枚灵石，买下一把赤竹扇。你付五枚灵石，买下两枚还魂丸。'}),/商品/)
})
test('混合回执按当前听众和请求投影，纯灵石追问仍取最近付款',()=>{
  const history=()=>[[{id:'b',item:'p',name:'还魂丸',inbound:false,units:1},{id:'a',amount:3}],[{id:'b',amount:6}]]
  const facts=query=>answerFacts(query,{initial:save,present:['a','b'],history})
  assert.equal(facts('请两位复述各自收到什么。').handovers[0].id,'b')
  assert.equal(facts('请余初阳复述收到多少枚灵石？').payments[0].amount,6)
  assert.equal(facts('请余初阳复述收到多少枚灵石？').handovers,undefined)
})

test('独立付款和交物的改口不可互借对象或计量',()=>{
  const a='我给余初三枚灵石，再给余初阳两枚还魂丸。改给余初。'
  assert.deepEqual(cash(a),[['a',3]])
  assert.deepEqual(items(a),[['a','还魂丸',2]])
  const b='我给余初三枚还魂丸，再给余初阳两枚灵石。改给余初。'
  assert.deepEqual(items(b),[['a','还魂丸',3]])
  assert.deepEqual(cash(b),[['a',2]])
  const c='我给余初三枚灵石，再给余初阳两枚还魂丸。改成三枚。再改为四枚。'
  assert.deepEqual(cash(c),[['a',3]])
  assert.deepEqual(items(c),[['b','还魂丸',4]])
  assert.throws(()=>handovers.capture(step('我只付给余初两枚灵石。','余初'),[]),/物品/)
})
test('同一工具按明示对象交钱和交物，额外物件或换人必须退回',()=>{
  const input='我给余初三枚灵石，再给他两枚还魂丸。'
  const move=key=>{
    const row=step(input,key)
    return {...row,name:'change_assets',args:{npcName:key,currency:-3,items:[{action:'失去',id:'p',quantity:2,kind:'物品'}]}}
  }
  const correct=move('余初')
  tradeRule.authorize(correct,[])
  assert.equal(handovers.capture(correct,[])[0].id,'a')
  assert.throws(()=>tradeRule.authorize(move('余初阳'),[]),/金额/)
  assert.throws(()=>handovers.capture(move('余初阳'),[]),/物品/)
})

test('同一句连续付款，第二项沿用说话人和时间，显式换人后允许新动作',()=>{
  for(const prefix of ['他','昨日我','明天我','我看见有人','我请他']){
    const order=prefix+'先给余初两枚灵石，再给余初阳三枚灵石。'
    assert.deepEqual(cash(order),[],order)
    const goods=prefix+'先给余初两枚灵石，再给余初阳三枚还魂丸。'
    assert.deepEqual(items(goods),[],goods)
    assert.deepEqual(cash(order+'现在我给余初一枚灵石。'),[['a',1]],order)
  }
})
test('核对的是工具后的实际双边增减，不能只相信一条正确的摘要',()=>{
  const input='我给余初两枚还魂丸。'
  for(const person of [player,'余初']){
    const row=step(input,'余初')
    row.after.人物[person].持有.物品.p++
    assert.throws(()=>handovers.capture(row,[]),/物品/)
  }
})
