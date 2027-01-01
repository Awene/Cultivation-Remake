import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildOpening, openingMessage } from './cultivation-remake/src/opening-state.mjs'
import { degree, presetChoices, availablePoints, parseChoices, choiceVersion, isHome } from './cultivation-remake/ui/opening/choices.mjs'
import { acquire, generate, slots, slotType, suppliesCost } from './cultivation-remake/ui/opening/loadout.mjs'
import { rollBody } from './cultivation-remake/ui/opening/foundation.mjs'
import { newKit, kitCost, kitLabel, studyPlan, validateKit, changeStudy, renderStudy } from './cultivation-remake/ui/opening/study-kit.mjs'
import { relics, renderRelics, relicArt } from './cultivation-remake/ui/opening/relics.mjs'
import { painting } from './cultivation-remake/ui/opening/paintings.mjs'
import { hasRelic } from './cultivation-remake/lib/character/relics.mjs'
import { treasure } from './cultivation-remake/ui/opening/treasures.mjs'
import { choiceField } from './cultivation-remake/ui/opening/picker.mjs'
import { 大境界 } from './cultivation-remake/lib/balance/prices.mjs'
import { 品质表 } from './cultivation-remake/lib/economy/value.mjs'
import { moveCircle, validatePortrait } from './cultivation-remake/ui/opening/portrait.mjs'
import { 读数 } from './cultivation-remake/lib/combat/rules.mjs'
import { 建立功法索引 } from './cultivation-remake/lib/combat/arts.mjs'
import { 查阅典籍, 研读 } from './cultivation-remake/lib/growth/study.mjs'
import { 执行生产 } from './cultivation-remake/lib/crafting/tools.mjs'

const read=f=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+f+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),npcCatalog:read('characters')}
const reload=x=>JSON.parse(JSON.stringify(x))
const hero='柳听雪'
const choices=()=>({...presetChoices(1),name:hero,level:0})
const art={kind:'功法',type:'近身',title:'云卷式',element:'火',bias:'进攻',seed:36,realm:'炼气',quality:'凡',book:false}
const recipe={kind:'配方',type:'回春丹方',realm:'炼气',quality:'黄',book:false}

test('图鉴分开展示效果、五行、市价与开局点数，自填题名和描述只作文字',()=>{
  const html=treasure({name:'<青锋>',description:'<script>test</script>',key:'sword',rank:'玄',realm:'炼气',category:'装备',kind:'刀剑',
    effects:['每轮首次命中时，给目标施加 1 层印记。'],energy:{金:7,木:3,水:0},price:300,cost:6,heading:'装备效果'})
  assert.match(html,/&lt;青锋&gt;/)
  assert.doesNotMatch(html,/<script>|估价依据|undefined|NaN/)
  assert.match(html,/装备效果.*<strong>1<\/strong> 层印记/)
  assert.match(html,/金 7.*木 3/)
  assert.match(html,/开局花费 <b>6<\/b> 点.*市价 300 灵石/)
  const rail=choiceField('quality','品质',品质表.map(q=>[q,q+'品']),'玄')
  assert.equal(rail.match(/type="radio"/g).length,5)
  assert.match(rail,/value="玄" aria-label="玄品" checked/)
})

test('各境界开局配方按实际成品展示，保留装备的触发、附加状态和代价',()=>{
  const types=['回春丹方','回灵丹方','修为丹方','护盾符谱','刀剑铸谱','法衣图谱','养血酒方']
  for(const realm of 大境界)for(const quality of 品质表)for(const type of types){
    if(realm==='凡人'&&type==='修为丹方')continue
    const r=studyPlan({L:大境界.length-1,kit:{items:[{...recipe,type,quality,realm}]}}).rows[0]
    assert.doesNotMatch(r.effects.join(' '),/\[object Object\]|undefined|NaN/)
    if(type==='刀剑铸谱'&&quality==='地'&&realm==='金丹'){
      assert.match(r.effects.join(' '),/施加 1 层印记.*抵付.*受到的伤害增加/)
    }
  }
})

