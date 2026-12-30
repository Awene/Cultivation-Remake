const scenes={
  array:['破阵','薄雪下露出半截阵纹。沈青舟拂去冰屑，以指代笔，顺着石上的凹痕补完最后一横。','分阵佩轻轻一震。两扇石门错开半尺，一线暖黄的灯火落在雪地上。'],
  miss:['避机','脚下石砖微沉，沈青舟猛地拧身，往石廊一侧让去。','袖角被弩箭钉在了墙上，箭尾还在嗡嗡打颤。'],
  fall:['威压','殿中人抬眼望来。沈青舟挺直腰背，试着将那股沉重的威压顶回去。','膝下的青砖裂开几道细纹。他咬着牙，竟连一个字也说不出来。'],
  duel:['对抗','韩映雪敛了气息，借着松枝投下的阴影，从沈青舟身后掠过。','沈青舟回头时，只看见枝上落下一捧雪。'],
  diagnose:['诊断','韩映雪脉象平稳，指尖却冷得出奇。沈青舟换了一处经脉，缓缓渡入灵力。','一道细小的阴影自腕间游过，转眼便潜回经脉深处。'],
  heal:['救治','沈青舟以灵力护住韩映雪的心脉，一寸寸将那道黑线逼向指端。','一滴墨色的血珠落入白瓷盏。韩映雪试着握了握手，指尖终于有了暖意。'],
  tame:['驯兽','青霜狼伏在石坡上，喉间仍有低吼。沈青舟收住脚步，将手掌摊在它面前。','过了好一会儿，狼才低下头，拿鼻尖在他掌心碰了一下。'],
  old:['旧楼','纸角的墨迹已洇成一团。沈青舟把残卷移到灯下，细辨余下的笔画。','他将那三行小字抄在纸上，收进了袖中。']
}
const $=id=>document.getElementById(id)
const nav=document.querySelector('nav')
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
$('again').onclick=()=>{
  const stamp=document.querySelector('.imprint')
  stamp.replaceWith(stamp.cloneNode(true))
}
$('raw').onclick=()=>{
  $('receipt').hidden=!$('receipt').hidden
  $('raw').setAttribute('aria-expanded',String(!$('receipt').hidden))
  $('raw').textContent=$('receipt').hidden?'查看当楼回执':'收起当楼回执'
}
for(const [key,[label]] of Object.entries(scenes)){
  const button=document.createElement('button')
  button.textContent=label
  button.dataset.key=key
  button.onclick=()=>{location.hash='case='+key+'&open='+(document.querySelector('.judgment').open?1:0)}
  nav.append(button)
}
function show(){
  const params=new URLSearchParams(location.hash.slice(1))
  const key=Object.hasOwn(scenes,params.get('case'))?params.get('case'):'array'
  const data=window.checkSamples[key]
  for(const button of nav.children)button.setAttribute('aria-pressed',String(button.dataset.key===key))
  $('before').textContent=scenes[key][1]
  $('after').textContent=scenes[key][2]
  $('receipt').textContent=JSON.stringify(data,null,2)
  const card=CheckUI.render(data)
  card.open=params.get('open')!=='0'
  card.ontoggle=()=>{
    if(card.isConnected)history.replaceState(null,'','#case='+key+'&open='+(card.open?1:0))
  }
  $('panel').replaceChildren(card)
}
window.addEventListener('hashchange',show)
show()
