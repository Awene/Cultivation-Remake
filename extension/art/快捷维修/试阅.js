const scenes={
  batch:['混合维修','沈青舟将身上的劲装和包中那件旧衣一并交给匠人，又从袖里取出一只折了翼的机关鸢。','机关鸢扑棱两下，稳稳落在他肩上。'],
  single:['单件','匠人将寒渊剑横在砧上，指腹沿着刃口的豁缺轻轻一抹。','剑身冷光如水，再也寻不见那道裂痕。'],
  member:['傀儡','三只机关鸢排在窗前，唯独第二只收不拢左翼。','匠人拨动铜簧，薄如蝉翼的翅片一层层合了回去。'],
  many:['整备','临行前，沈青舟把随身的衣甲、折扇和机关鸢都送去了铺子。','他逐件收妥，赶在日落前出了城。'],
  intact:['完好','沈青舟不放心，又请匠人仔细查了一遍。','匠人将灵石推回他手边，笑着摆了摆手。'],
  old:['旧楼','沈青舟翻开当年的账册，找到那笔修缮的开销。','两件同名的劲装，原来都在这天补过。']
}
const $=id=>document.getElementById(id)
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let quiet=false
function motion(){
  const off=reduced.matches||quiet
  document.body.classList.toggle('quiet',off)
  $('motion').textContent=off?'已减弱动效':'减弱动效'
  $('motion').disabled=reduced.matches
  $('motion').setAttribute('aria-pressed',String(off))
  $('again').hidden=off
}
$('motion').onclick=()=>{quiet=!quiet;motion()}
reduced.addEventListener('change',motion)
motion()
RemakeTheme.subscribe(dark=>{
  document.documentElement.dataset.theme=dark?'night':'day'
  $('theme').textContent=dark?'日读':'夜读'
})
$('theme').onclick=RemakeTheme.toggle
$('again').onclick=show
$('raw').onclick=()=>{
  $('receipt').hidden=!$('receipt').hidden
  $('raw').setAttribute('aria-expanded',String(!$('receipt').hidden))
  $('raw').textContent=$('receipt').hidden?'查看当楼回执':'收起当楼回执'
}
const nav=document.querySelector('nav')
for(const [key,[label]] of Object.entries(scenes)){
  const button=document.createElement('button')
  button.textContent=label
  button.dataset.key=key
  button.onclick=()=>{location.hash='case='+key}
  nav.append(button)
}
function show(){
  const params=new URLSearchParams(location.hash.slice(1))
  const key=Object.hasOwn(scenes,params.get('case'))?params.get('case'):'batch'
  const sample=RepairSamples[key]
  for(const button of nav.children)button.setAttribute('aria-pressed',String(button.dataset.key===key))
  $('before').textContent=scenes[key][1]
  $('after').textContent=scenes[key][2]
  $('receipt').textContent=JSON.stringify(sample.panel,null,2)
  $('again').disabled=key==='intact'
  const card=RepairUI.render(sample)
  $('panel').replaceChildren(card)
}
window.addEventListener('hashchange',show)
show()
