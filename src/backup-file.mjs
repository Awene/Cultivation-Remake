// 备份只有 JSON 数据。清单校验检测文件损坏，不给资料、候选或原操作授予执行权限。
// 导入先读容器，再由候选图逐槽调用 boundedStat 并验证业务内容、父链和依赖。
import {shareCold} from './snapshot-blocks.mjs'
import {validatePortrait} from '../ui/opening/portrait.mjs'
import {dataFiles,sha256} from './release-context.mjs'

const MiB=1024*1024
export const BACKUP_LIMITS=Object.freeze({
  bytes:256*MiB,expanded:512*MiB,stat:16*MiB,logical:2048*MiB,files:2048,rows:100000,releases:64,depth:80
})
const limits=BACKUP_LIMITS
const keys=Object.keys(dataFiles)
const encoder=new TextEncoder()
const perFile=128 // 每份聊天分片最多 128 楼，不一次展开整局副本计算摘要
const maxCompressed=Math.ceil((limits.stat+64*1024)/3)*4
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const integer=(x,max)=>Number.isSafeInteger(x)&&x>=0&&x<=max
const text=x=>typeof x==='string'&&!!x
const digest=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x)

function invalid(message='备份文件结构不正确。') {
  throw Object.assign(Error(message),{code:'INVALID_BACKUP'})
}
function limit(message='备份的容量、数量或层级超过本版上限，请保留原文件。') {
  throw Object.assign(Error(message),{code:'BACKUP_LIMIT',publicMessage:message})
}
const slotLimit=()=>limit('单份候选状态超过 16 MiB，无法恢复。请保留原档。')
const totalLimit=()=>limit('压缩快照实际解压超过 512 MiB，无法安全恢复。请保留原档，另行导出所选分支。')
const workLimit=()=>limit('逐候选核验总量超过 2 GiB，请保留原档，另行导出所选分支。')
function fields(value,allowed) {
  if(!record(value)||Object.keys(value).some(k=>!allowed.includes(k))) invalid()
}
function checkKey(key) {
  if(key.length>2048) limit()
  if(['__proto__','prototype','constructor'].includes(key)||
      /^(?:api[_-]?key|authorization|access[_-]?token|refresh[_-]?token|password|private[_-]?key)$/i.test(key))
    invalid('备份包含不能导入的属性。')
}

// JSON.parse 会合并重名成员。先按 JSON 字符串边界检查键名、转义等价、深度和数量。
// 字符串值是原文，不对小说、世界书或人物字段做关键字替换。
function parse(text,depth=limits.depth,budget={count:0}) {
  const stack=[]
  const number=/[-0-9][0-9+eE.\-]*/y
  let count=budget.count
  try {
    for(let i=0;i<text.length;i++) {
      const c=text[i]
      if(c==='{'||c==='['||c===',') {
        if(++count>8_000_000) limit()
        if(c!==',') stack.push(c==='{'?new Set():null)
        if(stack.length>depth) limit()
      } else if(c==='}'||c===']') {
        stack.pop()
      } else if(c==='"') {
        const start=i
        let escaped=false
        while(++i<text.length && text[i]!=='"') {
          if(text[i]==='\\') {escaped=true;i++}
        }
        const members=stack.at(-1)
        if(!members) continue
        let j=i+1
        while(j<text.length && ' \n\t\r'.includes(text[j])) j++
        if(text[j]!==':') continue
        if(i-start>6*2048+1 || members.size>=100000) limit()
        const key=escaped?JSON.parse(text.slice(start,i+1)):text.slice(start+1,i)
        checkKey(key)
        if(members.has(key)) invalid('备份中有同名字段。')
        members.add(key)
      } else if(c==='-'||(c>='0'&&c<='9')) {
        number.lastIndex=i
        if(!Number.isFinite(Number(number.exec(text)[0]))) invalid()
        i=number.lastIndex-1
      }
    }
    budget.count=count
    return JSON.parse(text)
  } catch(e) {
    if(e instanceof SyntaxError) invalid('备份不是完整的 JSON 文件。')
    throw e
  }
}

