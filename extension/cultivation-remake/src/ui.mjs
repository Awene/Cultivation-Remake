// 方案 D 最小可观测 UI（绝不修改 TT 全局 Agent 开关、绝不劫持非目标卡发送键）
import '../ui/theme.js'
import { icon } from '../ui/opening/icons.mjs'
import { ensureExtensionSettings, getCharacterKey, isBoundSingleChat, escapeHtml } from './host-tt.mjs'
import { inspectProfileBadge } from './transport.mjs'
import { frameAvatar, validatePortrait } from '../ui/opening/portrait.mjs'
import { peekStat, readStat } from './history.mjs'
import { canStartOpening, mountEntrance } from './entrance.mjs'
import { managementOptions } from '../lib/npc/importance.mjs'

function openCreator(ctx,controller,chat,animate=false) {
  if(document.getElementById('remake-opening'))return
  const source=ctx.getCurrentChatId?.()
  if (!source || !isBoundSingleChat(ctx) || controller.isRunning() || controller.hasPendingDraft()) return
  const dialog=document.createElement('dialog')
  dialog.id='remake-opening'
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
  frame.remakeOpening={
    theme:RemakeTheme,
    card:ctx.characters[ctx.characterId].name,
    previewOnly:!canStartOpening(ctx,chat),
    profile:inspectProfileBadge(ctx.extensionSettings.connectionManager?.profiles?.find(p=>p.id===ensureExtensionSettings(ctx).profileId)).text,
    async start(choices) {
      if (!dialog.open || close.disabled) return
      close.disabled=true
      try {
        await controller.startOpening(choices,source,()=>dialog.close())
      } finally { close.disabled=false }
    }
  }
  frame.src=new URL('../ui/opening/index.html?tt'+(animate?'#rain':''),import.meta.url).href
  dialog.append(frame,close)
  document.body.append(dialog)
  dialog.showModal()
  frame.focus()
  return dialog
}

export function fillManagementCommand(input,command) {
  if (!input || !command || input.disabled || input.readOnly) return
  if (!input.value.split(/\r?\n/).some(line=>line.trim()===command)) {
    input.value+=(input.value && !input.value.endsWith('\n')?'\n':'')+command
    input.dispatchEvent(new Event('input',{bubbles:true}))
  }
  input.focus()
}

