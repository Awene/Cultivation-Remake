// 单次生产结算。输入、产出与熟练度均由调用方传入；不查现有背包或重新结算。
// receipt 可独立使用。缺少同次完整定义就仅呈现原回执。
;(() => {
'use strict'
const fmt=v=>typeof v==='number'?v.toLocaleString('zh-CN',{maximumFractionDigits:6}):v
const elements=['金','木','水','火','土']
function make(parent,tag,cls,text){
  const e=document.createElement(tag)
  e.className=cls
  if(text!=null)e.textContent=text
  parent.append(e)
  return e
}
function button(parent,cls,label,fn){
  const b=make(parent,'button',cls)
  b.type='button'
  b.setAttribute('aria-label',label)
  b.onclick=fn
  return b
}
function icon(parent,item,size){
  parent.insertAdjacentHTML('beforeend',RemakeIcons.icon(item,{size}))
}
const grade=item=>[item.大境界,item.品质&&item.品质+'品'].filter(Boolean).join(' · ')
const types={process_material:'加工',craft_item:'试制',craft_batch:'复刻',evolve_equipment:'改铸'}
const labelOf=e=>e.名称||e.状态||''
function effects(item,full=false){
  if(!full&&item.效果简述)return [item.效果简述]
  if(Array.isArray(item.效果说明)&&item.效果说明.length)return item.效果说明
  const lines=[]
  for(const t of item.触发效果||[]){
    if(t.吸血)lines.push((full?t.触发+'，':'')+'吸血 '+t.吸血)
  }
  const e=item.效果
  if(e?.恢复气血!=null)lines.push('恢复气血 '+fmt(e.恢复气血))
  if(e?.施加状态)lines.push(labelOf(e.施加状态)+' '+e.施加状态.层数+' 层')
  for(const s of e?.附加状态||[])lines.push(labelOf(s)+' '+s.层数+' 层')
  if(e?.突破门槛)lines.push(e.突破门槛+'必需丹药')
  return lines
}
function essence(item){
  const v=item.五行精华
  if(!v)return ''
  const parts=elements.filter(k=>v[k]>0)
  return parts.length<=2?parts.map(k=>k+' '+fmt(v[k])).join('　'):'精华合计 '+fmt(parts.reduce((sum,k)=>sum+v[k],0))
}
function integrity(parent,value){
  if(value==null)return
  const group=make(parent,'span','pr-integrity')
  make(group,'span','','完整度 '+value)
  const track=make(group,'span','pr-meter')
  make(track,'span','').style.width=Math.min(100,Math.max(0,value))+'%'
}
function details(entries,start,origin){
  const container=origin.getRootNode().host?origin.closest('.production'):document.body
  const dialog=make(container,'dialog','pr-dialog')
  dialog.setAttribute('aria-label','本次生产的物品详情')
  const body=make(dialog,'div','pr-sheet')
  const close=button(dialog,'pr-close','关闭物品详情',()=>dialog.close())
  close.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5 19 19M5 19 19 5"/></svg>'
  close.autofocus=true
  const content=make(body,'div','pr-content')
  const switches=make(body,'div','pr-switches')
  switches.setAttribute('role','group')
  switches.setAttribute('aria-label','本次物品')
  for(const entry of entries){
    const b=button(switches,'pr-switch','查看'+entry.label+entry.item.名称,()=>select(entry))
    icon(b,entry.item,25)
    make(b,'span','',entry.label+' · '+entry.item.名称)
  }
  switches.hidden=entries.length<2
  function select(entry){
    const {item,label,quantity}=entry
    const v=item.五行精华
    for(const [i,b] of [...switches.children].entries())b.setAttribute('aria-pressed',String(entries[i]===entry))
    content.replaceChildren()
    content.dataset.rank=item.品质
    if(entry.renderDetail){
      content.scrollTop=dialog.scrollTop=0
      entry.renderDetail(content,entry)
      return
    }
    const top=make(content,'header','pr-sheet-head')
    icon(top,item,96)
    const title=make(top,'div','pr-sheet-title')
    make(title,'div','pr-kind',[label,item.器型名,item.形式||item.子类||item.类型,grade(item)].filter(Boolean).join('　'))
    const name=make(title,'h2','',item.名称)
    if(quantity!=null)make(name,'small','',' × '+fmt(quantity))
    integrity(title,item.完整度)
    const inner=make(content,'div','pr-sheet-body')
    const info=effects(item,true)
    if(item.消耗)info.push('施用消耗　'+item.消耗.replace(/[:：]\s*/,' '))
    if(item.制造加成!=null)info.push('制造加成 '+(item.制造加成>0?'+':'')+item.制造加成+'%')
    if(info.length){
      const effectsLine=make(inner,'div','pr-spec')
      for(const text of info)make(effectsLine,'span','',text)
    }
    if(v){
      const total=elements.reduce((n,k)=>n+(v[k]||0),0)
      const head=make(inner,'div','pr-ess-head')
      make(head,'h3','','五行精华')
      make(head,'span','','合计 '+fmt(total))
      const bar=make(inner,'div','pr-spectrum')
      bar.setAttribute('aria-hidden','true')
      const list=make(inner,'dl','pr-five')
      for(const k of elements){
        const segment=make(bar,'span','')
        segment.dataset.elem=k
        segment.style.flexGrow=v[k]||0
        elementValue(list,k,fmt(v[k]||0))
      }
    }
    if(item.攻击动作)for(const [k,v] of Object.entries(item.攻击动作))make(inner,'div','pr-action',k+'　'+v)
    if(item.描述)make(inner,'p','pr-desc',item.描述)
    dialog.scrollTop=0
  }
  content.setAttribute('aria-live','polite')
  select(start)
  dialog.addEventListener('close',()=>dialog.remove(),{once:true})
  dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
  dialog.showModal()
}
function elementValue(row,k,text){
  const entry=make(row,'div','')
  entry.dataset.elem=k
  make(entry,'dt','',k)
  make(entry,'dd','',text)
}
function link(parent,entry,list,cls){
  const b=button(parent,cls,'查看'+entry.label+entry.item.名称+'详情',()=>details(list,entry,b))
  b.setAttribute('aria-haspopup','dialog')
  b.dataset.rank=entry.item.品质
  return b
}
function inspect(b){
  b.insertAdjacentHTML('beforeend','<svg class="pr-lens" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.8"/><path d="m15 15 6 6M7 10h6m-3-3v6"/></svg>')
}
function itemCard(parent,entry,list){
  const {item,quantity}=entry
  const b=link(parent,entry,list,'pr-item')
  icon(b,item,84)
  const body=make(b,'span','pr-info')
  const name=make(body,'span','pr-name',item.名称)
  if(quantity!=null)make(name,'b','pr-qty','×'+fmt(quantity))
  make(body,'span','pr-grade',grade(item))
  const hint=effects(item)[0]||essence(item)
  if(hint)make(body,'span','pr-effect',hint)
  integrity(body,item.完整度)
  inspect(b)
}
function ingredients(parent,mats,list){
  const grid=make(parent,'div','pr-mats')
  if(mats.length>3)grid.classList.add('pr-many')
  for(const [i,entry] of mats.entries()){
    const b=link(grid,entry,list,'pr-material')
    if(!i)make(b,'span','pr-primary','主')
    icon(b,entry.item,48)
    make(b,'span','pr-mat-name',entry.item.名称)
    make(b,'span','pr-mat-qty','×'+fmt(entry.quantity))
  }
}
function flowArrow(parent,text){
  const part=make(parent,'div','pr-arrow')
  make(part,'span','',text)
  part.insertAdjacentHTML('beforeend','<svg viewBox="0 0 112 24" aria-hidden="true"><path fill="currentColor" d="M1 12Q61 9 88 11L79 5Q96 11 110 12Q91 14 79 20L88 13Q45 14 1 12Z"/><path d="M12 7H56M26 17H62" stroke="currentColor" stroke-width=".8"/><path fill="currentColor" d="m64 7 5-2 5 2-5 2z"/></svg><i></i>')
}
function verdict(d){
  if(d.reason)return ['中断','danger']
  if(d.tool==='process_material'){
    if(d.success)return [d.element&&d.result.名称===d.mats[0].名称?'提纯成功':'加工成功','good']
    const original=d.mats[0]
    return [d.result.大境界!==original.大境界?'加工失败 · 降境':d.result.品质!==original.品质?'加工失败 · 降品':'加工失败','danger']
  }
  if(!d.count)return ['未制成','danger']
  if(d.tool==='evolve_equipment')return [d.operations.join('、')==='修复'?'修复完成':'改铸完成','good']
  if(d.count<d.planned)return ['部分制成','warn']
  return [d.newRecipe?'新方入册':'制成','good']
}
function header(root,d,rich){
  const header=make(root,'header','pr-heading')
  if(rich&&d.skill)make(header,'span','pr-stamp',d.skill)
  make(header,'h2','',d.receipt.标题)
  if(rich){
    const [result,cls]=verdict(d)
    make(header,'span','pr-verdict '+cls,result)
  }
  const meta=make(header,'span','pr-time')
  meta.insertAdjacentHTML('beforeend','<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 2h16M4 22h16M6 2c0 9 5 8 5 10s-5 1-5 10m12-20c0 9-5 8-5 10s5 1 5 10M8 7h8M8 19l4-3 4 3"/></svg>')
  make(meta,'span','',d.receipt.经过时间)
  if(rich&&d.rounds!=null)make(meta,'span','','完炉 '+fmt(d.rounds)+' 次')
}
function compare(box,d){
  const a=d.mats[0], b=d.result
  if(!a?.五行精华||!b?.五行精华)return
  if(!elements.some(k=>a.五行精华[k]!==b.五行精华[k]))return
  const dl=make(box,'dl','pr-five pr-changes')
  dl.setAttribute('aria-label','五行精华变化')
  for(const k of elements){
    const old=a.五行精华[k]||0,now=b.五行精华[k]||0
    if(old||now)elementValue(dl,k,old===now?fmt(now):fmt(old)+' → '+fmt(now))
  }
}
function summary(box,d,list,mats){
  if(d.operations){
    const lines=make(box,'div','pr-steps')
    make(lines,'span','pr-key',d.result?'工序':'原定工序')
    make(lines,'span','',d.operations.join('、'))
    if(mats.length&&d.paid){
      const cost=make(lines,'div','pr-cost')
      make(cost,'span','pr-key','耗材')
      for(const m of mats){
        const b=link(cost,m,list,'pr-inline')
        icon(b,m.item,24)
        make(b,'span','',m.item.名称+' ×'+m.quantity)
      }
    }
  }
  if(d.recipe){
    const ledger=make(box,'div','pr-recipe')
    const title=make(ledger,'span','')
    icon(title,{类型:'配方',名称:d.recipe},23)
    make(title,'span','',(d.newRecipe?'掌握':'依方')+'《'+d.recipe+'》')
    for(const a of d.aids||[])make(ledger,'span','pr-aid',a.类型+' · '+a.名称+' +'+(Math.round(a.分数*1e4)/1e4)+' 分')
  }
  if(d.furnace){
    const f=d.furnace
    make(box,'div','pr-recipe',f.来源+' · 完炉必成'+(f.倍数===2?' · 产量翻倍':'')+(f.专用?' · 灵炉专方':''))
  }
  if(d.tool==='process_material'&&d.result)compare(box,d)
  if(d.reason||(d.count<d.planned&&!d.operations)){
    const warning=make(box,'div','pr-loss')
    if(d.reason)make(warning,'strong','',d.reason+'中断')
    if(d.operations)make(warning,'span','',d.paid?'已投材料无法收回，原装备保留':'原装备保留')
    else if(d.tool==='process_material')make(warning,'span','','原料保留')
    else{
      make(warning,'span','','计划 '+d.planned+' 件，制成 '+d.count+' 件')
      make(warning,'span','','每种素材已用 '+d.paid+' 份')
      const inputs=d.plannedInputs??d.planned
      if(inputs>d.paid)make(warning,'span','','各有 '+(inputs-d.paid)+' 份未投')
      if(d.count>0&&!d.reason&&d.receipt.变化.some(t=>t.includes('未达稳定复刻门槛')))make(warning,'span','','未达稳定复刻门槛')
    }
  }
  for(const line of d.extras||[])if(line!==d.reason)make(box.querySelector('.pr-loss')||box,'span','pr-other',line)
  if(!d.growth&&d.gain!=null)make(box,'div','pr-growth',d.skill+'熟练度 +'+fmt(d.gain))
  if(d.growth){
    const g=d.growth
    const row=make(box,'div','pr-growth')
    make(row,'span','pr-key',d.skill+'熟练度')
    make(row,'span','pr-values',fmt(g.原值)+' → '+fmt(g.新值))
    make(row,'strong',d.gain?'good':'','+'+fmt(d.gain))
    const breakDown=make(row,'span','pr-breakdown')
    if(g.研发所得){
      make(breakDown,'span','','实践 +'+fmt(g.实践所得))
      make(breakDown,'span','','首次研发 +'+fmt(g.研发所得))
    }else{
      if(g.首件效率!=null)make(breakDown,'span','','首件效率 '+Math.round(g.首件效率*10000)/100+'%')
      if(g.余量)make(breakDown,'span','','结转余量 '+fmt(g.余量))
    }
  }
}
function draw(host,d,options={}){
  host.replaceChildren()
  const root=make(host,'section','pr-panel')
  root.setAttribute('aria-label',d.receipt.标题)
  const rich=!!(types[d.tool]&&d.mats?.length&&d.mats.every(m=>m?.名称)&&
    Number.isFinite(d.paid)&&Number.isFinite(d.count)&&(!d.count||d.result?.名称)&&
    (d.tool!=='evolve_equipment'||(d.asset?.名称&&d.operations?.length))&&
    (d.tool!=='process_material'||d.result||d.reason))
  if(!rich){
    root.classList.add('pr-brief')
    header(root,d,false)
    for(const line of d.receipt.变化)make(root,'p','pr-line',line)
    return
  }
  root.dataset.shop=d.skill==='炼器'?'forge':'studio'
  root.dataset.status=verdict(d)[1]
  header(root,d,true)
  const mats=d.mats.map((item,i)=>({item,label:i?'辅材':'主材',quantity:d.paid}))
  const original=d.asset&&{item:d.asset,label:'原装备'}
  const target=d.result&&{item:d.result,label:d.asset?'改铸后':'产物',quantity:d.asset?null:d.count}
  const list=[original,...mats,target].filter(Boolean)
  // 嵌入页可提供自己的只读内容，切换、关闭和焦点仍由同一个弹窗管理。
  if(options.renderDetail)for(const entry of list)entry.renderDetail=options.renderDetail
  if(options.replay){
    const items={mats,original,target,inspect:entry=>details(list,entry,host),effects,essence}
    const player=options.replay.mount(host,d,options.trace,options,items)
    if(player)return player
  }
  const body=make(root,'div','pr-body')
  const flow=make(body,'div','pr-flow')
  if(original)itemCard(flow,original,list)
  else if(mats.length===1)itemCard(flow,mats[0],list)
  else ingredients(flow,mats,list)
  flowArrow(flow,d.reason?'中断':d.operations?.length===1?d.operations[0]:d.element&&d.mats[0].名称===d.result?.名称?'提纯':types[d.tool])
  if(target)itemCard(flow,target,list)
  else{
    const empty=make(flow,'div','pr-empty')
    make(empty,'strong','',d.asset?'原装备保留':'未制成物品')
    make(empty,'span','',d.asset?'完整度 '+d.asset.完整度+'，未改变':d.reason||(d.tool==='craft_item'?'未获得新配方':'本次未获得成品'))
  }
  summary(body,d,list,mats)
}
function animate(root,enabled){
  const panels=root.querySelectorAll('.pr-panel:not(.pr-brief,[data-mode])')
  for(const panel of panels)panel.classList.remove('pr-play')
  if(!enabled||matchMedia('(prefers-reduced-motion: reduce)').matches)return
  void root.offsetWidth
  for(const panel of panels)panel.classList.add('pr-play')
}
globalThis.RemakeProduction=Object.freeze({draw,animate})
})()