async function read(input) {
  if(typeof input==='string') {
    if(input.length>limits.bytes) limit()
    if(input.length>limits.bytes/3) {
      // 长文本按块计 UTF-8 字节，避免先分配一份可能比上限还大的副本。
      const chunk=new Uint8Array(MiB)
      let bytes=0,offset=0
      while(offset<input.length) {
        const {written,read}=encoder.encodeInto(input.slice(offset,offset+MiB),chunk)
        bytes+=written
        offset+=read
        if(bytes>limits.bytes) limit()
      }
    }
    return parse(input)
  }
  if(!(input instanceof Blob)) invalid('请选择 JSON 备份文件。')
  if(input.size>limits.bytes) limit()
  let contents
  try {contents=new TextDecoder('utf-8',{fatal:true}).decode(await input.arrayBuffer())}
  catch {invalid('备份读取失败，请检查文件和 UTF-8 编码。')}
  return parse(contents)
}

function slotShape(v,blocks,used) {
  if(v===null) return
  fields(v,['stat_data','remake_meta','remake_gzip','remake_expired'])
  if((v.stat_data!=null&&!record(v.stat_data)) || (v.remake_meta!=null&&!record(v.remake_meta)) ||
     (v.remake_expired!=null&&typeof v.remake_expired!=='boolean')) invalid()
  const source=v.remake_gzip
  if(source==null)return
  if(blocks){
    if(!Array.isArray(source)||!source.length||source.length>128)invalid()
    for(const id of source){
      if(!integer(id,blocks.length-1))invalid('快照分块索引无效。')
      used?.add(id)
    }
  }else{
    if(typeof source!=='string')invalid()
    if(source.length>maxCompressed)limit()
  }
}

function chatShape(chat,blocks) {
  const used=new Set()
  if(blocks!==undefined&&(!Array.isArray(blocks)||!blocks.length||blocks.length>100000||
    blocks.some(x=>!text(x)||x.length>maxCompressed)))invalid('快照分块清单无效。')
  if(!Array.isArray(chat)||!chat.length) invalid()
  if(chat.length>limits.rows) limit()
  for(const [i,row] of chat.entries()) {
    fields(row,['mes','is_user','is_system','swipe_id','swipes','variables','extra'])
    if(typeof row.mes!=='string'||typeof row.is_user!=='boolean'||typeof row.is_system!=='boolean'||
       !integer(row.swipe_id,10000)) invalid()
    if(row.swipes!==undefined) {
      if(!Array.isArray(row.swipes)||row.swipes.some(x=>x!==null&&typeof x!=='string')) invalid()
      if(row.swipes.length>10001) limit()
    }
    if(row.variables!==undefined) {
      if(!record(row.variables)&&!Array.isArray(row.variables)) invalid()
      for(const [key,v] of Object.entries(row.variables)) {
        if(!/^(?:0|[1-9]\d{0,3}|10000)$/.test(key)) invalid()
        slotShape(v,blocks,used)
      }
    }
    if(row.extra!==undefined) {
      fields(row.extra,['remakePortrait'])
      if(i||!record(row.extra.remakePortrait)) invalid()
      try {validatePortrait(row.extra.remakePortrait)}
      catch {invalid('首楼自定义立绘无效。')}
    }
  }
  if(blocks&&used.size!==blocks.length)invalid('备份包含无主快照分块。')
}

function releaseIds(entries) {
  if(!Array.isArray(entries)) invalid()
  if(entries.length>limits.releases) limit()
  const ids=entries.map(e=>e?.releaseId)
  if(ids.some(id=>!text(id)||id.length>256)||new Set(ids).size!==ids.length) invalid('发行资料缺少编号或存在重名。')
  return ids
}

function payloadShape({kind,source,chat,manifests,materials,issues,selected,blocks},legacyPoint=false) {
  if(!['chat','offline','point'].includes(kind)||typeof source!=='string'||!/^[A-Za-z0-9._:-]{1,128}$/.test(source)||
      !Array.isArray(issues)||issues.some(x=>typeof x!=='string')) invalid()
  if(source==='remake-point'&&!legacyPoint) invalid()
  chatShape(chat,blocks)
  if(kind==='point') {
    fields(selected,['floor','swipe','id','revision'])
    if(selected.floor!==chat.length-1||selected.swipe!==chat.at(-1).swipe_id||
       (selected.id!=null&&!text(selected.id))||(selected.revision!=null&&!text(selected.revision))) invalid()
  } else if(selected!==undefined) invalid()
  releaseIds(manifests)
  for(const m of manifests) {
    fields(m,['engineId','engineVersion','rulesVersion','contentVersion','entryRevision','generation','implementation',
      'api','saveSchema','recoveryVersion','files','manifestHash','releaseId','contentSetId','name','changes'])
    if(m.files!==undefined) {
      fields(m.files,keys)
      for(const f of Object.values(m.files)) fields(f,['bytes','sha256'])
    }
  }
  releaseIds(materials)
  for(const item of materials) {
    fields(item,['releaseId','data'])
    fields(item.data,keys)
    if(!keys.every(k=>record(item.data[k])||Array.isArray(item.data[k]))) invalid('离线资料必须包含五份数据。')
  }
}

