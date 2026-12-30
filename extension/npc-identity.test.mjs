import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, readdirSync} from 'node:fs'
import {buildNpcCatalog} from './build-npcs.mjs'
import {parseYaml,createWorldSystem} from './cultivation-remake/lib/world/browser.mjs'
import {hashText} from '../prototype/settlement/mvu-commit.mjs'
import {createNpcRegistry,findNpc,installNpc} from './cultivation-remake/lib/npc/registry.mjs'
import {localWork} from './cultivation-remake/lib/npc/livelihood.mjs'

const read=path=>readFileSync(new URL(path, import.meta.url),'utf8')
const frozen=JSON.parse(read('../prototype/world/fanjie-local-ids.json'))
const domains=readdirSync(new URL('../lore/fanjie/',import.meta.url)).filter(f=>f.endsWith('.yaml')).sort()
  .map(file=>parseYaml(read('../lore/fanjie/'+file)))
const entries=buildNpcCatalog(domains)
const home='loc_fj_01_001', oldName='帕尔瓦娜', id=frozen[home+'/'+oldName]
function fixture() {
  const packs=structuredClone(domains)
  const nodes=packs.flatMap(p=>p.nodes)
  const origin=nodes.find(n=>n.id===home)
  const row=origin.roster.find(r=>r.npcId===id)
  return {packs,nodes,origin,row}
}

test('S2 历史地点编号均已写回，规划取同一目录，正文只见公开名册',()=>{
  const graph=JSON.parse(read('./cultivation-remake/data/fanjie_graph.json'))
  const world=createWorldSystem(graph,domains,entries)
  const ids=new Set()
  for(const [key,id] of Object.entries(frozen)){
    assert.equal('npc_local_'+hashText(key),id)
    assert.equal(ids.has(id),false)
    ids.add(id)
    const entry=entries.find(e=>e.id===id)
    const nodeId=entry.homeNodeId
    const source=domains.flatMap(d=>d.nodes).find(n=>n.id===nodeId)
    assert.equal(source.roster.find(r=>r.name===entry.name).npcId,id)
    const planner=world.tools.getLocation({nodeId,mode:'planner'}).node
    assert.deepEqual(planner.roster.find(r=>r.npcId===id).args,entry.args)
    const writer=world.tools.getLocation({nodeId,mode:'writer'}).node
    assert.ok(writer.publicRoster.some(line=>line.includes(entry.name)))
    assert.doesNotMatch(JSON.stringify(writer),/npc_local_|"npcId":/)
  }
  assert.equal(ids.size,53)
  assert.equal(JSON.stringify(entries),read('./cultivation-remake/data/characters.json'))
})

test('S2 改地志姓名或迁居不换 ID，新地点蓝图不得再从名字生成身份',()=>{
  const {packs,nodes,origin,row}=fixture()
  row.name=row.args.姓名='新名'
  assert.equal(buildNpcCatalog(packs).find(e=>e.name==='新名').id,id)
  origin.roster.splice(origin.roster.indexOf(row),1)
  const moved=nodes.find(n=>n.id!==home && n.roster?.length)
  moved.roster.push(row)
  const after=buildNpcCatalog(packs).find(e=>e.id===id)
  assert.equal(after.homeNodeId,moved.id)
  assert.equal(after.name,'新名')
  delete row.npcId
  assert.throws(()=>buildNpcCatalog(packs),/填写 npcId/)
})

test('S2 原位错绑、重复姓名、重复 ID、人物书与名册冲突均在打包前被拦截',()=>{
  const {packs,origin,row}=fixture()
  row.npcId='npc_local_another'
  assert.throws(()=>buildNpcCatalog(packs),/原地点人物 ID 不符/)
  row.npcId=id
  const duplicate=structuredClone(row)
  origin.roster.push(duplicate)
  assert.throws(()=>buildNpcCatalog(packs),/重复绑定姓名/)
  duplicate.name=duplicate.args.姓名='另一位长老'
  assert.throws(()=>buildNpcCatalog(packs),/重复人物 ID/)
  origin.roster.pop()
  origin.roster.find(r=>r.mode==='preset').npcId=id
  assert.throws(()=>buildNpcCatalog(packs),/人物书与名册 ID 冲突/)
})

test('S2 目录更名后原档仍按本局姓名取衣装、交易和生死，同名接任者不会取得旧身份',()=>{
  const {packs,origin,row}=fixture()
  const before=entries.find(e=>e.id===id)
  const nextName='新名'
  row.name=row.args.姓名=nextName
  const after=buildNpcCatalog(packs).find(e=>e.id===id)
  const successor={...before,id:'npc_other'}
  const save={人物:{}}
  const registry=catalog=>createNpcRegistry({catalog,save,seed:'current',outfit:(_,name)=>name+'的衣装',dead:p=>!!p.已故})
  const a=registry([before])
  a.execute('prepare_character',{id},save)
  installNpc(save,a.drafts.get(id))
  const original=save.人物[oldName]
  original.身份=['原档私有身份']
  original.npc信息.关系='故人'
  const archive=structuredClone(save)
  const b=registry([after,successor])
  assert.equal(b.execute('search_character',{query:nextName},save).items[0].id,id)
  assert.equal(b.execute('search_character',{query:'原档私有身份'},save).total,1)
  const result=b.execute('prepare_character',{id},save)
  assert.equal(result.name,oldName)
  assert.equal(result.已登场,true)
  assert.equal(result.着装,oldName+'的衣装')
  assert.equal(result.关系,'故人')
  assert.equal(b.drafts.size,0)
  assert.equal(after.name,nextName)
  const action=b.actionParticipants({npcName:oldName},save,[])
  assert.deepEqual(action.involved,[id])
  assert.equal(b.execute('get_character',{id:successor.id},save).已登场,false)
  assert.throws(()=>b.execute('prepare_character',{id:successor.id},save),/其他 ID 冲突/)
  const record={最后确认地点:{节点:home},安排:{生产方向:[]}}
  assert.equal(localWork(original,record,b.entries.get(id),{[home]:origin}).职务,after.role)
  row.npcId=successor.id
  assert.equal(localWork(original,record,b.entries.get(id),{[home]:origin}).职务,undefined)
  assert.deepEqual(save,archive)
  original.已故=true
  assert.throws(()=>b.execute('prepare_character',{id},save),/已故/)
  assert.equal(b.execute('get_character',{id:successor.id},save).已故,undefined)
})

test('S2 不从重复 ID 中挑第一位，不把缺少编号的 NPC 当作空 ID 的查询结果',()=>{
  const save={人物:{甲:{人物ID:id,npc信息:{}},乙:{人物ID:id,npc信息:{}},丙:{npc信息:{}}}}
  assert.throws(()=>findNpc(save,id),/无法唯一识别/)
  assert.equal(findNpc(save,undefined),undefined)
  assert.throws(()=>createNpcRegistry({save}),/无法唯一识别/)
  assert.throws(()=>createNpcRegistry({catalog:[{id},{id}],save:{人物:{}}}),/目录 ID 重复/)
})
