const collections = {
  主角:p=>p.id==='su', 在场:p=>!!p.present, 道侣:p=>p.partner,
  关注:p=>!!p.star, 众生录:p=>p.id!=='su'
}
const sheets = ['详情','修行','技艺','装备','行囊','随行']
const npcSheets = [...sheets,'背景']
const sheetsFor = id=>id==='su'?sheets:npcSheets
function adjacentSheet(dir){
  const tabs=sheetsFor(view.person)
  return tabs[(tabs.indexOf(view.tab)+(dir==='prev'?-1:1)+tabs.length)%tabs.length]
}
const recentKey='山河人物志/最近查看/'+port.scope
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
// 人物卡两面共享同一片画幅。翻面时保留原节点，大图由独立按钮打开。
function characterCard(p){
  const f=publicFace(p),turned=view.note==='history'
  const looks=[p.appearance,p.clothes].filter(Boolean)
  const role=p.id==='su'?'身世':looks.length?'形貌与衣着':'人物见闻'
  const art=f?.crop?'<span class="paintingWindow" style="'+cropStyle(f.crop.card)+'">'+imageTag(f,p.rawName+'近像','painting custom')+'</span>':
    f?imageTag(f,p.rawName+'近像','painting'):imageTag(valley.shadow(p),p.rawName+'剪影','painting shadowArt')
  const mark=p.race?'<span class="seal">'+p.race+'</span>':''
  const rank=p.rank?icon('level')+p.rank:''
  const [primary,...others]=p.titles
  const count=others.length?'<i aria-label="另有 '+others.length+' 项身份">+'+others.length+'</i>':''
  const byline=primary?'<span class="byline"><span>'+primary.replace(/\s*·\s*/g,'<em>·</em>')+'</span>'+count+'</span>':''
  const roles=others.length||primary?.length>12?'<div class="identities"><h4>身份</h4><ul>'+
    p.titles.map(t=>'<li>'+t+'</li>').join('')+'</ul></div>':''
  const flip='aria-label="翻看'+p.name+'的'+role+'" aria-description="'+[p.race,p.rank,p.title].filter(Boolean).join('，')+'" title="翻看'+role+(roles?'与身份':'')+'"'
  const front=button('history',art+
    '<span class="inscription"><span class="nameRow'+(p.rawName.length>5?' longLabel':'')+'"><b>'+p.name+'</b>'+mark+'<span class="rank">'+rank+'</span></span>'+
    byline+'</span>',flip,'likeness')
  const tools=(f?smallButton('portrait','zoom','放大查看'+p.name+'立绘','aria-haspopup="dialog"'):'')+
    (historical()?'':smallButton('editArt','pencil','更换'+p.name+'立绘','aria-haspopup="dialog"'))
  const story=looks.length?looks.map(s=>'<p>'+s+'</p>').join(''):'<p>'+(p.story||p.title||'目前只知其称呼。')+'</p>'
  const back='<header><h3>'+button('front',role,'aria-label="翻回'+p.name+'的正面"')+'</h3></header>'+
    '<div class="backText" tabindex="0" role="region" aria-label="'+p.name+'的'+role+'">'+
    (p.id!=='su'&&p.rawName.length>5?'<h4>'+p.name+'</h4>':'')+story+roles+(p.secret?'<div class="secret">'+secretContent(p)+'</div>':'')+'</div>'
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
// 本入口只读当前楼层投影。未携带也可查看白羽，不向行囊或状态条补一条记录。
function relicIcon(relic,size){
  const def=relic?{kind:'天地灵宝',name:relic.name}:{kind:'开局选项',name:'不携带'}
  return RemakeIcons.icon(def,{size})
}
function relicStatus(r){
  if(!r)return '未携带'
  if(r.id==='gu')return r.bound?'已结契':'未结契'
  if(r.id==='field')return r.paused?'战时暂停':'战外生效'
  return '常驻'
}
function relicEntry(p){
  const r=p.relic,hint=r?r.name+' · '+relicStatus(r):relicStatus(r)
  return button('inspect:天地灵宝',relicIcon(r,34)+'天地灵宝'+icon('right'),
    'aria-haspopup="dialog" aria-controls="inspect" title="'+hint+'" aria-label="天地灵宝，'+hint+'，查看详情"','relicEntry')
}
function showRelic(dialog,p){
  if(p.id!=='su')return
  const r=p.relic,id=r?.id||'none'
  const detail={
    gu:['本世尚可施蛊一次。','点名在场且在世的一人施蛊，无视境界，必定结契。受蛊人永久听从你的明确命令，仍保有自己的性格和意识。'],
    bound:['本世已用尽，不能再次施蛊。','受蛊人永久听从你的明确命令，仍保有自己的性格和意识。结契后无法改换受蛊人。'],
    furnace:['新制与配方复刻时自动生效。','新制与复刻必成。正常降品后再升一品，最高天品。词条预算增加五成，消耗品产量翻倍。可与普通器具叠加，素材加工与改铸除外。'],
    ring:['隐匿判定必定成功。','战外可在行动中直接描述隐身。旁人仍能看见行动的后果。交战时无法借此隐身或脱离战斗。'],
    field:[r?.paused?'战后自动恢复。':'仅影响战外剧情，交战时暂停。','附近能交流的智慧生物会自然接纳你的干涉，好感与关系数值不变。动物、妖兽和怪物不受影响。'],
    none:['本世未选择天地灵宝。','只携所学与行囊，凭自身入道。']
  }
  const [headline,effect]=detail[r?.bound?'bound':id]
  const note=r?'灵宝随身，不占装备栏，无法穿脱、转交或关闭。':'天地灵宝只在开局时选择。'
  const {portrait,wide}=port.relicArt(id)
  dialog.dataset.mode='天地灵宝'
  dialog.innerHTML='<header><h2 id="panelTitle">天地灵宝</h2>'+smallButton('dismiss','close','关闭详情')+'</header>'+
    '<div class="relicContents" role="region" aria-label="灵宝图文" tabindex="0" data-relic="'+id+'">'+
      '<figure class="relicPlate"><picture>'+(wide?'<source media="(max-width:640px)" width="1672" height="941">':'')+
      '<img width="1122" height="1402" alt="'+(r?r.name+'立绘':'云山间的白羽')+'"></picture></figure>'+
      '<section class="relicText"><div class="relicHeading"><h3>'+(r?.name||'无灵宝')+'</h3>'+
      '<span class="relicStatus'+(r?.bound||r?.paused?' stopped':'')+'">'+relicStatus(r)+'</span></div>'+
      '<p class="relicHeadline">'+headline+'</p><div class="relicDivider" aria-hidden="true"><i></i></div>'+
      '<h4>'+(r?.idea||'自行问道')+'</h4><p class="relicEffect">'+effect+'</p><p class="relicNote">'+note+'</p></section></div>'
  const plate=dialog.querySelector('.relicPlate'),img=plate.querySelector('img')
  // 无开局图包时会收到 1×1 占位图，仍保留共用图鉴和完整文字。
  function fallback(){plate.innerHTML=relicIcon(r,112)}
  img.onerror=fallback
  img.onload=()=>{if(img.naturalWidth<=1)fallback()}
  if(wide)plate.querySelector('source').srcset=wide
  img.src=portrait
  dialog.showModal()
}
function details(p,list){
  const npc=p.id!=='su'
  if(npc&&!p.meters){
    const facts=[['外貌',p.appearance],['着装',p.clothes]].filter(([,v])=>v)
    const roots=p.root||p.body||p.stats?foundations(p):
      '<div class="npcNotes" role="region" aria-label="已知资料" tabindex="0"><dl>'+
      '<div><dt>根基</dt><dd class="unseen">灵根、体质尚不详</dd></div>'+factRows(facts)+'</dl></div>'
    const footer=p.status||p.conditions?.length||p.age?'<div class="footnote">'+(p.age?ring('寿元',...p.age):'')+statusLine(p)+'</div>':''
    return '<article class="characterSheet npcSheet sparse" aria-label="'+p.name+'人物概览">'+characterCard(p)+
      '<div class="npcIntro">'+bondLine(p,list)+'</div>'+roots+footer+'</article>'
  }
  const footer=npc?bondLine(p,list,statusLine(p)):statusLine(p)+relicEntry(p)
  return '<article class="characterSheet'+(npc?' npcSheet':'')+'" aria-label="'+p.name+'人物概览">'+
    characterCard(p)+vitalPanel(p)+foundations(p)+'<div class="footnote">'+footer+'</div></article>'
}
function bondLine(p,list,status=''){
  const level=p.importance+(p.locked?icon('lock')+'<span class="assist">已锁定</span>':'')
  const badge=historical()||!npcSample.orders(p,list).length?'<b class="importance" data-level="'+p.importance+'">'+level+'</b>':
    button('inspect:人物重要性',level+icon('down'),'data-level="'+p.importance+'" aria-haspopup="dialog" title="调整人物重要性"','importance')
  return '<div class="bond">'+badge+
    (p.relation?'<span class="relation" title="'+p.relation+'">'+p.relation+'</span>':'')+favor(p)+
    (status||'<span class="whereabouts'+(p.present?' here':'')+'">'+icon('pin')+(p.present?'在场':'不在场')+'</span>')+watchMark(p)+'</div>'
}
function factRows(rows){
  return rows.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')
}
function background(p,list){
  const rows=Object.entries(p.publicFacts)
  if(p.story)rows.unshift(['所见',p.story])
  if(!rows.length){
    if(p.appearance)rows.push(['外貌',p.appearance])
    if(p.clothes)rows.push(['着装',p.clothes])
  }
  if(p.relation?.length>4)rows.unshift(['关系',p.relation])
  if(!rows.length&&p.title)rows.push(['身份',p.title])
  const record=rows.length?'<dl>'+factRows(rows)+'</dl>':
    '<p class="empty">目前只知其称呼。</p>'
  return '<article class="characterSheet npcSheet biography" aria-label="'+p.name+'的背景">'+characterCard(p)+
    '<div class="npcIntro">'+bondLine(p,list)+'</div><div class="npcNotes" role="region" tabindex="0" aria-label="已知档案">'+record+'</div></article>'
}
function watchMark(p){
  const reason=historical()?'本楼只读':''
  const label=reason||(p.star?'取消特别关注':'特别关注')+p.name
  return button('watch',icon('star'),isOn(!!p.star)+(reason?' disabled':'')+
    ' title="'+label+'" aria-label="'+label+'"','watch')
}
function knownInfo(p,mode){
  if(mode==='人物重要性'&&!historical()){
    const choices=npcSample.orders(p,valley.cast(view.scene,view.local))
    if(!choices.length)return ''
    return '<div class="inset gradeOrders"><h3>'+p.importance+' · '+(p.locked?'已锁定':'未锁定')+'</h3>'+
      '<p>调级后保留已知档案。锁定只阻止自动升级。</p><div>'+
      choices.map(([label],i)=>button('grade:'+i,label)).join('')+'</div></div>'
  }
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
  const content={详情:()=>details(p,list),修行:study.page,技艺:study.crafts,装备:outfit.page,行囊:pack.page,随行:escort.page,背景:()=>background(p,list)}[view.tab]
  const body=`<section class="leaf" aria-label="${p.name} · ${view.tab}" data-tab="${view.tab}">${content(p)}</section>`
  const arrows=npc&&group.length>1?smallButton('flip:prev','prev','上一位人物')+smallButton('flip:next','right','下一位人物'):
    pageArrow('prev')+pageArrow('next')
  return nav+'<div class="stage">'+body+arrows+'</div>'+sheetNav()
}
