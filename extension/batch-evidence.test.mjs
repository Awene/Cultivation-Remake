import test from 'node:test'
import assert from 'node:assert/strict'
import {createTurnConsistency} from './cultivation-remake/src/turn-consistency.mjs'
import {gameplayRule} from './cultivation-remake/src/gameplay-receipts.mjs'

const player='清和',npc='望舒'
const denied={code:'ACTION_DENIED'},conflict={code:'RECEIPT_CONFLICT'}
const create=proof=>createTurnConsistency([gameplayRule],proof)
function restore(t,save,input=''){
  t.plan({player,input,save,initial:state(),audience:['guest'],summary:'据实记录。'})
  return create(JSON.parse(JSON.stringify(t.export())))
}
function check(t,text,summary){
  t.verify('check',{text,memory:{updatedEvents:summary?[{summary}]:[]}})
}
function state(){
  return {人物:{清和:{人物ID:'player',持有:{配方:['甲','乙','丙'],物品:{叶:12,玉:12,药:6,露:5}}},望舒:{人物ID:'guest'}},
    时间:{年:3,月:2,日:1,时辰:'子时',秒:0},
    物品库:{叶:{名称:'青玉叶',类型:'素材'},玉:{名称:'白玉粉',类型:'素材'},
      药:{名称:'云华修为丹',品质:'地',效果:{增加修为:4}},露:{名称:'清心降谴丹',品质:'玄',效果:{降低天谴:2}},
      雷:{名称:'震雷符',品质:'黄'},风:{名称:'疾风符',品质:'玄'}},
    配方库:{甲:{形式:'符箓',名称:'疾风符法',材料:['叶'],产物ID:'风'},乙:{形式:'符箓',名称:'震雷符法',材料:['玉'],产物ID:'雷'},
      丙:{形式:'丹药',名称:'云华修为丹方',材料:['叶'],产物ID:'药'}}}
}
function craft(before,recipeId,quantity,input,step=1){
  const after=structuredClone(before),bag=after.人物[player].持有.物品
  const r=after.配方库[recipeId],id=r.产物ID
  bag[r.材料[0]]-=quantity
  bag[id]=(bag[id]??0)+quantity
  return {before,after,input,player,name:'craft_batch',args:{step,recipeId,quantity},
    receipt:{panelId:String(step),result:{生产:{...r,配方ID:recipeId,实际:quantity,消耗:quantity,产物:after.物品库[id]}}}}
}

test('同类同量的两种符仍按配方、材料和次序对账，失败不占步骤',()=>{
  const input='第一批用青玉叶复刻疾风符，投料2份。第二批复刻震雷符，投料2份。'
  const t=create(),a=craft(state(),'甲',2,input),b=craft(a.after,'乙',2,input,2)
  assert.throws(()=>t.authorize(craft(state(),'乙',2,input)),denied)
  assert.throws(()=>t.authorize(craft(state(),'乙',2,'用青玉叶投料2份制符。')),denied)
  t.authorize(a)
  t.record(a)
  assert.throws(()=>t.authorize(craft(a.after,'甲',2,input,2)),denied)
  t.authorize(b)
  t.record(b)
  const r=restore(t,b.after,input)
  check(r,'第一批投料2份青玉叶，制成两张玄品疾风符。第二批制成两张黄品震雷符。')
  assert.throws(()=>check(r,'第一批投料2份白玉粉。'),conflict)
  assert.throws(()=>check(r,'第一批制成两张玄品震雷符。'),conflict)
  assert.throws(()=>check(r,'收炉。','第二批制成两张玄品震雷符。'),conflict)
})

test('撤回与保留原命令分开，纯数量更正保留指定品类',()=>{
  const t=create()
  const input='先投料5份制符。改为只投料2份。我没有取消这次制符。'
  t.authorize(craft(state(),'甲',2,input))
  assert.throws(()=>t.authorize(craft(state(),'丙',2,input)),denied)
  assert.throws(()=>t.authorize(craft(state(),'甲',3,input)),denied)
  assert.throws(()=>t.authorize(craft(state(),'甲',2,'明天投料2份制符。')),denied)
  t.authorize(craft(state(),'丙',2,'望舒投料4份制符。我自己用火焰投料2份炼丹。'))
})

