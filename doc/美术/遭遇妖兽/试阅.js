'use strict'
const $=id=>document.getElementById(id)
const sheet=$('dossier')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const levels=['known','seen','raw']
let current,level,motion

function put(parent,tag,txt){
  const item=document.createElement(tag)
  item.textContent=txt
  parent.append(item)
  return item
}
function pressed(node,selected){
  node.setAttribute('aria-pressed',String(selected))
}
// 试阅中明确区分当楼回执和可选公开信息。只看到外形时不索取特长、五行或技能。
function visible(sample){
  const {basic,profile,skills,painting}=sample
  if(level==='raw'||!profile)return {basic}
  if(level==='seen'){
    const {种族,描述,体型}=profile
    return {basic,profile:{种族,描述,体型,原型:profile.成长?.原型},painting}
  }
  return {basic,profile,skills,painting}
}
function ref({basic,profile}){
  return RemakeIcons.ref(profile,{kind:'灵兽',name:basic.name,rank:basic.quality})
}
function save(){
  const p=new URLSearchParams({case:current})
  if(level!=='known')p.set('source',level)
  if(sheet.open)p.set('book','1')
  if(!motion)p.set('still','1')
  history.replaceState(null,'','#'+p)
}
function animate(){
  const sky=$('airborne')
  sky.replaceChildren()
  const enabled=motion&&!reduced.matches
  $('motion').textContent=reduced.matches?'系统减弱动效':motion?'关闭动效':'开启动效'
  $('motion').disabled=reduced.matches
  $('replay').disabled=!enabled||$('scene').hidden
  if($('replay').disabled)return
  for(let i=0;i<26;i++){
    const fleck=put(sky,'i','')
    fleck.style.left=(18+i*29%81)+'%'
    fleck.style.top=(i*41%93)+'%'
    fleck.style.animationDelay=(i%9)*.15+'s'
    fleck.style.animationDuration=2.1+(i%5)*.43+'s'
  }
}
function drawHeader(info){
  const {basic,profile,painting}=info
  $('encounter').className=profile?painting?'painted':'unpainted':'brief'
  $('encounter').dataset.q=basic.quality
  $('encounter').dataset.sample=current
  $('name').textContent=basic.name
  $('species').textContent=profile?.种族||''
  $('species').hidden=!profile?.种族
  $('realm').textContent=basic.realm
  $('rank').textContent=basic.quality+'品'
  $('state').textContent=basic.status
  $('inspect').hidden=!profile
  $('scene').hidden=!painting
  $('scene').removeAttribute('src')
  $('scenery').querySelector('.fallback')?.remove()
  if(painting)$('scene').src=painting
  else if(profile){
    const symbol=put($('scenery'),'div','')
    symbol.className='fallback'
    symbol.innerHTML=RemakeIcons.icon(ref(info),{size:112})
  }
}
function drawSheet(info){
  const {basic,profile,skills}=info
  $('emblem').replaceChildren()
  $('dossier-name').replaceChildren()
  $('labels').replaceChildren()
  $('appearance').textContent=''
  $('traits').replaceChildren()
  $('known-skills').replaceChildren()
  $('moves-section').hidden=true
  if(!profile)return
  $('emblem').innerHTML=RemakeIcons.icon(ref(info),{size:96})
  $('dossier-name').textContent=basic.name
  put($('dossier-name'),'span',profile.种族)
  $('dossier-name').setAttribute('aria-label',basic.name+' · '+profile.种族+'兽谱')
  for(const text of [basic.realm,basic.quality+'品',profile.体型,basic.status]){
    if(text)put($('labels'),'span',text)
  }
  $('appearance').textContent=profile.描述||''
  for(const [key,value] of [
    ['五行',profile.成长?.五行],['特长',profile.特长?.join('、')],
    ['天然攻击',profile.天然攻击],['天然防御',profile.天然防御]
  ]){
    if(!value)continue
    const group=put($('traits'),'div','')
    put(group,'dt',key)
    put(group,'dd',value)
  }
  for(const skill of skills||[]){
    if(skill?.名称)RemakeSkillPair.drawKnown($('known-skills'),{name:basic.name,skill})
  }
  $('moves-section').hidden=!$('known-skills').childElementCount
}
function book(open){
  if(open&&!$('inspect').hidden){
    if(!sheet.open)sheet.showModal()
    sheet.scrollTop=0
  }else if(sheet.open)sheet.close()
  save()
}
function render(open=false){
  RemakeSkillPair.close()
  const sample=encounters[current]
  const info=visible(sample)
  for(const b of $('cases').children){
    const view=visible(encounters[b.dataset.id])
    const {basic,profile}=view
    b.replaceChildren()
    if(profile)b.insertAdjacentHTML('beforeend',RemakeIcons.icon(ref(view),{size:30}))
    put(b,'span',profile?.种族||basic.name)
    pressed(b,b.dataset.id===current)
  }
  for(const b of document.querySelectorAll('[data-level]'))pressed(b,b.dataset.level===level)
  $('before').textContent=sample.story[0]
  $('after').textContent=sample.story[1]
  drawHeader(info)
  drawSheet(info)
  $('when').textContent=sample.receipt.时间+'　'+sample.receipt.地点
  $('what').textContent=sample.receipt.变化.join('　')
  $('hint').textContent=level==='raw'?'本次回执只记载名称、境界、品阶与收服状态。没有附加资料时仅显示一行。':
    (info.painting?'':'本例没有专属画稿，使用图鉴图标。')+(level==='seen'?
      '本例只公开了种族、体型与外形。兽谱省略五行、特长和招式。':
      '试阅假定本次已公开兽谱和 '+(info.skills?.length||0)+' 门技能。点击招式可查看详情。')
  book(open)
  animate()
}
function restore(){
  const p=new URLSearchParams(location.hash.slice(1))
  current=Object.hasOwn(encounters,p.get('case'))?p.get('case'):'fox'
  level=levels.includes(p.get('source'))?p.get('source'):'known'
  motion=!p.has('still')
  render(p.get('book')==='1')
}
for(const id of Object.keys(encounters)){
  const b=put($('cases'),'button','')
  b.type='button'
  b.dataset.id=id
  b.onclick=()=>{current=id;render()}
}
for(const b of document.querySelectorAll('[data-level]'))b.onclick=()=>{level=b.dataset.level;render()}
$('inspect').onclick=()=>book(true)
$('scene').onerror=()=>{
  const view=visible(encounters[current])
  if(!view.painting||!$('scene').getAttribute('src'))return
  drawHeader({...view,painting:null})
  animate()
}
$('close-sheet').onclick=()=>book(false)
sheet.onclose=save
sheet.onclick=e=>{if(e.target===sheet)book(false)}
$('motion').onclick=()=>{motion=!motion;animate();save()}
$('replay').onclick=animate
$('theme').onclick=RemakeTheme.toggle
RemakeTheme.subscribe(dark=>{
  document.documentElement.dataset.theme=dark?'night':'day'
  $('theme').textContent=dark?'日读':'夜读'
  document.querySelector('meta[name=theme-color]').content=dark?'#151f32':'#f4f5f8'
})
reduced.addEventListener('change',animate)
window.addEventListener('hashchange',restore)
restore()
