// 穿脱即时更新本机试阅的 MVU 配装。维修只追加行动草稿。
const outfit=(()=>{
  const elements=[...'金木水火土']
  const slotType=slot=>slot.replace(/[一二]$/,'')
  const badge=x=>RemakeIcons.icon(x,{kind:'装备',type:slotType(x.slot),empty:!x.名称})
  const rule=(text,note='')=>'<h4 class="studyRule">'+text+'<i></i><small>'+note+'</small></h4>'
  const grade=x=>'<em data-quality="'+x.品质+'">'+x.品质+'品</em>'
  const mark=s=>esc(s).replace(/\d[\d,]*(?:\.\d+)?%?/g,v=>'<strong>'+v+'</strong>')
  function worn([slot,名称,描述,rank,完整度,图标]){
    const data=图标?.五行精华?图标:gearCatalog.worn.find(g=>g.名称===名称)
    return {...data,slot,名称,描述,完整度,品质:data?.品质||rank?.replace('品',''),五行:data?.五行||图标?.element}
  }
  // 装备实例保留在持有表中，换装只更新装备栏指向。试阅固定编号不随顺序、改名或换槽改变。
  function initial(p){
    return Object.fromEntries(p.gear.flatMap(([slot,name],i)=>name?[[slot,'装备/'+(i+1)]]:[]))
  }
  function possessions(p){
    const items=p.gear.flatMap((g,i)=>g[1]?[{...worn(g),id:'装备/'+(i+1)}]:[])
    return items.concat((p.spares||[]).map((g,i)=>({...g,id:'备用/'+(i+1)})))
  }
  const equippedId=entry=>typeof entry==='string'?entry:entry?.装备ID??entry?.名称
  function restore(p,slots){
    if(!slots||typeof slots!=='object'||Array.isArray(slots))return
    const owned=possessions(p),used=new Set(),valid={}
    for(const [slot] of p.gear){
      const id=equippedId(slots[slot])
      if(id==null)continue
      const item=owned.find(g=>g.id===id)
      if(!item||item.位置!==slotType(slot)||used.has(id))return
      used.add(id)
      valid[slot]=slots[slot]
    }
    p.战斗配装.装备栏=valid
  }
  // 用同一份快照派生穿戴和行囊。校录仍按原物件编号编辑完整度与描述。
  function project(p){
    const owned=possessions(p),used=new Set()
    p.gear=p.gear.map(([slot])=>{
      const id=equippedId(p.战斗配装.装备栏[slot])
      const g=owned.find(x=>x.id===id)
      if(!g)return [slot]
      used.add(id)
      return [slot,g.名称,g.描述,g.品质+'品',g.完整度,g]
    })
    p.spares=owned.filter(g=>!used.has(g.id))
  }
  function change(p,key){
    if(locked(p)||!['装备','行囊'].includes(view.tab))return ''
    const [action,id]=key.split('.')
    const [slot,name]=p.gear[view.slot]
    const data=structuredClone(register.current(p.id).data)
    const slots=data.战斗配装.装备栏
    let message
    if(action==='wear'){
      const y=options(p,slot).find(g=>g.id===id)
      if(!y||limit(p,y))return ''
      slots[slot]=id
      message=slot+'已穿戴「'+y.名称+'」'+(name?'，「'+name+'」已收入行囊。':'。')
    }else if(action==='remove'&&name){
      delete slots[slot]
      message='已将「'+name+'」收入行囊。'
    }else return ''
    view.note=''
    const result=register.save(p.id,data)
    return message+(result.includes('仅本页')?result:'')
  }
  function options(p,slot){
    return (p.spares||[]).filter(x=>x.位置===slotType(slot)).map(x=>({...x,slot}))
  }
  // 与 combat/equipment.mjs 的完整度状态、实际精华一致，五项分别取整。
  const condition=i=>i===100?'完好':i>=80?'轻损':i>=50?'破损':i>=20?'严重破损':i?'濒毁':'损坏'
  function values(x){
    const scale=10000-(100-x.完整度)**2
    return elements.map(k=>Math.round(x.五行精华[k]*scale/10000))
  }
  function locked(p){
    if(p.id!=='su')return '仅可查看'
    if(historical())return '本楼记录只读'
    if(view.scene==='fight')return '交锋中，战后可调整装备'
    return ''
  }
  function limit(p,x){
    if(!x.完整度)return '已损坏'
    const levels=['凡人','炼气','筑基','金丹','元婴','化神','炼虚','合体','大乘']
    const current=levels.findIndex(k=>p.rank?.startsWith(k))
    if(current<0)return '境界未明'
    return current<levels.indexOf(x.大境界)?'需'+x.大境界:''
  }
  // 对应 repair_items 的「全身和傀儡」，不含行囊内未穿戴的备用装备。
  const needsRepair=p=>p.gear.some(([,name,,,n])=>name&&n<100)||escort.hasDamagedPuppets(p)
  function intent(p,key){
    if(locked(p)||view.tab!=='装备')return ''
    if(key==='repairAll')return needsRepair(p)?'我维修全身穿戴的受损装备和所有受损傀儡。':''
    const x=worn(p.gear[view.slot])
    if(key==='repair'&&x.名称&&x.完整度<100)return '我维修「'+x.slot+'」的「'+x.名称+'」。'
    return ''
  }

  function portrait(p){
    const face=publicFace(p)||valley.shadow(p)
    return '<div class="gearPicture" style="'+(face.crop?cropStyle(face.crop.card):'')+'">'+
      imageTag(face,'','gearImage')+'</div><div class="gearOrbit" aria-hidden="true"></div>'
  }
  function figure(p,list){
    const cells=list.map((x,i)=>{
      const label=x.slot+' · '+(x.名称?x.名称+'，完整度 '+x.完整度+'%':'空位')
      const meta=x.名称?'<i class="slotHealth" style="--integrity:'+x.完整度+'%"></i>':''
      return button('equip:'+i,'<span class="slotMark">'+badge(x)+meta+'</span><span>'+x.slot+'</span>',
        isOn(view.slot===i)+' aria-label="'+esc(label)+'" title="'+esc(label)+'"','gearSlot '+(x.名称?'filled':'vacant')+(x.完整度<80?' injured':''))
    }).join('')
    const reason=locked(p)||(!needsRepair(p)?'全身装备与傀儡均完好':'')
    const label='全部维修，范围为已穿戴装备和持有的全部傀儡'
    const repair=p.id!=='su'?button('spares','<span class="slotMark">'+icon('囊')+'</span><span>备用</span>',
      'aria-label="查看'+p.name+'的备用装备"'+(p.spares?.length?'':' disabled'),'gearSlot gearAll'):button('gearOrder:repairAll','<span class="slotMark">'+icon('wrench')+'</span><span>全部维修</span>',
      'aria-label="'+label+'" title="'+(reason||label)+'"'+(reason?' disabled':''),'gearSlot gearAll')
    return '<section class="gearFigure" aria-label="穿戴部位">'+portrait(p)+cells+repair+'</section>'
  }
  function percent(n){
    return '<small class="gearPercent'+(n<80?' loss':'')+'" title="完整度 '+n+'%，'+condition(n)+'">'+
      '<span class="assist">完整度</span>'+n+'%</small>'
  }
  function heading(x,p){
    const name=esc(x.名称||x.slot)
    const title=p?button('history',name,'aria-label="翻看'+name+'的描述" title="翻看描述"'):name
    const n=x.完整度
    const repair=p&&!locked(p)&&n<100?smallButton('gearOrder:repair','wrench','维修'+x.slot+'的「'+name+'」'):''
    return '<div class="gearHeading">'+badge(x)+'<div><div class="gearName"><h3>'+
      title+'</h3>'+(p?percent(n):'')+repair+'</div><div class="gearMeta">'+
      (x.名称?grade(x)+'<i></i>'+x.大境界+' · '+esc(x.器型名||x.子类):'尚未穿戴')+'</div></div></div>'
  }
  // 换装对照保留完整度刻度。
  function integrity(x){
    const n=x.完整度
    return '<div class="gearIntegrity '+(n<80?'injured':'')+'"><span>完整度 <b>'+n+'%</b></span>'+
      '<i aria-hidden="true"><b style="width:'+n+'%"></b></i><em>'+condition(n)+'</em></div>'
  }
  function essence(x,other){
    const amounts=values(x),before=other?.名称?values(other):null
    return '<div class="gearEssence" aria-label="五行精华">'+rule('五行精华',before?'与当前装备相比':'合计 '+num(amounts.reduce((a,b)=>a+b,0)))+
      '<div>'+elements.map((el,i)=>{
        const diff=before?amounts[i]-before[i]:0
        const change=before?'<small class="'+(diff>0?'gain':diff<0?'loss':'')+'">'+(diff>0?'+':'')+(diff?num(diff):'—')+'</small>':''
        return '<span>'+elementBadge(el)+'<b>'+num(amounts[i])+'</b>'+change+'</span>'
      }).join('')+'</div></div>'
  }
  function traits(x){
    return '<div class="gearTraits">'+x.词条.map(t=>'<p>'+icon('修为')+'<span>'+mark(t.描述)+'</span></p>').join('')+'</div>'
  }
  // 正面与换装对照取同一份折算值，五行方向与随行雷达图一致。
  function profile(x){
    const v=values(x),total=v.reduce((a,b)=>a+b,0)
    const loss=elements.reduce((a,k)=>a+x.五行精华[k],0)-total
    const labels=elements.map((k,i)=>'<span>'+elementBadge(k)+'<b>'+num(v[i])+'</b></span>').join('')
    const alt=elements.map((k,i)=>k+' '+num(v[i])).join('，')
    const peak=Math.max(1,...v)
    const chart='<div class="gearRadar'+(peak>=10000?' wideValues':'')+'" data-kind="'+(x.五行||elements[v.indexOf(peak)]||'')+'" role="img" aria-label="五行精华雷达图，'+alt+'">'+
      '<svg class="radar" viewBox="0 0 100 100" aria-hidden="true">'+radarPlot(v,peak,50,50,47)+'</svg>'+labels+'</div>'
    const totalLine='<div class="gearTotal">五行精华 <b>'+num(total)+'</b></div>'
    const note=loss?'<small class="gearNote">维修可恢复 '+num(loss)+' 点</small>':''
    const attacks=moves(x)
    return '<div class="gearProfile">'+chart+'<div class="gearEffects">'+totalLine+note+(attacks||traits(x))+'</div>'+
      (attacks?traits(x):'')+'</div>'
  }
  function moves(x){
    return x.攻击动作?'<div class="gearMoves">'+Object.entries(x.攻击动作).map(([key,move])=>'<span><b>'+key+'</b>'+esc(move)+'</span>').join('')+'</div>':''
  }
  function actions(p,x){
    if(p.id!=='su')return ''
    const lock=locked(p)
    const change=options(p,x.slot).length?button('gear:swap.0','更换','aria-haspopup="dialog"','wearButton'):''
    return '<div class="gearActions">'+
      (lock?'<small>'+lock+'</small>':button('gearChange:remove','卸下','','wearButton')+change)+'</div>'
  }
  function candidates(p,x,selected){
    return options(p,x.slot).map((y,i)=>{
      const reason=limit(p,y)
      return button('gear:swap.'+i,badge(y)+'<span><b>'+esc(y.名称)+'</b><small>'+grade(y)+' · '+
        (reason?'<em class="loss">'+reason+'</em>':y.大境界)+'</small></span>'+icon('right'),
        selected==null?'aria-haspopup="dialog"':isOn(selected===i),'gearChoice')
    }).join('')
  }
  function vacant(p,x){
    if(p.id!=='su')return heading(x)
    const choices=candidates(p,x)
    return heading(x)+(choices?rule('可选装备',options(p,x.slot).length+' 件')+'<div class="gearOptions">'+choices+'</div>':
      '<p class="emptyGear">行囊中没有适合此部位的装备。</p>')
  }
  function card(p,x){
    const turned=view.note==='history',blocked=limit(p,x),name=esc(x.名称)
    const story=x.描述||'暂无描述。'
    const front=heading(x,p)+(blocked?'<p class="loss">'+blocked+'，装备未生效</p>':'')+
      profile(x)+'<p class="gearStory">'+story+'</p>'
    const back='<header><h3>'+button('front',name,'aria-label="翻回'+name+'的属性" title="翻回属性"')+'</h3></header>'+
      '<div class="backText" tabindex="0" role="region" aria-label="'+name+'的描述"><p>'+story+'</p></div>'
    return '<div class="gearCard"><div class="turning'+(turned?' turned':'')+'">'+
      '<div class="faceFront gearStats" role="region" aria-label="'+name+'的属性" '+(turned?'inert':'')+'>'+front+'</div>'+
      '<section class="faceBack" '+(turned?'':'inert')+'>'+back+'</section></div></div>'
  }
  // 只在画幅变化时试排整段描述。卡片高度由外层分配，显隐描述不会改变被观察的尺寸。
  let observer
  function mount(){
    observer?.disconnect()
    const front=book.querySelector('.gearStats')
    if(!front)return
    const story=front.querySelector('.gearStory'),turn=front.querySelector('[data-key="history"]')
    const name=document.createTextNode(turn.textContent)
    observer=new ResizeObserver(()=>{
      story.hidden=false
      const fits=front.scrollHeight<=front.clientHeight
      story.hidden=!fits
      front.tabIndex=!fits&&front.scrollHeight>front.clientHeight?0:-1
      front.classList.toggle('canTurn',!fits)
      if(fits&&turn.isConnected){
        if(front.inert)flipCard(false)
        if(turn===document.activeElement)front.focus({preventScroll:true})
        turn.replaceWith(name)
      }else if(!fits&&name.isConnected)name.replaceWith(turn)
    })
    observer.observe(front.closest('.gearCard'))
  }
  function page(p){
    if(!p.gear){
      const known=p.item
      return '<div class="gearLayout otherGear"><div class="gearFigure">'+portrait(p)+'</div><div class="gearReading">'+
        rule('可见装备')+(known?itemInfo(badge({slot:known[0],名称:known[1]}),known[1],known[0],known[2]):
        '<p class="emptyGear">尚未辨认出随身装备。</p>')+'</div></div>'
    }
    const list=p.gear.map(worn),x=list[view.slot]
    const body=x.名称?card(p,x)+actions(p,x):vacant(p,x)
    return '<div class="gearLayout">'+figure(p,list)+'<section class="gearReading '+(x.名称?'':'isEmpty')+
      '" aria-live="polite" aria-label="'+x.slot+'">'+body+'</section></div>'
  }
  function panel(p,which){
    if(p.id!=='su'||!p.gear)return
    const [mode,raw]=which.split('.')
    if(mode!=='swap')return
    const x=worn(p.gear[view.slot])
    const choices=options(p,x.slot),i=Number(raw),y=choices[i]
    if(!y)return
    const reason=locked(p)||limit(p,y)
    const preview='<section class="gearPreview" aria-live="polite">'+heading(y)+integrity(y)+essence(y,x)+moves(y)+traits(y)+
      (x.名称?'<div class="gearPrevious">'+rule('当前 · '+esc(x.名称),x.完整度+'%')+traits(x)+'</div>':'')+
      '<p class="gearLore">'+esc(y.描述)+'</p></section>'
    const body=choices.length===1||view.tab==='行囊'?preview:'<div class="gearCompare">'+
      '<div class="gearOptions" aria-label="备用装备">'+candidates(p,x,i)+'</div>'+preview+'</div>'
    return {title:(x.名称?'更换':'穿戴')+' · '+x.slot,body:body+
      '<footer><div>'+(reason?'<span class="loss">'+reason+'</span>':'<small>'+(x.名称?'换下的装备将收入行囊':'穿戴至'+x.slot)+'</small>')+
      '</div>'+button('gearChange:wear.'+y.id,x.名称?'换上':'穿戴',reason?'disabled':'','apply')+'</footer>'}
  }
  return {page,mount,intent,panel,initial,restore,project,change,options,locked,limit,percent,traits,essence,profile,integrity,possessions}
})()
