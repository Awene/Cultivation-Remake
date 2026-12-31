// 单页试阅。只读取本次战斗的公开回执与试阅起始信息，绝不操作当前存档。
const $=id=>document.getElementById(id)
const el=(tag,cls,text)=>{
  const n=document.createElement(tag)
  if(cls)n.className=cls
  if(text!=null)n.textContent=text
  return n
}
const fmt=value=>value.toLocaleString('zh-CN')
const icon=name=>{
  const ns='http://www.w3.org/2000/svg'
  const svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use')
  svg.setAttribute('class','icon')
  svg.setAttribute('aria-hidden','true')
  use.setAttribute('href','#'+name)
  svg.append(use)
  return svg
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const fx=createSwordFX($('fx'))
const modes=['result','replay','text']
let c,book,view,index=0,move=0,speed=1,playing=false,finished=false,still=false
let stepOnly=false,byMove=false
let timer=0,last=0,elapsed=0,arrived=false,sequence=[],fighters=new Map()
const clamp=(value,max)=>Math.max(0,Math.min(Number.isInteger(value)?value:0,max))
const phases={hit:'命中',miss:'未命中',crit:'暴击',guard:'格挡',heal:'恢复',summon:'出战',thunder:'落雷',other:''}
function save(){
  const hash=new URLSearchParams({case:c.id})
  if(view!=='result')hash.set('view',view)
  if(view==='replay'){
    hash.set('round',index+1)
    if(speed!==1)hash.set('speed',speed)
    if(move)hash.set('move',move+1)
    if(!$('detail').hidden)hash.set('detail','1')
  }
  if(view==='text'&&$('which').value!=='all')hash.set('round',Number($('which').value)+1)
  if(!$('receipt').hidden)hash.set('receipt','1')
  else if(c.panel.loot)saveFilters(hash)
  if(still)hash.set('still','1')
  if(RemakeTheme.dark)hash.set('night','1')
  try{history.replaceState(null,'','#'+hash)}catch{}
}
function read(){
  const q=new URLSearchParams(location.hash.slice(1))
  setSpeed(Number(q.get('speed')))
  still=q.has('still')
  preferences()
  const sample=battleCases.find(t=>t.id===q.get('case'))||battleCases[0]
  loadCase(sample,modes.includes(q.get('view'))?q.get('view'):'result',Number(q.get('round'))-1,Number(q.get('move'))-1,q)
  if(q.has('receipt')&&c.pickup){showReceipt();return}
  if(c.panel.loot&&(q.get('view')==='loot'||q.has('panel')))scrollToLoot()
  if(view==='replay'){
    if(q.has('detail'))detail(true)
    if(q.has('move')&&!still&&!reduced.matches)seek(index,move,true,true)
    save()
  }
}
function preferences(){
  const dark=RemakeTheme.dark
  document.documentElement.dataset.theme=dark?'night':'day'
  document.querySelector('meta[name=theme-color]').content=dark?'#151f32':'#f4f5f8'
  $('theme').replaceChildren(icon(dark?'sun':'moon'),dark?'日读':'夜读')
  $('theme').setAttribute('aria-pressed',String(dark))
  $('still').disabled=reduced.matches
  $('still').textContent=reduced.matches?'已减少动效':still?'开启动效':'暂停动效'
  $('still').setAttribute('aria-pressed',String(still||reduced.matches))
  document.documentElement.classList.toggle('still',still||reduced.matches)
  if(still||reduced.matches)clearEffects()
}
function clearEffects(){
  fx.clear()
  $('impact').replaceChildren()
  for(const {node} of fighters.values())node.classList.remove('struck','casting','aimed')
}
// 人物只用圆头像。离线档由模板提供默认取景，也接受已有头像、人物志取景和开局的圆框。
const previews=new Map([...$('avatars').content.children].map(img=>[img.dataset.name,img]))
function portrait(person){
  const face=el('span','portrait')
  face.setAttribute('aria-hidden','true')
  if(person.kind){
    const def=person.kind==='阵法'?{...person,kind:'功法',类型:'阵法'}:person
    if(window.RemakeIcons)face.innerHTML=RemakeIcons.icon(def,{size:44})
    if(!face.firstChild)face.append(icon(person.kind==='阵法'?'guard':'summon'))
    if(person.kind==='灵兽'||person.kind==='傀儡')RemakeCompanionArt.mount(face,person,'100%')
    return face
  }
  const mat=el('span','mat')
  face.append(mat)
  const saved=person.portrait
  const sample=previews.get(person.name)
  const src=person.avatar||saved?.image||saved?.src||sample?.getAttribute('src')
  function fallback(){
    mat.replaceChildren()
    mat.classList.add(person.sex==='女'?'woman':'man')
  }
  if(!src){fallback();return face}
  const img=new Image()
  img.alt=''
  img.draggable=false
  img.onerror=fallback
  if(!person.avatar&&saved?.crop?.avatar){
    // 山河人物志保存相对于可拖动余量的 x、y 和缩放。
    const {x,y,z}=saved.crop.avatar
    const pos=x+'% '+y+'%'
    Object.assign(img.style,{objectPosition:pos,transformOrigin:pos,transform:'scale('+z+')'})
  }else if(!person.avatar&&saved?.image&&saved.w&&saved.h&&saved.r){
    // 对应开局 frameAvatar，原图圆心和半径按图像像素计算。
    const {w,h,x,y,r}=saved
    Object.assign(img.style,{width:(50*w/r)+'%',height:'auto',left:'50%',top:'50%',transform:'translate('+(-100*x/w)+'%,'+(-100*y/h)+'%)'})
  }else if(!person.avatar&&!saved&&sample?.dataset.eye){
    const [x,y,z]=sample.dataset.eye.split(' ').map(Number)
    Object.assign(img.style,{width:z*100+'%',height:'auto',left:'50%',top:'45%',transform:'translate('+(-x)+'%,'+(-y)+'%)'})
  }
  mat.append(img)
  img.src=src
  return face
}
function makeUnit(person,slot,mini=false){
  const formation=person.kind==='阵法'
  const node=el('div',mini?'unit companion':'unit fighter')
  const side=Number(person.team.replace('队伍',''))-1
  node.dataset.side=side
  const meta=el('div','readout')
  const name=el('div','name')
  const team=el('span','team',person.kind||person.team)
  const title=el('strong','',person.name)
  const state=el('span','state')
  const bar=el('div','bar')
  bar.setAttribute('aria-hidden','true')
  bar.append(el('i','trail'),el('i','hp'))
  const values=el('div','counts')
  if(!mini&&c.teams.length>3)name.append(title,state)
  else name.append(team,title,state)
  meta.append(name,bar,values)
  node.append(portrait(person),meta)
  if(formation)node.classList.add('formation')
  const record={node,bar,values,state,person,slot,side}
  fighters.set(formation?person.id:person.name,record)
  return node
}
function paintTeams(){
  fighters.clear()
  const siege=c.teams.length>3
  const solos=siege&&new Set(c.teams.map(p=>p.team)).size===c.teams.length
  $('stage').dataset.layout=solos?'solo':'group'
  $('stage').dataset.shape=siege?'siege':c.teams.length===3?'trio':'duel'
  const teams=$('teams'),groups=new Map(),homes=new Map()
  teams.replaceChildren()
  c.teams.forEach((person,slot)=>{
    if(siege&&!groups.has(person.team)){
      const group=el('section','squad')
      group.dataset.side=Number(person.team.replace('队伍',''))-1
      const badge=el('h3','',solos?person.team.replace('队伍',''):person.team)
      badge.setAttribute('aria-label',person.team)
      group.append(badge)
      groups.set(person.team,group)
      teams.append(group)
    }
    const home=el('section','camp')
    home.setAttribute('aria-label',person.name+'与所属单位')
    home.dataset.owner=person.name
    home.dataset.side=Number(person.team.replace('队伍',''))-1
    home.append(makeUnit(person,slot))
    homes.set(person.name,home)
    ;(groups.get(person.team)||teams).append(home)
  })
  // 按主人或维持者归组。共持的阵只画一次，避免将一座阵算成多份。
  for(const unit of [...c.allies,...(c.formations||[])]){
    const owners=unit.kind==='阵法'?(unit.owners||[]):[unit.owner]
    const home=owners.length===1?homes.get(owners[0]):null
    const mini=makeUnit(unit,fighters.get(owners[0])?.slot,true)
    const label=owners.filter(Boolean).join('、')
    mini.dataset.owner=label
    if(home){
      home.append(mini)
    }else{
      const shared=el('section','shared')
      const slots=owners.map(name=>fighters.get(name)?.slot).filter(Number.isInteger)
      if(slots.length>1&&slots.length===owners.length&&!siege){
        const first=Math.min(...slots),last=Math.max(...slots)
        // 三人时每席占三成，席间空半成。双人和三人均按实际维持者位置连线。
        shared.classList.add('linked')
        const span=30+35*(last-first)
        shared.style.setProperty('--join',c.teams.length===2?'18%':(15/span*100)+'%')
        shared.style.setProperty('--left',first*35+'%')
        shared.style.setProperty('--right',(c.teams.length-1-last)*35+'%')
        for(const owner of owners)homes.get(owner)?.classList.add('maintaining')
      }
      shared.append(el('span','holders',label?label+(owners.length>1?' 共持':''):'归属未明'),mini)
      ;(groups.get(unit.team)||teams).append(shared)
    }
  }
}
function setHp(rec,hp,max,status='',structure=false){
  const {bar,node,state,values,person}=rec
  const ready=Number.isFinite(hp)&&max>0
  const ratio=ready?hp/max:0
  const mark=status||''
  node.classList.toggle('fallen',/死亡|落败|收回|离场|逃离|脱战|认输|被俘获|阵破/.test(mark))
  node.classList.toggle('low',ready&&ratio<=.25)
  const kind=person.kind==='阵法'?'灵气':structure||person.kind==='傀儡'?'结构':'气血'
  bar.style.setProperty('--hp',hp>0&&ready?'max(2px,'+(ratio*100)+'%)':'0%')
  bar.classList.toggle('unknown',!ready)
  state.textContent=mark
  state.hidden=!mark
  values.replaceChildren(el('span','pool',kind))
  if(ready)values.append(el('b','',fmt(hp)),el('span','max','/ '+fmt(max)))
  else values.append(el('span','max','待结算'))
  node.setAttribute('aria-label',[person.team,node.dataset.owner,person.kind,person.name,mark,values.textContent].filter(Boolean).join('，'))
}
function combinedStatus(final,end){
  const parts=[final?.status,end?.status].filter(Boolean).flatMap(s=>s.split('·'))
  return [...new Set(parts)].join(' · ')
}
function resultUnits(){
  const last=book.frames.at(-1)?.units??[]
  for(const [name,rec] of fighters){
    if(rec.person.kind==='阵法'){
      const field=book.frames.at(-1)?.formations?.find(f=>f.id===name)
      setHp(rec,field?.mp,field?.max,field?.status)
      continue
    }
    const final=book.final.find(u=>u.name===name)
    const end=last.find(u=>u.name===name)
    const u=final||end
    setHp(rec,u?.hp,u?.max,combinedStatus(final,end),u?.structure)
  }
}
// 多队结算时状态字数骤增。用完整排版测出各行所需的高度，再恢复到当前招式。
let gridWidth=0
function fitSquads(){
  if(view!=='replay'||c.teams.length<=3||!$('teams').clientWidth)return
  gridWidth=$('teams').clientWidth
  const rows=[...fighters.values()].filter(rec=>!rec.person.kind)
  const was=rows.map(({state})=>state.textContent)
  for(const {node} of rows)node.style.removeProperty('--row-height')
  const heights=rows.map(({node})=>Math.ceil(node.getBoundingClientRect().height))
  // 各轮可能先中毒、后落败。只量最终状态会低估中途换行。
  const full=heights.slice()
  for(const frame of book.frames){
    for(const {state,person} of rows){
      const final=frame===book.frames.at(-1)?book.final.find(u=>u.name===person.name):null
      state.textContent=combinedStatus(final,frame.units.find(u=>u.name===person.name))
      state.hidden=!state.textContent
    }
    rows.forEach(({node},i)=>{full[i]=Math.max(full[i],Math.ceil(node.getBoundingClientRect().height))})
  }
  rows.forEach(({state,node},i)=>{
    state.textContent=was[i]
    state.hidden=!was[i]
    node.style.setProperty('--row-height',full[i]+'px')
  })
}
new ResizeObserver(()=>{
  if($('teams').clientWidth!==gridWidth)fitSquads()
}).observe($('teams'))
function showResult(){
  clearEffects()
  $('stage').classList.remove('frozen')
  $('result').textContent=verdict()
  $('duration').textContent=book.duration?'历时 '+book.duration+' 秒':'不计时'
  resultUnits()
  const brief=$('brief')
  brief.replaceChildren()
  const wild=c.teams.filter(p=>p.kind).length
  const facts=[c.spectator?'观战':'参战',new Set(c.teams.map(u=>u.team)).size+' 队 '+(c.teams.length-wild)+' 人']
  if(wild)facts.push('野外单位 '+wild)
  if(c.allies.length)facts.push('随行 '+c.allies.length)
  if(c.formations?.length)facts.push('阵法 '+c.formations.length)
  renderSettlement()
  if(c.ending?.胜方)facts.push(c.ending.胜方+'胜')
  else if(c.ending?.结束原因==='停战')facts.push('双方停战')
  else if(book.reason==='达到轮数')facts.push('交锋未止')
  else if(book.reason==='玩家重伤')facts.push('暂停待命')
  if(c.teams.length>=12||book.frames.length>=20){
    facts.push(sequence.flat().length+' 式',c.panel.rounds.join('\n').split('\n').length+' 行轮报')
  }
  for(const fact of facts)brief.append(el('span','',fact))
  $('watch').lastChild.textContent=book.duration?'战斗回放':'回看交涉'
}
function rawText(){
  const v=$('which').value
  const text=v==='all'?c.panel.rawText:book.frames[Number(v)].raw
  $('raw').textContent=text
  $('raw').scrollTop=0
  $('lines').textContent=text.split('\n').length+' 行'
  $('toFrame').textContent=v==='all'?'从头回放':'回放此轮'
  save()
}
function mode(target,start=false){
  stop()
  clearEffects()
  detail(false)
  view=target
  $('scroll').dataset.mode=view
  for(const b of $('views').children)b.setAttribute('aria-pressed',String(b.dataset.view===view))
  $('visual').hidden=view==='text'
  $('settlement').hidden=true
  $('player').hidden=view!=='replay'
  $('summary').hidden=view!=='result'
  if($('summary').hidden&&document.activeElement===$('watch'))$('views').children[1].focus({preventScroll:true})
  $('transcript').hidden=view!=='text'
  if(view==='result'){
    for(const {node} of fighters.values())node.style.removeProperty('--row-height')
    showResult()
  }
  if(view==='text')rawText()
  if(view==='replay'){
    if(c.teams.length>3)updateReadings(0)
    fitSquads()
    seek(index,move,start)
  }
  save()
}
function loadCase(sample,target='result',at=-1,step=-1,q=new URLSearchParams()){
  $('battleStory').hidden=false
  $('receipt').hidden=true
  stop()
  clearEffects()
  c=sample
  book=parseBattle(c)
  sequence=book.frames.map(f=>f.events.length?f.events:[{kind:'other',skill:'轮末',actor:'',target:'',value:'',text:f.raw}])
  index=clamp(at,book.frames.length-1)
  move=clamp(step,sequence[index].length-1)
  for(const button of $('cases').querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.case===c.id))
  $('before').textContent=c.before
  $('after').textContent=c.after
  $('hint').textContent=c.hint
  $('place').textContent=book.title
  $('battleType').textContent=c.battleType
  $('which').replaceChildren(new Option('完整战报','all'),...book.frames.map((f,i)=>new Option(f.label||'第 '+(i+1)+' 轮',String(i))))
  if(at>=0)$('which').value=String(index)
  // 单轮混战也能直接跳向任意一式。跨轮时，整条时间轴用于定位回合。
  byMove=sequence.length===1
  const total=byMove?sequence[0].length:sequence.length
  const unit=byMove?'式':'轮'
  for(const [id,label] of [['back','上一'],['forward','下一']]){
    $(id).title=label+unit
    $(id).setAttribute('aria-label',label+unit)
  }
  $('cursor').setAttribute('aria-label',byMove?'定位招式':'定位回合')
  $('cursor').disabled=total===1
  $('cursor').max=total
  $('ticks').replaceChildren(...Array.from({length:total},()=>el('i')))
  $('track').classList.toggle('single',total===1)
  $('track').classList.toggle('dense',total>24)
  paintTeams()
  prepareDraft()
  prepareLoot(q)
  drawTrend()
  mode(target,false)
}