test('开局功法与配方独立计点，封存重算，不赠送随机功法，保留技艺与传本',()=>{
  const c=choices()
  const original=buildOpening(data,c).save.人物[hero]
  assert.deepEqual(c.kit,newKit())
  assert.deepEqual(original.持有.功法,[])
  assert.deepEqual(original.运转功法,{心法:null,身法:null,护体:null})
  assert.equal(kitLabel(c),'')
  c.kit.items=[art,{...art,type:'心法',title:'水月镜心诀',realm:'凡人',book:true,seed:11},
    recipe,{...recipe,type:'刀剑铸谱',realm:'凡人',quality:'凡',book:true}]
  assert.equal(kitCost(c),5)
  assert.equal(availablePoints(c),115)
  assert.match(kitLabel(c),/云卷式（已学）、《水月镜心诀》/)
  const restored=parseChoices(reload({版本:choiceVersion,选择:c}),data.rawGraph.nodes.filter(isHome))
  assert.deepEqual(restored.kit,c.kit)
  const opened=buildOpening(data,restored)
  const save=reload(openingMessage(opened,'本格修仙')).variables[0].stat_data
  const p=save.人物[hero],h=p.持有
  assert.deepEqual(p.运转功法,original.运转功法)
  assert.deepEqual(p.技艺,original.技艺)
  assert.deepEqual(h.功法.slice(0,-1),original.持有.功法)
  const arts=建立功法索引({...save,参战:{[hero]:{}}}).get(hero)
  assert.equal(arts.get(h.功法.at(-1)).名称,'云卷式')
  assert.equal(h.配方.length,1)
  assert.equal(Object.keys(h.物品).length,2)
  const books=查阅典籍(save,hero)
  assert.deepEqual(books.map(x=>x.类别),['功法','配方'])
  for(const b of books){
    const id=save.物品库[b.bookId].内容[b.类别+'ID']
    assert.ok(!h[b.类别].includes(id))
    const learned=研读(save,hero,{bookId:b.bookId}).save
    assert.ok(learned.人物[hero].持有[b.类别].includes(id))
  }
})

test('开局丹方能按原材料复刻，不附赠成品和用料，选购顺序不改变丹方',()=>{
  const c=choices()
  c.kit.items=[recipe]
  const label=kitLabel(c)
  c.kit.items.unshift({...recipe,type:'法衣图谱',book:true})
  assert.ok(kitLabel(c).endsWith(label))
  acquire(c.basket,generate({kind:'物品',form:'器具',craft:'炼丹',realm:'炼气',quality:'凡'},10,c.L),availablePoints(c))
  const {save}=buildOpening(data,c)
  const h=save.人物[hero].持有
  const [recipeId]=h.配方
  const {材料,产物ID}=save.配方库[recipeId]
  assert.equal(h.物品[产物ID],undefined)
  for(const id of 材料){
    assert.equal(h.物品[id],undefined)
    h.物品[id]=1
  }
  const out=执行生产(save,hero,'craft_batch',{step:1,recipeId})
  assert.equal(out.生产.产物ID,产物ID)
  assert.equal(out.save.人物[hero].持有.物品[产物ID],1)
})

test('封存拒绝越阶、伪造价格与定义、重复条目、占位物品和超支',()=>{
  const c=choices()
  for(const d of [{realm:'金丹'},{cost:0},{功法:{}},{book:1},{title:'<img>'},{kind:'特殊物品'},{seed:-1}]){
    c.kit.items=[{...art,...d}]
    assert.throws(()=>validateKit(c))
  }
  c.kit.items=[art,{...art,book:true}]
  assert.throws(()=>buildOpening(data,c),/只能选一次/)
  c.kit.items=[{...art,quality:'天'}]
  assert.throws(()=>buildOpening(data,{...c,level:4}),/点数不足/)
  c.kit.items[0].quality='凡'
  assert.equal(kitCost(c),2)
})


test('六档点数，标准档四门同阶凡品功法共用八点',()=>{
  assert.deepEqual(degree.map(x=>x[3]),[120,70,40,25,10,0])
  const c={...choices(),level:2}
  for(const type of ['心法','护体','身法','咒法']){
    changeStudy(c,'kit-add',0,{...art,type,title:type},availablePoints(c))
  }
  assert.equal(availablePoints(c),32)
  const ui=renderStudy(c,availablePoints(c),String)
  assert.equal(ui.match(/data-a="kit-view"/g)?.length,3)
  const {save}=buildOpening(data,c)
  const p=save.人物[hero]
  for(const [type,id] of Object.entries(p.运转功法))assert.equal(save.功法库[id].类型,type)
  assert.doesNotThrow(()=>读数(p,p.战斗配装,建立功法索引({...save,参战:{[hero]:{}}}).get(hero),save.物品库))
})

