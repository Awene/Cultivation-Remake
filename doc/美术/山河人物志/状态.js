// 叙述状态与只读效果一起展示。角标表示层数，不能统一换算成剩余轮数。
function conditions(p){
  const hurt=p.status==='轻伤'
  const story=p.status?[{name:p.status,text:p.statusText,glyph:hurt?'injury':'note',type:hurt?'减益':'近况'}]:[]
  return [...story,...(p.conditions||[])]
}

const conditionArt={
  injury:'<path fill="currentColor" stroke="none" d="M6 30 19 9l4-1Zm5 5L28 6l5-2ZM20 35l12-20 3-1Z"/><path d="M7 17q3-3 4-8 6 8 1 11c-3 2-6 0-5-3Z" fill="currentColor"/>',
  frost:'<path d="M20 4v32M6 12l28 16M6 28l28-16M15 8l5 5 5-5M15 32l5-5 5 5M7 18l7-2-2-7M33 22l-7 2 2 7M33 18l-7-2 2-7M7 22l7 2-2 7"/><path fill="currentColor" d="M20 14l5 3v6l-5 3-5-3v-6Z"/>',
  lotus:'<path class="fill" d="M20 31Q9 19 20 6q11 13 0 25ZM18 31Q5 31 4 16q10 2 14 15ZM22 31Q35 31 36 16 26 18 22 31Z"/><path d="M11 20 10 11l6 4m13 5 1-9-6 4M6 28q14 13 28 0"/><path stroke="none" fill="currentColor" d="m20 13 3 8-3 7-3-7Z"/>',
  shield:'<path class="fill" d="M20 4q5 5 14 6-1 17-14 26Q7 27 6 10q9-1 14-6Z"/><path d="M20 9q5 4 9 4-1 10-9 17-8-7-9-17 4 0 9-4Z"/><path fill="currentColor" d="m20 14 3 5-3 5-3-5Z"/>',
  note:'<path d="M19 32C7 29 13 14 32 6c-3 17-5 22-13 26ZM9 35q6-10 15-17M14 29l1-6m3 2 6-2"/>',
  bleed:'<path class="fill" d="M20 4C17 14 9 17 9 25a11 11 0 1 0 22 0c0-8-8-11-11-21Z"/><path d="M14 24q0 6 6 7"/>',
  feather:'<path class="fill" d="M8 31Q9 11 34 5l-4 10-6 3 4 1q-6 8-11 8l2 2-11 2Z"/><path d="M6 35q10-15 22-23m-6 6-1-6m-4 11 6-1"/>',
  blade:'<path class="fill" d="M12 24 27 7l8-2-2 8-17 15Z"/><path d="M7 21l12 12m-6-6-8 8m14-15L31 9M7 14l2-5 2 5-2 4Z"/>'
}
// 角标最多保留到四位数字，万以上向下取位。详情、辅助文本和编辑页使用原始层数。
function stackLabel(n){
  if(n<10000)return String(n)
  const [unit,mark]=n>=1e12?[1e12,'万亿']:n>=1e8?[1e8,'亿']:[1e4,'万']
  const precision=n<unit*100?10:1
  return Math.floor(n/(unit/precision))/precision+mark
}
function conditionIcon(entry){
  const art=conditionArt[entry.glyph]||conditionArt.note
  const count=entry.layers>1?'<i class="'+(entry.layers>=1000?'many':'')+'">'+stackLabel(entry.layers)+'</i>':''
  const sign=entry.type==='增益'?'M4 12 9 7l5 5':entry.type==='减益'?'M4 7l5 5 5-5':''
  return '<span class="effectIcon" aria-hidden="true"><svg viewBox="0 0 40 40">'+art+'</svg>'+
    (sign?'<svg class="sign" viewBox="0 0 18 18"><path d="'+sign+'"/></svg>':'')+count+'</span>'
}
function statusLine(p){
  const list=conditions(p)
  if(!list.length)return ''
  const items=list.map((entry,i)=>{
    const hint=entry.type+' · '+entry.name+(entry.layers?' · '+num(entry.layers)+' 层':'')
    const note=list.length===1&&entry.text?'<span class="singleNote">'+entry.text+'</span>':''
    return button('condition:'+i,conditionIcon(entry)+'<span class="effectName">'+entry.name+'</span>'+note,
      'aria-label="'+hint+'"'+(entry.layers>=1000?' title="'+hint+'"':'')+' data-kind="'+entry.type+'" data-glyph="'+entry.glyph+'" aria-controls="effectReading"'+expanded(false),'effectButton')
  }).join('')
  return '<div class="conditionBar" role="group" aria-label="人物状态，共 '+list.length+' 项" style="--total:'+list.length+'">'+
    smallButton('slide:prev','prev','向左查看状态','disabled')+'<div class="effectTrack">'+items+'</div>'+
    smallButton('slide:next','right','向右查看状态')+
    '<section class="effectReading" id="effectReading" aria-live="polite" hidden></section></div>'
}
function conditionDetail(entry){
  const layer=entry.layers?' · '+num(entry.layers)+' 层':''
  const cause=entry.source?'<small>来源　'+entry.source+'</small>':''
  return '<div class="effectText" data-kind="'+entry.type+'"><header><h3>'+entry.name+'</h3><span>'+entry.type+layer+'</span>'+
    smallButton('hideEffect','close','收起状态详情')+'</header><p>'+entry.text+'</p>'+cause+'</div>'
}

