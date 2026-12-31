import { brush, icon } from '../opening/icons.mjs'
import { art } from '../prose/media.mjs'
import { peekStat, readStat } from '../../src/history.mjs'

// 保留行动、停止、补存等原有按钮的 ID 和绑定。展开区在 send_form 外，不提交表单。
export const actionTools=`
  <div class="cr-toolbar">
    <span class="remake-hero-avatar" hidden><img alt="主角头像"></span>
    <button type="button" id="remake_d_run_btn">${brush}<span>本格行动</span></button>
    <button type="button" id="remake_d_quick" aria-expanded="false" aria-controls="cr-quick">${icon('edit')}快速回复</button>
    <button type="button" id="remake_d_opening">${icon('hill')}自定义开局</button>
    <button type="button" id="remake_d_tutorial">${icon('book')}教程宝典</button>
    <button type="button" id="remake_d_control" aria-haspopup="dialog">${icon('scroll')}控制面板</button>
    <button type="button" id="remake_d_reading" aria-expanded="false" aria-controls="cr-reading" title="阅读设置" aria-label="阅读设置">字</button>
    <button type="button" id="remake_d_theme"></button>
  </div>
  <div class="cr-progress">
    <button id="remake_d_stop_btn" type="button" class="remake-d-btn danger" disabled>停止</button>
    <button id="remake_d_retry_settle_btn" type="button" class="remake-d-btn" disabled>仅重试结算</button>
    <button id="remake_d_export_btn" type="button" class="remake-d-btn" hidden>导出草稿</button>
    <button id="remake_d_compat" type="button" class="remake-d-btn danger" hidden></button>
    <span id="remake_d_status_text" class="remake-d-status" role="status" aria-atomic="true"></span>
  </div>
  <div id="cr-reading" hidden>
    <label>正文字体 <select id="cr-font"><option value="song">宋体</option><option value="kai">楷体</option><option value="fang">仿宋</option><option value="host">跟随酒馆</option></select></label>
    <div role="group" aria-label="正文字号">正文字号
      <button type="button" id="cr-smaller" aria-label="缩小正文">${icon('minus')}</button>
      <output id="cr-size" aria-live="polite"></output>
      <button type="button" id="cr-larger" aria-label="放大正文">${icon('plus')}</button>
    </div>
    <button type="button" id="cr-default">恢复默认</button>
  </div>
  <div id="cr-quick" class="cr-replies" hidden></div>`

function readingOptions(bar) {
  const key='cultivation-remake.reading'
  let prefs
  try {prefs=JSON.parse(localStorage.getItem(key))} catch { /* 存储不可用时保留本页选择 */ }
  const font=bar.querySelector('#cr-font')
  const output=bar.querySelector('#cr-size')
  const smaller=bar.querySelector('#cr-smaller')
  const larger=bar.querySelector('#cr-larger')
  font.value=[...font.options].some(o=>o.value===prefs?.font)?prefs.font:'song'
  let size=Number.isInteger(prefs?.size)?Math.max(11,Math.min(24,prefs.size)):17
  function apply(chat){
    output.value=size+' px'
    smaller.disabled=size===11
    larger.disabled=size===24
    if(!chat)return
    chat.dataset.remakeReader=font.value
    chat.style.setProperty('--cr-size',size+'px')
    chat.style.setProperty('--cr-cloud','url("'+art('cloud')+'")')
  }
  function change(delta){
    size=Math.max(11,Math.min(24,size+delta))
    apply(document.querySelector('#chat[data-remake-reader]'))
    try {localStorage.setItem(key,JSON.stringify({font:font.value,size}))} catch {}
  }
  smaller.onclick=()=>change(-1)
  larger.onclick=()=>change(1)
  font.onchange=()=>change(0)
  bar.querySelector('#cr-default').onclick=()=>{font.value='song';size=17;change(0)}
  return active=>{
    const chat=document.getElementById('chat')
    if(!chat)return
    if(active){
      if(!chat.hasAttribute('data-remake-reader'))apply(chat)
    } else if(chat.hasAttribute('data-remake-reader')){
      delete chat.dataset.remakeReader
      chat.style.removeProperty('--cr-size')
      chat.style.removeProperty('--cr-cloud')
    }
  }
}

