// 三个情境只切换本地示例。网址记录当前试阅位置，秘闻每次打开页面时均重新遮墨。
const scenes={walk:'雪谷巡山',fight:'交锋中',old:'回看旧楼'}
const base={
  scene:'walk', demo:false, trial:'', local:false, fold:false, night:false, person:'su', group:'主角', roster:'',
  page:1, q:'', world:'', tab:'详情', note:'', filter:'全部', find:'', order:'默认', ally:-1, slot:0, goods:0, move:0, kind:'', craft:'御物', portrait:false, place:2, secret:false
}
const valid=(key,choices,alt)=>choices.includes(key)?key:alt
const $=s=>document.querySelector(s)
const book=$('#scroll')
function restore(){
  const params=new URLSearchParams(location.hash.slice(1))
  const get=k=>params.get(k)
  const v={...base}
  v.trial=valid(get('trial'),['1','2','3','4','5'],'')
  v.scene=valid(get('scene'),Object.keys(scenes),'walk')
  v.night=RemakeTheme.dark
  for(const k of ['local','fold','portrait'])v[k]=get(k)==='1'
  if(v.scene!=='old')v.local=false
  v.demo=v.scene==='walk'&&get('demo')==='1'
  v.world=valid(get('world'),Object.keys(worldPages),'')
  v.tab=valid(get('tab'),sheets,base.tab)
  v.roster=valid(get('roster'),Object.keys(collections).slice(1),'')
  v.group=valid(get('group'),Object.keys(collections),'主角')
  const cast=valley.sample(v.scene,v.local,v.demo)
  const actor=cast.find(p=>p.id===get('person'))??cast[0]
  v.person=actor.id
  if(actor.id==='su')v.group='主角'
  else if(!collections[v.group](actor))v.group=actor.present?'在场':'众生录'
  v.move=valid(Number(get('move')),actor.moves?.map((_,i)=>i)||[],0)
  if(actor.moves?.some(m=>m[0]===get('kind')))v.kind=get('kind')
  const bag=v.demo?valley.bag.concat(valley.extraGoods):valley.bag
  v.goods=Math.max(0,Number.isSafeInteger(Number(get('goods')))?Number(get('goods')):0)
  v.find=(get('find')||'').slice(0,36)
  v.order=valid(get('order'),['默认','品阶','数量'],'默认')
  v.craft=valid(get('craft'),Object.values(valley.start.技艺).flatMap(group=>Object.keys(group)),base.craft)
  if(v.tab==='修行'&&get('study')==='技艺')v.tab='技艺'
  v.filter=valid(get('filter'),['装备',...bag.map(x=>x[0])],'全部')
  // 旧版修行页的典籍书签仍然定位到原来那一本。
  if(v.tab==='修行'&&get('study')==='典籍'&&actor.id==='su'){
    v.tab='行囊';v.filter='典籍'
    v.goods=valid(Number(get('tome')),bag.filter(x=>x[0]==='典籍').map((_,i)=>i),0)
  }
  if(params.has('ally'))v.ally=valid(Number(get('ally')),escortCatalog.map((_,i)=>i),-1)
  v.slot=valid(Number(get('slot')),Object.keys(valley.equipment).map(Number),0)
  if(params.has('place'))v.place=valid(Number(get('place')),[0,1,2],2)
  v.page=Number.isSafeInteger(+get('page'))?+get('page')||1:1
  v.q=(get('q')||'').slice(0,80)
  v.note=get('note')||''
  return v
}
let view=restore()
function reflect(){
  const params=new URLSearchParams()
  for(const [k,value] of Object.entries(view)){
    if(k!=='secret' && value!==base[k])params.set(k,value===true?'1':String(value))
  }
  const target=params.size?'#'+params.toString():'#'
  if(location.hash!==target){
    try {history.replaceState(null,'',target)} catch { /* 文件预览器可能禁止改写地址。 */ }
  }
}
function historical(){return view.scene==='old'&&view.local}
function mast(){
  $('#examples').innerHTML=Object.entries(scenes).map(([k,name])=>
    button('scene:'+k,name,isOn(k===view.scene))).join('')
}
function landscape(list){
  const {scene,fold,night}=view
  const picker=scene==='old'?'<span class="scope">'+button('live','最新',isOn(!view.local))+button('local','本楼',isOn(view.local))+'</span>':''
  const correct=historical()||fold?'':smallButton('edit','pencil','修改资料','aria-haspopup="dialog"')
  const controls=picker+correct+smallButton('night',night?'day':'night',night?'切到日间':'切到夜间')+
    button('fold',(fold?'展开':'收起')+icon(fold?'down':'up'),expanded(!fold),'fold')
  const hero=list[0]
  if(fold)return '<div class="folded"><b>'+hero.name+'</b><span>'+hero.rank+'</span><div class="controls">'+controls+'</div></div>'
  const date=hero.time
  return `<header class="landscape">
    <div class="controls">${controls}</div>
    <div class="location">
      <span>${icon('hill')}${date.domain}　${date.sect}</span>
      <h2>${date.where}</h2>
      <div class="time"><span>${icon('date')}${date.year}年${date.month}${date.day}　${date.hour}</span><span>${icon('snow')}${date.weather}</span></div>
    </div></header>`
}
function showFeedback(){
  const toast=$('#notice')
  toast.classList.add('showNotice')
  clearTimeout(showFeedback.delay)
  showFeedback.delay=setTimeout(()=>toast.classList.remove('showNotice'),2200)
}
function draw(focusKey='',notice=''){
  const list=valley.cast(view.scene,view.local)
  document.documentElement.dataset.theme=view.night?'night':'day'
  $('meta[name="theme-color"]').content=view.night?'#141f32':'#edf0f6'
  mast()
  book.innerHTML=landscape(list)+(view.fold?'':worldMenu()+(view.world?region(list):character(list)))
  statusStrip.mount()
  study.mount()
  escort.mount()
  if(focusKey){
    const el=[...document.querySelectorAll('[data-key]')].find(b=>b.dataset.key===focusKey&&!b.disabled)
    el?.focus({preventScroll:true})
  }
  $('#notice').classList.remove('showNotice')
  $('#notice').textContent=notice
  if(view.portrait&&!view.fold&&!view.world&&!view.roster&&view.tab==='详情'&&!view.note&&valley.portraits[view.person]){
    gallery.show(list.find(p=>p.id===view.person))
  }else{view.portrait=false;gallery.hide()}
  reflect()
}
// 沿用酒馆 fillManagementCommand 的追加规则。独立试阅没有酒馆输入框，草稿留在卷下。
function fillActionDraft(command){
  let input=$('#send_textarea')
  if(!input && window.parent!==window){
    try{input=window.parent.document.querySelector('#send_textarea')}catch{/* 跨域时只用本页草稿 */}
  }
  if(!input||input.disabled||input.readOnly){
    $('#trialComposer').hidden=false
    $('#draftNote').textContent='试阅草稿，可编辑后复制到酒馆。'
    input=$('#trialInput')
  }
  if(!input.value.split(/\r?\n/).some(line=>line.trim()===command)){
    input.value+=(input.value&&!input.value.endsWith('\n')?'\n':'')+command
    input.dispatchEvent(new Event('input',{bubbles:true}))
  }
  input.focus()
  input.setSelectionRange(input.value.length,input.value.length)
  input.scrollTop=input.scrollHeight
  if(input.id==='trialInput')$('#trialComposer').scrollIntoView({block:'nearest'})
}
$('#copyDraft').addEventListener('click',async()=>{
  const input=$('#trialInput')
  try{
    await navigator.clipboard.writeText(input.value)
    $('#draftNote').textContent='已复制草稿。'
  }catch{
    input.focus()
    input.select()
    $('#draftNote').textContent='草稿已选中，请手动复制。'
  }
})
function pickPerson(id,group){
  const p=valley.cast(view.scene,view.local).find(x=>x.id===id)
  remember(id)
  return {...view,trial:'',person:id,world:'',roster:'',q:'',page:1,group:id==='su'?'主角':group||(p.present?'在场':'众生录'),
    tab:'详情',ally:-1,slot:0,move:0,kind:'',goods:0,craft:base.craft,filter:'全部',find:'',order:'默认',portrait:false,note:'',secret:false}
}
function closeRoster(){
  view.roster='';view.q='';view.page=1
}
const lastCraft={战斗类:'御物',生产类:'炼丹'}
function activate(key){
  const [action,arg]=key.split(':')
  let target=key,notice='',direction=0
  switch(action){
    case 'scene':

      view={...base,scene:arg,world:arg==='fight'?'战况':'',night:view.night}
      notice='试阅'+scenes[arg];break
    case 'night': RemakeTheme.toggle();return
    case 'fold': view.fold=!view.fold;break
    case 'live':case 'local':

      view.local=action==='local';view.secret=false;view.trial=''
      if(view.group==='在场'&&!valley.cast(view.scene,view.local).find(p=>p.id===view.person)?.present)view.group='众生录'
      notice=historical()?'本楼，申时末':'最新，酉时';break
    case 'world':
      view.world=view.world===arg?'':arg
      view.note='';view.secret=false;closeRoster();break
    case 'back':
      target='world:'+view.world
      view.world='';view.note='';break
    case 'group':
      if(arg==='主角'){view=pickPerson('su');break}
      view.roster=view.roster===arg?'':arg
      view.q='';view.page=1;break
    case 'closeRoster':
      target='group:'+view.roster;closeRoster();break
    case 'page':{
      const last=Math.ceil(matches(valley.cast(view.scene,view.local)).length/4)
      view.page+=arg==='prev'?-1:1
      if(view.page===last)target='page:prev'
      if(view.page===1)target='page:next'
      notice='第 '+view.page+' 页';break
    }
    case 'choose':case 'visit':
      view=pickPerson(arg,view.roster)
      target='group:'+view.group
      notice='正在查看'+valley.cast(view.scene,view.local).find(p=>p.id===arg).name;break
    case 'condition':statusStrip.toggle(Number(arg));return
    case 'hideEffect':statusStrip.hide(true);return
    case 'slide':statusStrip.slide(arg);return
    case 'measure':{
      const target=book.querySelector('.ring[data-ink="'+arg+'"]')
      if(target)target.setAttribute('aria-expanded',target.getAttribute('aria-expanded')!=='true')
      return
    }
    case 'editArt':inspector.open('编辑',view.person,key,'立绘');return
    case 'edit':inspector.open('编辑',view.world?'su':view.person,key);return
    case 'inspect':inspector.open(arg,view.world?'su':view.person,key);return
    case 'portrait':gallery.open();return
    case 'front':flipCard(false);return
    case 'history':flipCard(view.note!=='history');return
    case 'kind':{
      const p=register.current(view.person).data
      const idx=p.moves.findIndex(m=>m[0]===arg)
      if(idx<0)return
      view.kind=arg;view.move=idx
      break
    }
    case 'move':{
      view.move=Number(arg)
      reflect()
      inspector.open('功法',view.person,key)
      return
    }
    case 'toggleMove':{
      const list=book.querySelector('.artRows')
      const top=list.scrollTop
      const msg=study.change(+arg)
      if(msg){
        draw(key,msg)
        book.querySelector('.artRows').scrollTop=top
      }
      return
    }
    case 'discipline':{
      const old=Object.hasOwn(valley.start.技艺.战斗类,view.craft)?'战斗类':'生产类'
      lastCraft[old]=view.craft
      view.craft=lastCraft[arg]
      break
    }
    case 'craft':view.craft=arg;break
    case 'practice':{
      const idx=register.current(view.person).data.moves.findIndex(m=>m[0]===arg)
      if(idx<0)return
      view.tab='修行';view.kind=arg;view.move=idx;target='kind:'+arg;break
    }
    case 'skillBook':
      view.tab='行囊';view.filter='典籍';view.find='';view.order='默认';view.goods=+arg;target='goods:'+arg;break
    case 'ally':view.ally=+arg;break
    case 'allyShow':inspector.open('随行',view.person,key,arg);return
    case 'allyOrder':escort.dispatch(valley.cast(view.scene,view.local)[0]);return
    case 'goods':view.goods=+arg;break
    case 'flip':case 'sheet':{
      const current=sheets.indexOf(view.tab)
      direction=action==='flip'?(arg==='prev'?-1:1):Math.sign(sheets.indexOf(arg)-current)
      view.tab=action==='flip'?sheets[(current+direction+sheets.length)%sheets.length]:arg
      view.note='';view.secret=false;closeRoster();notice='人物资料，'+view.tab;break
    }
    case 'secret':{
      const section=book.querySelector('.turned .secret')
      if(!section)return
      view.secret=!view.secret
      section.innerHTML=secretContent(valley.cast(view.scene,view.local).find(p=>p.id===view.person))
      section.querySelector('button').focus({preventScroll:true})
      section.lastElementChild.scrollIntoView({block:'nearest'})
      return
    }
    case 'filter':view.filter=arg;view.goods=0;view.find='';view.note='';break
    case 'resetBag':view.filter='全部';view.find='';view.goods=0;target='filter:全部';break
    case 'packPage':{
      const n=pack.size()
      view.goods=Math.max(0,(Math.floor(view.goods/n)+(arg==='next'?1:-1))*n)
      target='goods:'+view.goods
      break
    }
    case 'bagAction':case 'tryGear':case 'materialRecipe':pack.use(action,arg);return
    case 'gear':inspector.open('装备',view.person,key,arg);return
    case 'gearChange':{
      const msg=outfit.change(valley.cast(view.scene,view.local).find(p=>p.id===view.person),arg)
      if(msg){draw('equip:'+view.slot,msg);showFeedback()}
      return
    }
    case 'gearOrder':{
      const command=outfit.intent(valley.cast(view.scene,view.local).find(p=>p.id===view.person),arg)
      if(command)fillActionDraft(command)
      return
    }
    case 'equip':view.slot=+arg;notice=valley.cast(view.scene,view.local).find(p=>p.id===view.person).gear[view.slot][1]||'空槽';break
    case 'note':view.note=view.note===arg?'':arg;break
    case 'place':view.place=+arg;notice=locations[view.place][1];break
    default:return
  }
  draw(target,notice)
  if(['skillBook','goods'].includes(action)){
    const selected=book.querySelector('.packCell[aria-pressed=true]')
    selected?.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  if(direction&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    const leaf=book.querySelector('.leaf')
    leaf?.animate([{transform:'translateX('+direction*32+'%)',opacity:.25},{transform:'translateX(0)',opacity:1}],
      {duration:235,easing:'cubic-bezier(.18,.68,.25,1)'})
  }
  if(['visit','choose','back','closeRoster'].includes(action)){
    document.activeElement.scrollIntoView({block:'nearest'})
  }
}
function dismissReadings(except){
  const opened=book.querySelector('.ring[aria-expanded=true]')
  if(opened&&!opened.contains(except))opened.setAttribute('aria-expanded','false')
  const closed=!except?.closest('.conditionBar')&&statusStrip.hide()
  return opened||closed
}
// 指针移开即收起精确值。键盘聚焦、触屏点按提供同一份说明。
document.addEventListener('focusin',e=>{
  dismissReadings(e.target)
  if(e.target.matches('.ring:focus-visible'))e.target.setAttribute('aria-expanded','true')
})
book.addEventListener('pointerover',e=>{
  if(e.pointerType==='touch'||!e.target.matches('.ring'))return
  dismissReadings(e.target)
  e.target.setAttribute('aria-expanded','true')
})
book.addEventListener('pointerout',e=>{
  if(e.pointerType!=='touch'&&e.target.matches('.ring'))e.target.setAttribute('aria-expanded','false')
})
document.addEventListener('click',event=>{
  dismissReadings(event.target)
  const key=event.target.closest('button[data-key]')?.dataset.key
  if(event.target.closest('.byline i'))flipCard(true,true)
  else if(key)activate(key)
  else if(event.target.matches('.wheelHit [data-craft]'))activate('craft:'+event.target.dataset.craft)
  else if(event.target.closest('.turned .faceBack')&&window.getSelection().isCollapsed)flipCard(false)
})
book.addEventListener('input',event=>{
  if(event.target.id==='packSearch'){
    view.find=event.target.value;view.goods=0;pack.update();return
  }
  if(event.target.type!=='search')return
  view.q=event.target.value;view.page=1
  const list=valley.cast(view.scene,view.local)
  $('#results').innerHTML=rosterResults(list)
  $('#notice').textContent='找到 '+matches(list).length+' 人'
  reflect()
})
document.addEventListener('keydown',event=>{
  if(event.target.matches('textarea,#packSearch,#packSort')||gallery.active()||inspector.active()||event.isComposing||event.altKey||event.ctrlKey||event.metaKey)return
  if(statusStrip.navigate(event))return
  if(event.key==='Escape'){
    if(statusStrip.hide(true)||dismissReadings())return
    if(view.fold)return
    if(view.roster){
      if(event.target.type==='search'&&view.q)return
      activate('closeRoster')
    }else if(view.secret)activate('secret')
    else if(view.note==='history')activate('history')
    else if(view.note)activate('note:'+view.note)
    else if(view.world)activate('back')
    else if(view.tab!=='详情')activate('sheet:详情')
    else activate('fold')
  }
  const nav=event.target.closest('nav')
  if(!view.world&&!view.roster&&!view.fold&&(!nav||nav.classList.contains('sheetNav'))&&
    ['ArrowLeft','ArrowRight'].includes(event.key)&&!event.target.matches('input')){
    event.preventDefault()
    const dir=event.key==='ArrowLeft'?'prev':'next'
    activate('flip:'+dir)
    if(nav)document.querySelector('[data-key="sheet:'+view.tab+'"]').focus({preventScroll:true})
    return
  }
  if(nav&&['ArrowLeft','ArrowRight','End','Home'].includes(event.key)){
    const buttons=[...nav.querySelectorAll('button:not(:disabled)')]
    const i=buttons.indexOf(event.target)+(event.key==='ArrowRight'?1:-1)
    buttons[event.key==='Home'?0:event.key==='End'?buttons.length-1:(i+buttons.length)%buttons.length].focus()
    event.preventDefault()
  }
})
// 横向划过人物区才翻页。列表竖滚、浏览器缩放和独立观画页各自处理。
let swipe=null, blockClick=false
book.addEventListener('pointerdown',e=>{
  blockClick=false
  if(e.target.closest('.packTools,.entourage')){swipe=null;return}
  if(e.target.closest('.conditionBar')){swipe=null;statusStrip.start(e);return}
  swipe=e.isPrimary&&e.button===0&&e.target.closest('.leaf')?
    {x:e.clientX,y:e.clientY,id:e.pointerId,tiles:!!e.target.closest('.packTiles')}:null
})
book.addEventListener('dragstart',e=>{if(swipe)e.preventDefault()})
// 明确的横划由人物页处理，避免浏览器惯性滚动接管紧接着的点按。
book.addEventListener('touchmove',e=>{
  if(!swipe||e.touches.length!==1||!e.cancelable)return
  const t=e.touches[0],dx=Math.abs(t.clientX-swipe.x)
  if(dx>12&&dx>Math.abs(t.clientY-swipe.y)*1.65)e.preventDefault()
},{passive:false})
window.addEventListener('pointermove',statusStrip.move)
window.addEventListener('pointercancel',e=>{swipe=null;statusStrip.end(e)})
window.addEventListener('pointerup',e=>{
  if(statusStrip.end(e)){blockClick=true;return}
  if(!swipe||swipe.id!==e.pointerId)return
  const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y,tiles=swipe.tiles
  swipe=null
  if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.65){
    blockClick=true
    // 让浏览器在原节点派发完 touchend 再换页，避免吞掉下一次轻触。
    const turn=()=>{
      const dir=dx<0?'next':'prev'
      if(tiles)book.querySelector('[data-key="packPage:'+dir+'"]:not(:disabled)')?.click()
      else activate('flip:'+dir)
    }
    if(e.pointerType==='touch')requestAnimationFrame(turn)
    else turn()
  }
})
book.addEventListener('click',e=>{
  if(blockClick&&e.detail){blockClick=false;e.preventDefault();e.stopPropagation()}
},true)
$('.skip').addEventListener('click',event=>{
  event.preventDefault();book.focus()
})
addEventListener('hashchange',()=>{
  if(inspector.active()){reflect();return}
  view=restore()
  draw()
})
RemakeTheme.onChange(dark=>{
  view.night=dark
  draw(document.activeElement?.dataset.key==='night'?'night':'',dark?'夜间':'日间')
})
illustrations.ready.then(()=>draw())
