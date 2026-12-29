// 这页只试排一次楼末展示。楼首、正文是阅读情境，展读状态只记在地址栏。
const $=id=>document.getElementById(id)
const q=new URLSearchParams(location.hash.slice(1))
let kind=Object.hasOwn(rumorSamples,q.get('kind'))?q.get('kind'):'region'
let sample=rumorSamples[kind][Number(q.get('sample'))]?Number(q.get('sample')):0
let night=RemakeTheme.dark,paused=q.has('still'),open=q.has('open') && kind!=='none'
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const banner=mountBanner(()=>{},()=>{})
const drawRumor=mountRumor($('rumor'),value=>{open=value;saveView()})

function saveView(){
  const state=new URLSearchParams({kind,sample})
  if(open)state.set('open','1')
  if(night)state.set('night','1')
  if(paused)state.set('still','1')
  try{history.replaceState(null,'','#'+state)}catch{/* 只读环境仍可操作 */}
}
function preferences(){
  const still=paused||reduced.matches
  document.documentElement.dataset.theme=night?'night':'day'
  document.documentElement.classList.toggle('still',still)
  document.querySelector('meta[name=theme-color]').content=night?'#151f32':'#f4f5f8'
  $('theme').setAttribute('aria-pressed',String(night))
  $('pause').disabled=reduced.matches
  $('pause').textContent=reduced.matches?'已减少动效':paused?'开启动效':'暂停动效'
  $('pause').setAttribute('aria-pressed',String(still))
  const item=rumorSamples[kind][sample]
  const stamp=item?.published || {年:7218,月:3,日:6}
  banner({place:kind==='local'?item.origin:'松津城',region:'',date:rumorDate(stamp),
    hour:8,month:stamp.月,weather:'',compact:true,paused:still})
  saveView()
}
function show(){
  for(const b of $('situations').children)b.setAttribute('aria-pressed',String(b.dataset.kind===kind))
  Array.from($('samples').children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===sample)))
  const item=rumorSamples[kind][sample]
  drawRumor(item?{rumor:item}:{},open)
  $('explain').textContent=item?
    item.kind+' · '+item.scope+'流传　／　'+(item.kind==='市井见闻'?'模拟当地暂无对应题材，试排市井见闻。':'展读供玩家查看，主角在剧情中获知后才记入见闻。'):
    '本楼没有新传闻，正文后不留空位。'
  preferences()
}
function choices(){
  const items=rumorSamples[kind]
  $('selector').hidden=!items.length
  $('samples').replaceChildren(...items.map((card,i)=>{
    const b=document.createElement('button')
    b.type='button'
    b.textContent=card.title
    b.addEventListener('click',()=>{
      if(sample===i)return
      sample=i
      open=false
      show()
    })
    return b
  }))
}
for(const b of $('situations').children)b.addEventListener('click',()=>{
  if(kind===b.dataset.kind)return
  kind=b.dataset.kind
  sample=0
  open=false
  choices()
  show()
})
$('theme').onclick=RemakeTheme.toggle
RemakeTheme.onChange(value=>{night=value;preferences()})
$('pause').addEventListener('click',()=>{paused=!paused;preferences()})
reduced.addEventListener('change',preferences)
choices()
show()