function medicine(before,input,quantity,paid=quantity,id='药'){
  const after=structuredClone(before),item=before.物品库[id]
  const remain=after.人物[player].持有.物品[id]-=paid
  return {before,after,input,player,name:'take_cultivation_pill',args:{pillId:id,quantity,step:1},
    receipt:{result:{服药:{pillId:id,名称:item.名称,已服:paid,剩余:remain,自动突破:[]}}}}
}

test('服药按本人最终指令限定品类和数量，真实中断只记实际消耗',()=>{
  const t=create(),input='我先服下三枚修为丹。改成服用两颗修为丹。'
  assert.throws(()=>t.authorize(medicine(state(),input,3)),denied)
  assert.throws(()=>t.authorize(medicine(state(),input,1,1,'露')),denied)
  assert.throws(()=>t.authorize(medicine(state(),'望舒服下修为丹。',1)),denied)
  assert.throws(()=>t.authorize(medicine(state(),'我吞服一颗。撤回刚才的决定。',1)),denied)
  const first=medicine(state(),input,2,1)
  t.authorize(first)
  const wrong=structuredClone(first)
  wrong.receipt.result.服药.剩余=4
  assert.throws(()=>t.record(wrong),/剩余数量/)
  t.record(first)
  t.authorize(medicine(first.after,input,1))
  assert.throws(()=>t.authorize(medicine(first.after,input,2)),denied)
  const r=restore(t,first.after,input)
  check(r,'清和实际服下一枚修为丹，还剩五颗。望舒服下三颗修为丹。')
  assert.throws(()=>check(r,'清和并未服药。'),conflict)
  assert.throws(()=>check(r,'清和服用一粒修为丹，余下四枚。'),conflict)
  assert.throws(()=>check(r,'收功。','清和吞服两枚修为丹。'),conflict)
  assert.throws(()=>check(r,'清和服下一枚降谴丹。'),conflict)
})

test('多次服用分别对照数量和最终库存，兼容同一回合的打坐、时间换算和别人的行为',()=>{
  const t=create(),input='我服下一颗修为丹，再服两颗修为丹。'
  const a=medicine(state(),input,1),b=medicine(a.after,input,2)
  b.args.step=2
  for(const x of [a,b]){t.authorize(x);t.record(x)}
  const sit=(step,elapsedSeconds)=>({player,name:'meditate',args:{step},before:b.after,after:b.after,receipt:{result:{elapsedSeconds}}})
  t.record(sit(3,900))
  t.record(sit(4,1800))
  const r=restore(t,b.after,input)
  check(r,'清和第一回服下一枚修为丹，第二回服用两颗。合计服用三颗，剩余三颗。')
  check(r,'望舒打坐三天。清和第一次打坐十五分钟，第二次打坐两刻。合计打坐45分钟。')
  assert.throws(()=>check(r,'清和第一回服用两颗修为丹。'),conflict)
  assert.throws(()=>check(r,'清和第二次入定一刻。'),conflict)
  assert.throws(()=>check(r,'收势。','清和合计打坐一日。'),conflict)
})

test('并列人物、见证者和否定结果保留各自作用范围',()=>{
  const gates=[{actor:player,success:true,to:'筑基中期',gain:35},{actor:npc,success:false,to:'筑基前期',gain:0}]
  const r=create({version:1,rows:[{id:'gameplay',value:{player,others:[npc],rows:[{gates}]}}]})
  check(r,'望舒看见清和突破成功。清和并未突破失败，增寿三十五年。望舒没有增寿。')
  check(r,'清和没有增寿五十年。')
  assert.throws(()=>check(r,'清和与望舒都成功晋升。'),conflict)
  assert.throws(()=>check(r,'望舒和清和均冲关失败。'),conflict)
  assert.throws(()=>check(r,'清和突破成功，并未延寿。'),conflict)
})
