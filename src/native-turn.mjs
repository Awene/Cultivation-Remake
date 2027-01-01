// TT 2.5.1 在 GENERATION_STARTED 之后、generate_interceptor 之前删除被重生成的回复。
// 右滑则保留原楼，把 swipe_id 移到一个尚未填充的位置。两条路径共用玩家原话和父存档。
import { checkSnapshot } from './snapshot.mjs'
const isReply=m=>m && !m.is_user && !m.is_system
const isRoll=type=>type==='regenerate' || type==='swipe'
const isTurn=type=>type==='normal'||isRoll(type)
let sendOnEnter
if(globalThis.location?.hostname==='tauri.localhost'){
  try{sendOnEnter=(await import('/scripts/RossAscends-mods.js')).shouldSendOnEnter}catch{}
}

// TT 点击和键盘各自直接调用 sendTextareaMessage。先接手界面操作，规划通过前保留输入框原话。
// 未提供键盘偏好的宿主仍走下方原生拦截器。快速回复只触发 input，不会启动回合。
export function bindComposer({doc,enabled,send,enter=sendOnEnter}){
  const capture=e=>{
    if(e.defaultPrevented||!enabled())return
    const box=doc.querySelector('#send_textarea')
    if(!box||box.value.trimStart().startsWith('/'))return
    if(e.type==='keydown'){
      if(e.target!==box||e.key!=='Enter'||e.shiftKey||e.altKey||e.isComposing||e.keyCode===229||
          e.ctrlKey&&!box.value||!enter?.()||doc.querySelector('dialog[open]'))return
    }else if(e.type==='click'){
      if(!e.target?.closest?.('#send_but'))return
    }else if(e.target?.id!=='send_form')return
    e.preventDefault()
    e.stopImmediatePropagation()
    if(!e.repeat)send()
  }
  for(const event of ['click','keydown','submit'])doc.addEventListener(event,capture,true)
}

function swipeInfo(m) {
  const {send_date,gen_started,gen_finished,extra}=m
  return {send_date,gen_started,gen_finished,extra:structuredClone(extra??{})}
}

function prependSwipes(prior,msg) {
  const texts=prior.swipes?.length ? prior.swipes.slice() : [prior.mes]
  const active=prior.swipe_id??0
  texts[active]=prior.mes
  const info=texts.map((_,i)=>i===active ? swipeInfo(prior) : prior.swipe_info?.[i]??{extra:{}})
  const slots=texts.map((_,i)=>prior.variables?.[i]??{})
  // 非流式 saveReply 在 MESSAGE_RECEIVED 返回后才补 swipes / swipe_info。
  msg.swipes=[...texts,msg.mes]
  msg.swipe_info=[...info,swipeInfo(msg)]
  msg.variables=[...slots,msg.variables?.[0]??{}]
  msg.swipe_id=texts.length
}

// TT 已移除正文和 swipe_info。酒馆助手版本不同，变量数组可能已经同步移位。
function alignDeletedSwipe(msg,removed) {
  const vars=msg.variables
  if (!vars || !msg.swipes) return
  const size=msg.swipes.length
  const tail=Object.entries(vars).filter(([key])=>Number(key)>=removed)
  const shifted=tail.some(([key,v])=>v?.remake_meta?.swipe===Number(key)+1)
  const indexed=tail.some(([key,v])=>v?.remake_meta?.swipe===Number(key))
  if (!shifted && (vars.length>size || Object.hasOwn(vars,size) || indexed)) {
    if (Array.isArray(vars)) vars.splice(removed,1)
    else {
      for (let i=removed;i<size;i++) {
        if (Object.hasOwn(vars,i+1)) vars[i]=vars[i+1]
        else delete vars[i]
      }
      delete vars[size]
    }
  }
  for (let i=removed;i<size;i++) {
    const meta=vars[i]?.remake_meta
    if (meta?.swipe===i+1) meta.swipe=i
  }
}

