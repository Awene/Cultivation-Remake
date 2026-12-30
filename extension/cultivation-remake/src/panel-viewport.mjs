import { recentReplies } from './history.mjs'
import { eventState, restoreEvents } from '../ui/prose/present.mjs'

// TT 决定哪些正文在 DOM 里。扩展只回收自己的面板，不移除正文、当前焦点或楼末状态栏。
const cards='.remake-event,.remake-time-panel,.remake-character,.remake-items,.remake-battle-panel,.remake-reincarnation,[data-cr-check]'
export function panelViewport({st,area,bound,render,rendered}){
  if(!area || typeof IntersectionObserver!=='function')return null
  const mounted=new Map()
  let frame=false
  function schedule(){
    if(frame)return
    frame=true
    requestAnimationFrame(sync)
  }
  const observer=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      const row=mounted.get(target)
      if(row)row.near=isIntersecting
    }
    schedule()
  },{root:area,rootMargin:'600px 0px'})

  function sync(){
    frame=false
    const active=bound()
    const hot=active?recentReplies(st.chat):[]
    const visible=new Set()
    const load=[],unload=[]
    if(active)for(const el of area.querySelectorAll('.mes[mesid] .mes_text')){
      const i=Number(el.closest('[mesid]').getAttribute('mesid'))
      const msg=st.chat[i]
      const panels=msg?.variables?.[msg.swipe_id??0]?.remake_meta?.panels
      if(!panels || msg.is_user || msg.is_system)continue
      visible.add(el)
      let row=mounted.get(el)
      if(!row){
        row={near:false}
        mounted.set(el,row)
        observer.observe(el)
      }
      const last=rendered.get(el)
      if(row.panels!==panels){
        row.panels=panels
        row.open=null
      }
      if(row.near || hot.includes(i)){
        if(!last || last.panels!==panels || last.first!==el.firstChild)load.push({el,i,row})
        continue
      }
      if(!last || el.querySelector(':focus')?.closest(cards))continue
      // 同一帧先读高度，后换节点。保留每个回执在正文中的原位置和展开状态。
      const nodes=[...el.querySelectorAll(cards)]
      if(nodes.length && last.panels===panels)row.open={
        details:[...el.querySelectorAll('details')].map(x=>x.open),events:eventState(el)
      }
      for(const node of nodes){
        const css=getComputedStyle(node)
        unload.push({node,height:node.getBoundingClientRect().height,margin:css.margin})
      }
      rendered.delete(el)
    }
    for(const el of mounted.keys())if(!visible.has(el)){
      observer.unobserve(el)
      mounted.delete(el)
    }
    for(const {node,height,margin} of unload){
      const stub=document.createElement('div')
      stub.setAttribute('aria-hidden','true')
      stub.className='remake-panel-spacer'
      stub.style.height=height+'px'
      stub.style.margin=margin
      node.replaceWith(stub)
    }
    for(const {el,i,row} of load){
      render(i,el)
      if(row.open && rendered.get(el)?.panels===row.panels){
        el.querySelectorAll('details').forEach((d,k)=>{if(k<row.open.details.length)d.open=row.open.details[k]})
        restoreEvents(el,row.open.events)
        row.open=null
      }
    }
  }
  area.addEventListener('focusout',schedule)
  return {schedule}
}
