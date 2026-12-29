import {selected,readFloor} from './read.mjs'
import {panelHtml} from './view.mjs'
import {validatePortrait} from '../opening/portrait.mjs'
import {portrait} from '../opening/paintings.mjs'

const sheet=new URL('status.css',import.meta.url).href

function picture(root,p,custom) {
  root.style.removeProperty('--face')
  root.style.removeProperty('--pos')
  if(custom){
    try{
      validatePortrait(custom)
      root.style.setProperty('--face','url("'+custom.image+'")')
      root.style.setProperty('--pos',custom.x/custom.w*100+'% '+custom.y/custom.h*100+'%')
      return
    }catch{ /* 附件损坏时仍可阅读角色数据。 */ }
  }
  const sex=p.性别==='女' || !p.性别 && p.体质.元阴!=null && p.体质.元阳==null
  const fallback=portrait(p.种族||'人族',Number(sex))
  root.style.setProperty('--face','url("'+new URL('../opening/media/'+fallback.id+'.webp',import.meta.url).href+'")')
}

// 只在 TT 的消息 DOM 内展示。原文、variables、prompt 均不写入状态栏 HTML。
export function mountStatus({st,bound,loadStatic}){
  const bus=st.eventSource, events=st.event_types
  const elements=new WeakMap(),views=new WeakMap()
  let mode='side',dark=matchMedia('(prefers-color-scheme:dark)').matches
  let scheduled=false, chatId, states=new WeakMap()
  const hosts=()=>document.querySelectorAll('#chat .mes[mesid] .mes_text')
  const refresh=()=>{
    if(scheduled)return
    scheduled=true
    requestAnimationFrame(()=>{scheduled=false;sync()})
  }

  function make(el){
    const host=document.createElement('div')
    host.className='remake-floor-status'
    const root=host.attachShadow({mode:'open'})
    const css=document.createElement('link')
    css.rel='stylesheet'
    css.href=sheet
    const box=document.createElement('section')
    box.className='ss'
    const panel=document.createElement('div')
    panel.className='mvu'
    box.append(panel)
    root.append(css,box)
    const item={host,box,panel}
    elements.set(host,item)
    root.addEventListener('click',e=>{
      const key=e.target.closest('button[data-action]')?.dataset.action
      if(!key)return
      const state=item.state
      if(key==='fold')state.collapsed=!state.collapsed
      else if(key==='live'||key==='local')state.local=key==='local'
      else if(key==='layout')mode=mode==='side'?'wide':'side'
      else if(key==='theme')dark=!dark
      else state.page=key
      item.focus=key
      refresh()
    })
    el.append(host)
    return item
  }
  async function render(item,slot,sourceKey,state,i,last,photo){
    const {host,box,panel}=item
    const key=[sourceKey,i,last,state.page,state.collapsed,state.local,mode,dark].join('|')
    if(item.key===key && !item.focus)return
    item.key=key
    const token=item.token={}
    const focus=item.focus
    item.focus=null
    try{
      if(!views.has(slot))views.set(slot,readFloor(slot,loadStatic))
      const data=await views.get(slot)
      if(!host.isConnected || item.token!==token)return
      box.dataset.mode=mode
      box.dataset.theme=dark?'dark':'light'
      box.setAttribute('aria-label','第 '+i+' 楼状态栏')
      if(!state.collapsed)picture(box,data,photo)
      panel.innerHTML=panelHtml(data,state,i,last,mode,dark)
      if(focus)panel.querySelector('[data-action="'+focus+'"]')?.focus({preventScroll:true})
    }catch{
      if(item.token===token)panel.textContent='本楼资料暂时无法读取。'
    }
  }
  function sync(){
    const chat=st.chat
    const id=bound() && SillyTavern.getContext().getCurrentChatId?.()
    if(id!==chatId){chatId=id;states=new WeakMap()}
    if(!id || !chat?.length){
      document.querySelectorAll('#chat .remake-floor-status').forEach(el=>el.remove())
      return
    }
    const slots=chat.map((_,i)=>selected(chat,i))
    const last=slots.findLastIndex(Boolean)
    for(const el of hosts()){
      const i=Number(el.closest('[mesid]').getAttribute('mesid'))
      const slot=slots[i]
      let host=el.querySelector(':scope > .remake-floor-status')
      if(!slot){host?.remove();continue}
      if(host && !elements.has(host)){host.remove();host=null}
      const item=host?elements.get(host):make(el)
      if(!states.has(slot))states.set(slot,{page:'人物',local:false,collapsed:i<last-2})
      item.state=states.get(slot)
      const s=item.state.local?slot:slots[last]
      render(item,s,id+'|'+s.remake_meta.commitVersion,item.state,i,last,chat[0]?.extra?.remakePortrait)
    }
  }
  for(const k of ['CHARACTER_MESSAGE_RENDERED','CHAT_CHANGED','MESSAGE_SWIPED','MESSAGE_DELETED','MESSAGE_EDITED','MORE_MESSAGES_LOADED']){
    if(events[k])bus.on(events[k],refresh)
  }
  document.getElementById('remake_d_bind_char')?.addEventListener('change',refresh)
  // TT 及正文面板会替换 .mes_text 子节点。只观察聊天区，影子树内的切页不会触发重挂。
  const area=document.getElementById('chat')
  if(area)new MutationObserver(changes=>{
    if(changes.some(c=>[...c.addedNodes,...c.removedNodes].some(n=>
      n.nodeType===1 && !n.classList.contains('remake-floor-status') &&
      (n.matches('.mes,.mes_text') || n.querySelector('.mes_text')) ||
      n.nodeType===1 && n.classList.contains('remake-floor-status') && !n.isConnected)))refresh()
  }).observe(area,{childList:true,subtree:true})
  refresh()
  return refresh
}
