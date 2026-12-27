// TT 2.5.1 原生后台 Agent 桥接器（运行在隔离测试实例的 WebView 内）
// 负责在 TT 2.5.1 中注册真正的 5 模块工具（规划 + 结算），并驱动两次独立的原生后台 Agent 运行。

import { getRequestHeaders } from '/script.js'
import { modelBindingFromTarget, saveModelTargetAsLlmConnection } from '/scripts/tauritavern/agent/model-target-llm-connection.js'
import { startAndWaitForAgentRun, subscribeAgentRunState } from '/scripts/tauritavern/agent/agent-run-controller.js'
import { loadAgentSystemSettings, saveAgentSystemSettings } from '/scripts/tauritavern/agent/agent-system-settings.js'

const extensionId = 'remake-slice'
const planProfile = 'remake-slice-planning'
const settleProfile = 'remake-slice-settlement'
const connectionId = 'remake-slice-deepseek'
const api = () => window.__TAURITAVERN__.api

async function callHost(endpoint, route, data) {
  const r = await fetch(`${endpoint}/${route}`, {
    method: 'POST',
    body: JSON.stringify(data || {}),
    credentials: 'omit'
  })
  if (!r.ok) throw new Error(`Host ${route} HTTP ${r.status}: ${await r.text()}`)
  return r.json()
}

async function configureProfiles(endpoint, config, state, showAgent) {
  const { agent } = api()
  const ctx = SillyTavern.getContext()
  const target = {
    schemaVersion: 1,
    kind: 'tauritavern.modelTarget',
    id: connectionId,
    mode: 'cc',
    name: '本格修仙 · DeepSeek 切片连接',
    api: 'custom',
    'api-url': endpoint + '/ds/v1',
    model: 'deepseek-flash'
  }
  const status = await fetch('/api/backends/chat-completions/status', {
    method: 'POST',
    headers: getRequestHeaders(),
    body: JSON.stringify({ chat_completion_source: 'custom', custom_url: target['api-url'] })
  })
  if (!status.ok) throw new Error('TT 切片连接检查失败 ' + status.status)
  ctx.extensionSettings.connectionManager.modelTargets.push(target)
  await saveModelTargetAsLlmConnection(target)
  await ctx.eventSource.emit(ctx.eventTypes.MODEL_TARGET_CREATED, target)

  // 注册规划 + 结算全部扩展工具（同名公共工具仅注册一次，保留清晰语义名）
  const registeredNames = new Set()
  const registerTool = async (stage, spec) => {
    const toolName = spec.name
    const routeStage = (toolName === 'search_nodes' || toolName === 'search_memory') ? 'shared' : stage
    if (!registeredNames.has(toolName)) {
      registeredNames.add(toolName)
      await agent.tools.register({
        extensionId,
        name: toolName,
        contexts: ['chat'],
        enabled: true,
        description: spec.description,
        inputSchema: spec.inputSchema
      }, async (args, toolCtx) => {
        toolCtx.signal.throwIfAborted()
        if (state.runId !== toolCtx.runId) throw new Error('runId 不匹配，拒绝越界工具调用')
        return await callHost(endpoint, `tool/${routeStage}/${toolName}`, { args, runId: toolCtx.runId })
      })
    }
    return toolName
  }

  const planToolAllow = ['builtin:workspace.write_file', 'builtin:workspace.finish']
  for (const spec of config.plannerTools) {
    const uname = await registerTool('plan', spec)
    planToolAllow.push(`extension/${extensionId}:${uname}`)
  }

  const settleToolAllow = ['builtin:workspace.write_file', 'builtin:workspace.finish']
  for (const spec of config.settlementTools) {
    const uname = await registerTool('settle', spec)
    settleToolAllow.push(`extension/${extensionId}:${uname}`)
  }

  const profileDefs = [
    { id: planProfile, displayName: '本格修仙 · 规划（切片）', prompt: config.plannerSystemPrompt, allow: planToolAllow },
    { id: settleProfile, displayName: '本格修仙 · 结算（切片）', prompt: config.settlementSystemPrompt, allow: settleToolAllow }
  ]
  for (const def of profileDefs) {
    const { profile } = await agent.profiles.load('default-writer')
    profile.id = def.id
    profile.displayName = def.displayName
    profile.description = '本格修仙 5 模块垂直切片后台 Agent'
    profile.model = modelBindingFromTarget(target)
    profile.context = { initialChatHistoryMessages: 0, includeActivatedWorldInfo: false }
    profile.instructions = { agentSystemPrompt: def.prompt }
    Object.assign(profile.run, { presentation: 'background', stream: false, modelRetry: { maxRetries: 0, intervalMs: 1000 } })
    profile.delegation.canDelegate = false
    profile.skills.visible = []
    profile.tools.allow = def.allow
    await agent.profiles.save(profile)
  }

  if (showAgent) {
    const settings = await loadAgentSystemSettings()
    await saveAgentSystemSettings({ ...settings, activeProfileId: planProfile, agentModeEnabled: true })
    document.querySelector('#ttas_agent_run_timeline button[aria-expanded="false"]')?.click()
  }
}

