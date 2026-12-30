// 11 战场遗留。页码和筛选只改变视图，选择始终使用回执中从一开始的序号。
const pageSize=30
const grades=['天','地','玄','黄','凡']
const choicesByCase=new Map()
let cache
function scrollToLoot(focus=false){
  if(!cache)return
  cache.anchor=true
  save()
  requestAnimationFrame(()=>{
    if(focus)$('loot').focus({preventScroll:true})
    $('loot').scrollIntoView({block:'start'})
  })
}
function saveFilters(hash){
  if(!cache)return
  if(cache.anchor)hash.set('panel','loot')
  if(cache.kind!=='全部'&&cache.kind!=='已选')hash.set('kind',cache.kind)
  if(cache.page)hash.set('page',cache.page+1)
  for(const key of ['grade','owner','order','search']){
    const value=$(key).value
    if(value&&!(key==='order'&&value==='grade'))hash.set(key,value)
  }
}
function prepareLoot(q){
  closeLootSheet(false)
  const loot=c.panel.loot
  cache=null
  $('inventory').replaceChildren()
  $('examine').replaceChildren()
  $('loot').hidden=!loot?.条目?.length
  if($('loot').hidden)return
  const items=loot.条目.map((row,i)=>{
    const data=(c.lootDetails??c.lootImages)?.[i]
    const detail=遗留详目(row,data)
    const kind=({尸体:'遗骸',物品:'物品'})[row.类别]||row.类别
    const lock=row.锁定||(row.数量<1?'已取走':'')
    const keywords=[row.名称,row.称呼,data?.类型,data?.子类,data?.形式,...detail.effects.flat()].filter(Boolean).join(' ')
    return {row,data,kind,detail,index:i+1,keywords,lock,disabled:Boolean(loot.只读||lock)}
  })
  if(!choicesByCase.has(c.id))choicesByCase.set(c.id,new Map())
  const chosen=choicesByCase.get(c.id)
  const owners=new Map(items.map(({row})=>[row.原主??'场景遗留',row.称呼]))
  const groups=['全部',...new Set(items.map(t=>t.kind)),...(!loot.只读?['已选']:[])]
  const requested=q.get('kind')
  cache={loot,items,chosen,groups,kind:groups.includes(requested)?requested:'全部',
    page:Math.max(0,Number.parseInt(q.get('page'),10)-1||0),active:null,
    total:items.filter(x=>!x.disabled).length,anchor:false}
  const party=owners.size===1?[...owners.values()][0]:owners.size+' 名原主'
  $('lootHelp').textContent=loot.只读?'点物品查看详情':'点物品查验，勾选取用'
  $('lootMeta').textContent=[loot.位置,party,items.length+' 项',loot.只读?'只读':''].filter(Boolean).join(' · ')
  $('owner').replaceChildren(new Option('全部原主',''),...Array.from(owners,([id,name])=>new Option(name,id)))
  $('owner').hidden=owners.size===1
  $('grade').replaceChildren(new Option('全部品阶',''),...grades.filter(g=>items.some(t=>t.row.品质===g)).map(g=>new Option(g+'品',g)))
  for(const key of ['grade','owner','order']){
    const el=$(key)
    el.value=Array.from(el.options).some(o=>o.value===q.get(key))?q.get(key):el.options[0].value
  }
  $('search').value=q.get('search')||''
  $('basket').hidden=loot.只读
  $('onlyRead').hidden=!loot.只读
  $('kinds').replaceChildren(...groups.map(kind=>{
    const b=el('button')
    b.type='button'
    b.dataset.kind=kind
    b.append(kind,el('small'))
    b.onclick=()=>{
      if(kind==='已选'){
        $('owner').value=$('grade').value=$('search').value=''
      }
      cache.kind=kind
      filterLoot()
    }
    return b
  }))
  filterLoot(false)
}
function filterLoot(reset=true){
  const {items,chosen,kind}=cache
  const name=$('owner').value,rank=$('grade').value,query=$('search').value.trim()
  const scoped=items.filter(({keywords,row})=>
    (!name||name===(row.原主??'场景遗留'))&&(!rank||rank===row.品质)&&keywords.includes(query))
  const mode=$('order').value
  const grade=t=>grades.indexOf(t.row.品质)<0?grades.length:grades.indexOf(t.row.品质)
  const filtered=scoped.filter(t=>kind==='全部'||(kind==='已选'?chosen.has(t.index):kind===t.kind))
  if(mode==='grade')filtered.sort((a,b)=>grade(a)-grade(b)||a.index-b.index)
  if(mode==='price')filtered.sort((a,b)=>(b.detail.price??-1)-(a.detail.price??-1)||a.index-b.index)
  if(mode==='health')filtered.sort((a,b)=>(b.row.完整度??-1)-(a.row.完整度??-1)||a.index-b.index)
  cache.scoped=scoped
  cache.filtered=filtered
  cache.pages=Math.ceil(filtered.length/pageSize)
  cache.page=reset?0:clamp(cache.page,Math.max(0,cache.pages-1))
  if(reset)cache.active=null
  paintLeaf()
  if(reset)save()
}
function paintLeaf(){
  const {loot,page,pages,filtered,kind}=cache
  const start=page*pageSize
  const list=cache.list=filtered.slice(start,start+pageSize)
  if(!list.includes(cache.active)){
    cache.active=list[0]
    cache.pinned=false
  }
  $('inventory').replaceChildren(...list.map(makeTile))
  $('inventory').classList.toggle('paged',pages>1)
  $('inventory').classList.toggle('few',pages===1&&list.length<=12)
  $('emptyList').hidden=!!list.length
  $('emptyList').textContent=kind==='已选'&&!cache.chosen.size?'还未勾选物品。点「全部」继续挑选。':'没有符合条件的物品，试试重置筛选。'
  $('matches').textContent=list.length?'第 '+(start+1)+'–'+(start+list.length)+' 项，共 '+filtered.length+' 项':'共 0 项'
  $('leaves').hidden=pages<2
  $('leaf').replaceChildren(...Array.from({length:pages},(_,i)=>new Option((i+1)+' / '+pages,String(i))))
  $('leaf').value=String(page)
  $('prevLeaf').disabled=page<=0
  $('nextLeaf').disabled=page+1>=pages
  $('inventory').classList.toggle('readOnly',loot.只读)
  paintPicks()
  examine()
}
// 格面查验，勾框选取。滑过只能预览，点按后停在指定物品上。
function compactLoot(){return getComputedStyle($('detailDock')).display==='none'}
function currentTile(){
  return $('inventory').querySelector('.examined .pick')
}
function inspectItem(t,pin=false){
  if(cache.active===t&&cache.pinned===pin)return
  cache.active=t
  cache.pinned=pin
  paintTileState()
  examine()
}
function closeLootSheet(restore=true){
  const sheet=$('lootSheet')
  if(!sheet.open)return
  sheet.close()
  $('detailDock').append($('examine'))
  if(cache.active)examine()
  if(restore)(currentTile()||$('kinds').lastChild).focus()
}
function openItem(t,keyboard){
  const compact=compactLoot()
  inspectItem(t,!compact)
  if(compact){
    const sheet=$('lootSheet')
    sheet.append($('examine'))
    sheet.showModal()
    $('closeSheet').focus({preventScroll:true})
  }else if(keyboard){
    $('lootFacts').focus({preventScroll:true})
  }
}
function stepItem(direction){
  const offset=cache.filtered.indexOf(cache.active)+direction
  const t=cache.filtered[offset]
  if(!t)return
  const page=Math.floor(offset/pageSize)
  if(page!==cache.page){
    cache.active=t
    goLeaf(page)
  }else inspectItem(t)
  if(!$('lootSheet').contains(document.activeElement)||document.activeElement.disabled)$('closeSheet').focus()
}
function moveFocus(event,tile){
  const cols=getComputedStyle($('inventory')).gridTemplateColumns.split(' ').length
  const steps={ArrowRight:1,ArrowLeft:-1,ArrowUp:-cols,ArrowDown:cols}
  if(!(event.key in steps))return
  event.preventDefault()
  const siblings=Array.from($('inventory').children)
  const next=siblings[siblings.indexOf(tile)+steps[event.key]]
  next?.querySelector('.pick').focus()
}
function toggleChoice(t,n=t.row.数量,source='check'){
  if(t.disabled)return
  const previous=cache.chosen.get(t.index)
  if(previous&&(source==='check'||previous===n))cache.chosen.delete(t.index)
  else cache.chosen.set(t.index,n)
  changed(t.index,source)
}
function makeTile(t){
  const {row,index,disabled,lock}=t
  const tile=el('div','lootTile')
  tile.dataset.index=index
  const quality=row.品质?row.品质+'品':''
  const label=[row.名称,row.称呼,quality,row.境界,'数量 '+fmt(row.数量),
    row.完整度!=null?'完整度 '+row.完整度+'%':'',lock].filter(Boolean).join('，')
  const b=el('button','pick packCell')
  b.type='button'
  b.setAttribute('aria-label','查看'+label)
  b.setAttribute('aria-controls','examine')
  b.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight ArrowUp ArrowDown')
  const tags=el('span','itemTags')
  const badge=el('span','quality',quality)
  badge.dataset.grade=row.品质||''
  if(quality)tags.append(badge)
  if(row.境界)tags.append(el('span','realm',row.境界))
  const art=lootIcon(index,56)
  const amount=el('span','amount')
  art.classList.add('itemTile')
  if(row.完整度!=null&&row.完整度<80)amount.classList.add('packWear')
  art.append(amount)
  if(!tags.childElementCount)tags.append(el('span','realm',row.称呼))
  b.append(art,el('b','itemName'+(row.名称.length>=6?' six':''),row.名称),tags)
  let timer
  b.onpointerenter=e=>{
    if(e.pointerType!=='mouse'||compactLoot())return
    timer=setTimeout(()=>{
      if(b.isConnected&&!cache.pinned&&!$('examine').querySelector('input:focus,:focus-visible'))inspectItem(t)
    },170)
  }
  b.onpointerleave=()=>clearTimeout(timer)
  b.onfocus=()=>{
    clearTimeout(timer)
    if(b.matches(':focus-visible')&&cache.active!==t)inspectItem(t)
  }
  b.onclick=e=>openItem(t,e.detail===0)
  tile.append(b)
  if(!disabled){
    const check=el('button','lootCheck')
    check.type='button'
    check.setAttribute('aria-label','勾选'+label)
    check.append(el('i'),el('span','','选取'))
    check.onclick=()=>toggleChoice(t)
    tile.append(check)
  }
  tile.onkeydown=e=>moveFocus(e,tile)
  return tile
}
function paintTileState(){
  const {list,active,chosen}=cache
  for(const [i,tile] of [...$('inventory').children].entries()){
    const t=list[i],n=chosen.get(t.index),viewing=active===t
    tile.classList.toggle('examined',viewing)
    tile.classList.toggle('selected',!!n)
    const face=tile.querySelector('.pick')
    face.setAttribute('aria-current',String(viewing))
    // 方向键遍历，Tab 只停留在正在浏览的一格和它的独立勾选框。
    face.tabIndex=viewing?0:-1
    const check=tile.querySelector('.lootCheck')
    if(check){
      check.tabIndex=face.tabIndex
      check.setAttribute('aria-pressed',String(!!n))
      check.lastChild.textContent=n?'已选':'选取'
    }
    tile.querySelector('.amount').textContent=t.lock||(t.row.数量>1?'×'+fmt(n??t.row.数量):t.row.完整度!=null&&t.row.完整度<80?t.row.完整度+'%':'')
  }
}
// 同「山河人物志」的行囊共用题画、品阶印、完整度、五行与词条排版。
function relicHeading(obj){
  const {row,data,index,kind}=obj
  const head=el('div','relicHead packHeading')
  head.dataset.art=kind==='装备'||data?.形式==='符箓'?'maple':
    kind==='遗骸'||data?.类型==='素材'?'waterfall':data?.形式==='丹药'?'wind':'moon'
  const art=lootIcon(index,64)
  art.classList.add('relic')
  const info=el('div','relicInfo')
  const type=data?.子类||data?.形式||data?.类型||kind
  const meta=el('div','gearMeta')
  if(row.品质){
    const badge=el('em','quality',row.品质+'品')
    badge.dataset.grade=row.品质
    meta.append(badge)
  }
  meta.append([type!==row.名称&&type,row.境界,row.数量>1&&'共 '+fmt(row.数量)+(kind==='灵石'?' 枚':' 件')].filter(Boolean).join(' · '))
  const title=el('h3',row.名称.length>=6?'longName':'',row.名称)
  title.id='lootName'
  info.append(title,meta)
  head.append(art,info)
  return head
}
function ownerLine({row}){
  const by=el('div','from')
  const person=fighters.get(row.称呼)?.person
  if(person)by.append(portrait(person))
  by.append(el('span','',row.原主?'原主　'+row.称呼:'场景遗留'))
  const pin=el('button','pinItem')
  pin.type='button'
  pin.setAttribute('aria-label','固定详情')
  pin.title='固定详情，避免鼠标滑过其他物品时切换'
  const setPin=()=>{
    pin.setAttribute('aria-pressed',String(!!cache.pinned))
    pin.replaceChildren(icon('pin'),cache.pinned?'已固定':'固定')
  }
  pin.onclick=()=>{
    cache.pinned=!cache.pinned
    setPin()
    if(!cache.pinned)currentTile().focus({preventScroll:true})
  }
  setPin()
  by.append(pin)
  return by
}
function gearCondition(n){
  const line=el('div','gearIntegrity'+(n<80?' injured':''))
  const meter=el('i')
  meter.setAttribute('aria-hidden','true')
  const fill=el('b')
  fill.style.width=n+'%'
  meter.append(fill)
  const state=n===100?'完好':n>=80?'轻损':n>=50?'破损':n>=20?'严重破损':n?'濒毁':'损坏'
  line.append('完整度',el('b','',n+'%'),meter,el('em','',state))
  return line
}
function relicFacts(obj){
  const {summary,stats,effects,notes,essence}=obj.detail
  const body=el('div','lootFacts')
  body.id='lootFacts'
  body.tabIndex=0
  body.setAttribute('role','group')
  body.setAttribute('aria-labelledby','lootName')
  if(obj.row.完整度!=null)body.append(gearCondition(obj.row.完整度))
  if(essence.length){
    const group=el('section','gearEssence')
    group.setAttribute('aria-label','五行精华')
    const total=essence.reduce((sum,[,n])=>sum+n,0)
    const full=essence.reduce((sum,[,,n])=>sum+n,0)
    const head=el('h4','essenceHead','五行精华')
    head.append(el('i'),el('small','',fmt(total)+(full>total?' / '+fmt(full):'')))
    const amounts=el('div')
    for(const [name,value,base] of essence){
      const cell=el('span')
      const sign=el('i','element',name)
      sign.dataset.kind=name
      cell.title=name+'　'+fmt(value)+(base>value?' / '+fmt(base):'')
      cell.append(sign,el('b','',fmt(value)))
      amounts.append(cell)
    }
    group.append(head,amounts)
    body.append(group)
  }
  if(effects.length){
    const entries=el('div','affixes gearTraits')
    for(const [k,v] of effects){
      const line=el('p'),desc=el('span')
      const move=k==='近身'||k==='御物'
      if(move)desc.append(el('em','',k+'　'))
      for(const part of v.split(/([+-]?\d+(?:\.\d+)?%?)/)){
        if(part)desc.append(/\d/.test(part)?el('strong','',part):part)
      }
      line.title=k
      line.append(icon('trait'),desc)
      entries.append(line)
    }
    body.append(entries)
  }
  for(const note of notes)body.append(el('p','caution',note))
  if(obj.kind==='灵石'&&obj.row.数量>1&&!obj.disabled){
    const split=el('div','splitPreview')
    split.append(el('span','','拟取'),el('strong'),el('span','','余下'),el('strong'))
    body.append(split)
  }
  if(summary)body.append(el('p','packLore',summary))
  if(!body.childElementCount)body.append(el('p','emptyDetail','当时未记下更多细节。'))
  return body
}
function relicActions(obj){
  const {row,index,disabled,lock}=obj
  const actions=el('div','relicActions packActions')
  const values=el('div','appraisal')
  for(const [label,value] of obj.detail.stats){
    if(label==='完整度')continue
    const pair=el('span')
    pair.append(label+' ',el('b','',value))
    values.append(pair)
  }
  if(values.childElementCount)actions.append(values)
  if(disabled){
    actions.append(el('span','blocked',lock||'当前只能查看，无法拾取。'))
    return actions
  }
  const chosen=cache.chosen.get(index)
  const toggle=el('button','togglePick packApply')
  toggle.type='button'
  toggle.id='togglePick'
  let amount=chosen??row.数量
  const update=()=>{
    const remove=chosen===amount
    toggle.textContent=remove?'取消选取':chosen?'更新数量':'选入清单'
    toggle.classList.toggle('remove',remove)
  }
  if(row.数量>1){
    const count=el('div','takeCount')
    const input=el('input')
    Object.assign(input,{type:'number',name:'takeQuantity',id:'takeQuantity',min:1,max:row.数量,
      value:amount,inputMode:'numeric',autocomplete:'off'})
    const label=el('label','','取用数量')
    label.htmlFor=input.id
    const max=el('button','','取满')
    max.type='button'
    const half=el('button','','取半')
    half.type='button'
    const size=el('small')
    size.id='amountHint'
    size.setAttribute('aria-live','polite')
    input.setAttribute('aria-describedby',size.id)
    // 输入框只是本次查验的草稿。只有点选或更新后才改变清单。
    const validate=()=>{
      const n=input.valueAsNumber
      toggle.disabled=!Number.isSafeInteger(n)||n<1||n>row.数量
      input.setAttribute('aria-invalid',String(toggle.disabled))
      const amounts=$('examine').querySelectorAll('.splitPreview strong')
      if(amounts.length){
        amounts[0].textContent=toggle.disabled?'—':fmt(n)
        amounts[1].textContent=toggle.disabled?'—':fmt(row.数量-n)
      }
      size.textContent=toggle.disabled?'请填 1 至 '+fmt(row.数量)+' 的整数':
        '可取 '+fmt(row.数量)+(chosen?'　已选 '+fmt(chosen):'')
      if(!toggle.disabled){amount=n;update()}
    }
    input.oninput=validate
    input.onkeydown=e=>{
      if(e.key==='Enter'){
        e.preventDefault()
        if(chosen!==amount)toggle.click()
      }
    }
    max.onclick=()=>{input.value=row.数量;validate()}
    half.onclick=()=>{input.value=Math.floor(row.数量/2);validate()}
    count.append(label,input)
    if(row.数量>2)count.append(half)
    count.append(max,size)
    actions.append(count)
    validate()
  }
  update()
  toggle.onclick=()=>toggleChoice(obj,amount,'detail')
  actions.append(toggle)
  return actions
}
function examine(){
  const obj=cache.active
  const box=$('examine')
  if(!obj){
    closeLootSheet()
    box.replaceChildren(el('p','emptyDetail','暂无可查看的物品'))
    return
  }
  const pos=cache.filtered.indexOf(obj)
  $('itemPosition').textContent=(pos+1)+' / '+cache.filtered.length
  $('prevItem').disabled=pos<=0
  $('nextItem').disabled=pos+1===cache.filtered.length
  box.scrollTop=0
  box.replaceChildren(relicHeading(obj),ownerLine(obj),relicFacts(obj))
  box.append(relicActions(obj))
}
function paintPicks(){
  const {list,kind,scoped,chosen,active,filtered,items,total}=cache
  for(const button of $('kinds').children){
    const key=button.dataset.kind
    button.setAttribute('aria-pressed',String(key===kind))
    button.firstElementChild.textContent=key==='全部'?scoped.length:key==='已选'?
      chosen.size:scoped.filter(t=>t.kind===key).length
  }
  paintTileState()
  if(cache.loot.只读)return
  const available=filtered.filter(t=>!t.disabled)
  const page=list.filter(t=>!t.disabled)
  for(const [key,range,title] of [['pageAll',page,'本页'],['takeAll',available,'结果']]){
    $(key).disabled=!range.length
    const every=range.length&&range.every(t=>chosen.has(t.index))
    $(key).textContent=(every?'取消':'全选')+title+' '+range.length
  }
  $('pageAll').hidden=cache.pages<=1
  $('invert').disabled=!available.length
  $('clearPicks').disabled=!chosen.size
  $('confirmLoot').disabled=!chosen.size
  if(drafts.get(c.id)?.line){
    const current=items.filter(t=>chosen.has(t.index)).map(t=>[t.index,chosen.get(t.index)])
    const stale=drafts.get(c.id).line!==previewIntent(cache.loot,current)
    $('notice').textContent=stale?'选择已更改，输入栏保留上次填写的内容。':'已填写，尚未发送。'
  }
  $('picked').textContent='已选 '+chosen.size+' / '+total+' 项'
  const selected=items.filter(t=>chosen.has(t.index))
  const stones=selected.reduce((s,t)=>s+(t.kind==='灵石'?chosen.get(t.index):0),0)
  const priced=selected.filter(t=>t.detail.price!=null)
  const value=priced.reduce((n,t)=>n+t.detail.price*chosen.get(t.index),0)
  const detail=[]
  if(stones)detail.push('灵石 '+fmt(stones)+' 枚')
  if(priced.length)detail.push('估值 '+fmt(value)+' 灵石')
  if(selected.some(t=>t.kind!=='灵石'&&t.detail.price==null))detail.push('部分未估价')
  $('listNote').textContent=detail.join('　')||'跨页保留勾选，确认后统一填写。'
}
function changed(index,source){
  const sheet=$('lootSheet').open
  if(cache.kind==='已选'){
    const pos=cache.filtered.indexOf(cache.active)
    filterLoot(false)
    if(cache.list.length&&index&&!cache.chosen.has(index)){
      const next=cache.filtered[Math.min(pos,cache.filtered.length-1)]
      if(cache.list.includes(next))inspectItem(next)
    }
    save()
    if(index&&!sheet)(currentTile()||$('kinds').lastChild).focus({preventScroll:true})
  }else{
    paintPicks()
    if(cache.active&&(!index||cache.active.index===index)){
      $('examine').querySelector('.relicActions').replaceWith(relicActions(cache.active))
    }
  }
  if(source==='detail'&&cache.active){
    const target=$('togglePick')||(sheet?$('closeSheet'):currentTile())
    target?.focus({preventScroll:true})
  }
}
function bulkPick(range,invert=false){
  const rows=range.filter(t=>!t.disabled)
  const selected=cache.chosen
  const remove=rows.every(t=>selected.has(t.index))
  for(const t of rows){
    if(invert?selected.has(t.index):remove)selected.delete(t.index)
    else if(!selected.has(t.index))selected.set(t.index,t.row.数量)
  }
  changed()
}
function goLeaf(page){
  cache.page=page
  paintLeaf()
  save()
  if(!$('lootSheet').open&&compactLoot())$('inventory').scrollIntoView({block:'start'})
}
function bindLoot(){
  const sheet=$('lootSheet')
  $('prevItem').onclick=()=>stepItem(-1)
  $('nextItem').onclick=()=>stepItem(1)
  $('closeSheet').onclick=()=>closeLootSheet()
  sheet.oncancel=e=>{e.preventDefault();closeLootSheet()}
  sheet.onclick=e=>{
    if(e.target===sheet&&e.clientY<sheet.getBoundingClientRect().top)closeLootSheet()
  }
  $('loot').addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!sheet.open&&($('examine').contains(e.target)||$('inventory').contains(e.target))){
      inspectItem(cache.active,false)
      currentTile()?.focus()
    }
    if(sheet.open&&e.target.tagName!=='INPUT'&&['ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault()
      stepItem(e.key==='ArrowRight'?1:-1)
    }
  })
  new ResizeObserver(()=>{
    if(sheet.open&&!compactLoot())closeLootSheet()
  }).observe($('loot'))
  for(const key of ['owner','grade','order'])$(key).onchange=()=>filterLoot()
  $('search').oninput=()=>filterLoot()
  $('resetScope').onclick=()=>{
    for(const id of ['owner','grade','order'])$(id).selectedIndex=0
    $('search').value=''
    cache.kind='全部'
    filterLoot()
  }
  $('leaf').onchange=()=>goLeaf(Number($('leaf').value))
  $('prevLeaf').onclick=()=>goLeaf(cache.page-1)
  $('nextLeaf').onclick=()=>goLeaf(cache.page+1)
  $('pageAll').onclick=()=>bulkPick(cache.list)
  $('takeAll').onclick=()=>bulkPick(cache.filtered)
  $('invert').onclick=()=>bulkPick(cache.filtered,true)
  $('clearPicks').onclick=()=>{cache.chosen.clear();changed()}
  $('confirmLoot').onclick=()=>{
    const picks=cache.items.filter(t=>!t.disabled&&cache.chosen.has(t.index)).map(t=>[t.index,cache.chosen.get(t.index)])
    if(picks.length)writeDraft(previewIntent(cache.loot,picks))
  }
}
