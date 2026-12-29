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
  const loot=c.panel.loot
  cache=null
  $('inventory').replaceChildren()
  $('examine').replaceChildren()
  $('loot').hidden=!loot?.条目?.length
  if($('loot').hidden)return
  const items=loot.条目.map((row,i)=>{
    const data=c.lootImages?.[i]
    const kind=({尸体:'遗骸',物品:'物品'})[row.类别]||row.类别
    const lock=row.锁定||(row.数量<1?'已取走':'')
    const keywords=[row.名称,row.称呼,data?.类型,data?.子类,data?.形式].filter(Boolean).join(' ')
    return {row,data,kind,index:i+1,keywords,lock,disabled:Boolean(loot.只读||lock)}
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
  if(!list.includes(cache.active))cache.active=list[0]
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
// 预览与勾选独立。滑过格子之间的间隙或移到右侧时保留最后一件。
function previewItem(t,tile){
  if(cache.active===t)return
  $('inventory').querySelector('.examined')?.classList.remove('examined')
  tile.classList.add('examined')
  cache.active=t
  examine()
}
function makeTile(t){
  const {row,index,disabled,lock}=t
  const tile=el('div','lootTile')
  tile.dataset.index=index
  const quality=row.品质?row.品质+'品':''
  const label=[row.名称,row.称呼,quality,row.境界,'数量 '+fmt(row.数量),
    row.完整度!=null?'完整度 '+row.完整度+'%':'',lock].filter(Boolean).join('，')
  const b=el('button','pick')
  b.type='button'
  b.setAttribute('aria-label',(disabled?'查看':'勾选')+label)
  b.setAttribute('aria-controls','examine')
  const tags=el('span','itemTags')
  const badge=el('span','quality',quality)
  badge.dataset.grade=row.品质||''
  if(quality)tags.append(badge)
  if(row.境界)tags.append(el('span','realm',row.境界))
  const art=lootIcon(index,48)
  const amount=el('span','amount')
  if(tags.childElementCount)art.append(amount)
  else{
    b.classList.add('stack')
    tags.append(amount)
  }
  b.append(art,tags,el('span','itemName',row.名称))
  if(row.完整度!=null){
    const wear=el('i','wear')
    wear.style.setProperty('--intact',row.完整度+'%')
    wear.classList.toggle('ruined',row.完整度===0)
    b.append(wear)
  }
  // 键盘浏览与鼠标悬停提供同一份详情。
  // 横穿网格去操作右页时，掠过的相邻格不应顶掉详情。
  let timer
  b.onpointerenter=e=>{
    if(e.pointerType==='touch')return
    timer=setTimeout(()=>{
      if(!b.isConnected)return
      if(cache.active!==t&&document.activeElement===$('takeQuantity'))$('takeQuantity').blur()
      previewItem(t,tile)
    },65)
  }
  b.onpointerleave=()=>clearTimeout(timer)
  b.onfocus=()=>{clearTimeout(timer);previewItem(t,tile)}
  b.onkeydown=e=>{
    if(e.key==='ArrowRight'&&$('takeQuantity')){
      e.preventDefault()
      $('takeQuantity').focus()
    }
  }
  b.onclick=()=>{
    cache.active=t
    if(disabled){paintPicks();examine();return}
    if(cache.chosen.has(index))cache.chosen.delete(index)
    else cache.chosen.set(index,row.数量)
    changed(index)
  }
  tile.append(b)
  return tile
}
function examine(){
  const obj=cache.active
  const box=$('examine')
  box.replaceChildren()
  box.scrollTop=0
  if(!obj){
    box.append(el('p','emptyDetail','请选择一件物品查看详情'))
    return
  }
  const {row,data,index,disabled,lock,kind}=obj
  const art=el('div','relic')
  art.append(lootIcon(index,94))
  const info=el('div','relicInfo')
  const type=data?.子类||data?.形式||data?.类型||kind
  const id=el('div','itemType',[row.境界,row.品质&&row.品质+'品',type].filter(Boolean).join(' · '))
  const title=el('h3','',row.名称)
  const by=el('div','from')
  const person=fighters.get(row.称呼)?.person
  if(person)by.append(portrait(person))
  by.append(el('span','','原主　'+row.称呼))
  info.append(title,id,by)
  if(row.完整度!=null){
    const cond=el('div','condition','完整度 '+row.完整度+'%')
    if(!row.完整度)cond.classList.add('broken')
    info.append(cond)
  }
  box.append(art,info)
  if(row.说明)box.append(el('p','flavor',row.说明))
  if(row.数量>1&&!disabled){
    const count=el('div','takeCount')
    const label=el('label','','取用数量')
    const input=el('input')
    Object.assign(input,{type:'number',name:'takeQuantity',id:'takeQuantity',min:1,max:row.数量,
      value:cache.chosen.get(index)??row.数量,inputMode:'numeric',autocomplete:'off'})
    label.htmlFor=input.id
    const max=el('button','','取满')
    max.type='button'
    const size=el('small','','可取 '+fmt(row.数量))
    const apply=()=>{
      const n=input.valueAsNumber
      if(!Number.isSafeInteger(n)||n<1||n>row.数量){
        size.textContent='请填 1 至 '+fmt(row.数量)+' 的整数'
        input.setAttribute('aria-invalid','true')
        $('confirmLoot').disabled=true
        return
      }
      input.removeAttribute('aria-invalid')
      size.textContent='可取 '+fmt(row.数量)
      cache.chosen.set(index,n)
      paintPicks()
    }
    input.oninput=apply
    input.onchange=()=>{
      if(input.hasAttribute('aria-invalid')){
        input.value=cache.chosen.get(index)??row.数量
        input.removeAttribute('aria-invalid')
        size.textContent='可取 '+fmt(row.数量)
        paintPicks()
      }
    }
    max.onclick=()=>{input.value=row.数量;apply()}
    count.append(label,input,max,size)
    box.append(count)
  }else if(row.数量>1)info.append(el('div','condition','数量 '+fmt(row.数量)))
  if(lock)box.append(el('span','blocked',lock))
  if(!disabled){
    const toggle=el('button','togglePick',cache.chosen.has(index)?'取消勾选':'勾选此物')
    toggle.type='button'
    toggle.id='togglePick'
    toggle.onclick=()=>{
      if(cache.chosen.has(index))cache.chosen.delete(index)
      else cache.chosen.set(index,row.数量)
      changed(index,true)
    }
    box.append(toggle)
  }
}
function paintPicks(){
  const {list,kind,scoped,chosen,active,filtered,items,total}=cache
  for(const button of $('kinds').children){
    const key=button.dataset.kind
    button.setAttribute('aria-pressed',String(key===kind))
    button.firstElementChild.textContent=key==='全部'?scoped.length:key==='已选'?
      chosen.size:scoped.filter(t=>t.kind===key).length
  }
  for(const [i,tile] of [...$('inventory').children].entries()){
    const t=list[i],n=chosen.get(t.index)
    tile.classList.toggle('examined',active===t)
    if(!t.disabled)tile.querySelector('.pick').setAttribute('aria-pressed',String(!!n))
    tile.querySelector('.amount').textContent=t.lock||(t.row.数量>1?'×'+fmt(n??t.row.数量):t.row.完整度===0?'损坏':'')
  }
  if($('togglePick')&&active)$('togglePick').textContent=chosen.has(active.index)?'取消勾选':'勾选此物'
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
  const detail=['装备','物品','遗骸'].map(k=>{
    const n=selected.filter(t=>t.kind===k).length
    return n?k+' '+n+' 项':''
  }).filter(Boolean)
  if(stones)detail.push('灵石 '+fmt(stones)+' 枚')
  $('listNote').textContent=detail.join('　')||'跨页保留勾选，确认后统一填写。'
}
function changed(index,detail=false){
  if(cache.kind==='已选'){
    filterLoot(false)
    save()
    const tile=$('inventory').querySelector('[data-index="'+index+'"] .pick')||$('inventory').querySelector('.pick')
    if(index)(detail&&$('togglePick')||tile||$('kinds').lastChild).focus({preventScroll:true})
  }else{
    paintPicks()
    examine()
    if(detail)$('togglePick')?.focus({preventScroll:true})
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
}
function bindLoot(){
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
