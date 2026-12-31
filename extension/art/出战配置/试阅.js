// 只按当楼各自的 scene.变化[] 呈现。战外指定不会给出战斗中的参战名单。
const $=id=>document.getElementById(id)
const layouts=[...document.querySelectorAll('[data-layout]')]
const scenes=[...document.querySelectorAll('[data-scene]')]
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const titles={line:'甲 · 简行',scroll:'乙 · 横卷',tally:'丙 · 令签'}
const fallback={beast:'乘风',puppet:'藏雪'}
const fields={beast:$('beast'),puppet:$('puppet-name')}
const recall='已收回出战伙伴'
let layout,scene,motion

function add(parent,tag,cls='',value='') {
  const el=document.createElement(tag)
  if (cls) el.className=cls
  el.textContent=value
  parent.append(el)
  return el
}
function art(parent,key,cls) {
  const ns='http://www.w3.org/2000/svg'
  const svg=document.createElementNS(ns,'svg')
  svg.setAttribute('aria-hidden','true')
  svg.setAttribute('class',cls)
  const use=document.createElementNS(ns,'use')
  use.setAttribute('href','#'+key)
  svg.append(use)
  parent.append(svg)
}

// 试阅仅替换指定回执中的名字，收回一律保留无名回执。
function events() {
  const name=key=>fields[key].value.trim()||fallback[key]
  const beast='已指定灵兽「'+name('beast')+'」出战'
  const puppet='已指定傀儡「'+name('puppet')+'」出战'
  return {beast:[beast],puppet:[puppet],recall:[recall],series:[beast,puppet,recall]}[scene]
}
function paragraphs() {
  const first='山道上的雪还没停。你把行囊束紧，抬手打了个呼哨。'
  const last='山门那头，守夜的弟子已替你挑起了灯。'
  return {
    beast:[first,'一声清啼自松梢传来。你循声望去，枝头的积雪正簌簌往下落。'],
    puppet:['前头的石桥只容一人侧身过去。你将剑匣从背上取下，拨动铜扣。','匣中轻轻响了一声。你这才踏上石桥。'],
    recall:['过了这道山门，便是宗中清修之地。你收起手中的令牌。',last],
    series:[first,'行至栈道，风势陡然一紧。你改了主意，拨开剑匣上的铜扣。','过了栈道便是山门，你把令牌收回袖中。',last]
  }[scene]
}
function panel(parent,line,style) {
  const match=/^已指定(灵兽|傀儡)「(.+)」出战$/u.exec(line)
  const back=line===recall
  if(!match&&!back) return add(parent,'p','plain',line)
  const kind=match?.[1]
  const row=add(parent,'section','result '+style+(back?' back':''))
  row.setAttribute('aria-label',line)
  if(match&&Array.from(match[2]).length>4)row.classList.add('long-name')
  const body=add(row,'div','inscription')
  if(!back||style!=='line'){
    if(back)art(body,'return-seal','portrait')
    else {
      const holder=add(body,'span','portrait')
      const animal=kind==='灵兽'
      const ref={kind,name:match[2]}
      if(ref.name===(animal?fallback.beast:fallback.puppet)){
        ref.prototypeName=animal?'火鸦':'藏锋匣'
        ref.owner=animal?'沈青舟':'厉无常'
      }
      holder.innerHTML=RemakeIcons.icon(ref,{size:84})
      RemakeCompanionArt.mount(holder,ref,'76%')
    }
  }
  const title=add(body,'div','identity')
  if(kind) add(title,'span','kind',kind)
  add(title,'strong','name',back?'出战伙伴':match[2])
  const state=add(body,'span','state')
  if(style==='scroll') art(state,back?'fold':'flag','flag')
  add(state,'span','',back?'已收回':'指定出战')
}
function save() {
  const params=new URLSearchParams({layout,scene})
  for(const [k,el] of Object.entries(fields)) {
    const v=el.value.trim()
    if(v&&v!==fallback[k]) params.set(k,v)
  }
  if(!motion)params.set('still','1')
  history.replaceState(null,'','#'+params)
}
function animate() {
  const prose=$('prose')
  const run=motion&&!reduced.matches
  $('motion').disabled=reduced.matches
  $('motion').textContent=reduced.matches?'已减少动效':motion?'关闭动效':'开启动效'
  $('replay').disabled=!run
  prose.classList.remove('play')
  if(run) {
    void prose.offsetWidth
    prose.classList.add('play')
  }
}
function render(replay=true) {
  const prose=$('prose'), lines=events()
  for(const b of layouts) b.setAttribute('aria-pressed',String(layout===b.dataset.layout))
  for(const b of scenes) b.setAttribute('aria-pressed',String(scene===b.dataset.scene))
  prose.classList.remove('play')
  prose.classList.toggle('compare',layout==='all')
  prose.replaceChildren()
  if(layout==='all') {
    for(const [style,title] of Object.entries(titles)) {
      const group=add(prose,'div','variant')
      add(group,'h2','',title)
      for(const line of lines) panel(group,line,style)
    }
  } else {
    paragraphs().forEach((p,i)=>{
      add(prose,'p','story',p)
      if(lines[i])panel(prose,lines[i],layout)
    })
  }
  $('names').hidden=scene==='recall'
  for(const [k,field] of Object.entries(fields)) field.parentElement.hidden=scene!==k&&scene!=='series'
  $('reset').disabled=Object.entries(fields).every(([key,field])=>field.parentElement.hidden||field.value===fallback[key])
  $('receipts').replaceChildren()
  for(const line of lines)add($('receipts'),'li','',line)
  const info={
    beast:'点乘风头像查看立绘，改名试排时显示图标。指定出战只设置战外出战位。',
    puppet:'点藏雪头像查看立绘，改名试排时显示图标。出战位只能指定一名伙伴。',
    recall:'收回回执没有名字或类别，保留「出战伙伴」的称呼。',
    series:'同楼先指定灵兽，再改派傀儡，最后收回。三条回执各自保留。'
  }
  $('note').textContent=info[scene]+(layout==='all'?'选甲、乙或丙可看正文中的位置。':'正文为试写。')
  if(replay)animate()
  save()
}
function load() {
  const p=new URLSearchParams(location.hash.slice(1))
  layout=layouts.some(b=>b.dataset.layout===p.get('layout'))?p.get('layout'):'all'
  scene=scenes.some(b=>b.dataset.scene===p.get('scene'))?p.get('scene'):'beast'
  for(const [k,el] of Object.entries(fields))el.value=p.get(k)||fallback[k]
  motion=!p.has('still')
  render()
}
for(const b of layouts)b.onclick=()=>{layout=b.dataset.layout;render()}
for(const b of scenes)b.onclick=()=>{scene=b.dataset.scene;render()}
for(const el of Object.values(fields))el.oninput=()=>render(false)
$('reset').onclick=()=>{
  for(const [key,el] of Object.entries(fields))if(!el.parentElement.hidden)el.value=fallback[key]
  render()
}
$('motion').onclick=()=>{motion=!motion;animate();save()}
$('replay').onclick=animate
$('theme').onclick=RemakeTheme.toggle
RemakeTheme.subscribe(dark=>{
  document.documentElement.dataset.theme=dark?'night':'day'
  $('theme').setAttribute('aria-pressed',String(dark))
  $('theme').textContent=dark?'日读':'夜读'
  document.querySelector('meta[name=theme-color]').content=dark?'#151f32':'#f4f5f8'
})
reduced.addEventListener('change',animate)
window.addEventListener('hashchange',load)
load()
