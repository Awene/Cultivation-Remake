const scenes={
  bone:['根骨','沈青舟将丹丸含在舌下。一缕暖意顺着脊骨攀升，所过之处，隐约传来玉石轻叩之声。','他舒展肩背，抬手握拳，指节间最后一点酸胀也散了。'],
  mind:['悟性','丹香散尽，沈青舟合上那卷读了半月的残经。','先前百思不解的那一句，此刻竟也读得通了。'],
  breath:['气感','沈青舟盘膝坐定，任丹力随一呼一吸沉入丹田。','檐外雨丝里那点微弱的水灵气，也清晰可辨。'],
  speed:['机敏','他仰首服下瓶中最后一枚丹药，窗前恰有一片竹叶飘落。','叶尖还没触到茶汤，便被他稳稳夹在指间。'],
  soul:['神魂','药力化开，识海中泛起一圈细小的金纹。','金纹渐渐平息，远处的钟声落在心头，余韵分明。'],
  old:['旧楼','那一页丹录已经褪色，只能看清寥寥几字。','他将纸页夹回册中。']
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
  const key=Object.hasOwn(scenes,params.get('case'))?params.get('case'):'bone'
  const sample=MarrowSamples[key]
  for(const button of nav.children)button.setAttribute('aria-pressed',String(button.dataset.key===key))
  $('before').textContent=scenes[key][1]
  $('after').textContent=scenes[key][2]
  $('receipt').textContent=JSON.stringify(sample.panel,null,2)
  $('again').disabled=key==='old'
  const card=MarrowUI.render(sample)
  $('panel').replaceChildren(card)
}
window.addEventListener('hashchange',show)
show()
