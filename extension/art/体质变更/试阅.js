const scenes={
  jade:['玉髓道体','韩映雪收剑入鞘。往日那股直冲指尖的锐意，今日却像春水解冻，沿着骨缝缓缓流遍周身。','她试着走了一步，足下雪面只留下浅浅一道印子。'],
  spirit:['初得灵体','沈青舟坐在松下，听了一夜的风。天将破晓时，他忽然分辨出每一根松针颤动的方向。','谷底的风才掠过石阶，他已乘着那一缕气息，落到了对岸。'],
  immortal:['仙体蜕变','钟声响至第九下，沈青舟周身的清光忽然尽数敛入眉心。','他垂眸看去。落在手背上的细雪一片片滑了下去，竟没有留下半点水痕。'],
  mortal:['复归凡体','韩映雪守着炉火，静静等到最后一丝玉色从指间褪去。','山风吹来，她拢了拢衣袖。那股透进骨头里的寒意，已是许多年不曾有过了。'],
  long:['长名试排','陆怀山翻开玉册最后一页。密密麻麻的金字一行行消失，继而在他腕间浮现。','等他再次睁开眼，玉册上已空无一字。'],
  old:['旧楼','旧卷的末尾还有一行小字。','余下半页已被人撕去。']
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
  const key=Object.hasOwn(scenes,params.get('case'))?params.get('case'):'jade'
  const sample=PhysiqueSamples[key]
  for(const button of nav.children)button.setAttribute('aria-pressed',String(button.dataset.key===key))
  $('before').textContent=scenes[key][1]
  $('after').textContent=scenes[key][2]
  $('receipt').textContent=JSON.stringify(sample,null,2)
  const card=PhysiqueUI.render(sample.data)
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
