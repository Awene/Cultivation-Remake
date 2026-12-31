// 名册与人物分开显示。换人清空上一人的展开状态，近期列表只记本次试阅的人物编号。
const collections = {
  主角:p=>p.id==='su', 在场:p=>!!p.present, 道侣:p=>p.relation==='道侣',
  关注:p=>!!p.star, 众生录:p=>p.id!=='su'
}
const sheets = ['详情','修行','技艺','装备','行囊','随行']
const npcSheets = [...sheets,'背景']
const sheetsFor = id=>id==='su'?sheets:npcSheets
function adjacentSheet(dir){
  const tabs=sheetsFor(view.person)
  return tabs[(tabs.indexOf(view.tab)+(dir==='prev'?-1:1)+tabs.length)%tabs.length]
}
const recentKey='山河人物志/雪谷/最近查看'
let recent=[]
try {
  const ids=JSON.parse(localStorage.getItem(recentKey))
  if(Array.isArray(ids))recent=ids.filter(id=>typeof id==='string'&&id!=='su').slice(0,4)
} catch { /* 本地文件可在禁用存储时打开。 */ }
function remember(id){
  if(id==='su')return
  recent=[id,...recent.filter(x=>x!==id)].slice(0,4)
  try { localStorage.setItem(recentKey,JSON.stringify(recent)) } catch {}
}
const rosterSize=8
const groupIcon=k=>k==='关注'?'star':k
function personNav(list,p,group){
  const hero=list[0]
  return '<nav aria-label="选择人物" class="personNav">'+Object.keys(collections).map(k=>{
    const current=(view.roster||view.group)===k,main=k==='主角'
    if(current&&!main&&!view.roster){
      const label=k+' · '+p.name+'，'+(group.indexOf(p)+1)+' / '+group.length+'，展开名册'
      return button('group:'+k,ink+icon(groupIcon(k))+'<span>'+p.name+'</span>'+icon('down'),
        isOn(true)+expanded(false)+' title="'+label+'" aria-label="'+label+'"','activeNpc')
    }
    const count=list.filter(collections[k]).length
    const hint=main?hero.name+' · 主角':k+'，'+count+' 人'
    const label=main?'<span>'+hero.name+'</span>':icon(groupIcon(k))+'<span>'+k+'</span><small>'+count+'</small>'
    return button('group:'+k,(current?ink:'')+label,
      isOn(current)+(main?'':expanded(view.roster===k))+' title="'+hint+'" aria-label="'+hint+'"',
      main&&hero.rawName.length>3?'longName':'')
  }).join('')+'</nav>'
}
function matches(list,group=view.roster,query=view.q){
  const q=esc(query.trim())
  return list.filter(p=>collections[group](p)&&(!q||[p.name,p.title,p.rank,p.race,p.relation,p.status,p.importance].some(s=>s?.includes(q))))
}
function readingGroup(list){
  const found=matches(list,view.group,view.within)
  if(found.some(p=>p.id===view.person))return found
  // 校录修改了称呼或身份后，原筛选词可能不再适用。
  view.within=''
  return list.filter(collections[view.group])
}
function favor(p){
  return p.favor==null?'':'<span class="favor" title="好感度 '+p.favor+'">'+icon('道侣')+'<span class="assist">好感度</span>'+p.favor+'</span>'
}
function personEntry(p,large,solo){
  const face=publicFace(p)
  const picture=large&&!face?.crop?imageTag(face||valley.shadow(p),'','rosterArt'+(face?'':' shade')):avatar(p)
  const badge=p.star?'<i class="watchMark" title="已关注">'+icon('star')+'<span class="assist">已关注</span></i>':''
  const title=p.titles[0]||p.race||''
  const shortTitle=large&&!solo?title.replace(/\s*·\s*/g,'·'):title
  const line='<span class="personName"><b>'+p.name+'</b>'+badge+favor(p)+'</span>'
  const rank='<span class="personRank">'+(p.present?'<i>在场</i>':'')+
    [p.relation,p.rank].filter(Boolean).map(x=>'<span>'+x+'</span>').join('')+'</span>'
  const note=solo?'<span class="personStory">'+(p.story||p.publicFacts.共同经历||p.appearance||p.clothes||'')+'</span><span class="enterProfile">查看人物'+icon('right')+'</span>':''
  return button('choose:'+p.id,'<span class="rosterFace">'+picture+'</span><span class="personText">'+
    line+rank+'<span class="personTitle">'+shortTitle+'</span>'+note+'</span>',isOn(view.person===p.id)+' title="'+[p.name,title].filter(Boolean).join(' · ')+'"','personEntry')
}
function rosterResults(list) {
  const found=matches(list),total=Math.ceil(found.length/rosterSize)
  const page=view.page=Math.max(1,Math.min(total,view.page))
  const prev=smallButton('page:prev','prev','上一页',page===1?'disabled':'')
  const next=smallButton('page:next','right','下一页',page===total?'disabled':'')
  const jump=total>5?'<input type="number" id="rosterJump" name="rosterJump" autocomplete="off" min="1" max="'+total+'" value="'+page+'" aria-label="跳至人物页" inputmode="numeric">':page
  const seen=recent.map(id=>found.find(x=>x.id===id)).filter(Boolean)
  const recentLine=seen.length&&view.roster==='众生录'&&!view.q?
    '<div class="recent"><span>最近查看</span>'+seen.map(p=>button('choose:'+p.id,p.name,'title="'+[p.name,p.title].filter(Boolean).join(' · ')+'"')).join('')+'</div>':''
  const large=found.length<=3&&!view.q
  const rows=found.slice((page-1)*rosterSize,page*rosterSize)
  return '<div class="rosterMeta"><span>'+found.length+' 人</span>'+
    (total>1?prev+'<span>'+jump+' / '+total+'</span>'+next:'')+'</div>'+
    (found.length?'<div class="rosterGrid'+(large?' paintings':'')+'" data-count="'+found.length+'">'+
      rows.map(p=>personEntry(p,large,large&&found.length===1)).join('')+'</div>':
      '<p class="empty">'+(view.q?'没有找到相符的人物。':view.roster==='关注'?'还没有关注的人物，可在人物页点亮星标。':'暂无'+view.roster+'人物。')+'</p>')+recentLine
}
function roster(list){
  return '<section class="directory" aria-label="'+view.roster+'名单"><div class="rosterBar"><h3>'+view.roster+'</h3>'+
    '<label class="search">'+icon('search')+'<input type="search" name="name" maxlength="80" autocomplete="off" aria-label="查找人物" placeholder="称呼、门派、境界…" value="'+esc(view.q)+'"></label>'+
    smallButton('closeRoster','close','收起名单')+'</div><div id="results">'+rosterResults(list)+'</div></section>'
}
function sheetNav(){
  return '<nav class="sheetNav" aria-label="人物资料">'+sheetsFor(view.person).map(k=>
    button('sheet:'+k,icon(k==='行囊'?'囊':k)+k,isOn(view.tab===k&&!view.roster))
  ).join('')+'</nav>'
}

