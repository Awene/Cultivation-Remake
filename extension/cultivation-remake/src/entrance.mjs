import {createRainCover} from '../ui/opening/rain.mjs'

export const greeting='月下问道\n\n请安装并启用「本格修仙 · 重构引擎」扩展，重新打开角色卡进入自定义开局。'
const oldGreeting='月下问道\n\n请点输入框上方的「自定义开局」。确认开篇后会另建聊天，保留旧档。'

// 仅空聊天或未使用的初始问候可写入。手动绑定的空白卡也须核对卡面问候。
export function canStartOpening(ctx,chat){
  if(ctx.groupId || !Array.isArray(chat))return false
  if(!chat.length)return true
  const msg=chat[0],card=ctx.characters?.[ctx.characterId]
  if(chat.length!==1 || !msg || msg.is_user || msg.is_system || msg.swipe_id>0 ||
      msg.swipes?.length>1 || msg.tt_swipe_cold || Object.values(msg.variables??{}).some(
        v=>v?.remake_meta || v?.remake_pending || v?.stat_data || v?.remake_gzip || v?.remake_expired))return false
  const text=String(msg.mes??'').replaceAll('\r','').trim()
  if(card?.data?.extensions?.cultivation_remake_opening)return text===greeting || text===oldGreeting
  return !text || text===String(card?.first_mes??card?.data?.first_mes??'').replaceAll('\r','').trim()
}

export function isEntrance(ctx,chat){
  return !!ctx.characters?.[ctx.characterId]?.data?.extensions?.cultivation_remake_opening &&
    chat?.length===1 && canStartOpening(ctx,chat)
}

export function mountEntrance({st,context,bound,enter,actionBar}){
  const area=document.getElementById('chat')
  const src=new URL('../ui/opening/media/rain.webp',import.meta.url).href
  const footwear=new URL('../ui/opening/media/footwear.webp',import.meta.url).href
  const backdrop=new URL('../ui/opening/media/backdrop.webp',import.meta.url).href
  const eyelids=new URL('../ui/opening/media/eyelids.webp',import.meta.url).href
  let active,scheduled=false,failed=false
  function reset(){
    if(!active)return
    const {view,el,original,size}=active
    active=null
    size.disconnect()
    if(view.host.parentNode===el)view.host.replaceWith(original)
    view.destroy()
  }
  function eligible(ctx){
    return !failed && bound(ctx) && ctx.getCurrentChatId?.() && isEntrance(ctx,st.chat)
  }
  function sync(){
    scheduled=false
    const ctx=context()
    const el=eligible(ctx) && area?.querySelector('.mes[mesid="0"] .mes_text')
    const id=ctx.getCurrentChatId?.()
    if(!el || active?.el!==el || active?.id!==id || active.view.host.parentNode!==el)reset()
    if(el && !active){
      const view=createRainCover({src,eyelids,backdrop,footwear,enter(animate){
        const now=context()
        if(active?.view===view && eligible(now) && now.getCurrentChatId()===id)return enter(now,animate)
      },failed(){
        if(active?.view===view){failed=true;sync()}
      }})
      const original=document.createDocumentFragment()
      original.append(...el.childNodes)
      el.append(view.host)
      const size=new ResizeObserver(([entry])=>{
        // 给原生楼头和消息上下留白留出空间，整幅画始终等比显示。
        const height=entry.contentRect.height
        if(height>0)view.host.style.setProperty('--cover-width',Math.max(160,(height-74)*2264/3248)+'px')
      })
      size.observe(area)
      active={view,el,original,size,id}
    }
    actionBar.classList.toggle('hidden',!bound(ctx) || Boolean(active))
  }
  function schedule(){
    if(scheduled)return
    scheduled=true
    requestAnimationFrame(sync)
  }
  if(area)new MutationObserver(()=>{
    if(active || st.chat?.length===1)schedule()
  }).observe(area,{childList:true,subtree:true})
  for(const key of ['CHAT_CHANGED','CHARACTER_MESSAGE_RENDERED','MESSAGE_RECEIVED','MESSAGE_DELETED','MESSAGE_SWIPED','MESSAGE_EDITED']){
    if(st.event_types[key])st.eventSource.on(st.event_types[key],schedule)
  }
  return sync
}
