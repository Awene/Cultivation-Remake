// 方案 D 最小可观测 UI（绝不修改 TT 全局 Agent 开关、绝不劫持非目标卡发送键）
import { ensureExtensionSettings, getCharacterKey, isBoundSingleChat, escapeHtml } from './host-tt.mjs'
import { inspectProfileBadge } from './transport.mjs'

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
      <div style="font-weight:700;color:#e3be76;margin-bottom:6px;">本格修仙 · 重构引擎（方案 D）</div>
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
    <button id="remake_d_run_btn" type="button" class="remake-d-btn">⚔ 本格行动</button>
    <button id="remake_d_stop_btn" type="button" class="remake-d-btn danger" disabled>停止</button>
    <button id="remake_d_retry_settle_btn" type="button" class="remake-d-btn" disabled>仅重试结算</button>
    <span id="remake_d_status_text" class="remake-d-status"></span>
    <details class="remake-d-diag">
      <summary style="cursor:pointer;">诊断日志（仅脱敏摘要，不含密钥与提示词）</summary>
      <pre id="remake_d_diag_pre">暂无记录</pre>
    </details>
  `
  if (sendForm && sendForm.parentElement) {
    sendForm.parentElement.insertBefore(actionBar, sendForm)
  }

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
        bindCb.checked = Boolean(key && cfg.boundCharacters?.[key])
      }
      if (thinkCb) {
        thinkCb.checked = cfg.disableThinking !== false
      }
    }

    const bound = isBoundSingleChat(ctx)
    actionBar.classList.toggle('hidden', !bound)
    if (!bound) return

    const running = controller.isRunning()
    const hasDraft = controller.hasPendingDraft()
    actionBar.querySelector('#remake_d_run_btn').disabled = running
    actionBar.querySelector('#remake_d_stop_btn').disabled = !running
    actionBar.querySelector('#remake_d_retry_settle_btn').disabled = running || !hasDraft
    actionBar.querySelector('#remake_d_status_text').textContent = lastStageText

    const diags = controller.getDiagnostics()
    actionBar.querySelector('#remake_d_diag_pre').textContent = diags.length
      ? diags.map(d => `[${d.ts.slice(11, 19)}] ${d.stage} -> ${d.status} (${d.elapsedMs}ms, req=${d.reqCount}${d.retries ? ', retry=' + d.retries : ''}) ${d.summary}`).join('\n')
      : '暂无记录'
  }

  // 事件绑定
  if (settingsBox) {
    settingsBox.querySelector('#remake_d_profile_sel')?.addEventListener('change', (e) => {
      const ctx = getCtx()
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
  refreshUI()
  return { refreshUI }
}
