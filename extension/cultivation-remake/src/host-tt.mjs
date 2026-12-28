// 方案 D 薄 TT 2.5.1 宿主适配器（隔离 TT API 与业务逻辑，零侵入非目标角色卡/群聊/斜杠命令）
// 核心机制：
//   1. 独占运行代次锁（TurnCoordinator）：停发/切聊天/换候选/超时先撤销提交权，再发 Abort；旧 finally 只释放自己的锁；
//   2. 显式单人绑定卡：未绑定卡、群聊、斜杠命令 100% 零接管；绝不修改全局 Agent 模式开关；
//   3. 正文前/后严格安检：校验 Generate('normal') 无第三方工具泄露、简报仅注入一次、末尾含唯一 <story_end/>；
//   4. 非破坏性 atomicCommit：保留 variables[swipe] 无关字段，按 commitVersion 写后回读并幂等同步记忆；
//   5. 支持重载恢复与「仅重试结算」（直接读取本地持久化草稿复用 stagedSave 与 battleReceipt，绝不重演战斗）。

import { validateProfileRoute, TransportError } from './transport.mjs'
import { 资产行动 } from '../lib/inventory/assets.mjs'
import { 最近展示, 展示卡, 绑定展示 } from '../lib/inventory/panels.mjs'
import { 遗留卡, 绑定遗留, 刷新遗留 } from '../lib/inventory/loot-panel.mjs'
import { 背包行动 } from '../lib/inventory/tools.mjs'
import { 生产行动 } from '../lib/crafting/tools.mjs'
import { 典籍行动 } from '../lib/growth/books.mjs'
import { 重修行动 } from '../lib/growth/retraining.mjs'
import { runPlanDToolLoop } from './tool-loop.mjs'
import {
  PLAN_D_PLANNER_TOOLS,
  PLAN_D_SETTLEMENT_TOOLS,
  PLAN_D_PLANNER_PROMPT,
  PLAN_D_SETTLEMENT_PROMPT,
  DEFAULT_SLICE_SCENE,
  createPlanDTurnSession,
  readBoundedStory
} from './slice-session.mjs'
import { atomicCommit, parseInlineProfiles, hashText } from '../lib/settlement/mvu-commit.mjs'
import { readMemoryBranch } from '../lib/memory/branch.mjs'
import { createChronicleWorker } from './chronicle.mjs'
import { 已故, 本世终止提示 } from './reincarnation.mjs'

export const SETTINGS_KEY = 'cultivationRemakePlanD'

export function ensureExtensionSettings(ctx) {
  ctx.extensionSettings ??= {}
  ctx.extensionSettings[SETTINGS_KEY] ??= {
    profileId: '',
    boundCharacters: {}, // avatar/name -> true
    disableThinking: true,
    autoChapters: true
  }
  return ctx.extensionSettings[SETTINGS_KEY]
}

export function getCharacterKey(ctx) {
  if (ctx.groupId) return null // 首版明确不支持群聊
  const ch = ctx.characters?.[ctx.characterId]
  if (!ch) return null
  return String(ch.avatar || ch.name || '')
}

export function isBoundSingleChat(ctx) {
  if (ctx.groupId) return false
  const key = getCharacterKey(ctx)
  if (!key) return false
  const cfg = ensureExtensionSettings(ctx)
  if (cfg.boundCharacters?.[key]) return true
  const ch = ctx.characters?.[ctx.characterId]
  return Boolean(ch?.data?.extensions?.cultivation_remake_bound)
}

export function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

// 只取上一楼当前选中的、已核验的正文。原文已在聊天中，不复制进 MVU。
export function previousCommittedProse(msg) {
  if (!msg || msg.is_user || msg.is_system || typeof msg.mes !== 'string') return ''
  const swipe = msg.swipe_id ?? 0
  const meta = msg.variables?.[swipe]?.remake_meta
  if (!meta?.commitVersion || meta.swipe !== swipe || meta.textHash !== hashText(msg.mes)) return ''
  return msg.mes
}

function timeCard(panel) {
  const d = panel.data
  const detail = [d.天气, d.经过时间 && '经过 '+d.经过时间, ...(d.变化 || [])].filter(Boolean)
  return '<aside class="remake-time-panel"><strong>'+ (d.标题?escapeHtml(d.标题)+' · ':panel.type==='cultivation'?'打坐结算 · ':'')
    +escapeHtml(d.时间)+'</strong><div>'+escapeHtml(d.地点)+'</div>'
    +(detail.length ? '<small>'+escapeHtml(detail.join(' ｜ '))+'</small>' : '')+'</aside>'
}

