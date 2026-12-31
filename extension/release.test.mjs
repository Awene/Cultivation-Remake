import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,readFileSync,mkdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {describeRelease,createReleases,planD,verifyBundle} from './cultivation-remake/src/release-context.mjs'
import {contentReference} from './cultivation-remake/src/snapshot.mjs'
import {checkBuildInputs,engineSources} from './build-release.mjs'

const data={rawGraph:{nodes:[{id:'n'}]},loreDomains:[{}],npcCatalog:[{name:'甲'}],hanPreset:{},hanLore:{}}
const alt={...data,npcCatalog:[{name:'乙'}]}
const a=await describeRelease(data),b=await describeRelease(alt)
const row=(manifest,source)=>({manifest,load:async()=>source,engine:planD})

test('S3 外层换版不改变新局默认和已有局，乱序返回、故障重试不污染其他组合',async()=>{
  const settings={newGameRelease:a.releaseId},gate=Promise.withResolvers()
  const entries=[{...row(a,data),load:()=>gate.promise},row(b,alt)]
  const reg=createReleases({initial:b.releaseId,entries,currentGeneration:1,settings,shell:'外层乙'})
  const slow=reg.load()
  await reg.choose(b.releaseId)
  assert.equal((await reg.load()).npcCatalog[0].name,'乙')
  gate.resolve(data)
  const result=await slow
  assert.equal(result.npcCatalog[0].name,'甲')
  assert.throws(()=>{result.npcCatalog[0].name='非法覆盖'})
  const pinned=contentReference(result)
  const cold=createReleases({initial:b.releaseId,currentGeneration:1,entries,settings,shell:'外层丙'})
  assert.deepEqual((await cold.load(pinned)),data)
  assert.deepEqual((await cold.load()),alt)
  const missing=createReleases({initial:b.releaseId,entries:entries.slice(1),currentGeneration:1})
  assert.throws(()=>missing.load(pinned),{code:'RELEASE_MISSING'})
  await assert.rejects(verifyBundle(alt,a),{code:'CONTENT_CHANGED'})
  let bad=true
  const repaired=createReleases({entries:[{...row(a,data),load:()=>bad?alt:data}],initial:a.releaseId,currentGeneration:1})
  await assert.rejects(repaired.load(),{code:'CONTENT_CHANGED'})
  bad=false
  assert.deepEqual(await repaired.load(),data)
})

test('S3 官方兼容代只开放当前和前一代，缺实现或未来格式禁止运行',async()=>{
  const [g2,g3]=await Promise.all([2,3].map(generation=>describeRelease(data,{generation})))
  const reg=createReleases({entries:[row(a,data),row(g2,data),row(g3,data)],initial:g3.releaseId,currentGeneration:3})
  assert.throws(()=>reg.load(a.releaseId),{code:'RELEASE_UNSUPPORTED'})
  assert.deepEqual(await reg.load(g2.releaseId),data)
  const noEngine=createReleases({entries:[{manifest:g3}],initial:g3.releaseId,currentGeneration:3})
  assert.throws(()=>noEngine.load(),{code:'RELEASE_UNSUPPORTED'})
  assert.throws(()=>reg.load({...g2,saveSchema:99}),{code:'CONTENT_CHANGED'})
  assert.throws(()=>createReleases({entries:[row(a,data),row(a,data)]}),/重号/)
})

test('S3 隔离构建会拦下旧图谱和旧规则，不把它们签成新发行',()=>{
  const tmp=mkdtempSync(join(tmpdir(),'remake-release-'))
  mkdirSync(join(tmp,'data'))
  mkdirSync(join(tmp,'lib','npc'),{recursive:true})
  writeFileSync(join(tmp,'data','fanjie_graph.json'),'{}')
  assert.throws(()=>checkBuildInputs('.',tmp),/凡界图谱/)
  for(const name of ['fanjie_graph','preset_han','lore_han'])
    writeFileSync(join(tmp,'data',name+'.json'),readFileSync(new URL('./cultivation-remake/data/'+name+'.json',import.meta.url)))
  writeFileSync(join(tmp,'lib','npc','registry.mjs'),'// 旧版')
  assert.throws(()=>checkBuildInputs('.',tmp),/规则镜像/)
})

test('S3 面板行动、规划循环和结算依赖必须改变发行身份，绘制和网络适配仍属外层',()=>{
  const source=new URL('./cultivation-remake/src/',import.meta.url)
  const inputs=changed=>engineSources(file=>readFileSync(new URL(file,source),'utf8')+(file===changed?'\n// 新实现':''))
  const initial=inputs()
  for(const name of ['plan-input','tool-loop','story-facts','settlement-description','production-panel','world-rules','folio-edit'])
    assert.notEqual(inputs(name+'.mjs')[name],initial[name],name)
  for(const name of ['transport','asset-ui'])assert.deepEqual(inputs(name+'.mjs'),initial)
})

test('S3 同一实现从旧版资料库冷启动，拒绝把不同内核当历史版恢复',async()=>{
  const settings={},store=new Map()
  const shelf={list:async()=>[...store.values()].map(x=>x.manifest),
    keep:async(manifest,data)=>store.set(manifest.releaseId,{manifest,data}),
    load:async m=>structuredClone(store.get(m.releaseId).data)}
  const old=createReleases({entries:[row(a,data)],currentGeneration:1,initial:a.releaseId,settings,shelf})
  const ref=contentReference(await old.load())
  old.rememberFirst(ref)
  const next=createReleases({entries:[row(b,alt)],currentGeneration:1,initial:b.releaseId,settings,shelf})
  await next.ready
  assert.equal(next.defaultId(),a.releaseId)
  assert.deepEqual(await next.load(),data)
  await next.choose(b.releaseId)
  assert.deepEqual(await next.load(ref),data)
  const other=await describeRelease(alt,{implementation:'new'})
  const future=createReleases({entries:[row(other,alt)],currentGeneration:1,initial:other.releaseId,settings,shelf})
  await assert.rejects(future.load(ref),{code:'RELEASE_MISSING'})
  await assert.rejects(future.restoreContent(a,data),{code:'RELEASE_UNSUPPORTED'})
})
