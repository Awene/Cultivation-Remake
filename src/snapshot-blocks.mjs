// 只用于备份传输。宿主仍保存独立 gzip，不引入跨候选指针或共享可写对象。
import {packJSON} from './history.mjs'

// 给每本书至多 64 组条目，其余空间留给人物、书头等。按索引分组，单条改字不移动后续边界。
const bookGroups=64

// 以人物、世界书条目为自然边界。各段拼回原 JSON 后才解析，勿把单独一段视为对象或字段。
function split(stat,json) {
  if(json.length<65536||!stat.人物||typeof stat.人物!=='object')return [json]
  const pieces=[]
  let buffer=''
  const flush=()=>{if(buffer){pieces.push(buffer);buffer=''}}
  function emit(obj,level) {
    buffer+='{'
    let comma=''
    for(const [k,v] of Object.entries(obj)){
      buffer+=comma+JSON.stringify(k)+':'
      comma=','
      if((level===0&&k==='人物'||level===1||level===2&&k==='本局管理')&&
         v&&typeof v==='object'&&!Array.isArray(v))emit(v,level+1)
      else if(level===3&&k==='book'&&Array.isArray(v?.entries)){
        flush()
        emit(v,4)
        flush()
      }else if(level===4&&k==='entries'&&Array.isArray(v)&&v.length>1){
        buffer+='['
        flush()
        const stride=Math.ceil(v.length/bookGroups)
        for(let i=0;i<v.length;i+=stride){
          const group=JSON.stringify(v.slice(i,i+stride))
          pieces.push((i?',':'')+group.slice(1,-1))
        }
        buffer+=']'
      }else buffer+=JSON.stringify(v)
      if(level===1&&buffer.length>=32768)flush()
    }
    buffer+='}'
  }
  emit(stat,0)
  flush()
  if(pieces.join('')!==json)return [json]
  if(pieces.length<=128)return pieces
  // 人物和条目同时很多时仍遵守 v2 单槽上限，合并相邻片段而不退回整槽。
  const grouped=[],stride=Math.ceil(pieces.length/128)
  for(let i=0;i<pieces.length;i+=stride)grouped.push(pieces.slice(i,i+stride).join(''))
  return grouped
}

// 只对本地、已脱离宿主的导出副本操作。压缩包尾的 ISIZE 仅作是否值得分块的提示。
// 真正的容量核验在流式解压过程中执行。完整保全导出不依赖此优化。
export async function shareCold(chat,{decode,limit,guard=()=>{}}) {
  const slots=[]
  let estimate=0
  for(const row of chat)for(const v of Object.values(row.variables??{})){
    const source=v?.remake_gzip
    if(!source||typeof source!=='string')continue
    slots.push(v)
    try{
      const tail=atob(source.slice(-12))
      for(let i=0;i<4;i++)estimate+=tail.charCodeAt(tail.length-4+i)*256**i
    }catch{return}
  }
  if(estimate<64*1024*1024||slots.length<2)return
  const blocks=[],refs=[],seen=new Map(),recent=new Map(),byBytes=new Map()
  let held=0,stored=0
  for(const v of slots){
    guard()
    const source=v.remake_gzip
    let ids=seen.get(source)
    if(!ids){
      const stat=await decode(v)
      const json=JSON.stringify(stat)
      const parts=split(stat,json)
      ids=[]
      for(const part of parts){
        let id=recent.get(part)
        if(id===undefined){
          const encoded=parts.length===1?source:await packJSON(part)
          id=byBytes.get(encoded)
          if(id===undefined){
            stored+=encoded.length
            if(stored>limit||blocks.length>=100000)return
            id=blocks.push(encoded)-1
            byBytes.set(encoded,id)
          }
          held+=part.length
        }else recent.delete(part)
        recent.set(part,id)
        while(held>8*1024*1024){
          const first=recent.keys().next().value
          held-=first.length
          recent.delete(first)
        }
        ids.push(id)
      }
      seen.set(source,ids)
    }
    refs.push(ids)
  }
  guard()
  // 仅在所有槽位都能保全时一次性替换。索引只在这一个文件内有效。
  for(const [i,v] of slots.entries())v.remake_gzip=refs[i]
  return blocks
}