export function bindNativeTurns({st,chatId,run,notify,cancel,dropDrafts,ownsGeneration=()=>null,bound=()=>!!chatId(),canWrite=()=>true}) {
  const bus=st.eventSource, events=st.event_types
  const listen=(key,fn)=>{if(events[key])bus.on(events[key],fn)}
  let current,permission
  const same=r=>r && st.chat===r.chat && chatId()===r.id
  function report(err,r) {
    r.failure=err?.message||String(err)
    notify('生成已暂停，'+r.failure)
  }

  listen('GENERATION_STARTED',async(type,options,dryRun)=>{
    type??='normal'
    if(dryRun||!isTurn(type))return
    permission=null
    const owned=ownsGeneration()
    if(owned&&!owned.used&&type===owned.type&&options?.signal===owned.optionSignal&&owned.matches()){
      permission=owned
      return
    }
    if(!chatId())return
    const chat=st.chat, last=chat.at(-1)
    const prior=type==='regenerate' && isReply(last) ? last : null
    // normal 的玩家楼在 GENERATION_STARTED 之后、拦截器之前插入。
    const floor=type==='normal'?chat.length+Number(!last?.is_user):isReply(last)?chat.length-1:chat.length
    const r={chat,id:chatId(),type,floor,prior,input:chat[floor-1],parent:chat[floor-2],
      idle:st.waitForGenerationIdle?.(),swipe:type==='swipe'?last?.swipe_id:0}
    current=r
    // 规划中止、无连接等情况下 TT 可能已移除了旧楼，却没生成新回复。
    // 只还原 TT 本次自动删的那一楼。手动再删、切聊天时立即失效。
    r.idle?.then(async()=>{
      if (current===r) current=null
      if (!same(r) || !r.removed || r.discard || chat.length!==floor ||
          chat[floor-1]!==r.input || chat[floor-2]!==r.parent) return
      chat.push(prior)
      st.addOneMessage?.(prior,{scroll:false})
      await bus.emit(events.CHARACTER_MESSAGE_RENDERED,floor)
      if (same(r) && canWrite(r.id) && chat[floor]===prior && await st.saveChatConditional()===false)
        throw Error('原候选已放回当前聊天，酒馆未能保存。')
      if (same(r)) notify('已保留原回复。'+(r.failure||''))
    }).catch(err=>report(err,r))
    if (prior) {
      try {
        if (prior.tt_swipe_cold && !await st.hydrateChatMessageSwipes(floor))
          throw Error('无法载入原候选。')
        r.swipe=prior.swipes?.length || 1
      } catch(err) { r.error=err }
    }
  })

  listen('MESSAGE_DELETED',()=>{
    const id=chatId()
    if (!id) return
    const r=current
    if (same(r) && r.prior && !r.removed && st.chat.length===r.floor && st.chat.at(-1)===r.input) {
      r.removed=true
      return
    }
    if (r) r.discard=true
    cancel('已删除末尾消息')
    if (!canWrite(id)) return notify('本页只读，未改动恢复草稿。')
    if (dropDrafts(id,st.chat.length)?.ok===false) return notify('未清理草稿，请检查恢复记录。')
    const last=st.chat.at(-1)
    const base=last?.is_user ? st.chat.at(-2) : last
    if(base?.variables?.[base.swipe_id??0]?.remake_expired)
      return notify('已超出回退范围。仅能回看正文与回执，请切回有状态栏的候选或原分支。')
    notify(last?.is_user ? '已保留玩家原话，可重新生成或留空点击「本格行动」。' : '已回到保留的楼层。')
  })
  listen('MESSAGE_SWIPE_DELETED',event=>{
    const id=chatId()
    const floor=event?.messageId??event?.message_id, swipe=event?.swipeId??event?.swipe_id
    const msg=st.chat[floor]
    if (!id || !isReply(msg) || !Array.isArray(msg.swipes) ||
        !Number.isInteger(swipe) || swipe<0 || swipe>msg.swipes.length) return
    cancel('已删除回复候选')
    if (!canWrite(id)) return notify('本页只读，请重开聊天核对候选。')
    try {
      for (const [i,v] of Object.entries(msg.variables??{})) {
        if (Number(i)>=swipe) checkSnapshot(v?.remake_meta)
      }
    } catch { return notify('检测到未知格式或损坏的候选，未重排变量或草稿。请保留原件，恢复备份。') }
    alignDeletedSwipe(msg,swipe)
    if (dropDrafts(id,floor,swipe)?.ok===false) return notify('草稿改号失败，原记录保留，请先导出。')
    notify('已切换到保留的回复候选。')
  })
  listen('CHAT_CHANGED',()=>{if(current) current.discard=true})
  listen('GENERATION_STOPPED',()=>{if(current) current.stopped=true})
  listen('MESSAGE_RECEIVED',(floor,type)=>{
    const r=current, msg=st.chat[floor]
    if (!same(r) || r.discard || !r.started || !r.removed || r.joined || r.floor!==floor ||
        !['normal','regenerate'].includes(type) || st.chat[floor-1]!==r.input ||
        !isReply(msg) || msg===r.prior || (msg.swipe_id??0)!==0) return
    prependSwipes(r.prior,msg)
    r.joined=true
  })

  // 只在规划和监听器都就绪后放行 TT。等待生成结束的部分必须在拦截器返回后进行，
  // 否则 TT 等扩展，扩展又等 TT。流式 GENERATION_ENDED 可能早于 MESSAGE_RECEIVED。
  async function interceptGeneration(_chat,_budget,abort,type) {
    type??='normal'
    if(!isTurn(type)&&type!=='continue')return
    const r=current
    try {
      if(!bound()&&!ownsGeneration())return
      if(type==='continue')throw Error('本格回合不支持续写。请填写新行动，或从原玩家楼重生成。')
      if(permission&&permission===ownsGeneration()&&permission.type===type&&!permission.used&&!permission.signal.aborted){
        permission.used=true
        permission=null
        return
      }
      if(ownsGeneration())throw Error('本轮正文已在处理，已阻止重复生成。')
      if(!chatId())throw Error('请先打开已保存的单人聊天。')
      if (!same(r) || r.discard || r.type!==type || r.stopped || r.started || !r.idle)
        throw Error('未能确认本次生成的聊天。')
      if (!canWrite(r.id)) throw Error('本页只读，不能重生成。')
      if (r.error) throw r.error
      if (r.prior && !r.removed) throw Error('酒馆尚未完成重生成准备。')
      if(type==='normal'&&!r.input)r.input=st.chat[r.floor-1]
      if (!r.input?.is_user || r.input.is_system || !r.parent || r.floor<2)
        throw Error('请从已有玩家行动的楼层重生成。')
      const target=type==='swipe' ? st.chat[r.floor] : null
      if (type==='swipe' && (!isReply(target) || target.swipe_id!==target.swipes?.length))
        throw Error('请使用酒馆的下一条候选。')
      r.started=true
      r.valid=()=>same(r) && !r.discard && !r.stopped && st.chat[r.floor-1]===r.input &&
        st.chat[r.floor-2]===r.parent && st.chat.length===r.floor+Number(!!target) &&
        (!target || (st.chat[r.floor]===target && target.swipe_id===r.swipe))
      let release
      const ready=new Promise(resolve=>{release=resolve})
      r.generate=()=>{release(true);return r.idle}
      if(!r.valid())throw Error('无法确认本轮玩家楼与父存档，已停止生成。')
      const job=run(r.input.mes,r)
      job.catch(()=>{if(same(r) && !r.discard)r.failure='本轮未完成，请核对行动栏提示。'}).finally(()=>release(false))
      if (await ready) return
    } catch(err) {
      abort(true)
      report(err,r??{})
      return
    }
    abort(true)
  }
  return interceptGeneration
}
