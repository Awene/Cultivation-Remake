// 无清单的开发样本沿用 S2 摘要。正式装配的数据仅接受登记表核过的清单引用。
import { hashText } from '../lib/settlement/mvu-commit.mjs'
import { 标准 as stableJson } from '../lib/inventory/generate.mjs'
import { TransportError } from './transport.mjs'

export const SAVE_SCHEMA=1
const hash=value=>hashText(stableJson(value))
// 保持开发档已有的状态校验算法。楼号、候选下标和异步纪要不参与逻辑身份。
export const stateHash=slot=>hash([slot.stat_data,slot.remake_meta.memoryDelta,slot.remake_meta.panels])
export const operationId=()=>globalThis.crypto?.randomUUID?.() ??
  Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)

const references=new WeakMap()
const pinned=new WeakMap()
export function pinReference(data,manifest) {
  const {releaseId,rulesVersion,contentSetId,manifestHash}=manifest
  const ref={saveSchema:SAVE_SCHEMA,releaseId,rulesVersion,contentSetId,manifestHash,requiredCapabilities:Object.freeze([])}
  ref.dependencyHash=dependencyHash(ref)
  if (pinned.has(data) || !Object.isFrozen(data)) throw Error('发行数据必须独立且只读。')
  pinned.set(data,Object.freeze(ref))
  return ref
}
const sources=['rawGraph','loreDomains','npcCatalog','hanPreset','hanLore']
const release=rules=>'remake-dev/'+rules
const dependencyHash=({saveSchema,releaseId,rulesVersion,contentSetId,requiredCapabilities,manifestHash})=>
  hash([saveSchema,releaseId,rulesVersion,contentSetId,requiredCapabilities,...manifestHash?[manifestHash]:[]])

// 只检查五份运行数据。缓存按对象与其内容共同判定，不能让原地替换的资料沿用旧摘要。
export function contentReference(data,rulesVersion) {
  if (!data?.rawGraph?.nodes?.length || !data.loreDomains?.length || !data.npcCatalog?.length ||
      !data.hanPreset || !data.hanLore)
    throw new TransportError('CONTENT_MISSING','随附资料不完整，请恢复原版资料。')
  if (pinned.has(data)) return pinned.get(data)
  const material=sources.map(k=>data[k])
  const text=JSON.stringify(material), previous=references.get(data)
  if (previous?.text===text && previous.ref.rulesVersion===rulesVersion) return previous.ref
  const ref={saveSchema:SAVE_SCHEMA,releaseId:release(rulesVersion),rulesVersion,
    contentSetId:'bundled/'+hash(material),requiredCapabilities:Object.freeze([])}
  ref.dependencyHash=dependencyHash(ref)
  Object.freeze(ref)
  references.set(data,{text,ref})
  return ref
}

export function makeBinding(ref,parent,source='turn') {
  return Object.freeze({...ref,candidateId:operationId(),source,
    parentCandidateId:parent?.candidateId??null,parentRevision:parent?.bindingHash??parent?.statHash??null})
}

const has=(obj,key)=>Object.hasOwn(obj,key)
export function legacyMeta(meta) {
  return !meta || !['saveSchema','candidateId','parentCandidateId','parentRevision','bindingHash','contentSetId',
    'dependencyHash','manifestHash','requiredCapabilities','releaseId','revision','changes'].some(key=>has(meta,key))
}
const unsupported=message=>{throw new TransportError('UNSUPPORTED_SCHEMA',message+'。请保留原档并导出。')}
const invalid=()=>{throw new TransportError('SNAPSHOT_CHANGED','候选身份、修订或依赖校验不符，已停止写入。')}

