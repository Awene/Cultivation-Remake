'use strict'
const $=id=>document.getElementById(id)
const examples=cultivationExamples
const groups={
  detox:['detox','clean','trainClean'],long:['long','split','chainDual','endDual'],
  init:['init','pair','pure'],
  karma:['karma','clear','room'],
  feed:['feed','rise','chain'],sit:['sit','pill','turn'],edge:['edge','batch','full'],
  dual:['dual','give','limit'],drain:['drain','fail','bottle'],
  success:['success','gold','soul','god'],earth:['earth','miss','backlash','npc']
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const hints={
  detox:'纯排毒只消解丹毒。修炼兼排毒按实际进度结算，丹毒排尽即收功。',
  long:'双方共用一次计时，各自结算突破。中途停下时保留两人已经取得的进展。',
  init:'凡人主动引气，灵根已确认即可入道。五行取自当次资料，只有回执时只列灵根品阶。',
  karma:'降谴丹将天谴转为丹毒。只按实服枚数扣药，天谴清零或丹毒容不下下一枚就停服。',
  feed:'三次喂养都从炼气前期 81% 开始。进度条显示各自所在境界的进度。',
  sit:'微量增长保留实得精度。打坐时若已破境，进度条接着显示新境界的进度。',
  dual:'传功时，斜纹标明转出量，青绿标明实际入账。天谴已满仍会扣除转出方修为。',
  drain:'夺灵溢出仍计天谴。冲关失败保留实际修为。后期修满需另行尝试大境突破。',
  edge:'修为丹按实际吸收量增加丹毒。丹毒达 100 即停，已满时工具拒绝服用，不生成正文结算面板。',
  success:'大境先判成败，成功后再判品质和奖励。切换「仅用回执」可查看没有行动明细时保留的判定。',
  earth:'同样的五维计分，丹毒可使筑基品质降档。凡界反噬另列损失。在场人物的五维奖励按实际分配展示。'
}
let current,group,single,motion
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
  if(single)p.set('view','story')
  if($('raw').checked)p.set('source','receipt')
  if(!motion)p.set('still','1')
  history.replaceState(null,'','#'+p.toString())
}
// 只用于离线试阅。用回执中的姓名取景，传功和双修的排列顺序不同。
const demoFaces=new Map([
  ['沈青舟',['../月下问道/画稿/九族主角/人族_男.webp',57,15.8,3.7]],
  ['韩映雪',['../雪谷三式/画稿/韩映雪.png',60,31,1.35]],
  ['厉无常',['../楼末合卷/厉无常.png']]
])
function illustrate(host){
  for(const frame of host.querySelectorAll('.cv-avatar')){
    const face=demoFaces.get(frame.dataset.person)
    if(face)RemakeCultivation.paint(frame,...face)
  }
}
function rows(sample){
  return sample.entries.map(({extra,...entry})=>{
    if(sample.kind!=='灵兽')entry.actor=entry.name??sample.major?.人物??'沈青舟'
    return $('raw').checked?entry:{...entry,...extra}
  })
}
function play(){
  const ok=motion&&!reduced.matches
  $('motion').textContent=reduced.matches?'系统减弱动效':motion?'关闭动效':'开启动效'
  $('motion').disabled=reduced.matches
  const scrolls=document.querySelectorAll('.major-scroll')
  const changes=document.querySelectorAll('.conversion,.cleansing')
  let playable=scrolls.length>0||changes.length>0
  for(const change of changes){
    change.classList.remove('flow')
    if(ok){void change.offsetWidth;change.classList.add('flow')}
  }
  for(const scroll of scrolls)MajorScroll.animate(scroll,ok)
  for(const host of document.querySelectorAll('.progress')){
    const entries=rows(examples[host.dataset.id])
    playable||=entries.some(e=>Number.isFinite(e.previous?.progress)&&
      (e.previous.progress!==e.current.progress||e.previous.realm!==e.current.realm))
    RemakeCultivation.draw(host,entries,{motion:ok})
    illustrate(host)
  }
  $('replay').disabled=!ok||!playable
  $('replay').title=!playable?'当前只有最终读数，或没有数值变化':!ok?'动效已关闭':'重新播放当前示例'
}
function card(host,id){
  const data=examples[id]
  if(data.rejected){
    const tip=el(host,'aside','refusal')
    el(tip,'strong','','丹毒已满，无法服用')
    el(tip,'span','','试阅说明 · 行动被拒，未扣丹药，不生成正文面板。')
    return
  }
  if(data.change)return drawChange(host,id,$('raw').checked)
  if(data.major){
    MajorScroll.draw(host,id,data,$('raw').checked)
    return
  }
  const panel=el(host,'section','result')
  panel.setAttribute('aria-label',data.label)
  const top=el(panel,'header','result-top')
  const icon=el(top,'span','art')
  if(data.kind==='灵兽'){
    const unit=$('raw').checked?null:data.unit
    const ref=RemakeIcons.ref(unit??($('raw').checked?null:{原型:'青丘狐'}),{kind:data.kind,name:data.title})
    icon.innerHTML=RemakeIcons.icon(ref,{size:56})
    RemakeCompanionArt.mount(icon,ref)
  }else icon.innerHTML='<svg viewBox="0 0 180 150" aria-hidden="true"><use href="#'+data.art+'"/></svg>'
  const title=el(top,'h2','')
  if(data.stamp)el(title,'span','red-stamp',data.stamp)
  el(title,'span','',data.title)
  el(top,'span','ruling')
  const right=el(top,'div','context')
  if(data.item){
    const item=$('raw').checked?{名称:data.item.名称}:data.item
    right.insertAdjacentHTML('beforeend',RemakeIcons.icon(item,{size:35}))
    el(right,'span','',data.item.名称+' × '+data.qty)
  }else right.textContent=data.right
  el(panel,'div','progress').dataset.id=id
  if(data.poison){
    const {before,after,delta,detail}=data.poison
    const box=el(panel,'div','poison')
    el(box,'strong','', '丹毒已满')
    el(box,'span','',$('raw').checked?'丹毒 +'+delta+'，当前 '+after+' / 100':before+' → '+after+' / 100')
    if(!$('raw').checked)el(box,'span','',detail)
  }
  if(data.notes){
    const notes=el(panel,'div','notes')
    for(const note of data.notes){
      const [text,cls]=Array.isArray(note)?note:[note,'']
      el(notes,'span',cls,text)
    }
  }
}
function showStory(id){
  current=id
  single=true
  render()
  $('choices').querySelector('[aria-pressed=true]').focus({preventScroll:true})
  $('choices').scrollIntoView({block:'nearest'})
}
function render(){
  const sampleIds=single?[current]:groups[group]
  for(const b of document.querySelectorAll('nav button[data-group]'))pressed(b,b.dataset.group===group)
  pressed($('compare'),!single)
  $('compare').textContent=groups[group].length===4?'四例对照':'三例对照'
  pressed($('single'),single)
  $('choices').hidden=!single
  if($('choices').dataset.active!==group){
    $('choices').replaceChildren()
    $('choices').dataset.active=group
    for(const id of groups[group]){
      const choice=el($('choices'),'button','',examples[id].label)
      choice.type='button'
      choice.dataset.id=id
      choice.onclick=()=>{current=id;render()}
    }
  }
  for(const b of $('choices').children)pressed(b,b.dataset.id===current)
  for(const host of document.querySelectorAll('.progress'))RemakeCultivation.stop(host)
  $('examples').replaceChildren()
  $('lines').replaceChildren()
  for(const id of sampleIds){
    const data=examples[id]
    const section=el($('examples'),'section',single?'single':'compare')
    if(!single){
      const head=el(section,'div','caption')
      const jump=el(head,'button','',data.label)
      jump.type='button'
      jump.setAttribute('aria-label',data.label+'，放入正文')
      el(jump,'span','jump','放入正文 ›')
      jump.onclick=()=>showStory(id)
    }
    const article=el(section,'article','')
    if(single)el(article,'p','story',data.story[0])
    card(article,id)
    if(single)el(article,'p','story',data.story[1])
    const raw=cultivationReceipts[id]
    const list=el($('lines'),'section','')
    if(data.rejected){
      el(list,'h3','','已满拒服 · 无结算回执')
      el(list,'p','','工具返回「丹毒已满」。离线测试中朱焰修为丹仍为 6 枚。')
      continue
    }
    el(list,'h3','',data.label+'　·　'+(raw.标题||'打坐')+(raw.经过时间?'　'+raw.经过时间:''))
    for(const line of raw.变化)el(list,'p',/已失元[阴阳]/.test(line)?'lost':'',line)
  }
  $('hint').textContent=$('raw').checked?
    '仅显示回执明列的读数。未记录的起点、途经境界与判定明细均省略。':hints[group]
  play()
  save()
}
function restore(){
  const p=new URLSearchParams(location.hash.slice(1))
  const id=p.get('case')
  current=Object.hasOwn(examples,id)?id:'feed'
  group=Object.keys(groups).find(k=>groups[k].includes(current))
  single=p.get('view')==='story'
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
$('replay').onclick=play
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
