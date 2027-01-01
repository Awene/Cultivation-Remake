// 只在折页内保留预检摘要。正文、候选和快照由备份控制器处理。
// 操作栏和控制面板下载同一次校验得到的文件，确认后不重新读取聊天或再次打包。
export async function downloadPoint(controller,choice,current,save) {
  if(!choice || !current())return
  const {point,file,verified}=await controller.preparePointDownload(choice)
  if(!current())return
  const message=verified?'导出所选分支的恢复点。':'无法验证，文件只能保全原始资料，不能作为可玩副本恢复。'
  if(!window.confirm(message+'含正文和人物私密资料，请妥善保存。确认下载吗？') || !current())return
  const name=verified?'恢复点':'原始资料'
  return save(JSON.stringify(file),'application/json','Remake-'+name+'-'+point.selected.floor+'-'+Date.now()+'.json')
}

function add(parent,tag,text) {
  const el=document.createElement(tag)
  if (text!=null) el.textContent=text
  parent.append(el)
  return el
}
function action(parent,text) {
  const button=add(parent,'button',text)
  button.type='button'
  button.className='remake-d-btn'
  return button
}
const kinds={chat:'对话备份',offline:'离线恢复包',point:'恢复点'}
const numbers=new Intl.NumberFormat('zh-CN')
const count=n=>Number.isSafeInteger(n) && n>=0?numbers.format(n):'未知'
const privacy='文件含玩家输入、正文和人物私密资料，请妥善保管。'

