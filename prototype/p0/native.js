// Imported by the disposable TT probe. The actual tool implementation runs in the WebView.
import { brief, resolve } from './game.js';
import { getRequestHeaders } from '/script.js';
import { modelBindingFromTarget, saveModelTargetAsLlmConnection } from '/scripts/tauritavern/agent/model-target-llm-connection.js';

import { startAndWaitForAgentRun, subscribeAgentRunState } from '/scripts/tauritavern/agent/agent-run-controller.js';
import { loadAgentSystemSettings, saveAgentSystemSettings } from '/scripts/tauritavern/agent/agent-system-settings.js';

const extensionId = 'remake-probe';
const planProfile = 'remake-planning';
const auditProfile = 'remake-settlement';
const connectionId = 'remake-deepseek';
const outputPath = 'output/main.md';
const api = () => window.__TAURITAVERN__.api;
const system = {
  [planProfile]: '你是修仙游戏规划者。依次使用工具完成任务。第一步调用 resolve_action，拆解动作和期望，普通木门用 open_door，阵法用 break_array。第二步根据工具实际判定，调用 workspace_write_file 将不超过五十字的一句中文大纲写入 output/main.md，说明门的状态和停笔处。第三步调用 workspace_finish 结束。每步等待上一步结果。',
  [auditProfile]: '你是修仙游戏结算员。核对正文中门的状态与已判结果是否一致。调用 workspace_write_file 写入 output/main.md，内容只能是 OK 或 CONFLICT。接着调用 workspace_finish 结束。',
};

async function configure(endpoint, scene, state, showAgent) {
  const { agent } = api();
  const ctx = SillyTavern.getContext();
  const target = { schemaVersion: 1, kind: 'tauritavern.modelTarget', id: connectionId, mode: 'cc',
    name: '本格修仙 · 测试连接', api: 'custom', 'api-url': endpoint + '/ds/v1', model: 'deepseek-flash' };
  // The isolated profile uses an ephemeral local provider. TT asks for consent
  // on first connection, before the native backend can use the target.
  const status = await fetch('/api/backends/chat-completions/status', {
    method: 'POST', headers: getRequestHeaders(),
    body: JSON.stringify({ chat_completion_source: 'custom', custom_url: target['api-url'] }),
  });
  if (!status.ok) throw new Error('TT 连接检查失败 ' + status.status);
  ctx.extensionSettings.connectionManager.modelTargets.push(target);
  await saveModelTargetAsLlmConnection(target);
  await ctx.eventSource.emit(ctx.eventTypes.MODEL_TARGET_CREATED, target);
  await agent.tools.register({
    extensionId, name: 'resolve_action', contexts: ['chat'], enabled: true,
    description: '提交动作和期望，返回石门的实际判定。',
    inputSchema: { type: 'object', properties: {
      action: { type: 'string', enum: ['break_array', 'open_door'] },
      intent: { type: 'string', description: '尝试的动作' },
      wish: { type: 'string', description: '期望的结果' },
    }, required: ['action', 'intent', 'wish'], additionalProperties: false },
  }, (args, ctx) => {
    ctx.signal.throwIfAborted();
    if (state.runId !== ctx.runId || !args.intent?.trim() || !args.wish?.trim()) throw new Error('无效行动');
    const result = resolve(scene, args.action);
    if (!state.receipt) state.receipt = { args, result, runId: ctx.runId };
    return state.receipt.result;
  });
  for (const [id, prompt] of Object.entries(system)) {
    const { profile } = await agent.profiles.load('default-writer');
    profile.id = id;
    profile.displayName = id === planProfile ? '本格修仙 · 规划' : '本格修仙 · 结算';
    profile.description = 'TT 后台测试';
    profile.model = modelBindingFromTarget(target);
    profile.context = { initialChatHistoryMessages: 0, includeActivatedWorldInfo: false };
    profile.instructions = { agentSystemPrompt: prompt };
    Object.assign(profile.run, { presentation: 'background', stream: false, modelRetry: { maxRetries: 0, intervalMs: 1000 } });
    profile.delegation.canDelegate = false;
    profile.skills.visible = [];
    profile.tools.allow = ['builtin:workspace.write_file', 'builtin:workspace.finish'];
    if (id === planProfile) profile.tools.allow.push('extension/' + extensionId + ':resolve_action');
    await agent.profiles.save(profile);
  }
  // Only change Agent mode in this fresh, disposable test profile.
  if (showAgent) {
    const settings = await loadAgentSystemSettings();
    await saveAgentSystemSettings({ ...settings, activeProfileId: planProfile, agentModeEnabled: true });
    document.querySelector('#ttas_agent_run_timeline button[aria-expanded="false"]')?.click();
  }
}

