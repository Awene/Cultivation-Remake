// 单个聊天的回退窗口。只转换本扩展已结算的候选，正文、回执和事件始终留在原楼。
import {chapterPosition} from '../lib/memory/chapters.mjs'
import {stateHash,checkSnapshot} from './snapshot.mjs'

export const HISTORY_LIMIT=300, HOT_REPLIES=5, BUDGET=180_000_000, MAX_BYTES=200_000_000
const encoder=new TextEncoder()
const decoded=new Map()
const cacheLimit=3
// 从尾部数角色回复，不用消息号差值。每楼只算当前选中的一个候选。
export function recentReplies(chat,accept){
  const recent=[]
  for(let i=chat.length-1;i>=0 && recent.length<3;i--){
    const m=chat[i]
    if(!m || m.is_user || m.is_system)continue
    const slot=m.variables?.[m.swipe_id??0]
    if(slot?.remake_meta?.commitVersion && !slot.remake_pending && (!accept || accept(chat,i)))recent.push(i)
  }
  return recent
}
export function clearHistoryCache(){decoded.clear()}
export function hasSnapshot(v){return Boolean(v?.stat_data || v?.remake_gzip)}
export function peekStat(v) {
  if(v?.stat_data)return v.stat_data
  const entry=decoded.get(v)
  if(entry && entry.source===v.remake_gzip && entry.hash===v.remake_meta?.statHash)return entry.value
}

// 业务只提取当前分支上已核验的记录，不回填变量，也不让消费方长期持有完整旧存档。
// select 只用来定位目标楼。遇到不可验证的目标即中断，不能拿更早记录冒充最近记录。
export async function readHistory(chat,{limit,select,project,valid,current=()=>true}){
  if(!Number.isSafeInteger(limit)||limit<1||limit>HISTORY_LIMIT)throw Error('历史读取范围无效')
  const end=chat.length,targets=[]
  for(let i=end-1;i>=0&&targets.length<limit;i--){
    const msg=chat[i],sw=msg?.swipe_id??0,slot=msg?.variables?.[sw],meta=slot?.remake_meta
    if(!meta?.commitVersion||msg.is_user||msg.is_system)continue
    if(meta.floor!==i||meta.swipe!==sw)break
    const {statHash,commitVersion,bindingHash}=meta
    const {stat_data,remake_gzip,remake_expired,remake_pending}=slot
    const matches=()=>chat[i]===msg&&(msg.swipe_id??0)===sw&&msg.variables?.[sw]===slot&&
      slot.stat_data===stat_data&&slot.remake_gzip===remake_gzip&&
      slot.remake_pending===remake_pending&&slot.remake_expired===remake_expired&&
      slot.remake_meta===meta&&meta.statHash===statHash&&meta.commitVersion===commitVersion&&
      meta.bindingHash===bindingHash&&meta.floor===i&&meta.swipe===sw
    targets.push({slot,meta,matches})
  }
  const guard=()=>{
    if(chat.length!==end||!current()||!targets.every(t=>t.matches()))throw Error('读取历史时聊天或候选已改变，请重试。')
  }
  guard()
  const result=[]
  for(const {slot,meta} of targets){
    if(!select(meta))continue
    if(slot.remake_pending||slot.remake_expired||!meta.statHash)break
    const stat=await readStat(slot)
    guard()
    if(!stat||slot.remake_pending||slot.remake_expired||!valid(slot,stat))break
    result.push(structuredClone(project(meta,stat)))
  }
  return result
}

function base64(bytes){
  if(bytes.toBase64)return bytes.toBase64()
  let s=''
  for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384))
  return btoa(s)
}
async function unpack(source){
  const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(source):Uint8Array.from(atob(source),c=>c.charCodeAt(0))
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).text()
}
export async function packJSON(json){
  const stream=new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))
  const source=base64(new Uint8Array(await new Response(stream).arrayBuffer()))
  if(await unpack(source)!==json)throw Error('压缩回读不符')
  return source
}