export function mountBackup({root,controller,save,refresh}) {
  const api=controller.backup
  if (!api) return ()=>{}
  root.classList.add('remake-backup')
  root.replaceChildren()
  add(root,'style',`
    .remake-backup {line-height:1.6;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
    .remake-backup details {border-top:1px solid var(--remake-edge);padding-block:4px}
    .remake-backup summary {cursor:pointer;padding:5px 2px;color:var(--remake-gold);font-weight:600}
    .remake-backup summary:hover {color:var(--remake-jade)}
    .remake-backup :is(button,summary,select) {min-height:32px;box-sizing:border-box;touch-action:manipulation}
    .remake-backup select {width:min(26em,100%);padding:4px;border:1px solid var(--remake-edge);border-radius:4px;background:var(--remake-wash);color:var(--remake-ink);font:inherit}
    .remake-backup :focus-visible {outline:2px solid var(--remake-jade);outline-offset:-2px}
    .remake-backup .backup-buttons {display:flex;gap:6px;flex-wrap:wrap;margin-block:6px}
    .remake-backup .backup-report:not(:empty) {background:var(--remake-wash);color:var(--remake-ink);margin-block:6px;padding:6px 9px}
    .remake-backup ul {padding-inline-start:1.4em;margin:4px 0;max-height:min(24vh,160px);overflow:auto;color:var(--remake-red)}
    .remake-backup [role=status] {color:var(--remake-jade)}
    .remake-backup [role=status][data-error] {color:var(--remake-red)}
  `)
  const box=add(root,'details')
  add(box,'summary','保存、备份与恢复')
  const reason=add(box,'div')
  const actions=add(box,'div')
  actions.className='backup-buttons'
  const commit=action(actions,'保存当前进度')
  const chat=action(actions,'导出对话')
  const offline=action(actions,'导出离线包')
  const privacyInfo=add(box,'div','未加载的候选或其他插件的资料可能缺失，未结算草稿请另存。'+privacy)
  const offlineInfo=add(box,'div')
  const file=add(box,'input')
  file.type='file'
  file.accept='.json,application/json'
  file.hidden=true
  file.setAttribute('aria-label','备份或恢复点文件')
  const check=add(box,'div')
  check.className='backup-buttons'
  const pick=action(check,'选择文件校验')

  const hint=add(box,'div')
  const report=add(box,'div')
  report.className='backup-report'
  const options=add(box,'div')
  const label=add(options,'label','恢复方式　')
  const route=add(label,'select')
  route.name='remake-backup-route'
  const plan=add(options,'div')
  plan.setAttribute('aria-live','polite')
  const restore=action(box,'恢复为副本')
  const status=add(box,'div')
  status.setAttribute('role','status')
  status.setAttribute('aria-atomic','true')

  let target,scope,epoch=0,scopeEpoch=0,busy=false,preview,chooser,watch
  const visible=()=>box.open && root.isConnected && !root.closest('details:not([open]),dialog:not([open]),[hidden],.remake-d-bar.hidden')
  function say(text='',error=false) {
    status.textContent=text
    status.toggleAttribute('data-error',error)
  }
  function discard(token) {
    if (token) api.discardPreview(token)
  }
  function clear() {
    discard(preview?.token)
    preview=undefined
    report.replaceChildren()
    route.replaceChildren()
    options.hidden=true
    plan.textContent=''
    say()
  }
  function reset(cap) {
    epoch++
    if (!cap || cap.scope!==scope) scopeEpoch++
    target=cap?.targetKey
    scope=cap?.scope
    clear()
    restore.hidden=true
    reason.textContent=''
    file.value=''
  }
  function update() {
    if (!visible()) {
      if (target!==undefined || preview || busy) reset()
      return
    }
    let cap
    try { cap=api.capabilities() } catch { cap={reason:'暂时无法识别当前聊天，请重新打开备份页。'} }
    if (target!==cap.targetKey || scope!==cap.scope) reset(cap)
    reason.textContent=cap.reason || ''
    commit.disabled=busy || !cap.canSave
    chat.disabled=busy || !cap.canExport
    offline.disabled=chat.disabled || !cap.canOffline
    privacyInfo.hidden=offlineInfo.hidden=!cap.canExport
    hint.textContent=cap.canImport?'选取对话备份、恢复点或离线包。校验通过后可在当前空聊天恢复。':'下载后请选取实际文件校验。恢复副本只在新的空聊天中进行。'
    offlineInfo.textContent=cap.canOffline?
      '离线包会尝试附上恢复资料。若有缺件仍需补齐，继续生成还需模型。':'当前无法导出离线包。'
    pick.disabled=busy || cap.targetKey===undefined
    restore.hidden=!preview
    const ready=cap.canImport && preview?.canImport && preview.verified!==false && !!preview.token
    restore.disabled=busy || !ready
    options.hidden=!ready || !preview.upgrades?.length
    route.disabled=busy || options.hidden
    return cap
  }
  function close() {
    watch?.abort()
    box.open=false
    reset()
  }
  box.ontoggle=()=>{
    if (!box.open) return close()
    watch=new AbortController()
    const listeners={signal:watch.signal}
    for(let p=root.parentElement;p;p=p.parentElement) {
      if (p.matches('details')) p.addEventListener('toggle',()=>{if (!p.open) close()},listeners)
      if (p.matches('dialog')) p.addEventListener('close',close,listeners)
    }
    window.addEventListener('pagehide',close,listeners)
    update()
  }
  function selectedRoute() {
    return preview?.upgrades?.find(item=>item.id===route.value)
  }
  route.onchange=()=>{
    plan.textContent=selectedRoute()?.summary || '沿用原版，原局和文件保持不变。'
  }
  function summary(text,issues) {
    report.replaceChildren()
    add(report,'strong',text)
    if (issues.length) {
      const list=add(report,'ul')
      list.tabIndex=0
      list.setAttribute('aria-label','备份注意事项')
      for (const issue of issues) add(list,'li',issue)
    }
  }
  async function run(button,label,work) {
    const before=target
    if (!update() || busy || button.disabled || button.hidden) return
    if (before!==undefined && before!==target) return say('聊天或候选已变更，请核对后重新操作。',true)
    const ticket=epoch,chatTicket=scopeEpoch
    // 写入副本后空聊天会变成新进度。仅完成回执可放宽到同一账号、角色和聊天。
    const valid=(completed=false)=>!!update() && (ticket===epoch || (completed && !!scope && chatTicket===scopeEpoch))
    busy=true
    if (button!==restore) clear()
    say(label+'中…')
    update()
    try {
      await work(valid)
    } catch(e) {
      if (valid(button===restore)) say(label+'失败。'+(e.message || '请核对当前聊天后重试。'),true)
    } finally {
      busy=false
      if (valid() && document.activeElement===document.body) (button.hidden?pick:button).focus()
    }
  }

  function completed(message) {
    say(message)
    try { refresh?.() } catch { say(message+' 请重新打开页面核对显示。') }
  }
  commit.onclick=()=>run(commit,'保存',async valid=>{
    const message=await api.saveCurrent()
    if (!valid()) return
    completed(message)
  })
  function exportFile(button,offline) {
    return run(button,'导出',async valid=>{
      const {file,issues,candidates}=await api.exportChat({offline})
      if (!valid()) return
      const name=offline?kinds.offline:kinds.chat
      const title=name+' · 取得 '+count(candidates)+' 个候选'+(file.version===2?' · 分块格式 v2，恢复需支持此格式的插件':'')
      summary(title,issues)
      const gaps=issues.length?'\n'+issues.slice(0,4).join('\n')+(issues.length>4?'\n还有其他缺口，请先核对清单。':''):''
      if (!window.confirm(title+gaps+'\n'+privacy+'确认下载吗？')) return say('已取消下载。')
      if (!valid()) return
      await save(JSON.stringify(file),'application/json','Remake-'+name+'-'+Date.now()+'.json')
      if (valid()) say('已请求下载，文件尚未验证。请点「选择文件校验」检查实际下载的文件。')
    })
  }
  chat.onclick=()=>exportFile(chat,false)
  offline.onclick=()=>exportFile(offline,true)
  pick.onclick=()=>{
    if (!update() || busy) return
    chooser=epoch
    file.click()
  }
  file.onchange=()=>{
    const chosen=file.files?.[0]
    file.value=''
    const old=chooser
    chooser=undefined
    if (!chosen || !update() || (old!==undefined && epoch!==old)) return
    run(pick,'文件校验',async valid=>{
      const p=await api.inspectFile(chosen)
      if (!valid()) return discard(p.token)
      preview=p
      const stats=p.verified===false?'候选和快照未核实':count(p.turns)+' 轮 · '+count(p.candidates)+' 个候选'
      summary((kinds[p.kind] || '备份')+' · '+stats,p.issues)
      if (p.verified!==false) add(report,'div','快照 '+count(p.snapshots)+' · 过期 '+count(p.expired))
      add(report,'div','版本　'+(p.versions.join('、') || '未提供'))
      if (p.canImport && p.upgrades?.length) {
        route.append(new Option('原版恢复',''))
        for (const item of p.upgrades) route.append(new Option('升级副本至'+item.label,item.id))
        route.onchange()
      }
      const cap=update()
      if (!p.canImport || !p.token) say('文件检查完成，当前仅能查看清单。')
      else if (!cap.canImport) say('文件检查完成。请到新的空聊天中重新选择文件。')
      else say('文件检查完成，尚未写入。请核对清单后再恢复。')
    })
  }
  restore.onclick=()=>run(restore,'恢复',async valid=>{
    const p=preview,upgrade=selectedRoute()
    const notice=(upgrade?'升级副本至'+upgrade.label+'。'+upgrade.summary+'\n':'原版恢复。\n')+
      (p.issues.length?'有 '+p.issues.length+' 项注意事项，请先核对清单。\n':'')
    if (!window.confirm(notice+'确认将「'+kinds[p.kind]+'」中的 '+count(p.candidates)+' 个候选恢复到当前空聊天吗？原聊天保持不变。'))
      return say('已取消恢复，未写入聊天。')
    if (!valid()) return
    if (!api.capabilities().canImport || preview!==p || selectedRoute()!==upgrade)
      return say('恢复条件已改变，请重新选择文件校验。',true)
    preview=undefined
    try {
      const message=await api.importCopy(p.token,upgrade?.id)
      if (!valid(true)) return
      report.replaceChildren()
      completed(message)
    } finally { discard(p.token) }
  })
  return update
}
