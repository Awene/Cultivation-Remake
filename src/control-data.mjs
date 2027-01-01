import {hashText} from '../lib/settlement/mvu-commit.mjs'
import {worldRules} from './world-rules.mjs'
import {人物工具定义} from '../lib/character/generate.mjs'

export const localId=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')

// 只接收可见文字和稳定引用。地图拓扑、规则、数值、GM 资料和已登场实例均留给各自的维护源。
const fail=reason=>{throw Error(reason)}
const key=x=>hashText(JSON.stringify(x))
const plain=x=>!!x&&typeof x==='object'&&!Array.isArray(x)
const text=(s,n=30000)=>typeof s==='string'&&s.length<=n&&!/[\0]|<\/?(?:script|iframe|object|panel|story_end|character_profile)\b/i.test(s)
const label=s=>text(s,64)&&s.trim()&&!/[\r\n<>]/.test(s)
const one=(obj,keys)=>plain(obj)&&Object.keys(obj).every(k=>keys.includes(k))
export const fields={person:['称号','身份','公开概述','相貌','衣着偏好','行事作风','常去之处'],place:['简述','公开概述','风俗与规矩'],global:['常驻正文']}
const titles=['凡界与三陆','修行与通商','修士惯例与族群','传音与符信','物件与生死']
const strings=xs=>xs.map(x=>typeof x==='string'?x:Array.isArray(x)?x.join('、'):'')
export const bookKey=ref=>JSON.stringify([ref.releaseId,ref.contentSetId,ref.manifestHash??''])
export const levels=人物工具定义.function.parameters.properties.L.enum
export function officialRows(data){
  const rows=[]
  const push=(kind,id,name,values,node=false)=>{
    const vs=strings(values)
    rows.push({kind,id,name,node,fields:Object.fromEntries(fields[kind].map((k,i)=>[k,vs[i]]))})
  }
  for(const x of data.npcCatalog){
    const p=x.layers?.public??{}
    push('person',x.id,x.name,[x.title,p.identity??x.role,x.summary,p.appearance,p.stylePreference,p.manner,p.habitualPlaces])
  }
  for(const d of data.loreDomains)for(const n of [d.domain,...d.areas,...d.nodes])
    push('place',n.id,n.name,[n.brief,n.public?.overview,n.public?.rules],d.nodes.includes(n))
  worldRules.split('\n').forEach((v,i)=>push('global','base-rule-'+i,titles[i]??'常驻设定'+(i+1),[v]))
  return rows
}
export function personalBook(ref,name,copy){
  if(!label(name))fail('请为副本起一个简短名称')
  return {format:1,version:bookKey(ref),id:localId(),name,entries:structuredClone(copy?.entries??[])}
}
export function validateBook(book,data,ref){
  if(!one(book,['format','version','id','name','entries'])||book.format!==1||book.version!==bookKey(ref)||
    !label(book.name)||typeof book.id!=='string'||!/^[a-f0-9]{32}$/.test(book.id)||!Array.isArray(book.entries)||book.entries.length>2000||JSON.stringify(book).length>1000000)
    fail('世界书副本版本、名称或大小不符，未应用')
  const rows=officialRows(data),index=new Map(rows.map(x=>[x.id,x])),ids=new Set()
  const names=new Set(data.npcCatalog.flatMap(x=>[x.name,...(x.aliases??[])]))
  for(const r of book.entries){
    if(!one(r,['kind','id','name','fields','deleted','parent','level'])||typeof r.kind!=='string'||typeof r.id!=='string'||ids.has(r.id)||!Object.hasOwn(fields,r.kind))fail('条目重复或格式不符')
    ids.add(r.id)
    const base=index.get(r.id)
    if(base){
      if(r.kind!==base.kind||r.name!==base.name||r.parent!=null||r.level!=null)fail('官方条目的编号、名称及类型固定')
    }else{
      if(!label(r.name)||!label(r.id)||!/^local-[a-f0-9-]{12,56}$/.test(r.id))fail('新增条目须有独立编号和名称')
      if(r.kind==='global'&&(r.parent!=null||r.level!=null)||r.kind==='place'&&r.level!=null)fail('多余的节点或境界')
      if(r.kind!=='global'&&!index.get(r.parent)?.node)fail('新增人物或地点须关联已有地图节点')
      if(r.kind==='person') {
        if(!levels.includes(r.level)||names.has(r.name)||r.name!==r.name.trim()||r.name in Object.prototype||r.name==='prototype'||r.name.includes('/'))fail('人物重名或境界无效')
        names.add(r.name)
      }
    }
    if(r.deleted!==undefined){
      if(!base||r.kind==='global'||r.deleted!==true||r.fields!==undefined)fail('不能移除此项')
    }else if(!one(r.fields,fields[r.kind])||fields[r.kind].some(k=>!text(r.fields[k]))||
      r.kind==='global'&&!r.fields.常驻正文.trim())fail('文字字段不完整、过长或含结构标签')
  }
  return structuredClone(book)
}
export function listBook(rows,book){
  const all=new Map(rows.map(x=>[x.id,x]))
  for(const entry of book?.entries??[])all.set(entry.id,{...entry,changed:true})
  return [...all.values()]
}
export function applyBook(data,book,ref,save){
  if(book==null||book.version!==bookKey(ref))return {data,rules:worldRules}
  const {entries}=validateBook(book,data,ref)
  if(!entries.length)return {data,rules:worldRules}
  const out={...data,loreDomains:structuredClone(data.loreDomains),npcCatalog:structuredClone(data.npcCatalog)}
  const existing=new Set(Object.values(save?.人物??{}).map(p=>p.人物ID))
  const catalog=new Map(out.npcCatalog.map(p=>[p.id,p]))
  const places=new Map(out.loreDomains.flatMap(d=>[d.domain,...d.areas,...d.nodes]).map(p=>[p.id,p]))
  const rules=new Map(worldRules.split('\n').map((v,i)=>['base-rule-'+i,v]))
  for(const r of entries){
    const f=r.fields??{}
    if(r.kind==='global'){rules.set(r.id,f.常驻正文);continue}
    if(r.kind==='place'){
      if(r.parent)continue
      const n=places.get(r.id)
      n.brief=f.简述??''
      n.public={...n.public,overview:f.公开概述??'',rules:f.风俗与规矩??''}
      if(r.deleted)n.public={overview:'',rules:'',landmarks:[],loreHooks:[]}
      continue
    }
    if(existing.has(r.id))continue
    const entry=catalog.get(r.id)
    const home=places.get(entry?.homeNodeId??r.parent)
    const match=row=>row.npcId?row.npcId===r.id:row.name===r.name
    if(r.deleted){
      catalog.delete(r.id)
      if(home?.roster)home.roster=home.roster.filter(row=>!match(row))
      continue
    }
    const npc=entry??{id:r.id,name:r.name,mode:'blueprint',homeNodeId:r.parent,home:places.get(r.parent).name,
      importance:'普通人物',args:{姓名:r.name,L:r.level,生平:[]}}
    npc.title=f.称号
    if(!entry||f.身份!==(entry.layers?.public?.identity??entry.role))npc.role=f.身份
    npc.summary=f.公开概述
    npc.layers??={}
    npc.layers.public={...npc.layers.public,identity:f.身份,appearance:f.相貌,stylePreference:f.衣着偏好,manner:f.行事作风,habitualPlaces:f.常去之处}
    // 人物检索与当地名册必须在同一轮看到同一个 ID，否则正文会继续引用已移除的人物。
    if(!entry){
      home.roster??=[]
      home.roster.push({name:r.name,role:npc.role||'当地人物',npcId:r.id,mode:'blueprint',tool:'prepare_character',args:npc.args,summary:npc.summary})
    }else if(home?.roster)home.roster=home.roster.map(row=>match(row)?{...row,role:npc.role,summary:npc.summary}:row)
    catalog.set(r.id,npc)
    if(r.id===data.hanLore.id)out.hanLore={...data.hanLore,layers:npc.layers}
  }
  for(const r of entries)if(r.kind==='place'&&r.parent){
    const n=places.get(r.parent),more=r.name+'　'+Object.values(r.fields).filter(Boolean).join('。')
    n.public??={}
    n.public.overview=[n.public.overview,more].filter(Boolean).join('\n')
    n.brief=[n.brief,r.name+' '+r.fields.简述].filter(Boolean).join('。')
  }
  out.npcCatalog=[...catalog.values()]
  return {data:out,rules:[...rules.values()].join('\n')}
}