// 只使用已知的轮前快照与明确的实扣。遇到交涉或未记录的被动效果，以轮末原文为准。
function updateReadings(count){
  const frame=book.frames[index]
  const prev=index?book.frames[index-1].units:[...c.teams,...c.allies]
  const end=count>=sequence[index].length
  if(end&&index===book.frames.length-1)return resultUnits()
  for(const [name,rec] of fighters){
    if(rec.person.kind==='阵法'){
      const source=end?frame.formations:index?book.frames[index-1].formations:c.formations
      const field=source?.find(f=>f.id===name)
      const event=end?null:sequence[index].slice(0,count).findLast(e=>e.target===name&&e.remaining!=null)
      setHp(rec,event?.remaining??field?.mp,field?.max,event?.status??field?.status)
      continue
    }
    const stop=frame.units.find(u=>u.name===name)
    const initial=prev.find(u=>u.name===name)
    if(end&&stop){setHp(rec,stop.hp,stop.max,stop.status,stop.structure);continue}
    let hp=initial?.hp
    for(const event of sequence[index].slice(0,count)){
      if(event.target===name&&event.value&&initial)hp+=Number(event.value.replace('−','-'))
    }
    const exit=sequence[index].slice(0,count).findLast(e=>e.target===name&&isDeparture(e))
    setHp(rec,hp,initial?.max,exit?.status||exit?.skill||initial?.status||initial?.离场,initial?.structure)
  }
}
function aim(rec){
  const container=$('stage').getBoundingClientRect()
  if(!rec)return [container.width*.5,container.height*.18]
  const face=rec.node.querySelector('.portrait')
  const p=(face.offsetWidth?face:rec.node).getBoundingClientRect()
  return [p.x-container.x+p.width/2,p.y-container.y+p.height/2]
}
function strike(event){
  if(still||reduced.matches||event.kind==='other')return
  const source=fighters.get(event.actor),dest=fighters.get(event.target)
  if(!dest)return
  const to=aim(dest)
  const from=event.kind==='thunder'?[to[0]-25,0]:aim(source)
  const kind=event.kind
  fx.strike({from,to,kind,controlled:true,side:source?.side%2||0})
}
function impact(event){
  const rec=fighters.get(event.target)
  if(!rec||event.kind==='other')return
  if(!still&&!reduced.matches&&event.kind!=='miss')rec.node.classList.add('struck')
  const value=event.value
  const caption=event.kind==='crit'?'暴击 '+value:value||phases[event.kind]
  if(!caption)return
  if(still||reduced.matches)return
  const n=el('div','float '+event.kind,caption)
  $('impact').replaceChildren(n)
  placeImpact(rec,n)
}
function placeImpact(rec,n){
  const [x,y]=aim(rec)
  const w=$('stage').clientWidth
  const edge=n.offsetWidth*.56+6
  const gap=rec.person.kind?35:c.teams.length>3?20:w<540?28:52
  n.style.left=Math.max(edge,Math.min(w-edge,x))+'px'
  n.style.top=Math.max(n.offsetHeight+7,y-gap)+'px'
}
new ResizeObserver(()=>{
  const n=$('impact').firstChild
  if(n&&view==='replay')placeImpact(fighters.get(sequence[index][move].target),n)
}).observe($('stage'))
// 只描当楼所列的轮末气血。没有上一轮记录的单位不向前补线。
function drawTrend(){
  const long=book.frames.length>=4
  $('track').classList.toggle('history',long)
  $('trend').replaceChildren()
  $('track').title=long?'拖动定位 · 折线按阵营颜色标示各轮结束时的气血比例':byMove?'拖动定位招式':'拖动定位回合'
  if(!long)return
  for(const person of c.teams){
    const curve=document.createElementNS('http://www.w3.org/2000/svg','polyline')
    const points=[]
    for(const [i,f] of book.frames.entries()){
      const u=f.units.find(x=>x.name===person.name)
      if(!u?.max)break
      points.push([1000*i/(book.frames.length-1),44-40*u.hp/u.max])
    }
    curve.setAttribute('points',points.join(' '))
    curve.setAttribute('vector-effect','non-scaling-stroke')
    curve.dataset.side=fighters.get(person.name).side
    $('trend').append(curve)
  }
}
function drawDetail(event){
  const roll=event.text.match(/d20\((\d+)\)([^=\s]*)=(\d+) 对 d20\((\d+)\)([^=\s]*)=(\d+)，(未命中|命中|暴击)/)
  $('rolls').replaceChildren()
  $('rolls').hidden=!roll
  if(event.action==='escape'&&event.target&&Number.isFinite(event.run)){
    $('rolls').hidden=false
    $('rolls').append(chaseScore(event))
  }
  if(roll){
    const die=i=>{
      const side=el('span','roll')
      side.append(el('b','die',roll[i]),el('span','',roll[i+1]+' = '+roll[i+2]))
      return side
    }
    $('rolls').append(die(1),el('strong','',roll[7]),die(4))
  }
  $('evidence').textContent=event.text
}
function detail(open){
  $('detail').hidden=!open
  $('judge').setAttribute('aria-expanded',String(open))
  $('judge').lastChild.textContent=open?'合上':'细看'
  if(open){
    if(playing)pause()
    drawDetail(sequence[index][move])
  }
}
$('judge').onclick=()=>{detail($('detail').hidden);save()}
function checkRail(){
  const row=$('moves')
  if(!row.clientWidth)return
  $('earlier').disabled=row.scrollLeft<=2
  $('later').disabled=row.scrollLeft+row.clientWidth>=row.scrollWidth-2
}
for(const [i,side] of ['earlier','later'].entries()){
  $(side).onclick=()=>{
    const row=$('moves')
    row.scrollBy({left:(i?1:-1)*row.clientWidth*.82,behavior:still||reduced.matches?'instant':'smooth'})
  }
}
$('moves').addEventListener('scroll',checkRail,{passive:true})
new ResizeObserver(()=>{
  if(view==='replay'&&$('moves').clientWidth)markMove()
}).observe($('moves'))

