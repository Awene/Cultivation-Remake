// 只有随扩展静态登记的入口能执行。文件清单、个人资料和恢复包均不能指向模块。
import { createPlanDTurnSession,RULES_VERSION } from './slice-session.mjs'
import { buildOpening } from './opening-state.mjs'
import { classifyStat,decodeStat,encodeStat } from './save-codec.mjs'
import { SAVE_SCHEMA,pinReference,contentReference } from './snapshot.mjs'
import { TransportError } from './transport.mjs'

export const shellVersion='0.1.0'
export const dataFiles=Object.freeze({rawGraph:'fanjie_graph',loreDomains:'lore_domains',
  hanPreset:'preset_han',hanLore:'lore_han',npcCatalog:'characters'})
const encoder=new TextEncoder()
export const bytesOf=value=>encoder.encode(JSON.stringify(value))
export async function sha256(bytes) {
  const buffer=await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(buffer),b=>b.toString(16).padStart(2,'0')).join('')
}
function freeze(value) {
  if (value && typeof value==='object' && !Object.isFrozen(value)) {
    for(const item of Object.values(value)) freeze(item)
    Object.freeze(value)
  }
  return value
}
function fail(message,code='RELEASE_MISSING') {throw new TransportError(code,message+'。保留原档，可导出后补齐原版。')}
const engines=new WeakMap()
export const planD=Object.freeze({createPlanDTurnSession,buildOpening,decodeStat,encodeStat,classifyStat,
  preview:({npcCatalog,rawGraph})=>({catalog:npcCatalog.map(({name,title,aliases})=>({name,title,aliases})),places:rawGraph.nodes})})
export const engineFor=data=>engines.get(data)??planD

// 同一结构供离线打包与隔离验收。只使用固定文件名和规范化 JSON 字节，换行差异不影响内容身份。
export async function describeRelease(data,{name='本格修仙 · 开发版',engineId='plan-d',engineVersion='0.1.0',
  rulesVersion=RULES_VERSION,generation=1,entryRevision='0.1',implementation='dev',changes='完整快照与人物固定编号'}={}) {
  const files={}
  for (const key of Object.keys(dataFiles)) {
    if (data[key]==null) fail('缺少资料 '+key,'CONTENT_MISSING')
    const bytes=bytesOf(data[key])
    files[key]={bytes:bytes.length,sha256:await sha256(bytes)}
  }
  const contentVersion=await sha256(bytesOf(files))
  const spec={engineId,engineVersion,rulesVersion,contentVersion,entryRevision,generation,implementation,
    api:1,saveSchema:SAVE_SCHEMA,recoveryVersion:1,files}
  const manifestHash=await sha256(bytesOf(spec))
  return freeze({...spec,manifestHash,releaseId:'official/'+manifestHash,contentSetId:'base/'+contentVersion,name,changes})
}
export async function readBundle(baseUrl) {
  return Object.fromEntries(await Promise.all(Object.entries(dataFiles).map(async ([k,file])=>{
    const res=await fetch(new URL('data/'+file+'.json',baseUrl),{cache:'no-store'})
    if (!res.ok) fail('资料缺失 '+file,'CONTENT_MISSING')
    return [k,await res.json()]
  })))
}
export async function verifyBundle(data,m) {
  const checked=await describeRelease(data,m)
  if (m.saveSchema!==checked.saveSchema || m.recoveryVersion!==checked.recoveryVersion || m.api!==checked.api ||
      checked.manifestHash!==m.manifestHash || checked.releaseId!==m.releaseId ||
      checked.contentSetId!==m.contentSetId || m.contentVersion!==checked.contentVersion ||
      Object.keys(dataFiles).some(key=>checked.files[key].sha256!==m.files?.[key]?.sha256 ||
        checked.files[key].bytes!==m.files[key].bytes)) fail('版本或资料校验不符','CONTENT_CHANGED')
  contentReference(data,m.rulesVersion)
  return checked
}