export async function setupSliceNative(endpoint, config, log, showAgent) {
  const { agent, chat } = api()
  const state = { runs: [], runId: null }
  await configureProfiles(endpoint, config, state, showAgent)
  const chatRef = chat.current.ref()
  const stableChatId = await chat.open(chatRef).stableId()

  async function runBackground(profileId, userContent, maxTokens, signal) {
    const { profile } = await agent.profiles.load(profileId)
    if (profile.run.presentation !== 'background') throw new Error('需要后台 Profile')
    const input = {
      chatRef,
      stableChatId,
      profileId,
      generationType: 'normal',
      presentation: 'background',
      promptSnapshot: {
        contextPolicy: profile.context,
        messages: [
          { role: 'system', content: profile.instructions.agentSystemPrompt, _tauritavern_prompt_component: 'agentSystemPrompt' },
          { role: 'user', content: userContent }
        ],
        generationParameters: { max_tokens: maxTokens, temperature: 0 }
      }
    }

    const ui = { running: false, visible: false, expanded: false }
    const observe = () => {
      const toggle = document.querySelector('#ttas_agent_send_toggle')
      const timeline = document.querySelector('#ttas_agent_run_timeline')
      if (toggle?.dataset.ttasState === 'running') ui.running = true
      if (timeline?.getClientRects().length && timeline.dataset.ttasStatus === 'running') {
        ui.visible = true
        if (timeline.offsetHeight > 55) ui.expanded = true
      }
    }
    const observer = new MutationObserver(observe)
    for (const el of document.querySelectorAll('#ttas_agent_run_timeline,#ttas_agent_send_toggle')) {
      observer.observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-ttas-state', 'data-ttas-status', 'style'] })
    }

    const stopSignal = AbortSignal.any([AbortSignal.timeout(150000), ...(signal ? [signal] : [])])
    const cancel = () => { if (state.runId) void agent.cancel(state.runId) }
    const off = subscribeAgentRunState(({ activeRun }) => {
      if (activeRun?.runId) {
        state.runId = activeRun.runId
        if (stopSignal.aborted) cancel()
      }
    })
    stopSignal.addEventListener('abort', cancel)

    let completed
    try {
      stopSignal.throwIfAborted()
      completed = await startAndWaitForAgentRun(input)
      stopSignal.throwIfAborted()
      if (completed?.terminalEvent?.type !== 'run_completed') {
        throw new Error(`TT 后台任务未成功 (${profileId}): ${completed?.terminalEvent?.type}`)
      }
    } finally {
      state.runId = null
      off()
      stopSignal.removeEventListener('abort', cancel)
      observer.disconnect()
    }

    const { runId } = completed.handle
    const { events, timelineProjection } = await agent.readEvents({ runId, limit: 200, includeTimelineProjection: true })
    if (events.some(e => e.type.startsWith('chat_commit_'))) throw new Error('后台运行违规写入了聊天')
    state.runs.push(runId)
    await log({
      stage: profileId,
      runId,
      ui,
      eventTypes: events.filter(e => /tool_call_(completed|failed)|run_completed/.test(e.type)).map(e => e.type),
      timeline: Boolean(timelineProjection)
    })
    return runId
  }

  return {
    async runPlan(userContent, signal) {
      await runBackground(planProfile, userContent, 2400, signal)
      return await callHost(endpoint, 'plan-brief', {})
    },
    async runSettle(rawStory, signal) {
      const { userContent } = await callHost(endpoint, 'settle-prompt', { rawStory })
      await runBackground(settleProfile, userContent, 1400, signal)
      const { runs } = await agent.listRuns({ stableChatId })
      if (new Set(state.runs).size !== 2 || !state.runs.every(id => runs.some(r => r.runId === id && r.status === 'completed'))) {
        throw new Error('TT 原生运行历史不完整（期望 2 条 completed 记录）')
      }
      const commitPkg = await callHost(endpoint, 'commit-package', {})
      return { commitPkg, runCount: state.runs.length, runs: state.runs }
    }
  }
}