export function mountReader(bar,{st,controller,getCtx,bound,identify,settings,selectedRosterSlot,currentRoster}){
  const reading=readingOptions(bar)
  const quick=bar.querySelector('#cr-quick')
  const options=bar.querySelector('#cr-reading')
  const replyButton=bar.querySelector('#remake_d_quick')
  const readButton=bar.querySelector('#remake_d_reading')
  let key,refresh,loading
  const identity=ctx=>bound(ctx)?JSON.stringify([identify(ctx),ctx.getCurrentChatId?.()]):''
  // 点击当下重新核对绑定和末楼。人物只使用人物志的公开称呼，不缓存整个快照。
  function context(){
    const ctx=getCtx(),now=identity(ctx)
    if(!now || now!==key || !ctx.getCurrentChatId?.())
      return {key:now,allowed:false,reason:'请切回当前角色卡的聊天。'}
    const msg=st.chat.at(-1)
    const candidate=msg?.variables?.[msg.swipe_id??0]
    const slot=selectedRosterSlot(st.chat)
    const save=peekStat(slot)
    const user=save?.玩家名 || (save?.人物?.沈青舟?'沈青舟':'主角')
    const hero=save?.人物?.[user]
    const reason=controller.isRunning()?'回合进行中，请稍后填写。':
      controller.recoveryStatus?.().readOnly?'当前聊天为只读。':
      controller.hasPendingDraft() || candidate?.remake_pending?'请先完成上轮结算。':
      msg?.is_user?'末楼已有行动，请先补回复。':
      candidate?.remake_expired || candidate?.remake_meta&&!slot?'当前候选与正文不符或已超出回退范围，请切回已结算的候选。':
      slot?.remake_gzip&&!save?'当前候选的人物资料暂不可用。':''
    return {key:now,allowed:!reason,reason,privateAllowed:settings(ctx).allowNsfw===true,
      user:reason?'主角':user,female:!reason&&(hero?.性别==='女'||!hero?.性别&&hero?.体质?.元阴!=null&&hero?.体质?.元阳==null),
      names:reason?[]:currentRoster(st.chat).map(n=>n.label)}
  }
  async function syncReplies(){
    if(quick.hidden)return
    if(!refresh){
      if(loading)return
      quick.textContent='正在载入快捷回复…'
      loading=import('./replies.mjs')
      try{
        const {mountReplies}=await loading
        quick.replaceChildren()
        refresh=mountReplies(quick,{context})
      }catch{
        quick.textContent='快捷回复未载入，请收起后重试。'
        return
      }finally{loading=null}
    }
    if(quick.hidden)return
    const slot=selectedRosterSlot(st.chat)
    refresh()
    if(slot?.remake_gzip&&!peekStat(slot)&&!controller.isRunning()){
      const target=key
      try {await readStat(slot)} catch {return}
      if(!quick.hidden && target===key && selectedRosterSlot(st.chat)===slot)refresh()
    }
  }
  function show(panel){
    quick.hidden=panel!==quick
    options.hidden=panel!==options
    replyButton.setAttribute('aria-expanded',String(!quick.hidden))
    readButton.setAttribute('aria-expanded',String(!options.hidden))
    if(!quick.hidden)void syncReplies()
  }
  replyButton.onclick=()=>show(quick.hidden?quick:null)
  readButton.onclick=()=>show(options.hidden?options:null)
  bar.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||event.defaultPrevented||event.isComposing)return
    if(quick.hidden&&options.hidden)return
    const origin=quick.hidden?readButton:replyButton
    event.stopPropagation()
    show(null)
    origin.focus()
  })
  bar.querySelector('#remake_d_tutorial').onclick=()=>{
    if(bound(getCtx()))document.dispatchEvent(new CustomEvent('remake:open-tutorial'))
  }
  return ()=>{
    const next=identity(getCtx())
    reading(!!next)
    if(next!==key){
      key=next
      show(null)
      refresh?.()
      if(next)bar.style.setProperty('--cr-cloud','url("'+art('cloud')+'")')
    }else if(!quick.hidden)void syncReplies()
  }
}