test('按目标难度实际配满 11 槽并学三门运转功法与两门招式，封存后战斗读取全部装备',()=>{
  for(const [level,quality,roots,body,gear,arts,balance] of [
    [0,'玄',['混沌'],'仙体',57,25,16],
    [1,'黄',['金'],'道体',35,15,4],
    [2,'凡',['金','木','水'],'灵体',24,10,0]
  ]){
    const c={...choices(),level,roots,elem:roots[0]}
    rollBody(c,body,8)
    for(const [i,slot] of slots.entries()){
      const item=generate({kind:'装备',realm:'炼气',quality,position:slotType(slot)},i,c.L)
      acquire(c.basket,item,availablePoints(c),slot)
    }
    assert.equal(suppliesCost(c.basket),gear)
    for(const type of ['心法','身法','护体','近身','咒法'])
      changeStudy(c,'kit-add',0,{...art,type,title:type,quality},availablePoints(c))
    assert.equal(kitCost(c),arts)
    assert.equal(availablePoints(c),balance)
    const restored=parseChoices(reload({版本:choiceVersion,选择:c}),data.rawGraph.nodes.filter(isHome))
    assert.equal(availablePoints(restored),balance)
    const {save}=buildOpening(data,restored),p=save.人物[hero]
    const known=建立功法索引({...save,参战:{[hero]:{}}}).get(hero)
    assert.equal(known.size,5)
    assert.equal(Object.values(p.运转功法).filter(Boolean).length,3)
    const equipped=读数(p,p.战斗配装,known,save.物品库).配装.按槽
    assert.equal(equipped.size,11)
    assert.ok(slots.every(slot=>equipped.has(slot)))
  }
})

test('开局按类别与品阶收费，每低一大境界减半进位，灵石市价和词条不影响扣点',()=>{
  for(const [i,quality] of ['凡','黄','玄','地','天'].entries()){
    const c=choices(),x={...art,quality}
    const cost=[2,3,5,8,12][i]
    c.kit.items=[x]
    assert.equal(kitCost(c),cost)
    x.book=true
    assert.equal(kitCost(c),cost)
    c.L=2.4
    assert.equal(kitCost(c),Math.ceil(cost/2))
    const weapon={kind:'装备',realm:'炼气',quality,position:'武器'}
    const price=[3,4,6,9,14][i]
    assert.equal(generate(weapon,12,1.4).cost,price)
    assert.equal(generate(weapon,35,2).cost,Math.ceil(price/2))
    const next=generate({...weapon,realm:'筑基'},12,2)
    assert.equal(next.cost,price)
    assert.equal(next.price,generate(weapon,12,1).price*10)
  }
})

test('试选 7 先核对旧单价再以新价建档，保留所学、灵器与原选项，不接受伪造价格',()=>{
  const c={...choices(),level:1,relic:relics[0].id}
  c.kit.items=[art]
  acquire(c.basket,generate({kind:'装备',position:'武器',realm:'炼气',quality:'黄'},7,1),availablePoints(c))
  const old=reload({版本:'月下问道试选7',选择:c,开局预算:{剩余:999}})
  const item=old.选择.basket.items[0]
  item.cost=10
  const towns=data.rawGraph.nodes.filter(isHome)
  const loaded=parseChoices(old,towns)
  assert.equal(item.cost,10)
  assert.equal(loaded.basket.items[0].cost,4)
  assert.equal(availablePoints(loaded),64)
  assert.equal(loaded.relic,c.relic)
  assert.deepEqual(loaded.kit,c.kit)
  assert.doesNotThrow(()=>buildOpening(data,loaded))
  assert.throws(()=>parseChoices({...old,版本:choiceVersion},towns),/资材/)
  item.cost=0
  assert.throws(()=>parseChoices(old,towns),/资材/)
})

test('最高预算可用满 120 份单点资材，超过 40 的堆叠可回读，切换到低预算拒绝建档',()=>{
  const c=choices(),bag=generate({kind:'灵石'},0,c.L)
  for(let n=0;n<120;n++)acquire(c.basket,bag,availablePoints(c))
  assert.equal(availablePoints(c),0)
  assert.throws(()=>acquire(c.basket,bag,0),/不足/)
  assert.equal(buildOpening(data,reload(c)).save.人物[hero].持有.灵石,12000)
  assert.throws(()=>buildOpening(data,{...c,level:1}),/点数不足/)
  c.basket.items[0].count++
  assert.throws(()=>buildOpening(data,c),/资材/)
})

