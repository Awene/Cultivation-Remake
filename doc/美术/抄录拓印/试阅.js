const scenes={
  copy:['抄录','沈青舟把《寒江阵解》摊在窗下，另裁了三叠素纸。','最后一笔墨迹干透，他把原书与三册抄本分开放好。'],
  memory:['默写','手边没有原书，沈青舟闭目理了一遍行气的次序，才提笔落下卷首第一行。','通篇校过一遍，他在封皮上写下了「松风心经」四字。'],
  rubbing:['拓印','沈青舟将湿纸覆上残碑，拿棕刷一点点敲进石纹。','纸揭下来时，碑角缺失的那一块仍是一片空白。'],
  stop:['中途停笔','沈青舟将第一册搁到案头，又从砚边抽出一张纸。','第二册只写了寥寥数页，风一吹，散纸便飘落了一地。'],
  zero:['未成册','灯芯烧得只剩一截，沈青舟仍伏在案前。','笔自指间滑落，第一册终究没有写完。'],
  old:['旧楼','旧账簿上，关于这卷书只留了短短一行。','再往后，纸页已粘成一片。']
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
  const key=Object.hasOwn(scenes,params.get('case'))?params.get('case'):'copy'
  const sample=ScribeSamples[key]
  for(const button of nav.children)button.setAttribute('aria-pressed',String(button.dataset.key===key))
  $('before').textContent=scenes[key][1]
  $('after').textContent=scenes[key][2]
  $('receipt').textContent=JSON.stringify(sample.panel,null,2)
  const card=ScribeUI.render(sample)
  $('panel').replaceChildren(card)
}
window.addEventListener('hashchange',show)
show()
