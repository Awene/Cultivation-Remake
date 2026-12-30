import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {parseYaml,createWorldSystem} from '../world/browser.mjs'
import {createNpcRegistry,installNpc,findNpc} from '../npc/registry.mjs'
import {projectWorld} from './workshop-world.mjs'

const dir=new URL('../../lore/fanjie/',import.meta.url)
const loreDomains=readdirSync(dir).filter(n=>n.endsWith('.yaml')).sort().map(n=>parseYaml(readFileSync(new URL(n,dir),'utf8')))
const read=file=>JSON.parse(readFileSync(new URL('../../extension/cultivation-remake/data/'+file+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains,npcCatalog:read('characters'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const ferry={id:'river:ferry',name:'临水渡',from:'loc_fj_04_001',brief:'渡船往来。'}
const pilot={id:'river:pilot',name:'沈棹',home:ferry.id,role:'船师',manner:'话音爽利。',summary:'熟悉渡船。'}
const build=person=>projectWorld(data,{places:[ferry],persons:[person]})
const registry=(catalog,save)=>createNpcRegistry({catalog,save,seed:'本地试航',outfit:()=>'',dead:()=>false})

test('渡口按接入节点取得辰州归属，双向通商，地志与人物规划对齐，基础数据保持独立',()=>{
  const before=JSON.stringify(data)
  const result=build({...pilot,tool:'other',args:{L:7},importance:'核心人物'})
  const {rawGraph,loreDomains,npcCatalog}=result
  assert.equal(loreDomains.length,17)
  const {tools,lore}=createWorldSystem(rawGraph,loreDomains,npcCatalog)
  const here=tools.getLocation({nodeId:ferry.id})
  assert.equal(here.domain.name,'辰州')
  assert.equal(here.node.isPlaceholder,false)
  assert.equal(here.node.roster[0].npcId,pilot.id)
  assert.equal(here.node.roster[0].tool,'generate_character')
  const entry=npcCatalog.find(e=>e.id===pilot.id)
  assert.deepEqual(here.node.roster[0].args,entry.args)
  assert.equal(entry.args.L,1.4)
  assert.equal(entry.importance,'普通人物')
  const publicNode=tools.getLocation({nodeId:ferry.id,mode:'writer'}).node
  assert.equal(publicNode.overview,ferry.brief)
  assert.deepEqual(publicNode.publicRoster,['船师·沈棹（熟悉渡船。）'])
  assert.equal(publicNode.roster,undefined)
  assert.equal(tools.validateLocationUpdate({节点:ferry.id}).value.地域,'04 · 辰州')
  for (const [fromNodeId,toNodeId] of [[ferry.from,ferry.id],[ferry.id,ferry.from]]) {
    const route=tools.queryTravel({fromNodeId,toNodeId})
    assert.equal(route.commercial.reachable,true)
    assert.equal(route.commercial.usedRestricted,false)
    assert.ok(route.commercial.totalG>0)
  }
  assert.deepEqual(lore.validation.errors,[])
  for (const key of Object.keys(data)) assert.notEqual(result[key],data[key])
  assert.equal(JSON.stringify(data),before)
})

test('船师实际生成并建档，改做派不重建旧人，同职接任者独立登场',()=>{
  const save={人物:{}}
  const first=build(pilot)
  const r=registry(first.npcCatalog,save)
  assert.equal(r.execute('search_character',{nodeId:ferry.id},save).items[0].id,pilot.id)
  const initial=r.execute('prepare_character',{id:pilot.id},save)
  assert.equal(initial.性格,pilot.manner)
  assert.deepEqual(save.人物,{})
  installNpc(save,r.drafts.get(pilot.id))
  const saved=findNpc(save,pilot.id)
  saved.npc信息.关系='故人'
  const archive=structuredClone(saved)
  const changed=build({...pilot,manner:'言简意赅。'})
  const next=registry(changed.npcCatalog,save)
  assert.equal(next.entries.get(pilot.id).layers.public.manner,'言简意赅。')
  assert.equal(next.execute('prepare_character',{id:pilot.id},save).关系,'故人')
  assert.equal(next.drafts.size,0)
  const fresh={人物:{}}
  assert.equal(registry(changed.npcCatalog,fresh).execute('prepare_character',{id:pilot.id},fresh).性格,'言简意赅。')
  const comparable=structuredClone(changed)
  comparable.npcCatalog.find(e=>e.id===pilot.id).layers.public.manner=pilot.manner
  assert.deepEqual(comparable,first)
  const heir={...pilot,id:'river:heir',name:'陈舟'}
  const current=registry(build(heir).npcCatalog,save)
  assert.equal(current.execute('prepare_character',{id:heir.id},save).已登场,false)
  installNpc(save,current.drafts.get(heir.id))
  assert.equal(findNpc(save,heir.id).npc信息.关系,'初见')
  assert.deepEqual(findNpc(save,pilot.id),archive)
})

test('缺少接入点、缺少常驻地或编号冲突时拒绝投影',()=>{
  assert.throws(()=>projectWorld(data,{places:[{...ferry,from:'river:absent'}]}),/接入地点/)
  assert.throws(()=>projectWorld(data,{persons:[pilot]}),/常驻地志/)
  assert.throws(()=>build({...pilot,id:ferry.id}),/编号/)
})