// 原事件与原章永不回写。仅在本分支重放完原始知情、状态和关联后，覆盖允许修订的文字。
export function memoryRows(archive){
  return ['volumes','chapters','events'].flatMap(kind=>(archive[kind]??[]).map(row=>{
    const original={title:row.title??'',summary:row.summary??'',keywords:row.keywords??[]}
    return {id:kind+'/'+row.id,kind,original,range:row.floorRange??[row.floor,row.floor],source:key([row.id,row.floorRange,row.floor,row.swipe,original])}
  }))
}
function validValue(value){
  return one(value,['title','summary','keywords'])&&text(value.title,80)&&text(value.summary,1200)&&!!value.summary.trim()&&
    Array.isArray(value.keywords)&&value.keywords.length<=16&&value.keywords.every(k=>label(k))
}
export function validateControls(controls,data,ref){
  if(controls===undefined)return
  if(!one(controls,['memory','book']))fail('本局管理格式不符')
  if(Object.hasOwn(controls,'book')){
    const b=controls.book
    if(typeof b?.version!=='string')fail('副本版本缺失')
    if(b.version===bookKey(ref))validateBook(b,data,ref)
    else if(JSON.stringify(b).length>1000000)fail('旧副本过大')
  }
  if(Object.hasOwn(controls,'memory')&&(!plain(controls.memory)||Object.entries(controls.memory).some(([k,v])=>
      !/^(events|chapters|volumes)\/.+/.test(k)||!one(v,['source','value'])||!text(v.source,96)||!validValue(v.value))))
    fail('记忆修订格式不符')
}
export function editMemory(archive,changes,op){
  const row=memoryRows(archive).find(x=>x.id===op.id)
  if(!row||row.source!==op.source)fail('记忆来源已变化，请重新读取')
  const current=changes?.[op.id]
  if(key(current??null)!==key(op.before??null))fail('记忆已被修订，请重新打开')
  const next={...changes}
  if(op.reset)delete next[row.id]
  else{
    const value=op.value
    if(!validValue(value))fail('只可修订标题、摘要与关键词')
    next[row.id]={source:row.source,value:structuredClone(value)}
  }
  return next
}
export function reviseArchive(archive,changes){
  if(!changes||!Object.keys(changes).length)return archive
  const sources=new Map(memoryRows(archive).map(r=>[r.id,r.source]))
  const result={...archive}
  for(const kind of ['volumes','chapters','events'])result[kind]=(archive[kind]??[]).map(row=>{
    const id=kind+'/'+row.id,x=changes[id]
    if(!x||x.source!==sources.get(id))return row
    const {title,summary,keywords}=x.value
    return {...row,title,summary,keywords:[...keywords]}
  })
  return result
}
export function reviseControls(p,op,data,ref,archive){
  const old=p.本局管理??{},next={...old}
  if(op.type==='memory')next.memory=editMemory(archive,old.memory,op)
  else if(op.type==='book'){
    if(op.book===null)delete next.book
    else next.book=validateBook(op.book,data,ref)
  }else fail('未知修订')
  return {...p,本局管理:next}
}
