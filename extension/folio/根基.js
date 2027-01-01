// 人物简介中的环读剩余比例，缺口是损失量。标签直接标出损失。
marks.pencil='M5 22 22 5l5 5-17 17-7 2zM19 8l5 5M5 22l5 5M22 5l2-2q2-2 5 1t0 4l-2 2M15 28h14'
marks.lock='M6 14h20v14H6zM10 14V9a6 6 0 0 1 12 0v5m-6 6v3'
marks.寿元='M6 3h20M6 29h20M8 4c0 9 4 9 8 12-4 3-8 4-8 12m16-24c0 9-4 9-8 12 4 3 8 4 8 12M11 9h10m-9 15 4-3 4 3'
marks.picture='M3 5h26v22H3zM3 22l8-8 6 6 4-4 8 8M20 11a2.5 2.5 0 1 0 .1 0Z'
// 金环始终表示修为。紫色液面与朱色雷纹分别取丹毒、天谴，互不覆盖彼此的进度。
function practiceMark({丹毒:poison,天谴:wrath}){
  if(!poison&&!wrath)return icon('修为')
  const y=39-poison*.25
  const wave=poison?`<g clip-path="url(#elixirPool)">
    <path d="M5 ${y} q8 -4 20 0t20 0V45H5Z" fill="var(--violet)" opacity="${.45+.005*poison}"/>
    <path d="M5 ${y} q8 -4 20 0t20 0" stroke="var(--violet)" fill="none" stroke-width="1.5"/>
    <g class="motes" fill="var(--paper)"><circle cx="15" cy="${y+4}" r="1.8"/><circle cx="19" cy="${y+8}" r="1.25"/></g>
  </g>`:''
  const bolt=wrath?`<g class="thunder" style="--charge:${wrath}%">
    <path d="M30 9 15 27h9l-4 14 15-20h-9Z" fill="currentColor" stroke="var(--paper)" stroke-linejoin="round" stroke-width="1.6"/>
    ${wrath>=50?'<path d="M15 13l2 5-5-2m24 15-4 3 5 1" stroke="currentColor" stroke-width="2" fill="none"/>':''}
  </g>`:'<path d="M25 12Q27 22 37 24Q27 26 25 36Q23 26 13 24Q23 22 25 12Z" stroke="var(--paper)" stroke-width="1.5" fill="currentColor"/>'
  return `<svg class="practiceMark${poison>=75?' steep':''}${wrath>=75?' charged':''}" aria-hidden="true" viewBox="0 0 50 50">
    <defs><clipPath id="elixirPool"><circle cx="25" cy="25" r="17.6"/></clipPath></defs>
    <circle cx="25" cy="25" r="17.6" fill="var(--red)" opacity="${wrath*.0025}"/>${wave}${bolt}</svg>`
}
function practiceTip(p){
  const poison=num(p.丹毒)+'%',wrath=num(p.天谴)+'%'
  return '<small class="burdens"><span>丹毒 '+poison+'</span><span>天谴 '+wrath+'</span></small>'+
    (p.丹毒===100?'<small>丹毒已满，暂停服丹</small>':'')+
    (p.天谴===100?'<small>天谴已满，须先降谴才能突破</small>':'')
}
function ring(label,v,max,practice,inline=false){
  const life=label==='寿元',xp=label==='修为'
  // 先乘再除，避免 58 / 100 * 100 向下取整变成 57。
  const pct=Math.max(0,Math.min(100,v*100/max)),loss=100-pct
  const percent=life?'余 '+num(Math.round(loss))+'%':xp?num(Math.floor(pct))+'%':v===max?'已满':loss<.1?'损 &lt;0.1%':'损 '+num(Math.round(loss*10)/10)+'%'
  const value=xp?num(v)+'%':num(v)+' / '+num(max)+(life?' 岁':'')
  const more=life?'尚余 '+num(max-v)+' 年':xp?'距修满 '+num(100-v)+'%':'已损 '+num(max-v)
  const extra=practice?practiceTip(practice):''
  const spoken=practice?'，丹毒 '+num(practice.丹毒)+'%，天谴 '+num(practice.天谴)+'%':''
  return button('measure:'+label,`<span class="ringFace"><span class="dial"><svg aria-hidden="true" viewBox="0 0 50 50">
    <circle r="21" cx="25" cy="25"/><circle r="21" cx="25" cy="25" pathLength="100" transform="rotate(-90 25 25)" stroke-dasharray="${life?loss:pct} 100"/>
    </svg>${practice?practiceMark(practice):icon(label==='结构'?'机':label)}</span><span class="ringName">${label}<small>${percent}</small>${inline?'<span class="ringValue">'+(xp&&v===max?'已修满':xp?more:value)+'</span>':''}</span></span>
    <span class="ringTip" role="tooltip"><b>${value}</b><small>${more}</small>${extra}</span>`,
    'data-ink="'+label+'"'+expanded(false)+' aria-label="'+label+' '+value+'，'+more+spoken+'"','ring')
}
function elementBadge(k){
  return '<i class="element" data-kind="'+k+'">'+k+'</i>'
}
function rootMarks(s){
  return '<span class="rootMarks">'+[...s].map(elementBadge).join('')+'</span>'
}
const radarLimit=stats=>Math.max(20,Math.ceil((Math.max(...stats)+2)/5)*5)
function radarPoint(i,r,cx,cy){
  return [cx+r*Math.sin(i*2*Math.PI/5),cy-r*Math.cos(i*2*Math.PI/5)]
}
// 人物、灵兽五维与部位精华共用相同方向的五轴网格。
function radarPlot(stats,top,cx,cy,radius,future,after=false){
  const pos=(i,r)=>radarPoint(i,r,cx,cy).join(' ')
  const polygon=scale=>stats.map((_,i)=>pos(i,scale(i))).join(' ')
  const shape=a=>polygon(i=>a[i]/top*radius)
  const mesh=[.25,.5,.75,1].map(t=>'<polygon points="'+polygon(()=>radius*t)+'"/>').join('')
  const rays=stats.map((_,i)=>'<path d="M'+cx+' '+cy+'L'+pos(i,radius)+'"/>').join('')
  const dots=(future||stats).map((n,i)=>{
    const [x,y]=radarPoint(i,n/top*radius,cx,cy)
    return '<circle r="2.8" cx="'+x+'" cy="'+y+'"/>'
  }).join('')
  return '<g class="mesh">'+mesh+rays+'</g><polygon class="actual" points="'+shape(stats)+'"/>'+
    (future?'<polygon class="projected" points="'+shape(future)+'"/>':'')+
    '<g class="'+(after?'after':'dots')+'">'+dots+'</g>'
}
function radar(stats,future,large=false){
  const label=stats.map((n,i)=>attributes[i]+' '+n).join('，')
  const titles=attributes.map((k,i)=>{
    if(!large){
      const [x,y]=[[100,17],[175,55],[145,140],[55,140],[25,55]][i]
      return '<text text-anchor="middle" x="'+x+'" y="'+y+'">'+k+
        '<tspan class="axisNum" '+(i===0?'dx="4"':'x="'+x+'" dy="18"')+'>'+stats[i]+'</tspan></text>'
    }
    const [x,y]=radarPoint(i,i===0?64:i===1||i===4?74:66,100,78)
    return `<text text-anchor="middle" x="${x}" y="${y+(i===0?4:6)}">${k}</text>`
  }).join('')
  return `<svg class="radar" viewBox="0 0 200 ${large?151:165}" role="img" aria-label="五维雷达图，${label}">
    ${radarPlot(stats,radarLimit(stats),100,78,50,future,large&&future)}${titles}</svg>`
}
function vitalPanel(p){
  const life=p.age?ring('寿元',...p.age):''
  if(!p.meters)return '<div class="brief">'+life+statusLine(p)+'</div>'
  return '<div class="rings">'+ring('气血',p.meters[0],p.meters[1])+ring('灵气',p.meters[2],p.meters[3])+
    ring('修为',p.meters[4],100,p.practice)+life+'</div>'
}
const trials=['','水','水土','木水火','金木水火','金木水火土']
function previewRoot(p){
  const s=p.elements&&trials[view.trial]
  return s?{...p,elements:s,root:s+' · '+rootLabel(s)}:p
}
function foundations(p){
  p=previewRoot(p)
  const label=p.elements?rootLabel(p.elements):p.rootGrade
  const root=label?'<div class="originLink"><span>灵根</span>'+(p.elements?rootMarks(p.elements):'')+
    '<b>'+esc((p.variant||'')+label)+'</b></div>':''
  const entries=Object.entries(p.effects||{})
  const wide=entries.some(([k,v])=>k.length>2||String(v).length>6)
  const effects=entries.length?'<span class="traits'+(wide?' wide':'')+'">'+entries.map(([k,v])=>
    '<span class="effect">'+traitIcon(k)+'<span>'+k+'</span><b>'+v+'</b></span>').join('')+'</span>':''
  const body=p.body?constitution(p,effects):''
  const action=p.id==='su'&&!canSpend(p)&&p.unspent?'<span class="spend">'+icon('plus')+'加点 '+p.unspent+'</span>':''
  const graph=p.stats?button('inspect:五维',radar(p.stats)+action,'aria-haspopup="dialog" title="查看五维'+(action?'与加点':'')+'"','graph'):''
  return '<div class="origins"><div class="lines">'+root+body+'</div>'+graph+'</div>'
}
function lockedTraits(p){
  return (p.effects?Object.entries(p.effects):[]).map(([name,v])=>
    '<div class="fixedEffect">'+icon('lock')+'<span>'+name+' <b>'+v+'</b></span><small>程序词条 · 只读</small></div>').join('')
}
// 编辑页继续显示锁定的程序词条。
function traitIcon(name){
  const symbol={'命中':'aim','闪避':'evade','伤害':'edge','受伤倍率':'body','修炼速度':'orbit'}[name]
  return icon(symbol||'修为')
}
marks.aim='M16 2v8m0 12v8M2 16h8m12 0h8M16 5a11 11 0 1 0 .1 0ZM16 13l3 3-3 3-3-3Z'
marks.evade='M4 28Q10 10 28 4l-2 10-7 3 4 2q-4 6-14 5M4 28l16-15M4 13l3-3m-4 8 3-3'
marks.edge='m11 18 12-14 6-1-1 6-14 12M7 14l11 11M4 28l8-8m-8 4 4 4M15 17 25 7'
function constitution(p,effects){
  const turned=view.bodyBack
  const grade=p.grade?'<small>'+p.grade+'</small>':''
  const front=button('bodyBack','<span class="originLink"><span>体质</span><b>'+p.body+'</b>'+grade+'</span>'+effects,
    'title="翻看体质描述" aria-description="翻看体质描述"','constitution')
  const prose=[p.bodyDesc,p.traitText].filter(Boolean).map(s=>'<p>'+s+'</p>').join('')||'<p>暂无体质描述。</p>'
  const back='<header><h3>'+button('bodyFront',p.body,'aria-label="翻回'+p.body+'的正面"')+'</h3></header>'+
    '<div class="backText" tabindex="0" role="region" aria-label="'+p.body+'的体质描述">'+prose+'</div>'
  return '<div class="bodyCard"><div class="turning'+(turned?' turned':'')+'">'+
    '<div class="faceFront" '+(turned?'inert':'')+'>'+front+'</div>'+
    '<section class="faceBack" '+(turned?'':'inert')+'>'+back+'</section></div></div>'
}
// 加点只预览本次增量。已分配点数、五维和资源以酒馆结算后的快照为准。
function projected(p,delta){
  const stats=p.stats.map((n,i)=>n+delta[i])

  return {stats,hp:p.meters[1]+Math.floor(p.scale*(10+stats[1])/10)-Math.floor(p.scale*(10+p.stats[1])/10),mana:p.meters[3]+Math.floor(p.scale*(10+stats[2])/10)-Math.floor(p.scale*(10+p.stats[2])/10)}
}
function canSpend(p){
  if(p.id!=='su')return '仅主角可分配突破点数。'
  if(historical())return '本楼为历史快照，只可查阅。'
  if(view.scene==='fight')return '交战中无法加点。'
  if(!p.meters[0]||p.age[0]>=p.age[1])return '气血耗尽或寿尽，无法加点。'
  return ''
}
function pointsView(p,delta){
  const reason=canSpend(p),used=register.sum(delta),left=(p.unspent??0)-used
  const next=reason?null:projected(p,delta)
  const bars=attributes.map((s,i)=>{
    const n=delta[i]
    const controls=reason?'':smallButton('subtract:'+i,'minus','撤回'+s,n?'':'disabled')+
      '<strong>+'+n+'</strong>'+smallButton('add:'+i,'plus','增加'+s,left&&n<p.limits[i]?'':'disabled')
    return `<div><span>${s}</span><b>${p.stats[i]}</b>${controls}${reason?'':'<b class="result">'+next.stats[i]+'</b>'}</div>`
  }).join('')
  const note=p.id!=='su'?'':'<p role="status">'+(reason||'待分配 '+p.unspent+' 点。可分次分配。')+'</p>'
  return '<div class="inset points">'+
    '<div class="allocate"><div>'+radar(p.stats,used?next.stats:null,true)+'<div class="legend">当前五维'+(used?'<span>分配后</span>':'')+'</div></div>'+
    '<div class="addList">'+(reason?'':heading('剩余 '+left+' 点','<span>本次 +'+used+'</span>'))+bars+'</div></div>'+
    note+
    (reason?'':'<p class="predict">气血上限 '+num(next.hp)+'　灵气上限 '+num(next.mana)+'</p>')+'</div>'+
    (reason?'':'<footer><small>仅填入指令，发送后结算。</small>'+button('clear','撤回本次',used?'':'disabled')+button('commit','确认加点',used?'':'disabled','apply')+'</footer>')
}

