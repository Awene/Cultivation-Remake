'use strict'
const $=id=>document.getElementById(id)
const examples=productionCases
const groups={steel:['steel','pure','lower','realm'],pill:['pill','seal','sword','burn'],many:['many','gate','weapons','stop'],forge:['forge','repair','upgrade','pause']}
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const hints={
  steel:'加工失败仍可能得到降档产物。点选原料和成品，可以对照境界、品质与五行精华。',
  pill:'第一味为主材，其余为辅材。投料按实际消耗计，首次研发与生产实践分列。',
  many:'完炉数只计已结束的炉次。中断时，已投料的部分仍会扣除。',
  forge:'改铸前后可点开对照。只有施行修复才会将完整度补满，中断则保留原装备。'
}
let current,group,single,motion,mode,speed
let screens=[]
function el(parent,tag,cls,text){
  const node=document.createElement(tag)
  node.className=cls
  if(text!=null)node.textContent=text
  parent.append(node)
  return node
}
function pressed(node,yes){node.setAttribute('aria-pressed',String(yes))}
function save(){
  const p=new URLSearchParams({case:current})
  p.set('view',single?'story':'compare')
  if(single)p.set('panel',mode==='result'?'replay':mode)
  if(single&&mode==='result')p.set('end','1')
  if(speed!==1)p.set('speed',speed)
  if($('raw').checked)p.set('source','receipt')
  if(!motion)p.set('still','1')
  history.replaceState(null,'','#'+p.toString())
}
function play(update=true){
  const ok=motion&&!reduced.matches&&!$('raw').checked
  $('motion').textContent=reduced.matches?'系统减弱动效':motion?'关闭动效':'开启动效'
  $('motion').disabled=reduced.matches
  RemakeProduction.animate($('examples'),ok)
  $('replay').disabled=!ok
  if(update)for(const screen of screens)screen.motion(ok)
}
function showStory(id){
  current=id
  single=true
  render()
  $('choices').querySelector('[aria-pressed=true]').focus({preventScroll:true})
  $('choices').scrollIntoView({block:'nearest'})
}
function render(){
  screens.forEach(s=>s.destroy())
  screens=[]
  document.querySelector('.pr-dialog[open]')?.close()
  const sampleIds=single?[current]:groups[group]
  for(const b of document.querySelectorAll('nav button[data-group]'))pressed(b,b.dataset.group===group)
  pressed($('compare'),!single)
  pressed($('single'),single)
  $('choices').hidden=!single
  if($('choices').dataset.active!==group){
    $('choices').replaceChildren()
    $('choices').dataset.active=group
    for(const id of groups[group]){
      const choice=el($('choices'),'button','',examples[id].story[0])
      choice.type='button'
      choice.dataset.id=id
      choice.onclick=()=>{current=id;if(mode==='result')mode='replay';render()}
    }
  }
  for(const b of $('choices').children)pressed(b,b.dataset.id===current)
  $('examples').replaceChildren()
  $('receipts').hidden=single||$('raw').checked
  $('lines').replaceChildren()
  for(const id of sampleIds){
    const data=examples[id]
    const section=el($('examples'),'section',single?'single':'compare')
    if(!single){
      const head=el(section,'div','caption')
      const jump=el(head,'button','',data.story[0])
      jump.type='button'
      jump.setAttribute('aria-label',data.story[0]+'，放入正文')
      el(jump,'span','jump','放入正文 ›')
      jump.onclick=()=>showStory(id)
    }
    const article=el(section,'article','')
    const raw=data.receipt
    if(single)el(article,'p','story',data.story[1])
    const host=el(article,'div','production')
    if($('raw').checked)RemakeProduction.draw(host,{receipt:raw})
    else{
      const replay=RemakeProduction.draw(host,data,{
        replay:RemakeCraftReplay,trace:productionTrace[id],
        enabled:motion&&!reduced.matches,view:single?mode:'replay',rate:speed,
        atEnd:!single||mode==='result',
        onView(next){
          if(single)mode=next
          else if(next==='replay')screens.filter(s=>s!==replay).forEach(s=>s.pause())
          save()
        },
        onRate(value){speed=value;save()}
      })
      if(replay)screens.push(replay)
    }
    if(single)el(article,'p','story',data.story[2])
    const list=el($('lines'),'section','')
    el(list,'h3','',data.story[0]+'　·　'+raw.标题+(raw.经过时间?'　'+raw.经过时间:''))
    for(const line of raw.变化)el(list,'p','',line)
  }
  $('hint').textContent=$('raw').checked?
    '仅显示当楼回执。没有同时保存的物品定义时，省略图鉴与前后对比。':hints[group]
  play(false)
  save()
}
function restore(){
  const p=new URLSearchParams(location.hash.slice(1))
  const id=p.get('case')
  current=Object.hasOwn(examples,id)?id:'pill'
  group=Object.keys(groups).find(k=>groups[k].includes(current))
  single=p.get('view')==='story'||!id&&!p.has('view')
  mode=p.get('panel')==='receipt'?'receipt':p.has('end')||p.get('panel')==='result'?'result':'replay'
  speed=[.5,1,2].includes(Number(p.get('speed')))?Number(p.get('speed')):1
  motion=!p.has('still')
  $('raw').checked=p.get('source')==='receipt'
  render()
}
for(const b of document.querySelectorAll('nav button[data-group]')){
  b.onclick=()=>{group=b.dataset.group;current=groups[group][0];render()}
}
$('compare').onclick=()=>{single=false;render()}
$('single').onclick=()=>{single=true;render()}
$('motion').onclick=()=>{motion=!motion;play();save()}
$('replay').onclick=()=>{
  if(!single){mode='replay';showStory(current)}
  else screens[0]?.restart()
}
$('raw').onchange=render
$('theme').onclick=RemakeTheme.toggle
RemakeTheme.subscribe(dark=>{
  document.documentElement.dataset.theme=dark?'night':'day'
  $('theme').textContent=dark?'日读':'夜读'
  document.querySelector('meta[name=theme-color]').content=dark?'#151f32':'#f4f5f8'
})
reduced.addEventListener('change',play)
window.addEventListener('hashchange',restore)
restore()