// 读旧楼时不把解压对象写回 TT 的 variables。缓存只保留三份，换聊天时清空。
export async function readStat(v){
  checkSnapshot(v?.remake_meta)
  if(v?.stat_data)return v.stat_data
  const source=v?.remake_gzip
  if(!source)throw Error(v?.remake_expired?'本楼已超出回退范围，只能回看正文与回执。':'本楼缺少存档。')
  let entry=decoded.get(v)
  if(!entry || entry.source!==source || entry.hash!==v.remake_meta?.statHash){
    entry={source,hash:v.remake_meta?.statHash}
    entry.promise=unpack(source).then(json=>{
      const value=JSON.parse(json)
      if(v.remake_gzip!==source || !v.remake_meta?.statHash ||
          stateHash({...v,stat_data:value})!==v.remake_meta.statHash)throw Error()
      return entry.value=value
    }).catch(()=>{
      if(decoded.get(v)===entry)decoded.delete(v)
      throw Error('本楼压缩存档损坏或校验不符，请切回完好的候选。')
    })
  }
  decoded.delete(v)
  decoded.set(v,entry)
  if(decoded.size>cacheLimit)decoded.delete(decoded.keys().next().value)
  return entry.promise
}

// 逐行估算 TT JSONL，计入玩家原话、全部已加载候选、附件及其他扩展字段。
// Base64 只有 ASCII 且无需转义，累加长度即可，不在每轮拼出整份聊天文件。
function bytes(x){return encoder.encode(JSON.stringify(x)).length}
// 只缓存未修改的字符串长度。物品、记忆、章节和外部扩展对象可能原地修改，每轮重新计量。
const proseSizes=new WeakMap()
function rowBytes(msg){
  if(!msg?.variables)return bytes(msg)+1
  let payload=0
  const line={...msg}
  if(typeof msg.mes==='string' && (msg.swipes==null || (Array.isArray(msg.swipes) && msg.swipes.every(x=>typeof x==='string')))){
    let cache=proseSizes.get(msg)
    if(!cache || cache.mes!==msg.mes || cache.swipes?.length!==msg.swipes?.length ||
       msg.swipes?.some((x,i)=>x!==cache.swipes[i])){
      cache={mes:msg.mes,swipes:msg.swipes?.slice(),size:bytes(msg.mes)-2+(msg.swipes?bytes(msg.swipes)-2:0)}
      proseSizes.set(msg,cache)
    }
    line.mes=''
    if(msg.swipes)line.swipes=[]
    payload+=cache.size
  }
  const vars=Array.isArray(msg.variables)?msg.variables.slice():{...msg.variables}
  for(const [i,v] of Object.entries(vars)){
    if(typeof v?.remake_gzip==='string'){
      payload+=v.remake_gzip.length
      vars[i]={...v,remake_gzip:''}
    }
  }
  line.variables=vars
  return bytes(line)+payload+1
}

function entries(chat) {
  const rows=[]
  for(let i=chat.length-1;i>=0;i--){
    const m=chat[i]
    if(!m || m.is_user || m.is_system || !m.variables)continue
    const slots=[]
    for(const [key,v] of Object.entries(m.variables)){
      const a=v?.remake_meta
      if(!a?.commitVersion || !a.statHash || a.floor!==i || String(a.swipe)!==key ||
          v.remake_pending || !hasSnapshot(v))continue
      // 未知或损坏的格式不能被历史整理转换或过期清理。
      try { checkSnapshot(a) } catch { continue }
      slots.push({key,original:v,next:v,version:a.commitVersion,hash:a.statHash,bindingHash:a.bindingHash})
    }
    if(slots.length)rows.push({i,m,swipe:m.swipe_id??0,slots})
  }
  return rows
}

function replace(row){
  const variables=Array.isArray(row.m.variables)?row.m.variables.slice():{...row.m.variables}
  for(const s of row.slots)variables[s.key]=s.next
  return {...row.m,variables}
}

