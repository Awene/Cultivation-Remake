import test from 'node:test'
import assert from 'node:assert/strict'
import {createTurnConsistency} from './cultivation-remake/src/turn-consistency.mjs'
import {gameplayRule} from './cultivation-remake/src/gameplay-receipts.mjs'

const player='明澈',other='怀月',denied={code:'ACTION_DENIED'},conflict={code:'RECEIPT_CONFLICT'}
const gate=proof=>createTurnConsistency([gameplayRule],proof)
const reload=t=>gate(JSON.parse(JSON.stringify(t.export())))
function stock(leaf,items){
  return {人物:{[player]:{人物ID:'player',持有:{物品:{竹叶:leaf,风符:items}}}},
    物品库:{竹叶:{名称:'青竹叶'},风符:{名称:'流风符',品质:'玄'}}}
}
function step(n,paid,made,stockBefore=30,partial=false){
  return {name:'craft_batch',player,args:{step:n,quantity:paid,recipeId:'符方'},
    before:stock(stockBefore,1),after:stock(stockBefore-paid,1+made),
    receipt:{panelId:String(n),result:{reason:partial?'中断':undefined,
      生产:{消耗:paid,材料:['竹叶'],实际:made,产物ID:'风符',产物:{名称:'流风符',品质:'玄'}}}}}
}
function authorize(t,input,n){
  t.authorize({name:'craft_batch',player,args:{quantity:n,recipeId:'符方'},before:stock(30,1),input})
}
function verify(t,text,summary){
  t.verify('check',{text,memory:{updatedEvents:summary?[{summary}]:[]}})
}

test('投料的上下界、准确量、无权代作与历史叙述分开判定',()=>{
  const t=gate()
  assert.throws(()=>authorize(t,'药材总用量不得超过七份。',8),denied)
  authorize(t,'药材总用量不得超过七份。',3)
  assert.throws(()=>authorize(t,'至少投料七份。',6),denied)
  authorize(t,'至少投料七份。',8)
  authorize(t,'至少投料七份，最多九份。',8)
  assert.throws(()=>authorize(t,'至少投料七份，最多九份。',10),denied)
  assert.throws(()=>authorize(t,'恰好投料七份。',6),denied)
  assert.throws(()=>authorize(t,'恰好投料七份。',8),denied)
  assert.throws(()=>authorize(t,'我旁观师兄炼制风符。',1),denied)
  authorize(t,'上次投料七份。这次我只投入三份。',3)
  assert.throws(()=>authorize(t,'上次投料七份。这次我只投入三份。',4),denied)
})

test('逐次授权按实际顺序校验，第二步纠正后允许重载，分批不拿总产量顶替',()=>{
  const t=gate(),input='先投料3份，第二次投料4份，共七份。'
  assert.throws(()=>authorize(t,input,4),denied)
  authorize(t,input,3)
  t.record(step(1,3,6))
  const plan=()=>t.plan({input,player,save:stock(23,15),summary:'共得十四张流风符。'})
  assert.throws(plan,/投料不足/)
  authorize(t,input,4)
  t.record(step(2,4,8,27))
  plan()
  const restored=reload(t)
  verify(restored,'第一批制成六张玄品流风符，第二批制成八张玄品流风符。')
  assert.throws(()=>verify(restored,'第一批制成八张流风符，第二批制成六张流风符。'),conflict)
  assert.throws(()=>verify(restored,'按方开工。','第一批制成六张地品流风符。'),conflict)
})

test('单个生产工具分多炉时分别核对余料、产量、品质、分装和否定',()=>{
  const t=gate(),s=step(1,7,14)
  t.record(s)
  const panels={1:{production:{trace:{batches:[{paid:5,count:10},{paid:2,count:4}]}}}}
  t.plan({input:'合计投料七份。',player,save:s.after,panels,summary:'总计制成十四张流风符。'})
  const r=reload(t)
  verify(r,'第一炉制成十张玄品流风符，药材还剩25份。第二炉制成四张流风符，最终材料还剩23份。')
  verify(r,'没有炼成一件天品法器。你制成14张玄品流风符，取出7张另作分装。')
  assert.throws(()=>verify(r,'第一炉制成九张，第二炉制成五张。'),conflict)
  assert.throws(()=>verify(r,'第一炉药材还剩23份，第二炉制成四张。'),conflict)
  assert.throws(()=>verify(r,'青竹叶还剩24份。'),conflict)
  verify(r,'青竹叶还剩23份。并未炼成天品流风符。')
  assert.throws(()=>verify(r,'全部完成。','你制成14张玄品流风符，没有用掉任何材料。'),conflict)
})

test('真实中断允许低于总目标，不得虚报整单交付或少扣一份',()=>{
  const t=gate(),s=step(1,4,6,30,true)
  s.args.quantity=7
  t.record(s)
  t.plan({input:'分批合计投入至少七份。',interrupted:true,player,save:s.after,summary:'中途停工。'})
  const r=reload(t)
  verify(r,'实际制成六张流风符，材料各还剩26份。')
  assert.throws(()=>verify(r,'制成十四张流风符。'),conflict)
  assert.throws(()=>verify(r,'实际消耗三份材料。'),conflict)
})

function trial(actor,step,success,loss=0){
  const state=(tier,life)=>({人物:{[actor]:{人物ID:actor===player?'player':'moon',
    修炼进度:{大境界:'筑基',小境界:tier},寿元:{寿命:life}}}})
  const gain=success?30:0,life=350+gain-loss
  const result={成功:success,原境界:'筑基前期',目标境界:'筑基中期',当前境界:success?'筑基中期':'筑基前期',
    增寿:gain,寿命:life,...(loss?{凡界反噬:{损寿:loss}}:{})}
  return {player,args:{step,npcName:actor},before:state('前期',350),after:state(success?'中期':'前期',life),
    receipt:{result:{突破:result}}}
}

test('目击者与实际冲关人分开，句末省略主语时保留本人的寿命回执',()=>{
  const t=gate(),a=trial(player,1,false),b=trial(other,2,true)
  t.record(a)
  t.record(b)
  const save={人物:{...a.after.人物,...b.after.人物}}
  t.plan({player,save,summary:'明澈突破失败。怀月成功突破。'})
  const r=reload(t)
  verify(r,'明澈看见怀月突破至筑基中期。增寿三十年。','怀月目睹明澈冲关未果。')
  verify(r,'怀月成功晋升。寿元上限由三百五十年升至三百八十年。')
  assert.throws(()=>verify(r,'怀月看见明澈成功突破。'),conflict)
  assert.throws(()=>verify(r,'明澈未能突破。','怀月冲关没有成功。'),conflict)
  assert.throws(()=>verify(r,'明澈突破失败。寿命上限由350年增至380年。'),conflict)
})

test('实际损寿与上限分开，保留假设和否定',()=>{
  const t=gate(),a=trial(player,1,false,6)
  t.record(a)
  t.plan({player,save:a.after,summary:'明澈冲关未成。'})
  const r=reload(t)
  verify(r,'若能成功便可延寿三十年。明澈未能突破，折寿六年。寿命上限从350年降至344年。')
  assert.throws(()=>verify(r,'明澈冲关未果，折寿六十年。'),conflict)
  assert.throws(()=>verify(r,'明澈冲关未果，寿命仍为350年。'),conflict)
})
