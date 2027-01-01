// 仅管理本格正在生成的那一个候选。原始回包留在本轮闭包里供核验，不能成为酒馆的失败回复。
// TT 可能在 MESSAGE_RECEIVED 前后重填 mes / swipes，且停止流式时可能没有收信事件。
export function proseVisibility({st,bus,events,current,canWrite,saveFailed}){
  let live
  const prior=new WeakMap()
  const indexOf=m=>m.swipe_id??0
  const reply=m=>m&&!m.is_user&&!m.is_system&&typeof m.mes==='string'
  const on=(event,fn)=>{if(events[event])bus.on(events[event],fn)}

  function persist(){
    try{return Promise.resolve(st.saveChatConditional()).then(ok=>{if(ok===false)saveFailed()},saveFailed)}
    catch{saveFailed()}
  }
  // 已撤销提交权的回复仍可能收到 TT 的末次回填。只处理同一消息、同一候选的同一段原文。
  function restore(floor){
    const msg=st.chat[floor],rows=msg&&prior.get(msg)
    if(!rows||!reply(msg)||live?.floor===floor)return
    const swipe=indexOf(msg),item=rows.get(swipe)
    if(!item||!current(item)||!canWrite(item.chatId)||msg.variables?.[swipe]?.remake_meta)return
    let dirty=false
    for(const [raw,clean] of item.pairs){
      if(msg.mes===raw){msg.mes=clean;dirty=true}
      if(msg.swipes?.[swipe]===raw){msg.swipes[swipe]=clean;dirty=true}
    }
    if(dirty)return persist()
  }
  on('STREAM_TOKEN_RECEIVED',()=>{live?.seal()})
  on('MESSAGE_SWIPED',()=>{live?.seal()})
  // 宿主完成或重绘时可能已经自行写过一次。尚无宿主落地信号时不因断流主动新建聊天楼。
  on('GENERATION_STOPPED',()=>{live?.hostEnd()})
  on('GENERATION_ENDED',()=>{live?.hostEnd()})
  on('CHARACTER_MESSAGE_RENDERED',floor=>{if(live?.floor===Number(floor))live.hostEnd()})
  for(const event of ['CHARACTER_MESSAGE_RENDERED','MESSAGE_SWIPED','MESSAGE_RECEIVED']){
    on(event,i=>restore(Number(i)))
  }

  function begin({lock,chat,chatId,floor,swipe,preview,valid}){
    const pairs=new Map()
    let message,dirty=false,settling=false,ended=false,last
    const active=()=>current(token)&&chat===st.chat&&valid()&&canWrite(chatId)
    function locate(){
      const m=chat[floor]
      if(!reply(m)||!active()||message&&message!==m)return
      if(m.variables?.[swipe]?.remake_meta||m.variables?.[swipe]?.remake_pending)return
      if(indexOf(m)!==swipe){
        if(m===message&&Array.isArray(m.swipes)&&typeof m.swipes[swipe]==='string')m.swipes[swipe]=mask(m.swipes[swipe])
        return
      }
      return m
    }
    function mask(raw){
      if(typeof raw!=='string')return raw
      const clean=preview(raw)
      if(clean!==raw){
        dirty=true
        if(pairs.size>=4)pairs.delete(pairs.keys().next().value)
        pairs.set(raw,clean)
      }
      return clean
    }
    function seal(){
      if(settling)return
      const m=locate()
      if(!m)return
      if(m.mes)message=m
      const previous=m.mes
      // 兼容按 chunks 累加 mes 的宿主。后续核验仍必须能读到完整、未经替换的原文。
      const raw=last?.clean&&last.message===m&&last.raw!==last.clean&&previous.startsWith(last.clean)
        ?last.raw+previous.slice(last.clean.length):previous
      const clean=mask(raw)
      if(previous!==clean)m.mes=clean
      if(Array.isArray(m.swipes)&&typeof m.swipes[swipe]==='string')m.swipes[swipe]=mask(m.swipes[swipe])
      // GENERATION_ENDED 可能已先行处理了这段文本。不得把替换后的占位符当作证据。
      last={message:m,swipe,raw,clean}
      return last
    }
    const token={lock,chat,chatId,floor,seal,
      display(html,i){
        if(i!==floor||!current(token)||st.chat!==chat)return html
        const m=chat[floor]
        if(m&&(indexOf(m)!==swipe||m.variables?.[swipe]?.remake_meta))return html
        if(!settling&&m?.mes&&locate()===m)message=m
        return preview(html)
      },
      hostEnd(){ended=true;seal()},
      staged(){settling=true},
      close(){
        lock.signal.removeEventListener('abort',seal)
        if(live!==token)return
        try{
          seal()
          if(!dirty||!message||!active()||message!==chat[floor])return
          // 只对原候选处理，切换到另一条时绝不把旧回复覆盖到新选中项上。
          if(message.variables?.[swipe]?.remake_meta)return
          const rows=prior.get(message)??new Map()
          rows.set(swipe,{chatId,pairs})
          prior.set(message,rows)
          if(!settling&&ended)return persist()
        }finally{live=null}
      }
    }
    lock.signal.addEventListener('abort',seal,{once:true})
    live=token
    return token
  }
  function display(html,i){
    if(live?.floor===i)return live.display(html,i)
    // 虚拟滚动可先调用格式化，再发重绘事件。重放失败候选时先拦住这一帧。
    const m=st.chat[i],row=m&&prior.get(m)?.get(indexOf(m))
    if(row&&current(row)&&!m.variables?.[indexOf(m)]?.remake_meta&&row.pairs.has(m.mes))
      return '〔正文含未公开姓名，已暂时隐藏〕'
    return html
  }
  return {begin,display,close:lock=>live?.lock===lock?live.close():undefined}
}
