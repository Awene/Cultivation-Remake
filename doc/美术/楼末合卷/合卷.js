// 只排当楼候选的公开内容。试阅剧情与翻页位置都不写入候选。
const $=id=>document.getElementById(id)
const stories={
  small:['你把最后一根松枝添进火里。风从谷口吹来，烧得半透的树皮卷起一角，露出底下细细的银线。','时辰与恢复留在卷首。点选近况或传闻，可在同一处换页。'],
  many:['雪水从檐角落进石臼里。你重新推开门时，埋在雪下的那块青石已经露了出来。','等候一月已在正文计时。两个人的近况可以切换，楼末不再重复耗时。'],
  paid:['执事收下冰崩的拓片，把两株雪参和赏钱推到你手边。你数出三枚灵石，结清了这几天的屋钱。','雪谷断桥已结清。交付的拓片、领到的雪参和灵石都记入账单，点逐笔明细可核对委托和余额。'],
  late:['你赶到值房，门栓已经落下。窗纸里映出一个人影，正把那本差簿放回架上。','逾期直接落印，不用展开回执。'],
  calm:['你将灯芯挑亮了些，翻过一页。纸缝里落出一朵压得扁平的小白花。','本楼没有结算和见闻，正文结束后不留空栏。'],
  long:['雪连着下了半个月。今早风一停，你在院墙上看见几枚爪印，一直通向韩映雪的住处。','长文试阅 · 近况共 800 个字符，含标点和换行。滚动近况可读至末句。平时每人建议写 80 至 180 字。'],
  stress:['十年前钉在门上的差簿已经褪成了白纸。你把积下的账逐笔结清，掌柜才从柜底取出那封旧信。','多讯试阅 · 测试档一次等候 3660 日，同楼有 6 项逾期、7 笔交割、8 人近况和 1 条传闻。点图签可逐类查看。'],
  death:['你松开手，旧剑沿着岩壁滑入积雪。谷口传来一声鹤唳，天地间慢慢静了。','终局直接收卷，保留此世结局。']
}
let key,who,opened,paused
let dark=RemakeTheme.dark
const defaultPage=()=>key==='long'||key==='stress'?'away':''
function readView(){
  const params=new URLSearchParams(location.hash.slice(1))
  key=Object.hasOwn(floors,params.get('case'))?params.get('case'):'small'
  who=Number(params.get('who'))||0
  opened=params.get('page')??defaultPage()
  paused=params.has('still')
  draw()
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const drawBanner=mountBanner(()=>{},()=>{})
const entries=Array.from($('entries').children)
const entry=id=>entries.find(b=>b.dataset.page===id)
function saveView(){
  const q=new URLSearchParams({case:key})
  if(opened||defaultPage())q.set('page',opened)
  if(who)q.set('who',who)
  if(dark)q.set('night','1')
  if(paused)q.set('still','1')
  try{history.replaceState(null,'','#'+q)}catch{/* 只读地址不妨碍试阅 */}
}
function switchLeaves(){
  for(const btn of entries){
    const id=btn.dataset.page
    const on=opened===id
    btn.setAttribute('aria-expanded',String(on))
    $(id).hidden=!on
  }
  saveView()
}
for(const btn of entries)btn.onclick=()=>{
  opened=opened===btn.dataset.page?'':btn.dataset.page
  switchLeaves()
}
$('book').addEventListener('keydown',e=>{
  if(e.key!=='Escape'||!opened)return
  const btn=entry(opened)
  opened=''
  switchLeaves()
  btn.focus({preventScroll:true})
})
function preferences(){
  const still=paused||reduced.matches
  document.documentElement.dataset.theme=dark?'night':'day'
  document.documentElement.classList.toggle('still',still)
  document.querySelector('meta[name=theme-color]').content=dark?'#151f32':'#f4f5f8'
  $('theme').setAttribute('aria-pressed',String(dark))
  $('pause').setAttribute('aria-pressed',String(still))
  $('pause').textContent=reduced.matches?'已减少动效':paused?'开启动效':'暂停动效'
  $('pause').disabled=reduced.matches
  const start=floors[key].panels.start?.data
  $('banner').hidden=!start
  if(start){
    const {date,hour}=splitTime(start.时间)
    drawBanner({place:start.地点.split(' · ').at(-1),region:'',date,
      hour:'子丑寅卯辰巳午未申酉戌亥'.indexOf(hour[0]),month:Number(date.match(/(\d+)月/)[1]),compact:true,weather:'',paused:still})
  }
  saveView()
}
$('theme').onclick=RemakeTheme.toggle
RemakeTheme.onChange(value=>{dark=value;preferences()})
$('pause').onclick=()=>{paused=!paused;preferences()}
reduced.addEventListener('change',preferences)

function line(tag,text){
  const element=document.createElement(tag)
  element.textContent=text
  return element
}
// 普通近况只保证有称呼、起止时间和叙事。试阅资料按卡片绑定。
function profile(card){
  const spec=cast.get(card)
  return spec && card.label===spec.label ? spec : {}
}
function avatar({portrait,sex}){
  const face=document.createElement('span')
  face.className='face'
  face.setAttribute('aria-hidden','true')
  const image=new Image()
  image.alt=''
  function silhouette(){
    // 沿用山河人物志的缺图规则，只作占位，不写回人物资料。
    image.onerror=null
    face.classList.add('silhouette')
    image.src=sex==='女'?'../山河人物志/女修剪影.png':'../山河人物志/男修剪影.png'
  }
  if(portrait){
    image.onerror=silhouette
    image.src=portrait
  }else silhouette()
  face.append(image)
  return face
}
function showPerson(cards){
  const card=cards[who]
  const {text,from,until}=card
  const stamp=t=>rumorDate(t).replace('修仙历','')+t.时辰
  $('passage').dataset.view=profile(card).view||'plain'
  $('passage').toggleAttribute('data-long',text.length>180)
  $('privateStory').setAttribute('aria-label',card.label+'的近况')
  $('privateStory').textContent=text
  $('privateStory').scrollTop=0
  $('position').textContent=(who+1)+' / '+cards.length
  const to=line('span','至')
  $('span').replaceChildren(line('span',stamp(from)),to,line('span',stamp(until)))
  Array.from($('people').children).forEach((b,i)=>{
    if(b.tagName==='BUTTON')b.setAttribute('aria-pressed',String(i===who))
  })
}
function people(cards){
  entry('away').hidden=!cards.length
  if(!cards.length){who=0;return}
  if(!Number.isInteger(who)||!cards[who])who=0
  $('countAway').textContent=cards.length
  $('turn').hidden=cards.length<=2
  $('passage').classList.toggle('many',cards.length>2)
  $('people').scrollTop=$('people').scrollLeft=0
  $('people').replaceChildren(...cards.map((card,i)=>{
    const spec=profile(card)
    const label=card.label||'未具名'
    const person=document.createElement(cards.length===1?'div':'button')
    person.className='person'
    const identity=document.createElement('span')
    identity.append(line('strong',label))
    if(spec.role)identity.append(line('span',spec.role))
    person.append(avatar(spec),identity)
    if(cards.length>1){
      person.type='button'
      person.setAttribute('aria-controls','privateStory')
      person.onclick=()=>selectPerson(i)
    }
    return person
  }))
  showPerson(cards)
}
function selectPerson(index){
  const cards=floors[key].panels.cutaways.cards
  who=(index+cards.length)%cards.length
  showPerson(cards)
  revealPerson()
  saveView()
}
$('prev').onclick=()=>selectPerson(who-1)
$('next').onclick=()=>selectPerson(who+1)
// 只滚动名单，避免链接直接定位到后一个人物时把整张书页带走。
function revealPerson(){
  const list=$('people')
  if(!list.clientWidth||$('turn').hidden)return
  const selected=list.children[who]
  list.scrollTop=selected.offsetTop-(list.clientHeight-selected.offsetHeight)/2
  list.scrollLeft=selected.offsetLeft-(list.clientWidth-selected.offsetWidth)/2
}
new ResizeObserver(revealPerson).observe($('people'))
// 只有内容超出可见高度时才加入键盘焦点顺序。
const scrollAreas=new ResizeObserver(changes=>{
  for(const {target} of changes){
    if(target.clientHeight&&target.scrollHeight>target.clientHeight)target.tabIndex=0
    else target.removeAttribute('tabindex')
  }
})
for(const id of ['privateStory','expired','receipts'])scrollAreas.observe($(id))
function receipts(rows){
  entry('report').hidden=!rows.length
  $('countReport').textContent=rows.length
  if(rows.length)renderLedger($('report'),rows)
}
function draw(){
  const {panels,waitId,receiptIds=[]}=floors[key]
  $('explain').textContent=stories[key][1]
  const last=panels.reincarnation?.data
  for(const b of $('situations').children)b.setAttribute('aria-pressed',String(b.dataset.case===key))
  $('story').textContent=stories[key][0]
  const wait=panels[waitId]?.data
  $('scene').hidden=!wait
  if(wait){
    const start=panels.start.data.时间
    showWaiting(start,wait.时间)
    // 长年闭关保留起止年份，以免把十年看成十日。
    const year=stamp=>Number(stamp.match(/(\d+)年/)?.[1])
    if(year(wait.时间)-year(start)>1){
      $('startHour').textContent=year(start)+'年'
      $('endHour').textContent=year(wait.时间)+'年'
    }
    $('duration').textContent=['历时 '+wait.经过时间,...wait.变化].join(' · ')
  }
  // 只有试阅正文末尾的只读编号回执进合卷，其他行动仍留在发生处。
  receipts(receiptIds.map(id=>panels[id]))
  drawEnding(panels)
  const count=$('notices').childElementCount
  entry('expired').hidden=count<2
  $('countExpired').textContent=count
  $(count>1?'expired':'ending').append($('notices'))
  if(count>1)$('ending').hidden=$('effects').hidden&&$('closingTime').hidden
  if(panels.end?.data.经过时间){
    const prefix=line('span','历时 ')
    prefix.className='durationLabel'
    $('elapsed').replaceChildren(prefix,panels.end.data.经过时间)
  }
  people(panels.cutaways?.cards??[])
  entry('news').hidden=!paintRumor($('rumor'),panels.rumor)
  if(!entry(opened)||entry(opened).hidden)opened=''
  $('finish').hidden=!last
  if(last){
    $('name').textContent=last.姓名
    $('life').textContent=[last.境界,last.年龄+' 岁',last.死因].join(' · ')
    $('place').textContent=last.地点
    $('dateOfDeath').textContent=last.时间
  }
  const visible=entries.filter(b=>!b.hidden).length
  $('entries').hidden=!visible
  $('entries').classList.toggle('crowded',visible>3)
  $('rail').hidden=$('ending').hidden && $('entries').hidden
  $('book').hidden=$('rail').hidden && !last
  switchLeaves()
  preferences()
}
for(const b of $('situations').children)b.onclick=()=>{
  key=b.dataset.case
  opened=defaultPage()
  who=0
  draw()
}
window.addEventListener('hashchange',()=>{
  if(new URLSearchParams(location.hash.slice(1)).has('case'))readView()
})
readView()