// 未收录公开图样的判定和状态保留原有标记，不按名字猜测品质或五行。
function techniqueIcon(event,size){
  const def=c.images?.[event.skill]??(event.skill==='机体攻击'?c.allies.find(p=>p.kind==='傀儡'&&p.name===event.actor):null)
  return def&&window.RemakeIcons?RemakeIcons.icon(def,{size}):''
}
const shownName=key=>fighters.get(key)?.person.name??key
// 离场通知的行动者可能是出手者，真正落败的是通知中点名的目标。
function isDeparture(event){
  return event.action==='exit'||(event.kind==='other'&&/^(死亡|落败|被俘获|逃离|收回)$/.test(event.skill))
}
function isNotice(event){
  return event.target&&(isDeparture(event)||event.kind==='other'&&event.skill.startsWith('获得'))
}
function describe(event){
  const label=event.skill||phases[event.kind]||'轮末'
  const nodes=[]
  const subject=isNotice(event)?event.target:event.actor
  if(subject)nodes.push(el('span','actor',shownName(subject)))
  const technique=el('strong','technique',label)
  technique.insertAdjacentHTML('afterbegin',techniqueIcon(event,32))
  nodes.push(technique)
  if(event.target&&event.target!==subject&&event.kind!=='summon'){
    nodes.push(el('span','target',(event.action==='escape'?'追击者 · ':'→ ')+shownName(event.target)))
  }
  const pool=fighters.get(event.target)?.person.kind==='傀儡'?'结构':event.resource
  if(event.value)nodes.push(el('b',event.kind==='heal'?'restore':'loss',(event.kind==='crit'?'暴击 ':'')+pool+' '+event.value+(event.status?' · '+event.status:'')))
  else if(event.kind==='miss')nodes.push(el('b','miss','未命中'))
  $('action').replaceChildren(...nodes)
  if(!$('detail').hidden)drawDetail(event)
}
function sync(){
  $('reviewEnd').hidden=!finished
  const end=finished?'重新播放':playing?'暂停':'播放'
  $('playing').setAttribute('aria-label',end)
  $('playing').title=end
  $('playing').replaceChildren(icon(finished?'again':playing?'stop':'play'))
  $('player').dataset.state=playing?'playing':finished?'done':'paused'
  $('stage').classList.toggle('frozen',!playing)
  syncPosition()
}
function syncPosition(){
  const pos=byMove?move:index,total=Number($('cursor').max)
  $('back').disabled=!pos
  $('forward').disabled=pos===total-1
  $('clock').textContent=total===1&&!book.duration?'交涉':(pos+1)+'/'+total+(byMove?' 式':' 轮')
  $('cursor').value=pos+1
  $('track').style.setProperty('--at',(100*pos/Math.max(1,total-1))+'%')
  $('cursor').setAttribute('aria-valuetext',byMove?'第 '+(move+1)+' 式 '+sequence[index][move].skill:book.frames[index].label)
}
function rail(){
  $('moves').dataset.frame=c.id+'-'+index
  $('moves').replaceChildren(...sequence[index].map((ev,i)=>{
    const button=el('button','move '+ev.kind)
    button.type='button'
    button.title=ev.text
    const mark=ev.kind==='crit'?'duel':ev.kind!=='other'?ev.kind:
      ({escape:'miss',exit:'right',plea:'flag',mercy:'flag',interfere:'dice',control:'guard'})[ev.action]||'roll'
    button.innerHTML=techniqueIcon(ev,28)
    if(!button.firstChild)button.append(icon(mark))
    const subject=isNotice(ev)?shownName(ev.target):''
    button.append(el('span','',ev.skill),el('b','',subject||ev.value||phases[ev.kind]||''))
    const words=subject?[subject,ev.skill]:[shownName(ev.actor),ev.skill,shownName(ev.target),ev.value||phases[ev.kind]]
    button.setAttribute('aria-label',words.filter(Boolean).join(' '))
    button.onclick=()=>seek(index,i,!still&&!reduced.matches,true)
    return button
  }))
}
function markMove(){
  const row=$('moves')
  ;[...row.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===move)))
  const btn=row.children[move],left=btn.offsetLeft-row.scrollLeft
  if(left<2||left+btn.offsetWidth>row.clientWidth-2)row.scrollLeft=btn.offsetLeft-(row.clientWidth-btn.offsetWidth)/2
  checkRail()
}
function progress(){
  const ratio=Math.min(1,elapsed/perMove)
  $('moves').children[move].style.setProperty('--fraction',(ratio*100)+'%')
}
function beginMove(animate){
  elapsed=0
  arrived=!animate
  clearEffects()
  const event=sequence[index][move]
  describe(event)
  $('result').textContent=book.duration?book.frames[index].label:'轮间交涉'
  $('duration').textContent=book.duration?(move+1)+' / '+sequence[index].length+' 式':'不计时'
  syncPosition()
  markMove()
  updateReadings(move+(arrived?1:0))
  const actor=fighters.get(event.actor)
  if(actor)actor.node.classList.add('casting')
  const target=fighters.get(event.target)
  if(target&&target!==actor)target.node.classList.add('aimed')
  if(animate)strike(event)
  progress()
}
const perMove=1600
function tick(now){
  if(!playing)return
  if(!$('scroll').isConnected||document.hidden){pause();return}
  elapsed+=Math.max(0,Math.min(150,now-last))*speed
  if(stepOnly)elapsed=Math.min(elapsed,405)
  fx.at(elapsed)
  last=now
  if(!arrived&&elapsed>=315){
    arrived=true
    updateReadings(move+1)
    impact(sequence[index][move])
  }
  progress()
  if(stepOnly&&elapsed>=405){
    stepOnly=false
    pause()
    return
  }
  if(elapsed>=perMove){
    if(move+1<sequence[index].length)move++
    else if(index+1<sequence.length){index++;move=0;rail()}
    else{
      finished=true
      stop()
      clearEffects()
      $('duration').textContent='回放完毕'
      $('result').textContent=verdict()
      $('reviewEnd').textContent=c.pending?'查看求饶':c.panel.loot?'查看战场遗留':'查看战果'
      sync()
      save()
      return
    }
    beginMove(true)
  }
  timer=requestAnimationFrame(tick)
}
function stop(){
  cancelAnimationFrame(timer)
  playing=false
  fx.pause(true)
}
function pause(){
  stepOnly=false
  stop()
  sync()
  save()
}
function resume(){
  if(finished){seek(0,0,true);return}
  fx.pause(false)
  playing=true
  if(!elapsed)beginMove(true)
  last=performance.now()
  timer=requestAnimationFrame(tick)
  sync()
}
function seek(round,step,run,single=false){
  stop()
  stepOnly=single
  finished=false
  elapsed=0
  index=clamp(round,sequence.length-1)
  move=clamp(step,sequence[index].length-1)
  if($('moves').dataset.frame!==c.id+'-'+index){
    rail()
  }
  if(run)resume()
  else{beginMove(false);sync()}
  save()
}
function startReplay(){
  index=move=0
  mode('replay',true)
}
// 后续回执通过试阅索引单独查阅。面板上的行动始终只填写草稿。
for(const [title,ids] of [
  ['交锋',['duel','clash','watch','formation','soloformation','siege','free','marathon']],
  ['交涉',['plea','mercy','refuse','truce','escape','chase']],
  ['战后',['thunder','treasure','spoils','receipt']]
]){
  const group=el('div','caseGroup')
  group.append(el('strong','',title))
  const list=el('div')
  for(const id of ids){
    const sample=battleCases.find(x=>x.id===(id==='receipt'?'thunder':id))
    const name=({free:'十二人十二队',siege:'十二人四队',escape:'逃跑成功',chase:'逃跑失败',thunder:'落雷遗留',spoils:'被俘只读',receipt:'搜刮回执'})[id]||sample.label
    const b=el('button','',name)
    b.type='button'
    b.dataset.case=id
    b.onclick=()=>{
      loadCase(sample)
      if(id==='receipt')showReceipt()
      else if(sample.panel.loot)scrollToLoot()
    }
    list.append(b)
  }
  group.append(list)
  $('cases').append(group)
}
for(const btn of $('views').children)btn.onclick=()=>{
  const next=btn.dataset.view
  if(view===next)return
  if(next==='text')$('which').value=view==='replay'?String(index):'all'
  if(next==='replay'){
    index=view==='text'&&$('which').value!=='all'?Number($('which').value):0
    move=0
  }
  mode(next,next==='replay')
}
$('reviewEnd').onclick=()=>{
  if(c.panel.loot){scrollToLoot(true);return}
  $('views').firstElementChild.focus({preventScroll:true})
  mode('result')
}
$('playing').onclick=()=>playing?pause():resume()
function locate(pos,run){
  if(byMove)seek(0,pos,run)
  else seek(pos,0,run)
}
$('back').onclick=()=>locate((byMove?move:index)-1,playing)
$('forward').onclick=()=>locate((byMove?move:index)+1,playing)
$('cursor').oninput=()=>locate(Number($('cursor').value)-1,false)
$('watch').onclick=()=>{ $('views').children[1].focus({preventScroll:true});startReplay() }
function setSpeed(rate){
  speed=[.5,1,2].includes(rate)?rate:1
  for(const option of $('speed').children){
    option.setAttribute('aria-pressed',String(Number(option.dataset.rate)===speed))
  }
  $('stage').style.setProperty('--rate',speed)
}
for(const option of $('speed').children)option.onclick=()=>{
  setSpeed(Number(option.dataset.rate))
  save()
}
$('which').onchange=rawText
$('toFrame').onclick=()=>{
  index=$('which').value==='all'?0:Number($('which').value)
  move=0
  $('views').children[1].focus({preventScroll:true})
  mode('replay',true)
}
$('theme').onclick=RemakeTheme.toggle
RemakeTheme.onChange(()=>{preferences();save()})
$('still').onclick=()=>{
  still=!still
  if(playing&&still)pause()
  preferences()
  save()
}
reduced.addEventListener('change',preferences)
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)pause()})
window.addEventListener('hashchange',()=>{if(location.hash.includes('case='))read()})
$('scroll').addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!$('detail').hidden){
    detail(false)
    save()
    $('judge').focus({preventScroll:true})
  }else if(e.key==='Escape'&&view!=='result'){
    $('views').children[0].focus({preventScroll:true})
    mode('result')
  }
})
bindSettlement()
read()
