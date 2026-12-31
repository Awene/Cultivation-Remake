// 行囊和装备页共用同一人物快照。只把未穿戴的装备实例放入物品格。
const pack=(()=>{
  const root=document.getElementById('scroll')
  const standard=['丹药','符箓','典籍','素材','装备','杂物']
  const unit={'丹药':'份','符箓':'张','典籍':'册'}
  const rarity=x=>x[5]?.grade||x[4]?.match(/([凡黄玄地天])品/)?.[1]||''
  const rank=x=>'凡黄玄地天'.indexOf(rarity(x))
  const grade=x=>rarity(x)?'<em data-quality="'+rarity(x)+'">'+rarity(x)+'品</em>':''
  // 左右分栏可放四排，上下排列给物品说明留出高度。
  function grid(){
    const width=root.clientWidth
    if(width<=620)return {cols:width<=355?4:width<560?5:6,lines:3}
    return {cols:width<=750?4:5,lines:4}
  }
  function size(){
    const {cols,lines}=grid()
    return cols*lines
  }
  function amountLabel(n){
    if(n<10000)return String(n)
    const scale=n>=1e8?1e8:1e4
    const precision=n/scale>=100?1:10
    return Math.floor(n*precision/scale)/precision+(scale===1e8?'亿':'万')
  }
  function inventory(p){
    const rows=p.bag.filter(x=>x[2]>0)
    for(const g of p.spares||[]){
      rows.push(['装备',g.名称,1,g.描述,g.大境界+' · '+g.品质+'品',null,g])
    }
    return rows
  }
  function results(p){
    const q=view.find.trim().toLocaleLowerCase()
    const rows=inventory(p).filter(x=>(view.filter==='全部'||view.filter===x[0])&&
      (!q||[x[1],x[0],x[4],x[5]?.skill,x[6]?.子类,x[6]?.器型名,x[6]?.位置,x[6]?.五行].some(s=>String(s??'').toLocaleLowerCase().includes(q))))
    if(view.order==='品阶')rows.sort((a,b)=>rank(b)-rank(a))
    if(view.order==='数量')rows.sort((a,b)=>b[2]-a[2])
    return rows
  }
  function bookSeal(state,short=false){
    const text=short?(state.learned?'已学':'已读'):state.label
    return '<span class="bookSeal'+(state.learned?' learned':'')+'">'+text+'</span>'
  }
  function tile(x,detail=false,state=null){
    const [kind,,n]=x
    let mark=''
    if(kind==='装备'){
      if(!detail&&x[6].完整度<80)mark='<i class="packWear">'+x[6].完整度+'%</i>'
    }else if(detail&&n>=10000){
      const full='持有 '+num(n)+' '+(unit[kind]||'件')
      mark='<button type="button" class="packQuantity" aria-label="'+full+'">'+amountLabel(n)+'<span>'+full+'</span></button>'
    }else if(detail||n>1){
      mark='<small>'+(detail?'<span class="assist">持有 </span>'+n+'<span class="assist"> '+(unit[kind]||'件')+'</span>':amountLabel(n))+'</small>'
    }
    return '<span class="itemTile">'+goodsArt(x)+mark+(state?bookSeal(state,true):'')+'</span>'
  }
  function cell(p,x,i){
    const [kind,name,n]=x
    const state=kind==='典籍'?study.bookState(p,x):null
    const label=state?'，'+state.label:''
    return button('goods:'+i,tile(x,false,state)+'<b'+(name.length===6?' class="six"':'')+'>'+esc(name)+'</b>',
      isOn(i===view.goods)+' aria-label="'+esc(name)+'，'+num(n)+' '+(unit[kind]||'件')+label+'" title="'+esc(name)+' · '+esc(x[4])+' × '+num(n)+label+'"','packCell')
  }
  function heading(x,hint,control){
    const [kind,name,,,info,meta,art]=x
    const type=kind==='装备'?esc(art.器型名||art.子类):meta?.kind||kind
    return '<div class="packHeading">'+tile(x,true)+'<div class="packTitle"><div class="gearName"><h3 class="'+
      (name.length>=6?'longName':'')+'">'+esc(name)+'</h3>'+(kind==='装备'?outfit.percent(art.完整度):'')+'</div><div class="gearMeta">'+grade(x)+type+' · '+
      esc(info.split(' · ')[0])+(hint?'<span class="packHint">'+esc(hint)+'</span>':'')+'</div></div>'+control+'</div>'
  }
  function equipActions(p,g){
    return p.gear.map(([slot,name],i)=>{
      const index=outfit.options(p,slot).findIndex(y=>y.id===g.id)
      if(index<0)return ''
      return button('tryGear:'+i,slot+' · '+(name?'更换':'穿戴'),'aria-haspopup="dialog" title="'+slot+' · '+(name||'空位')+'"','packApply')
    }).join('')
  }
  function useButton(kind,reading){
    if(!['丹药','符箓','典籍'].includes(kind))return ''
    if(reading?.state)return bookSeal(reading.state)
    if(historical())return '<small>本楼记录只读</small>'
    if(reading&&(reading.lock||!reading.hours))return ''
    if(view.scene==='fight')return '<small>交锋中，战后可用</small>'
    const label=kind==='典籍'?'研读':kind==='丹药'?'服用':'使用'
    return button('bagAction',label,'','packApply')
  }
  const effectLine=effect=>effect?'<p class="packEffect">'+icon('修为')+'<span>'+esc(effect).replace(/\d+(?:\.\d+)?%/g,'<b>$&</b>')+'</span></p>':''
  const loreText=description=>description?'<p class="packLore">'+description+'</p>':''
  function describe(p,x){
    const [kind,name,,description,,,art,effect]=x
    const lore=loreText(description)
    const reading=kind==='典籍'?study.readBook(p,x):null
    const mine=p.id==='su'
    let content='',hint='',control=mine?useButton(kind,reading):reading?.state?bookSeal(reading.state):''
    if(kind==='装备'){
      const reason=outfit.locked(p)||outfit.limit(p,art)
      if(mine)control=reason?'<small class="packWarning">'+reason+'</small>':'<div class="packActions">'+equipActions(p,art)+'</div>'
      content=outfit.essence(art)+outfit.traits(art)+lore
    }else if(reading?.state){
      const {read,learned,recipe,move}=reading.state
      hint=reading.skill
      const note=learned?(read?'本册已研读':'本册未研读'):
        reading.配方ID&&reading.完整度<100?'残方 '+reading.完整度+'% · 仅感悟，未习得配方':''
      const link=recipe>=0?button('materialRecipe:'+recipe,icon('历练')+'查看配方'+icon('right'),'aria-haspopup="dialog"','toRecipe'):
        move>=0?button('move:'+move,icon('修行')+'查看功法'+icon('right'),'aria-haspopup="dialog"','toRecipe'):''
      content=lore+(note||link?'<div class="packRead"><span>'+note+'</span>'+link+'</div>':'')
    }else if(reading){
      const t=reading
      hint=t.skill
      content=lore+'<div class="packRead">'+
        (t.lock||!t.hours?'<span class="packWarning">'+esc(t.notice)+'</span>':'')+
        (t.hours?'<span>研读分 '+(t.points==null?'未知':num(t.points))+' · 门槛 '+num(t.gate)+'</span>'+
          '<span>需 '+t.hours+' 时辰</span>':'')+'</div>'
    }else{
      const recipes=kind==='素材'?(p.recipes||[]):[]
      const purpose=recipes.find(r=>r.materials.includes(name))
      if(purpose)hint=purpose.skill+' · '+(purpose.materials[0]===name?'主材':'辅材')
      const links=recipes.map((r,i)=>r.materials.includes(name)?
        button('materialRecipe:'+i,icon('历练')+esc(r.name)+icon('right'),'aria-haspopup="dialog"','toRecipe'):'').join('')
      const values=art?.五行精华
      const essence=values?'<div class="materialEssence">五行精华 '+Object.entries(values).map(([k,v])=>'<span>'+elementBadge(k)+num(v)+'</span>').join('')+'</div>':''
      content=effectLine(effect)+
        lore+(essence||links?'<div class="packMaterial">'+essence+links+'</div>':'')
    }
    const focus=kind==='装备'||kind==='典籍'?' tabindex="0" role="region" aria-label="'+esc(name)+'的属性与描述"':''
    return '<section class="packDetail" aria-live="polite"><div class="packScroll"'+focus+'>'+heading(x,hint,control)+content+'</div></section>'
  }
  function display(p){
    const rows=results(p),{cols,lines}=grid(),step=cols*lines
    if(view.goods>=rows.length)view.goods=Math.max(0,rows.length-1)
    const page=Math.floor(view.goods/step),start=page*step,pages=Math.ceil(rows.length/step)
    const pager='<div class="packPager" title="共 '+rows.length+' 项">'+(pages>1?
      smallButton('packPage:prev','prev','上一页物品',page?'':'disabled')+
      '<span>'+(page+1)+'/'+pages+'</span>'+smallButton('packPage:next','right','下一页物品',page+1<pages?'':'disabled'):
      '<small class="packTotal">'+rows.length+' 项</small>')+'</div>'
    const visible=rows.slice(start,start+step)
    const slots=Math.max(2,Math.ceil(visible.length/cols))*cols
    const tileList=visible.map((x,i)=>cell(p,x,start+i)).join('')+
      '<i class="packVacant" aria-hidden="true"></i>'.repeat(slots-visible.length)
    const noMatch=view.find?'没有找到相符的物品':'这里还没有物品'
    return {pager,count:rows.length,body:rows.length?
      '<div class="packTiles" style="--columns:'+cols+';--rows:'+lines+'" role="group" aria-label="物品">'+tileList+'</div>'+describe(p,rows[view.goods]):
      '<div class="packEmpty">'+icon('search')+'<p>'+noMatch+'</p>'+button('resetBag','查看全部物品')+'</div>'}
  }
  function page(p){
    if(!p.bag)return '<div class="noKit">'+icon('囊')+'<p>尚无'+p.name+'的行囊记录。</p></div>'
    const keys=[...new Set([...standard,...p.bag.map(x=>x[0])])].filter(k=>k==='装备'?p.id==='su'||p.spares?.length:p.bag.some(x=>x[0]===k))
    if(!keys.includes(view.filter))view.filter='全部'
    const tabs='<nav class="choices" aria-label="物品类别">'+['全部',...keys].map(k=>{
      const sign=k==='装备'?k:marks['分'+k]?'分'+k:'分杂物'
      return button('filter:'+k,icon(sign),isOn(view.filter===k)+' aria-label="'+esc(k)+'" title="'+esc(k)+'"')
    }).join('')+'</nav>'
    const wallet=p.purse==null?'':'<div class="packFunds" title="灵石 '+num(p.purse)+'">'+RemakeIcons.icon(null,{kind:'灵石',type:'灵石'})+
      '<span>灵石</span><b>'+num(p.purse)+'</b>'+
      (p.purse>=10000?'<button class="shortFunds" aria-label="灵石 '+num(p.purse)+'">'+amountLabel(p.purse)+
        '<span>灵石 '+num(p.purse)+'</span></button>':'<b class="shortFunds">'+num(p.purse)+'</b>')+'</div>'
    const {pager,body}=display(p)
    const order=['默认','品阶','数量'].map(k=>'<option '+(view.order===k?'selected':'')+'>'+k+'</option>').join('')
    const prompt=view.filter==='全部'?'搜索物品…':'搜索'+esc(view.filter)+'…'
    return '<div class="packPage"><div class="packTools">'+tabs+
      '<label>'+icon('search')+'<input id="packSearch" name="packSearch" type="search" aria-label="搜索行囊" maxlength="36" autocomplete="off" placeholder="'+prompt+'" value="'+esc(view.find)+'"></label>'+
      '<select id="packSort" name="packSort" aria-label="物品排序" title="默认顺序、品阶或数量从高到低">'+order+'</select>'+
      pager+wallet+'</div><div class="packResults">'+body+'</div></div>'
  }
  function update(announce=true){
    const resultsNode=book.querySelector('.packResults')
    if(!resultsNode)return
    const {pager,count,body}=display(valley.cast(view.scene,view.local).find(p=>p.id===view.person))
    book.querySelector('.packPager').outerHTML=pager
    resultsNode.innerHTML=body
    if(announce)$('#notice').textContent='找到 '+count+' 项'
    reflect()
  }
  function use(key,arg){
    const p=valley.cast(view.scene,view.local).find(x=>x.id===view.person)
    if(view.tab!=='行囊'||p?.id!=='su')return
    const x=results(p)[view.goods]
    if(!x)return
    const [kind,name]=x
    if(key==='tryGear'&&kind==='装备'){
      const slot=p.gear[+arg]?.[0]
      if(!slot)return
      const n=outfit.options(p,slot).findIndex(g=>g.id===x[6].id)
      if(n<0)return
      view.slot=+arg
      inspector.open('装备',p.id,key+':'+arg,'swap.'+n)
    }else if(key==='materialRecipe'){
      const r=p.recipes?.[+arg]
      if(!r||(kind==='典籍'?study.bookState(p,x)?.recipe!==+arg:!r.materials.includes(name)))return
      view.craft=r.skill
      inspector.open('配方',p.id,key+':'+arg,p.recipes.filter(t=>t.skill===r.skill).indexOf(r))
    }else if(key==='bagAction'&&!historical()&&view.scene!=='fight'){
      if(kind==='典籍'){
        const b=study.readBook(p,x)
        if(b.hours&&!b.lock)fillActionDraft('我研读《'+name+'》。')
      }
      if(kind==='丹药')fillActionDraft('我服用一份「'+name+'」。')
      if(kind==='符箓')fillActionDraft('我使用一张「'+name+'」。')
    }
  }
  // 按原装备实例定位。搜索条件不匹配或穿入空槽时，留在相邻格。
  function afterEquip(previous){
    const items=results(valley.cast(view.scene,view.local)[0])
    const index=items.findIndex(x=>x[0]==='装备'&&x[6].id===previous)
    view.goods=index>=0?index:Math.max(0,Math.min(view.goods,items.length-1))
    return items.length?'goods:'+view.goods:'resetBag'
  }
  root.addEventListener('change',e=>{
    if(e.target.id!=='packSort')return
    view.order=e.target.value
    view.goods=0
    update()
  })
  let limit=size()
  new ResizeObserver(()=>{
    const next=size()
    if(limit!==next){limit=next;update(false)}
  }).observe(root)
  return {page,update,use,size,afterEquip,effectLine,loreText,selected:p=>results(p)[view.goods]}
})()
