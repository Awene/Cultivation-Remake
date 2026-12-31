// 生产回放读取同一次行动的公开快照。每帧从炉次表恢复累计值，倒放、拖动或重播都不会再次结算。
;(()=>{
'use strict'
const assetRoot=globalThis.document?.currentScript?.src||globalThis.document?.baseURI
const fmt=n=>n.toLocaleString('zh-CN',{maximumFractionDigits:4})
const plus=n=>(n>0?'+':'')+fmt(n)
const clamp=n=>Math.max(0,Math.min(1,n))
const duration=s=>[Math.floor(s/3600)+'小时',Math.floor(s%3600/60)+'分',s%60+'秒'].filter(x=>!x.startsWith('0')).join('')||'0秒'
const palette={金:'#ffdb78',水:'#78c9ff',木:'#7deab7',火:'#ff874d',土:'#e8ad78',混沌:'#e1a1ff'}
const glyphs={
  start:'M7 4 20 12 7 20Z', pause:'M8 5v14M16 5v14', back:'M5 5v14M19 5 9 12l10 7z', forward:'M19 5v14M5 5l10 7-10 7z',
  again:'M3 5v6h6M3.5 10a8.5 8.5 0 1 1 1 7',
  book:'M3 4h18M3 20h18M5 2v20M19 2v20M9 9h6M9 14h6',
  lens:'M15 15l6 6M4 10a6 6 0 1 1 12 0 6 6 0 1 1-12 0M7 10h6M10 7v6'
}
function symbol(name){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('aria-hidden','true')
  svg.setAttribute('class','cr-glyph cr-'+name)
  const path=document.createElementNS(svg.namespaceURI,'path')
  path.setAttribute('d',glyphs[name])
  svg.append(path)
  return svg
}
function el(parent,tag,cls,text){
  const node=document.createElement(tag)
  node.className=cls
  if(text!=null)node.textContent=text
  parent.append(node)
  return node
}
function btn(parent,cls,label,click,sym,iconOnly=false){
  const b=el(parent,'button',cls)
  b.type='button'
  if(sym)b.append(symbol(sym))
  if(iconOnly){b.setAttribute('aria-label',label);b.title=label}
  else b.append(label)
  b.onclick=click
  return b
}
const pressed=(b,on)=>b.setAttribute('aria-pressed',String(on))
const art=(parent,item,size)=>parent.insertAdjacentHTML('beforeend',RemakeIcons.icon(item,{size}))
const kindOf=d=>d.tool==='process_material'?'material':d.skill==='炼器'?'forge':d.skill==='制符'?'seal':'pill'
const grade=m=>m.大境界+' · '+m.品质+'品'
const unitOf=d=>d.result?.形式==='丹药'?'枚':d.result?.形式==='符箓'?'张':d.result?.类型==='武器'?'柄':d.tool==='process_material'?'份':'件'
const status=(d,b)=>b.interrupted?'stop':!b.count?'fail':d.tool==='process_material'&&!d.success?'down':'ok'
function conclusion(d){
  if(d.reason)return d.reason+'中断'
  if(!d.count)return '试制未成'
  if(d.asset)return d.operations.join('')==='修复'?'修复完成':'改铸完成'
  if(d.tool==='process_material'){
    if(!d.success)return d.result.大境界!==d.mats[0].大境界?'降境得材':
      d.result.品质!==d.mats[0].品质?'降品得材':'加工失败 · 已至最低档'
    return d.result.名称===d.mats[0].名称?'提纯成功':'加工成功'
  }
  if(d.count<d.planned)return '部分制成'
  return d.newRecipe?'新方入册':'炼制完成'
}
function valid(d,trace){
  const bs=trace?.batches
  if(!bs?.length||!trace.check||!d.mats?.length||!d.skill||!d.planned||d.count&&!d.result)return false
  if(d.tool==='process_material'&&(!d.result?.五行精华||!d.mats[0]?.五行精华||!d.element))return false
  const sum=k=>bs.reduce((v,b)=>v+(b[k]||0),0)
  return sum('count')===d.count&&sum('paid')===d.paid&&sum('seconds')===trace.seconds&&sum('gain')===(d.gain||0)
}
const inputs=d=>d.plannedInputs??d.planned
function schedule(d,trace){
  const frames=[]
  const kind=kindOf(d),steps=trace.batches,unit=unitOf(d)
  let paid=0,count=0,gain=0,seconds=0,time=0
  for(const [i,b] of steps.entries()){
    const outcome=status(d,b)
    const add=(phase,label,span,note)=>{
      const frame={start:time,end:Math.round((time+span)*100)/100,phase,label,i,outcome,b,paid,count,gain,seconds,note}
      frames.push(frame)
      time=frame.end
    }
    const first=i===0
    const op=({pill:'凝丹',forge:d.asset?'改铸':'锻打',seal:'运笔',material:d.mats[0].名称===d.result?.名称?'提纯':'研磨'})[kind]
    const c=trace.check
    const intro=first&&d.asset?d.asset.名称+' · '+d.operations.join('、'):d.mats.length===1?d.mats[0].名称+' ×'+b.paid:d.mats.length+' 味材料，各投 '+b.paid+' 份'
    add('feed',first?'投料':'添料',first?1.85:1.35,intro)
    paid+=b.paid
    const boost=d.aids?.length
    const check=b.kind==='复刻'&&i?'单炉可制 '+trace.capacity+' '+unit+'，本炉投 '+b.paid+' 份':
      d.furnace?d.furnace.来源+'　表现 '+plus(c.score)+' → '+plus(d.furnace.终表现)+'　完炉必成':
      '能力 '+fmt(c.ability)+'　门槛 '+fmt(c.threshold)+'　表现 '+plus(c.score)
    add('work',op,first?(boost?3.6:2.85):2.1,check)
    const settle=b.interrupted?d.reason+'，本次投料未收回'+(d.asset?'，原装备保留':''):
      !b.count?'试制失败，余下 '+(inputs(d)-paid)+' 份未投':
      d.asset?d.asset.名称+' → '+d.result.名称+'　完整度 '+d.asset.完整度+' → '+d.result.完整度:
      kind==='material'?grade(d.mats[0])+' → '+grade(d.result):
      d.result.名称+' ×'+b.count+(b.gain!=null?'　'+d.skill+'熟练度 +'+b.gain:'')
    add('finish',b.interrupted?'中断':!b.count?'未成':({pill:'开炉',forge:'淬火',seal:'成符',material:'取材'})[kind],2.1,settle)
    seconds+=b.seconds
    count+=b.count
    gain+=b.gain||0
    if(i===steps.length-1){
      add('gain','结算',1.8,conclusion(d))
    }
  }
  return frames
}
function snapshot(frame,p){
  const {phase,b}=frame
  const fed=phase==='feed'&&p>=.58
  const hit=phase==='finish'&&p>=.33
  return {paid:frame.paid+(fed?b.paid:0),count:frame.count+(hit?b.count:0),gain:frame.gain+(hit?b.gain||0:0),seconds:frame.seconds+(hit?b.seconds:0),hit}
}
const exact=n=>n.toLocaleString('zh-CN',{maximumFractionDigits:6})
const carryText=n=>exact(Math.floor(n*1e6)/1e6)
const elements=['金','木','水','火','土']
const total=m=>elements.reduce((s,k)=>s+(m.五行精华[k]||0),0)
function changes(d){
  const a=d.mats[0].五行精华,b=d.result.五行精华
  return elements.filter(k=>a[k]!==b[k]).map(k=>[k,fmt(a[k]||0)+' → '+fmt(b[k]||0)])
}
function balance(d,trace){
  const parts=[]
  const part=(text,cls='',element)=>parts.push({text,cls,element})
  if(d.tool==='process_material'){
    const delta=changes(d)
    if(!delta.length)part('五行精华未变')
    for(const [k,label] of delta)part(k+' '+label,'element',k)
  }
  if(d.recipe){
    part((d.newRecipe?'掌握':'依方')+'《'+d.recipe+'》','recipe')
    for(const a of d.aids||[])part(a.类型+' · '+a.名称+' '+plus(a.分数)+' 分')
  }
  if(d.furnace)part(d.furnace.来源+(d.furnace.倍数===2?' · 产量翻倍':'')+(d.furnace.专用?' · 灵炉专方':''),'process')
  if(d.operations)part((d.reason?'原定工序　':'工序　')+d.operations.join('、'),'process')
  if(d.reason||d.count<d.planned){
    if(d.asset)part(d.paid?'原装备保留，已投材料消耗':'原装备保留','loss')
    else if(d.tool!=='process_material'){
      if(d.reason)part('中断这炉已耗每种 '+trace.batches.at(-1).paid+' 份','loss')
      else if(!d.count)part('未获得新配方','loss')
      if(inputs(d)>d.paid)part('每种剩 '+(inputs(d)-d.paid)+' 份未投','loss')
      if(d.receipt.变化.some(s=>s.includes('未达稳定复刻门槛')))part('未达稳定复刻门槛','loss')
    }
  }
  for(const line of d.extras||[])if(line!==d.reason)part(line,'loss')
  const g=d.growth
  if(g){
    if(g.研发所得)part('实践 +'+fmt(g.实践所得)+'　首次研发 +'+fmt(g.研发所得),'practice')
    else if(g.首件效率!=null)part('首件效率 '+fmt(g.首件效率*100)+'%','practice')
    if(g.余量&&!g.研发所得)part('结转余量 '+carryText(g.余量))
  }
  return parts
}
function buildLedger(body,d,trace,select){
  const c=trace.check,m=trace.math
  const row=(k,v,cls='')=>{
    const r=el(body,'div','cr-detail '+cls)
    el(r,'span','',k)
    el(r,'span','',v)
  }
  const group=title=>el(body,'h3','',title)
  const note=text=>el(body,'p','cr-note',text)
  const add=n=>n===0?'':(n>0?' + ':' − ')+exact(Math.abs(n))
  const op=d.tool==='craft_batch'?'复刻':d.asset?'改铸':d.tool==='process_material'?'加工':'试制'
  const summary=el(body,'div','cr-equation')
  for(const [label,n] of [['能力',c.ability],['门槛',c.threshold],['表现',c.score]]){
    const cell=el(summary,'span','')
    el(cell,'small','',label)
    el(cell,'b',label==='表现'?c.score<0?'cr-negative':'cr-positive':'',label==='表现'?plus(n):exact(n))
  }
  group('能力')
  if(m){
    row(d.skill+'判定分','5 × log₁₀('+fmt(m.base)+' + 20 × '+fmt(m.skill)+' ÷ '+m.divisor+')，四舍五入得 '+m.skillScore)
    note('境界基数 '+fmt(m.base)+'，开工前'+d.skill+'熟练度 '+fmt(m.skill)+'。')
  }else row('基础能力',fmt(c.ability-c.aid))
  if(c.tool)row('器具辅助',plus(c.tool))
  for(const a of d.aids||[])row(a.类型+' · '+a.名称,'+'+exact(a.分数))
  if(c.aid)row('合计',exact(c.ability-c.aid)+' + '+exact(c.aid)+' = '+exact(c.ability))
  group(op+'判定')
  if(m){
    row('主材境界',d.mats[0].大境界+'　5 × '+m.realm+' = '+5*m.realm)
    row('品质难度',m.grade+'品　+'+m.gradeCost)
    if(m.impurity)row('杂质难度','+'+exact(m.impurity))
    if(c.resonance)row('材料共鸣','共鸣系数 '+exact(m.ring)+'，门槛'+add(-c.resonance))
    if(c.extra)row('多项改铸','附加难度 +'+fmt(c.extra))
    if(m.discount)row(op+'减难','−'+fmt(m.discount))
    row('门槛',5*m.realm+add(m.gradeCost)+add(m.impurity)+add(-c.resonance)+add(c.extra)+add(-m.discount)+' = '+exact(c.threshold))
  }
  row('表现',exact(c.ability)+' − '+exact(c.threshold)+' = '+exact(c.ability-c.threshold)+'，向下取整得 '+plus(c.score),c.score<0?'cr-negative':'cr-positive')
  if(d.tool==='process_material'){
    const old=d.mats[0],now=d.result
    row('处理结果',(d.success?'成功':'失败')+'　'+grade(old)+' → '+grade(now),d.success?'cr-positive':'cr-negative')
    if(m?.transfer){
      const contributions=Object.entries(m.transfer)
      if(contributions.length){
        row('转入'+d.element+'精华',contributions.map(([k,v])=>k+' '+fmt(v)).join(' + ')+' = '+fmt(contributions.reduce((s,[,v])=>s+v,0)))
        note('其余每行按原量的 40% 四舍五入，非零时最少转移 1 点。')
      }else row('五行转移','原料已是纯'+d.element+'，无需转移')
      if(!d.success)note('失败先降一品，已经是凡品时改降一境。按新上限等比收缩，取整后的差额按小数余数补齐。')
      row('精华总量',fmt(total(old))+' → '+fmt(total(now))+'　'+grade(now)+'上限 '+fmt(m.cap))
    }
    for(const [k,v] of changes(d))row(k+'精华',v)
  }else if(m?.repeat!=null){
    row('复刻判定','门槛 '+exact(c.threshold+m.discount-m.repeatDiscount)+'，表现 '+plus(m.repeat)+(m.repeat>=0?'，可以复刻':'，无法稳定复刻'))
  }
  if(d.furnace){
    const f=d.furnace
    row(f.来源,'完炉必成，表现 '+plus(c.score)+' → '+plus(f.终表现)+(f.倍数===2?'，每份成品 ×2':''))
    if(d.result)row('炉炼成品',f.原品+'品 → '+d.result.品质+'品，词条预算再加 '+f.预算加成+'%')
  }
  if(trace.quality){
    const q=trace.quality
    row('制造加成','工艺 '+q.craft+' 档、材料 '+q.material+' 档，取较低档 × 10% = '+plus(q.bonus)+'%')
  }
  if(trace.capacity&&trace.batches.some(b=>b.kind==='复刻'))row('复刻炉量',trace.baseCapacity+' → '+trace.capacity+' '+unitOf(d))
  if(d.operations)row(d.reason?'计划工序':'合并工序',d.operations.join('、')+'，只投一次料')
  note('数值最多显示六位小数，判定取自本次试算。')
  group('投料与产出')
  const table=el(body,'table','cr-table')
  const th=el(el(table,'thead',''),'tr','')
  for(const label of ['工序','用时','每种耗料','产出','熟练度'])el(th,'th','',label).scope='col'
  const rows=el(table,'tbody','')
  trace.batches.forEach((batch,i)=>{
    const tr=el(rows,'tr','')
    btn(el(tr,'td',''),'cr-to-batch',(i+1)+' · '+batch.kind,()=>select(i))
    el(tr,'td','',duration(batch.seconds))
    el(tr,'td','',batch.paid)
    el(tr,'td',batch.interrupted?'cr-negative':'',batch.interrupted?'中断':batch.count)
    el(tr,'td','',batch.gain!=null?'+'+batch.gain:'—')
  })
  if(trace.batches.length>1)row('累计','每种消耗 '+d.paid+' 份，制成 '+d.count+' '+unitOf(d))
  if(d.reason)row('中断',d.reason+'，原定 '+duration(trace.plannedSeconds)+'，实际 '+duration(trace.seconds),'cr-negative')
  if(inputs(d)>d.paid)row('未投材料','每种 '+(inputs(d)-d.paid)+' 份')
  if(d.growth){
    const g=d.growth
    group(d.skill+'熟练度')
    if(m?.basis){
      row('首件效率',fmt(m.basis)+' ÷ ('+fmt(m.basis)+' + '+fmt(g.原值)+') ≈ '+exact(g.首件效率*100)+'%')
      row('首件实践',exact(m.practice)+' × '+exact(g.首件效率)+' ≈ '+exact(m.practice*g.首件效率))
      if(m.invention)row('首创奖励',exact(m.invention)+' × '+exact(g.首件效率)+' ≈ '+exact(m.invention*g.首件效率))
      if(m.carry)row('上次余量',carryText(m.carry))
      note('每件按当时熟练度计算效率，实践所得的小数累积到下一件。'+(g.研发所得?'首次研发沿用开工前的效率。':'')+'余量按回执截取六位小数。')
    }
    row('实践所得','+'+g.实践所得)
    if(g.研发所得)row('首次研发','+'+g.研发所得)
    row('结算',fmt(g.原值)+' → '+fmt(g.新值)+'　+'+d.gain,'cr-positive')
    if(g.余量)row('结转余量',carryText(g.余量))
    if(trace.batches.length>1)el(body,'p','cr-note','逐炉显示本次熟练度的构成，整次行动只入账一次。')
  }
  group('原始回执')
  for(const line of d.receipt.变化)el(body,'p','pr-line',line)
  if(m)note('演算使用当次离线试算记录。原始回执只保留正文接口返回的变化。')
}

function mount(host,d,trace,options,items){
  const root=host.querySelector('.pr-panel:not(.pr-brief)')
  if(!root||!valid(d,trace))return
  const kind=kindOf(d),frames=schedule(d,trace),unit=unitOf(d)
  const full=frames.at(-1).end
  const multi=trace.batches.length>1
  const material=kind==='material'
  const heading=root.querySelector('.pr-heading')
  const tabs=el(heading,'div','cr-tabs')
  const controls=[
    ['replay','回放','start'],['receipt','演算','book']
  ]
  tabs.setAttribute('role','group')
  tabs.setAttribute('aria-label','生产记录')
  const views=controls.map(([v,label,sym])=>btn(tabs,'cr-tab',label,()=>{if(v!==active)view(v,true)},sym))
  const receipt=el(root,'div','cr-ledger')
  buildLedger(receipt,d,trace,i=>{
    view('replay',true)
    seekBatch(i)
    run.focus({preventScroll:true})
    root.scrollIntoView({block:'nearest'})
  })
  const screen=el(root,'div','cr-screen')
  screen.dataset.kind=kind
  const stage=el(screen,'div','cr-stage')
  const scenery=el(stage,'div','cr-scenery')
  const painting=el(scenery,'img','cr-painting')
  painting.alt=''
  painting.width=1659
  painting.height=948
  painting.src=options.painting?.(kind)??new URL('../生产加工/画稿/'+({pill:'金炉',seal:'书符',forge:'锻台',material:'玉臼'})[kind]+'.webp',assetRoot).href
  screen.style.setProperty('--painting','url("'+painting.src+'")')
  scenery.setAttribute('aria-hidden','true')
  const canvas=el(stage,'canvas','cr-effects')
  canvas.setAttribute('aria-hidden','true')
  const ctx=canvas.getContext('2d')
  const left=el(stage,'div','cr-left')
  el(left,'div','cr-side-title',d.asset?'原器与耗材':kind==='pill'?'入炉材料':'所用材料')
  const list=el(left,'div','cr-list')
  const {original,target:product,mats:ingredients,inspect,effects,essence}=items
  const invoke=entry=>()=>{
    pause()
    inspect(entry)
  }
  const itemButtons=[]
  function makeEntry(item,key,base){
    const b=btn(list,'cr-mat','',invoke(base))
    b.setAttribute('aria-label','查看'+item.名称+'本次结算详情')
    b.setAttribute('aria-haspopup','dialog')
    art(b,item,42)
    const info=el(b,'span','cr-mat-info')
    el(info,'span','cr-mat-name',item.名称)
    const amount=el(info,'span','cr-mat-count')
    if(key<0||material){
      el(info,'span','cr-rank',grade(item))
      if(key<0)el(info,'span','cr-trait',effects(item)[0])
    }
    if(key<0)amount.textContent='原装备'
    else itemButtons.push({b,amount})
    return b
  }
  if(d.asset)makeEntry(d.asset,-1,original)
  d.mats.forEach((m,i)=>makeEntry(m,i,ingredients[i]||original))
  const bottom=el(left,'div','cr-base')
  const source=el(bottom,'span','cr-base-text')
  const leftBar=el(el(bottom,'span','cr-bar'),'i','')
  const right=el(stage,'div','cr-right')
  el(right,'div','cr-side-title',d.asset?'改铸结果':'本次所得')
  const empty=el(right,'div','cr-wait')
  el(empty,'span','cr-orbit')
  const emptyText=el(empty,'span','cr-waiting')
  const target=product||d.asset&&original
  const result=target?btn(right,'cr-item','',invoke(target)):null
  let qty
  if(result){
    const item=d.result||d.asset
    result.setAttribute('aria-label','查看'+item.名称+'本次结算详情')
    result.setAttribute('aria-haspopup','dialog')
    art(result,item,58)
    const text=el(result,'span','cr-yield')
    el(text,'strong','',item.名称)
    qty=el(text,'span','cr-quantity')
    const trait=effects(item)[0]
    if(trait)el(text,'span','cr-trait',trait)
  }
  const gauges=el(right,'div','cr-base')
  const made=el(gauges,'span','cr-base-text')
  const rightBar=el(el(gauges,'span','cr-bar'),'i','')
  const gain=el(gauges,'span','cr-skill')
  const stageTop=el(stage,'div','cr-topline')
  const beat=el(stage,'span','cr-word')
  const subtitle=el(stage,'span','cr-subword')
  const transit=el(stage,'div','cr-transit')
  transit.setAttribute('aria-hidden','true')
  const floating=d.mats.map(m=>{
    const wrap=el(transit,'div','cr-flight')
    art(wrap,m,40)
    return wrap
  })
  const loot=el(transit,'div','cr-loot')
  if(d.result)art(loot,d.result,68)
  const seal=el(transit,'span','cr-fail')
  const costJump=el(transit,'span','cr-change cr-change-cost')
  const gainJump=el(transit,'span','cr-change cr-change-gain')
  const action=el(screen,'div','cr-strip')
  const settled=el(action,'div','cr-settled')
  for(const {text,cls,element} of balance(d,trace)){
    const item=el(settled,'span','cr-fact '+cls)
    if(cls==='recipe')art(item,{类型:'配方',名称:d.recipe},22)
    if(element){
      const k=el(item,'b','',element)
      k.style.color=palette[element]
      item.append(text.slice(1))
    }else item.append(text)
  }
  const note=el(action,'div','cr-note-line')
  const headline=el(note,'strong','')
  const description=el(note,'span','')
  btn(action,'cr-detail-btn','细看',()=>{
    view('receipt',true)
    views[1].focus({preventScroll:true})
    heading.scrollIntoView({block:'nearest'})
  },'lens')
  const player=el(screen,'div','cr-player')
  const transport=el(player,'div','cr-transport')
  const before=btn(transport,'cr-prev','上一段',()=>seek(index-1),'back',true)
  const run=btn(transport,'cr-play','播放',()=>playing?pause():start(),'start',true)
  const after=btn(transport,'cr-next','下一段',()=>seek(index+1),'forward',true)
  const timeline=el(player,'div','cr-track')
  const scale=el(timeline,'div','cr-track-line')
  const fill=el(scale,'div','cr-progress')
  for(const f of frames){
    const tick=el(scale,'span',f.phase==='feed'?'cr-break':'')
    tick.style.left=(100*f.start/full)+'%'
  }
  const slider=el(timeline,'input','cr-seek')
  Object.assign(slider,{type:'range',min:0,max:full,step:.01,value:0})
  slider.setAttribute('aria-label','定位制作过程')
  slider.oninput=()=>{pause();jump(Number(slider.value))}
  const timer=el(player,'span','cr-timer')
  const rates=el(player,'div','cr-speeds')
  rates.setAttribute('role','group')
  rates.setAttribute('aria-label','回放速度')
  const speeds=[.5,1,2]
  const speedButtons=speeds.map(rate=>btn(rates,'',rate+'×',()=>setRate(rate)))
  const rail=el(screen,'div','cr-steps')
  rail.setAttribute('role','group')
  rail.setAttribute('aria-label','定位工序')
  const steps=frames.map((f,j)=>{
    const b=btn(rail,'cr-step','',()=>seek(j))
    const text=multi&&f.phase==='feed'?'第'+(f.i+1)+'炉':f.label
    el(b,'span','',text)
    const info=f.phase==='gain'?(d.gain!=null?'熟练 +'+d.gain:conclusion(d)):
      f.phase==='feed'?'各耗 '+f.b.paid:f.phase==='work'?f.b.kind:
      f.b.interrupted?d.reason:f.b.count?'得 '+f.b.count+' '+unit:'无产出'
    el(b,'small','',info)
    b.setAttribute('aria-label',(multi?'第'+(f.i+1)+'炉，':'')+f.label+'，'+info)
    return b
  })
  const announce=el(screen,'span','cr-sr')
  announce.setAttribute('role','status')
  const colors=material?Object.entries(d.mats[0].五行精华).filter(([,n])=>n).map(([k])=>palette[k]):
    d.mats.map(m=>palette[RemakeIcons.ref(m).element]||'#ffce68')
  let active,playing=false,enabled=options.enabled!==false,rate=1,time=0,index=0,raf=0,prev=0,lastKey='',w=0,h=0,cy=0,artHeight=0,lastMode
  const coord=[]
  function measure(){
    if(active!=='replay'||!host.isConnected)return
    const bounds=stage.getBoundingClientRect()
    if(!bounds.width||!bounds.height)return
    const small=bounds.width<=630
    const bg=scenery.getBoundingClientRect()
    w=bounds.width;h=bounds.height
    cy=bg.top-bounds.top+bg.height/2
    artHeight=bg.height
    coord.length=0
    for(const obj of itemButtons){
      const r=obj.b.firstElementChild.getBoundingClientRect()
      coord.push([r.left-bounds.left+r.width/2,r.top-bounds.top+r.height/2])
    }
    const dpr=Math.min(2,window.devicePixelRatio||1)
    canvas.width=Math.round(w*dpr)
    canvas.height=Math.round(h*dpr)
    ctx.setTransform(dpr,0,0,dpr,0,0)
    if(small!==lastMode){lastMode=small;lastKey=''}
    jump(time)
  }
  function animate(f,p){
    if(!w||!h)return
    ctx.clearRect(0,0,w,h)
    const {phase,outcome}=f
    const dim=artHeight/Math.min(h,260*w/340)
    RemakeCraftFX.paint(ctx,{w,h,t:time,p:phase==='gain'?p*.82:p,kind,phase,outcome,colors,cy,scale:dim})
    for(const [i,wrap] of floating.entries()){
      const q=clamp((p-i*.09)/.59)
      const on=phase==='feed'&&q>0&&q<1
      wrap.hidden=!on
      if(!on||!coord[i])continue
      const [x,y]=coord[i]
      const a=q*q*(3-2*q)
      const rise=Math.sin(q*Math.PI)
      const dx=x+(w/2-x)*a+rise*(lastMode?i*18-24:0)
      const dy=y+(cy-y)*a-rise*(lastMode?28:48+16*i)
      wrap.style.transform='translate('+dx+'px,'+dy+'px) translate(-50%,-50%) scale('+(1.03+.24*rise-.77*a)+') rotate('+(q*32-12)+'deg)'
      wrap.style.opacity=clamp((1-q)*5)*clamp(q*8)
    }
    const reveal=phase==='finish'?clamp((p-.26)/.32):phase==='gain'?1:0
    const success=outcome==='ok'||outcome==='down'
    loot.hidden=!success||!reveal
    seal.hidden=success||!reveal
    const shown=success?loot:seal
    if(reveal){
      const s=(.4+.6*reveal+.2*Math.sin(reveal*Math.PI))*Math.min(1.25,artHeight/260)
      shown.style.transform='translate(-50%,-50%) scale('+s+')'
      shown.style.opacity=reveal
    }
    const float=(item,q)=>{
      item.hidden=q<0||q>=1
      if(!item.hidden){
        item.style.opacity=Math.min(clamp(q*7),clamp(3.8*(1-q)))
        item.style.transform='translate(-50%,'+(-24*q)+'px) scale('+(.92+.14*Math.sin(q*Math.PI))+')'
      }
    }
    float(costJump,phase==='feed'?(p-.58)/.42:-1)
    float(gainJump,phase==='finish'?(p-.33)/.67:-1)
    const flash=phase==='finish'?clamp(1-Math.abs(p-.36)*6):0
    scenery.style.setProperty('--shade',reveal*.42)
    scenery.style.setProperty('--glow',flash*.42)
    fill.style.transform='scaleX('+time/full+')'
    slider.value=time
    steps[index].style.setProperty('--elapsed',p*100+'%')
  }
  function update(f,p){
    const {phase,b,i,outcome}=f
    const {paid,count,gain:earned,hit}=snapshot(f,p)
    const done=phase==='gain'
    const passed=done||hit
    const lost=outcome==='fail'||outcome==='stop'
    const work=phase==='work'
    const early=work&&p<.49&&!i
    const stamp=phase==='gain'?conclusion(d):phase==='feed'?b.kind+'投料':
      work?({pill:'炉火凝丹',seal:'落笔成纹',material:'淬炼精华',forge:d.asset?'锤炼旧器':'百炼成锋'})[kind]:
      !hit?'收势':lost||outcome==='down'?conclusion(d):({pill:'丹成',seal:'符成',material:'得材',forge:d.asset?'改铸完成':'剑成'})[kind]
    const key=[index,paid,hit,early,time>=full].join('/')
    if(key===lastKey)return
    lastKey=key
    const received=count>0||!!(d.asset&&lost&&passed)
    stage.dataset.phase=phase
    stage.dataset.tone=passed?outcome:'ok'
    stageTop.textContent=done&&d.rounds!=null?'完炉 '+d.rounds+' 次':multi?'第 '+(i+1)+' 炉 · '+b.kind:d.operations?d.operations.length+' 道工序':d.tool==='craft_batch'?'按方复刻':d.receipt.标题
    beat.textContent=stamp
    seal.textContent=outcome==='fail'?'未成':'中断'
    costJump.textContent='各 −'+b.paid
    gainJump.textContent=lost?'损耗 '+b.paid:material&&d.element?
      d.element+' '+plus(d.result.五行精华[d.element]-d.mats[0].五行精华[d.element]):
      b.gain?d.skill+' +'+b.gain:'熟练度 +0'
    const q=trace.quality,c=trace.check
    const aids=(d.aids||[]).map(a=>a.名称+' '+plus(a.分数)).join('　')
    const facts=early?(aids||[c.tool?'器具辅助 '+plus(c.tool):'',c.extra?'工序难度 '+plus(c.extra):'',c.resonance?'共鸣减难 '+fmt(c.resonance):''].filter(Boolean).join('　')):''
    const extra=work?(early&&facts?'辅助已计入能力':q&&!i?'工艺 '+q.craft+' 档 · 材料 '+q.material+' 档 · 加成 '+plus(q.bonus)+'%':
      d.operations?d.operations.join('、'):material?'炼器表现 '+plus(c.score):'本炉投料 '+b.paid+' 份'):
      phase==='feed'?'每种 −'+b.paid:
      !passed?'':done?'历时 '+d.receipt.经过时间:
      lost?(d.asset?'原装备保留':'本炉无产出'):d.asset?d.result.名称:d.result.名称+' ×'+b.count
    subtitle.textContent=extra
    if(hit&&d.asset&&d.result){
      const old=effects(d.asset)[0],now=effects(d.result)[0]
      if(old&&now&&old!==now)subtitle.textContent=old+' → '+now
    }
    if(hit&&d.newRecipe&&!i&&d.growth?.研发所得)subtitle.textContent='首次研发 +'+d.growth.研发所得+' · 实践 +'+(b.gain-d.growth.研发所得)
    itemButtons.forEach(({amount},j)=>{
      amount.textContent=material?essence(d.mats[0]):(j?'辅':'主')+'材 '+(paid?'−'+paid:'未投')
    })
    source.textContent=material?'消耗 '+paid+' 份':'每种已耗 '+paid+' / '+inputs(d)
    leftBar.style.transform='scaleX('+paid/inputs(d)+')'
    if(result){
      result.hidden=!received
      qty.textContent=d.asset?grade(d.result||d.asset):'×'+count+'　'+grade(d.result)
    }
    empty.hidden=!!received
    emptyText.textContent=passed&&lost?'未得成品':work?'炼制中':'待出炉'
    made.textContent=d.asset?'完整度 '+d.asset.完整度+(received?' → '+(d.result||d.asset).完整度:''):
      material?(received?'精华合计 '+fmt(total(d.result)):'原料精华 '+fmt(total(d.mats[0]))):
      '已制 '+count+' / '+d.planned+' '+unit
    rightBar.style.transform='scaleX('+(d.asset?(received&&d.result?d.result.完整度:d.asset.完整度)/100:material&&received?total(d.result)/total(d.mats[0]):count/d.planned)+')'
    if(material){
      const parts=elements.filter(k=>d.result.五行精华[k]>0)
      if(received&&parts.length===1)made.textContent=parts[0]+'精华 '+fmt(total(d.result))
      gain.textContent=received?essence(d.result):'目标 · '+d.element
      gain.hidden=received&&parts.length!==2
    }else{
      gain.replaceChildren(d.skill+'熟练度')
      el(gain,'b','', ' +'+fmt(earned))
      if(done&&d.growth)el(gain,'span','cr-values',fmt(d.growth.原值)+' → '+fmt(d.growth.新值))
    }
    settled.hidden=!done
    note.hidden=done
    headline.textContent=done?'结算':phase==='feed'?'投料':work?facts?'助力':'判定':hit?(lost?'损耗':'所得'):'收势'
    description.textContent=facts||(phase==='finish'&&!hit?'本炉历时 '+duration(b.seconds):f.note)
    before.disabled=index===0
    after.disabled=index===frames.length-1
    const pos=(index+1)+' / '+frames.length
    timer.textContent=pos
    slider.setAttribute('aria-valuetext',pos+'　'+stamp)
    steps.forEach((e,k)=>pressed(e,k===index))
    if(!playing||time>=full)announce.textContent=stamp+'，'+(done?settled.innerText:description.textContent)
  }

  function sync(){
    const ended=time>=full
    const name=playing?'暂停':ended?'重新播放':'播放'
    run.setAttribute('aria-label',name)
    run.title=name
    run.replaceChildren(symbol(playing?'pause':ended?'again':'start'))
    run.disabled=!enabled
    for(const b of speedButtons)b.disabled=!enabled
  }
  function setRate(value){
    rate=speeds.includes(value)?value:1
    speedButtons.forEach((b,i)=>pressed(b,speeds[i]===rate))
    if(active)options.onRate?.(rate)
  }
  function jump(value){
    time=Math.min(full,Math.max(0,value))
    const j=frames.findIndex(f=>f.end>time)
    const next=j<0?frames.length-1:j
    if(next!==index||!lastKey){
      const b=steps[next]
      if(b.offsetLeft<rail.scrollLeft||b.offsetLeft+b.offsetWidth>rail.scrollLeft+rail.clientWidth)
        rail.scrollLeft=b.offsetLeft-(rail.clientWidth-b.offsetWidth)/2
      index=next
    }
    const f=frames[index],p=clamp((time-f.start)/(f.end-f.start))
    update(f,p)
    animate(f,p)
    if(!playing)sync()
  }
  function tick(now){
    if(!playing)return
    if(!host.isConnected||active!=='replay'){pause();return}
    const dt=Math.min(.12,Math.max(0,now-prev)/1000)
    prev=now
    jump(time+dt*rate)
    if(time>=full)pause()
    else raf=requestAnimationFrame(tick)
  }
  function pause(){
    playing=false
    document.removeEventListener('visibilitychange',visibility)
    cancelAnimationFrame(raf)
    sync()
  }
  function start(){
    if(!enabled||active!=='replay')return
    pause()
    if(time>=full)jump(0)
    playing=true
    document.addEventListener('visibilitychange',visibility)
    sync()
    prev=performance.now()
    raf=requestAnimationFrame(tick)
  }
  function seek(k){
    const f=frames[k]
    if(!f)return
    pause()
    jump(f.phase==='gain'?full:f.start+(f.end-f.start)*(f.phase==='feed'?.86:f.phase==='finish'?.64:.79))
  }
  function seekBatch(i){
    seek(frames.findIndex(f=>f.i===i&&f.phase==='finish'))
  }
  function view(v,user=false){
    pause()
    const initial=!active
    active=v==='receipt'?'receipt':'replay'
    root.dataset.mode=active
    views.forEach((b,i)=>pressed(b,controls[i][0]===active))
    screen.hidden=active!=='replay'
    receipt.hidden=active!=='receipt'
    if(active==='replay'){
      measure()
      if((!enabled&&!time)||(initial&&options.atEnd))jump(full)
      else if(initial||user&&time===0)start()
    }else{
      receipt.querySelectorAll('tbody tr').forEach((r,i)=>r.classList.toggle('cr-current',i===frames[index].i))
    }
    if(user)options.onView?.(active)
  }
  function motion(on){
    enabled=on
    if(!enabled)pause()
    else if(active==='replay'&&!options.atEnd)start()
    sync()
  }
  function restart(){
    pause()
    jump(0)
    view('replay',true)
  }
  const resize=new ResizeObserver(measure)
  resize.observe(stage)
  const visibility=()=>{if(document.hidden)pause()}
  setRate(options.rate)
  view(options.view)
  return {restart,motion,pause,destroy(){
    pause()
    resize.disconnect()
  }}
}
globalThis.RemakeCraftReplay=Object.freeze({mount,schedule,snapshot,balance})
})()
