const scenes={
  heal:['回血','沈青舟靠着石壁坐下，从袖里摸出一只白瓷瓶。倒出的丹丸裹着一层薄蜡，他用指甲轻轻一刮，药香便散了出来。','暖意顺着经脉流向肩头。他试着动了动右臂，终于能将剑握稳了。'],
  mana:['回灵','最后一道剑气散去，丹田里只余一丝微弱的灵力。沈青舟仰头服下归元丹。','他合目调息，掌心渐渐凝出一团清光。'],
  assist:['施术','韩映雪的伤口又渗出了血。沈青舟隔着衣袖按住她的手腕，缓缓催动青木回春诀。','她的呼吸渐渐平稳下来。沈青舟松开手，额上已出了一层细汗。'],
  clean:['解毒','腕间的青线已经漫过肘弯。沈青舟取出最后一包清心散，以雪水调开。','舌根泛起苦意，那条青线总算往下退了一截。'],
  boost:['强化','山道尽头，碎石正一颗颗滚落。沈青舟取出一张锐锋符，沿着剑脊缓缓抹过。','符纸化成细灰，剑刃上浮起一道淡金色的光。'],
  gu:['下蛊','韩映雪转身去看窗外的雪。沈青舟借着斟茶的工夫，悄悄松开了拢在袖中的手。','韩映雪喝了茶，神色如常地把盏放回桌上。'],
  miss:['落空','茶盏将要递出时，韩映雪忽然抬眼看了过来。','她把杯子推了回来。那点细如尘埃的蛊虫，已随茶水泼进了炭火。'],
  side:['副作用','寻常伤药早已用尽。沈青舟看了一眼瓶底那颗暗红的丹丸，咬牙吞了下去。','血是止住了，舌尖却渐渐发麻。'],
  recoil:['反噬','沈青舟逆转周天，将残存的灵力引向伤处。','片刻后，他缓缓收掌。山风透过衣衫，竟像一把把细针。'],
  life:['燃寿','那盏命灯还剩浅浅一层灯油。沈青舟沉默良久，终于捻起了灯芯。','火光照亮石壁，也照见了他鬓边新生的一缕白发。'],
  old:['旧楼','苏照月靠着石壁坐下，撕开手边的药包。','伤处的灼痛慢慢平复了。']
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
  const key=Object.hasOwn(scenes,params.get('case'))?params.get('case'):'heal'
  const sample=FieldSamples[key]
  for(const button of nav.children)button.setAttribute('aria-pressed',String(button.dataset.key===key))
  $('before').textContent=scenes[key][1]
  $('after').textContent=scenes[key][2]
  $('receipt').textContent=JSON.stringify({type:'field_use',data:sample.data},null,2)
  const card=FieldUI.render(sample)
  const detail=card.querySelector('details')
  if(detail){
    detail.open=expanded??(params.get('open')==='1')
    detail.ontoggle=()=>{
      if(detail.isConnected)history.replaceState(null,'','#case='+key+(detail.open?'&open=1':''))
    }
  }
  $('panel').replaceChildren(card)
}
window.addEventListener('hashchange',()=>show())
show()
