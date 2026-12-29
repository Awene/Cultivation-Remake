// 名册与人物分开显示。换人清空上一人的展开状态，近期列表只记本次试阅的人物编号。
const collections = {
  主角:p=>p.id==='su', 在场:p=>!!p.present, 道侣:p=>p.relation==='道侣',
  关注:p=>!!p.star, 众生录:p=>p.id!=='su'
}
const sheets = ['详情','修行','技艺','装备','行囊','随行']
const recentKey='山河人物志/雪谷/最近查看'
let recent=[]
try {
  const ids=JSON.parse(localStorage.getItem(recentKey))
  if(Array.isArray(ids))recent=ids.filter(id=>valley.sample('walk',false,true).some(p=>p.id===id)).slice(0,4)
} catch { /* 本地文件可在禁用存储时打开。 */ }
function remember(id){
  if(id==='su')return
  recent=[id,...recent.filter(x=>x!==id)].slice(0,4)
  try { localStorage.setItem(recentKey,JSON.stringify(recent)) } catch {}
}
function personNav(hero,person){
  return '<nav aria-label="选择人物" class="personNav">'+Object.keys(collections).map(k=>{
    const current=(view.roster||view.group)===k
    const main=k==='主角'
    const chosen=main?hero:current&&k===view.group&&person.id!=='su'?person:null
    const label=chosen?.name||k
    const hint=chosen?label+' · '+k:k
    const arrow=main?'':icon(view.roster===k?'up':'down')
    return button('group:'+k,(current?ink:'')+'<span>'+label+'</span>'+arrow,
      isOn(current)+(main?'':expanded(view.roster===k))+' title="'+hint+'" aria-label="'+hint+'"',
      chosen?.rawName.length>3?'longName':'')
  }).join('')+'</nav>'
}
function matches(list){
  const q=view.q.trim()
  return list.filter(p=>collections[view.roster](p)&&[p.name,p.title,p.rank,p.race,p.relation].some(s=>s?.includes(esc(q))))
}
function rosterResults(list) {
  const found=matches(list)
  const total=Math.ceil(found.length/4)
  const page=view.page=Math.max(1,Math.min(total,view.page))
  const prev=smallButton('page:prev','prev','上一页',page===1?'disabled':'')
  const next=smallButton('page:next','right','下一页',page===total?'disabled':'')
  const seen=recent.map(id=>found.find(x=>x.id===id)).filter(Boolean)
  return (seen.length&&view.roster==='众生录'&&!view.q?
    '<div class="recent"><span>最近查看</span>'+seen.map(p=>button('choose:'+p.id,p.name)).join('')+'</div>':'')+
    (found.length?'<div class="people">'+found.slice((page-1)*4,page*4).map(p=>{
      const meta=[p.rank,p.titles[0]].filter(Boolean).join(' · ')
      return button('choose:'+p.id,avatar(p)+`<span><b>${p.name}</b><small>${meta}</small></span>`+icon('right'),isOn(view.person===p.id))
    }).join('')+'</div>':'<p class="empty">没找到相符的人物。试试姓名、门派或境界。</p>')+
    (total>1?`<div class="pages">${prev}<span>${page} / ${total}</span>${next}</div>`:'')
}
function roster(list){
  return `<section class="directory interior" aria-label="${view.roster}名单"><div class="subhead">
    <h3>${view.roster}</h3><label class="search">${icon('search')}
    <input type="search" name="name" maxlength="80" autocomplete="off" aria-label="查找人物" placeholder="查找人物，如韩映雪…" value="${esc(view.q)}"></label>
    ${smallButton('closeRoster','close','收起名单')}</div>
    <div id="results">${rosterResults(list)}</div></section>`
}
function sheetNav(){
  return '<nav class="sheetNav" aria-label="人物资料">'+sheets.map(k=>
    button('sheet:'+k,icon(k==='行囊'?'囊':k)+k,isOn(view.tab===k&&!view.roster))
  ).join('')+'</nav>'
}