test('同类自动运转首门已学，跳过典籍，退回后按原顺序递补，多门攻击招式与阵法同存',()=>{
  const c=choices()
  const item=(type,i,book=false)=>({...art,type,title:type+i,seed:21+i,book})
  c.kit.items=[item('心法',0,true),item('心法',1),item('心法',2),item('近身',1),item('近身',2),item('阵法',3)]
  assert.equal(studyPlan(c).slots.心法,1)
  const cost=kitCost(c)
  assert.throws(()=>changeStudy(c,'kit-equip',2))
  assert.equal(kitCost(c),cost)
  assert.match(kitLabel(c),/心法1（已学）、心法2（已学）/)
  const {save}=buildOpening(data,parseChoices(reload({版本:choiceVersion,选择:c}),data.rawGraph.nodes.filter(isHome)))
  const p=save.人物[hero],known=建立功法索引({...save,参战:{[hero]:{}}}).get(hero)
  assert.equal(known.size,5)
  assert.equal(known.get(p.运转功法.心法).名称,'心法1')
  assert.equal([...known.values()].filter(x=>x.类型==='近身').length,2)
  assert.equal([...known.values()].filter(x=>x.类型==='阵法').length,1)
  assert.ok(!('阵法' in p.运转功法))
  changeStudy(c,'kit-remove',1)
  const next=buildOpening(data,c).save
  assert.equal(next.功法库[next.人物[hero].运转功法.心法].名称,'心法2')
  assert.equal(kitCost(c),cost-2)
  assert.throws(()=>changeStudy(c,'kit-add',0,item('身法',4),1),/不足/)
})

test('旧试选按新价保留自选功法，凡人忽略整页记录及对应点数',()=>{
  const c=choices()
  c.kit.items=[art,{...art,title:'旧典',book:true},recipe]
  const {relic,portrait,...legacy}=c
  const restored=parseChoices({版本:'月下问道试选6',选择:{...legacy,flavor:'寒霜、穿透'}},data.rawGraph.nodes.filter(isHome))
  assert.deepEqual(restored,c)
  const mortal={...c,L:0,level:5}
  assert.equal(availablePoints(mortal),0)
  assert.equal(kitLabel(mortal),'')
  const {save}=buildOpening(data,mortal)
  const p=save.人物[hero]
  assert.deepEqual(p.持有.功法,[])
  assert.deepEqual(p.运转功法,{心法:null,身法:null,护体:null})
  assert.deepEqual(save.功法库,{})
  assert.deepEqual(p.持有.物品,{})
  assert.equal(!!p.持有.配方?.length,false)
  assert.throws(()=>changeStudy(mortal,'kit-add',0,art,100),/凡人/)
})

