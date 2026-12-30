// 三个情境只切换本地示例。网址记录当前试阅位置，秘闻每次打开页面时均重新遮墨。
const scenes={walk:'雪谷巡山',fight:'交锋中',old:'回看旧楼'}
const base={
  unitPage:1,damaged:false,bodyBack:false,books:false,crowd:false,design:0,within:'',battle:'',archive:'',
  scene:'walk', demo:false, trial:'', local:false, fold:false, night:false, person:'su', group:'主角', roster:'',
  newsKind:'全部',newsId:'',newsQuery:'',
  page:1, q:'', world:'', tab:'详情', note:'', filter:'全部', find:'', order:'默认', ally:-1, slot:0, goods:0, move:0, kind:'', craft:'御物', portrait:false, secret:false
}
const valid=(key,choices,alt)=>choices.includes(key)?key:alt
const $=s=>document.querySelector(s)
const book=$('#scroll')
const battlePreview=document.body.hasAttribute('data-battle-preview')
function restore(){
  const params=new URLSearchParams(location.hash.slice(1))
  const get=k=>params.get(k)
  const v={...base}
  if(battlePreview)return {...v,scene:'fight',world:'战况',battle:battleView.exampleId(get('battle')),night:RemakeTheme.dark}
  v.trial=valid(get('trial'),['1','2','3','4','5'],'')
  v.scene=valid(get('scene'),Object.keys(scenes),'walk')
  v.night=RemakeTheme.dark
  for(const k of ['local','fold','portrait'])v[k]=get(k)==='1'
  if(v.scene!=='old')v.local=false
  v.demo=v.scene==='walk'&&get('demo')==='1'
  v.books=v.demo&&get('books')==='1'
  v.crowd=v.demo&&get('crowd')==='1'
  if(v.demo)v.archive=valid(get('archive'),['opening','added'],'')
  v.design=Number.isSafeInteger(+get('design'))&&+get('design')>0?+get('design'):0
  v.world=valid(get('world'),Object.keys(worldPages),'')
  Object.assign(v,newsView.restore(params))
  v.roster=valid(get('roster'),Object.keys(collections).slice(1),'')
  v.group=valid(get('group'),Object.keys(collections),'主角')
  const cast=valley.sample(v.scene,v.local,v.demo,v.crowd)
  const actor=cast.find(p=>p.id===get('person'))??cast[0]
  v.person=actor.id
  v.tab=valid(get('tab'),sheetsFor(actor.id),base.tab)
  if(actor.id==='su')v.group='主角'
  else if(!collections[v.group](actor))v.group=actor.present?'在场':'众生录'
  v.move=valid(Number(get('move')),actor.moves?.map((_,i)=>i)||[],0)
  if(actor.moves?.some(m=>m[0]===get('kind')))v.kind=get('kind')
  const bag=actor.id!=='su'?actor.bag||[]:v.demo?valley.bag.concat(valley.extraGoods):valley.bag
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
  if(params.has('ally'))v.ally=valid(Number(get('ally')),(actor.id==='su'?escortCatalog:actor.entourage||[]).map((_,i)=>i),-1)
  v.unitPage=Number.isSafeInteger(+get('unitPage'))&&+get('unitPage')>0?+get('unitPage'):1
  v.damaged=get('damaged')==='1'
  v.slot=valid(Number(get('slot')),Object.keys(valley.equipment).map(Number),0)
  v.page=Number.isSafeInteger(+get('page'))?+get('page')||1:1
  v.q=(get('q')||'').slice(0,80)
  if(actor.id!=='su')v.within=(get('within')||'').slice(0,80)
  v.note=v.world==='消息'||v.world==='舆图'?'':get('note')||''
  v.bodyBack=v.tab==='详情'&&!v.world&&!!actor.body&&get('bodyBack')==='1'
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
  if(view.archive){
    $('#examples').innerHTML=button('archive:opening','雪谷开局',isOn(view.archive==='opening'))+
      button('archive:added','模拟补录',isOn(view.archive==='added'))+button('scene:walk','退出对照')
    return
  }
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
  if(battlePreview){
    book.innerHTML=battleView.toolbar()+region(list)
    if(focusKey==='night')book.querySelector('[data-key="night"]').focus({preventScroll:true})
    reflect()
    return
  }
  mast()
  book.innerHTML=landscape(list)+(view.fold?'':worldMenu()+(view.world?region(list):character(list)))
  worldAtlas.mount(list[0])
  statusStrip.mount()
  study.mount()
  if(view.world==='制造')study.batch(book,0)
  if(view.roster===view.group&&!view.fold)book.querySelector('.personEntry[aria-pressed=true]')?.scrollIntoView({block:'nearest',container:'nearest'})
  outfit.mount()
  escort.mount(list.find(p=>p.id===view.person))
  if(focusKey){
    const el=[...document.querySelectorAll('[data-key]')].find(b=>b.dataset.key===focusKey&&!b.disabled)
    el?.focus({preventScroll:true})
  }
  $('#notice').classList.remove('showNotice')
  $('#notice').textContent=notice
  if(view.portrait&&!view.fold&&!view.world&&!view.roster&&['详情','背景'].includes(view.tab)&&!view.note&&publicFace(list.find(p=>p.id===view.person))){
    gallery.show(list.find(p=>p.id===view.person))
  }else{view.portrait=false;gallery.hide()}
  reflect()
}
// 沿用酒馆 fillManagementCommand 的追加规则。独立试阅没有酒馆输入框，草稿留在卷下。
function fillActionDraft(command,previous=''){
  let input=$('#send_textarea')
  if(!input && window.parent!==window){
    try{input=window.parent.document.querySelector('#send_textarea')}catch{/* 跨域时只用本页草稿 */}
  }
  if(!input||input.disabled||input.readOnly){
    $('#trialComposer').hidden=false
    $('#draftNote').textContent='试阅草稿，可编辑后复制到酒馆。'
    input=$('#trialInput')
  }
  const lines=input.value.split(/\r?\n/)
  const index=previous?lines.lastIndexOf(previous):-1
  if(index>=0&&lines[index]!==command){
    lines[index]=command
    input.value=lines.join('\n')
    input.dispatchEvent(new Event('input',{bubbles:true}))
  }else if(!lines.some(line=>line.trim()===command)){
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
  const within=group?(view.roster?view.q:view.within):''
  return {...view,trial:'',person:id,world:'',roster:'',q:'',within,page:1,unitPage:1,damaged:false,group:id==='su'?'主角':group||(p.present?'在场':'众生录'),
    tab:'详情',ally:-1,slot:0,move:0,kind:'',goods:0,craft:base.craft,filter:'全部',find:'',order:'默认',portrait:false,note:'',secret:false,bodyBack:false}
}
function closeRoster(){
  view.roster='';view.q='';view.page=1
}
const lastCraft={战斗类:'御物',生产类:'炼丹'}
function activate(key){
  const [action,arg]=key.split(':')
  let target=key,notice='',direction=0
  switch(action){
    case 'archive':
      view={...pickPerson('han','在场'),tab:'背景',within:'',archive:arg,fold:false}
      notice=arg==='added'?'韩映雪，模拟补录':'韩映雪，雪谷开局'
      break
    case 'scene':

      battleView.reset()
      view={...base,scene:arg,world:arg==='fight'?'战况':'',night:view.night}
      notice='试阅'+scenes[arg];break
    case 'night': RemakeTheme.toggle();return
    case 'fold': view.fold=!view.fold;break
    case 'live':case 'local':
      view.local=action==='local';view.secret=false;view.trial=''
      if(view.person!=='su'){
        view.note='';view.bodyBack=false;view.move=0;view.kind='';view.goods=0;view.slot=0
        view.ally=-1;view.unitPage=1;view.damaged=false
      }
      if(view.group==='在场'&&!valley.cast(view.scene,view.local).find(p=>p.id===view.person)?.present)view.group='众生录'
      notice=historical()?'本楼，申时末':'最新，酉时';break
    case 'world':
      view.world=view.world===arg?'':arg
      view.design=0
      view.note='';view.secret=false;view.bodyBack=false;closeRoster();break
    case 'battleUnit':case 'battleReply':case 'battleFill':battleView.activate(action,arg);return
    case 'newsKind':case 'newsPick':case 'newsPage':case 'newsAction':case 'newsClear':newsView.activate(action,arg);return
    case 'back':
      target='world:'+view.world
      view.world='';view.note='';break
    case 'group':
      if(arg==='主角'){view={...pickPerson('su'),tab:valid(view.tab,sheets,base.tab)};break}
      view.roster=view.roster===arg?'':arg
      view.q='';view.page=1
      if(view.roster===view.group){
        view.q=view.within
        const i=matches(valley.cast(view.scene,view.local)).findIndex(p=>p.id===view.person)
        if(i>=0)view.page=1+Math.floor(i/rosterSize)
      }
      break
    case 'closeRoster':
      target='group:'+view.roster;closeRoster();break
    case 'page':{
      const last=Math.ceil(matches(valley.cast(view.scene,view.local)).length/rosterSize)
      view.page=Math.max(1,Math.min(last,view.page+(arg==='prev'?-1:1)))
      if(view.page===last)target='page:prev'
      if(view.page===1)target='page:next'
      notice='第 '+view.page+' 页';break
    }
    case 'choose':case 'visit':
      view={...pickPerson(arg,view.roster),tab:action==='choose'?view.tab:'详情'}
      target='group:'+view.group
      notice='正在查看'+valley.cast(view.scene,view.local).find(p=>p.id===arg).name;break
    case 'watch':{
      if(historical()||view.person==='su')return
      const p=register.current(view.person)?.data
      if(!p)return
      const star=!p.star
      const result=register.save(p.id,{...p,star})
      if(!star&&view.group==='关注'){
        view.group=p.present?'在场':'众生录'
        view.within=''
      }
      notice=(star?'已特别关注':'已取消特别关注')+p.name+'。'+result
      break
    }
    case 'spares':
      view.tab='行囊';view.filter='装备';view.order='默认';view.find='';view.goods=0;view.note='';target='filter:装备';break
    case 'work':view.craft=arg;view.design=0;break
    case 'selectRecipe':view.design=Number(arg);break
    case 'batchUp':case 'batchDown':study.batch(book,action==='batchUp'?1:-1);return
    case 'makeRecipe':{
      if(view.world!=='制造')return
      const command=study.recipeCommand(valley.cast(view.scene,view.local)[0],view.design,book)
      if(command)fillActionDraft(command)
      return
    }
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
    case 'bodyBack':case 'bodyFront':flipBody(action==='bodyBack');return
    case 'allMoves':view.kind='';view.move=0;break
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
    case 'ally':escort.select(+arg);break
    case 'allyPage':{
      const step=book.querySelector('.allyPager [data-key="'+key+'"]:enabled')
      if(!step)return
      escort.select(Number(step.dataset.index))
      target='ally:'+view.ally
      break
    }
    case 'allyZoom':escort.zoom(valley.cast(view.scene,view.local).find(p=>p.id===view.person));return
    case 'allyRepair':escort.repair(valley.cast(view.scene,view.local).find(p=>p.id===view.person),Number(arg));return
    case 'damaged':view.damaged=!view.damaged;view.unitPage=1;break
    case 'unitStep':{
      const count=$('#unitJump').options.length
      view.unitPage+=arg==='prev'?-1:1
      if(view.unitPage===count)target='unitStep:prev'
      if(view.unitPage===1)target='unitStep:next'
      break
    }
    case 'allyShow':inspector.open('随行',view.person,key,arg);return
    case 'allyOrder':notice=escort.dispatch(valley.cast(view.scene,view.local).find(p=>p.id===view.person));break
    case 'goods':view.goods=+arg;break
    case 'flip':case 'sheet':{
      const group=view.person!=='su'&&action==='flip'?readingGroup(valley.cast(view.scene,view.local)):[]
      if(group.length>1){
        direction=arg==='prev'?-1:1
        const i=group.findIndex(p=>p.id===view.person)
        const next=group[(i+direction+group.length)%group.length]
        view={...pickPerson(next.id,view.group),tab:view.tab}
        notice='正在查看'+next.name
        break
      }
      const tabs=sheetsFor(view.person)
      direction=action==='flip'?(arg==='prev'?-1:1):Math.sign(tabs.indexOf(arg)-tabs.indexOf(view.tab))
      view.tab=action==='flip'?adjacentSheet(arg):valid(arg,tabs,base.tab)
      view.note='';view.secret=false;view.bodyBack=false;closeRoster();notice='人物资料，'+view.tab;break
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
    case 'equip':view.slot=+arg;view.note='';notice=valley.cast(view.scene,view.local).find(p=>p.id===view.person).gear[view.slot][1]||'空槽';break
    case 'note':view.note=view.note===arg?'':arg;break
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
  else if(event.target.closest('.gearStats.canTurn')&&window.getSelection().isCollapsed)flipCard(true)
  else if(event.target.closest('.turned .faceBack')&&window.getSelection().isCollapsed){
    if(event.target.closest('.bodyCard'))flipBody(false)
    else flipCard(false)
  }
})
book.addEventListener('change',event=>{
  if(battlePreview&&event.target.id==='battleExample'){
    view.battle=battleView.exampleId(event.target.value)
    battleView.reset()
    draw()
    $('#battleExample').focus({preventScroll:true})
    return
  }
  if(battleView.change(event.target))return
  if(event.target.id==='rosterJump'){
    view.page=Math.trunc(Number(event.target.value))||1
    draw()
    $('#rosterJump')?.focus({preventScroll:true})
    return
  }
  if(event.target.id!=='unitJump')return
  view.unitPage=Number(event.target.value)
  draw('unitJump')
})
book.addEventListener('input',event=>{
  if(event.target.id==='newsSearch'){newsView.search(event.target.value);return}
  if(event.target.id==='packSearch'){
    view.find=event.target.value;view.goods=0;pack.update();return
  }
  if(event.target.type!=='search'||!view.roster||!$('#results'))return
  view.q=event.target.value;view.page=1
  const list=valley.cast(view.scene,view.local)
  $('#results').innerHTML=rosterResults(list)
  $('#notice').textContent='找到 '+matches(list).length+' 人'
  reflect()
})
document.addEventListener('keydown',event=>{
  if(battlePreview||event.defaultPrevented||document.querySelector('dialog[open]'))return
  if(event.target.matches('textarea,select,#packSearch,#newsSearch')||gallery.active()||inspector.active()||event.isComposing||event.altKey||event.ctrlKey||event.metaKey)return
  if(event.target.id==='rosterJump'&&event.key==='Enter'){event.preventDefault();event.target.blur();return}
  if(view.roster&&!view.fold&&!view.world&&['PageUp','PageDown'].includes(event.key)){
    event.preventDefault()
    activate(event.key==='PageUp'?'page:prev':'page:next')
    return
  }
  if(statusStrip.navigate(event))return
  if(event.key==='Escape'){
    if(statusStrip.hide(true)||dismissReadings())return
    if(view.fold)return
    if(view.roster){
      if(event.target.type==='search'&&view.q)return
      activate('closeRoster')
    }else if(view.secret)activate('secret')
    else if(view.bodyBack&&(event.target.closest('.bodyCard')||view.note!=='history'))activate('bodyFront')
    else if(view.note==='history')activate('history')
    else if(view.note)activate('note:'+view.note)
    else if(view.world)activate('back')
    else if(view.tab!=='详情')activate('sheet:详情')
    else if(view.person!=='su')activate('group:'+view.group)
    else activate('fold')
  }
  const nav=event.target.closest('nav')
  if(nav?.classList.contains('entourage')&&['PageUp','PageDown'].includes(event.key)){
    event.preventDefault()
    activate(event.key==='PageUp'?'allyPage:prev':'allyPage:next')
    return
  }
  if(!view.world&&!view.roster&&!view.fold&&(!nav||nav.classList.contains('sheetNav'))&&
    ['ArrowLeft','ArrowRight'].includes(event.key)&&!event.target.matches('input')){
    event.preventDefault()
    const dir=event.key==='ArrowLeft'?'prev':'next'
    if(nav){
      activate('sheet:'+adjacentSheet(dir))
    }else activate('flip:'+dir)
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
  if(e.target.closest('.packTools,.allyPager,.unitTools')){swipe=null;return}
  if(e.target.closest('.conditionBar')){swipe=null;statusStrip.start(e);return}
  swipe=e.isPrimary&&e.button===0&&e.target.closest('.leaf')?
    {x:e.clientX,y:e.clientY,id:e.pointerId,tiles:!!e.target.closest('.packTiles'),allies:!!e.target.closest('.entourage'),
      units:!!e.target.closest('.allyUnits')&&!!$('#unitJump')}:null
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
  const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y,{tiles,allies,units}=swipe
  swipe=null
  if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.65){
    blockClick=true
    // 让浏览器在原节点派发完 touchend 再换页，避免吞掉下一次轻触。
    const turn=()=>{
      const dir=dx<0?'next':'prev'
      if(allies)activate('allyPage:'+dir)
      else if(units)book.querySelector('[data-key="unitStep:'+dir+'"]:enabled')?.click()
      else if(tiles)book.querySelector('[data-key="packPage:'+dir+'"]:not(:disabled)')?.click()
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
