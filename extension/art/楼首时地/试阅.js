// 仅读本地地志。样例地点 ID 与时刻模拟未来的事件输入，不接触 TT 的聊天或存档。
const $=id=>document.getElementById(id)
const nodes=[
  ['loc_fj_04_001','天玄剑宗','辰州','剑麓外山雪谷','石阶在冰崖尽头拐了个弯。你刚跨过巡山石标，便听见谷底有人敲响了剑鞘，一声，又一声。'],
  ['loc_fj_04_005','松津城','辰州','冻河渡口','河岸边的炉火还燃着。船家挑开一角油布，从底下捧出一只封着火漆的长匣。'],
  ['loc_fj_03_056','锦源瀑','锦州','锦源瀑','水声压过了身后的脚步。你在石上俯下身，几道浅浅的刻痕从指尖一直延伸到水下。'],
  ['loc_fj_01_041','悬海宫','赤州','悬海宫','你沿着石阶拾级而上。高处忽然传来一阵清脆的磬声，檐下垂着的长绦随声轻颤。'],
  ['loc_fj_16_013','静思壁','琼州','静思壁','你在蒲团前停步，寒玉壁里的那个人也停了下来。过了片刻，他先抬起了手。']
]
const situations=['初至','留驻','转场','在途','无匹配']
const hours=[...'子丑寅卯辰巳午未申酉戌亥']
const examples=[...'晴云风雨雪雾雷雹沙','未填写']
const params=new URLSearchParams(location.hash.slice(1))
const selectNumber=(k,max,fallback)=>{
  const n=Number(params.get(k))
  return params.has(k)&&Number.isInteger(n)&&n>=0&&n<max?n:fallback
}
let mode=selectNumber('mode',5,0),hour=selectNumber('hour',12,8),open=params.has('open')
let night=RemakeTheme.dark,paused=params.has('still')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const drawBanner=mountBanner(value=>{open=value;remember()},update)
for(const row of nodes)$('node').add(new Option(row[1],row[0]))
$('node').selectedIndex=selectNumber('node',nodes.length,0)
for(let i=1;i<=12;i++)$('month').add(new Option(i+' 月 · '+'春夏秋冬'[Math.floor((i-1)/3)],i))
$('month').selectedIndex=selectNumber('month',12,11)
$('phrase').value=(params.get('weather')??'小雪，微风').slice(0,32)
function buttons(id,choices,choose) {
  choices.forEach((x,i)=>{
    const b=document.createElement('button')
    b.type='button'
    b.textContent=x
    b.onclick=()=>{choose(i);update()}
    $(id).append(b)
  })
}
function mark(id,i) {
  Array.from($(id).children).forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
}
buttons('situations',situations,i=>{mode=i;open=false})
buttons('hours',hours.map(x=>x+'时'),i=>hour=i)
buttons('phrases',examples,i=>$('phrase').value=i===examples.length-1?'':examples[i])
$('theme').onclick=RemakeTheme.toggle
RemakeTheme.onChange(value=>{night=value;update()})
$('pause').onclick=()=>{paused=!paused;update()}
$('node').onchange=()=>{open=false;update()}
$('month').onchange=update
$('phrase').oninput=update
reduced.addEventListener('change',update)

function remember() {
  const q=new URLSearchParams({mode,node:$('node').selectedIndex,month:$('month').selectedIndex,hour,weather:$('phrase').value})
  for(const [key,yes] of Object.entries({night,still:paused,open}))if(yes)q.set(key,'1')
  try{history.replaceState(null,'','#'+q)}catch{/* 本地文件模式下仍可直接试读 */}
}

function update(){
  const [id,name,domain,place,story]=nodes[$('node').selectedIndex]
  const text=$('phrase').value.trim()
  const transit=mode===3,unknown=mode===4
  const nodeId=transit||unknown?'':id
  const previous=mode===1?nodeId:null
  const compact=Boolean(nodeId&&previous===nodeId)
  const month=Number($('month').value)
  const {forecast,moment,match,open:reading}=drawBanner({
    id:nodeId,name,month,hour,weather:text,compact,paused:paused||reduced.matches,readLore:open,
    region:transit?'凡界 · 赶路途中':unknown?'凡界 · 行踪未明':['凡界',domain,place===name?'':name].filter(Boolean).join(' · '),
    place:transit?'前往'+name+'途中':unknown?'无名山坳':place,
    date:'修仙历7217年'+month+'月21日'
  })
  open=reading
  document.documentElement.dataset.theme=night?'night':'day'
  document.querySelector('meta[name=theme-color]').content=night?'#151f32':'#f4f5f8'
  $('theme').setAttribute('aria-pressed',String(night))
  $('pause').disabled=reduced.matches
  $('pause').textContent=reduced.matches?'已减少动效':paused?'开启动效':'暂停动效'
  $('pause').setAttribute('aria-pressed',String(paused||reduced.matches))
  $('story').textContent=transit?'你抬手拢住衣襟。再往前行一段路，方能看见通往'+name+'的路标。':
    unknown?'两侧的山石渐渐合拢，身后的来路已被遮得严严实实。':
    compact?'你留在原地等了一会儿。身旁忽然传来极轻的一声响，有人正用指节轻叩剑鞘。':
    mode===2?'行至此处，你停下脚步，回头看了看渐远的来路。'+story:story
  mark('situations',mode)
  mark('hours',hour)
  const detected=forecast.clear?['晴',...forecast.effects]:forecast.effects
  for(const b of $('phrases').children){
    const active=b.textContent==='未填写'?!text:detected.some(x=>x.startsWith(b.textContent))
    b.setAttribute('aria-pressed',String(active))
  }
  const effect=detected.join('、')||(text?'仅显示原文':'未填写')
  const note=compact?'留驻时仅显示时地':match?'地志取自'+domain+'「'+name+'」':transit?'尚未抵达，暂不关联地志':'未匹配图文，隐藏地志入口'
  $('explain').textContent='试阅推演　'+moment.season+'季 · '+(moment.night?'月':hour===3?'朝日':hour===9?'落日':'日')+' · '+effect+'　／　'+note
  remember()
}
update()
