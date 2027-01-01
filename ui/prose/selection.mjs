// 11 与 28 共用只读查验和清单。勾选状态只属于这份回执，写入草稿必须显式确认。
import {展示清单,物品图鉴,TreasureCSS,GoodsCSS} from './library.mjs'
import {搜刮意向} from '../../lib/inventory/loot.mjs'
import {可用展示} from '../../lib/inventory/assets.mjs'
import {装备类型} from '../../lib/combat/items.mjs'
import {node} from './common.mjs'
import {selectionCSS} from './selection-style.mjs'

const fmt=n=>n.toLocaleString('zh-CN')
const controllers=new WeakMap()
const drafts=new WeakMap()
export const offerSelector='.remake-event[data-event=market],.remake-event[data-event=spoils]'
export function refreshOffers(root,recent,save){
  const hosts=root.querySelectorAll?.(offerSelector)
  if(!hosts?.length)return
  const listings=save?可用展示(save,recent):new Map()
  const active=new Set(recent.filter(p=>p.type==='loot'))
  const loc=save?.地点
  const place=loc&&JSON.stringify([loc.世界,loc.节点,loc.具体地点])
  for(const host of hosts){
    const card=host.shadowRoot?.querySelector('.selection')
    controllers.get(card)?.update((panel,row)=>{
      if(panel.type==='loot'){
        if(panel.只读||row.锁定)return row.锁定||'不可拾取'
        if(!save||!active.has(panel))return '仅供回看'
        if(panel.地点!==place)return '已离开战场'
        if(save.战况||save.在途)return '暂不可取'
        return row.数量-(save.展示已取?.[row.ref]??0)
      }
      const live=listings.get(row.ref)
      if(!live)return '仅供回看'
      if(live.报价!==row.报价||live.意图!==row.意图)return '展示已更新'
      return live.剩余
    })
  }
}
export function selectionState(root){
  return controllers.get(root.querySelector('.selection'))?.state()
}
export function restoreSelection(root,state){
  if(state)controllers.get(root.querySelector('.selection'))?.restore(state)
}

// 原句整行保留时才能替换或撤回。玩家改过、自己写过相同标记时不覆盖。
export const hasDraft=panel=>!!drafts.get(panel)?.length
export function write(panel,lines,notice){
  const box=document.querySelector('#send_textarea')
  if(!box||box.disabled||box.readOnly){notice.textContent='当前输入栏不可用';return}
  const prior=[...(drafts.get(panel)||[])]
  const before=box.value.split('\n')
  const kept=before.filter(line=>{
    const i=prior.indexOf(line)
    if(i<0)return true
    prior.splice(i,1)
    return false
  })
  const text=kept.join('\n')
  if(lines.some(({marker})=>text.includes(marker))){
    notice.textContent='输入栏已有相同标记，请先核对原文'
    return
  }
  const next=lines.map(l=>l.text)
  const value=[text,...next].filter(Boolean).join('\n')
  drafts.set(panel,next)
  if(value!==box.value){
    box.value=value
    box.dispatchEvent(new Event('input',{bubbles:true}))
    notice.textContent=next.length?'意向已填入，尚未发送':'已撤回原句'
  }else notice.textContent=next.length?'意向已在输入栏':'没有可撤回的完整原句'
}

