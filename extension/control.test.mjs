import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {fields,levels,officialRows,personalBook,validateBook,applyBook,listBook,editMemory,memoryRows,reviseArchive} from './cultivation-remake/src/control-data.mjs'
import {contentReference} from './cultivation-remake/src/snapshot.mjs'
import {createPlanDTurnSession,RULES_VERSION,createValleyState} from './cultivation-remake/src/slice-session.mjs'
const read=n=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const ref=contentReference(data,RULES_VERSION),rows=officialRows(data)
const node=rows.find(x=>x.node),person=rows.find(x=>x.kind==='person'&&x.id!==data.hanLore.id)
function added(kind,name){
  return {kind,name,id:'local-'+crypto.randomUUID(),parent:node.id,...kind==='person'&&{level:levels[0]},
    fields:Object.fromEntries(fields[kind].map(k=>[k,k==='身份'?'游医':'']))}
}
test('世界书按发行绑定，增删和改写只影响未登场目录与节点说明，原版不变',()=>{
  const before=JSON.stringify(data),book=personalBook(ref,'个人版')
  const npc=added('person','云栖小道'),place=added('place','流云居')
  const hide={kind:person.kind,id:person.id,name:person.name,deleted:true}
  book.entries=[npc,place,hide]
  const next=applyBook(data,book,ref).data
  assert.ok(next.npcCatalog.find(p=>p.name===npc.name))
  assert.ok(!next.npcCatalog.some(p=>p.id===person.id))
  assert.ok(officialRows(next).find(p=>p.id===node.id).fields.公开概述.includes(place.name))
  assert.ok(listBook(rows,book).find(x=>x.id===npc.id).changed)
  const current=applyBook(data,book,ref,{人物:{甲:{人物ID:person.id}}}).data
  assert.ok(current.npcCatalog.some(p=>p.id===person.id))
  assert.equal(applyBook(data,book,{...ref,releaseId:'换代'}).data,data)
  const previousStat=createValleyState(data)
  previousStat.人物.沈青舟.本局管理={book}
  const session=createPlanDTurnSession(data,{previousStat,playerInput:'上山'})
  const result=session.execPlannerTool('prepare_character',{id:npc.id})
  assert.ok(result.accepted,result.error)
  assert.equal(JSON.stringify(data),before)
})
test('个人副本拒绝错版、重名、伪造官方、脚本或管理字段，记忆改写校验原值',()=>{
  const book=personalBook(ref,'山海'),p=added('person','云雀')
  for(const row of [{...p,name:person.name},{...p,name:'__proto__'},{...p,level:'仙人'},{...p,parent:'missing'},
     {...p,fields:{...p.fields,寿元:0}},{...p,id:person.id},{...p,fields:{...p.fields,相貌:'<script>'}}])
    assert.throws(()=>validateBook({...book,entries:[row]},data,ref))
  assert.throws(()=>validateBook({...book,version:'x'},data,ref))
  const raw={events:[{floor:2,id:'x',knownBy:['a'],summary:'旧文'}]},[r]=memoryRows(raw)
  const op={...r,value:{...r.original,summary:'新文'}},newer=editMemory(raw,{},op)
  assert.throws(()=>editMemory(raw,newer,op))
  assert.throws(()=>editMemory(raw,{}, {...op,value:{...op.value,knownBy:[]}}))
  assert.deepEqual(reviseArchive(raw,newer).events[0].knownBy,['a'])
  assert.equal(reviseArchive(raw,newer).events[0].summary,'新文')
  assert.deepEqual(editMemory(raw,newer,{...op,before:newer[r.id],reset:true}),{})
  assert.equal(raw.events[0].summary,'旧文')
})
