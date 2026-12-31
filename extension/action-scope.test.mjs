import assert from 'node:assert/strict'
import test from 'node:test'
import {authorizeWear} from './cultivation-remake/src/wear-intent.mjs'
import {authorizePill} from './cultivation-remake/src/practice-receipts.mjs'
import {authorizeProduction,planProduction} from './cultivation-remake/src/production-receipts.mjs'
import {allowMeditation} from './cultivation-remake/src/meditation-intent.mjs'
import {handovers,handoverIntent} from './cultivation-remake/src/item-handover.mjs'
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
