const $=id=>document.getElementById(id)
const settings=new URLSearchParams(location.hash.slice(1))
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let kind=Object.hasOwn(samples,settings.get('kind'))?settings.get('kind'):'local'
let topOfPost=settings.has('start'),night=RemakeTheme.dark,paused=settings.has('still')
let readLore=settings.has('open')
const hours=[...'子丑寅卯辰巳午未申酉戌亥']
const current=()=>samples[kind][$('sample').selectedIndex]

// 楼首简栏和正文里的抵达横卷可以同时出现。隔离两套画盘的 SVG 引用和页签 ID。
const departureRoot=$('departure').attachShadow({mode:'open'})
const departureBar=document.createElement('div')
departureBar.id='banner'
departureRoot.append(document.querySelector('link[href$="时地.css"]').cloneNode(),departureBar)
const drawDeparture=mountBanner(()=>{},render,departureRoot)
const drawBanner=mountBanner(on=>{readLore=on;remember()},render)

function remember(){
  const q=new URLSearchParams({kind,sample:$('sample').selectedIndex,weather:$('phrase').value})
  for(const [k,on] of Object.entries({start:topOfPost,night,still:paused,open:readLore}))if(on)q.set(k,'1')
  try{history.replaceState(null,'','#'+q)}catch{/* 本地文件仍可试阅 */}
}
function setText(id,value){
  $(id).textContent=value||''
  $(id).hidden=!value
}
function choose(group,index=0){
  kind=group
  $('sample').replaceChildren(...samples[kind].map((s,i)=>new Option(s.label,i)))
  $('sample').selectedIndex=samples[kind][index]?index:0
  $('phrase').value=current().data.天气??''
}
function selectSample(){
  readLore=false
  $('phrase').value=current().data.天气??''
  render()
}
for(const b of $('situations').children)b.onclick=()=>{
  if(b.dataset.kind===kind)return
  choose(b.dataset.kind)
  selectSample()
}
for(const b of $('position').children)b.onclick=()=>{topOfPost=b.dataset.start==='1';render()}
$('sample').onchange=selectSample
$('phrase').oninput=render
$('theme').onclick=RemakeTheme.toggle
RemakeTheme.onChange(value=>{night=value;render()})
$('pause').onclick=()=>{paused=!paused;render()}
reduced.addEventListener('change',render)

function displayChanges(changes,reason){
  const rows=[]
  for(const line of changes??[]){
    if(!line||line===reason)continue
    rows.push(changeRow(line))
  }
  $('changes').replaceChildren(...rows)
  $('changes').hidden=!rows.length
}

function timeView(data){
  const stamp=splitTime(data.时间)
  const parts=data.地点.split(' · '), place=parts.pop()
  return {
    place,region:parts.join(' · '),date:stamp.date,
    hour:hours.indexOf(stamp.hour[0]),month:Number(stamp.date.match(/(\d+)月/)?.[1]),
    weather:data.天气??'',paused:paused||reduced.matches
  }
}

// 正文中段保留行动前的楼首。首段直接从落点起笔时，用落点绘制唯一的楼首。
function drawScene(record,from,weather){
  const {mode,arrived,reason,nodeId,method,data}=record
  const stopped=Boolean(reason)||arrived===false
  const wait=mode==='wait'&&!stopped
  const travel=mode==='travel'&&arrived===true&&!stopped
  const mergedWait=topOfPost&&wait
  const useBanner=topOfPost||travel
  const {date,hour}=splitTime(data.时间)
  const landing=timeView(data)
  const fromNode=from.地点.split(' · ')[2]
  $('departure').hidden=topOfPost
  if(!topOfPost)drawDeparture({...timeView(from),compact:true})
  $('scene').dataset.layout=stopped?'stop':wait?'wait':useBanner?'travel':'local'
  $('scene').classList.toggle('merged',topOfPost)
  $('scene').setAttribute('aria-label',topOfPost?'楼首时地与转场结果':'场景切换')
  $('banner').hidden=!useBanner
  $('waiting').hidden=!wait
  $('near').hidden=useBanner||wait
  if(mergedWait&&$('waiting').parentNode!==$('banner')){
    $('banner').append($('waiting'),$('journey'))
  }else if(!mergedWait&&$('waiting').parentNode===$('banner')){
    $('scene').insertBefore($('waiting'),$('near'))
    $('scene').append($('journey'))
  }
  if(useBanner){
    // 当地换景仍属原节点。在途绝不借用目的地插图或地志。
    const local=mode==='local'&&arrived===true&&!stopped
    const rendered=drawBanner({
      ...landing,weather,readLore,compact:mergedWait,
      id:travel?nodeId:local?from.nodeId:null,name:local?fromNode:landing.place,
      region:stopped&&mode==='travel'?'凡界 · 赶路途中':landing.region
    })
    readLore=rendered.open
  }else readLore=false
  if(wait){
    showWaiting(from.时间,data.时间,mergedWait)
  }else if(!useBanner){
    setText('localRegion',landing.region)
    setText('localPlace',landing.place)
    setText('localDate',date)
    setText('localHour',hour)
  }
  $('travelLine').hidden=!travel
  setText('route',travel?[fromNode,landing.place].filter(Boolean).join(' → '):'')
  $('halt').hidden=!stopped
  setText('reason',stopped?reason:'')
  setText('duration',data.经过时间?((travel||stopped)&&method?method+' ':'历时 ')+data.经过时间:'')
  setText('sky',useBanner?'':weather)
  displayChanges(data.变化,reason)
  $('journey').hidden=Array.from($('journey').children).every(el=>el.hidden)
}

function render(){
  const s=current()
  document.documentElement.dataset.theme=night?'night':'day'
  document.querySelector('meta[name=theme-color]').content=night?'#151f32':'#f4f5f8'
  document.documentElement.classList.toggle('paused',paused||reduced.matches)
  $('theme').setAttribute('aria-pressed',String(night))
  $('pause').disabled=reduced.matches
  $('pause').textContent=reduced.matches?'已减少动效':paused?'开启动效':'暂停动效'
  $('pause').setAttribute('aria-pressed',String(paused||reduced.matches))
  for(const b of $('situations').children)b.setAttribute('aria-pressed',String(b.dataset.kind===kind))
  for(const b of $('position').children)b.setAttribute('aria-pressed',String((b.dataset.start==='1')===topOfPost))
  setText('before',topOfPost?'':s.before)
  setText('story',s.after)
  drawScene(s,origin,$('phrase').value.trim())
  const note={wait:'原地等候，显示时辰推移',local:'同在天玄剑宗，显示新地点',travel:'已经抵达，可切换时地与地志',stop:'途中中断，只显示实际经过的时间'}
  $('explain').textContent=(topOfPost?'楼首直接显示转场结果':'楼首先记起点，转场接在前文之后')+'　／　'+note[kind]
  remember()
}
choose(kind,Number(settings.get('sample')))
if(settings.has('weather'))$('phrase').value=settings.get('weather').slice(0,32)
render()
