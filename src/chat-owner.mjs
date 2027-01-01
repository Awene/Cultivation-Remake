// 同源浏览器内，一个聊天只允许一个 Remake 页写入。浏览器不支持 Web Locks 时沿用同页锁。
// 只试一次。等待中的页面可能已有过期楼层，原页退出也不能让它自动接管。
export function createChatOwner({page=globalThis.window,locks=page?.navigator?.locks,onChange=()=>{}}={}) {
  const supported=typeof locks?.request==='function'
  let current=null, hidden=false, disposed=false

  function clear() {
    const old=current
    current=null
    old?.resolve?.(false)
    old?.release?.()
  }
  function finish(ticket,state) {
    if (current!==ticket) return
    ticket.state=state
    ticket.resolve(state==='owner')
    onChange()
  }
  async function acquire(ticket) {
    // 先完成同步切换。快速 A→B→A 时，旧请求即使迟到也不能授予新选择写权。
    await Promise.resolve()
    if (current!==ticket) return
    try {
      await locks.request('cultivation-remake:chat:'+ticket.id,{mode:'exclusive',ifAvailable:true},lock=>{
        if (current!==ticket) return
        if (!lock) return finish(ticket,'busy')
        const held=new Promise(release=>{ticket.release=release})
        finish(ticket,'owner')
        return held
      })
    } catch {
      // API 存在但申请失败或持有中被撤销，不能假定没有其他写入者。
      finish(ticket,'failed')
    }
  }
  function select(chatId) {
    if (disposed) return Promise.resolve(false)
    const id=chatId && String(chatId).trim() ? chatId : null
    if (current?.id===id && current.state==='checking') return current.ready
    if ((current?.id??null)===id) return Promise.resolve(canWrite(id))
    clear()
    if (id===null) {
      if (supported) onChange()
      return Promise.resolve(false)
    }
    if (!supported || hidden) {
      current={id,state:hidden?'stale':'owner'}
      if (supported) onChange()
      return Promise.resolve(!hidden)
    }
    const ticket=current={id,state:'checking'}
    ticket.ready=new Promise(resolve=>{ticket.resolve=resolve})
    void acquire(ticket)
    onChange()
    return ticket.ready
  }
  function canWrite(id) {
    return current?.state==='owner' && current.id===id
  }
  function reason(id) {
    if (!current || current.id!==id) return '聊天已切换或尚未绑定，请重新打开聊天。'
    switch (current.state) {
      case 'owner': return ''
      case 'checking': return '正在检查聊天写入权限，请稍候。'
      case 'busy': return '另一标签页正在使用此聊天，本页只读。关闭原页后请重新打开聊天。'
      case 'stale': return '页面离开后聊天可能已变化，本页只读。请重新打开聊天。'
      default: return '无法确认聊天写入权限，本页只读。请重新打开聊天。'
    }
  }
  function hide() {
    if (hidden) return
    hidden=true
    if (!current) return
    const {id}=current
    clear()
    current={id,state:'stale'}
    onChange()
  }
  function show() {
    if (!hidden) return
    hidden=false
    if (current) onChange()
  }
  if (supported) {
    page?.addEventListener?.('pagehide',hide)
    page?.addEventListener?.('pageshow',show)
  }
  function dispose() {
    disposed=true
    clear()
    if (supported) {
      page?.removeEventListener?.('pagehide',hide)
      page?.removeEventListener?.('pageshow',show)
    }
  }
  return {select,canWrite,reason,dispose}
}
