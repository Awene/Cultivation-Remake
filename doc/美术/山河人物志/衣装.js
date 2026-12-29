// 装备穿脱即时更新本机试阅的 MVU 配装。消耗灵石的维修仍只填入指令。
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
    const current=levels.findIndex(k=>p.rank.startsWith(k))
    if(current<0)return '境界未明'
    return current<levels.indexOf(x.大境界)?'需'+x.大境界:''
  }
  const damaged=p=>p.gear.filter(([,name,,,integrity])=>name&&integrity<100)
  function intent(p,key){
    if(locked(p)||view.tab!=='装备')return ''
    const action=key
    const x=worn(p.gear[view.slot])
    if(action==='repairAll'){
      const cost=damaged(p).length
      return cost&&p.purse>=cost?'我花费 '+cost+' 灵石，维修全身已穿戴的受损装备。':''
    }
    if(!x.名称)return ''
    if(action==='repair'&&x.完整度<100&&p.purse>=1)return '我花费 1 灵石，维修「'+x.slot+'」的「'+x.名称+'」。'
    return ''
  }

  function portrait(p){
    const face=valley.portraits[p.id]||valley.shadow(p)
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
    return '<section class="gearFigure" aria-label="穿戴部位">'+portrait(p)+cells+
      button('gear:all','<span class="slotMark">'+icon('装备')+'</span><span>总览</span>',
        'aria-label="装备总览" aria-haspopup="dialog"','gearSlot gearAll')+'</section>'
  }
  function heading(x){
    const art=({金:'wind',木:'wind',水:'waterfall',火:'maple',土:'moon'})[x.五行]||'moon'
    return '<div class="gearHeading" data-art="'+art+'">'+badge(x)+'<div><h3'+(x.名称?.length>5?' class="longName"':'')+'>'+esc(x.名称||x.slot)+'</h3><div class="gearMeta">'+
      (x.名称?grade(x)+'<i></i>'+x.大境界+' · '+x.子类:'尚未穿戴')+'</div></div></div>'
  }
  function integrity(x,p){
    const n=x.完整度
    const repair=p&&!locked(p)&&n<100?button('gearOrder:repair',p.purse<1?'灵石不足':'维修 · 1 灵石',
      p.purse<1?'disabled title="灵石不足"':'title="花费 1 灵石维修，点击填入指令"','mendOne'):''
    return '<div class="gearIntegrity '+(n<80?'injured':'')+'"><span>完整度 <b>'+n+'%</b></span>'+
      '<i aria-hidden="true"><b style="width:'+n+'%"></b></i><em>'+condition(n)+'</em>'+repair+'</div>'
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
  function moves(x){
    return x.攻击动作?'<div class="gearMoves">'+Object.entries(x.攻击动作).map(([key,move])=>'<span><b>'+key+'</b>'+esc(move)+'</span>').join('')+'</div>':''
  }
  function actions(p,x){
    const lock=locked(p)
    const change=options(p,x.slot).length?button('gear:swap.0','更换','aria-haspopup="dialog"','wearButton'):''
    return '<div class="gearActions">'+button('gear:info',icon('历练')+'装备详情','aria-haspopup="dialog"','gearInfo')+
      (lock?'<small>'+lock+'</small>':button('gearChange:remove','卸下')+change)+'</div>'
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
    const choices=candidates(p,x)
    return heading(x)+(choices?rule('可选装备',options(p,x.slot).length+' 件')+'<div class="gearOptions">'+choices+'</div>':
      '<p class="emptyGear">行囊中没有适合此部位的装备。</p>')
  }
  function page(p){
    if(p.id!=='su'){
      const known=p.item
      return '<div class="gearLayout otherGear"><div class="gearFigure">'+portrait(p)+'</div><div class="gearReading">'+
        rule('可见装备')+(known?itemInfo(badge({slot:known[0],名称:known[1]}),known[1],known[0],known[2]):
        '<p class="emptyGear">尚未辨认出随身装备。</p>')+'</div></div>'
    }
    const list=p.gear.map(worn),x=list[view.slot]
    const blocked=x.名称&&limit(p,x)
    const body=x.名称?'<div class="gearStats">'+heading(x)+integrity(x,p)+
      (blocked?'<p class="loss">'+blocked+'，装备未生效</p>':'')+essence(x)+traits(x)+'</div>'+actions(p,x):vacant(p,x)
    return '<div class="gearLayout">'+figure(p,list)+'<section class="gearReading '+(x.名称?'':'isEmpty')+
      '" aria-live="polite" aria-label="'+x.slot+'">'+body+'</section></div>'
  }
  function overview(p){
    const items=p.gear.map(worn).filter(x=>x.名称)
    const cost=damaged(p).length
    const rows=p.gear.map((g,i)=>{
      const x=worn(g)
      const status=x.名称?'<small class="'+(x.完整度<80?'loss':'')+'">'+x.完整度+'%</small>':''
      return button('gearSlot:'+i,badge(x)+'<span>'+x.slot+'</span><b>'+esc(x.名称||'空位')+'</b>'+status)
    }).join('')
    const label=locked(p)||(!cost?'全身装备完好':p.purse<cost?'灵石不足':'维修需 '+cost+' 灵石')
    const btn=!locked(p)&&cost?button('gearOrder:repairAll','全身维修',p.purse<cost?'disabled':'','apply'):''
    return {title:'装备总览',body:'<div class="gearPanel">'+rule('已穿戴 '+items.length+' / '+p.gear.length,'受损 '+cost+' 件')+
      '<div class="gearSummary">'+rows+'</div></div><footer><div>'+label+
      (btn?'<small>持有 '+num(p.purse)+' 灵石 · 仅填入指令</small>':'')+'</div>'+btn+'</footer>'}
  }
  function full(x){
    const loss=Object.values(x.五行精华).reduce((a,b)=>a+b,0)-values(x).reduce((a,b)=>a+b,0)
    const note=loss?'<small class="gearNote">精华已按完整度折算，维修可恢复 '+num(loss)+' 点。</small>':''
    return heading(x)+integrity(x)+essence(x)+note+moves(x)+traits(x)+'<p class="gearLore">'+x.描述+'</p>'
  }
  function panel(p,which){
    if(p.id!=='su'||!p.gear)return {title:'可见装备',body:''}
    const [mode,raw]=which.split('.')
    const x=worn(p.gear[view.slot])
    if(mode==='all')return overview(p)
    if(mode==='info'&&x.名称){
      return {title:x.slot+' · 装备详情',body:'<div class="gearPanel">'+full(x)+'</div>'+
        (locked(p)?'':'<footer><small>卸下后收入行囊</small>'+button('gearChange:remove','卸下')+
          (options(p,x.slot).length?button('gear:swap.0','更换','','apply'):'')+'</footer>')}
    }
    const choices=options(p,x.slot),i=Number(raw),y=choices[i]
    if(!y)return overview(p)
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
  return {page,intent,panel,initial,restore,project,change,options,locked,limit,integrity,traits,essence}
})()