const attributes=['悟性','根骨','气感','机敏','神魂']
// 人物卡两面共享同一片画幅。翻面时保留原节点，大图由独立按钮打开。
function characterCard(p){
  const f=valley.portraits[p.id],turned=view.note==='history'
  const role=p.id==='su'?'身世':p.secret?'相识与秘闻':'相识旧事'
  const art=f?.crop?'<span class="paintingWindow" style="'+cropStyle(f.crop.card)+'">'+imageTag(f,p.rawName+'近像','painting custom')+'</span>':
    f?imageTag(f,p.rawName+'近像','painting'):imageTag(valley.shadow(p),p.rawName+'剪影','painting shadowArt')
  const mark=p.race?'<span class="seal">'+p.race+'</span>':''
  const rank=p.rank?icon('level')+p.rank:'境界未明'
  const [primary,...others]=p.titles
  const count=others.length?'<i aria-label="另有 '+others.length+' 项身份">+'+others.length+'</i>':''
  const byline=primary?'<span class="byline"><span>'+primary.replace(/\s*·\s*/g,'<em>·</em>')+'</span>'+count+'</span>':''
  const roles=others.length||primary?.length>12?'<div class="identities"><h4>身份</h4><ul>'+
    p.titles.map(t=>'<li>'+t+'</li>').join('')+'</ul></div>':''
  const flip='aria-label="翻看'+p.name+'的'+role+'" aria-description="'+[p.race,p.rank,p.title].filter(Boolean).join('，')+'" title="翻看'+role+(roles?'与身份':'')+'"'
  const front=button('history',art+
    '<span class="inscription"><span class="nameRow"><b>'+p.name+'</b>'+mark+'<span class="rank">'+rank+'</span></span>'+
    byline+'</span>',flip,'likeness')
  const tools=(f?smallButton('portrait','zoom','放大查看'+p.name+'立绘','aria-haspopup="dialog"'):'')+
    (historical()?'':smallButton('editArt','pencil','更换'+p.name+'立绘','aria-haspopup="dialog"'))
  const info=p.id!=='su'&&p.meters?facts([['关系',p.relation],['好感度',p.favor??'未知'],['所在',p.present?'在场':'不在场']],'relation'):''
  const back='<header><h3>'+button('front',role,'aria-label="翻回'+p.name+'的正面"')+'</h3></header>'+
    '<div class="backText" tabindex="0" role="region" aria-label="'+p.name+'的'+role+'">'+
    '<p>'+p.story+'</p>'+roles+info+(p.secret?'<div class="secret">'+secretContent(p)+'</div>':'')+'</div>'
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
  const card=book.querySelector('.turning')
  if(!card)return
  view.note=back?'history':''
  view.secret=false
  const secret=card.querySelector('.secret')
  if(secret)secret.innerHTML=secretContent()
  const copy=card.querySelector('.backText')
  const roles=copy.querySelector('.identities')
  copy.scrollTop=showRoles&&roles?roles.offsetTop-copy.offsetTop:0
  card.classList.toggle('turned',back)
  card.querySelector('.faceFront').inert=back
  card.querySelector('.faceBack').inert=!back
  card.querySelector(back?'[data-key="front"]':'[data-key="history"]').focus({preventScroll:true})
  reflect()
}
function details(p){
  const relations=p.id==='su'?'':facts([['关系',p.relation],['好感度',p.favor??'未知'],['所在',p.present?'在场':'不在场']],'relation')
  const footer=p.meters?statusLine(p):relations
  const middle=p.body||p.stats?foundations(p):'<p class="public">'+p.story+'</p>'
  return '<article class="characterSheet'+(p.meters?'':' sparse')+'" aria-label="'+p.name+'人物概览">'+
    characterCard(p)+vitalPanel(p)+middle+'<div class="footnote">'+footer+'</div></article>'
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
  const next=sheets[(sheets.indexOf(view.tab)+(left?-1:1)+sheets.length)%sheets.length]
  return smallButton('flip:'+dir,left?'prev':'right',(left?'上一页':'下一页')+'，'+next)
}
function character(list) {
  const p=list.find(x=>x.id===view.person)??list[0]
  const content={详情:details,修行:study.page,技艺:study.crafts,装备:outfit.page,行囊:pack.page,随行:escort.page}[view.tab]
  const body=view.roster?roster(list):`<section class="leaf" aria-label="${p.name} · ${view.tab}" data-tab="${view.tab}">${content(p)}</section>`
  return personNav(list[0],p)+'<div class="stage">'+body+
    (view.roster?'':pageArrow('prev')+pageArrow('next'))+'</div>'+sheetNav()
}
