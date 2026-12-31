const scenes={
  art:['功法','沈青舟读到卷末，又把书翻回了第一页。那句读来平平无奇的开篇偈语，此刻竟与最后一道行气图严丝合缝。','他合上书，默运心诀。石室里滴水声不断，心湖却再没有起过一丝涟漪。'],
  recipe:['配方','丹方背面另有一行蝇头小字，写的却是停火之后，何时才能揭炉。沈青舟提笔，将这句话圈了起来。','他从头默背了一遍，才把方子仔细收好。炉旁还缺几味药材，开炉要等到来日。'],
  study:['技艺','星图上的朱点疏密不一。沈青舟把阵旗一面面排在石案上，对着书中图解推演。','最后一面阵旗落下，先前那条走不通的生路，竟从两座阵眼之间穿了过去。'],
  partial:['残方','药引之后，纸页缺了大半。沈青舟对着灯火辨认了许久，只从断句里理出几处控火的诀窍。','他搁下笔。少了那几行剂量和先后次序，这张方子还不能照着开炉。'],
  site:['石壁传功','月影落入水潭，石壁上横斜的刻痕在水中接成了完整的一笔。沈青舟屏息凝神，顺着倒影里的脉络行气。','水面被风吹散，他却已记住了那条行气的路。'],
  insight:['观阵','石室中央的旧阵早已失效，唯有七枚石钉还留在原处。沈青舟俯身拂去尘土，沿阵线逐一推演。','他起身又看了一遍。石钉一枚未动，眼前的阵势却与初来时大不相同。'],
  stop:['中断','灯油快尽了。沈青舟扶着书案，想再看完这一页。','烛花落在案上，那一页始终没有翻过去。'],
  old:['旧楼','残存的行记中，只提过这次读书。','至于读的是哪一卷，纸上再没有写。']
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
  $('again').hidden=off||!document.querySelector('.chapter')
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
  const key=Object.hasOwn(scenes,params.get('case'))?params.get('case'):'art'
  const sample=StudySamples[key]
  for(const button of nav.children)button.setAttribute('aria-pressed',String(button.dataset.key===key))
  $('before').textContent=scenes[key][1]
  $('after').textContent=scenes[key][2]
  $('receipt').textContent=JSON.stringify(sample.panel,null,2)
  const card=StudyUI.render(sample)
  const detail=card.querySelector('details')
  if(detail){
    detail.open=expanded??(params.get('open')==='1')
    detail.ontoggle=()=>{
      if(detail.isConnected)history.replaceState(null,'','#case='+key+(detail.open?'&open=1':''))
    }
  }
  $('panel').replaceChildren(card)
  if(!card.matches('.chapter'))$('again').hidden=true
  else $('again').hidden=quiet||reduced.matches
  const image=card.querySelector('.landscape')
  if(!image)card.classList.add('play')
  else image.decode().then(()=>{
    if(card.isConnected)card.classList.add('play')
  }).catch(()=>{})
}
window.addEventListener('hashchange',()=>show())
show()