// 状态在人物卡内切换。只有横向放不下时才留出两侧箭头。
const statusStrip=(()=>{
  let track,drag
  const reader=()=>document.getElementById('effectReading')
  const selected=()=>track?.querySelector('[aria-expanded=true]')
  const observer=new ResizeObserver(sync)
  function sync(){
    if(!track)return
    const end=track.scrollWidth-track.clientWidth
    track.previousElementSibling.disabled=track.scrollLeft<1
    track.nextElementSibling.disabled=track.scrollLeft>=end-1
  }
  function mount(){
    observer.disconnect()
    drag=null
    track=document.querySelector('.effectTrack')
    if(!track)return
    observer.observe(track)
    track.addEventListener('scroll',()=>{
      sync()
      const active=selected()
      if(!active)return
      const item=active.getBoundingClientRect(),bar=track.getBoundingClientRect()
      if(item.right<=bar.left||item.left>=bar.right)hide()
    })
    sync()
  }
  function hide(focus=false){
    const active=selected()
    if(!active)return false
    active.setAttribute('aria-expanded','false')
    reader().hidden=true
    if(focus)active.focus({preventScroll:true})
    return true
  }
  function toggle(i){
    const target=track?.children[i]
    if(!target)return
    const open=selected()===target
    hide()
    if(open)return
    const p=valley.cast(view.scene,view.local).find(x=>x.id===view.person)
    reader().innerHTML=conditionDetail(conditions(p)[i])
    reader().hidden=false
    target.setAttribute('aria-expanded','true')
    target.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  function slide(dir){
    hide()
    const step=track.firstElementChild.getBoundingClientRect().width
    track.scrollBy({left:(dir==='prev'?-1:1)*step,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'})
  }
  function navigate(event){
    if(!event.target.closest('.conditionBar')||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return false
    event.preventDefault()
    const buttons=[...track.children]
    const i=buttons.indexOf(event.target)
    const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:
      Math.min(buttons.length-1,Math.max(0,i+(event.key==='ArrowRight'?1:-1)))
    const reading=selected()
    buttons[next].focus({preventScroll:true})
    buttons[next].scrollIntoView({block:'nearest',inline:'nearest'})
    if(reading&&reading!==buttons[next])toggle(next)
    return true
  }
  // 触屏和触控板用原生滚动。鼠标拖动超过阈值才捕获指针，普通点击仍落到图标。
  function start(e){
    if(e.pointerType==='touch'||e.button!==0||!track||!track.contains(e.target))return
    drag={x:e.clientX,offset:track.scrollLeft,id:e.pointerId}
  }
  function move(e){
    if(drag?.id!==e.pointerId)return
    const dx=drag.x-e.clientX
    if(!drag.moved){
      if(Math.abs(dx)<6)return
      drag.moved=true
      track.setPointerCapture(e.pointerId)
      track.classList.add('dragging')
      hide()
    }
    track.scrollLeft=drag.offset+dx
  }
  function end(e){
    if(drag?.id!==e.pointerId)return
    const moved=drag.moved
    drag=null
    track.classList.remove('dragging')
    return moved
  }
  return {mount,hide,toggle,slide,navigate,start,move,end}
})()
function fixedConditions(p){
  if(!p.conditions?.length)return ''
  return '<div class="fixedEffect fixedConditions">'+icon('lock')+'<span>'+
    p.conditions.map(x=>x.name+' ×'+num(x.layers)).join('　')+'</span><small>程序状态 · 只读</small></div>'
}