function reincarnationCard({data}) {
  const {姓名,年龄,境界,死因,时间,地点}=data
  return '<aside class="remake-reincarnation" aria-label="轮回 · 此世已终">'+
    '<div class="remake-cycle-mark" aria-hidden="true"></div>'+
    '<div class="remake-cycle-title">轮回</div>'+
    '<div class="remake-cycle-ending">此世已终</div>'+
    '<div class="remake-cycle-life">'+[姓名,境界,String(年龄)+' 岁',死因].map(escapeHtml).join(' · ')+'</div>'+
    '<div class="remake-cycle-place">'+[时间,地点].filter(Boolean).map(x=>'<span>'+escapeHtml(x)+'</span>').join('')+'</div>'+
    '<div class="remake-cycle-note">轮回尚未开放</div></aside>'
}

function cutawayPanel({cards}) {
  const date=t=>escapeHtml(t.年+'年'+t.月+'月'+t.日+'日'+t.时辰)
  return '<details class="remake-time-panel remake-cutaways"><summary>别处近况 · '+
    cards.map(c=>escapeHtml(c.label)).join('、')+'</summary><small>读者视角 · 主角未必知情</small>'+
    cards.map(c=>'<section><strong>'+escapeHtml(c.label)+'</strong> <small>'+date(c.from)+' 至 '+date(c.until)+
      '</small><div>'+escapeHtml(c.text)+'</div></section>').join('')+'</details>'
}

function rumorCard({title,origin,kind,scope,text,published}) {
  return '<details class="remake-time-panel remake-rumor"><summary>坊间传闻 · '+escapeHtml(origin)+' · '+escapeHtml(title)+'</summary>'+
    '<small>'+escapeHtml(published.年+'年'+published.月+'月'+published.日+'日 · '+scope+' · '+kind)+'</small>'+
    '<div>'+escapeHtml(text)+'</div><small>消息未经证实，主角尚未听闻。</small></details>'
}

function characterCard({data,continued,grade,kind,history}) {
  const heading=kind==='promotion'?'档案补录':kind==='return'?'重逢':continued?'结识':'初见'
  const fields=values=>Object.entries(values ?? {}).filter(([key,value])=>key!=='称呼' && value)
    .map(([key,value])=>'<div><b>'+escapeHtml(key)+'</b><span>'+escapeHtml(value)+'</span></div>').join('')
  const old=fields(history)
  return '<details class="remake-time-panel remake-character" data-grade="'+escapeHtml(grade)+'"'+(kind==='return'?'':' open')+'>'+
    '<summary>'+heading+' · '+escapeHtml(data.称呼)+(grade?'<strong>'+escapeHtml(grade)+'</strong>':'')+'</summary>'+
    fields(data)+(old?'<details><summary>此前已知</summary>'+old+'</details>':'')+'</details>'
}