function archive(s,source){
  const v=s.next
  const {stat_data,remake_gzip,...rest}=v
  const a=rest.remake_meta
  // 首楼和老存档可能没有独立分章依据，移除快照前补齐。
  if(!a.chapterPosition && stat_data)rest.remake_meta={...a,chapterPosition:chapterPosition(stat_data)}
  s.next=source?{...rest,remake_gzip:source}:{...rest,remake_expired:true}
}

function expire(row,keepParent){
  for(const s of row.slots){
    if(keepParent && Number(s.key)===row.swipe)continue
    if(hasSnapshot(s.next))archive(s,null)
  }
}

// 准备阶段不改聊天。按最新至最早选 300 条角色回复，候选共占一个位置。
// 另存前一条所选候选，供最早一条重生成。窗口缩小时沿时间顺序向前移动边界。
export async function prepareHistory(chat,{metadata={},budget=BUDGET,guard=()=>{}}={}){
  const rows=entries(chat)
  const changed=new Map()
  const mark=row=>changed.set(row.i,row)
  const available=typeof CompressionStream==='function' && typeof DecompressionStream==='function'
  let keep=Math.min(rows.length,HISTORY_LIMIT)
  for(let j=HOT_REPLIES;j<rows.length;j++){
    const row=rows[j]
    if(j>=keep)expire(row,j===keep)
    if(available && j<=keep){
      for(const s of row.slots){
        if(!s.next.stat_data)continue
        guard()
        const source=await packJSON(JSON.stringify(s.next.stat_data))
        guard()
        archive(s,source)
      }
    }
    if(row.slots.some(s=>s.next!==s.original))mark(row)
  }
  let total=bytes(metadata)+1
  for(let i=0;i<chat.length;i++){
    const row=changed.get(i)
    total+=rowBytes(row?replace(row):chat[i])
  }
  const adjust=(row,base)=>{
    if(!row)return
    const before=rowBytes(replace(row))
    expire(row,base)
    mark(row)
    total+=rowBytes(replace(row))-before
  }
  // 先缩短远端历史，即便只剩最新一楼也保留它的父存档。
  while(total>budget && keep>1){
    adjust(rows[keep],false)
    adjust(rows[--keep],true)
  }
  if(rows[keep]){
    const parent=rows[keep].slots.find(s=>Number(s.key)===rows[keep].swipe)
    if(!parent)throw Error('缺少窗口边界的已选候选')
    if(parent.next.remake_gzip)await readStat(parent.next)
    else if(stateHash(parent.next)!==parent.next.remake_meta.statHash)throw Error('回退边界校验不符')
  }
  guard()
  const edits=[]
  for(const row of changed.values()){
    if(chat[row.i]!==row.m || (row.m.swipe_id??0)!==row.swipe)throw Error('整理时历史候选已改变')
    for(const s of row.slots){
      if(row.m.variables[s.key]!==s.original)throw Error('整理时楼层数值已改变')
      if(s.original!==s.next)edits.push({row,...s})
    }
  }
  return {
    bytes:total,keep,compressed:edits.filter(s=>s.next.remake_gzip).length,
    expired:edits.filter(s=>s.next.remake_expired).length,
    apply(){
      guard()
      for(const {row,key,original,version,hash,bindingHash} of edits){
        checkSnapshot(original.remake_meta)
        if(chat[row.i]!==row.m || row.m.variables[key]!==original || original.remake_pending ||
          original.remake_meta?.commitVersion!==version || original.remake_meta.statHash!==hash || original.remake_meta.bindingHash!==bindingHash ||
          (row.m.swipe_id??0)!==row.swipe)throw Error('整理时楼层已改变')
      }
      for(const {row,key,next,original} of edits){
        decoded.delete(original)
        row.m.variables[key]=next
      }
    },
    rollback(){
      for(const {row,key,next,original} of edits){
        if(row.m.variables?.[key]===next)row.m.variables[key]=original
      }
    }
  }
}
