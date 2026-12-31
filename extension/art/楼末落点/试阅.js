// 雪谷档离线回执的七种组合。试调时平移样例的起止时辰，不执行行动，也不读取玩家存档。
const $=id=>document.getElementById(id)
const hours=[...'子丑寅卯辰巳午未申酉戌亥'].map(x=>x+'时')
const recovery=['气血 +62','灵气 +250']
const overdue='委托「雪谷断桥」逾期，未发奖。'
const samples={
  cross:{
    story:'你把断桥下捡来的铁钉横放在掌心，刮去钉帽上一层薄薄的冰。底下露出半枚剑印，恰好和差令上的那一枚合得上。',
    options:[
      {name:'只跨时辰',end:{经过时间:'10分',变化:[]}},
      {name:'自然恢复',end:{经过时间:'10分',变化:recovery}},
      {name:'委托逾期',end:{经过时间:'10分',变化:[overdue]}},
      {name:'恢复与逾期',end:{经过时间:'10分',变化:[...recovery,overdue]}}
    ]
  },
  same:{
    story:'你伸手去摸断桥上的钉孔。里面还嵌着一点碎铁，边缘锋利，轻轻一碰便勾住了袖口。',
    options:[
      {name:'无逾期'},
      {name:'委托逾期',end:{变化:[overdue]}}
    ]
  },
  wait:{
    before:'桥对岸的人打了个手势，示意你留在原地。你拂去石上的积雪，把剑搁在膝头。',
    story:'对岸始终没有动静。直到一截红绳顺着溪水漂来，你才认出绳结上系着的那枚铜钱。',
    options:[
      {name:'无逾期'},
      {name:'委托逾期',end:{变化:[overdue]}}
    ]
  }
}
const q=new URLSearchParams(location.hash.slice(1))
let kind=Object.hasOwn(samples,q.get('kind'))?q.get('kind'):'cross'
let selected=samples[kind].options[Number(q.get('sample'))]&&q.has('sample')?Number(q.get('sample')):samples[kind].options.length-1
let hour=hours.includes(q.get('hour'))?hours.indexOf(q.get('hour')):8
let night=RemakeTheme.dark,paused=q.has('still')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const banner=mountBanner(()=>{},render)

function previewPanels(){
  const startDate='修仙历7217年12月6日'
  const finish=kind==='same'?hour:(hour+1)%12
  const endDate=finish<hour?'修仙历7217年12月7日':startDate
  const scene=(id,时间,values)=>({id,type:'scene',data:{时间,地点:'凡界 · 辰州 · 天玄剑宗 · 剑麓外山雪谷',...values}})
  const panels={start:scene('start',startDate+hours[hour])}
  const end=samples[kind].options[selected].end
  if(kind==='wait')panels[1]=scene('1',endDate+hours[finish],{经过时间:'2小时',变化:['气血 +750','灵气 +3000']})
  if(end)panels.end=scene('end',endDate+hours[finish],end)
  return panels
}
function buttons(group,labels,select){
  const list=labels.map((label,index)=>{
    const b=document.createElement('button')
    b.type='button'
    b.textContent=label
    b.onclick=()=>{select(index);render()}
    return b
  })
  $(group).replaceChildren(...list)
}
function mark(group,index){
  Array.from($(group).children).forEach((b,i)=>b.setAttribute('aria-pressed',String(index===i)))
}
function options(){
  buttons('outcomes',samples[kind].options.map(opt=>opt.name),i=>selected=i)
}
for(const b of $('situations').children)b.onclick=()=>{
  if(kind===b.dataset.kind)return
  kind=b.dataset.kind
  selected=samples[kind].options.length-1
  options()
  render()
}
buttons('hours',hours,i=>hour=i)
options()
$('theme').onclick=RemakeTheme.toggle
RemakeTheme.onChange(value=>{night=value;render()})
$('pause').onclick=()=>{paused=!paused;render()}
reduced.addEventListener('change',render)

function render(){
  const panels=previewPanels()
  const start=panels.start.data,wait=panels[1]?.data
  document.documentElement.dataset.theme=night?'night':'day'
  document.querySelector('meta[name=theme-color]').content=night?'#151f32':'#f4f5f8'
  document.documentElement.classList.toggle('paused',paused||reduced.matches)
  $('theme').setAttribute('aria-pressed',String(night))
  $('pause').disabled=reduced.matches
  $('pause').textContent=reduced.matches?'已减少动效':paused?'开启动效':'暂停动效'
  $('pause').setAttribute('aria-pressed',String(paused||reduced.matches))
  for(const b of $('situations').children)b.setAttribute('aria-pressed',String(b.dataset.kind===kind))
  mark('hours',hour)
  mark('outcomes',selected)
  banner({place:start.地点.split(' · ').at(-1),region:'',date:splitTime(start.时间).date,
    hour,month:12,compact:true,weather:'',paused:paused||reduced.matches})
  $('before').hidden=$('scene').hidden=!wait
  if(wait){
    $('before').textContent=samples[kind].before
    showWaiting(start.时间,wait.时间)
    $('duration').textContent='历时 '+wait.经过时间
    $('changes').replaceChildren(...wait.变化.map(changeRow))
  }
  $('story').textContent=samples[kind].story
  drawEnding(panels)
  const note=kind==='wait'?'等候的耗时和恢复已在正文显示':kind==='same'?'本楼仍在'+hours[hour]:'普通剧情经过十分钟，进入'+splitTime(panels.end.data.时间).hour
  const result=kind==='cross'?['只显示时辰与耗时','另列气血和灵气恢复','另列逾期委托','恢复与逾期一并列出'][selected]:panels.end?'楼末只补逾期提醒':'楼末不再加一栏'
  $('explain').textContent=note+'，'+result+'。'
  const state=new URLSearchParams({kind,sample:selected,hour:hours[hour]})
  if(night)state.set('night','1')
  if(paused)state.set('still','1')
  try{history.replaceState(null,'','#'+state)}catch{/* 不支持写入地址时仍可试阅 */}
}
render()