// 本楼候选的快照是唯一显示来源。漏标时补到末尾，不重放工具。
export function renderProseWithBattlePanels(mesEl, cleanProse, charName, index, panels, messageFormatting) {
  if (!mesEl) return false
  const tokenMap = new Map()
  let pre = String(cleanProse || '')
  const first = pre.trimStart().match(/^<panel\s+id=["'](\d+)["']\s*\/?>/i)?.[1]
  const opening = panels?.start && panels[first]?.type!=='scene' ? timeCard(panels.start) : ''
  const missing = []
  pre = pre.replace(/<panel\s+id=["']([^"']+)["']\s*\/?>/gi,(tag,id)=>/^\d+$/.test(id) && panels?.[id] ? tag : '')
  for (const [pid, p] of Object.entries(panels || {})) {
    if (!/^\d+$/.test(pid)) continue
    let marker = 'REMAKEPANEL'+pid+'SLOT'
    while (pre.includes(marker)) marker += 'X'
    const re = new RegExp(`<panel\\s+id=["']${pid}["']\\s*\\/?>`, 'gi')
    const html = p.type==='character' ? characterCard(p) : p.type==='items' ? 展示卡(p) : ['scene','cultivation','breakthrough','attributes','heart','medicine','dual','transfer','retraining','noncombat','field_use','study','learning','quest'].includes(p.type) ? timeCard(p) : [
        `<details class="remake-battle-panel" open>`,
        `<summary>⚔ ${escapeHtml(p.title)} ｜ ${escapeHtml(p.summary)}</summary>`,
        `<pre>${escapeHtml((p.rounds || []).join('\n\n'))}</pre>`,
        `</details>`, 遗留卡(p.loot)
      ].join('')
    if (!re.test(pre)) { missing.push(html); continue }
    let placed=false
    pre = pre.replace(re,()=>{ if (placed) return ''; placed=true; return `\n${marker}\n` })
    tokenMap.set(marker,html)
  }
  let html = typeof messageFormatting === 'function'
    ? messageFormatting(pre, charName, false, false, index)
    : escapeHtml(pre).replace(/\n/g, '<br>')
  for (const [marker, cardHtml] of tokenMap.entries()) {
    if (html.includes(marker)) html = html.replace(marker, () => cardHtml)
    else missing.push(cardHtml)
  }
  mesEl.innerHTML = opening + html + missing.join('') + (panels?.end ? timeCard(panels.end) : '') +
    (panels?.cutaways?.cards?.length ? cutawayPanel(panels.cutaways) : '') +
    (panels?.rumor ? rumorCard(panels.rumor) : '') +
    (panels?.reincarnation ? reincarnationCard(panels.reincarnation) : '')
  绑定展示(mesEl,panels,()=>document.querySelector('#send_textarea'))
  绑定遗留(mesEl,panels,()=>document.querySelector('#send_textarea'))
  return Boolean(opening || tokenMap.size || missing.length || panels?.end || panels?.cutaways || panels?.rumor || panels?.reincarnation)
}

function 更新战场(chat,root=document) {
  if (!root.querySelector?.('[data-loot-id]')) return
  const msg=chat.findLast(m=>m?.variables?.[m.swipe_id??0]?.remake_meta?.commitVersion)
  const save=msg?.variables?.[msg.swipe_id??0]?.stat_data
  刷新遗留(root,最近展示(chat),save,()=>document.querySelector('#send_textarea'))
}

/**
 * 独占回合锁与运行代次管理器：
 *   - 取消时先撤销提交权限（revoked = true），再触发 AbortController.abort()；
 *   - finally 只在 gen === activeGen 时释放锁，避免旧请求释放新请求的锁。
 */
export function createTurnCoordinator() {
  let activeGen = 0
  let locked = false
  let activeController = null
  let activeRevoked = false

  return {
    isRunning: () => locked,
    acquire() {
      if (locked) {
        throw new TransportError('CONCURRENT_TURN', '已有本格行动回合正在运行，请等待完成或先点击停止。')
      }
      locked = true
      activeGen++
      activeRevoked = false
      const myGen = activeGen
      const controller = new AbortController()
      activeController = controller
      return {
        gen: myGen,
        signal: controller.signal,
        assertActive() {
          if (myGen !== activeGen || activeRevoked || controller.signal.aborted) {
            throw new TransportError('ABORTED', '本轮提交权限已撤销或已被取消。')
          }
        },
        revokeAndAbort(reason = '用户或系统取消') {
          if (myGen === activeGen) {
            activeRevoked = true
            if (!controller.signal.aborted) controller.abort(new TransportError('ABORTED', reason))
          }
        },
        release() {
          if (myGen === activeGen) {
            locked = false
            activeController = null
          }
        }
      }
    },
    cancelActive(reason = '用户主动停止') {
      if (!locked) return false
      activeRevoked = true
      if (activeController && !activeController.signal.aborted) {
        activeController.abort(new TransportError('ABORTED', reason))
      }
      return true
    }
  }
}

/**
 * 构造针对当前 TT 聊天的原子提交 Store 适配器（非破坏性合并 variables[swipe]，保留无关第三方字段）。
 */
function createChatStoreAdapter({ st, ctx, chatId, floor, swipe, recoveryStore }) {
  return {
    readTargetMeta() {
      const liveChatId = ctx.getCurrentChatId?.() || ''
      const msg = st.chat?.[floor]
      if (!msg || msg.is_user || msg.is_system) {
        return { chatId: liveChatId, floor: -1, swipe: -1, textHash: '' }
      }
      const liveSwipe = msg.swipe_id ?? 0
      const clean = parseInlineProfiles(msg.mes).cleanProse
      return { chatId: liveChatId, floor, swipe: liveSwipe, textHash: hashText(clean) }
    },
    readVariable(fl, sw) {
      const msg = st.chat?.[fl]
      return msg?.variables?.[sw] ?? null
    },
    writeVariable(fl, sw, mergedVariable) {
      const msg = st.chat?.[fl]
      if (!msg) throw new Error('目标楼层不存在')
      msg.variables ??= []
      msg.variables[sw] = mergedVariable
    },
    hasMemoryCommit(commitVersion) {
      return recoveryStore.hasMemoryCommit(chatId, commitVersion)
    },
    commitMemoryDelta(fl, sw, delta, commitVersion) {
      recoveryStore.recordMemoryCommit(chatId, commitVersion, delta)
    }
  }
}

/**
 * 创建完整的方案 D 宿主运行控制器（供 UI 按钮与自动化测试共用）。
 */
export function createPlanDController({ st, getStaticData, recoveryStore, onUiUpdate = null }) {
  const coordinator = createTurnCoordinator()
  const bus = st.eventSource
  const events = st.event_types

  const getCtx = () => SillyTavern.getContext()
  const getLiveProfile = (profileId) => {
    const profiles = getCtx().extensionSettings?.connectionManager?.profiles || []
    return profiles.find(p => p.id === profileId) || null
  }
  const hostSendRequest = (profileId, messages, maxTokens, options, overrideArgs) => {
    const svc = getCtx().ConnectionManagerRequestService
    if (!svc || typeof svc.sendRequest !== 'function') {
      throw new TransportError('NO_HOST_TRANSPORT', 'TT 未暴露 ConnectionManagerRequestService.sendRequest')
    }
    return svc.sendRequest(profileId, messages, maxTokens, options, overrideArgs)
  }

  const chronicle=createChronicleWorker({
    st,getLiveProfile,hostSendRequest,
    enabled(chatId,profileId) {
      const ctx=getCtx(), cfg=ensureExtensionSettings(ctx)
      return cfg.autoChapters!==false && cfg.profileId===profileId && isBoundSingleChat(ctx) &&
        (ctx.getCurrentChatId?.() || 'default')===chatId
    },
    report(chatId,entry) {
      recoveryStore.appendDiagnostic(chatId,entry)
      onUiUpdate?.()
    }
  })
  bus.on(events.MESSAGE_SWIPED,chronicle.cancel)
  bus.on(events.MESSAGE_SWIPED,()=>{ if (isBoundSingleChat(getCtx())) 更新战场(st.chat) })
  // 切换聊天或停止生成时先撤销提交权再中止传输
  bus.on(events.CHAT_CHANGED, () => {
    chronicle.cancel()
    coordinator.cancelActive('切换聊天，已撤销本轮提交权')
    onUiUpdate?.()
  })
  bus.on(events.GENERATION_STOPPED, () => {
    coordinator.cancelActive('收到 TT 停止生成事件')
    onUiUpdate?.()
  })

  // 页面重载或切换候选时按该候选的快照显示时空、打坐与战报面板
  bus.on(events.CHARACTER_MESSAGE_RENDERED, (mesId) => {
    const ctx = getCtx()
    if (!isBoundSingleChat(ctx)) return
    const msg = st.chat?.[mesId]
    if (!msg || msg.is_user) return
    const swipe = msg.swipe_id ?? 0
    const panels = msg.variables?.[swipe]?.remake_meta?.panels
    if (!panels || !Object.keys(panels).length) return
    const mesEl = document.querySelector(`.mes[mesid="${mesId}"] .mes_text`)
    renderProseWithBattlePanels(mesEl, msg.mes, msg.name || '', mesId, panels, st.messageFormatting)
    if (mesEl?.querySelector?.('[data-loot-id]')) 更新战场(st.chat,mesEl)
  })

  function notify(stageText, extra = {}) {
    onUiUpdate?.({ stageText, running: coordinator.isRunning(), ...extra })
  }

  /**
   * 执行一轮完整方案 D 回合：规划（插件自控循环）→ 正文（TT 普通流式生成）→ 结算（插件自控循环）→ 原子写盘。
   */
  async function runFullTurn(rawInput, { allowUnverifiedSource = false } = {}) {
    const ctx = getCtx()
    if (!isBoundSingleChat(ctx)) {
      throw new TransportError('UNBOUND_CHAT', '当前聊天未绑定本格修仙卡（或为群聊），已跳过接管。')
    }
    const playerInput = String(rawInput ?? '').trim()
    if (!playerInput || playerInput.startsWith('/')) {
      throw new TransportError('INVALID_INPUT', '请输入行动内容（斜杠命令交由原生聊天处理）。')
    }
    // 只约束选中候选的新回合。其他候选和致死楼的结算重试不受影响。
    const last=st.chat.at(-1)
    const current=last?.variables?.[last.swipe_id??0]
    const player=current?.stat_data?.人物?.沈青舟
    if (current?.remake_meta?.commitVersion && player && 已故(player))
      throw new TransportError('LIFE_ENDED',本世终止提示)

    const cfg = ensureExtensionSettings(ctx)
    const profile = getLiveProfile(cfg.profileId)
    // 路由强校验（红线 1：custom 缺 secret-id 立即拒绝，连 status 都不发！）
    const route = validateProfileRoute(profile, { allowUnverifiedSource })

    const chatId = ctx.getCurrentChatId?.() || 'default'
    const lock = coordinator.acquire()
    const tTotal = Date.now()

    // 监听换候选/切聊天即时撤销本轮写盘权限
    const onAbortEvent = () => lock.revokeAndAbort('聊天或候选发生变动')
    bus.on(events.CHAT_CHANGED, onAbortEvent)
    bus.on(events.MESSAGE_SWIPED, onAbortEvent)

    try {
      await chronicle.beginTurn()
      const staticData = await getStaticData()
      lock.assertActive()
      const firstIndex = st.chat.length
      const prevMsg = st.chat[firstIndex - 1]
      const prev = prevMsg?.variables?.[prevMsg.swipe_id ?? 0]
      const baseCommitVersion = prev?.remake_meta?.commitVersion || null
      const branch=readMemoryBranch(st.chat,firstIndex)
      const session = createPlanDTurnSession(staticData, {
        memoryArchive:branch.archive, memoryParent:branch.key,
        floor: DEFAULT_SLICE_SCENE.floor + Math.max(0, firstIndex - 1),
        swipe: 0,
        playerInput,
        recentPanels: baseCommitVersion ? 最近展示(st.chat) : [],
        previousStat: baseCommitVersion ? prev.stat_data : null,
        previousProse: previousCommittedProse(prevMsg),
        baseCommitVersion
      })

      // === Stage 1：规划循环（TT 原生聊天楼层此时完全零改动） ===
      notify('规划试算中…')
      const planRes = await runPlanDToolLoop({
        stage: 'plan',
        route,
        getLiveProfile,
        systemPrompt: PLAN_D_PLANNER_PROMPT,
        userContent: session.buildPlanningUserMessage(),
        tools: PLAN_D_PLANNER_TOOLS,
        execTool: (name, args) => session.execPlannerTool(name, args),
        terminalTool: 'submit_plan_handoff',
        sideEffectTools: ['prepare_character','manage_quest',...资产行动,...背包行动,...生产行动,...典籍行动,...重修行动,'create_battle','advance_battle','advance_scene','meditate','dual_cultivate','transfer_cultivation','drain_cultivation','switch_heart_method','take_cultivation_pill','attempt_breakthrough','allocate_attributes','noncombat_check','use_item_or_art'],
        maxTurns: 8,
        maxTerminalAttempts: 2,
        maxTokens: 2400,
        disableThinking: cfg.disableThinking !== false,
        signal: lock.signal,
        guard: lock,
        hostSendRequest,
        onEvent: ev => notify(`规划中 (${ev.tool || ev.type} · #${ev.reqCount || 0})`)
      })
      lock.assertActive()

      if (planRes.status !== 'TERMINAL_ACCEPTED') {
        recoveryStore.appendDiagnostic(chatId, {
          stage: 'plan',
          status: planRes.status,
          elapsedMs: planRes.elapsedMs,
          reqCount: planRes.reqCount,
          failureCategory: planRes.code || planRes.status,
          summary: planRes.error || '规划未受理终止工具'
        })
        notify(`规划已暂停：${planRes.status}`)
        return { ok: false, stage: 'plan', result: planRes }
      }

      if (st.chat.length !== firstIndex || readMemoryBranch(st.chat,firstIndex,{index:false}).key!==branch.key) {
        throw new TransportError('CHAT_MUTATED_DURING_PLAN', '规划期间聊天楼层发生意外变化，已中止正文生成。')
      }

      const compiledBrief = session.getGeminiBriefText()

      // === Stage 2：TT 普通聊天流式正文（零工具声明 + 单次简报注入校验 + <story_end/> 完整性） ===
      notify('正文流式生成中…')
      let injectCount = 0
      let payloadViolation = null
      const seen = new Map()

      const onSettingsReady = (payload) => {
        if (payload.tools != null || payload.tool_choice != null) {
          payloadViolation = '普通聊天正文请求被其他扩展附加了 tools/tool_choice，已拦截防污染！'
          lock.revokeAndAbort(payloadViolation)
          return
        }
        if ((payload.messages || []).some(m => !['system', 'assistant', 'user'].includes(m.role) || m.tool_calls || m.function_call)) {
          payloadViolation = '普通聊天正文请求混入了非法工具消息角色，已拦截！'
          lock.revokeAndAbort(payloadViolation)
          return
        }
        const userMsg = (payload.messages || []).findLast(m => m.role === 'user')
        if (!userMsg || typeof userMsg.content !== 'string' || !userMsg.content.includes(playerInput)) return
        injectCount++
        if (injectCount > 1) {
          payloadViolation = `检测到异常重复正文请求（第 ${injectCount} 次注入），已拦截！`
          lock.revokeAndAbort(payloadViolation)
          return
        }
        userMsg.content += '\n\n' + compiledBrief
      }

      const onReceive = (index, type) => {
        if ((getCtx().getCurrentChatId?.() || 'default') !== chatId) return
        if (type !== 'normal' || index !== firstIndex + 1) return
        const msg = st.chat[index]
        if (!msg || msg.is_user || msg.is_system) return
        seen.set(index, { message: msg, swipe: msg.swipe_id ?? 0, raw: msg.mes })
      }

      bus.on(events.CHAT_COMPLETION_SETTINGS_READY, onSettingsReady)
      bus.on(events.MESSAGE_RECEIVED, onReceive)

      let storyWithoutMarker = ''
      let targetIndex = firstIndex + 1
      let targetCandidate = null
      const tProse = Date.now()
      try {
        const textarea = document.querySelector('#send_textarea')
        if (textarea) textarea.value = playerInput
        const genResult = await st.Generate('normal', { signal: lock.signal })
        if (payloadViolation) throw new TransportError('PAYLOAD_VIOLATION', payloadViolation)
        lock.assertActive()

        targetCandidate = seen.get(targetIndex)
        const liveChat = st.chat
        if (
          (getCtx().getCurrentChatId?.() || 'default') !== chatId ||
          !targetCandidate ||
          liveChat.length !== targetIndex + 1 ||
          !liveChat[targetIndex - 1]?.is_user ||
          liveChat[targetIndex] !== targetCandidate.message ||
          (liveChat[targetIndex].swipe_id ?? 0) !== targetCandidate.swipe ||
          liveChat[targetIndex].mes !== targetCandidate.raw
        ) {
          throw new TransportError('TARGET_CHANGED', '正文生成完成后目标楼层或候选已变动，中止结算。')
        }
        if (injectCount !== 1) {
          throw new TransportError('INJECT_COUNT_MISMATCH', `期望正文请求注入 1 次，实际 ${injectCount} 次。`)
        }
        storyWithoutMarker = readBoundedStory(genResult)
        if (storyWithoutMarker !== readBoundedStory(targetCandidate.raw)) {
          throw new TransportError('STORY_MISMATCH', 'Generate 返回正文与楼层实际内容不一致。')
        }
      } finally {
        bus.removeListener(events.CHAT_COMPLETION_SETTINGS_READY, onSettingsReady)
        bus.removeListener(events.MESSAGE_RECEIVED, onReceive)
      }
      const proseMs = Date.now() - tProse

      // 先将净化后正文写入界面并持久化恢复草稿（即便后续结算失败/掉线，也可「仅重试结算」而绝不重演战斗！）
      const { cleanProse } = session.parseStory(storyWithoutMarker)
      const targetMsg = targetCandidate.message
      const targetSwipe = targetCandidate.swipe
      targetMsg.mes = cleanProse
      if (Array.isArray(targetMsg.swipes)) targetMsg.swipes[targetSwipe] = cleanProse
      await st.saveChatConditional()

      const draftBeforeSettle = session.exportRecoveryDraft({
        chatId,
        targetFloor: targetIndex,
        targetSwipe,
        rawProse: storyWithoutMarker,
        status: 'PENDING_SETTLEMENT'
      })
      recoveryStore.saveDraft(chatId, draftBeforeSettle)

      // === Stage 3 & 4：结算核验循环 + 非破坏性原子落盘 ===
      const settleOutcome = await runSettlementAndCommit({
        ctx,
        st,
        chatId,
        targetIndex,
        targetSwipe,
        rawProse: storyWithoutMarker,
        cleanProse,
        session,
        route,
        cfg,
        lock,
        baseCommitVersion,
        recoveryStore,
        getLiveProfile,
        hostSendRequest,
        notify
      })

      if (settleOutcome.ok && !lock.signal.aborted) void chronicle.schedule(chatId,route,cfg.disableThinking!==false)
      recoveryStore.appendDiagnostic(chatId, {
        stage: 'full_turn',
        status: settleOutcome.status,
        elapsedMs: Date.now() - tTotal,
        reqCount: planRes.reqCount + (settleOutcome.reqCount || 0),
        retries: Math.max(0, (settleOutcome.terminalAttempts || 1) - 1),
        failureCategory: settleOutcome.ok ? '' : settleOutcome.status,
        summary: `规划 ${planRes.elapsedMs}ms(${planRes.reqCount}次)｜正文 ${proseMs}ms(${cleanProse.length}字)｜结算 ${settleOutcome.elapsedMs || 0}ms(${settleOutcome.status})`
      })

      return {
        ok: settleOutcome.ok,
        status: settleOutcome.status,
        totalElapsedMs: Date.now() - tTotal,
        planRes,
        proseMs,
        proseChars: cleanProse.length,
        settleOutcome
      }
    } finally {
      bus.removeListener(events.CHAT_CHANGED, onAbortEvent)
      bus.removeListener(events.MESSAGE_SWIPED, onAbortEvent)
      chronicle.endTurn()
      lock.release()
      onUiUpdate?.()
    }
  }

  /**
   * 仅重试结算（支持页面刷新/重启后恢复）：直接读取持久化草稿中的 stagedSave 与 battleReceipt，
   * 零战斗重演、零正文重写，仅重跑结算核验与幂等落盘！
   */
  async function retrySettlementOnly({ allowUnverifiedSource = false } = {}) {
    const ctx = getCtx()
    if (!isBoundSingleChat(ctx)) throw new TransportError('UNBOUND_CHAT', '当前聊天未绑定本格修仙卡。')
    const chatId = ctx.getCurrentChatId?.() || 'default'
    const draft = recoveryStore.loadDraft(chatId)
    if (!draft || !draft.rawProse || !draft.stagedSave) {
      throw new TransportError('NO_PENDING_DRAFT', '当前聊天没有可恢复的待结算草稿。')
    }

    const cfg = ensureExtensionSettings(ctx)
    const route = validateProfileRoute(getLiveProfile(cfg.profileId), { allowUnverifiedSource })
    const lock = coordinator.acquire()
    try {
      await chronicle.beginTurn()
      const staticData = await getStaticData()
      lock.assertActive()
      const branch=readMemoryBranch(st.chat,draft.targetFloor-1)
      if (Object.hasOwn(draft,'memoryParent') && draft.memoryParent!==branch.key)
        throw new TransportError('TARGET_CHANGED','草稿所依赖的历史候选已改变，不能在其他分支重试结算。')
      const session = createPlanDTurnSession(staticData, {
        memoryArchive:branch.archive, memoryParent:branch.key,
        floor: draft.storyFloor ?? draft.targetFloor,
        swipe: draft.storySwipe ?? draft.targetSwipe,
        playerInput: draft.playerInput,
        baseCommitVersion: draft.baseCommitVersion || null,
        restoredDraft: draft
      })
      const outcome = await runSettlementAndCommit({
        ctx,
        st,
        chatId,
        targetIndex: draft.targetFloor,
        targetSwipe: draft.targetSwipe,
        rawProse: draft.rawProse,
        cleanProse: draft.cleanProse,
        session,
        route,
        cfg,
        lock,
        baseCommitVersion: draft.baseCommitVersion || null,
        recoveryStore,
        getLiveProfile,
        hostSendRequest,
        notify
      })
      if (outcome.ok && !lock.signal.aborted) void chronicle.schedule(chatId,route,cfg.disableThinking!==false)
      recoveryStore.appendDiagnostic(chatId, {
        stage: 'retry_settlement',
        status: outcome.status,
        elapsedMs: outcome.elapsedMs || 0,
        reqCount: outcome.reqCount || 0,
        retries: Math.max(0, (outcome.terminalAttempts || 1) - 1),
        failureCategory: outcome.ok ? '' : outcome.status,
        summary: `仅重试结算（零战斗重演）→ ${outcome.status}`
      })
      return outcome
    } finally {
      chronicle.endTurn()
      lock.release()
      onUiUpdate?.()
    }
  }

  return {
    runFullTurn,
    retrySettlementOnly,
    cancelChapters: chronicle.cancel,
    cancel: () => coordinator.cancelActive('用户点击停止'),
    isRunning: () => coordinator.isRunning(),
    hasPendingDraft: () => {
      const chatId = getCtx().getCurrentChatId?.()
      const d = recoveryStore.loadDraft(chatId)
      return Boolean(d && d.status !== 'COMMITTED' && d.rawProse)
    },
    getDiagnostics: () => recoveryStore.loadDiagnostics(getCtx().getCurrentChatId?.())
  }
}

async function runSettlementAndCommit({
  ctx, st, chatId, targetIndex, targetSwipe, rawProse, cleanProse,
  session, route, cfg, lock, baseCommitVersion, recoveryStore,
  getLiveProfile, hostSendRequest, notify
}) {
  notify('结算核验中…')
  const settleRes = await runPlanDToolLoop({
    stage: 'settle',
    route,
    getLiveProfile,
    systemPrompt: PLAN_D_SETTLEMENT_PROMPT,
    userContent: session.buildSettlementUserMessage(rawProse),
    tools: PLAN_D_SETTLEMENT_TOOLS,
    execTool: (name, args) => session.execSettlementTool(name, args),
    terminalTool: 'submit_settlement',
    sideEffectTools: [],
    maxTurns: 6,
    maxTerminalAttempts: 3,
    maxTokens: 1400,
    disableThinking: cfg.disableThinking !== false,
    signal: lock.signal,
    guard: lock,
    hostSendRequest,
    onEvent: ev => notify(`结算核验中 (${ev.tool || ev.type} · #${ev.reqCount || 0})`)
  })
  lock.assertActive()

  if (settleRes.status !== 'TERMINAL_ACCEPTED') {
    const failedDraft = session.exportRecoveryDraft({
      chatId,
      targetFloor: targetIndex,
      targetSwipe,
      rawProse,
      status: settleRes.status,
      lastError: settleRes.error || (settleRes.terminalResult?.conflicts || []).join('；')
    })
    recoveryStore.saveDraft(chatId, failedDraft)
    notify(`结算已暂停（${settleRes.status}），可点「仅重试结算」`)
    return {
      ok: false,
      status: settleRes.status,
      elapsedMs: settleRes.elapsedMs,
      reqCount: settleRes.reqCount,
      terminalAttempts: settleRes.terminalAttempts,
      conflicts: settleRes.terminalResult?.conflicts || [],
      error: settleRes.error || ''
    }
  }

  // Stage 4：唯一原子写回入口（四元组 + 非破坏合并 + commitVersion 写后回读）
  const candidate = session.getCommitCandidate()
  if (readMemoryBranch(st.chat,targetIndex-1,{index:false}).key!==candidate.memoryParent)
    throw new TransportError('TARGET_CHANGED','结算期间历史候选已改变，已停止提交本轮记忆和存档。')
  const sent=st.chat[targetIndex-1], prior=st.chat[targetIndex-2]
  if (!session.checkGradeSource(sent?.is_user ? sent.mes : '',prior?.variables?.[prior.swipe_id ?? 0]?.remake_meta?.commitVersion,previousCommittedProse(prior)))
    throw new TransportError('TARGET_CHANGED','人物管理指令或升级依据所在的候选已变动，已中止写入。')
  const store = createChatStoreAdapter({ st, ctx, chatId, floor: targetIndex, swipe: targetSwipe, recoveryStore })
  const commit = atomicCommit(candidate, {
    targetGuard: { chatId, floor: targetIndex, swipe: targetSwipe, textHash: hashText(cleanProse) },
    store,
    expectedBaseCommitVersion: baseCommitVersion,
    panels: candidate.panels
  })

  if (!commit.committed) {
    const errDraft = session.exportRecoveryDraft({
      chatId,
      targetFloor: targetIndex,
      targetSwipe,
      rawProse,
      status: commit.reason || 'COMMIT_BLOCKED',
      lastError: commit.detail || commit.reason
    })
    recoveryStore.saveDraft(chatId, errDraft)
    notify(`落盘保护触发：${commit.reason}`)
    return {
      ok: false,
      status: commit.reason || 'COMMIT_BLOCKED',
      elapsedMs: settleRes.elapsedMs,
      reqCount: settleRes.reqCount,
      terminalAttempts: settleRes.terminalAttempts,
      error: commit.detail || commit.reason
    }
  }

  await st.saveChatConditional()
  const readBackVer = st.chat?.[targetIndex]?.variables?.[targetSwipe]?.remake_meta?.commitVersion
  if (readBackVer !== commit.commitVersion) {
    throw new TransportError('SAVE_READBACK_MISMATCH', '保存后楼层 commitVersion 核对失败，请检查存档。')
  }

  // 渲染折叠战报卡并清除待恢复草稿
  const mesEl = document.querySelector(`.mes[mesid="${targetIndex}"] .mes_text`)
  const panelRendered = renderProseWithBattlePanels(
    mesEl,
    cleanProse,
    st.chat?.[targetIndex]?.name || DEFAULT_SLICE_SCENE.characterName,
    targetIndex,
    candidate.panels,
    st.messageFormatting
  )
  更新战场(st.chat)
  recoveryStore.clearDraft(chatId)
  notify(`已落盘 (${commit.verdict} · #${commit.commitVersion.slice(0, 6)})`)

  return {
    ok: true,
    status: 'COMMITTED',
    verdict: commit.verdict,
    commitVersion: commit.commitVersion,
    alreadyCommitted: commit.alreadyCommitted,
    panelRendered,
    elapsedMs: settleRes.elapsedMs,
    reqCount: settleRes.reqCount,
    terminalAttempts: settleRes.terminalAttempts,
    usage: settleRes.usage
  }
}