const chatPath=i=>'chat/'+String(i).padStart(5,'0')+'.json'
const materialPath=(i,key)=>'materials/'+String(i).padStart(3,'0')+'/'+dataFiles[key]+'.json'
const descriptors=files=>files.map(({path,type,bytes,sha256})=>({path,type,bytes,sha256}))
const summary=(files,version)=>sha256(encoder.encode(JSON.stringify({kind:'remake-backup',version,files:descriptors(files)})))
const fileType='application/json'

export async function sealBackup({kind='chat',source,chat,manifests=[],materials=[],issues=[],selected,blocks}) {
  // 在第一次异步操作前捕获独立副本，禁止把导出期间变更后的楼层拼进前一局。
  payloadShape({kind,source,chat,manifests,materials,issues,selected,blocks})
  const files=[],budget={count:0}
  let total=0
  function add(path,data) {
    let json
    try {
      json=JSON.stringify(structuredClone(data),function(k,v) {
        if(typeof v==='number'&&!Number.isFinite(v)) invalid()
        if(this[k]!==v || (record(v)&&Object.getPrototypeOf(v)!==Object.prototype)) invalid()
        return v
      })
    } catch(e) {
      if(e instanceof RangeError) limit()
      invalid('备份包含无法序列化的数据。')
    }
    if(json.length+total>limits.bytes) limit()
    const bytes=encoder.encode(json).length
    total+=bytes
    if(total>limits.bytes||files.length>=limits.files) limit()
    files.push({path,type:fileType,bytes,data:parse(json,limits.depth-3,budget)})
  }
  add('index.json',{kind,source,rows:chat.length,materials:releaseIds(materials),issues,selected})
  add('manifests.json',manifests)
  if(blocks)add('blocks.json',blocks)
  for(let i=0;i<chat.length;i+=perFile) add(chatPath(i/perFile),chat.slice(i,i+perFile))
  for(const [i,{data}] of materials.entries())
    for(const key of keys) add(materialPath(i,key),data[key])
  for(const f of files) f.sha256=await sha256(encoder.encode(JSON.stringify(f.data)))
  const version=blocks?2:1
  const packet={kind:'remake-backup',version,files,sha256:await summary(files,version)}
  // 清单是 ASCII，null 位置由相应数据字节替换。
  const header=JSON.stringify({...packet,files:descriptors(files).map(f=>({...f,data:null}))})
  if(header.length+total-4*files.length>limits.bytes) limit()
  parse(header,limits.depth,budget)
  return packet
}

export async function openBackup(input) {
  const packet=await read(input)
  fields(packet,['kind','version','files','sha256'])
  const {files,version}=packet
  if(packet.kind!=='remake-backup'||![1,2].includes(version)||!Array.isArray(files)||!digest(packet.sha256))
    invalid('不支持此备份格式。')
  if(files.length>limits.files) limit()
  for(const file of files) {
    fields(file,['path','type','bytes','sha256','data'])
    if(typeof file.path!=='string'||file.type!==fileType||!integer(file.bytes,limits.bytes)||
       !digest(file.sha256)||!Object.hasOwn(file,'data')) invalid()
  }
  // 路径和排列完全由格式决定。包内的发行编号和其他输入不参与拼接路径。
  let cursor=0
  function take(path) {
    const f=files[cursor++]
    if(f?.path!==path) invalid('备份文件路径、数量或顺序不符。')
    return f.data
  }
  const head=take('index.json'),manifests=take('manifests.json')
  const blocks=version===2?take('blocks.json'):undefined
  fields(head,['kind','source','rows','materials','issues','selected'])
  if(!integer(head.rows,limits.rows)||!Array.isArray(head.materials)||head.materials.length>limits.releases) invalid()
  const chat=[]
  for(let i=0;i<head.rows;i+=perFile) {
    const rows=take(chatPath(i/perFile))
    if(!Array.isArray(rows)||rows.length!==Math.min(perFile,head.rows-i)) invalid()
    chat.push(...rows)
  }
  const materials=head.materials.map((releaseId,i)=>({releaseId,
    data:Object.fromEntries(keys.map(k=>[k,take(materialPath(i,k))]))}))
  if(cursor!==files.length) invalid('备份包含未登记的文件。')
  if(packet.sha256!==await summary(files,version)) invalid('备份清单摘要不匹配。')
  for(const f of files) {
    const bytes=encoder.encode(JSON.stringify(f.data))
    if(bytes.length!==f.bytes||await sha256(bytes)!==f.sha256) invalid('备份文件长度或摘要不匹配。')
  }
  const {kind,source,issues,selected}=head
  const value={kind,source,chat,manifests,materials,issues,selected,...(blocks!==undefined?{blocks}:{})}
  payloadShape(value)
  return value
}

