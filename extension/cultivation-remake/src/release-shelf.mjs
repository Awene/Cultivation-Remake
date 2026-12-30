// 本机发行资料库只保存静态 JSON，不解释包内路径或登记执行入口。
import { bundled } from './bundled.mjs'
import { bytesOf, dataFiles, sha256, verifyBundle } from './release-context.mjs'
import { SAVE_SCHEMA } from './snapshot.mjs'
import { TransportError } from './transport.mjs'

const keys=Object.keys(dataFiles)
const textKeys=['engineId','engineVersion','implementation','rulesVersion','entryRevision','name']
const fields=new Set([...textKeys,'api','recoveryVersion','saveSchema','generation','changes','manifestHash',
  'contentVersion','releaseId','contentSetId','files'])
const digest=value=>typeof value==='string' && /^[0-9a-f]{64}$/.test(value)
const missing=()=>new TransportError('RELEASE_MISSING','本地版本库不可用或未保留此发行，请检查浏览器存储并保留原档。')
const changed=()=>new TransportError('CONTENT_CHANGED','本地发行清单或资料不匹配，请保留原档并补回官方资料。')
function valid(m) {
  return m?.api===1 && m.recoveryVersion===1 && m.saveSchema===SAVE_SCHEMA &&
    Number.isSafeInteger(m.generation) && m.generation>0 &&
    Object.keys(m).every(k=>fields.has(k)) && textKeys.every(k=>typeof m[k]==='string' && m[k]) &&
    typeof m.changes==='string' && digest(m.manifestHash) && digest(m.contentVersion) &&
    m.releaseId==='official/'+m.manifestHash && m.contentSetId==='base/'+m.contentVersion &&
    Object.keys(m.files??{}).length===keys.length && keys.every(k=>{
      const file=m.files[k]
      return digest(file?.sha256) && Number.isSafeInteger(file.bytes) && file.bytes>0 && Object.keys(file).length===2
    })
}

// 清单另作完整性校验，启动列举时无需将所有历史版本的资料都读入内存。
async function cached(row) {
  const m=row?.manifest
  if(row?.source==='bundled' && valid(m) && row.checksum===await sha256(bytesOf(m)))return m
}

export function createReleaseShelf({indexedDB=globalThis.indexedDB}={}) {
  function access(mode,run) {
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open('cultivation-remake-releases',1)
      req.onupgradeneeded=()=>{
        req.result.createObjectStore('manifests')
        req.result.createObjectStore('files')
      }
      req.onerror=()=>reject(missing())
      req.onsuccess=()=>{
        const db=req.result
        let tx
        try {
          tx=db.transaction(['manifests','files'],mode)
          tx.onabort=()=>reject(missing())
          const requests=run(tx.objectStore('manifests'),tx.objectStore('files'))
          tx.oncomplete=()=>resolve(requests.map(r=>r.result))
        } catch {
          tx?.abort()
          reject(missing())
        } finally {db.close()}
      }
    }).catch(()=>{throw missing()})
  }
  async function list() {
    const [rows]=await access('readonly',store=>[store.getAll()])
    return (await Promise.all(rows.map(row=>cached(row).catch(()=>null)))).filter(Boolean)
  }
  async function keep(manifest,data) {
    const m=structuredClone(manifest)
    if(!valid(m))throw changed()
    // 对异步校验前的同一份快照落库，仅提取规定的五项，不携带宿主或聊天信息。
    const values=JSON.parse(JSON.stringify(Object.fromEntries(keys.map(k=>[k,data?.[k]]))))
    const checked=await verifyBundle(values,m)
    // 开发树可用离线样例。打包后只接收本包发行或补齐已有官方清单的缺件。
    let trusted=checked
    if(bundled) {
      trusted=bundled.manifest.releaseId===checked.releaseId?bundled.manifest:
        (await list()).find(item=>item.releaseId===checked.releaseId)
      if(!trusted)throw missing()
    }
    const row={source:'bundled',manifest:trusted,checksum:await sha256(bytesOf(trusted))}
    await access('readwrite',(store,files)=>{
      for(const k of keys)files.put(values[k],checked.files[k].sha256)
      store.put(row,checked.releaseId)
      return []
    })
  }
  async function load(manifest) {
    const m=structuredClone(manifest)
    if(!valid(m))throw changed()
    const [row,...parts]=await access('readonly',(store,files)=>
      [store.get(m.releaseId),...keys.map(k=>files.get(m.files[k].sha256))])
    if(!row)throw missing()
    if((await cached(row))?.releaseId!==m.releaseId)throw changed()
    const data=Object.fromEntries(keys.map((k,i)=>{
      if(parts[i]==null)throw new TransportError('CONTENT_MISSING','本地缺少资料 '+dataFiles[k]+'，请补回原版。')
      return [k,parts[i]]
    }))
    await verifyBundle(data,m)
    return data
  }
  return Object.freeze({keep,list,load})
}