test('天地灵器免费单选或空选，首楼只为主角记录规则，不占行囊与装备栏',()=>{
  assert.deepEqual(relics.map(x=>x.id),['gu','furnace','ring','field'])
  const towns=data.rawGraph.nodes.filter(isHome),illustrations=new Set()
  for(const item of [null,...relics]){
    const selection={...choices(),level:5,relic:item?.id??''}
    const c=parseChoices(reload({版本:choiceVersion,选择:selection}),towns,data.npcCatalog)
    const opening=buildOpening(data,c),{save,prompt}=opening,p=save.人物[hero]
    const html=renderRelics(c)
    assert.equal(html.match(/aria-pressed="true"/g).length,1)
    assert.ok(html.includes('data-v="'+selection.relic+'" aria-pressed="true"'))
    assert.doesNotMatch(html,/照心璧|息壤珠|溯光晷|undefined/)
    const art=relicArt(c)
    assert.doesNotMatch(art,/undefined|NaN/)
    illustrations.add(art)
    assert.equal(art,'relic-'+(item?.id??'none'))
    assert.equal((html.match(/data-form="custom-/g)??[]).length,5)
    const name=item?.名称??'不携带'
    assert.equal(painting[art],'月下问道/画稿/天地灵器/'+name+'.webp')
    assert.equal(painting[art+'-wide'],item?.id==='ring'?undefined:'月下问道/画稿/天地灵器/'+name+'·横幅.webp')
    for(const path of [painting[art],painting[art+'-wide']].filter(Boolean)){
      const bytes=readFileSync(new URL('art/'+path,import.meta.url))
      assert.equal(bytes.toString('ascii',8,12),'WEBP')
    }
    assert.equal(availablePoints(c),0)
    assert.deepEqual(p.战斗配装.装备栏,{})
    assert.deepEqual(save.物品库,{})
    assert.deepEqual(p.持有.装备,{})
    assert.deepEqual(p.持有.物品,{})
    if(!item){
      assert.equal(save.天地灵宝,undefined)
      assert.doesNotMatch(prompt,/天地灵器/)
      continue
    }
    const floor=reload(openingMessage(opening,'本格修仙')).variables[0].stat_data
    assert.deepEqual(floor.天地灵宝,{来源:'官方开局',规则:2,标识:item.id})
    for(const {id} of relics)assert.equal(hasRelic(floor,hero,id),id===item.id)
    assert.ok(html.includes(item.名称)&&html.includes(item.intro))
    assert.ok(prompt.includes('天地灵器　'+item.名称))
    assert.ok(!prompt.includes(item.intro))
    assert.ok(!JSON.stringify(save).includes(item.intro))
  }
  assert.equal(illustrations.size,relics.length+1)
  for(const relic of ['别的灵器',{},['gu','ring'],{id:'ring',数量:900}]){
    assert.throws(()=>buildOpening(data,{...choices(),relic}),/天地灵器/)
  }
})

test('天地灵器与同名普通戒指独立，选择前后不改变已有配装或库存',()=>{
  const c=choices()
  const ring=generate({kind:'装备',position:'饰品',form:'戒指',name:'魔戒',realm:'炼气',quality:'凡'},7,c.L)
  acquire(c.basket,ring,availablePoints(c),'饰品一')
  const plain=buildOpening(data,reload(c)).save
  const blessed=buildOpening(data,reload({...c,relic:'ring'})).save
  assert.ok(plain.人物[hero].战斗配装.装备栏.饰品一)
  assert.equal(hasRelic(plain,hero,'ring'),false)
  assert.equal(hasRelic(blessed,hero,'ring'),true)
  assert.deepEqual(blessed.人物[hero].战斗配装,plain.人物[hero].战斗配装)
  assert.deepEqual(blessed.人物[hero].持有,plain.人物[hero].持有)
  assert.deepEqual(blessed.物品库,plain.物品库)
})

test('天地灵器拒绝旧占位标识与多选，忽略封存自填的名称和授权',()=>{
  const towns=data.rawGraph.nodes.filter(isHome)
  const load=relic=>parseChoices({版本:choiceVersion,选择:{...choices(),relic},天地灵器:'魔戒',
    天地灵宝:{来源:'官方开局',规则:2,标识:'ring'}},towns,data.npcCatalog)
  for(const relic of ['mirror','seed','dial',['gu','ring']]){
    assert.throws(()=>load(relic),/天地灵器/)
  }
  assert.equal(buildOpening(data,load('')).save.天地灵宝,undefined)
  assert.equal(buildOpening(data,load('gu')).save.天地灵宝.标识,'gu')
})

test('头像圆框约束在图内，立绘随封存与首楼保存，不写入角色变量',()=>{
  const image='data:image/webp;base64,'+readFileSync(new URL('./art/月下问道/画稿/九族主角/人族_女.webp',import.meta.url)).toString('base64')
  const p={image,w:1122,h:1402}
  moveCircle(p,-10,2000,250)
  assert.deepEqual([p.x,p.y,p.r],[250,1152,250])
  validatePortrait(p)
  const c={...choices(),portrait:p}
  assert.deepEqual(parseChoices({版本:'月下问道试选7',选择:c},data.rawGraph.nodes.filter(isHome)).portrait,p)
  const msg=reload(openingMessage(buildOpening(data,c),'本格修仙'))
  assert.deepEqual(msg.extra.remakePortrait,p)
  assert.ok(!JSON.stringify(msg.variables).includes('data:image'))
  for(const patch of [{x:0},{r:0},{r:1500},{w:10000},{image:'https://example.com/xxx'},{image:'data:image/svg+xml;base64,AAAA'}])
    assert.throws(()=>buildOpening(data,{...c,portrait:{...p,...patch}}),/立绘/)
})

test('开局清单合计四类所学，保留分类和退款，三种被动各取最先学会的一门',()=>{
  const c=choices()
  c.training={御物:3,医术:5}
  const book={...art,type:'心法',title:'初卷',book:true}
  const types=['心法','身法','护体']
  c.kit.items=[book,recipe,...[1,2].flatMap(i=>types.map(type=>({...art,type,title:type+i,seed:i+41})))]
  const html=renderStudy(c,availablePoints(c),String)
  assert.doesNotMatch(html,/技艺倾向|运转功法|改运|kit-equip|kit-slot|尚未运转/)
  for(const kind of ['全部','技艺','功法','配方','典籍'])assert.ok(html.includes('data-a="kit-filter" data-v="'+kind+'"'))
  assert.ok(html.includes('10 项 · '+(kitCost(c)+8)+' 点'))
  assert.match(html,/data-a="train-refund" data-v="御物"/)
  assert.equal((html.match(/data-a="kit-remove"/g)||[]).length,8)
  const {save}=buildOpening(data,c)
  for(const type of types)assert.equal(save.功法库[save.人物[hero].运转功法[type]].名称,type+1)
  assert.equal(save.人物[hero].持有.功法.length,6)
})