export async function openPoint(input) {
  const point=await read(input)
  fields(point,['kind','version','selected','format','issue','verified','chat'])
  if(point.kind!=='remake-point'||point.version!==1) invalid('无法识别旧版恢复点。')
  // 旧文件没有整包摘要。忽略其 verified 等声明，交给候选图从头核验。
  const value={kind:'point',source:'remake-point',chat:point.chat,selected:point.selected,manifests:[],materials:[],issues:[]}
  payloadShape(value,true)
  return value
}

// 每次核验独立维护只读文本缓存。只按完整压缩字节命中，绝不信任候选自报的散列。
// 命中仍计入单槽和累计处理量，拼回后重新严格解析，兄弟候选不共享可写对象。
async function inflate(source,budget,slot) {
  if(!source||source.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(source)) invalid('压缩状态不是有效的 Base64。')
  const cache=budget.cache??=new Map()
  const found=cache.get(source)
  function charge(size){
    slot.size+=size
    budget.logical=(budget.logical??0)+size
    if(slot.size>limits.stat)slotLimit()
    if(budget.logical>limits.logical)workLimit()
  }
  if(found){
    charge(found.size)
    cache.delete(source)
    cache.set(source,found)
    return found.contents
  }
  try {
    const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(source):Uint8Array.from(atob(source),x=>x.charCodeAt(0))
    let offset=0
    const stream=new ReadableStream({
      pull(ctrl) {
        if(offset===bytes.length) return ctrl.close()
        const start=offset
        offset=Math.min(bytes.length,start+8192)
        ctrl.enqueue(bytes.subarray(start,offset))
      }
    })
    const reader=stream.pipeThrough(new DecompressionStream('gzip')).getReader()
    const decoder=new TextDecoder('utf-8',{fatal:true})
    let size=0,contents=''
    try {
      while(true) {
        const {done,value}=await reader.read()
        if(done) break
        size+=value.byteLength
        budget.bytes+=value.byteLength
        charge(value.byteLength)
        if(budget.bytes>limits.expanded)totalLimit()
        contents+=decoder.decode(value,{stream:true})
      }
    } catch(e) {
      await reader.cancel().catch(()=>{})
      throw e
    }
    contents+=decoder.decode()
    if(!size)invalid()
    const weight=source.length+size
    budget.held=(budget.held??0)+weight
    cache.set(source,{contents,size,weight})
    while(budget.held>24*MiB||cache.size>4096){
      const first=cache.keys().next().value
      budget.held-=cache.get(first).weight
      cache.delete(first)
    }
    return contents
  } catch(e) {
    if(e?.code==='BACKUP_LIMIT'||e?.code==='INVALID_BACKUP') throw e
    invalid('压缩状态损坏或当前浏览器不支持解压。')
  }
}

export async function boundedStat(slot,budget={bytes:0}) {
  const {blocks}=budget
  slotShape(slot,blocks)
  if(!slot||slot.remake_expired||!integer(budget.bytes,limits.expanded)) invalid()
  if(slot.stat_data!=null) {
    if(slot.remake_gzip!=null) invalid('同一候选有两份状态。')
    if(encoder.encode(JSON.stringify(slot.stat_data)).length>limits.stat)slotLimit()
    return slot.stat_data
  }
  const source=slot.remake_gzip,usage={size:0}
  if(!source)invalid()
  const parts=[]
  if(blocks){
    for(const id of source)parts.push(await inflate(blocks[id],budget,usage))
  }else parts.push(await inflate(source,budget,usage))
  const stat=parse(parts.join(''))
  if(!record(stat))invalid()
  return stat
}

// 仅限本地导出/保存前的独立投影。逐槽限流，另算本地转换总工作量。
// 外部文件从不经过此转换，直接按一个全局解压预算读取。
export function prepareBackupBlocks(chat,guard) {
  let work=0
  return shareCold(chat,{guard,limit:limits.bytes,async decode(v){
    const budget={bytes:0}
    const value=await boundedStat(v,budget)
    work+=budget.bytes
    if(work>limits.logical)workLimit()
    return value
  }})
}
