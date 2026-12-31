// 方案 D 最小可观测 UI（绝不修改 TT 全局 Agent 开关、绝不劫持非目标卡发送键）
import '../ui/theme.js'
import { compatibility,approved } from './compatibility.mjs'
import { mountBackup } from './backup-ui.mjs'
import { mountReleases } from './release-ui.mjs'
import '../ui/npc-draft.js'
import { openProfileEditor } from '../ui/profile-editor.mjs'
import { icon } from '../ui/opening/icons.mjs'
import { ensureExtensionSettings, getCharacterKey, isBoundSingleChat } from './host-tt.mjs'
import { savedProfiles, profileLabel, planningStatus } from './onboarding.mjs'
import { frameAvatar, validatePortrait } from '../ui/opening/portrait.mjs'
import { peekStat, readStat } from './history.mjs'
import { canStartOpening, mountEntrance } from './entrance.mjs'
import { managementOptions } from '../lib/npc/importance.mjs'
import { gradeFields, hashText } from '../lib/settlement/mvu-commit.mjs'

function downloadFile(bytes,type,filename) {
  const url=URL.createObjectURL(new Blob([bytes],{type}))
  const link=document.createElement('a')
  link.href=url
  link.download=filename
  try { link.click() } finally { setTimeout(()=>URL.revokeObjectURL(url),30000) }
}

function openCreator(ctx,controller,chat,animate=false) {
  if(document.getElementById('remake-opening'))return
  const source=ctx.getCurrentChatId?.()
  if (!source || !isBoundSingleChat(ctx) || controller.isRunning() || controller.hasPendingDraft()) return
  const dialog=document.createElement('dialog')
  dialog.id='remake-opening'
  dialog.remakeSource=source
  dialog.setAttribute('aria-label','月下问道 · 自定义开局')
  const frame=document.createElement('iframe')
  frame.title='本格修仙 · 月下问道'
  const close=document.createElement('button')
  close.type='button'
  close.textContent='×'
  close.setAttribute('aria-label','关闭自定义开局')
  const mayClose=()=>!close.disabled&&frame.remakeOpening?.mayClose?.()!==false
  close.onclick=()=>{if(mayClose())dialog.close()}
  dialog.oncancel=e=>{if(!mayClose())e.preventDefault()}
  dialog.onclose=()=>{
    frame.remakeOpening.releaseTheme?.()
    dialog.remove()
  }
  // 仅本次打开的同源页面持有回调。不会从聊天正文监听建档消息。
  let sourceRelease
  try{
    if(controller.releases)sourceRelease=controller.openingSource()
    else controller.cardRelease?.()
  }catch(e){alert(e.message);return}
  frame.remakeOpening={
    preview:sourceRelease?.preview,
    artURL:(path,fallback)=>controller.art?.url(path,fallback)??fallback,
    theme:RemakeTheme,
    card:ctx.characters[ctx.characterId].name,
    previewOnly:controller.recoveryStatus?.().readOnly || !canStartOpening(ctx,chat),
    async start(choices) {
      if (!dialog.open || close.disabled) return
      close.disabled=true
      try {
        await controller.startOpening(choices,source,()=>dialog.close(),sourceRelease?.ref)
      } finally { close.disabled=false }
    }
  }
  frame.src=new URL('../ui/opening/index.html?tt'+(animate?'#rain':''),import.meta.url).href
  dialog.append(frame,close)
  if(controller.releases) {
    const menu=document.createElement('details'),summary=document.createElement('summary')
    menu.className='remake-opening-resources'
    summary.textContent='版本、图包与备份'
    const tip=document.createElement('div')
    tip.textContent='图包可跳过。更换版本或图包后，请先封存选择，再重开此页。'
    menu.append(summary,tip)
    const refresh=mountReleases(menu,controller,downloadFile,()=>{})
    const backups=document.createElement('div')
    menu.append(backups)
    const review=mountBackup({root:backups,controller,save:downloadFile,refresh:()=>{
      if (controller.currentRelease()) dialog.close()
    }})
    menu.ontoggle=()=>{review();if(menu.open)refresh()}
    dialog.append(menu)
  }
  document.body.append(dialog)
  dialog.showModal()
  // 过场会禁用 iframe，先让弹窗接收 Esc。水墨散尽后由 playInk 把焦点交给开局页。
  if(animate)dialog.focus({preventScroll:true})
  else frame.focus()
  return dialog
}