export async function setupNative(endpoint, scene, log, showAgent) {
  const { agent, chat } = api();
  const state = { runs: [], receipt: null };
  await configure(endpoint, scene, state, showAgent);
  const chatRef = chat.current.ref();
  const stableChatId = await chat.open(chatRef).stableId();
  async function run(id, content, signal) {
    const { profile } = await agent.profiles.load(id);
    if (profile.run.presentation !== 'background') throw new Error('需要后台 Profile');
    const input = {
      chatRef, stableChatId, profileId: id, generationType: 'normal', presentation: 'background',
      promptSnapshot: {
        contextPolicy: profile.context,
        messages: [
          { role: 'system', content: profile.instructions.agentSystemPrompt, _tauritavern_prompt_component: 'agentSystemPrompt' },
          { role: 'user', content },
        ],
        generationParameters: { max_tokens: 600, temperature: 0 },
      },
    };
    const ui = { running: false, visible: false, expanded: false };
    const observe = () => {
      const toggle = document.querySelector('#ttas_agent_send_toggle');
      const timeline = document.querySelector('#ttas_agent_run_timeline');
      if (toggle?.dataset.ttasState === 'running') ui.running = true;
      if (timeline?.getClientRects().length && timeline.dataset.ttasStatus === 'running') {
        ui.visible = true;
        if (timeline.offsetHeight > 55) ui.expanded = true;
      }
    };
    const observer = new MutationObserver(observe);
    for (const el of document.querySelectorAll('#ttas_agent_run_timeline,#ttas_agent_send_toggle'))
      observer.observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-ttas-state', 'data-ttas-status', 'style'] });
    const stopSignal = AbortSignal.any([AbortSignal.timeout(120000), ...(signal ? [signal] : [])]);
    const cancel = () => { if (state.runId) void agent.cancel(state.runId); };
    const off = subscribeAgentRunState(({ activeRun }) => {
      if (activeRun?.runId) {
        state.runId = activeRun.runId;
        if (stopSignal.aborted) cancel();
      }
    });
    stopSignal.addEventListener('abort', cancel);
    let completed;
    try {
      stopSignal.throwIfAborted();
      completed = await startAndWaitForAgentRun(input);
      stopSignal.throwIfAborted();
      if (completed?.terminalEvent?.type !== 'run_completed') throw new Error('TT 后台任务未成功');
    } finally {
      state.runId = null;
      off();
      stopSignal.removeEventListener('abort', cancel);
      observer.disconnect();
    }
    const { runId } = completed.handle;
    const { text } = await agent.readWorkspaceFile({ runId, path: outputPath });
    const { events, timelineProjection } = await agent.readEvents({ runId, limit: 200, includeTimelineProjection: true });
    if (events.some(e => e.type.startsWith('chat_commit_'))) throw new Error('后台运行写入了聊天');
    state.runs.push(runId);
    await log({ stage: id, file: text.trim(), ui, history: events.filter(e => /tool_call_(completed|failed)|run_completed|workspace_file_written/.test(e.type)).map(e => e.type),
      timeline: Boolean(timelineProjection), action: id === planProfile ? state.receipt?.args : undefined });
    return text.trim();
  }
  return {
    async plan(signal) {
      const outline = await run(planProfile, scene.text, signal);
      if (!state.receipt || state.receipt.runId !== state.runs[0] || !outline) throw new Error('缺少判定回执或大纲');
      const result = state.receipt.result;
      return { outline, result, brief: brief({ result, outline }) };
    },
    async review(story, signal) {
      const result = state.receipt.result;
      const verdict = await run(auditProfile, '判定：' + (result.open ? '门已打开' : '门没有打开，人仍在门外') + '\n正文：' + story, signal);
      if (verdict !== 'OK') throw new Error('核验未通过');
      const { runs } = await agent.listRuns({ stableChatId });
      if (new Set(state.runs).size !== 2 || !state.runs.every(id => runs.some(r => r.runId === id && r.status === 'completed')))
        throw new Error('原生运行历史不完整');
      return { skill: result.skill, runCount: state.runs.length };
    },
  };
}