export function createReleases({entries,currentGeneration,initial,migrations=[], legacyId=initial,settings={},save=()=>{},shell=shellVersion,shelf}) {
  const registry=new Map(),cache=new Map()
  for (const {manifest,engine,load} of entries) {
    const m=freeze(structuredClone(manifest))
    if (!m.releaseId || registry.has(m.releaseId) || !Number.isInteger(m.generation) || m.generation<1)
      fail('发行登记无效或重号')
    registry.set(m.releaseId,{manifest:m,engine,load})
  }
  const defaultId=()=>settings.newGameRelease??initial
  let warning=''
  function matchingEngine(m) {
    // 旧清单只能选择已经由此扩展静态登记且实现和规则均未改变的代码。
    return entries.find(({manifest:p})=>['implementation','engineId','engineVersion','rulesVersion','generation','api','recoveryVersion','saveSchema']
      .every(key=>p[key]===m[key]))?.engine
  }
  function registerCached(m) {
    if (!m?.releaseId || registry.has(m.releaseId) || !shelf || m.generation>currentGeneration || currentGeneration-m.generation>1) return
    const engine=matchingEngine(m)
    if(engine) registry.set(m.releaseId,{manifest:freeze(structuredClone(m)),engine,load:()=>shelf.load(m),local:true})
  }
  const ready=(async()=>{
    if(!shelf)return
    try { for(const m of await shelf.list())registerCached(m) }
    catch {warning='本地版本库不可用，请保留离线备份。'}
  })()
  function requireRelease(ref) {
    const id=typeof ref==='string'?ref:ref?.manifestHash?ref.releaseId:ref?legacyId:defaultId()
    const entry=registry.get(id)
    if (!entry) fail('未安装所需发行')
    const {manifest:m,engine}=entry
    if (ref && typeof ref==='object' && ref.saveSchema && !ref.manifestHash &&
        (ref.releaseId!=='remake-dev/'+m.rulesVersion || ref.rulesVersion!==m.rulesVersion)) fail('未找到开发档对应的原版')
    if (ref?.manifestHash && (ref.manifestHash!==m.manifestHash || ref.contentSetId!==m.contentSetId ||
        ref.rulesVersion!==m.rulesVersion || ref.saveSchema!==m.saveSchema)) fail('存档和已安装发行不符','CONTENT_CHANGED')
    if (!engine || currentGeneration-m.generation<0 || currentGeneration-m.generation>1 ||
        m.api!==1 || m.saveSchema!==SAVE_SCHEMA || m.recoveryVersion!==1) fail('当前插件不支持该代内核','RELEASE_UNSUPPORTED')
    return entry
  }
  function load(ref) {
    const entry=requireRelease(ref),{manifest:m}=entry
    const legacy=!!ref?.saveSchema && !ref.manifestHash
    const key=m.manifestHash+(legacy?'/legacy':'')
    if (!cache.has(key)) {
      const promise=(async()=>{
        let data
        try {
          data=structuredClone(await entry.load())
          await verifyBundle(data,m)
        } catch(err) {
          if (!shelf || entry.local) throw err
          try {data=await shelf.load(m);await verifyBundle(data,m)}
          catch {throw err}
        }
        if(shelf && !entry.local) {
          try {await shelf.keep(m,data)}
          catch {warning='本地未能保留整套资料，更新前请先导出离线备份。'}
        }
        freeze(data)
        if (!legacy) pinReference(data,m)
        engines.set(data,entry.engine)
        return data
      })()
      cache.set(key,promise)
      promise.catch(()=>{if (cache.get(key)===promise) cache.delete(key)})
    }
    return cache.get(key)
  }
  return Object.freeze({shell,defaultId,ready,warning:()=>warning,
    load:shelf?ref=>ready.then(()=>load(ref)):load,describe:ref=>requireRelease(ref).manifest,
    upgrades(ref) {
      const from=requireRelease(ref).manifest
      return migrations.filter(route=>route.from===from.releaseId).flatMap(route=>{
        const to=registry.get(route.to)?.manifest
        if (!to || to.releaseId===from.releaseId || !['engineId','generation','rulesVersion','implementation','saveSchema',
          'engineVersion'].every(k=>from[k]===to[k]))return []
        return [{id:to.releaseId,label:to.name,summary:route.summary}]
      })
    },
    supports:m=>!!matchingEngine(m) && currentGeneration>=m.generation && currentGeneration-m.generation<=1,
    async restoreContent(manifest,data) {
      if (!shelf || !registry.has(manifest?.releaseId) || !matchingEngine(manifest) || currentGeneration<manifest.generation || currentGeneration-manifest.generation>1)
        fail('未登记该版本的官方实现','RELEASE_UNSUPPORTED')
      const checked=await verifyBundle(data,manifest)
      await shelf.keep(checked,data)
      registerCached(checked)
    },
    list:()=>[...registry.values()].map(({manifest:m})=>m),
    rememberFirst(ref) {
      if (settings.newGameRelease!=null || !registry.has(ref?.releaseId)) return
      settings.newGameRelease=ref.releaseId
      try {save()}catch {warning='未能保存新局偏好，请在设置中重新选择。'}
    },
    async choose(id) {
      await ready
      await load(id)
      settings.newGameRelease=id
      save()
    },
    // 只失效下次解析，正在进行的回合继续持有原对象。
    invalidate(id) {
      const m=registry.get(id)?.manifest
      if (m) {cache.delete(m.manifestHash);cache.delete(m.manifestHash+'/legacy')}
    }
  })
}
