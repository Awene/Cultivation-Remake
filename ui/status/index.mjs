import '../theme.js'
import {recentReplies} from '../../src/history.mjs'
import {projectFolio} from '../../src/folio.mjs'
import {linkArrivals} from '../prose/arrival.mjs'
import {displayVolume,volumeRevision} from './frame.mjs'
import {selected,readSnapshot,readFloor} from './read.mjs'
import {panelHtml,updateThemeButton} from './view.mjs'
import {validatePortrait} from '../opening/portrait.mjs'
import {portrait} from '../opening/paintings.mjs'

const sheet=new URL('status.css',import.meta.url).href

function picture(root,p,custom,art) {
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
  const path='opening/media/'+fallback.id+'.webp'
  const url=new URL('../'+path,import.meta.url).href
  root.style.setProperty('--face','url("'+(art?.url('ui/'+path,url)??url)+'")')
}

// 收起时只保留原生按钮，不建影子树、读档或加载头像。只给展开中的三处保存展示数据。
export function mountStatus({st,bound,loadStatic,art,controller,scope}){
  const bus=st.eventSource, events=st.event_types
  const elements=new WeakMap(),views=new Map()
  let mode='side'
  let scheduled=false,chatId,states=new WeakMap(),opened=[],recent=[]
  const refresh=()=>{
    if(scheduled)return
    scheduled=true
    requestAnimationFrame(()=>{scheduled=false;sync()})
  }
  function open(slot){
    opened=opened.filter(s=>s!==slot)
    opened.push(slot)
    if(opened.length>3)opened.shift()
  }
  function close(slot){
    opened=opened.filter(s=>s!==slot)
  }
  const out=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      const item=elements.get(target)
      if(!isIntersecting && item && !recent.includes(item.slot) && !target.matches(':focus-within')){
        close(item.slot)
        refresh()
      }
    }
  },{root:document.getElementById('chat'),rootMargin:'600px 0px'}):null

  function make(el,slot,expanded,i){
    const host=document.createElement(expanded?'div':'button')
    host.className='remake-floor-status'
    const item={host,slot,expanded}
    elements.set(host,item)
    if(!expanded){
      host.type='button'
      host.textContent='展开状态栏'
      host.setAttribute('aria-label','展开第 '+i+' 楼状态栏')
      host.setAttribute('aria-expanded','false')
      host.onclick=()=>{
        const state=states.get(slot)
        if(!state)return
        state.closed=false
        state.focus='fold'
        open(slot)
        refresh()
      }
    }else{
      const root=host.attachShadow({mode:'open'})
      const css=document.createElement('link')
      css.rel='stylesheet'
      css.href=sheet
      const box=item.box=document.createElement('section')
      box.className='ss'
      box.setAttribute('aria-label','第 '+i+' 楼状态栏')
      const panel=item.panel=document.createElement('div')
      panel.className='mvu'
      box.append(panel)
      if(controller)root.append(box)
      else root.append(css,box)
      root.addEventListener('click',e=>{
        const key=e.target.closest('button[data-action]')?.dataset.action
        const state=states.get(slot)
        if(!key || !state)return
        if(key==='fold'){
          state.closed=true
          close(slot)
        }else if(key==='live'||key==='local')state.local=key==='local'
        else if(key==='layout')mode=mode==='side'?'wide':'side'
        else if(key==='theme')return RemakeTheme.toggle()
        else state.page=key
        state.focus=key
        refresh()
      })
      out?.observe(host)
    }
    el.append(host)
    return item
  }

  // 每次渲染共享同一读取，脱离视窗后仅保留卡片文字和人物编号。
  function modelFor(slot,i){
    const prev=views.get(slot)
    if(prev && prev.hash===slot.remake_meta.statHash)return prev.model
    const story=st.chat[i]?.mes
    const model=readSnapshot(slot,loadStatic).then(save=>projectFolio(save,story))
    views.set(slot,{hash:slot.remake_meta.statHash,model})
    model.catch(()=>{if(views.get(slot)?.model===model)views.delete(slot)})
    return model
  }
  async function render(item,source,state,i,last,photo){
    const {host,box,panel}=item
    const key=[volumeRevision(source.remake_meta),i,i===last,i===st.chat.length-1,state.page,state.local,mode].join('|')
    if(item.source===source && item.key===key && !state.focus)return
    item.source=source
    item.key=key
    const token=item.token={}
    const focus=state.focus
    state.focus=null
    box.dataset.mode=mode
    box.dataset.theme=RemakeTheme.value
    try{
      if(controller){
        const model=await modelFor(source,source.remake_meta.floor)
        if(!host.isConnected||item.token!==token)return
        if(selected(st.chat,i)!==item.slot||!bound())return
        displayVolume(item,{model,state,i,old:i!==last||i!==st.chat.length-1,st,art,controller,scope,chatId,bound,refresh,close,focus,photo})
        if(state.reveal){
          state.reveal=false
          item.frame.scrollIntoView({block:'start'})
          item.frame.focus({preventScroll:true})
        }
        return
      }
      if(!views.has(source))views.set(source,readFloor(source,loadStatic))
      const data=await views.get(source)
      if(!host.isConnected || item.token!==token)return
      picture(box,data,photo,art)
      panel.innerHTML=panelHtml(data,state,i,last,mode,RemakeTheme.dark)
      if(focus)panel.querySelector('[data-action="'+focus+'"]')?.focus({preventScroll:true})
    }catch(e){
      views.delete(source)
      if(item.token!==token || !host.isConnected)return
      item.frame?.remove()
      box.style.removeProperty('display')
      console.warn('[Cultivation-Remake] 还原楼层失败',e)
      panel.innerHTML='<div class="panelTop"><span role="status">本楼存档无法读取，请切换候选。</span><button data-action="fold">收起</button></div>'
    }
  }
  function sync(){
    const chat=st.chat
    const id=bound() && SillyTavern.getContext().getCurrentChatId?.()
    if(id!==chatId){
      chatId=id
      states=new WeakMap()
      views.clear()
      opened=[]
      recent=[]
      out?.disconnect()
    }
    if(!id || !chat?.length){
      document.querySelectorAll('#chat .remake-floor-status').forEach(el=>el.remove())
      views.clear()
      recent=[]
      opened=[]
      return
    }
    const ids=recentReplies(chat,selected)
    const last=ids[0]
    const next=ids.map(i=>selected(chat,i))
    // 跨过第三条回复时自动收起。玩家手动打开旧楼时按打开顺序腾出一个位置。
    for(const slot of recent)if(!next.includes(slot))close(slot)
    for(const slot of [...next].reverse()){
      if(!recent.includes(slot) && !states.get(slot)?.closed)open(slot)
    }
    recent=next
    const used=new Set(),mounted=new Set()
    for(const el of document.querySelectorAll('#chat .mes[mesid] .mes_text')){
      const i=Number(el.closest('[mesid]').getAttribute('mesid'))
      // 只校验已挂载的楼，折叠时跳过快照还原。
      const slot=selected(chat,i)
      if(controller) linkArrivals(el,slot,()=>modelFor(slot,i),(p,tab)=>{
        const state=states.get(slot)
        if(!state)return
        state.book={person:p.id,group:p.present?'在场':'众生录',tab,world:''}
        Object.assign(state,{local:true,closed:false,reveal:true,focus:'sheet:'+tab})
        open(slot)
        refresh()
      },()=>bound()&&st.chat===chat&&selected(chat,i)===slot&&SillyTavern.getContext().getCurrentChatId()===id,async actor=>{
        const save=await readSnapshot(slot,loadStatic)
        const hits=Object.values(save.人物).filter(p=>p.npc信息&&p.人物ID===actor)
        if(hits.length===1)return hits[0]
      })
      const expanded=opened.includes(slot)
      const host=el.querySelector(':scope > .remake-floor-status')
      let item=host && elements.get(host)
      if(slot&&item&&item.slot!==slot&&!states.has(slot)&&item.slot.remake_meta.commitVersion===slot.remake_meta.commitVersion&&
          item.slot.remake_meta.swipe===slot.remake_meta.swipe&&states.has(item.slot))states.set(slot,states.get(item.slot))
      if(host && (!slot || item?.slot!==slot || item.expanded!==expanded)){
        out?.unobserve(host)
        host.remove()
        item=null
      }
      if(!slot)continue
      if(!states.has(slot))states.set(slot,{page:'人物',local:false})
      const state=states.get(slot)
      if(!item)item=make(el,slot,expanded,i)
      if(!expanded){
        if(state.focus){item.host.focus({preventScroll:true});state.focus=null}
        continue
      }
      mounted.add(slot)
      const source=state.local?slot:recent[0]
      used.add(source)
      render(item,source,state,i,last,chat[0]?.extra?.remakePortrait)
    }
    opened=opened.filter(s=>recent.includes(s) || mounted.has(s))
    for(const source of views.keys())if(!used.has(source))views.delete(source)
  }
  for(const k of ['CHARACTER_MESSAGE_RENDERED','CHAT_CHANGED','MESSAGE_SWIPED','MESSAGE_SWIPE_DELETED','MESSAGE_DELETED','MESSAGE_EDITED','MORE_MESSAGES_LOADED']){
    if(events[k])bus.on(events[k],refresh)
  }
  document.getElementById('remake_d_bind_char')?.addEventListener('change',refresh)
  const area=document.getElementById('chat')
  // 每个聊天只注册一次。改现有样式和按钮，不重建面板、不展开折叠楼、不解压变量。
  RemakeTheme.onChange(dark=>{
    for(const host of area?.querySelectorAll('div.remake-floor-status')??[]){
      const item=elements.get(host)
      item?.frame?.contentWindow?.syncTheme?.(dark)
      const box=item?.box
      if(!box)continue
      box.dataset.theme=RemakeTheme.value
      updateThemeButton(box,dark)
    }
  })
  if(area)new MutationObserver(changes=>{
    let update=false
    for(const c of changes){
      for(const n of c.removedNodes){
        if(n.nodeType!==1)continue
        if(elements.has(n)){
          if(!n.isConnected){out?.unobserve(n);update=true}
        }else if(n.matches('.mes,.mes_text') || n.querySelector('.mes_text')){
          for(const h of n.querySelectorAll('.remake-floor-status'))if(!h.isConnected)out?.unobserve(h)
          update=true
        }
      }
      if([...c.addedNodes].some(n=>n.nodeType===1 && (n.matches('.mes,.mes_text,.remake-event[data-event=character]') || n.querySelector('.mes_text,.remake-event[data-event=character]'))))update=true
    }
    if(update)refresh()
  }).observe(area,{childList:true,subtree:true})
  refresh()
  return refresh
}