const inspector=(()=>{
  const dialog=document.querySelector('#inspect')
  let mode,person,delta,trigger,dirty=false,reset=false
  function current(){return valley.cast(view.scene,view.local).find(p=>p.id===person)}
  function paint(preferred,focus){
    const p=current(),edit=mode==='编辑'
    if(mode==='天地灵宝')return showRelic(dialog,p)
    const gear=mode==='随行'?escort.panel(p,preferred):mode==='装备'?outfit.panel(p,preferred):null
    if((mode==='随行'||mode==='装备')&&!gear)return
    const title=gear?gear.title:edit?'修改资料':mode==='五维'&&p.id==='su'?'五维加点':['战斗配置','人物重要性'].includes(mode)?mode:mode==='配方'?view.craft+' · 已学配方':mode+'详情'
    const body=gear?gear.body:edit?editForm(p,preferred):mode==='五维'?pointsView(p,delta):
      mode==='配方'?study.recipe(p,typeof preferred==='number'?preferred:0):
      mode==='功法'?study.detail(p):mode==='战斗配置'?study.plan(p):knownInfo(p,mode)
    if(!body)return
    dialog.dataset.mode=gear?.mode||mode
    dialog.innerHTML='<header><h2 id="panelTitle">'+title+'</h2><span>'+p.name+'</span>'+
      (edit?folioDelete.entry():'')+smallButton('dismiss','close','关闭')+'</header>'+body
    if(edit)folioDelete.bind(dialog,p,preferred,()=>dirty||illustrations.changed()||illustrations.reading()||illustrations.pending())
    if(gear?.mode==='随行名册')escort.search(dialog,p)
    else if(mode==='随行')escort.refresh(dialog,p)
    if(mode==='配方')study.batch(dialog,0)
    if(!dialog.open)dialog.showModal()
    if(focus){
      const target=dialog.querySelector('[data-key="'+focus+'"]:not(:disabled)')||
        dialog.querySelector('[data-key="commit"]:not(:disabled)')||dialog.querySelector('button')
      target.focus({preventScroll:true})
    }
  }
  function open(k,id,from,section){
    if(k==='编辑'&&historical())return
    person=id;mode=k;trigger=from;delta=attributes.map(()=>0);dirty=reset=false
    paint(section||(view.tab==='详情'?'人物':view.tab))
  }
  function close(msg=''){
    dirty=false
    illustrations.release()
    dialog.close()
    dialog.replaceChildren()
    const top=document.querySelector('.artRows')?.scrollTop
    draw(trigger,msg)
    if(top!=null&&document.querySelector('.artRows'))document.querySelector('.artRows').scrollTop=top
    if(msg)showFeedback()
  }
  function dismiss(){
    if(illustrations.pending())return
    if((dirty||illustrations.changed())&&!confirm('放弃本次未保存的修改？'))return
    close()
  }
  dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss()})
  dialog.addEventListener('change',e=>{
    if(mode==='随行'&&e.target.matches('select'))escort.refresh(dialog,current(),e.target.name)
    if(e.target.id==='localArt')illustrations.choose(e.target.files[0])
  })
  dialog.addEventListener('input',e=>{
    if(e.target.id==='allySearch')return escort.search(dialog,current())
    if(mode==='随行'&&e.target.matches('input'))escort.refresh(dialog,current())
    if(mode!=='编辑'||e.target.id==='localArt'||e.target.id==='cropZoom')return
    dirty=true
    e.target.removeAttribute('aria-invalid')
  })
  dialog.addEventListener('submit',async e=>{
    e.preventDefault()
    if(historical()||illustrations.pending()||illustrations.reading())return
    if(mode==='随行'&&e.target.id==='allyArtForm'){
      if(illustrations.changed())close(await illustrations.save())
      return
    }
    if(mode!=='编辑')return
    const previous=register.current(person).data.elements
    const msg=await saveChanges(e.target,person,reset)
    if(!msg)return
    if(reset||previous!==register.current(person).data.elements)view.trial=''
    const note=illustrations.changed()?await illustrations.save():''
    close(msg+note)
  })
  dialog.addEventListener('click',e=>{
    if(mode==='天地灵宝'&&e.target===dialog){
      const b=dialog.getBoundingClientRect()
      if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dismiss()
      return
    }
    const key=e.target.closest('button[data-key]')?.dataset.key
    if(!key)return
    e.stopPropagation()
    const [action,arg]=key.split(/:(.*)/s)
    const p=current()
    if(action==='dismiss')return dismiss()
    if(mode==='人物重要性'&&action==='grade'&&!historical()){
      const choices=npcSample.orders(p,valley.cast(view.scene,view.local))
      const command=choices[Number(arg)]?.[1]
      if(command){close();fillActionDraft(command)}
      return
    }
    if(action==='defaultArt'||action==='cancelArt'||action==='sampleArt')return illustrations.reset(action==='defaultArt',action==='sampleArt')
    if(mode==='随行'){
      if(action==='allyPick'){
        escort.select(Number(arg))
        trigger='ally:'+view.ally
        return close()
      }
      if(action==='allyFilter')return escort.search(dialog,p,arg)
      if(action==='allyReset'){
        const input=dialog.querySelector('#allySearch')
        input.value='';input.focus()
        return escort.search(dialog,p,'全部')
      }
      if(action==='ration')escort.refresh(dialog,p,arg)
      if(action==='allyConfirm'){
        const command=escort.refresh(dialog,p)
        if(command){close();fillActionDraft(command)}
      }
      return
    }
    if(mode==='装备'){
      if(action==='gear')paint(arg,key)
      if(action==='gearChange'){
        const result=outfit.change(p,arg)
        if(result){
          trigger=view.tab==='行囊'?pack.afterEquip(p.gear[view.slot][5]?.id):'equip:'+view.slot
          close(result)
        }
      }
      return
    }
    if(mode==='配方'){
      if(action==='makeRecipe'){
        const command=study.recipeCommand(p,+arg,dialog)
        if(command){
          close()
          fillActionDraft(command)
        }
        return
      }
      if(action==='selectRecipe')paint(+arg,key)
      if(action==='batchDown'||action==='batchUp')study.batch(dialog,action==='batchUp'?1:-1)
      return
    }
    if(mode==='功法'&&action==='toggleMove'&&Number(arg)===view.move){
      const message=study.change(view.move)
      if(message)close(message)
      return
    }
    if(action==='section'){switchSection(arg);return}
    if(action==='reset'&&!historical()&&mode==='编辑'){
      if(!confirm('撤销本次编辑和未保存的换图？'))return
      const seed=register.current(person).seed, form=dialog.querySelector('form')
      for(const f of register.fields(seed)){
        const val=register.read(seed,f.path)??''
        if(f.kind==='elements'){
          for(const c of form.querySelectorAll('[name="elements"]'))c.checked=val.includes(c.value)
        }else form.querySelector('[name="'+f.path+'"]').value=val
      }
      illustrations.reset()
      dirty=false;reset=true
      form.querySelector('#editHelp').textContent='已撤销本次编辑。'
      return
    }
    if(mode!=='五维'||canSpend(p))return
    const i=+arg
    if(action==='add'&&register.sum(delta)<p.unspent&&delta[i]<p.limits[i])delta[i]++
    if(action==='subtract'&&delta[i]>0)delta[i]--
    if(action==='clear')delta.fill(0)
    if(action==='commit'){
      const n=register.sum(delta)
      if(!n||n>p.unspent||delta.some((v,j)=>v<0||v>p.limits[j]))return
      const changes=attributes.flatMap((name,j)=>delta[j]?[name+' +'+delta[j]]:[])
      close()
      fillActionDraft('我分配五维点数，'+changes.join('、')+'。')
      return
    }
    const scroll=dialog.querySelector('.points').scrollTop
    paint('',key)
    dialog.querySelector('.points').scrollTop=scroll
  })
  window.addEventListener('beforeunload',e=>{
    if(dirty||illustrations.changed()){e.preventDefault();e.returnValue=''}
  })
  return {open,active:()=>dialog.open}
})()