const attributes=['悟性','根骨','气感','机敏','神魂']
// 只用当楼公开的身世。NPC 的“所见”属于交游记录，不用它填补人物身世。
function portraitNotes(p){
  const life=p.id==='su'?p.story:p.publicFacts?.身世片段
  const parts=[['身世',life],['形貌',p.appearance],['衣着',p.clothes]].filter(([,text])=>text)
  const title=parts[0]?.[0]||(p.titles.length?'身份':'人物')
  const text=parts.map(([k,v],i)=>(i?'<h4>'+k+'</h4>':'')+'<p>'+v+'</p>').join('')
  const roles=p.titles.length?'<div class="identities">'+(text?'<h4>身份</h4>':'')+'<ul>'+
    p.titles.map(t=>'<li>'+t+'</li>').join('')+'</ul></div>':''
  return {title,content:text+roles||'<p>暂无身世与形貌记录。</p>'}
}
// 人物卡两面共享同一片画幅。翻面时保留原节点，大图由独立按钮打开。
function characterCard(p,battle=false){
  const f=publicFace(p),turned=!battle&&view.note==='history'
  const notes=portraitNotes(p)
  const art=f?.crop?'<span class="paintingWindow" style="'+cropStyle(f.crop.card)+'">'+imageTag(f,p.rawName+'近像','painting custom')+'</span>':
    f?imageTag(f,p.rawName+'近像','painting'):imageTag(valley.shadow(p),p.rawName+'剪影','painting shadowArt')
  const mark=p.race?'<span class="seal">'+p.race+'</span>':''
  const rank=p.rank?icon('level')+p.rank:''
  const [primary,...others]=p.titles
  const count=others.length?'<i aria-label="另有 '+others.length+' 项身份">+'+others.length+'</i>':''
  const byline=primary?'<span class="byline"><span>'+primary.replace(/\s*·\s*/g,'<em>·</em>')+'</span>'+count+'</span>':''
  const flip='aria-label="翻看'+p.name+'的人物卡背面" aria-description="'+[p.race,p.rank,...p.titles].filter(Boolean).join('，')+'" title="翻看'+notes.title+(primary&&notes.title!=='身份'?'与身份':'')+'"'
  const front=button('history',art+
    '<span class="inscription"><span class="nameRow'+(p.rawName.length>5?' longLabel':'')+'"><b>'+p.name+'</b>'+mark+'<span class="rank">'+rank+'</span></span>'+
    byline+'</span>',flip,'likeness')
  const tools=battle?'':(f?smallButton('portrait','zoom','放大查看'+p.name+'立绘','aria-haspopup="dialog"'):'')+
    (historical()?'':smallButton('editArt','pencil','更换'+p.name+'立绘','aria-haspopup="dialog"'))
  const back='<header><h3>'+button('front',notes.title,'aria-label="翻回'+p.name+'的正面"')+'</h3></header>'+
    '<div class="backText" tabindex="0" role="region" aria-label="'+p.name+'的人物卡背面">'+
    (p.id!=='su'&&p.rawName.length>5?'<h4>'+p.name+'</h4>':'')+notes.content+
    (!battle&&p.id==='su'?essenceButton(p):'')+(!battle&&p.secret?'<div class="secret">'+secretContent(p)+'</div>':'')+'</div>'
  return '<div class="portraitCard"><div class="turning'+(turned?' turned':'')+'">'+
    '<div class="faceFront" '+(turned?'inert':'')+'>'+front+'<div class="artTools">'+tools+'</div></div>'+
    '<section class="faceBack" '+(turned?'':'inert')+'>'+back+'</section></div></div>'
}
function secretContent(p){
  const show=view.secret&&p?.secret
  return '<span>人物秘闻</span>'+button('secret',show?'重新遮墨':ink+'揭墨查看',expanded(!!show))+
    (show?'<p>'+p.secret+'</p>':'')
}
function flipCard(back,showRoles=false){
  const card=book.querySelector('.portraitCard .turning,.allyPortrait .turning,.gearCard .turning')
  if(!card)return
  view.note=back?'history':''
  view.secret=false
  const secret=card.querySelector('.secret')
  if(secret)secret.innerHTML=secretContent()
  turnFace(card,back,back?'front':'history',showRoles)
}
function flipBody(back){
  const card=book.querySelector('.bodyCard .turning')
  if(!card)return
  view.bodyBack=back
  turnFace(card,back,back?'bodyFront':'bodyBack')
}
function turnFace(card,back,focusKey,showRoles=false){
  const copy=card.querySelector('.backText')
  const roles=copy.querySelector('.identities')
  copy.scrollTop=showRoles&&roles?roles.offsetTop-copy.offsetTop:0
  card.classList.toggle('turned',back)
  card.querySelector('.faceFront').inert=back
  card.querySelector('.faceBack').inert=!back
  card.querySelector('[data-key="'+focusKey+'"]').focus({preventScroll:true})
  reflect()
}
function details(p){
  const roots=p.root||p.rootGrade||p.body||p.stats?foundations(p):
    '<div class="origins unknownRoots">尚不知其灵根、体质与五维。</div>'
  const footer=statusLine(p)||'<span class="unknownStatus">暂无状态记录</span>'
  return '<article class="characterSheet'+(p.id==='su'?'':' npcSheet')+'" aria-label="'+p.name+'人物概览">'+
    characterCard(p)+vitalPanel(p)+roots+'<div class="footnote">'+footer+'</div></article>'
}
// 阴用弦月、阳用日轮。缺口和文字同步变化，不能单靠图标颜色区分。
function essenceMark(key,value){
  const broken=value===false
  const moon='<path d="M17 4a12 12 0 1 0 11 16A12 12 0 0 1 17 4Z" fill="currentColor" fill-opacity=".12"/>'+
    '<path d="m23 5 1.3 3.7L28 10l-3.7 1.3L23 15l-1.3-3.7L18 10l3.7-1.3Z" fill="currentColor" stroke="none"/>'
  const sun='<path d="M16 1.7v3.6M16 26.7v3.6M1.7 16h3.6M26.7 16h3.6M6 6l2.5 2.5M23.5 23.5 26 26M6 26l2.5-2.5M23.5 8.5 26 6"/>'+
    '<circle cx="16" cy="16" r="8.1" fill="currentColor" fill-opacity=".12"/>'
  const crack=broken?'<path d="m18 6-6 10 7-1-6 11" stroke="var(--paper)" stroke-width="4"/><path d="m18 6-6 10 7-1-6 11"/>':''
  return '<svg aria-hidden="true" class="essenceMark" viewBox="0 0 32 32">'+(key==='元阴'?moon:sun)+crack+'</svg>'
}
function essenceText(value){
  return RemakePrivateProfile.text(value)
}
function essenceButton(p){
  if(!p.essence)return ''
  const keys=['元阴','元阳'].filter(k=>typeof p.essence[k]==='boolean')
  const label=keys.map(k=>k+essenceText(p.essence[k])).join('，')||
    (p.essence.元阴===null&&p.essence.元阳===null?'无性征':'性征未详')
  const marks=keys.map(k=>'<span data-essence="'+k+'">'+essenceMark(k,p.essence[k])+k+essenceText(p.essence[k])+'</span>').join('')
  return button('inspect:性征','<span class="essenceStack">'+(marks||label)+'</span>'+icon('right'),
    'aria-haspopup="dialog" aria-label="'+label+'，查看性器信息" title="查看性征详情"','essenceButton')
}
function essencePanel(p){
  const status=['元阴','元阳'].map(k=>{
    const v=p.essence[k]
    return '<div data-essence="'+k+'" class="'+(v==null?'absent':'')+'">'+essenceMark(k,v)+
      '<span>'+k+'<b>'+essenceText(v)+'</b></span></div>'
  }).join('')
  const notes=factRows(p.anatomy.map(([k,v])=>[k,esc(v)]))
  return '<div class="inset essencePanel" tabindex="0"><div class="essencePair">'+status+'</div>'+
    '<h3>私密档案</h3>'+(notes||'<p>暂无可查的私密记录。</p>')+'</div>'
}
function bondLine(p){
  return '<div class="bond"><div class="gradeTools"></div>'+favor(p)+essenceButton(p)+
    '<span class="whereabouts'+(p.present?' here':'')+'">'+icon('pin')+(p.present?'在场':'不在场')+'</span>'+watchMark(p)+'</div>'
}
// 以本楼档案为基准，控件只预览草稿中的独立指令。删掉指令、换人或重绘都从输入框重读。
let gradeListener
function mountImportance(list){
  gradeListener?.abort()
  const tools=book.querySelector('.gradeTools')
  if(!tools)return
  const p=list.find(x=>x.id===view.person)
  const options=historical()?[]:npcSample.orders(p,list)
  if(!options.length){
    const reason=historical()?'本楼只读':'称呼或等级无法确认，暂不能调级'
    tools.innerHTML='<b class="importance" data-level="'+esc(p.importance)+'" title="'+reason+'">'+esc(p.importance)+
      (p.locked?icon('lock')+'<span class="assist">已锁定</span>':'')+'</b>'
    return
  }
  const grades=options.filter(o=>o.target),lock=options.find(o=>o.lock!=null)
  const input=actionDraftInput()
  tools.innerHTML='<label class="importance"><select aria-label="人物重要性">'+
    npcSample.levels.map(level=>'<option>'+level+'</option>').join('')+'</select>'+icon('down')+'</label>'+
    button('gradeLock','','aria-label="锁定人物重要性"','gradeLock')+'<small hidden>待发送</small>'
  const select=tools.querySelector('select'),toggle=tools.querySelector('button'),pending=tools.querySelector('small')
  function sync(){
    const lines=new Set(input.value.split(/\r?\n/).map(s=>s.trim()))
    const targets=grades.filter(o=>lines.has(o.command))
    const changed=lines.has(lock.command)
    const locked=changed?lock.lock:p.locked
    select.value=targets[0]?.target||p.importance
    select.parentElement.dataset.level=select.value
    select.parentElement.classList.toggle('pending',!!targets.length)
    select.title=targets.length?'原为'+p.importance+'，选回此级可撤销调级':'调整人物重要性，发送并结算后生效'
    toggle.innerHTML=icon(locked?'lock':'unlock')
    toggle.setAttribute('aria-pressed',String(locked))
    toggle.classList.toggle('pending',changed)
    toggle.title=(changed?'撤销':'')+(lock.lock?'锁定':'解锁')+(changed?'指令':'等级')+'。锁定只阻止自动升级，仍可手动调级。'
    toggle.setAttribute('aria-description',toggle.title)
    pending.hidden=!changed&&!targets.length
    pending.textContent=targets.length>1?'调级冲突':'待发送'
  }
  function revise(choices,command){
    if(historical()||input!==actionDraftInput())return mountImportance(list)
    revealDraft(input)
    globalThis.RemakeNpcDraft.revise(input,choices,command)
    $('#notice').textContent=command?'已写入草稿，发送并结算后生效。':'已撤销这条指令。'
    showFeedback()
  }
  select.onchange=()=>revise(grades,grades.find(o=>o.target===select.value)?.command)
  toggle.onclick=()=>revise([lock],input.value.split(/\r?\n/).some(line=>line.trim()===lock.command)?'':lock.command)
  gradeListener=new AbortController()
  input.addEventListener('input',sync,{signal:gradeListener.signal})
  sync()
}
function factRows(rows){
  const known=rows.filter(([,v])=>v)
  return known.length?'<dl>'+known.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>':''
}
function background(p){
  const f=p.publicFacts
  const record=factRows([['关系',p.relation],['已知关系',f.已知关系],['关系转折',f.关系转折]])+
    factRows([['行事习惯',f.行事习惯],['眼前所求',f.眼前所求],['近期打算',f.近期打算],['人生心愿',f.人生心愿],['价值取舍',f.价值取舍]])+
    factRows([['所见',p.story],['共同经历',f.共同经历]])
  return '<article class="characterSheet npcSheet biography" aria-label="'+p.name+'的背景">'+characterCard(p)+
    '<div class="npcIntro">'+bondLine(p)+'</div><div class="npcNotes" role="region" tabindex="0" aria-label="已知档案">'+
    (record||'<p class="empty">暂无交游记录。</p>')+'</div></article>'
}
function watchMark(p){
  const reason=historical()?'本楼只读':''
  const label=reason||(p.star?'取消特别关注':'特别关注')+p.name
  return button('watch',icon('star'),isOn(!!p.star)+(reason?' disabled':'')+
    ' title="'+label+'" aria-label="'+label+'"','watch')
}
function knownInfo(p,mode){
  if(mode==='性征'&&p.essence&&(p.id==='su'||view.tab==='背景'))return essencePanel(p)
  return ''
}
// 一个格位对应一件物品或一门功法。复用开局页的品色和纹印。
function stamp(key,grade=''){
  return `<i class="token" aria-hidden="true" data-grade="${grade}">${rimArt}${stamps[key]||icon(key)}</i>`
}
function caption(p,heading,extra=''){
  return `<header class="kitTitle"><h2>${p.name}</h2><span>${heading}</span>${extra}</header>`
}
function choiceBar(keys,value,prefix,label){
  return `<nav class="choices" aria-label="${label}">${keys.map(k=>button(prefix+':'+k,k,isOn(value===k))).join('')}</nav>`
}
function itemInfo(picture,title,summary,desc,extra=''){
  return `<section class="itemInfo" aria-live="polite">
    <div class="itemTitle">${picture}<div><h3>${title}</h3><small>${summary}</small></div></div>
    ${extra}<p>${desc}</p></section>`
}
function emptyKit(p,title,msg){
  return caption(p,title)+'<div class="noKit">'+icon(title==='行囊'?'囊':title)+'<p>'+msg+'</p></div>'
}
function goodsArt([type,name,,,summary,studyData,art]){
  const rank=studyData?.grade??summary?.match(/([凡黄玄地天])品/)?.[1]
  const kind=studyData?.kind==='丹方'?'配方':type==='典籍'?'典籍':type==='装备'?'装备':'物品'
  return RemakeIcons.icon(art,{kind,type:type==='装备'?art.位置:type,name,rank})
}
function pageArrow(dir){
  const left=dir==='prev'
  const next=adjacentSheet(dir)
  return smallButton('flip:'+dir,left?'prev':'right',(left?'上一页':'下一页')+'，'+next)
}
function character(list) {
  const p=list.find(x=>x.id===view.person)??list[0]
  const npc=p.id!=='su',group=npc&&!view.roster?readingGroup(list):null
  const nav=personNav(list,p,group)
  if(view.roster)return nav+'<div class="stage rosterStage">'+roster(list)+'</div>'
  const content={详情:details,修行:study.page,技艺:study.crafts,装备:outfit.page,行囊:pack.page,随行:escort.page,背景:background}[view.tab]
  const body=`<section class="leaf" aria-label="${p.name} · ${view.tab}" data-tab="${view.tab}">${content(p)}</section>`
  const arrows=npc&&group.length>1?smallButton('flip:prev','prev','上一位人物')+smallButton('flip:next','right','下一位人物'):
    pageArrow('prev')+pageArrow('next')
  return nav+'<div class="stage">'+body+arrows+'</div>'+sheetNav()
}
