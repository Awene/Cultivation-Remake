// Generated into a fresh, portable test instance only. The launcher supplies the
// one-use loopback URL and bundles turn.mjs above this module.
import * as st from '/script.js';
import { oai_settings as settings } from '/scripts/openai.js';
const endpoint = '__PROBE_URL__';
const bus = st.eventSource;
const events = st.event_types;

async function post(path, data, signal) {
  const r = await fetch(endpoint + '/' + path, {
    method: 'POST', body: JSON.stringify(data), signal, credentials: 'omit',
  });
  if (!r.ok) throw new Error(path + ' HTTP ' + r.status);
  return r.json();
}

async function probe() {
  const id = st.characters.findIndex(c => c.avatar === 'default_Seraphina.png');
  await post('log', { stage: 'ready', id, preset: settings.preset_settings_openai });
  if (id < 0 || settings.preset_settings_openai !== 'Default') throw new Error('需要隔离的默认角色和普通预设');
  await st.selectCharacterById(id, { switchMenu: false });
  if (String(st.this_chid) !== String(id) || st.chat.length !== 1) throw new Error('请使用全新测试聊天');
  // Use only the stock character slot. Replace the fiction before prompt assembly.
  const c = st.characters[id];
  const fiction = { name: '守门人', description: '修仙世界的叙述者', personality: '',
    scenario: '', first_mes: '山道尽头有一扇门。', mes_example: '', system_prompt: '', post_history_instructions: '' };
  Object.assign(c, fiction);
  Object.assign(c.data ?? {}, fiction);
  st.setCharacterName(fiction.name);
  st.chat[0].mes = fiction.first_mes;
  if (st.main_api !== 'openai') st.changeMainAPI('openai');
  const params = await post('plan', {});
  if (params.preset !== settings.preset_settings_openai) {
    const select = document.querySelector('#settings_preset_openai');
    const option = [...select.options].find(o => o.text === params.preset);
    if (!option) throw new Error('没有找到测试预设 ' + params.preset);
    const changed = new Promise(resolve => bus.once(events.OAI_PRESET_CHANGED_AFTER, resolve));
    select.value = option.value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await changed;
    if (settings.preset_settings_openai !== params.preset) throw new Error('预设切换失败');
  }
  let native;
  if (params.scene) {
    await st.saveChatConditional();
    const { setupNative } = await import('./native.js');
    native = await setupNative(endpoint, params.scene, v => post('log', v), params.showAgent);
    document.querySelector('#send_textarea').value = params.scene.text;
    // One synthetic click in the disposable instance. Isolate the test from
    // TT's normal foreground Agent route while leaving the Agent panel enabled.
    const send = document.querySelector('#send_but');
    const plan = await new Promise((resolve, reject) => {
      send.addEventListener('click', e => {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (document.querySelector('#send_textarea').value !== params.scene.text)
          return reject(new Error('测试输入发生变化'));
        native.plan().then(resolve, reject);
      }, { once: true, capture: true });
      send.click();
    });
    if (st.chat.length !== 1) throw new Error('规划期间新增楼层');
    params.text = params.scene.text;
    params.brief = plan.brief;
    await post('planned', plan);
  }
  Object.assign(settings, { chat_completion_source: 'custom', custom_url: endpoint + '/v1',
    custom_model: params.model, stream_openai: true, openai_max_tokens: 4096,
    function_calling: false, bypass_status_check: true });
  st.setOnlineStatus('P0');
  let requests = 0;
  const inject = payload => {
    requests++;
    const user = payload.messages.findLast(msg => msg.role === 'user');
    if (!user || typeof user.content !== 'string' || !user.content.includes(params.text)) return;
    user.content += '\n\n' + params.brief;
  };
  const trace = [];
  for (const label of ['GENERATION_STARTED','GENERATION_ENDED','GENERATION_STOPPED','MESSAGE_RECEIVED','CHARACTER_MESSAGE_RENDERED']) {
    bus.on(events[label], () => trace.push(label));
  }
  bus.on(events.CHAT_COMPLETION_SETTINGS_READY, inject);
  document.querySelector('#send_textarea').value = params.text;
  await post('log', { stage: 'generate', start: st.chat.length, api: st.main_api, preset: settings.preset_settings_openai });
  try {
    await writeTurn({
      bus, events, current: () => ({ chat: st.chat, id: SillyTavern.getContext().getCurrentChatId() }),
      generate: signal => st.Generate('normal', { signal }),
      settle: async ({ index, target, story, check, signal }) => {
        if (requests !== 1) throw new Error('unexpected request count: ' + requests);
        const report = await native?.review(story, signal);
        const ack = await post('audit', { story, trace, index, messages: st.chat.length, report }, signal);
        const receipt = report ?? ack;
        check();
        const swipe = target.swipe_id ?? 0;
        target.mes = story;
        if (target.swipes) target.swipes[swipe] = story;
        // Stand-in for the MVU adapter. This probe only touches one disposable chat.
        target.variables ??= [];
        target.variables[swipe] = { stat_data: { 技艺: { 战斗类: { 阵法: receipt.skill } } } };
        await st.saveChatConditional();
        await post('done', { index, swipe, trace, requests });
      },
    });
  } finally { bus.removeListener(events.CHAT_COMPLETION_SETTINGS_READY, inject); }
}

async function start() {
  try { await probe(); }
  catch (e) {
    await post('fail', { message: String(e?.technicalMessage || e?.message || e).slice(0, 400), at: e.stack?.split('\n')[1]?.slice(0, 180) });
  }
}
bus.once(events.APP_READY, () => { void start(); });
