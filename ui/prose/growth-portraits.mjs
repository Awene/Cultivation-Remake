import {peekStat} from '../../src/history.mjs'
import {portrait} from '../opening/paintings.mjs'
import {frameAvatar,validatePortrait} from '../opening/portrait.mjs'
import {art,openingArt} from './media.mjs'
import {Progress} from './library.mjs'

function paint(frame,person,custom){
  if(custom){
    try{
      validatePortrait(custom)
      const image=Progress.paint(frame)
      image.onerror=()=>{
        if(image.parentNode===frame)paint(frame,person)
      }
      frameAvatar(image,custom)
      return
    }catch{ /* 附件损坏仍可使用当楼的默认取景。 */ }
  }
  frame.replaceChildren()
  if(!person||person.npc信息?.隐藏预设外貌)return
  if(person.人物ID==='npc_fj_04_002')return Progress.paint(frame,art('han'),60,31,1.35)
  if(person.人物ID==='npc_enemy_li')return Progress.paint(frame,art('li'))
  const {元阴,元阳}=person.体质??{}
  const sex=person.性别??(元阴!=null&&元阳==null?'女':元阳!=null&&元阴==null?'男':null)
  if(!['女','男'].includes(sex))return
  try{
    const {id,x,y,zoom}=portrait(person.种族,Number(sex==='女'))
    Progress.paint(frame,openingArt(id),x,y,zoom)
  }catch{ /* 未收录的种族保留字印。 */ }
}

// 与人物志的图键一致。只按本局范围和确定身份读取已有图片，不枚举图片、不创建库。
const tag=(prefix,value)=>prefix+encodeURIComponent(value).replaceAll('.','%2E').replaceAll("'",'%27')
function personKey(p,mine){
  if(mine)return 'su'
  if(p?.人物ID)return tag('npc-',p.人物ID)
}
async function localArt(scope,requests){
  const storage=globalThis.indexedDB
  if(!scope||!requests.size||!storage?.databases)return
  const name='山河人物志·立绘/'+scope
  if(!(await storage.databases()).some(db=>db.name===name))return
  const open=storage.open(name)
  open.onupgradeneeded=()=>open.transaction.abort()
  open.onerror=event=>event.preventDefault()
  open.onsuccess=()=>{
    const db=open.result
    try{
      const store=db.transaction('portraits','readonly').objectStore('portraits')
      for(const [key,callbacks] of requests){
        const req=store.get(key)
        req.onsuccess=()=>{
          if(!req.result)return
          for(const apply of callbacks)apply(req.result)
        }
      }
    }catch{ /* 本机没有可读图册。 */ }
    finally{db.close()}
  }
}

function photo(frame,record){
  const blob=record instanceof Blob?record:record.blob
  if(!(blob instanceof Blob)||!['image/png','image/jpeg','image/webp','image/avif'].includes(blob.type))return
  const url=URL.createObjectURL(blob),img=new Image()
  img.alt=''
  img.draggable=false
  img.onerror=()=>URL.revokeObjectURL(url)
  img.onload=()=>{
    URL.revokeObjectURL(url)
    if(frame.isConnected)frame.replaceChildren(img)
  }
  const crop=record.crop?.avatar
  if(crop){
    const pos=crop.x+'% '+crop.y+'%'
    Object.assign(img.style,{objectPosition:pos,transformOrigin:pos,transform:'scale('+crop.z+')'})
  }
  img.src=url
}

// 只给已挂载的头像取景。旧楼不为补图解压，也不按出场顺序或最新楼猜身份。
export function paintGrowthPortraits(root,slot,custom,scope){
  if(!root?.querySelectorAll||!slot||slot.remake_expired||slot.remake_pending)return
  const save=peekStat(slot)
  const hero=save?.玩家名??(save?.人物?.沈青舟&&!save.开局?'沈青舟':undefined)
  const lookup=name=>name&&save?.人物&&Object.hasOwn(save.人物,name)?save.人物[name]:null
  const requests=new Map()
  function request(key,frame,draw){
    if(!key||!scope)return
    if(!requests.has(key))requests.set(key,[])
    requests.get(key).push(record=>{if(frame.isConnected)draw(frame,record)})
  }
  for(const host of root.querySelectorAll('.remake-event[data-event]')){
    const panel=host.shadowRoot
    if(!panel)continue
    for(const frame of panel.querySelectorAll('.cv-avatar')){
      const name=frame.dataset.person||hero
      const person=lookup(name)
      const mine=!frame.dataset.person||name===hero
      if(name)frame.dataset.seal=Array.from(name)[0]
      try{
        if(person)request(personKey(person,mine),frame,photo)
        paint(frame,person,mine?custom:null)
      }catch{ /* 未知种族或画稿不可用时保留字印。 */ }
    }
    for(const frame of panel.querySelectorAll('[data-companion-frame]')){
      const ref=RemakeCompanionArt.reference(frame)
      if(!ref)continue
      if(ref.origin){
        // 化形后已脱离原持有栏，只认本楼新人物记载的原身。
        const p=lookup(ref.origin)
        if(p?.生平?.includes('灵兽化形'))RemakeCompanionArt.restore(frame,p.原身)
        continue
      }
      const owner=ref.owner??(['feed','teach','repair'].includes(host.dataset.event)?hero:null)
      const p=lookup(owner),group=p?.持有?.[ref.kind]
      if(!group||!Object.hasOwn(group,ref.name))continue
      const u=group[ref.name],proto=u?.成长?.原型||u?.种族
      if(!proto)continue
      if(!ref.prototypeName&&host.dataset.event==='repair')RemakeCompanionArt.restore(frame,proto)
      if(proto!==ref.prototypeName)continue
      const key=personKey(p,owner===hero)
      if(key)request(tag('ally-',JSON.stringify([key,ref.kind,ref.name,proto])),frame,
        (el,record)=>RemakeCompanionArt.restore(el,null,record))
    }
  }
  localArt(scope,requests).catch(()=>{}) // 浏览器禁用本地图库时保留内置画稿。
}
