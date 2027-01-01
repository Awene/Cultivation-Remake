import assert from 'node:assert/strict'
import test from 'node:test'
import {authorizeWear} from './cultivation-remake/src/wear-intent.mjs'
import {authorizePill} from './cultivation-remake/src/practice-receipts.mjs'
import {authorizeProduction,planProduction} from './cultivation-remake/src/production-receipts.mjs'
import {allowMeditation} from './cultivation-remake/src/meditation-intent.mjs'
import {handovers,handoverIntent} from './cultivation-remake/src/item-handover.mjs'
import {tradeIntent} from './cultivation-remake/src/trade-intent.mjs'
import {tradeRule} from './cultivation-remake/src/trade-receipts.mjs'
import {settlePresence} from './cultivation-remake/lib/npc/absence.mjs'
import {battleIntent} from './cultivation-remake/src/battle-receipts.mjs'

const player='青云'
const before={玩家名:player,时间:{年:10,月:1,日:3,时辰:'子时',秒:0},
  人物:{[player]:{人物ID:'player',持有:{物品:{p:7,q:4},装备:{c:{物品ID:'衣'},x:{物品ID:'剑'},y:{物品ID:'剑'}}}},
    甲方:{人物ID:'A',持有:{物品:{}}},乙方:{人物ID:'B',持有:{物品:{}}}},
  物品库:{p:{名称:'赤色修为丹',效果:{增加修为:3}},q:{名称:'归元丹'},剑:{名称:'流光剑',子类:'刀剑'},衣:{名称:'外袍',子类:'衣甲'}}}
const denied={code:'ACTION_DENIED'}
const sit=(input,value,paid=0)=>allowMeditation(input,player,before,{duration:{value,unit:'刻'}},[{meditateSeconds:paid*900}])
const dose=(input,quantity)=>authorizePill({name:'take_cultivation_pill',before,input,player,args:{pillId:'p',quantity}},[])
const equip=(input,id)=>authorizeWear({name:'manage_inventory',before,input,player,args:{actions:[{op:'穿戴',slot:'武器一',id}]}})
const craft=(input,quantity,form='丹药',paid=[])=>authorizeProduction({name:'craft_batch',input,player,before,
  args:{form,quantity,...(form==='装备'?{subtype:'刀剑'}:{keywords:['修为丹']})}},paid.map(paid=>({production:{paid}})))

test('修炼按补正后的单段和整轮上限共同结算，主角等他人行动不增额度',()=>{
  for(const change of ['修正为','调整为','改为只用','更正为']){
    const text='我打坐五刻，'+change+'三刻。'
    sit(text,2,1)
    assert.throws(()=>sit(text,3,1),denied,text)
  }
  for(const who of ['甲方','乙方','她','他']){
    assert.throws(()=>sit('我守门，等待'+who+'再入定一刻。',1),denied)
    assert.throws(()=>sit('我先打坐一刻，等'+who+'的修炼结束。',2),denied)
    assert.throws(()=>dose('我等'+who+'服用一枚修为丹。',1),denied)
  }
  sit('我分两次打坐，总时长不超过四刻。',3,1)
  assert.throws(()=>sit('我分两次打坐，总时长不超过四刻。',4,1),denied)
  assert.throws(()=>sit('只有等乙方回去以后我才修炼两刻。',1),denied)
})

test('只查、撤销和实际操作分开，库存量不等于服药量，旧时间只修饰产物',()=>{
  for(const text of ['我只清点库存。','我只询问配方标价。','仅检查药材。']){
    assert.throws(()=>craft(text,1),denied)
    assert.throws(()=>equip(text,'x'),denied)
    assert.throws(()=>dose(text,1),denied)
    craft(text+'现在我投料两份炼修为丹。',2)
    dose(text+'现在我服用两枚上次炼制的修为丹。',2)
  }
  for(const text of ['我服用三颗修为丹，换成两颗。','我有七枚修为丹但只服两枚。','我从七枚修为丹中取两枚服用。']){
    dose(text,2)
    assert.throws(()=>dose(text,3),denied)
  }
  for(const [word,id] of [['第一把剑','x'],['第二柄流光剑','y']]){
    const input='我把上次铸出的'+word+'佩在武器一。'
    equip(input,id)
    for(const wrong of ['c','x','y'].filter(k=>k!==id))assert.throws(()=>equip(input,wrong),denied)
  }
})

