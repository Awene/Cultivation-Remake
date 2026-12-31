import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { levels, managementOptions } from '../../../prototype/npc/importance.mjs'
import { gradeFields } from '../../../prototype/settlement/mvu-commit.mjs'
import '../../../extension/cultivation-remake/ui/private-profile.js'
import { snowArchive } from './生成人物档案.mjs'

const source=readFileSync(new URL('./人物试样.js',import.meta.url),'utf8')
const inventory=runInNewContext(readFileSync(new URL('./持有试样.js',import.meta.url),'utf8')+'\n;npcInventory')
const sample=runInNewContext(source+'\n;npcSample',{npcInventory:inventory,RemakePrivateProfile})
const people=[...sample.main,...sample.many()].map(p=>({...p,rawName:p.name}))

test('取公开档案白名单，隐藏预设外貌与私密资料，等级不抹除已公开文字',()=>{
  const facts=Object.fromEntries(Object.values(gradeFields).map(k=>[k,'据船家说，'+k]))
  for(const level of levels){
    const p=sample.visible('x',{称呼:'持伞人',重要性:level,外貌:'隐去',隐藏预设外貌:true,
      着装:'白衣',性格:'隐去',背景:'隐去',公开档案:{...facts,秘密:'隐去'}},{未公开: '隐去'})
    assert.ok(!JSON.stringify(p).includes('隐去'))
    assert.equal(p.clothes,'白衣')
    assert.equal(p.rank,undefined)
    assert.equal(p.favor,undefined)
    assert.deepEqual({可见身份:p.title,...p.publicFacts},facts)
  }
})
test('试排与常规名册分离，涵盖同名、长短档案、降级保留和明确好感为零',()=>{
  assert.equal(sample.main.length,10)
  assert.equal(people.length,1024)
  assert.equal(new Set(people.map(p=>p.id)).size,1024)
  assert.ok(people.every(p=>p.name&&!p.name.includes('undefined')&&levels.includes(p.importance)))
  assert.equal(people.filter(p=>p.name==='青衣客').length,2)
  const unknown=people.find(p=>p.name==='摇铃人')
  assert.ok(!unknown.title&&!unknown.sex&&!unknown.rank&&!unknown.appearance&&!unknown.relation)
  const past=people.find(p=>p.name==='许掌柜')
  assert.equal(past.importance,'普通人物')
  assert.match(past.publicFacts.身世片段,/据本人所述/)
  assert.equal(Object.keys(people.find(p=>p.name==='林小满').publicFacts).length,9)
  assert.ok(people.some(p=>p.favor===0))
  assert.ok(people.every(p=>!p.stats&&!p.secret&&!p.bag))
})
test('韩映雪开局没有分级叙述，模拟补录只显示通过交接和审核的字段',async()=>{
  const {snowProfiles}=await import('./生成人物档案.mjs')
  assert.deepEqual(JSON.parse(JSON.stringify(inventory.han.档案)),JSON.parse(JSON.stringify(snowProfiles())))
  const first=sample.snow('开局'),after=sample.snow('补录')
  assert.equal(first.favor,52)
  assert.equal(first.star,false)
  assert.equal(first.importance,'核心人物')
  assert.equal(Object.keys(first.publicFacts).length,0)
  assert.match(first.clothes,/飞雪重剑/)
  assert.deepEqual(Object.keys(after.publicFacts),['行事习惯','眼前所求','共同经历'])
  assert.match(after.publicFacts.眼前所求,/寒铁髓/)
  assert.equal(after.favor,first.favor)
})
const arts=runInNewContext(readFileSync(new URL('./功法试样.js',import.meta.url),'utf8')+'\n;artCatalog.records')
const slots=['武器一','武器二','头部','上装','下装','足部','外套','内衣','袜装','饰品一','饰品二'].map(k=>[k])
const project=(id,before=false,data=inventory[id])=>sample.belongings(people.find(p=>p.id===id),data,slots,arts,before)
test('人物详情取预设的根基和当楼读数，背景仍只用公开档案',()=>{
  const {人物}=JSON.parse(readFileSync(new URL('../../../data/presets/characters/npc_fj_04_002_韩映雪.json',import.meta.url)))
  const p=project('han')
  assert.equal(p.root,人物.灵根.五行.join(''))
  assert.equal(p.body,人物.体质.名称)
  assert.equal(p.grade,人物.体质.品阶)
  assert.deepEqual({...p.effects},人物.体质.效果)
  assert.deepEqual([...p.stats],['悟性','根骨','气感','机敏','神魂'].map(k=>人物.属性[k]))
  assert.deepEqual([...p.age],[人物.寿元.年龄,人物.寿元.寿命])
  assert.deepEqual([...p.meters],[41207,41207,49131,49131,8])
  assert.equal(p.story,'')
  assert.equal(Object.keys(p.publicFacts).length,0)
  assert.ok(!('生平' in inventory.han.详情))
  assert.equal(project('ji').body,'听澜剑骨')
  assert.equal(project('ji').root,'水金')
})
test('元阴元阳分开取值，只选当楼已有的性器信息，不借用性别、关系或其他楼',()=>{
  const han=project('han'),ji=project('ji')
  assert.deepEqual({...han.essence},{元阴:true,元阳:null})
  const saved=snowArchive().人物.私密档案
  assert.deepEqual(JSON.parse(JSON.stringify(han.私密档案)),saved)
  assert.equal(han.anatomy.length,7)
  assert.equal(han.anatomy.at(-1)[1],saved.virginityNote.intact)
  assert.ok(!JSON.stringify(han.anatomy).includes(saved.virginityNote.lost))
  assert.deepEqual({...ji.essence},{元阴:null,元阳:false})
  assert.equal(ji.anatomy.length,0)
  assert.equal(project('ji',true).essence,undefined)
  assert.equal(project('ji',true).anatomy,undefined)
  assert.equal(project('xu').essence,undefined)
  for(const 元阴 of [true,false,null])for(const 元阳 of [true,false,null]){
    const 私密档案={oral:'样例',秘密:'不应出现',virginityNote:{intact:'保有',lost:'已失'}}
    const p=project('ji',false,{详情:{体质:{元阴,元阳},寿元:{年龄:172},私密档案}})
    assert.deepEqual({...p.essence},{元阴,元阳})
    assert.deepEqual(Array.from(p.anatomy[0]),['口腔唇舌','样例'])
    assert.deepEqual(Array.from(p.anatomy,x=>x[1]),元阳===null?['样例']:['样例',元阳?'保有':'已失'])
    assert.equal(sample.traits({体质:{元阴,元阳},寿元:{年龄:17},私密档案}).anatomy.length,0)
  }
})
test('详情的缺项与未检测分开，旧楼不借当前楼的体质、五维和资源',()=>{
  const old=project('ji',true)
  assert.equal(old.root,'水金')
  assert.equal(old.body,undefined)
  assert.equal(old.meters,undefined)
  assert.equal(old.stats,undefined)
  assert.equal(project('xu').body,'青芽灵体')
  assert.equal(project('xu').meters,undefined)
  assert.equal(project('stranger').root,undefined)
  const p=project('stranger',false,{详情:{灵根:{品阶:'未检测',五行:['未知']},属性:{悟性:10},生平:'隐去'}})
  assert.equal(p.rootGrade,'未检测')
  assert.equal(p.stats,undefined)
  assert.ok(!JSON.stringify(p).includes('隐去'))
})
test('装备按穿戴与备用分开，功法按编号关联，旧楼只取本楼持有',()=>{
  const p=project('ji')
  assert.equal(p.gear[1][1],'照夜匕首')
  assert.equal(p.spares.length,1)
  assert.equal(p.spares[0].名称,'龙鳞纹道袍')
  assert.equal(p.moves.find(m=>m[4].id==='开局/功法/4')[1],'回澜剑式')
  assert.equal(p.moves.find(m=>m[1]==='凝霜诀')[3],'运转中')
  const old=project('ji',true)
  assert.equal(old.gear[1].length,1)
  assert.equal(old.spares.length,0)
  assert.ok(!old.moves.some(m=>m[1]==='回澜剑式'))
})
test('同名装备以实例区分完整度，未持有的物品、功法和未记录的灵石不显示',()=>{
  const data=structuredClone(inventory.ji)
  data.持有.装备.同款={...data.持有.装备.佩刃,完整度:15}
  data.战斗配装.装备栏.武器二='同款'
  delete data.持有.物品.寒玉
  data.持有.功法=[]
  const p=project('ji',false,data)
  assert.equal(p.gear[1][4],15)
  assert.equal(p.gear[1][5].id,'同款')
  assert.equal(p.spares.find(x=>x.id==='佩刃').完整度,96)
  assert.ok(!p.bag.some(x=>x[1]==='寒潭玉'))
  assert.equal(p.moves.length,0)
  assert.equal(project('xu').purse,undefined)
  assert.equal(project('stranger').bag,undefined)
})
test('韩映雪的签名覆写、装备栏、随身物品与功法来自同一预设',()=>{
  const p=project('han')
  assert.equal(p.gear[0][1],'飞雪重剑')
  assert.equal(p.gear.filter(g=>g[1]).length,4)
  assert.equal(p.spares.length,0)
  assert.equal(p.bag.length,2)
  assert.equal(p.moves.length,6)
  assert.equal(p.moves.find(x=>x[0]==='御物')[1],'飞雪御剑诀')
  assert.equal(p.purse,14059)
})
test('星标不生成指令，升降级和锁定逐人对照，重名或不安全的称呼不给指令',()=>{
  const list=people.concat([{...people[0],id:'invalid',rawName:'客人（甲）'}])
  const save={人物:Object.fromEntries(list.map(p=>[p.id,{人物ID:p.id,npc信息:{
    称呼:p.rawName,重要性:p.importance,重要性锁定:p.locked,特别关注:p.star
  }}]))}
  const official=managementOptions(save)
  for(const p of list){
    const expected=official.find(x=>x.id===p.id).actions.filter(a=>a.follow==null).map(({title,...action})=>action)
    const commands=Array.from(sample.orders({...p},list),o=>({...o}))
    assert.deepEqual(commands,expected,p.name)
    if(commands.length)assert.deepEqual(new Set([p.importance,...commands.filter(a=>a.target).map(a=>a.target)]),new Set(levels))
  }
})