// 只读最后一楼已选候选的 MVU。旧楼面板没有修改当前人物的权限。
export function currentRoster(chat) {
  const msg=chat?.at(-1)
  if (!msg || msg.is_user || msg.is_system) return []
  const swipe=msg.swipe_id ?? 0
  const vars=msg.variables?.[swipe]
  if (!vars?.remake_meta?.commitVersion || vars.remake_meta.swipe!==swipe) return []
  const save=peekStat(vars)
  return save?managementOptions(save):[]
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
    <button id="remake_d_theme" type="button" class="remake-d-btn"></button>
    <details class="remake-roster">
      <summary>人物志</summary>
      <div class="remake-d-row">
        <select aria-label="选择已建档人物" class="text_pole"></select>
        <span class="remake-roster-actions"></span>
      </div>
      <small></small>
    </details>
    <span id="remake_d_status_text" class="remake-d-status"></span>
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
  function refreshRoster() {
    const msg=st.chat.at(-1), slot=msg?.variables?.[msg.swipe_id??0]
    if(slot?.remake_gzip && !peekStat(slot)){
      select.hidden=true
      roster.querySelector('.remake-roster-actions').replaceChildren()
      const note=roster.querySelector('small')
      note.textContent='正在读取本楼人物…'
      readStat(slot).then(()=>{
        if(roster.open && st.chat.at(-1)===msg && msg.variables[msg.swipe_id??0]===slot && peekStat(slot))refreshRoster()
      }).catch(()=>{if(st.chat.at(-1)===msg)note.textContent='本楼存档无法读取，请切换候选。'})
      return
    }
    const list=currentRoster(st.chat)
    const selected=list.find(x=>x.id===select.value) ?? list[0]
    select.replaceChildren(...list.map(x=>new Option((x.followed?'⭐ ':'')+x.label+' · '+(x.level || '待定级')+(x.locked?' · 已锁定':''),x.id)))
    select.hidden=!selected
    if (selected) select.value=selected.id
    const actions=roster.querySelector('.remake-roster-actions')
    actions.replaceChildren()
    for (const a of selected?.actions ?? []) {
      const btn=document.createElement('button')
      btn.className='remake-d-btn'
      btn.type='button'
      btn.textContent=a.title
      btn.disabled=controller.isRunning()
      btn.onclick=()=>{
        const live=currentRoster(st.chat).find(x=>x.id===selected.id)
        if (!isBoundSingleChat(getCtx()) || controller.isRunning() || !live?.actions.some(x=>x.command===a.command)) return refreshRoster()
        fillManagementCommand(document.querySelector('#send_textarea'),a.command)
      }
      actions.append(btn)
    }
    roster.querySelector('small').textContent=!selected?'本轮结算后可查看已建档人物。'
      :!selected.level?'旧档将在下次结算时补齐等级。'
      :!selected.actions.length?'称呼无法唯一识别，暂不能调级。'
      :'点击填入指令，经「本格行动」发送后生效。关注可优先查看离场近况，锁定可阻止自动升级。'
  }
  select.onchange=refreshRoster
  roster.ontoggle=()=>{ if (roster.open) refreshRoster() }

  function refreshUI(update = null) {
    if (update?.stageText) lastStageText = update.stageText
    const ctx = getCtx()
    const cfg = ensureExtensionSettings(ctx)
    const profiles = ctx.extensionSettings?.connectionManager?.profiles || []

    if (settingsBox) {
      const sel = settingsBox.querySelector('#remake_d_profile_sel')
      const badgeEl = settingsBox.querySelector('#remake_d_profile_badge')
      const bindCb = settingsBox.querySelector('#remake_d_bind_char')
      const thinkCb = settingsBox.querySelector('#remake_d_disable_think')
      const chapterCb = settingsBox.querySelector('#remake_d_auto_chapters')
      if (chapterCb) chapterCb.checked = cfg.autoChapters !== false

      if (sel) {
        const currentVal = cfg.profileId || ''
        sel.innerHTML = `<option value="">-- 请选择 DeepSeek / custom 连接 --</option>` +
          profiles.map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name || p.id)} [${escapeHtml(p.api || '?')}]</option>`).join('')
        sel.value = currentVal
      }

      const activeProf = profiles.find(p => p.id === cfg.profileId) || null
      if (badgeEl) {
        const badge = inspectProfileBadge(activeProf)
        badgeEl.className = `remake-d-badge ${badge.level}`
        badgeEl.textContent = badge.text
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
    syncEntrance()
    if (!bound) return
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
    const hasDraft = controller.hasPendingDraft()
    actionBar.querySelector('#remake_d_opening').disabled=running || hasDraft || !ctx.getCurrentChatId?.()
    actionBar.querySelector('#remake_d_run_btn').disabled = running || hasDraft
    actionBar.querySelector('#remake_d_stop_btn').disabled = !running
    actionBar.querySelector('#remake_d_retry_settle_btn').disabled = running || !hasDraft
    actionBar.querySelector('#remake_d_status_text').textContent = !running && hasDraft
      ? [update?.stageText, controller.pendingNotice()].filter(Boolean).join(' ')
      : lastStageText

    const diags = controller.getDiagnostics()
    actionBar.querySelector('#remake_d_diag_pre').textContent = diags.length
      ? diags.map(d => `[${d.ts.slice(11, 19)}] ${d.stage} -> ${d.status} (${d.elapsedMs}ms, req=${d.reqCount}${d.retries ? ', retry=' + d.retries : ''}) ${d.summary}`).join('\n')
      : '暂无记录'
  }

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
      await controller.retrySettlementOnly()
    } catch (err) {
      refreshUI({ stageText: `重试结算失败：${err?.message || err}` })
    }
  })

  st.eventSource.on(st.event_types.CHAT_CHANGED, () => refreshUI())
  st.eventSource.on(st.event_types.MESSAGE_SWIPED, () => refreshUI())
  for (const event of [st.event_types.MESSAGE_DELETED, st.event_types.MESSAGE_EDITED]) {
    if (event) st.eventSource.on(event, () => refreshUI())
  }
  refreshUI()
  return { refreshUI }
}