test('多配方按顺序和份数独立授权，未完成的批次不可冒作完工',()=>{
  for(const text of ['我先炼修为丹再炼剑，分别投料四份和三份。','投料四份炼修为丹并另投料三份炼剑。']){
    craft(text,4)
    craft(text,3,'装备',[4])
    assert.throws(()=>craft(text,3,'丹药',[4]),denied)
    assert.throws(()=>craft(text,4,'装备',[4]),denied)
    assert.throws(()=>planProduction({input:text,player,initial:before},[{production:{paid:4,requested:4}}]),/投料/)
  }
  const ordered='第一批投料四份炼修为丹。第二批投料三份炼剑。我取消第二批。'
  craft(ordered,4)
  assert.throws(()=>craft(ordered,1,'装备',[4]),denied)
})

test('交接对剩余数量反向核对，允许真实部分履约，均分按人物编号记账',()=>{
  const input='我把三枚赤色修为丹交给乙方，再给甲方两枚归元丹。'
  const rows=[{id:'B',key:'乙方',item:'p',name:'赤色修为丹',units:2,inbound:false}]
  const plan=summary=>handovers.plan({initial:before,save:before,player,input,summary},[rows])
  assert.throws(()=>plan('两人全部收下。'),/物品/)
  const pending=plan('乙方只收了两枚，甲方拒收。')
  handovers.story(pending,{text:'乙方收下两枚赤色修为丹。甲方拒收。',save:before})
  assert.throws(()=>handovers.story(pending,{text:'两人全部收齐了。',save:before}),/物品/)
  for(const part of ['各','每人']){
    const orders=handoverIntent('我分别交给乙方和甲方'+part+'两枚归元丹。',before,player).orders
    assert.deepEqual(orders.map(r=>[r.id,r.units]),[['B',2],['A',2]])
  }
})
test('取消与改为只打第一轮区分，不能从对手的结阵推导我方出招',()=>{
  const start='与乙方切磋三轮。改主意了。'
  assert.equal(battleIntent(start,player,before).allowed,false)
  const {allowed,limit}=battleIntent(start+'这次只打第一轮，乙方结阵。',player,before)
  assert.equal(allowed,true)
  assert.equal(limit,1)
})

test('分笔同额、单独合计与取消后的新一笔，不能跨收款人补证',()=>{
  const pay=input=>tradeIntent(input,before,player).orders.map(r=>[r.id,r.amount])
  for(const [a,b,id] of [['甲方','乙方','A'],['乙方','甲方','B']]){
    assert.deepEqual(pay('我分三次给'+a+'灵石，每次五枚，共十五枚。'),[[id,5],[id,5],[id,5]])
    const input='我付给'+a+'二枚灵石，再付给'+b+'四枚灵石。取消后一笔，改为再付给'+a+'五枚灵石。'
    assert.deepEqual(pay(input),[[id,2],[id,5]])
    const rows=[2,5].map(n=>({to:a,id,delta:-n,items:[]}))
    const plan=rows=>tradeRule.plan({initial:before,save:before,player,input,summary:'二人当面核账。'},rows)
    const partial=plan(rows.slice(0,1))
    assert.throws(()=>tradeRule.story(partial,{text:a+'只收了二枚灵石。',save:before}),/分笔/)
    tradeRule.story(partial,{text:a+'只收了二枚灵石。余款因不足暂缓交付。',save:before})
    const proof=plan(rows)
    const story=text=>tradeRule.story(proof,{text,save:before})
    story(a+'收下二枚灵石，又收下五枚灵石。合计七枚灵石。')
    assert.throws(()=>story(a+'收下二枚灵石，'+b+'接过五枚灵石。'))
    assert.throws(()=>story(a+'收到二枚灵石和五枚灵石。两笔总计九枚灵石。'))
  }
})

test('连续改价只按最后一次定价，明确追加才形成新交易',()=>{
  const pay=input=>tradeIntent(input,before,player).orders.map(r=>[r.id,r.amount])
  for(const phrase of ['最后决定','我最终决定']){
    const base='我付给甲方七枚灵石。改成九枚。'+phrase
    assert.deepEqual(pay(base+'只给甲方四枚灵石。'),[['A',4]])
    assert.deepEqual(pay(base+'只付给乙方四枚灵石。'),[['B',4]])
    assert.deepEqual(pay(base+'仅给乙方。'),[['B',9]])
    assert.deepEqual(pay(base+'再给甲方四枚灵石。'),[['A',9],['A',4]])
    assert.deepEqual(pay(base+'另付给乙方四枚灵石。'),[['A',9],['B',4]])
  }
})

