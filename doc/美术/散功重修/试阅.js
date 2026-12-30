const scenes={
  breakdown:['散功重修','沈青舟将佩剑横放膝前。两百余年积下的修为，在他松开最后一道气关时，尽数涌向丹田。','剑还在原处。他伸手去提，才知道这柄随身百年的长剑，原来这样沉。'],
  roots:['换灵根','韩映雪闭目坐定。最后一缕灵力离开旧脉时，陌生的气息已沿着她的指骨攀了上来。','她试着引气。先前熟悉的水意杳无踪迹，掌中却渐渐生出一丝暖意。'],
  first:['凡人入道','陆遥从未感到过天地间的灵气。直到此刻，山谷中的风忽然有了来处，也有了去处。','第一缕气息落入丹田。陆遥睁眼去看对座的人，那人已不再呼吸。'],
  short:['余寿五年','陆遥摩挲着石案上的五枚竹筹，终于下定决心，逆转了行功的路数。','漏壶滴答作响。他把竹筹一枚枚收回袖中，重新翻开引气篇。'],
  old:['旧楼','案上只余半页手札，纸边一片焦黑。','再往下，墨迹便断了。']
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
  $('again').hidden=off||!document.querySelector('.vision')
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
const nav=document.querySelector('nav')
for(const [key,[label]] of Object.entries(scenes)){
  const button=document.createElement('button')
  button.textContent=label
  button.dataset.key=key
  button.onclick=()=>{location.hash='case='+key}
  nav.append(button)
}
function show(expanded){
  const params=new URLSearchParams(location.hash.slice(1))
  const key=Object.hasOwn(scenes,params.get('case'))?params.get('case'):'breakdown'
  const sample=RetrainSamples[key]
  for(const button of nav.children)button.setAttribute('aria-pressed',String(button.dataset.key===key))
  $('before').textContent=scenes[key][1]
  $('after').textContent=scenes[key][2]
  $('receipt').textContent=JSON.stringify(sample,null,2)
  const card=RetrainUI.render(sample.data)
  const detail=card.querySelector('details')
  if(detail){
    detail.open=expanded??(params.get('open')==='1')
    detail.ontoggle=()=>{
      if(detail.isConnected)history.replaceState(null,'','#case='+key+(detail.open?'&open=1':''))
    }
  }
  $('panel').replaceChildren(card)
  if(!card.querySelector('.vision'))$('again').hidden=true
  else $('again').hidden=quiet||reduced.matches
  const image=card.querySelector('img')
  if(image)image.decode().then(()=>{
    if(card.isConnected)card.classList.add('play')
  }).catch(()=>{})
}
window.addEventListener('hashchange',()=>show())
show()
