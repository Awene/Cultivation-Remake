// 行囊和装备页共用同一人物快照。只把未穿戴的装备实例放入物品格。
const pack=(()=>{
  const root=document.getElementById('scroll')
  const standard=['丹药','符箓','典籍','素材','装备','杂物']
  const unit={'丹药':'份','符箓':'张','典籍':'册'}
  const rarity=x=>x[5]?.grade||x[4]?.match(/([凡黄玄地天])品/)?.[1]||''
  const rank=x=>'凡黄玄地天'.indexOf(rarity(x))
  const summary=(text,note='')=>'<h4 class="studyRule">'+text+'<i></i><small>'+note+'</small></h4>'
  const grade=x=>rarity(x)?'<em data-quality="'+rarity(x)+'">'+rarity(x)+'品</em>':''
  function size(){
    const width=root.clientWidth
    return width<=355?8:width<=620?10:width<=750?12:15
  }
  function amountLabel(n){
    if(n<10000)return String(n)
    const scale=n>=1e8?1e8:1e4
    const precision=n/scale>=100?1:10
    return Math.floor(n*precision/scale)/precision+(scale===1e8?'亿':'万')
  }
  function inventory(p){
    const rows=p.bag.filter(x=>x[2]>0)
    for(const g of p.spares){
      rows.push(['装备',g.名称,1,g.描述,g.大境界+' · '+g.品质+'品',null,g])
    }
    return rows
  }
  function results(p){
    const q=view.find.trim().toLocaleLowerCase()
    const rows=inventory(p).filter(x=>(view.filter==='全部'||view.filter===x[0])&&
      (!q||[x[1],x[0],x[4],x[5]?.skill,x[6]?.子类,x[6]?.位置,x[6]?.五行].some(s=>String(s??'').toLocaleLowerCase().includes(q))))
    if(view.order==='品阶')rows.sort((a,b)=>rank(b)-rank(a))
    if(view.order==='数量')rows.sort((a,b)=>b[2]-a[2])
    return rows
  }
  function cell(x,i){
    const [kind,name,n]=x
    const count=amountLabel(n)
    const amount=n>1?'<small>'+count+'</small>':''
    const mark=kind==='装备'&&x[6].完整度<80?'<i class="packWear">'+x[6].完整度+'%</i>':''
    return button('goods:'+i,'<span class="itemTile">'+goodsArt(x)+amount+mark+'</span><b'+(name.length===6?' class="six"':'')+'>'+esc(name)+'</b>',
      isOn(i===view.goods)+' aria-label="'+esc(name)+'，'+num(n)+' 件" title="'+esc(name)+' · '+x[4]+' × '+num(n)+'"','packCell')
  }
  function heading(x){
    const [kind,name,,,info,meta,art]=x
    const type=kind==='装备'?art.子类:meta?.kind||kind
    const landscape=({丹药:'wind',素材:'waterfall',符箓:'maple',典籍:'moon',装备:'maple'})[kind]||'moon'
    return '<div class="packHeading" data-art="'+landscape+'">'+goodsArt(x)+'<div><h3 class="'+
      (name.length>=6?'longName':'')+'">'+esc(name)+'</h3><div class="gearMeta">'+grade(x)+type+' · '+
      esc(info.split(' · ')[0])+'</div></div></div>'
  }
  function equipActions(p,g){
    return p.gear.map(([slot,name],i)=>{
      const index=outfit.options(p,slot).findIndex(y=>y.id===g.id)
      if(index<0)return ''
      return button('tryGear:'+i,slot+' · '+(name?'更换':'穿戴'),'aria-haspopup="dialog" title="'+slot+' · '+(name||'空位')+'"','packApply')
    }).join('')
  }
  function action(p,x){
    const [kind,name,,,,,g]=x
    if(kind==='装备'){
      const reason=outfit.locked(p)||outfit.limit(p,g)
      return reason?'<small class="packWarning">'+reason+'</small>':equipActions(p,g)
    }
    if(kind==='素材'){
      return (p.recipes||[]).map((r,i)=>r.materials.includes(name)?
        button('materialRecipe:'+i,icon('历练')+esc(r.name)+icon('right'),'aria-haspopup="dialog"','toRecipe'):'').join('')
    }
    if(!['丹药','符箓','典籍'].includes(kind))return ''
    if(historical())return '<small>本楼记录只读</small>'
    if(view.scene==='fight')return '<small>交锋中，战后可用</small>'
    if(kind==='典籍'){
      const t=study.readBook(p,x)
      if(t.lock||!t.hours)return ''
    }
    const label=kind==='典籍'?'研读':kind==='丹药'?'服用':'使用'
    return '<small>仅填入指令，发送后结算。</small>'+button('bagAction',label,'','packApply')
  }
  function describe(p,x){
    const [kind,name,count,description,,meta,art,effect]=x
    const amount='<span class="packCount">持有 <b>'+num(count)+'</b> '+(unit[kind]||'件')+'</span>'
    let content=''
    if(kind==='装备'){
      content=outfit.integrity(art)+outfit.essence(art)+outfit.traits(art)
    }else if(kind==='典籍'){
      const t=study.readBook(p,x)
      content=summary(t.skill||'典籍',amount)+'<p class="packLore">'+description+'</p>'+
        '<div class="packRead '+(t.lock?'packWarning':'')+'">'+icon(t.lock?'lock':'历练')+esc(t.notice)+
        (t.hours?'<span>需 '+t.hours+' 时辰</span>':'')+'</div>'+
        (t.hours?'<small>研读分 '+(t.points==null?'未知':num(t.points))+' · 门槛 '+num(t.gate)+'</small>':'')
    }else{
      const material=kind==='素材'
      const values=art?.五行精华
      const purpose=material?(p.recipes||[]).find(r=>r.materials.includes(name)):null
      const label=purpose?purpose.skill+' · '+(purpose.materials[0]===name?'主材':'辅材'):effect?'药效':'物品详情'
      content=summary(label,amount)+(effect?'<p class="packEffect">'+icon('修为')+'<span>'+esc(effect).replace(/\d+(?:\.\d+)?%/g,'<b>$&</b>')+'</span></p>':'')+
        '<p class="packLore">'+description+'</p>'+
        (values?'<div class="materialEssence">五行精华 '+Object.entries(values).map(([k,v])=>'<span>'+elementBadge(k)+num(v)+'</span>').join('')+'</div>':'')
    }
    const buttons=action(p,x)
    return '<section class="packDetail'+(kind==='典籍'?' bookReading':'')+'" aria-live="polite"><div class="packScroll">'+heading(x)+content+
      (kind==='装备'?'<p class="packLore">'+description+'</p>':'')+'</div>'+
      (buttons?'<div class="packActions">'+buttons+'</div>':'')+'</section>'
  }
  function display(p){
    const rows=results(p),step=size()
    if(view.goods>=rows.length)view.goods=Math.max(0,rows.length-1)
    const page=Math.floor(view.goods/step),start=page*step,pages=Math.ceil(rows.length/step)
    const pager='<div class="packPager">'+smallButton('packPage:prev','prev','上一页物品',page?'':'disabled')+
      '<span>'+ (pages?page+1:0)+' / '+pages+'</span>'+smallButton('packPage:next','right','下一页物品',page+1<pages?'':'disabled')+'</div>'
    const visible=rows.slice(start,start+step)
    const tileList=visible.map((x,i)=>cell(x,start+i)).join('')+
      '<i class="packVacant" aria-hidden="true"></i>'.repeat(step-visible.length)
    const noMatch=view.find?'没有找到相符的物品':'这里还没有物品'
    return {pager,count:rows.length,body:rows.length?
      '<div class="packTiles" role="group" aria-label="物品">'+tileList+'</div>'+describe(p,rows[view.goods]):
      '<div class="packEmpty">'+icon('search')+'<p>'+noMatch+'</p>'+button('resetBag','查看全部物品')+'</div>'}
  }
  function page(p){
    if(p.id!=='su')return emptyKit(p,'行囊',p.name+'的私人物品不可见。')
    const keys=[...new Set([...standard,...p.bag.map(x=>x[0])])].filter(k=>k==='装备'||p.bag.some(x=>x[0]===k))
    const wallet='<div class="packFunds">'+RemakeIcons.icon(null,{kind:'灵石',type:'灵石'})+
      '<span>灵石</span><b>'+num(p.purse)+'</b>'+
      (p.purse>=10000?'<button class="shortFunds" aria-label="灵石 '+num(p.purse)+'">'+amountLabel(p.purse)+
        '<span>灵石 '+num(p.purse)+'</span></button>':'<b class="shortFunds">'+num(p.purse)+'</b>')+'</div>'
    const {pager,count,body}=display(p)
    const order=['默认','品阶','数量'].map(k=>'<option '+(view.order===k?'selected':'')+'>'+k+'</option>').join('')
    return '<div class="packPage">'+choiceBar(['全部',...keys],view.filter,'filter','物品类别')+wallet+
      '<div class="packTools"><label>'+icon('search')+'<input id="packSearch" type="search" aria-label="搜索行囊" maxlength="36" autocomplete="off" placeholder="搜索物品" value="'+esc(view.find)+'"></label>'+
      '<select id="packSort" aria-label="物品排序" title="默认顺序、品阶或数量从高到低">'+order+'</select>'+
      '<small class="packTotal">'+count+' 项</small>'+pager+'</div><div class="packResults">'+body+'</div></div>'
  }
  function update(announce=true){
    const resultsNode=book.querySelector('.packResults')
    if(!resultsNode)return
    const {pager,count,body}=display(valley.cast(view.scene,view.local)[0])
    book.querySelector('.packTotal').textContent=count+' 项'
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
      if(!r?.materials.includes(name))return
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
  return {page,update,use,size,afterEquip}
})()