export function assertBinding(binding,rulesVersion,ref) {
  if (binding?.saveSchema!==SAVE_SCHEMA) unsupported('无法识别此快照格式')
  if (!Array.isArray(binding.requiredCapabilities) || binding.requiredCapabilities.length)
    unsupported('此档需要当前插件不支持的能力')
  if (!binding.candidateId || !['opening','turn'].includes(binding.source) ||
      !['candidateId','releaseId','contentSetId','rulesVersion'].every(k=>typeof binding[k]==='string' && binding[k]) ||
      !['parentCandidateId','parentRevision'].every(k=>binding[k]===null || typeof binding[k]==='string') ||
      binding.dependencyHash!==dependencyHash(binding)) invalid()
  if (has(binding,'manifestHash')) {
    if (!/^[0-9a-f]{64}$/.test(binding.manifestHash)) invalid()
  } else if (rulesVersion && (binding.rulesVersion!==rulesVersion || binding.releaseId!==release(rulesVersion)))
    throw new TransportError('RELEASE_CHANGED','当前规则与原档不一致，请使用原版继续。')
  if (ref && (binding.dependencyHash!==ref.dependencyHash || binding.manifestHash!==ref.manifestHash ||
      binding.releaseId!==ref.releaseId || binding.contentSetId!==ref.contentSetId || binding.rulesVersion!==ref.rulesVersion))
    throw new TransportError('CONTENT_CHANGED','当前插件资料与存档绑定的资料不同，请恢复原版。原档仍可查看与导出。')
}

// 逻辑标识和修订独立于宿主坐标。改号只改 meta.swipe，不能改变父子关系或原判定种子。
function seal(m) {
  return hash([m.dependencyHash,m.candidateId,m.parentCandidateId,m.parentRevision,m.source,
    m.operationId,m.commitVersion,m.inputHash,m.textHash,m.memoryParent,m.statHash,m.revision,m.changes])
}
export function bindSnapshot(meta,binding,op) {
  Object.assign(meta,binding,{operationId:op,revision:0,changes:[]})
  meta.bindingHash=seal(meta)
}

export function checkSnapshot(meta,rulesVersion,ref) {
  if (legacyMeta(meta)) return
  assertBinding(meta,rulesVersion,ref)
  if (!meta.operationId || !meta.commitVersion || !meta.statHash || !Array.isArray(meta.changes) ||
      meta.revision!==meta.changes.length || meta.bindingHash!==seal(meta)) invalid()
}

// 只记录允许编辑的字段，值的缺省、显式清空、false 和零分别保留。
function capture(person,path) {
  let value=person
  for (const key of path.split('.')) {
    if (value==null || !has(value,key)) return {present:false}
    value=value[key]
  }
  return {present:true,value:structuredClone(value)}
}
export function recordChange(meta,prior,{id,kind,paths},before,after) {
  if (legacyMeta(prior)) return
  checkSnapshot(prior)
  const fields=paths.map(path=>({path,before:capture(before,path),after:capture(after,path)}))
  const change={operationId:operationId(),kind,subject:id,effective:'after',fields,
    previousHash:prior.statHash,nextHash:meta.statHash}
  meta.changes=[...prior.changes,change]
  meta.revision=meta.changes.length
  meta.bindingHash=seal(meta)
}

export function assertParent(binding,parent) {
  if (binding.parentCandidateId!==(parent?.candidateId??null) ||
      binding.parentRevision!==(parent?.bindingHash??parent?.statHash??null)) invalid()
}

export function checkLineage(chat,end,rulesVersion,ref) {
  let previous
  const seen=new Set()
  for (let i=0;i<end;i++) {
    const msg=chat[i]
    if (!msg || msg.is_user || msg.is_system) continue
    const swipe=msg.swipe_id??0,meta=msg.variables?.[swipe]?.remake_meta
    if (!meta) continue
    if (!legacyMeta(meta)) {
      checkSnapshot(meta,rulesVersion,ref)
      if (meta.floor!==i || meta.swipe!==swipe || seen.has(meta.candidateId) ||
          meta.textHash!==hashText(msg.mes) || (meta.source==='opening' && i!==0)) invalid()
      assertParent(meta,previous)
      seen.add(meta.candidateId)
    } else if (previous?.candidateId) invalid()
    previous=meta
  }
}