test('付款与货物同句时，按件数、纹样和金额逐笔比对，保留正常倒序',()=>{
  const input='我先付四枚灵石买两张红梅纹的符纸，再付九枚灵石买三张银杏纹的符纸。'
  const rows=[['红梅纹',2,4],['银杏纹',3,9]].map(([description,units,n])=>({
    id:null,to:null,delta:-n,items:[{name:'符纸',description,units}]}))
  const plan=rows=>tradeRule.plan({input,player,initial:before,save:before,summary:'按价交割。'},rows)
  const proof=plan(rows)
  const story=text=>tradeRule.story(proof,{text,save:before})
  story('你先付九枚灵石买三张银杏纹的符纸，再付四枚灵石买两张红梅纹的符纸。')
  assert.throws(()=>story('你先付九枚灵石买三张红梅纹的符纸，再付四枚灵石买两张银杏纹的符纸。'))
  assert.throws(()=>plan(rows.map(r=>({...r,items:[{...r.items[0],description:'银杏纹'}]}))))
})

test('离场强证据在核验重提时仍有效，否定、提问、同伴与已折返的角色不被误判',()=>{
  const run=(prose,reviews=[])=>{
    const save=structuredClone(before)
    save.人物.甲方.npc信息={称呼:'蒙面修士'}
    const start={present:['A'],contacts:[],battle:[],baseline:{}}
    settlePresence(save,{start,plan:{},reviews,prose,catalog:new Map(),dead:()=>false})
    return save.presentNpcIds
  }
  const text='蒙面修士转身离开。'
  assert.throws(()=>run(text),/实际离场/)
  assert.throws(()=>run(text,[{id:'A',status:'离场',quote:'转身'}]),/实际离场/)
  assert.throws(()=>run(text,[]),/实际离场/)
  for(const line of ['蒙面修士留在门口。','蒙面修士并没有走远。','蒙面修士抬头问：“你要离开？”',
    '蒙面修士的同伴走远了。','听说蒙面修士走远了。','蒙面修士走远了。蒙面修士又折返回来。']){
    assert.deepEqual(run(line),['A'],line)
  }
})

test('初步方案和真正决定按语气分开，引用与假设保留各自的范围',()=>{
  const pay=input=>tradeIntent(input,before,player)?.orders.map(r=>[r.id,r.amount])??[]
  for(const sep of ['。','，']){
    const p='我本想付给甲方八枚灵石'+sep+'改成六枚'+sep
    assert.deepEqual(pay(p),[])
    assert.deepEqual(pay(p+'最后决定只给甲方五枚灵石。'),[['A',5]])
    assert.deepEqual(pay(p+'最后决定只给甲方五枚灵石。再给乙方六枚灵石。'),[['A',5],['B',6]])
  }
  for(const phrase of ['假如我拿到钱','我听说','我在脑中演练'])assert.deepEqual(pay(phrase+'，最后决定只给甲方五枚灵石。'),[])
})

test('省略给的独立付款和相邻的撤销说明按原始笔次处理',()=>{
  const pay=input=>tradeIntent(input,before,player).orders.map(o=>[o.id,o.amount])
  for(const verb of ['另付','另付给']){
    const two='我先付给甲方三枚灵石作茶钱，'+verb+'乙方五枚灵石作路费。'
    assert.deepEqual(pay(two),[['A',3],['B',5]])
    for(const undo of ['算了，后一笔先不付。','算了，给乙方的路费先不付。','取消第二笔。后一笔先不付。','后一笔先不付。']){
      assert.deepEqual(pay(two+undo),[['A',3]],undo)
      assert.deepEqual(pay(two+undo+'另付乙方二枚灵石。'),[['A',3],['B',2]])
    }
    assert.deepEqual(pay(two+'算了，前一笔不付。'),[['B',5]])
    assert.deepEqual(pay(two+'算了，前一笔也不付。'),[])
    assert.deepEqual(pay(two+'取消后一笔，再取消上一笔。'),[])
    assert.deepEqual(pay(two+'两笔都不付。'),[])
    assert.deepEqual(pay(two+'算了，换成给乙方七枚灵石。'),[['A',3],['B',7]])
  }
})
