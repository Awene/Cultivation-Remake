// 28 物品展示。试阅情境互相独立，不接入聊天、存档或交割。
(()=>{
  const $=id=>document.getElementById(id)
  const {fmt,esc,text,number,icon,elements,sum,effects}=物品图鉴
  const change=n=>'<b class="'+(n===0?'':n>0?'gain':'loss')+'">'+(n>0?'+':'')+fmt(n)+'</b>'
  const states=new Map()
  const narrow=matchMedia('(max-width:600px)')
  let sample,state,items,active,kind,view,visible,page
  const chosen=it=>state.cart.get(it.row.ref)
  function button(name,action,cls=''){
    const b=document.createElement('button')
    b.type='button'
    b.textContent=name
    b.className=cls
    b.onclick=action
    return b
  }

  // 行囊、详情、同槽对照和清单均传原始定义给五行图鉴。
  function heading(x){
    const art=({素材:'waterfall',丹药:'wind',符箓:'maple',典籍:'moon'})[x.形式||x.类型]||'maple'
    const grade=x.品质?'<em data-quality="'+esc(x.品质)+'">'+esc(x.品质)+'品</em>':''
    const desc=[x.子类||x.形式||x.类型,x.大境界].filter(Boolean).join(' · ')
    return '<div class="packHeading" data-art="'+art+'">'+icon(x,54)+'<div><h3 class="'+
      (x.名称.length>=6?'longName':'')+'">'+esc(x.名称)+'</h3><div class="gearMeta">'+grade+esc(desc)+'</div></div></div>'
  }
  function traits(x,info){
    const lines=effects(x,info)
    if(x.攻击动作)lines.push([text(x.攻击动作),'moves'])
    return '<div class="gearTraits">'+lines.map(([s,cls])=>'<p class="'+cls+'"><span>'+number(s)+'</span></p>').join('')+'</div>'
  }
  function integrity(n,status){
    if(n==null)return ''
    return '<div class="gearIntegrity '+(n<80?'injured':'')+'">完整度 <b>'+fmt(n)+'%</b><i><b style="width:'+
      Number(n)+'%"></b></i><em>'+esc(status)+'</em></div>'
  }
  function compare(item,worn){
    const {def:x,info,row}=item,y=worn.定义
    const a=info.实际精华,b=worn.实际精华
    const head=(label,def,n,status)=>'<div><h3>'+esc(label)+'</h3>'+heading(def)+integrity(n,status)+'</div>'
    const tr=(k,u,v)=>'<tr><th scope="row">'+k+'</th><td>'+fmt(u)+'</td><td>'+fmt(v)+'</td><td>'+change(v-u)+'</td></tr>'
    $('pair').innerHTML='<div class="twins">'+head('身上 · '+worn.部位,y,y.完整度,worn.状态)+
      head('所看装备',x,row.完整度,info.状态)+'</div>'+
      '<table><caption>按完整度折算的五行精华</caption><thead><tr><th>五行</th><th>身上</th><th>所看</th><th>差额</th></tr></thead><tbody>'+
      elements.map(k=>tr('<i class="element" data-kind="'+k+'">'+k+'</i>',b[k],a[k])).join('')+
      '</tbody><tfoot>'+tr('合计',sum(b),sum(a))+'</tfoot></table>'+
      '<div class="twins effects"><div><h3>'+esc(y.名称)+'</h3>'+traits(y,worn)+'</div><div><h3>'+esc(x.名称)+'</h3>'+traits(x,info)+'</div></div>'
    $('compare').showModal()
    $('pair').scrollTop=0
  }
  function stockNote({row,stock,lock}){
    const label=sample.history?'当时 '+row.剩余+' 件':row.数量===row.剩余?'共 '+row.剩余+' 件':'展示时剩 '+row.剩余+' 件'
    const now=lock||(sample.history||row.剩余!==stock.剩余?'现余 '+stock.剩余+' 件':'')
    return [row.持有者&&'持有者 '+row.持有者,label,now,stock.保留?'已保留':row.保留?'曾保留':''].filter(Boolean).join(' · ')
  }
  function priceTag({row}){
    const {报价:q,参考价:r}=row
    if(row.意图!=='购买'&&q==null){
      return r==null?'':'<div class="treasurePrice"><span>参考价 <b>'+fmt(r)+'</b> 灵石</span></div>'
    }
    const price=q!=null?'单价 <b>'+fmt(q)+'</b> 灵石':'价格待议'
    const diff=q==null||r==null?'':q===r?' · 持平':' · '+(q<r?'低 ':'高 ')+fmt(Math.abs(q-r))
    return '<div class="treasurePrice"><span>'+price+'</span>'+
      (r!=null?'<span>参考价 '+fmt(r)+' 灵石'+diff+'</span>':'')+'</div>'
  }
  function setCount(item,n){
    if(n<0||n>item.max||item.lock)return
    if(!n)removeFromCart(item.row.ref)
    else {
      state.backup=null
      state.cart.set(item.row.ref,n)
    }
    update()
  }
  function detail(item){
    const {def:x,info,row,max,lock}=item
    const dialog=$('dialog')
    const origin=物品图鉴.draw(dialog,item,stockNote(item))
    if(info.装备){
      const peers=sample.worn.filter(v=>v.定义.类型===x.类型)
      for(const worn of peers){
        const b=button(peers.length===1?'对照':'对照'+worn.部位,()=>compare(item,worn),'contrast')
        b.setAttribute('aria-label','对照'+worn.部位+'的'+worn.定义.名称)
        b.setAttribute('aria-haspopup','dialog')
        origin.append(b)
      }
      if(!peers.length)origin.append('未佩戴同类装备')
    }
    const footer=$('purchase')
    footer.innerHTML=priceTag(item)
    if(lock){
      footer.append(lock+'，仅供回看。')
      return
    }
    const picked=view.solo?chosen(item)||0:view.direct?0:chosen(item)||0
    let qty=picked||1
    const apply=button('',()=>{
      if(!view.solo)dialog.close()
      if(view.direct){
        state.cart=new Map([[row.ref,qty]])
        write(false)
        return
      }
      setCount(item,qty===picked?0:qty)
      if(document.activeElement===document.body){
        const entry=Array.from($('shelf').children).find(el=>el.item===item)
        entry?.querySelector('.offer').focus({preventScroll:true})
      }
    },'takeTreasure')
    const subtotal=document.createElement('span')
    subtotal.className='subtotal'
    const sync=()=>{
      const removing=!view.direct&&qty===picked
      apply.textContent=view.direct?row.意图:removing?'移除':picked?'更新':'加入'
      apply.classList.toggle('remove',removing)
      subtotal.textContent=row.意图==='购买'&&row.报价!=null?'小计 '+fmt(qty*row.报价)+' 灵石':row.意图+' '+qty+' 份'
    }
    if(max>1){
      const group=document.createElement('div')
      group.className='quantity'
      group.append(stepper(item,qty,n=>{qty=n;sync()}),subtotal)
      footer.append(group)
    }
    footer.append(apply)
    sync()
  }

  function stepper(item,n,set){
    const {max,def}=item
    const wrap=document.createElement('div')
    wrap.className='stepper'
    const field=document.createElement('input')
    field.type='number'
    field.inputMode='numeric'
    field.name='quantity'
    field.autocomplete='off'
    field.min=1
    field.max=max
    field.setAttribute('aria-label',def.名称+'数量')
    const minus=button('−',()=>commit(n-1)),plus=button('＋',()=>commit(n+1))
    minus.setAttribute('aria-label','减少'+def.名称)
    plus.setAttribute('aria-label','增加'+def.名称)
    function draw(){
      field.value=n
      minus.disabled=n===1
      plus.disabled=n===max
    }
    function commit(value){
      const next=Math.max(1,Math.min(max,Math.trunc(value)||1))
      const changed=n!==next
      n=next
      draw()
      if(changed)set(n)
    }
    field.onchange=()=>commit(field.valueAsNumber)
    field.onfocus=()=>field.select()
    field.onkeydown=e=>{if(e.key==='Enter')field.blur()}
    draw()
    wrap.append(minus,field,plus)
    return wrap
  }
  function tilePrice({row,lock}){
    if(lock)return lock
    if(row.意图!=='购买')return row.意图==='询问'?'可询问':'可拾取'
    return row.报价==null?'待议价':fmt(row.报价)
  }
  function link(expanded=false){
    const q=new URLSearchParams({case:sample.id})
    if(kind!=='全部')q.set('kind',kind)
    if(view.large){
      for(const key of ['search','rankFilter','element','sort'])if($(key).value)q.set(key,$(key).value)
      if($('within').checked)q.set('budget','1')
      if(page>1)q.set('page',page)
    }
    if(expanded){
      q.set('item',items.indexOf(active)+1)
      q.set('view','detail')
    }
    history.replaceState(null,'','#'+q)
  }
  function inspect(item){
    active=item
    link(true)
    detail(item)
    const dialog=$('dialog')
    dialog.showModal()
    dialog.scrollTop=0
    dialog.querySelector('.glassBody').scrollTop=0
  }
  function mark(){
    for(const entry of $('shelf').children){
      const {item}=entry,n=chosen(item)||0
      const b=entry.querySelector('.offer'),add=entry.querySelector('.addKit')
      b.setAttribute('aria-label',[item.def.名称,stockNote(item),tilePrice(item)+(item.row.意图==='购买'&&item.row.报价!=null&&!item.lock?' 灵石':''),
        n?'已选 '+n+' 份':'','查看详情'].filter(Boolean).join('，'))
      entry.classList.toggle('selected',n>0)
      if(!add)continue
      const toggle=item.row.意图!=='购买'||item.max===1
      const filled=n===item.max
      add.setAttribute('aria-label',n&&toggle?'移除'+item.def.名称:filled?'已选满，查看'+item.def.名称:'添入'+item.def.名称)
      if(toggle)add.setAttribute('aria-pressed',String(n>0))
      add.innerHTML='<span>'+(filled||toggle&&n?'✓':'＋')+'</span>'+(n?'<small>已选 '+n+'</small>':'')
    }
    $('take').hidden=view.mode!=='拾取'||view.solo||!visible.length
    $('takePage').textContent=visible.every(t=>chosen(t)===t.max)?'取消全选':view.large?'全选本页':'全选'
  }
  function entryFor(item){
    const {row,def,lock,info}=item
    const entry=document.createElement('div')
    entry.className='pickRow'
    entry.item=item
    const b=button('',()=>inspect(item),'offer')
    b.setAttribute('aria-haspopup','dialog')
    const amount=row.剩余>1?'<small>'+fmt(row.剩余)+'</small>':row.完整度!=null&&row.完整度<100?'<i class="packWear">'+row.完整度+'%</i>':''
    const meta=[def.品质&&def.品质+'品',def.大境界].filter(Boolean)
    const type=def.子类||def.形式||def.类型
    const caption=esc(meta.join(' · '))+'<span class="subtype">'+(meta.length?' · ':'')+esc(type)+'</span>'
    const hint=info.词条?.map(([name])=>name).join('、')||
      (def.类型==='素材'?'可提炼 · '+item.element+'精华为主':def.效果?text(def.效果):def.描述)
    const price=(view.mode==='购买'||view.mode==='混合'||lock)?
      '<span class="cost '+(lock?'locked':row.意图==='购买'?'':'free')+'">'+esc(tilePrice(item))+'</span>':''
    b.innerHTML='<span class="itemTile">'+icon(def,55)+amount+'</span><span class="offerName"><b>'+esc(def.名称)+'</b><small>'+caption+'</small></span>'+
      price+(hint?'<span class="kitEffect">'+esc(hint)+'</span>':'')
    entry.append(b)
    if(!lock&&!view.direct)entry.append(button('',()=>{
      const n=chosen(item)||0
      if(row.意图!=='购买'||item.max===1)setCount(item,n?0:item.max)
      else if(n===item.max)inspect(item)
      else setCount(item,n+1)
    },'addKit'))
    return entry
  }
  function shelf(){
    const {list,matches}=展示清单.filter(items,{kind,rank:$('rankFilter').value,element:$('element').value,
      search:$('search').value,sort:$('sort').value,budget:$('within').checked?sample.funds:null})
    const size=展示清单.pageSize(view,narrow.matches),pages=Math.ceil(list.length/size)
    page=Math.max(1,Math.min(page,pages))
    const from=(page-1)*size
    visible=list.slice(from,from+size)
    $('shelf').replaceChildren(...visible.map(entryFor))
    $('empty').hidden=!!visible.length
    for(const b of $('kinds').children){
      const k=b.dataset.kind
      b.setAttribute('aria-pressed',String(k===kind))
      b.querySelector('small').textContent=k==='全部'?matches.length:matches.filter(t=>t.kind===k).length
    }
    $('pages').hidden=!view.large||!visible.length
    $('range').textContent=(from+1)+' – '+(from+visible.length)+' / '+list.length+' 项'
    $('page').replaceChildren(...Array.from({length:pages},(_,i)=>new Option((i+1)+' / '+pages,i+1)))
    $('page').value=page
    $('prev').disabled=page===1
    $('next').disabled=page>=pages
    mark()
  }
  function go(n=1,scroll=false){
    page=n
    shelf()
    link()
    if(scroll){
      const anchor=$('kinds').hidden?$('tools'):$('kinds')
      anchor.scrollIntoView({block:'start'})
      $('shelf').querySelector('.offer')?.focus({preventScroll:true})
    }
  }
  function reset(){
    kind='全部'
    $('search').value=$('rankFilter').value=$('element').value=$('sort').value=''
    $('within').checked=false
    go()
    $('search').focus({preventScroll:true})
  }
  function filters(q){
    const kinds=['全部',...new Set(items.map(t=>t.kind))]
    $('kinds').hidden=kinds.length<=2||items.length<5
    kind=!$('kinds').hidden&&kinds.includes(q.get('kind'))?q.get('kind'):'全部'
    $('kinds').replaceChildren(...kinds.map(k=>{
      const b=button(k,()=>{kind=k;go()})
      b.dataset.kind=k
      b.append(document.createElement('small'))
      return b
    }))
    $('tools').hidden=!view.large
    $('afford').hidden=view.mode!=='购买'
    $('within').checked=view.large&&view.mode==='购买'&&q.get('budget')==='1'
    $('sort').options.length=2
    if(view.mode==='购买')$('sort').append(new Option('单价从低到高','asc'),new Option('单价从高到低','desc'))
    $('search').value=view.large?q.get('search')||'':''
    for(const id of ['rankFilter','element','sort']){
      $(id).value=view.large&&Array.from($(id).options).some(o=>o.value===q.get(id))?q.get(id):''
    }
    page=Math.max(1,Number.parseInt(q.get('page'),10)||1)
  }
  function removeFromCart(ref){
    state.backup=new Map(state.cart)
    if(ref)state.cart.delete(ref)
    else state.cart.clear()
  }
  function updateSummary(){
    mark()
    $('undo').hidden=!state.written.length
    if(view.direct)return []
    const {lines,priced,pending,total}=展示清单.order(items,state.cart)
    $('restore').hidden=!state.backup
    $('orderTitle').hidden=!lines.length
    $('count').textContent=lines.length+' 项'
    $('write').disabled=!lines.length
    $('write').textContent=state.written.length?'更新':view.mode==='混合'?'确认':view.mode
    const summary=[]
    if(priced)summary.push('购买小计 <b>'+fmt(total)+'</b> 灵石')
    if(pending)summary.push(pending+' 项待议价')
    if(priced&&sample.funds!=null){
      const diff=sample.funds-total
      if(!pending||diff<0)summary.push('<span class="'+(diff<0?'loss':'')+'">'+(diff<0?'还差 ':'预计余 ')+fmt(Math.abs(diff))+' 灵石</span>')
    }
    if(view.mode==='拾取'){
      summary.push(lines.length?'拾取 '+lines.length+' 项，共 '+fmt(lines.reduce((n,line)=>n+line.n,0))+' 件':'点物品看详情，勾选后一起填写。')
    }else if(!lines.length)summary.push(items.some(t=>!t.lock)?'点物名看详情，点「＋」添入清单。':'本次展示仅供回看。')
    else if(!priced&&!pending)summary.push('共选 '+lines.length+' 项，确认后填入意向。')
    if(lines.length>12)summary.push('超过 12 项，实际交割需分批')
    $('summary').innerHTML=summary.map(s=>'<span>'+s+'</span>').join('')
    return lines
  }
  function update(){
    const lines=updateSummary()
    $('lines').replaceChildren(...lines.map(({item,n,price})=>{
      const {def,row,max}=item,entry=document.createElement('div')
      entry.className='line'
      const name=button('',()=>{
        if(kind!=='全部'&&kind!==item.kind){kind='全部';shelf()}
        inspect(item)
      },'inCart')
      name.setAttribute('aria-haspopup','dialog')
      name.innerHTML=icon(def,33)+'<span>'+esc(def.名称)+'</span>'
      const remove=button('移除',()=>{
        removeFromCart(row.ref)
        update()
        $('restore').focus({preventScroll:true})
      },'delete')
      remove.setAttribute('aria-label','移除'+def.名称)
      const cost=document.createElement('span')
      cost.textContent=view.mode==='拾取'?'可取 '+max+' 件':price!=null?fmt(price)+' 灵石':row.意图==='购买'?'待议价':row.意图
      cost.className='linePrice'
      const count=max>1?stepper(item,n,q=>{
        state.backup=null
        state.cart.set(row.ref,q)
        if(price!=null)cost.textContent=fmt(row.报价*q)+' 灵石'
        updateSummary()
      }):document.createElement('span')
      if(max<=1&&row.意图!=='询问')count.textContent='× 1'
      entry.append(name,count,cost,remove)
      return entry
    }))
  }
  function write(undo){
    const lines=undo?[]:展示清单.order(items,state.cart).lines
    const {value,written,skipped}=展示清单.revise($('draft').value,state.written,lines)
    $('draft').value=value
    $('draft').dispatchEvent(new Event('input',{bubbles:true}))
    state.written=written
    $('notice').textContent=skipped?'已保留输入栏中同一物品的原话，请核对数量。':
      undo?'已撤回未改写的意向。':'已填入 '+written.length+' 项意向，尚未发送。'
    update()
    $('draft').focus()
    $('draft').setSelectionRange(value.length,value.length)
  }
  // 用途和件数切换仅属于试阅页。正式布局一律由回执的意图及条目数决定。
  const examples={
    展示:['npc','view3','view12','view100'],
    售卖:['buy','sale3','sale12','sale100'],
    拾取:['pick','find','find12','find100'],
    其他:['owner','mixed','shop','ask','old']
  }
  function examplesFor(group){
    for(const b of $('modes').children)b.setAttribute('aria-pressed',String(b.textContent===group))
    $('cases').replaceChildren(...examples[group].map(id=>{
      const scene=展示样例.find(s=>s.id===id)
      const b=button(group==='其他'?scene.label:scene.stock.length+' 件',()=>{location.hash='case='+id})
      b.dataset.id=id
      b.setAttribute('aria-pressed',String(id===sample.id))
      return b
    }))
  }
  function mountCard(){
    const root=物品图鉴.create(view.solo)
    $('glass').replaceChildren(root)
    if(view.solo){
      root.querySelector('.glassHead').remove()
      root.querySelector('.glassBody').removeAttribute('tabindex')
      detail(items[0])
    }else{
      bindDialog(root)
      root.onclose=()=>{
        if(root.isConnected&&!root.open&&new URLSearchParams(location.hash.slice(1)).has('view'))link()
      }
    }
  }
  function open(){
    const q=new URLSearchParams(location.hash.slice(1))
    const id=q.get('case')
    const next=展示样例.find(s=>s.id===id)||展示样例.find(s=>s.id==='npc')
    for(const d of document.querySelectorAll('dialog[open]'))d.close()
    if(state)state.draft=$('draft').value
    sample=next
    if(!states.has(sample))states.set(sample,{cart:new Map(),written:[],draft:''})
    state=states.get(sample)
    items=展示清单.goods(sample)
    view=展示清单.layout(items)
    for(const t of items){
      const {def:x,info,row}=t
      t.element=RemakeIcons.ref(x).element
      t.keywords=[x.名称,x.描述,x.类型,x.形式,x.子类,x.大境界,x.品质,t.element,row.持有者,
        ...effects(x,info).flat(),...(info.词条||[]).flat(),...Object.values(x.攻击动作??{})].filter(Boolean).join(' ')
    }
    active=items[Number(q.get('item'))-1]||items[0]
    $('draft').value=state.draft
    $('draft').placeholder=({询问:'这件东西有什么来历……',购买:'我想先问问掌柜……',拾取:'我俯身拾起……'})[view.mode]||'写下你的打算……'
    $('notice').textContent=''
    examplesFor(Object.keys(examples).find(k=>examples[k].includes(sample.id)))
    $('batches').hidden=sample.panels.length===1
    $('batches').textContent='百件试阅 · 合看 '+sample.panels.length+' 批，每批最多 12 项'
    $('counter').dataset.art=sample.art
    $('counter').dataset.mode=view.mode
    $('counter').classList.toggle('solo',view.solo)
    $('counter').classList.toggle('large',view.large)
    $('counter').classList.toggle('few',items.length>=2&&items.length<=4)
    $('counter').classList.toggle('gallery',view.mode==='询问'&&items.length>4)
    $('counter').setAttribute('aria-labelledby',view.solo?'itemName':'scene')
    $('scene').textContent=sample.panels[0].data.标题
    const sales=items.some(t=>t.row.意图==='购买')
    $('hint').textContent=sample.history?'当时的陈列 · 仅保留项仍可选':items.length+' 项 · '+
      (sales?'单价以灵石计':view.mode==='拾取'?'勾选想拾取的物品':'点物品查看详情')
    $('funds').hidden=!sales
    $('funds').innerHTML=RemakeIcons.icon(null,{kind:'灵石',type:'灵石',size:25})+'随身灵石 <b>'+fmt(sample.funds)+'</b>'
    $('order').hidden=view.direct
    $('orderTitle').querySelector('h3').textContent=({购买:'购买清单',拾取:'拾取清单'})[view.mode]||'所选清单'
    filters(q)
    mountCard()
    visible=[]
    if(view.solo){
      $('shelf').replaceChildren()
      for(const key of ['pages','empty','take'])$(key).hidden=true
    }else shelf()
    update()
    if(!view.solo&&q.get('view')==='detail')inspect(active)
  }
  for(const [label,ids] of Object.entries(examples)){
    $('modes').append(button(label,()=>{
      const index=[1,3,12,100].indexOf(items.length)
      location.hash='case='+ids[label==='其他'||index<0?0:index]
    }))
  }
  for(const k of '天地玄黄凡')$('rankFilter').append(new Option(k+'品',k))
  for(const k of elements)$('element').append(new Option(k+'行',k))
  for(const key of ['rankFilter','element','sort','within'])$(key).onchange=()=>go()
  $('search').oninput=()=>go()
  $('again').onclick=$('reset').onclick=reset
  $('prev').onclick=()=>go(page-1,true)
  $('next').onclick=()=>go(page+1,true)
  $('page').onchange=()=>go(Number($('page').value),true)
  $('takePage').onclick=()=>{
    const full=visible.every(t=>chosen(t)===t.max)
    state.backup=full?new Map(state.cart):null
    for(const t of visible){
      if(full)state.cart.delete(t.row.ref)
      else if(!t.lock)state.cart.set(t.row.ref,t.max)
    }
    update()
  }
  $('clear').onclick=()=>{
    removeFromCart()
    update()
    $('restore').focus({preventScroll:true})
  }
  $('restore').onclick=()=>{
    state.cart=state.backup
    state.backup=null
    update()
    $('clear').focus({preventScroll:true})
  }
  $('write').onclick=()=>write(false)
  $('undo').onclick=()=>write(true)
  $('draft').oninput=()=>{$('notice').textContent=''}
  document.querySelector('.skip').onclick=e=>{
    e.preventDefault()
    $('counter').focus()
    $('counter').scrollIntoView({block:'start'})
  }
  function bindDialog(d){
    d.querySelector('.close').onclick=()=>d.close()
    d.addEventListener('click',e=>{
      if(e.target!==d)return
      const box=d.getBoundingClientRect()
      if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)d.close()
    })
  }
  bindDialog($('compare'))
  $('compare').onclose=()=>{if(!$('compare').open)$('pair').replaceChildren()}
  $('theme').onclick=()=>RemakeTheme.toggle()
  RemakeTheme.subscribe(dark=>{
    $('htmlColor').content=dark?'#141f32':'#edf0f6'
    $('glass').dataset.theme=dark?'dark':'light'
    document.documentElement.dataset.theme=dark?'night':'day'
    $('theme').textContent=dark?'日读':'夜读'
  })
  window.addEventListener('hashchange',open)
  narrow.addEventListener('change',()=>{
    if(!view.large)return
    const first=(page-1)*展示清单.pageSize(view,!narrow.matches)
    page=Math.floor(first/展示清单.pageSize(view,narrow.matches))+1
    shelf()
    link($('dialog').open)
  })
  open()
})()