export function fillManagementCommand(input,command,actions=[]) {
  if (!input || !command || input.disabled || input.readOnly) return
  const levels=actions.filter(a=>a.target)
  const choices=levels.some(a=>a.command===command) ? levels : [{command}]
  globalThis.RemakeNpcDraft.revise(input,choices,command)
  input.focus()
}

// 只读最后一楼已选候选的 MVU。旧楼面板没有修改当前人物的权限。
export function currentRoster(chat) {
  const msg=chat?.at(-1)
  if (!msg || msg.is_user || msg.is_system) return []
  const swipe=msg.swipe_id ?? 0
  const vars=msg.variables?.[swipe]
  const meta=vars?.remake_meta, input=chat.at(-2)
  if (!meta?.commitVersion || meta.swipe!==swipe || vars.remake_pending || vars.remake_expired ||
      (meta.floor!=null && meta.floor!==chat.length-1) ||
      (meta.textHash && (typeof msg.mes!=='string' || meta.textHash!==hashText(msg.mes))) ||
      (meta.inputHash && (!input?.is_user || input.is_system || typeof input.mes!=='string' ||
        meta.inputHash!==hashText(input.mes)))) return []
  const save=peekStat(vars)
  if (!save) return []
  const list=managementOptions(save)
  // 自定义雪谷开局只看见绿衫修士。与楼层状态栏同口径，不用内部姓名拼指令。
  if (save.开局?.雪谷同行 && !save.人物.厉无常?.npc信息?.称呼) {
    const stranger=list.find(x=>x.id==='npc_enemy_li')
    if (stranger) Object.assign(stranger,{label:'绿衫修士',anonymous:true,actions:[]})
  }
  return list
}

// 只取所选候选已经公开的文字。重要性不授权显示人物书或内部背景。
export function rosterBackground(info) {
  if (!info) return []
  return [
    ['关系',info.道侣?'道侣':info.关系],
    ['外貌',info.隐藏预设外貌?undefined:info.外貌],
    ['着装',info.着装],
    ...Object.values(gradeFields).map(key=>[key,info.公开档案?.[key]])
  ].filter(([,v])=>typeof v==='string' && v.trim())
}

