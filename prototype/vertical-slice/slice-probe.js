// 隔离便携 TT 2.5.1 垂直切片探针（turn.mjs 拼接在上方）
// 串联真实 4 阶段：TT原生规划Agent(真战斗+世界书+记忆+handoff) → TT普通流式正文(Gemini 4H + Meowssiah) → TT原生结算Agent(自修核验) → 原子落盘+战报面板渲染

import * as st from '/script.js'
import { oai_settings as settings } from '/scripts/openai.js'
const endpoint = '__PROBE_URL__'
const bus = st.eventSource
const events = st.event_types

async function post(path, data, signal) {
  const r = await fetch(endpoint + '/' + path, {
    method: 'POST',
    body: JSON.stringify(data || {}),
    signal,
    credentials: 'omit'
  })
  if (!r.ok) throw new Error(`${path} HTTP ${r.status}: ${await r.text()}`)
  return r.json()
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

// 最小版战报面板前端渲染：先用安全占位符避开 DOMPurify 清理 <panel/>，格式化后再替换为可折叠修仙战报卡
function renderProseWithPanels(mesEl, cleanProse, charName, index, panels) {
  if (!mesEl) return false
  const tokenMap = new Map()
  let pre = String(cleanProse || '')
  for (const [pid, p] of Object.entries(panels || {})) {
    const marker = `REMAKE_BATTLE_PANEL_SLOT_${pid}`
    const re = new RegExp(`<panel\\s+id=["']${pid}["']\\s*\\/?>`, 'gi')
    if (re.test(pre)) {
      pre = pre.replace(re, `\n${marker}\n`)
      tokenMap.set(marker, [
        `<details class="remake-battle-panel" open style="margin:10px 0;padding:10px 14px;border:1px solid rgba(196,164,116,.55);border-radius:8px;background:rgba(28,24,20,.65);color:#e9dfc8;font-size:13px;line-height:1.55;">`,
        `<summary style="cursor:pointer;font-weight:600;color:#e3be76;">⚔ ${escapeHtml(p.title)} ｜ ${escapeHtml(p.summary)}</summary>`,
        `<pre style="margin:8px 0 0;white-space:pre-wrap;font-family:inherit;font-size:12px;color:#d6ccb8;">${escapeHtml((p.rounds || []).join('\n\n'))}</pre>`,
        `</details>`
      ].join(''))
    }
  }
  let html = typeof st.messageFormatting === 'function'
    ? st.messageFormatting(pre, charName, false, false, index)
    : escapeHtml(pre).replace(/\n/g, '<br>')
  let replaced = false
  for (const [marker, cardHtml] of tokenMap.entries()) {
    if (html.includes(marker)) {
      html = html.replaceAll(marker, cardHtml)
      replaced = true
    }
  }
  mesEl.innerHTML = html
  return replaced
}

async function runSliceProbe() {
  const id = st.characters.findIndex(c => c.avatar === 'default_Seraphina.png')
  await post('log', { stage: 'ready', id, preset: settings.preset_settings_openai })
  if (id < 0 || settings.preset_settings_openai !== 'Default') throw new Error('需要隔离的默认角色和普通预设')
  await st.selectCharacterById(id, { switchMenu: false })
  if (String(st.this_chid) !== String(id) || st.chat.length !== 1) throw new Error('请使用全新测试聊天')

  const config = await post('init', {})
  const c = st.characters[id]
  const fiction = {
    name: config.scene.characterName,
    description: '本格修仙世界 · 辰州剑麓雪谷垂直切片叙述者（严格遵循本轮创作简报）',
    personality: '',
    scenario: '凡界 · 辰州 · 天玄剑宗剑麓外山雪谷',
    first_mes: config.scene.firstMes,
    mes_example: '',
    system_prompt: '',
    post_history_instructions: ''
  }
  Object.assign(c, fiction)
  Object.assign(c.data ?? {}, fiction)
  st.setCharacterName(fiction.name)
  st.chat[0].mes = fiction.firstMes
  if (st.main_api !== 'openai') st.changeMainAPI('openai')

  // 切换到干净 Meowssiah-2.1.9-3-P0 预设（reasoning_effort='low'，无工具残留）
  if (config.preset !== settings.preset_settings_openai) {
    const select = document.querySelector('#settings_preset_openai')
    const option = [...select.options].find(o => o.text === config.preset)
    if (!option) throw new Error('没有找到测试预设 ' + config.preset)
    const changed = new Promise(resolve => bus.once(events.OAI_PRESET_CHANGED_AFTER, resolve))
    select.value = option.value
    select.dispatchEvent(new Event('change', { bubbles: true }))
    await changed
    if (settings.preset_settings_openai !== config.preset) throw new Error('预设切换失败')
  }

  await st.saveChatConditional()
  const { setupSliceNative } = await import('./slice-native.js')
  const native = await setupSliceNative(endpoint, config, v => post('log', v), config.showAgent)

  // Stage 1：合成点击发送按钮，截获后走 TT 原生后台 Agent #1（规划 + 真实战斗 + handoff 编译）
  document.querySelector('#send_textarea').value = config.scene.playerInput
  const sendBtn = document.querySelector('#send_but')
  const planOut = await new Promise((resolve, reject) => {
    sendBtn.addEventListener('click', e => {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (document.querySelector('#send_textarea').value !== config.scene.playerInput) {
        return reject(new Error('测试输入发生变化'))
      }
      native.runPlan(config.planningUserMessage).then(resolve, reject)
    }, { once: true, capture: true })
    sendBtn.click()
  })
  if (st.chat.length !== 1) throw new Error('规划期间违规新增楼层')
  const compiledBrief = planOut.brief

  // Stage 2：TT 原生普通聊天流式生成（OpenRouter Gemini 4 Hydrogen，零工具声明）
  Object.assign(settings, {
    chat_completion_source: 'custom',
    custom_url: endpoint + '/v1',
    custom_model: config.model,
    stream_openai: true,
    openai_max_tokens: 4096,
    reasoning_effort: 'low',
    function_calling: false,
    bypass_status_check: true
  })
  st.setOnlineStatus('Slice')

  let requests = 0
  const inject = payload => {
    requests++
    const user = payload.messages.findLast(msg => msg.role === 'user')
    if (!user || typeof user.content !== 'string' || !user.content.includes(config.scene.playerInput)) return
    user.content += '\n\n' + compiledBrief
  }
  const trace = []
  for (const label of ['GENERATION_STARTED', 'GENERATION_ENDED', 'GENERATION_STOPPED', 'MESSAGE_RECEIVED', 'CHARACTER_MESSAGE_RENDERED']) {
    bus.on(events[label], () => trace.push(label))
  }
  bus.on(events.CHAT_COMPLETION_SETTINGS_READY, inject)

  document.querySelector('#send_textarea').value = config.scene.playerInput
  await post('log', { stage: 'generate', start: st.chat.length, api: st.main_api, preset: settings.preset_settings_openai })

  try {
    await writeTurn({
      bus,
      events,
      current: () => ({ chat: st.chat, id: SillyTavern.getContext().getCurrentChatId() }),
      generate: signal => st.Generate('normal', { signal }),
      settle: async ({ index, target, story, check, signal }) => {
        if (requests !== 1) throw new Error('非预期正文请求次数: ' + requests)

        // Stage 3：TT 原生后台 Agent #2（结算核验 + 自修循环）
        const { commitPkg, runCount, runs } = await native.runSettle(story, signal)
        check() // Layer 3 四元组锁：核对 chat/floor/swipe/raw 未变动！

        const swipe = target.swipe_id ?? 0
        if (commitPkg.action === 'PAUSE_HARD_CONFLICT') {
          await post('done', { index, swipe, trace, requests, runCount, runs, pausedHardConflict: true, conflicts: commitPkg.conflicts })
          return
        }

        // Stage 4：原子写回净化后正文 + 完整 stat_data + 记忆增量 + 面板载荷 + 前端渲染
        target.mes = commitPkg.cleanProse
        if (target.swipes) target.swipes[swipe] = commitPkg.cleanProse
        target.variables ??= []
        target.variables[swipe] = {
          stat_data: commitPkg.statData,
          remake_meta: {
            verdict: commitPkg.verdict,
            commitVersion: commitPkg.commitVersion,
            autoRepairs: commitPkg.autoRepairs,
            memoryDelta: commitPkg.memoryDelta,
            panels: commitPkg.panels
          }
        }
        await st.saveChatConditional()

        // 更新页面显示并渲染 <panel id="1"/> 战报卡
        const mesEl = document.querySelector(`.mes[mesid="${index}"] .mes_text`)
        const panelRendered = renderProseWithPanels(mesEl, commitPkg.cleanProse, config.scene.characterName, index, commitPkg.panels)

        await post('done', {
          index,
          swipe,
          trace,
          requests,
          runCount,
          runs,
          panelRendered,
          verdict: commitPkg.verdict,
          commitVersion: commitPkg.commitVersion
        })
      }
    })
  } finally {
    bus.removeListener(events.CHAT_COMPLETION_SETTINGS_READY, inject)
  }
}

async function start() {
  try {
    await runSliceProbe()
  } catch (e) {
    await post('fail', {
      message: String(e?.technicalMessage || e?.message || e).slice(0, 600),
      at: e.stack?.split('\n')[1]?.slice(0, 220)
    })
  }
}
bus.once(events.APP_READY, () => { void start() })
