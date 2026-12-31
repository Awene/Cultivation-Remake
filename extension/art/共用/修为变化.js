// 只读本次结算。progress 为 0–100 的百分数，delta 是回执明列的百分点。
// previous 可省略，steps 只传本次已确认的连续突破序列（含终点）。
;(() => {
'use strict'
const append=(parent,tag,cls,text)=>{
  const el=document.createElement(tag)
  el.className=cls
  if(text!=null)el.textContent=text
  parent.append(el)
  return el
}
const pct=v=>Number.isFinite(v)&&v>=0&&v<=100
const plus=v=>v>0?'+'+v:v<0?'−'+Math.abs(v):'0'
const running=new WeakMap()

// 单人回执用空串表示主角。只有展示层能挂载画稿，回执自身不能指定图片地址。
function avatar(name){
  const frame=document.createElement('span')
  frame.className='cv-avatar'
  frame.dataset.person=name
  frame.dataset.seal=Array.from(name)[0]||'修'
  frame.setAttribute('role','img')
  frame.setAttribute('aria-label',(name||'主角')+'头像')
  return frame
}
function paint(frame,src,x=50,y=50,zoom=1){
  const img=new Image()
  img.alt=''
  img.draggable=false
  img.onerror=()=>img.remove()
  if(zoom!==1)Object.assign(img.style,{
    width:zoom*100+'%',height:'auto',left:'50%',top:'45%',transform:'translate('+(-x)+'%,'+(-y)+'%)'
  })
  frame.replaceChildren(img)
  if(src)img.src=src
  return img
}

function build(host,entry){
  const {name,role,previous,current,steps=[],note}=entry
  const old=previous?.realm
  const final=current.realm
  const from=previous?.progress, to=current.progress
  const across=Boolean(entry.breakthrough||steps.length||(old&&old!==final))
  const compare=!across&&old===final&&pct(from)&&pct(to)
  // 仅在两个读数同境且没有独立实得值时做显示差。不同境界的百分比不可相减。
  const delta=Number.isFinite(entry.delta)?entry.delta:
    compare&&to!==from?Number((to-from).toPrecision(12)):null
  const loss=delta<0
  const color=loss?'down':delta===0?'zero':across?'rise':delta>0?'up':'plain'
  const row=append(host,'div','cv-row cv-'+color)
  const actor=entry.actor??name
  if(typeof actor==='string')row.append(avatar(actor))
  const head=append(row,'div','cv-line')
  if(name){
    const person=append(head,'span','cv-person')
    if(role)append(person,'span','cv-role',role)
    append(person,'strong','',name)
  }
  const route=append(head,'div','cv-route')
  const stops=[]
  const arrow=()=>append(route,'span','cv-arrow','→')
  const stage=(realm,progress,last)=>{
    const stage=append(route,'span','cv-stage'+(last?' cv-last':''))
    if(realm)append(stage,'span','cv-realm',realm)
    if(pct(progress))append(stage,'span','cv-percent',progress+'%')
    stops.push(stage)
  }
  const recorded=steps.length>0&&steps[steps.length-1]===final
  if(across){
    if(old){stage(old,from,false);arrow()}
    else append(route,'span','cv-leading','突破至')
    if(recorded){
      for(const step of steps.slice(0,-1)){stage(step,null,false);arrow()}
    }
    stage(final,to,true)
  }else{
    append(route,'span','cv-realm cv-same',final)
    if(compare&&from!==to){stage('',from,false);arrow()}
    stage('',to,true)
  }

  const value=append(head,'div','cv-diff')
  if(across&&old){
    const count=steps.length
    const times=count<10?'零一二三四五六七八九'[count]:count
    append(value,'span','cv-break',recorded&&count>1?'连破'+times+'境':'突破')
  }
  if(delta!==null){
    const data=append(value,'span','cv-sign')
    if(delta===0)append(data,'span','cv-unit','实得 ')
    append(data,'strong','',plus(delta))
    append(data,'span','cv-unit',' 个百分点')
  }
  if(!value.childElementCount)value.remove()
  if(!pct(to)){
    if(note)append(row,'div','cv-note',note)
    return null
  }
  const gauge=append(row,'div','cv-track')
  gauge.setAttribute('aria-hidden','true')
  const base=append(gauge,'span','cv-base')
  const change=append(gauge,'span','cv-change')
  const tip=append(gauge,'span','cv-tip')
  if(note)append(row,'div','cv-note',note)

  // 保留确切读数，即使新增区间小于一像素。菱形光点只标记位置。
  function paint(a,b){
    const left=Math.min(a,b)
    base.style.width=left+'%'
    change.style.left=left+'%'
    change.style.width=Math.abs(b-a)+'%'
    tip.style.left=b+'%'
    tip.hidden=b===0
  }
  const mark=i=>stops.forEach((el,j)=>el.classList.toggle('cv-lit',j===i))
  const settled=()=>{
    paint(compare?from:across?0:to,to)
    mark(-1)
    row.classList.remove('cv-playing')
  }
  settled()
  // 缺少旧读数的回执仅呈现落点，不重建经过。
  if(!old||!pct(from)||(!across&&(!compare||from===to)))return null
  const segments=[]
  if(across){
    segments.push([from,100])
    if(recorded)for(let i=1;i<steps.length;i++)segments.push([0,100])
    segments.push([0,to])
  }else segments.push([from,to])
  const period=segments.length>1?860:1250
  let prev=-1
  return t=>{
    const i=Math.floor(t/period)
    if(i>=segments.length){settled();return false}
    if(i!==prev){
      row.classList.add('cv-playing')
      if(across)mark(i)
      prev=i
    }
    const [a,b]=segments[i]
    const x=Math.min(1,(t%period)/period*1.3)
    paint(a,a+(b-a)*x*x*(3-2*x))
    return true
  }
}

function stop(host){
  const finish=running.get(host)
  if(finish)finish()
}
function draw(host,entries,{motion=true}={}){
  stop(host)
  host.replaceChildren()
  host.classList.add('cv-results')
  let tracks=entries.map(e=>build(host,e)).filter(Boolean)
  if(!motion||!tracks.length||matchMedia('(prefers-reduced-motion: reduce)').matches)return
  let id,start
  const finish=()=>{
    cancelAnimationFrame(id)
    for(const update of tracks)update(Infinity)
    running.delete(host)
  }
  function tick(now){
    if(!host.isConnected){finish();return}
    start??=now
    tracks=tracks.filter(update=>update(now-start))
    if(tracks.length)id=requestAnimationFrame(tick)
    else running.delete(host)
  }
  running.set(host,finish)
  id=requestAnimationFrame(tick)
}
globalThis.RemakeCultivation=Object.freeze({draw,stop,avatar,paint})
})()
