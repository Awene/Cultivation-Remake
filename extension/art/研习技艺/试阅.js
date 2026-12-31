const scenes={
  self:['自主研习','沈青舟按着昨日记下的错处，从头到尾又练了一遍。','他提笔划去了其中两行，余下那处疑难，留待明日再试。'],
  learn:['向人请教','韩映雪看了许久，只在最要紧处点了一句。沈青舟依言再试，果然比先前顺畅许多。','等到出关，门前的积雪早已化尽，檐下新燕也学会了飞。'],
  teach:['传授他人','沈青舟放慢了动作，让韩映雪看清其中的转折，再由她独自试过。','这一次，他没有出声提醒。韩映雪却在同一个关口稳稳收住了手。'],
  tiny:['片刻练习','等候的间隙，沈青舟在心中翻过一个念头。','门外便传来了叩门声。'],
  stop:['中断','韩映雪自知时日无多，仍坚持每日指点沈青舟。','第十日的晨课过后，堂中再也没有响起那道熟悉的声音。']
}
const faces={
  沈青舟:{src:'../月下问道/画稿/九族主角/人族_男.webp',x:57,y:15.8,zoom:3.7},
  韩映雪:{src:'../月下问道/画稿/九族主角/人族_女.webp',x:54.6,y:18.5,zoom:3.2}
}
const $=id=>document.getElementById(id)
const nav=document.querySelector('nav')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let quiet=false
function motion(){
  const off=quiet||reduced.matches
  document.body.classList.toggle('quiet',off)
  $('again').hidden=off
  $('motion').textContent=off?'已减弱动效':'减弱动效'
  $('motion').disabled=reduced.matches
  $('motion').setAttribute('aria-pressed',String(off))
}
$('motion').onclick=()=>{quiet=!quiet;motion()}
reduced.addEventListener('change',motion)
motion()
RemakeTheme.subscribe(dark=>{
  document.documentElement.dataset.theme=dark?'night':'day'
  $('theme').textContent=dark?'日读':'夜读'
})
$('theme').onclick=RemakeTheme.toggle
$('again').onclick=()=>show(!!document.querySelector('details[open]'))
$('raw').onclick=()=>{
  $('receipt').hidden=!$('receipt').hidden
  $('raw').setAttribute('aria-expanded',String(!$('receipt').hidden))
  $('raw').textContent=$('receipt').hidden?'查看当楼回执':'收起当楼回执'
}
function choose(key,value){
  const params=new URLSearchParams(location.hash.slice(1))
  params.set(key,value)
  location.hash=params.toString()
}
for(const [key,[label]] of Object.entries(scenes)){
  const b=document.createElement('button')
  b.textContent=label
  b.dataset.key=key
  b.onclick=()=>choose('case',key)
  nav.append(b)
}
for(const name of Object.keys(TrainingSamples)){
  const b=document.createElement('button')
  b.dataset.skill=name
  b.innerHTML=RemakeIcons.icon({名称:name},{kind:'技艺',size:38})
  b.append(name)
  b.onclick=()=>choose('skill',name)
  $('skills').append(b)
}
function show(expanded=false){
  const params=new URLSearchParams(location.hash.slice(1))
  const key=Object.hasOwn(scenes,params.get('case'))?params.get('case'):'learn'
  const skill=Object.hasOwn(TrainingSamples,params.get('skill'))?params.get('skill'):'炼丹'
  const panel=TrainingSamples[skill][key]
  for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.key===key))
  for(const b of $('skills').children)b.setAttribute('aria-pressed',String(b.dataset.skill===skill))
  $('before').textContent=scenes[key][1]
  $('after').textContent=scenes[key][2]
  $('receipt').textContent=JSON.stringify(panel,null,2)
  const card=TrainingUI.render(panel.data,faces)
  const detail=card.querySelector('details')
  if(detail)detail.open=expanded
  $('panel').replaceChildren(card)
}
window.addEventListener('hashchange',()=>show())
show()
