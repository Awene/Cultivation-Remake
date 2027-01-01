// 打包和手动导出共用 TT 的 data 对象。卡面版本不决定任何聊天的内核或存档格式。
import { greeting } from './entrance.mjs'

export const entryRevision='0.1'
export const entryTemplate=Object.freeze({
  name:'本格修仙-Remake',description:'修仙世界的叙事者。主角身份、场景和行动按本轮简报与存档。',
  personality:'',scenario:'',first_mes:greeting,mes_example:'',
  creator_notes:'搭配本格修仙 Remake 扩展。开局后用「本格行动」发送指令。',system_prompt:'',
  post_history_instructions:'',alternate_greetings:Object.freeze([]),tags:Object.freeze([]),
  creator:'Awene',character_version:entryRevision,
  extensions:Object.freeze({cultivation_remake_bound:true,cultivation_remake_opening:true})
})

// 只记录已登记发行的标识，不从卡内读取代码、资源路径或规则。已有存档的绑定始终优先。
const releaseKey='cultivation_remake_release'
const official=/^official\/[a-f0-9]{64}$/
export function entryRelease(data){
  const e=data?.extensions
  if(e?.cultivation_remake_opening!==true||!Object.hasOwn(e,releaseKey))return
  const id=e[releaseKey]
  if(typeof id!=='string'||!official.test(id))throw Error('入口卡版本标识无效，请重新导入官方入口卡。')
  return id
}
export function versionedEntry(manifest){
  if(!manifest||manifest.entryRevision!==entryRevision||manifest.releaseId!=='official/'+manifest.manifestHash||
    !official.test(manifest.releaseId))throw Error('没有与所选发行匹配的入口卡模板。')
  return {...entryTemplate,name:entryTemplate.name+' · '+manifest.manifestHash.slice(0,8),
    extensions:{...entryTemplate.extensions,[releaseKey]:manifest.releaseId}}
}

const managed={description:'角色说明',creator_notes:'作者备注',first_mes:'开场首句'}

export function previewEntry(previous,current,next=entryTemplate) {
  if(!current || typeof current!=='object' || Array.isArray(current))throw Error('缺少当前入口卡资料')
  return Object.entries(managed).map(([key,label])=>{
    const old=previous?.[key],local=current[key],value=next?.[key]
    if(typeof value!=='string')throw Error('入口模板缺少'+label)
    // 找不到上次官方值时，不能把缺失、删空或碰巧相同的版本号当成未编辑的证据。
    const status=local===value?'same':typeof old!=='string'?'conflict':
      local===old?'update':value===old?'local':'conflict'
    return {key,label,previous:old,current:local,next:value,status}
  })
}

export function mergeEntry(previous,current,next=entryTemplate,choices={}) {
  const rows=previewEntry(previous,current,next)
  const result=structuredClone(current)
  for(const row of rows) {
    const choice=Object.hasOwn(choices,row.key)?choices[row.key]:undefined
    if(choice==='next' || (choice===undefined && row.status==='update'))result[row.key]=row.next
    else if(choice!=='current' && (choice!==undefined || row.status==='conflict'))
      throw Error('请为「'+row.label+'」选择保留当前或采用新版')
  }
  return result
}

const encoder=new TextEncoder()
const decoder=new TextDecoder()
const crcTable=Uint32Array.from({length:256},(_,v)=>{
  for(let i=0;i<8;i++)v=(v>>>1)^((v&1)?0xedb88320:0)
  return v
})
function crc32(bytes) {
  let crc=0xffffffff
  for(let i=0;i<bytes.length;i++)crc=(crc>>>8)^crcTable[(crc^bytes[i])&255]
  return (crc^0xffffffff)>>>0
}

function cardChunk(card) {
  const bytes=encoder.encode(JSON.stringify({spec:'chara_card_v2',spec_version:'2.0',data:card}))
  let binary=''
  for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384))
  const payload=encoder.encode('tEXtchara\0'+btoa(binary))
  const out=new Uint8Array(payload.length+8)
  const view=new DataView(out.buffer)
  view.setUint32(0,payload.length-4)
  out.set(payload,4)
  view.setUint32(out.length-4,crc32(payload))
  return out
}

// TT 可能优先读旧版 ccv3。只按文本块的完整关键字去重，保留其他注释与原图数据。
function isCardChunk(type,data) {
  if(!['tEXt','iTXt','zTXt'].includes(type))return false
  const end=data.subarray(0,80).indexOf(0)
  if(end<0)return false
  const keyword=decoder.decode(data.subarray(0,end)).toLowerCase()
  return keyword==='chara' || keyword==='ccv3'
}

export function encodeEntryPng(jadeBytes,card=entryTemplate) {
  const png=jadeBytes instanceof ArrayBuffer?new Uint8Array(jadeBytes):jadeBytes
  const invalid=()=>{throw Error('入口卡原图 PNG 缺失或已损坏')}
  if(!(png instanceof Uint8Array) || ![137,80,78,71,13,10,26,10].every((n,i)=>png[i]===n))invalid()
  const view=new DataView(png.buffer,png.byteOffset,png.byteLength)
  const chunks=[png.subarray(0,8)]
  let image=false
  for(let pos=8;pos+12<=png.length;) {
    const end=pos+8+view.getUint32(pos)
    if(end+4>png.length || crc32(png.subarray(pos+4,end))!==view.getUint32(end))invalid()
    const type=decoder.decode(png.subarray(pos+4,pos+8))
    if(pos===8 ? type!=='IHDR' || end-pos!==21 : type==='IHDR')invalid()
    if(type==='IDAT')image=true
    if(type==='IEND') {
      if(!image || end+4!==png.length || end!==pos+8)invalid()
      chunks.push(cardChunk(card),png.subarray(pos))
      const result=new Uint8Array(chunks.reduce((n,chunk)=>n+chunk.length,0))
      let offset=0
      for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length}
      return result
    }
    if(!isCardChunk(type,png.subarray(pos+8,end)))chunks.push(png.subarray(pos,end+4))
    pos=end+4
  }
  invalid()
}