export function mountPlanDUI({ st, controller }) {
  const getCtx = () => SillyTavern.getContext()
  let lastStageText = '就绪（方案 D · 插件自控循环）'

  // 1. 扩展设置面板（选择规划/结算 Connection Profile + 显示 secret-id 安全徽标 + 绑定当前角色卡）
  const settingsHost = document.querySelector('#extensions_settings2') || document.querySelector('#extensions_settings')
  let settingsBox = null
  if (settingsHost) {
    settingsBox = document.createElement('div')
    settingsBox.id = 'remake_plan_d_settings'
    settingsBox.className = 'remake-d-settings'
    settingsBox.innerHTML = `
      <div class="remake-d-title">本格修仙 · 重构引擎（方案 D）</div>
      <button id="remake_d_control_settings" type="button" class="remake-d-btn" aria-haspopup="dialog">控制面板</button>
      <div class="remake-d-row">
        <label for="remake_d_profile_sel">规划/结算连接</label>
        <select id="remake_d_profile_sel" class="text_pole" style="flex:1;min-width:160px;"></select>
        <button id="remake_d_refresh_profiles" type="button" class="remake-d-btn">刷新</button>
      </div>
      <div class="remake-d-row">
        <span id="remake_d_profile_badge" class="remake-d-badge warn">未选择连接</span>
      </div>
      <div class="remake-d-row">
        <label><input id="remake_d_bind_char" type="checkbox" /> 绑定当前单人角色卡（仅绑定卡显示「本格行动」入口）</label>
      </div>
      <div class="remake-d-row">
        <label><input id="remake_d_disable_think" type="checkbox" checked /> DeepSeek 自动关闭思考（TT 原生 include_reasoning=false）</label>
        <label><input id="remake_d_auto_chapters" type="checkbox" checked /> 自动章节总结与封卷（达到条件后额外调用一次规划连接）</label>
      </div>
      <div class="remake-d-row">
        <label><input id="remake_d_allow_nsfw" type="checkbox" aria-describedby="remake_d_nsfw_note" /> 发送私密档案（NSFW）</label>
        <small id="remake_d_nsfw_note">默认关闭，所有绑定卡共用。开启后，仅在亲密场景向正文模型发送本轮指定成年人物的私密档案。关闭后保留存档和聊天记录。</small>
      </div>
    `
    settingsHost.appendChild(settingsBox)
  }

  // 2. 聊天输入区上方的独立「本格行动」控制条（仅在已绑定单人卡显示，不劫持原生发送键）
  const sendForm = document.querySelector('#send_form') || document.querySelector('#form_sheld')
  const actionBar = document.createElement('div')
  actionBar.id = 'remake_plan_d_bar'
  actionBar.className = 'remake-d-bar hidden'
  actionBar.innerHTML = `
    <span class="remake-hero-avatar" hidden><img alt="主角头像"></span>
    <button id="remake_d_opening" type="button" class="remake-d-btn">自定义开局</button>
    <button id="remake_d_run_btn" type="button" class="remake-d-btn">⚔ 本格行动</button>
    <button id="remake_d_stop_btn" type="button" class="remake-d-btn danger" disabled>停止</button>
    <button id="remake_d_retry_settle_btn" type="button" class="remake-d-btn" disabled>仅重试结算</button>
    <button id="remake_d_export_btn" type="button" class="remake-d-btn" hidden>导出草稿</button>
    <button id="remake_d_control" type="button" class="remake-d-btn" aria-haspopup="dialog">控制面板</button>
    <button id="remake_d_compat" type="button" class="remake-d-btn danger" hidden></button>
    <button id="remake_d_theme" type="button" class="remake-d-btn"></button>
    <details class="remake-roster">
      <summary>人物志<span class="remake-follow-count"></span></summary>
      <div class="remake-d-row">
        <select aria-label="选择已建档人物" class="text_pole"></select>
        <button type="button" class="remake-d-btn remake-follow" hidden></button>
        <button type="button" class="remake-d-btn remake-edit-profile" aria-haspopup="dialog" hidden>校录性征</button>
        <span class="remake-roster-actions"></span>
      </div>
      <details class="remake-background" hidden><summary>已知档案</summary><dl tabindex="0" aria-label="已知档案"></dl></details>
      <small role="status"></small>
    </details>
    <span id="remake_d_status_text" class="remake-d-status" role="status" aria-atomic="true"></span>
    <details class="remake-d-diag remake-session">
      <summary>当前局与恢复</summary>
      <dl aria-live="polite"></dl>
      <div class="remake-points" hidden>
        <select class="text_pole" aria-label="选择恢复点所在楼层"></select>
        <button type="button" class="remake-d-btn">导出所选分支</button>
        <small>仅包含所选回复及其前文。其他候选和未结算草稿须另行保存。</small>
      </div>
    </details>
    <details class="remake-d-diag">
      <summary style="cursor:pointer;">诊断日志（仅脱敏摘要，不含密钥与提示词）</summary>
      <pre id="remake_d_diag_pre">暂无记录</pre>
    </details>
  `
  if (sendForm && sendForm.parentElement) {
    sendForm.parentElement.insertBefore(actionBar, sendForm)
  }

  const themeButton=actionBar.querySelector('#remake_d_theme')
  themeButton.onclick=RemakeTheme.toggle
  RemakeTheme.subscribe(dark=>{
    const label='切换至'+(dark?'日间':'夜间')+'模式'
    themeButton.title=label
    themeButton.setAttribute('aria-label',label)
    themeButton.innerHTML=icon(dark?'day':'night')
  })
  const syncEntrance=mountEntrance({st,context:getCtx,bound:isBoundSingleChat,actionBar,
    enter:(ctx,animate)=>openCreator(ctx,controller,st.chat,animate)})
  const roster=actionBar.querySelector('.remake-roster')
  const select=roster.querySelector('select')
  const star=roster.querySelector('.remake-follow')
  const edit=roster.querySelector('.remake-edit-profile')
  const count=roster.querySelector('.remake-follow-count')
  const archive=roster.querySelector('.remake-background')
  const note=roster.querySelector('small')
  function refreshRoster(notice='') {
    const chatId=getCtx().getCurrentChatId?.()
    const readOnly=!!controller.recoveryStatus?.().readOnly
    const msg=st.chat.at(-1), slot=msg?.variables?.[msg.swipe_id??0]
    const current=()=>getCtx().getCurrentChatId?.()===chatId && st.chat.at(-1)===msg &&
      msg?.variables?.[msg.swipe_id??0]===slot
    const actions=roster.querySelector('.remake-roster-actions')
    actions.replaceChildren()
    count.textContent=''
    edit.hidden=star.hidden=archive.hidden=true
    edit.onclick=null
    star.onclick=null
    if(slot?.remake_gzip && !slot.remake_pending && !peekStat(slot)){
      select.hidden=true
      note.textContent='正在读取本楼人物…'
      readStat(slot).then(()=>{
        if(roster.open && current() && peekStat(slot))refreshRoster()
      }).catch(()=>{if(current())note.textContent='本楼存档无法读取，请切换候选。'})
      return
    }
    const list=currentRoster(st.chat)
    const selected=list.find(x=>x.id===select.value) ?? list[0]
    const totals=new Map(), seen=new Map()
    for (const x of list) totals.set(x.label,(totals.get(x.label)??0)+1)
    select.replaceChildren(...list.map(x=>{
      const n=(seen.get(x.label)??0)+1
      seen.set(x.label,n)
      const label=x.label+(totals.get(x.label)>1?'（'+n+'）':'')
      return new Option((x.followed?'★ ':'')+label+' · '+(x.level || '待定级')+(x.locked?' · 已锁定':''),x.id)
    }))
    select.hidden=!selected
    const save=peekStat(slot)
    const hero=save?.玩家名??'沈青舟'
    if(save?.人物?.[hero]&&slot.remake_meta?.statHash&&!slot.remake_pending&&!slot.remake_expired){
      edit.hidden=false
      edit.disabled=readOnly||controller.isRunning()||controller.hasPendingDraft()
      edit.onclick=()=>{
        if(!current()||edit.disabled)return refreshRoster()
        const people=[{id:'player',label:hero+' · 主角'},...list.map((p,i)=>({id:p.id,label:select.options[i].text}))]
        openProfileEditor({controller,people,selected:selected?.id,chatId,slot,current,saved:()=>refreshRoster('已保存人物资料。')})
      }
    }
    if (!selected) {
      note.textContent=slot?.remake_pending?'请先完成当前候选的结算。':!edit.hidden?notice||'可校录主角资料。':'本轮结算后可查看已建档人物。'
      return
    }
    select.value=selected.id
    count.textContent=' · 关注 '+list.filter(x=>x.followed).length
    if (list.filter(x=>x.id===selected.id).length!==1) {
      note.textContent='人物编号重复，暂不能操作。'
      return
    }
    const npc=Object.values(peekStat(slot).人物).find(p=>p.人物ID===selected.id)
    const info=npc?.npc信息
    const rows=rosterBackground(selected.anonymous?{公开档案:info?.公开档案}:info)
    archive.hidden=!rows.length
    archive.querySelector('dl').replaceChildren(...rows.flatMap(([key,value])=>{
      const dt=document.createElement('dt'), dd=document.createElement('dd')
      dt.textContent=key
      dd.textContent=value
      return [dt,dd]
    }))
    const pending=controller.hasPendingDraft()
    const follow=!selected.followed
    star.hidden=false
    star.textContent=follow?'☆ 关注':'★ 取消关注'
    star.setAttribute('aria-pressed',String(selected.followed))
    const verified=slot.remake_meta.statHash && slot.remake_meta.textHash && slot.remake_meta.floor===st.chat.length-1
    star.disabled=readOnly || controller.isRunning() || pending || !verified
    star.onclick=async()=>{
      if (!current() || select.value!==selected.id || star.disabled) return refreshRoster()
      let result
      try {
        await controller.setNpcFollow({chatId,slot,id:selected.id,follow})
        result=follow?'已特别关注。':'已取消关注。'
      } catch (err) {
        result=err.message || '关注未保存，请重试。'
      }
      if (getCtx().getCurrentChatId?.()===chatId && st.chat.at(-1)===msg &&
          (msg.swipe_id??0)===slot.remake_meta.swipe && select.value===selected.id && roster.open) {
        refreshRoster(result)
        if (document.activeElement===document.body) star.focus({preventScroll:true})
      }
    }
    // 兼容玩家手写的旧指令。人物志只将调级和锁定写入草稿，重名时仍可按 ID 关注。
    for (const a of selected.actions) {
      if (a.follow!=null) continue
      const btn=document.createElement('button')
      btn.className='remake-d-btn'
      btn.type='button'
      btn.textContent=a.title
      btn.disabled=controller.isRunning()
      btn.onclick=()=>{
        const live=currentRoster(st.chat).find(x=>x.id===selected.id)
        if (!current() || !isBoundSingleChat(getCtx()) || controller.isRunning() || !live?.actions.some(x=>x.command===a.command)) return refreshRoster()
        fillManagementCommand(document.querySelector('#send_textarea'),a.command,live.actions)
      }
      actions.append(btn)
    }
    note.textContent=notice || (pending?'请先完成当前候选的结算。'
      :!verified?'本楼缺少存档校验，请在下一楼结算后关注。'
      :!selected.level?'旧档将在下次结算时补齐等级。'
      :!selected.actions.length?'可直接关注。称呼无法唯一识别，暂不能调级。'
      :'关注直接保存到当前候选，优先查看离场近况。调级和锁定需发送指令。')
  }
  select.onchange=()=>refreshRoster()
  roster.ontoggle=()=>{ if (roster.open) refreshRoster() }

  const session=actionBar.querySelector('.remake-session')
  const fields=session.querySelector('dl')
  const points=session.querySelector('.remake-points')
  const floors=points.querySelector('select'),download=points.querySelector('button')
  const backupPanel=document.createElement('div')
  session.append(backupPanel)
  const updateBackup=mountBackup({root:backupPanel,controller,save:downloadFile,refresh:()=>refreshUI()})
  const updateRelease=mountReleases(session,controller,downloadFile,()=>refreshUI())
  let inspection=0
  async function refreshSession() {
    const ticket=++inspection
    points.hidden=true
    if (!session.open) return
    if (controller.isRunning()) {
      fields.textContent='本轮结束后更新。'
      return
    }
    fields.textContent='正在核对当前候选…'
    let rows
    try { rows=await controller.inspectChat() } catch { /* 只影响此视图 */ }
    if (ticket!==inspection || !session.open) return
    if (!rows) {
      fields.textContent='无法核对当前候选，请重新展开。'
      return
    }
    updateRelease()
    const choices=controller.listPoints()
    floors.replaceChildren(...choices.map(({floor,swipe},i)=>new Option('楼 '+floor+' · 候选 '+(swipe+1),String(i))))
    points.hidden=!choices.length
    download.onclick=async()=>{
      download.disabled=true
      try {
        const point=await controller.exportPoint(choices[floors.selectedIndex])
        if (ticket!==inspection || !session.open) return
        const message=point.verified?'导出所选分支的恢复点。':'无法验证，文件只能保全原始资料。'
        if (window.confirm(message+'含正文和人物私密资料，请妥善保存。确认下载吗？'))
          saveJSON((controller.releases && point.verified)?(await controller.backup.exportChat({point})).file:point,
            (point.verified?'恢复点':'原始资料')+'-'+point.selected.floor)
      } catch(e) { fields.textContent='导出失败，'+e.message }
      finally { download.disabled=false }
    }
    fields.replaceChildren(...rows.flatMap(([label,value])=>{
      const dt=document.createElement('dt'),dd=document.createElement('dd')
      dt.textContent=label
      dd.textContent=value
      return [dt,dd]
    }))
  }
  session.ontoggle=refreshSession

  function refreshUI(update = null) {
    if (update?.stageText) lastStageText = update.stageText
    const ctx = getCtx()
    const cfg = ensureExtensionSettings(ctx)
    const profiles = savedProfiles(ctx)

    if (settingsBox) {
      const sel = settingsBox.querySelector('#remake_d_profile_sel')
      const badgeEl = settingsBox.querySelector('#remake_d_profile_badge')
      const bindCb = settingsBox.querySelector('#remake_d_bind_char')
      const thinkCb = settingsBox.querySelector('#remake_d_disable_think')
      const chapterCb = settingsBox.querySelector('#remake_d_auto_chapters')
      if (chapterCb) chapterCb.checked = cfg.autoChapters !== false
      const privateCb = settingsBox.querySelector('#remake_d_allow_nsfw')
      if (privateCb) {
        privateCb.checked = cfg.allowNsfw === true
        privateCb.disabled = controller.isRunning()
      }

      if (sel) {
        const currentVal = cfg.profileId || ''
        sel.replaceChildren(new Option('-- 请选择 DeepSeek / custom 连接 --',''),...profiles.map(p=>new Option(profileLabel(p),p.id)))
        sel.value = currentVal
      }

      const controlButton=settingsBox.querySelector('#remake_d_control_settings')
      controlButton.textContent=isBoundSingleChat(ctx)?'控制面板':'控制面板 · 环境检测'
      if (badgeEl) {
        const plan = planningStatus(ctx,cfg.profileId)
        badgeEl.className = 'remake-d-badge '+(plan.issue?'warn':'ok')
        badgeEl.textContent = plan.issue??(plan.name+' · 配置可读，未试连')
      }
      if (bindCb) {
        const key = getCharacterKey(ctx)
        bindCb.disabled = !key
        bindCb.checked = Boolean(key && isBoundSingleChat(ctx))
      }
      if (thinkCb) {
        thinkCb.checked = cfg.disableThinking !== false
      }
    }

    const bound = isBoundSingleChat(ctx)
    warnings()
    updateBackup()
    controller.syncOwner?.()
    syncEntrance()
    if (!bound) {session.open=false;fields.replaceChildren();return}
    if (session.open) void refreshSession()
    // 立绘只随首楼保存一次，不写入每轮角色数值，也不改动 TT 的全局头像。
    const badge=actionBar.querySelector('.remake-hero-avatar')
    const photo=st.chat[0]?.extra?.remakePortrait
    if (badge.photo!==photo) {
      badge.photo=photo
      const img=badge.querySelector('img')
      badge.hidden=true
      img.removeAttribute('src')
      if (photo) {
        try {
          validatePortrait(photo)
          frameAvatar(img,photo)
          badge.hidden=false
        } catch { /* 无效的旧聊天附件不影响行动栏 */ }
      }
    }
    if (roster.open) refreshRoster()

    const running = controller.isRunning()
    const hasDraft = !running && controller.hasPendingDraft()
    const recovery=running ? {} : controller.recoveryStatus?.() ?? {canRetry:hasDraft}
    const blocked=running || hasDraft || !!recovery.readOnly
    actionBar.querySelector('#remake_d_opening').disabled=blocked || !ctx.getCurrentChatId?.()
    actionBar.querySelector('#remake_d_run_btn').disabled=blocked
    actionBar.querySelector('#remake_d_stop_btn').disabled=!running
    const retry=actionBar.querySelector('#remake_d_retry_settle_btn')
    retry.disabled=running || !recovery.canRetry
    retry.textContent=recovery.interrupted?'确认重新核验':recovery.stage==='PENDING_SAVE'?'核对并补存':'仅重试结算'
    const download=actionBar.querySelector('#remake_d_export_btn')
    download.hidden=!recovery.canExport
    download.disabled=running
    const status=actionBar.querySelector('#remake_d_status_text')
    status.classList.toggle('remake-d-warning',!!recovery.memoryOnly || !!recovery.readOnly || !!recovery.interrupted)
    status.textContent=!running && recovery.message
      ? [update?.stageText,recovery.message].filter(Boolean).join(' ')
      : [lastStageText,recovery.source].filter(Boolean).join(' · ')

    const diags = controller.getDiagnostics()
    actionBar.querySelector('#remake_d_diag_pre').textContent = diags.length
      ? diags.map(d => `[${d.ts.slice(11, 19)}] ${d.stage} -> ${d.status} (${d.elapsedMs}ms, req=${d.reqCount}${d.retries ? ', retry=' + d.retries : ''}) ${d.summary}`).join('\n')
      : '暂无记录'
  }

  async function control(start,setup=false,selectedRelease) {
    try{
      const {openControl}=await import('../ui/control/index.mjs')
      await openControl({st,getCtx,cfg:ensureExtensionSettings(getCtx()),settingsBox,actionBar,controller,save:downloadFile,
        refresh:()=>refreshUI(),reopen:id=>control('home',true,id),start,setup,selectedRelease})
    }catch(e){refreshUI({stageText:'控制面板未能打开，'+e.message})}
  }
  const badge=actionBar.querySelector('#remake_d_compat')
  function warnings(){
    if(!badge||!approved.presets.length&&!approved.plugins.length)return
    const ctx=getCtx()
    const count=isBoundSingleChat(ctx)?compatibility(ctx,controller.currentRelease()).warnings.length:0
    badge.hidden=!count
    badge.textContent=count?'冲突 '+count+' 项 · 查看原因':''
  }
  if(approved.presets.length||approved.plugins.length)setInterval(warnings,2500)
  badge?.addEventListener('click',()=>control('models'))
  actionBar.querySelector('#remake_d_control')?.addEventListener('click',()=>control('home'))
  settingsBox?.querySelector('#remake_d_control_settings')?.addEventListener('click',()=>control(isBoundSingleChat(getCtx())?'game':'home'))
  // 事件绑定
  if (settingsBox) {
    settingsBox.querySelector('#remake_d_profile_sel')?.addEventListener('change', (e) => {
      const ctx = getCtx()
      controller.cancel()
      controller.cancelChapters()
      ensureExtensionSettings(ctx).profileId = e.target.value
      ctx.saveSettingsDebounced?.()
      refreshUI()
    })
    settingsBox.querySelector('#remake_d_refresh_profiles')?.addEventListener('click', () => refreshUI())
    settingsBox.querySelector('#remake_d_bind_char')?.addEventListener('change', (e) => {
      const ctx = getCtx()
      const key = getCharacterKey(ctx)
      if (!key) return
      const cfg = ensureExtensionSettings(ctx)
      cfg.boundCharacters ??= {}
      cfg.boundCharacters[key] = Boolean(e.target.checked)
      if (!e.target.checked) {
        controller.cancel()
        controller.cancelChapters()
      }
      ctx.saveSettingsDebounced?.()
      refreshUI()
    })
    settingsBox.querySelector('#remake_d_auto_chapters')?.addEventListener('change', (e) => {
      const ctx = getCtx()
      ensureExtensionSettings(ctx).autoChapters = Boolean(e.target.checked)
      if (!e.target.checked) controller.cancelChapters()
      ctx.saveSettingsDebounced?.()
      refreshUI()
    })
    settingsBox.querySelector('#remake_d_allow_nsfw')?.addEventListener('change', e => {
      const ctx = getCtx()
      if (!controller.isRunning()) {
        ensureExtensionSettings(ctx).allowNsfw = e.target.checked === true
        ctx.saveSettingsDebounced?.()
      }
      refreshUI()
    })
    settingsBox.querySelector('#remake_d_disable_think')?.addEventListener('change', (e) => {
      const ctx = getCtx()
      ensureExtensionSettings(ctx).disableThinking = Boolean(e.target.checked)
      ctx.saveSettingsDebounced?.()
      refreshUI()
    })
  }

  actionBar.querySelector('#remake_d_opening').onclick=()=>openCreator(getCtx(),controller,st.chat)
  actionBar.querySelector('#remake_d_run_btn')?.addEventListener('click', async () => {
    const inputEl = document.querySelector('#send_textarea')
    const text = inputEl?.value || ''
    try {
      await controller.runFullTurn(text)
    } catch (err) {
      refreshUI({ stageText: `中止：${err?.message || err}` })
    }
  })

  actionBar.querySelector('#remake_d_stop_btn')?.addEventListener('click', () => {
    controller.cancel()
    refreshUI({ stageText: '已停止本轮' })
  })

  actionBar.querySelector('#remake_d_retry_settle_btn')?.addEventListener('click', async () => {
    try {
      const restartInterrupted=controller.recoveryStatus?.().interrupted
      if (restartInterrupted && !window.confirm('未找回上一次核验结果。请先检查原聊天和已导出的草稿。继续将重新请求核验，结果可能不同。确认继续吗？')) return
      await controller.retrySettlementOnly({restartInterrupted})
    } catch (err) {
      refreshUI({ stageText: `重试结算失败：${err?.message || err}` })
    }
  })

  function saveJSON(backup,name) {
    downloadFile(JSON.stringify(backup),'application/json','Remake-'+name+'-'+Date.now()+'.json')
  }
  actionBar.querySelector('#remake_d_export_btn').onclick=()=>{
    try {
      const backup=controller.exportPending()
      if (!window.confirm('草稿包含玩家输入、正文和人物私密资料。请自行妥善保存。它仅用于保留本次进度，不能直接导入为完整存档。确认下载吗？')) return
      saveJSON(backup,'草稿-'+backup.draft.targetFloor)
    } catch (err) {
      refreshUI({stageText:'导出失败，'+err.message})
    }
  }
  st.eventSource.on(st.event_types.CHAT_CHANGED, () => {
    const dialog=document.getElementById('remake-opening')
    if (dialog?.open && dialog.remakeSource!==getCtx().getCurrentChatId?.())dialog.close()
    lastStageText=''
    refreshUI()
  })
  st.eventSource.on(st.event_types.MESSAGE_SWIPED, () => {lastStageText='';refreshUI()})
  for (const event of [st.event_types.MESSAGE_DELETED, st.event_types.MESSAGE_EDITED]) {
    if (event) st.eventSource.on(event, () => refreshUI())
  }
  refreshUI()
  return { refreshUI }
}
