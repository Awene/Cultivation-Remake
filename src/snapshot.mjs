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
    'dependencyHash','manifestHash','nextRelease','requiredCapabilities','releaseId','revision','changes'].some(key=>has(meta,key))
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
    m.operationId,m.commitVersion,m.inputHash,m.textHash,m.memoryParent,m.statHash,m.revision,m.changes,...m.nextRelease?[m.nextRelease]:[]])
}
export function bindSnapshot(meta,binding,op) {
  Object.assign(meta,binding,{operationId:op,revision:0,changes:[]})
  meta.bindingHash=seal(meta)
}

export const effectiveRef=meta=>meta?.nextRelease??meta

// 只在显式选中的迁移副本末端登记。旧回执、库存、提交版本及历史楼使用的发行不变。
export function planUpgrade(meta,ref) {
  checkSnapshot(meta)
  if (!meta?.manifestHash || meta.nextRelease || !ref?.manifestHash || meta.releaseId===ref.releaseId) invalid()
  const change={kind:'upgrade',operationId:operationId(),subject:'player',effective:'after',
    fields:[{path:'releaseId',before:{present:true,value:meta.releaseId},after:{present:true,value:ref.releaseId}}],
    previousHash:meta.statHash,nextHash:meta.statHash}
  const next={...meta,revision:meta.revision+1,changes:[...meta.changes,change],nextRelease:ref}
  next.bindingHash=seal(next)
  checkSnapshot(next)
  return next
}

export function checkSnapshot(meta,rulesVersion,ref) {
  if (legacyMeta(meta)) return
  assertBinding(meta,rulesVersion,ref)
  if (!meta.operationId || !meta.commitVersion || !meta.statHash || !Array.isArray(meta.changes) ||
      meta.revision!==meta.changes.length || meta.bindingHash!==seal(meta)) invalid()
  verifyFolioChanges(meta)
  const upgrades=meta.changes.filter(c=>c?.kind==='upgrade')
  if (has(meta,'nextRelease')) {
    const next=meta.nextRelease,field=upgrades[0]?.fields?.[0]
    if (!next?.manifestHash || next.saveSchema!==meta.saveSchema || upgrades.length!==1 ||
        field?.before?.value!==meta.releaseId || field?.after?.value!==next.releaseId ||
        next.releaseId===meta.releaseId) invalid()
    assertBinding({...next,source:'turn',candidateId:'transition',parentCandidateId:null,parentRevision:null})
  } else if (upgrades.length) invalid()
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

// 只用于已核验恢复点的副本改号。不能改接另一位父候选，也不重算原提交和判定。
export function rebindParent(meta,parentMeta,memoryParent) {
  checkSnapshot(meta)
  if (legacyMeta(meta) || meta.parentCandidateId!==(parentMeta?.candidateId??null)) invalid()
  if (parentMeta) {
    checkSnapshot(parentMeta)
    assertBinding(meta,meta.rulesVersion,effectiveRef(parentMeta))
  }
  const next={...meta,parentRevision:parentMeta?.bindingHash??null,memoryParent}
  next.bindingHash=seal(next)
  return next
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
      checkSnapshot(meta,rulesVersion,previous?.candidateId?effectiveRef(previous):undefined)
      if (meta.floor!==i || meta.swipe!==swipe || seen.has(meta.candidateId) ||
          meta.textHash!==hashText(msg.mes) || (meta.source==='opening' && i!==0)) invalid()
      assertParent(meta,previous)
      seen.add(meta.candidateId)
    } else if (previous?.candidateId) invalid()
    previous=meta
  }
  if (ref && previous?.candidateId) {
    if (previous.nextRelease) assertBinding({...previous.nextRelease,source:'turn',candidateId:'transition',
      parentCandidateId:null,parentRevision:null},rulesVersion,ref)
    else assertBinding(previous,rulesVersion,ref)
  }
}

// 剧情原文和事件在修改前已经发生。只给本楼事件仍引用的历史人物集合做摘要，
// 不另存人物 ID 表、不用于未来建档。无关的陌生 ID 不能借一次删除通过备份校验。
export function historicalParticipants(delta,people){
  const ids=new Set()
  for(const row of delta?.newEvents??[])for(const id of [...row.knownBy??[],...row.participants??[]])ids.add(id)
  for(const row of delta?.updatedEvents??[])for(const id of row.addKnownBy??[])ids.add(id)
  for(const row of delta?.milestones??[])ids.add(row.npcId)
  return [...ids].filter(id=>!people.has(id)).sort()
}

export function recordFolioDelete(meta,prior,plan,save){
  if(legacyMeta(prior))return
  const removed=new Set(plan.targets.filter(t=>t.kind==='npc').map(t=>t.id))
  const people=new Set(['player',...Object.values(save.人物).map(p=>p.人物ID).filter(Boolean)])
  const refs=historicalParticipants(meta.memoryDelta,people)
  const previous=prior.changes.findLast(c=>c.kind==='folio-delete')?.fields[0].after.value
  const alreadyMissing=refs.filter(id=>!removed.has(id))
  if(alreadyMissing.length&&hash(alreadyMissing)!==previous?.history)invalid()
  const summary={planHash:plan.planHash,count:plan.targets.length,npcs:removed.size,history:hash(refs)}
  recordChange(meta,prior,{id:'player',kind:'folio-delete',paths:['批量删除']},
    {批量删除:prior.statHash},{批量删除:summary})
  // 旧校录可能拍下整份持有表、私密档案或离场结识。保留操作身份和修订链，清除这些旧值。
  meta.changes=meta.changes.map(c=>{
    const fields=removed.has(c.subject)?[]:c.fields.filter(f=>{
      if(c.subject==='player'&&plan.targets.length>removed.size&&['持有','本局校录','战斗配装','出战配置'].includes(f.path))return false
      return !(removed.size&&f.path==='npc信息'&&[...removed].some(id=>JSON.stringify(f).includes(id)))
    })
    if(fields.length)return fields.length===c.fields.length?c:{...c,fields}
    return {...c,subject:'player',kind:'folio-summary',fields:[{path:'已清除校录',
      before:{present:true,value:c.previousHash},after:{present:true,value:c.nextHash}}]}
  })
  meta.bindingHash=seal(meta)
}

export function verifyFolioChanges(meta,people){
  let last,npcs=0,summary=false
  for(const c of meta.changes){
    if(c?.kind!=='folio-delete'&&c?.kind!=='folio-summary')continue
    const f=c.fields?.[0],v=f?.after?.value
    if(Object.keys(c).length!==7||c.subject!=='player'||!Array.isArray(c.fields)||c.fields.length!==1||f?.before?.present!==true||f.before.value!==c.previousHash||
       f.after?.present!==true||Object.keys(f).length!==3||Object.keys(f.before).length!==2||Object.keys(f.after).length!==2)invalid()
    if(c.kind==='folio-summary'){
      if(f.path!=='已清除校录'||v!==c.nextHash)invalid()
      summary=true
    }else{
      if(f.path!=='批量删除'||!v||Object.keys(v).length!==4||!Number.isSafeInteger(v.count)||v.count<1||
        !Number.isSafeInteger(v.npcs)||v.npcs<0||v.npcs>v.count||
        ![v.planHash,v.history].every(s=>typeof s==='string'&&/^[0-9a-f]{16}$/.test(s)))invalid()
      last=v
      npcs+=v.npcs
      summary=false
    }
  }
  if(summary)invalid()
  if(!last||!people)return []
  const refs=historicalParticipants(meta.memoryDelta,people)
  if(refs.length>npcs||hash(refs)!==last.history)invalid()
  return refs
}