function button(label,fn,cls){
  const b=node('button',cls,label)
  b.type='button'
  b.onclick=fn
  return b
}
function option(label,values){
  const select=node('select')
  select.setAttribute('aria-label',label)
  for(const value of ['',...new Set(values.filter(Boolean))]){
    const opt=node('option','',value||label)
    opt.value=value
    select.append(opt)
  }
  select.hidden=select.length<3
  return select
}
function describe(row,i,loot){
  const def=loot?row.素材||{名称:row.名称,类型:row.类别,大境界:row.境界,品质:row.品质,描述:row.说明}:row.定义
  const equipment=loot?row.类别==='装备':装备类型.includes(def.类型)
  const kind=loot?(row.类别==='尸体'?'遗骸':row.类别):equipment?'装备':def.形式||def.类型
  const keywords=[def.名称,row.称呼,row.持有者,def.类型,def.器型名,def.子类,def.描述,row.说明,物品图鉴.text(def.效果||'')].filter(Boolean).join(' ')
  return {row,index:i+1,def,kind,keywords,info:{装备:equipment},max:0,lock:'仅供回看'}
}
function offer(panel){
  const loot=panel.type==='loot'
  const rows=loot?panel.条目:panel.data.条目
  if(!rows?.length)return
  const items=rows.map((r,i)=>describe(r,i,loot))
  const solo=!loot&&items.length===1
  const cart=new Map()
  const holder=node('section','selection'+(loot?' spoils':solo?' solo':''))
  const title=node('header')
  title.append(node('h2','',loot?'战场遗留':panel.data.标题),node('span','',loot?panel.位置:items.length+' 项'))
  const filters=node('div','filters')
  const kinds=option('全部类别',items.map(t=>t.kind))
  const owners=option('全部原主',items.map(t=>t.row.称呼))
  const grades=option('全部品阶',items.map(t=>t.def.品质))
  const order=option('原序',loot?['品阶','完整度','原主']:['品阶','单价升序','单价降序'])
  const search=node('input')
  search.type='search'
  search.name='receipt-search'
  search.autocomplete='off'
  search.placeholder=loot?'搜名称、原主或说明…':'搜名称或效果…'
  search.setAttribute('aria-label',search.placeholder)
  filters.append(kinds,owners,grades,order,search)
  filters.hidden=!loot&&items.length<=4
  const body=node('div','shelves'),stack=node('div','stack'),grid=node('div','grid'),detail=node('div','inspect')
  const pager=node('div','pager'),position=node('span')
  const prev=button('上一页',()=>turn(-1)),next=button('下一页',()=>turn(1))
  pager.append(prev,position,next)
  stack.append(grid,pager)
  if(!solo)body.append(stack)
  body.append(detail)
  const controls=node('div','actions'),review=node('details','review')
  const summary=node('summary'),picks=node('div')
  review.append(summary,picks)
  const status=node('div','message')
  status.setAttribute('role','status')
  const confirm=button('确定写入输入栏',commit,'confirm')
  const undo=button('撤回意向',()=>{write(panel,[],status);paintTotal()})
  const clear=button('清空',()=>{cart.clear();paint()})
  const pageAll=button('本页全选',()=>choose(visible))
  const all=button('全选匹配',()=>choose(filtered))
  const invert=button('反选',()=>choose(filtered,true))
  if(!solo)controls.append(pageAll,all,invert,clear)
  controls.append(undo,confirm)
  holder.append(title,filters,body,review,controls,status)
  const size=loot?30:12
  let at=0,filtered=[],visible=[],current=solo?items[0]:null
  const inputs=[kinds,owners,grades,order,search]
  for(const control of inputs)control.oninput=()=>{at=0;current=null;paint()}

  function choose(group,reverse=false){
    for(const t of group){
      if(t.lock)continue
      if(reverse&&cart.has(t.row.ref))cart.delete(t.row.ref)
      else cart.set(t.row.ref,t.max)
    }
    paint()
  }
  function turn(by){
    at+=by
    current=null
    paint()
    grid.querySelector('button')?.focus({preventScroll:true})
  }
  function show(t,focus=false){
    current=t
    for(const b of grid.querySelectorAll('[data-slot]'))b.setAttribute('aria-pressed',String(t?.index===Number(b.dataset.slot)))
    detail.hidden=!t
    detail.replaceChildren()
    if(!t)return
    const {row,def,lock,max}=t
    const card=物品图鉴.create(true)
    card.querySelector('.glassHead').remove()
    card.querySelector('.glassBody').removeAttribute('tabindex')
    const historic=loot?row.数量:row.剩余??row.数量
    const note=[row.称呼||row.持有者,row.保留?'已保留':'','当时 × '+fmt(historic),
      row.报价!=null?'报价 '+fmt(row.报价)+' 灵石':'',row.参考价!=null?'参考价 '+fmt(row.参考价)+' 灵石':''].filter(Boolean)
    物品图鉴.draw(card,t,note.join(' · '))
    const foot=card.querySelector('#purchase')
    if(lock)foot.append(node('span','locked',lock))
    else{
      const quantity=node('input')
      quantity.type='number'
      quantity.name='receipt-quantity'
      quantity.autocomplete='off'
      quantity.inputMode='numeric'
      quantity.required=true
      quantity.min='1'
      quantity.max=String(max)
      quantity.value=String(cart.get(row.ref)??(loot?max:1))
      quantity.setAttribute('aria-label',def.名称+'数量')
      if(max>1)foot.append(quantity,node('span','','/ '+fmt(max)))
      else if(historic>1&&row.意图!=='询问')foot.append(node('span','','可选 1'))
      const act=loot?'':row.意图
      const take=button(solo?'填写'+act+'意向':cart.has(row.ref)?'更新数量':act==='询问'?'选入询问':'选入清单',()=>{
        if(!quantity.checkValidity())return quantity.reportValidity()
        const n=quantity.valueAsNumber
        if(!Number.isSafeInteger(n)||n<1||n>t.max)return
        cart.set(row.ref,n)
        if(solo)commit()
        else{paintTotal();take.textContent='更新数量';status.textContent='已选 '+def.名称+' × '+fmt(n)}
      },'confirm')
      foot.append(take)
    }
    if(!solo){
      const nav=node('div','leafNav')
      const idx=filtered.indexOf(t)
      const adjacent=dir=>{
        const i=idx+dir
        if(Math.floor(i/size)!==at){
          at=Math.floor(i/size)
          current=null
          paint()
        }
        show(filtered[i],true)
      }
      const left=button('上一件',()=>adjacent(-1)),right=button('下一件',()=>adjacent(1))
      left.disabled=idx<1
      right.disabled=idx===filtered.length-1
      const back=button('收起',()=>close())
      nav.append(left,back,right)
      detail.append(nav)
    }
    detail.append(card)
    if(focus){
      detail.tabIndex=-1
      detail.focus({preventScroll:true})
      if(detail.offsetTop>stack.offsetTop+stack.offsetHeight-5)detail.scrollIntoView({block:'nearest'})
    }
  }
  function close(){
    const slot=current?.index
    show(null)
    grid.querySelector('[data-slot="'+slot+'"]')?.focus()
  }
  holder.onkeydown=e=>{
    if(e.key==='Escape'&&current&&!solo){close();e.stopPropagation();return}
    if(!e.target.dataset.slot||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return
    const cols=getComputedStyle(grid).gridTemplateColumns.split(' ').length
    const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-cols,ArrowDown:cols}[e.key]
    const list=[...grid.querySelectorAll('[data-slot]')]
    list[list.indexOf(e.target)+step]?.focus()
    e.preventDefault()
  }
  function slot(t){
    const {row,def,index,lock}=t
    const cell=node('div','cell')
    const b=button('',()=>show(t,true),'item')
    b.dataset.slot=index
    b.title=[def.名称,def.大境界,def.品质&&def.品质+'品',row.完整度!=null?'完整度 '+row.完整度+'%':'',def.描述]
      .filter(Boolean).join(' · ')
    b.setAttribute('aria-label','查验'+def.名称)
    const art=node('span','glyph')
    art.innerHTML=RemakeIcons.icon(def,{kind:loot?row.类别:undefined,name:def.名称,size:48})
    b.append(art,node('span','name',def.名称))
    const count=loot?row.数量:row.剩余??row.数量
    const info=[loot?row.称呼:row.意图,'×'+fmt(count),!lock&&t.max<count&&row.意图!=='询问'?'可选 '+fmt(t.max):'',
      row.报价!=null?fmt(row.报价)+' 灵石':''].filter(Boolean)
    b.append(node('small','',info.join(' · ')))
    cell.append(b)
    if(lock)cell.append(node('small','locked',lock))
    else{
      const check=node('input')
      check.type='checkbox'
      check.setAttribute('aria-label','选取'+def.名称)
      check.dataset.choice=String(index)
      check.onchange=()=>{
        if(check.checked)cart.set(row.ref,t.max)
        else cart.delete(row.ref)
        paintTotal()
        if(current===t)show(t)
      }
      const label=node('label')
      label.append(check)
      cell.append(label)
    }
    return cell
  }
  function paint(){
    const terms=search.value.trim().split(/\s+/)
    filtered=items.filter(t=>(!kinds.value||t.kind===kinds.value)&&(!grades.value||t.def.品质===grades.value)&&
      (!owners.value||t.row.称呼===owners.value)&&terms.every(word=>t.keywords.includes(word)))
    switch(order.value){
      case '品阶':filtered.sort((a,b)=>'凡黄玄地天'.indexOf(b.def.品质)-'凡黄玄地天'.indexOf(a.def.品质));break
      case '完整度':filtered.sort((a,b)=>(b.row.完整度??-1)-(a.row.完整度??-1));break
      case '原主':filtered.sort((a,b)=>(a.row.称呼||'').localeCompare(b.row.称呼||'','zh-CN'));break
      case '单价升序':case '单价降序':filtered.sort((a,b)=>a.row.报价==null||b.row.报价==null?
        Number(a.row.报价==null)-Number(b.row.报价==null):(a.row.报价-b.row.报价)*(order.value==='单价升序'?1:-1));break
    }
    const pages=Math.max(1,Math.ceil(filtered.length/size))
    at=Math.min(pages-1,Math.max(0,at))
    visible=filtered.slice(at*size,(at+1)*size)
    if(!solo){
      grid.replaceChildren(...visible.map(slot))
      if(!visible.length)grid.append(node('span','empty','没有匹配的条目'))
      else if(pages>1)for(let i=visible.length;i<size;i++)grid.append(node('span','spacer'))
      position.textContent=(at+1)+' / '+pages+' · '+filtered.length+' 项'
      prev.disabled=!at
      next.disabled=at+1>=pages
      pager.hidden=pages===1
      pageAll.hidden=pages===1
    }
    show(current)
    paintTotal()
  }
  function paintTotal(){
    const ordered=items.filter(t=>cart.has(t.row.ref))
    for(const box of grid.querySelectorAll('[data-choice]'))box.checked=cart.has(items[Number(box.dataset.choice)-1].row.ref)
    let label='已选 '+ordered.length+' 项'
    if(!loot){
      const order=展示清单.order(items,cart)
      if(order.priced)label+=' · 报价合计 '+fmt(order.total)+' 灵石'
      if(order.pending)label+=' · '+order.pending+' 项待询价'
    }else{
      const money=ordered.filter(t=>t.kind==='灵石').reduce((sum,t)=>sum+cart.get(t.row.ref),0)
      if(money)label+=' · 灵石 '+fmt(money)
    }
    review.hidden=solo||!cart.size
    summary.textContent=label
    picks.replaceChildren(...ordered.map(t=>{
      const line=node('div','pick')
      line.append(node('span','',[t.row.称呼||t.row.意图,t.def.名称,'× '+fmt(cart.get(t.row.ref))].join(' · ')),
        button('移除',()=>{cart.delete(t.row.ref);paint()}))
      return line
    }))
    confirm.hidden=solo
    confirm.disabled=!cart.size
    undo.hidden=!drafts.get(panel)?.length
    clear.disabled=!cart.size
    const any=items.some(t=>!t.lock)
    controls.hidden=undo.hidden&&(solo||!any)
    for(const b of [all,invert,pageAll])b.disabled=!filtered.some(t=>!t.lock)
  }
  function commit(){
    if(!cart.size)return
    const selected=items.filter(t=>cart.has(t.row.ref)).map(t=>[t.index,cart.get(t.row.ref)])
    const lines=loot?[{text:搜刮意向(panel,selected),marker:'【搜刮 '+panel.id+' '}]:展示清单.order(items,cart).lines
    write(panel,lines,status)
    paintTotal()
  }
  controllers.set(holder,{
    update(limit){
      let changed=false
      for(const t of items){
        const n=limit(panel,t.row)
        const lock=typeof n==='string'?n:Number.isSafeInteger(n)&&n>0?'':'已取完'
        const max=lock?0:t.row.意图==='询问'?1:n
        if(t.max!==max||t.lock!==lock)changed=true
        t.lock=lock
        t.max=max
        if(cart.get(t.row.ref)>max)cart.delete(t.row.ref)
      }
      if(changed){status.textContent='';paint()}
    },
    state:()=>({inputs:inputs.map(t=>t.value),at,current:current?.index,cart:[...cart]}),
    restore(state){
      inputs.forEach((t,i)=>t.value=state.inputs[i])
      at=state.at
      current=items[state.current-1]
      const chosen=new Map(state.cart)
      for(const t of items){
        const n=chosen.get(t.row.ref)
        if(n>0&&n<=t.max)cart.set(t.row.ref,n)
      }
      paint()
    }
  })
  paint()
  return holder
}

const layout=[[TreasureCSS,GoodsCSS,selectionCSS],offer]
export const selectionLayouts={market:layout,spoils:layout}
