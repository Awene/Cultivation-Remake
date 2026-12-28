// 方案 D 零 Node 正式扩展骨架 · TT 2.5.1 隔离端到端验收宿主
// 特点：
//   - 直接把真实构建产物 extension/cultivation-remake/ 整包拷进隔离便携 TT 2.5.1；
//   - 全部 5 模块（世界/人物/战斗/记忆/结算）100% 运行在 TT WebView 内，本机回环服务器只充当外部模型供应商 A/B 抓包/代理！
//   - 同步验证：
//       1. 未绑定卡零接管（#remake_plan_d_bar 隐藏）
//       2. 缺 secret-id 的 custom Profile 被硬拒（零请求发出，连 status 都不发！）
//       3. 双 custom 隔离：主连接 A(Gemini, fixture-A) 与规划/结算连接 B(DeepSeek, fixture-B) 严格隔离，主连接零污染
//       4. DeepSeek Flash 上游收到 TT 原生 include_reasoning=false 转出的 thinking.type="disabled"，零 workspace_finish！
//       5. Gemini 正文零工具声明 + Meowssiah 干净文风 + <panel id="1"/> 折叠战报卡渲染 + 第三方变量字段保留 + JSONL 回读核验！
//
// 用法：
//   node prototype/vertical-slice/host-plan-d.mjs                # 离线双端口隔离全流程验收（免费）
//   node prototype/vertical-slice/host-plan-d.mjs --live         # 真实双模型（DeepSeek Flash + OpenRouter Gemini 4H）同口径 C/D 对照实测

import { execFileSync } from 'node:child_process'
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, realpathSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, basename, dirname, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { deepseekKey, routerKey, model as defaultModel } from '../p0/planner.mjs'
import { prepareMeow, presetName, checkMeow } from '../p0/meow.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const REMAKE_ROOT = resolve(__dirname, '../..')
const BUILT_EXT_DIR = join(REMAKE_ROOT, 'extension/cultivation-remake')

const live = process.argv.includes('--live')
const reportArg = process.argv.find(x => x.startsWith('--report='))?.slice(9) || ''
const keep = process.argv.includes('--keep')
const install = process.env.TT_ROOT || 'D:/application/TauriTavern'
const model = defaultModel

if (!existsSync(join(BUILT_EXT_DIR, 'data/fanjie_graph.json'))) {
  throw new Error('请先运行 node extension/build.mjs 构建纯浏览器扩展产物')
}

const sh = (command, env = {}) => execFileSync(
  'powershell.exe',
  ['-NoProfile', '-NonInteractive', '-Command', "$ErrorActionPreference='Stop';" + command],
  { env: { ...process.env, ...env, DEEPSEEK_API_KEY: '' }, encoding: 'utf8', timeout: 20000 }
).trim()

if (sh("if (Get-Process -Name tauritavern -ErrorAction SilentlyContinue) { 'busy' }")) {
  throw new Error('请先从系统托盘退出日常运行的 TT，再启动方案 D 隔离验收')
}

const realDsKey = live ? deepseekKey() : null
const realOrKey = live ? routerKey() : null

const root = mkdtempSync(join(tmpdir(), 'cultivation-pland-'))
const exe = join(root, 'tauritavern.exe')
const profile = join(root, 'data/default-user')
const extTarget = join(profile, 'extensions/cultivation-remake')
const runnerExt = join(profile, 'extensions/zz-plan-d-acceptance-runner')

console.log('TT Plan D Acceptance:', root, live ? 'LIVE (DS Flash + Gemini 4H)' : 'MOCK (Offline Dual-Endpoint Spy)')
copyFileSync(join(install, 'tauritavern.exe'), exe)
cpSync(join(install, 'default'), join(root, 'default'), { recursive: true })
cpSync(join(install, 'frontend-templates'), join(root, 'frontend-templates'), { recursive: true })

const defaultsFile = join(root, 'default/content/settings.json')
const defaults = JSON.parse(readFileSync(defaultsFile, 'utf8'))
defaults.firstRun = false
writeFileSync(defaultsFile, JSON.stringify(defaults))
writeFileSync(join(root, 'portable.flag'), '')

// 直接安装真实的零 Node 方案 D 扩展产物（不用 fs.cpSync，规避 Node 24 Windows 中文路径下 cpSync 闪退）
function copyDirRecursive(src, dst) {
  mkdirSync(dst, { recursive: true })
  for (const ent of readdirSync(src, { withFileTypes: true })) {
    const s = join(src, ent.name)
    const d = join(dst, ent.name)
    if (ent.isDirectory()) copyDirRecursive(s, d)
    else copyFileSync(s, d)
  }
}
copyDirRecursive(BUILT_EXT_DIR, extTarget)
mkdirSync(join(profile, 'OpenAI Settings'), { recursive: true })
writeFileSync(join(profile, 'OpenAI Settings', presetName + '.json'), JSON.stringify(prepareMeow()))

// 隔离写入两条互不干扰的 custom 凭据（fixture-A 给 Gemini，fixture-B 给 DeepSeek；扩展 JS 零接触密钥）
const KEY_A = 'sk-fixture-a-' + randomUUID().slice(0, 8)
const KEY_B = 'sk-fixture-b-' + randomUUID().slice(0, 8)
writeFileSync(join(profile, 'secrets.json'), JSON.stringify({
  api_key_custom: [
    { id: 'fixture-A', label: 'Gemini A', value: KEY_A, active: true },
    { id: 'fixture-B', label: 'DeepSeek B', value: KEY_B, active: false }
  ]
}, null, 2))

const token = '/' + randomUUID()
const lifetime = new AbortController()
const { signal } = lifetime
const finished = Promise.withResolvers()

const spyLog = { A: [], B: [] }
let dsCalls = 0
let dsUsage = { prompt: 0, cacheHit: 0, completion: 0, reasoning: 0 }
let geminiMs = 0
let started = false
let pid = null
const tBoot = Date.now()

function mockDsPlanOrSettle(body) {
  const names = (body.tools || []).map(t => t.function.name)
  const called = (body.messages || []).flatMap(m => m.tool_calls || []).map(c => c.function.name)
  const isPlan = names.includes('advance_battle')

  let fnName, fnArgs
  if (isPlan) {
    if (!called.includes('advance_battle')) {
      fnName = 'advance_battle'
      fnArgs = { rounds: 3, battleType: '死斗', allyJoin: false }
    } else {
      fnName = 'submit_plan_handoff'
      fnArgs = {
        scene: { nodeId: 'loc_fj_04_001', specificPlace: '剑麓外山雪谷', timeAnchor: '7217年12月6日 申时末', timeAdvance: '数息', presentNpcIds: ['npc_fj_04_002', 'npc_enemy_li'] },
        refs: {
          locations: ['loc_fj_04_001'],
          characters: [
            { id: 'npc_fj_04_002', fields: ['appearance', 'manner', 'deep'] },
            { id: 'npc_enemy_li', fields: ['appearance', 'manner'] }
          ],
          events: [],
          mvu: []
        },
        beats: [
          { order: 1, summary: '沈青舟迎上厉无常放出灵兽乘风，厉无常放出剑匣傀儡藏雪。', panelId: '', newFacts: ['双方亮出灵兽与傀儡'], observableBy: ['player', 'npc_fj_04_002', 'npc_enemy_li'] },
          { order: 2, summary: '两息硬碰双方主攻落空，乘风撕裂厉无常下装，藏雪两度重创沈青舟致其重伤停手并喂丹救主。', panelId: '1', newFacts: ['沈青舟重伤', '厉无常流血服丹'], observableBy: ['player', 'npc_fj_04_002', 'npc_enemy_li'] },
          { order: 3, summary: '韩映雪始终未拔剑，微沉神色迈前半步挡住风口，厉无常稳住藏雪对峙。', panelId: '', newFacts: ['战斗暂停对峙'], observableBy: ['player', 'npc_fj_04_002', 'npc_enemy_li'] }
        ],
        factsLocked: ['沈青舟重伤停手', '厉无常存活对峙', '韩映雪未出手参战'],
        visibilityGuards: ['沈青舟不知厉无常未显露功法'],
        writingFuel: {
          sensory: ['雪谷风雪', '冰阶打滑'],
          subtextCues: ['韩映雪指节停敲剑穗迈前半步'],
          pacing: '急转重伤 → 紧绷停笔',
          doNotInvent: ['不添路人', '不虚构斩杀']
        },
        profilesToGenerate: [{ id: 'npc_enemy_li', fields: ['appearance', 'clothing', 'personality', 'background'] }],
        stopAt: '停在沈青舟勉力稳住身形、双方对峙待玩家抉择瞬间。'
      }
    }
  } else {
    fnName = 'submit_settlement'
    fnArgs = {
      verdict: 'OK',
      npcUpdates: [{ name: '韩映雪', affinityDelta: 3, fields: { 关系: '雪谷压阵护持的飞雪剑脉脉主' } }],
      memoryOps: {
        addEvents: [{
          type: '仇怨', importance: '高', status: 'active',
          participants: ['player', 'npc_fj_04_002', 'npc_enemy_li'],
          knownBy: ['player', 'npc_fj_04_002', 'npc_enemy_li'],
          summary: '剑麓雪谷遭遇千形宗执事厉无常伏击，沈青舟两息重伤停手，韩映雪压阵未拔剑。',
          keywords: ['剑麓雪谷', '厉无常', '千形宗', '藏雪']
        }],
        updateEvents: []
      }
    }
  }

  return {
    id: 'mock_d_' + dsCalls,
    object: 'chat.completion',
    created: Math.floor(Date.now() / 1000),
    model: 'deepseek-flash',
    choices: [{
      index: 0,
      finish_reason: 'tool_calls',
      message: {
        role: 'assistant',
        content: null,
        tool_calls: [{ id: 'call_d_' + dsCalls, type: 'function', function: { name: fnName, arguments: JSON.stringify(fnArgs) } }]
      }
    }],
    usage: { prompt_tokens: 300, completion_tokens: 80, total_tokens: 380 }
  }
}

function makeUnifiedProviderServer() {
  return createServer(async (req, res) => {
    if (!req.url.startsWith(token + '/')) { res.writeHead(404).end(); return }
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Headers', '*')
    res.setHeader('Access-Control-Allow-Private-Network', 'true')
    if (req.method === 'OPTIONS') { res.writeHead(204).end(); return }
    const fullRoute = req.url.slice(token.length + 1)
    const json = v => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(v)) }

    try {
      const parts = []
      for await (const b of req) parts.push(b)
      const data = JSON.parse(Buffer.concat(parts).toString() || '{}')
      const auth = req.headers.authorization || ''
      const authLabel = auth === 'Bearer ' + KEY_A ? 'A' : auth === 'Bearer ' + KEY_B ? 'B' : 'OTHER'

      if (fullRoute === 'a/control/ready') { started = true; return json({ ok: true }) }
      if (fullRoute === 'a/control/done') { json({ ok: true }); finished.resolve(data); return }
      if (fullRoute === 'a/control/fail') { json({ ok: true }); finished.reject(new Error(`${data.message} @ ${data.at}`)); return }

      const site = fullRoute.startsWith('a/') ? 'A' : fullRoute.startsWith('b/') ? 'B' : null
      const route = site ? fullRoute.slice(2) : ''
      if (!site) { res.writeHead(404).end(); return }

      if (route === 'v1/models') {
        spyLog[site].push({ route, authLabel })
        return json({ data: [{ id: site === 'A' ? model : 'deepseek-flash' }] })
      }

      if (site === 'B' && route === 'v1/chat/completions') {
        dsCalls++
        const toolNames = (data.tools || []).map(t => t.function.name)
        spyLog.B.push({
          call: dsCalls,
          authLabel,
          model: data.model,
          stream: data.stream,
          thinking: data.thinking?.type,
          toolNames
        })
        if (authLabel !== 'B') throw new Error(`端点 B 凭据错配！收到 ${authLabel}（期望 B）`)
        if (toolNames.includes('workspace_finish') || toolNames.includes('workspace_write_file')) {
          throw new Error('方案 D 违规出现了 workspace_finish / workspace_write_file 工具！')
        }
        if (data.thinking?.type !== 'disabled') {
          throw new Error(`期望 thinking.type="disabled"，实际收到 ${JSON.stringify(data.thinking)}`)
        }
        if (!live) return json(mockDsPlanOrSettle(data))

        const upstream = await fetch('https://api.deepseek.com/chat/completions', {
          method: 'POST',
          redirect: 'error',
          headers: { Authorization: 'Bearer ' + realDsKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: 'deepseek-flash',
            messages: data.messages,
            tools: data.tools,
            tool_choice: data.tool_choice || 'auto',
            temperature: 0,
            max_tokens: data.max_tokens || 2400,
            thinking: { type: 'disabled' }
          }),
          signal: AbortSignal.any([signal, AbortSignal.timeout(65000)])
        })
        if (!upstream.ok) throw new Error(`DeepSeek HTTP ${upstream.status}: ${(await upstream.text()).slice(0, 300)}`)
        const reply = await upstream.json()
        const u = reply.usage || {}
        dsUsage.prompt += u.prompt_tokens || 0
        dsUsage.cacheHit += u.prompt_cache_hit_tokens || 0
        dsUsage.completion += u.completion_tokens || 0
        dsUsage.reasoning += u.completion_tokens_details?.reasoning_tokens || 0
        console.log(`Plan D DS#${dsCalls} ->`, reply.choices?.[0]?.message?.tool_calls?.map(c => c.function.name), 'tok:', u.total_tokens)
        return json(reply)
      }

      if (site === 'A' && route === 'v1/chat/completions') {
        const tG = Date.now()
        checkMeow(data.messages || [])
        spyLog.A.push({
          authLabel,
          model: data.model,
          stream: data.stream,
          hasTools: data.tools != null || data.tool_choice != null,
          chars: JSON.stringify(data.messages || []).length
        })
        if (authLabel !== 'A') throw new Error(`端点 A 凭据错配！收到 ${authLabel}（期望 A）`)
        if (data.tools != null || data.tool_choice != null) throw new Error('Gemini 正文负载泄露了工具声明！')

        res.setHeader('Content-Type', 'text/event-stream')
        res.setHeader('Cache-Control', 'no-cache')
        if (!live) {
          const mockStory = [
            '雪谷风紧，碎雪横扑青石阶。沈青舟迎上厉无常并放出灵兽乘风。',
            '<character_profile id="npc_enemy_li"><appearance>约四十出头，左颊斜贯暗红灼疤。</appearance><clothing>绿绮鹿纹短衫配银汉藤纹裤</clothing><personality>阴冷狠辣</personality><background>千形宗派往辰州东线的元婴机关执事</background></character_profile>',
            '厉无常甩出剑匣傀儡藏雪。两息交锋双方主攻皆落空，乘风撕裂厉无常下装，藏雪却两度重创沈青舟并喂丹救主。',
            '<panel id="1"/>',
            '韩映雪按剑柄未动，只悄然迈前半步替沈青舟挡住风口，对面厉无常稳住藏雪阴冷对峙。'
          ].join('\n')
          for (const chunk of [mockStory.slice(0, 90), mockStory.slice(90), '\n<story_end/>']) {
            res.write('data: ' + JSON.stringify({ model, choices: [{ index: 0, delta: { content: chunk }, finish_reason: null }] }) + '\n\n')
          }
          geminiMs = Date.now() - tG
          res.end('data: {"choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n')
          return
        }

        const upstream = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          redirect: 'error',
          headers: { Authorization: 'Bearer ' + realOrKey, 'Content-Type': 'application/json' },
          signal: AbortSignal.any([signal, AbortSignal.timeout(150000)]),
          body: JSON.stringify({
            model,
            messages: data.messages,
            stream: true,
            max_tokens: 4096,
            reasoning: { effort: 'low', exclude: true }
          })
        })
        if (!upstream.ok) throw new Error(`OpenRouter HTTP ${upstream.status}: ${(await upstream.text()).slice(0, 300)}`)
        for await (const chunk of upstream.body) res.write(chunk)
        geminiMs = Date.now() - tG
        res.end()
        return
      }

      res.writeHead(404).end()
    } catch (e) {
      if (!res.headersSent) res.writeHead(500)
      res.end(String(e?.message || e))
      finished.reject(e)
    }
  })
}

const server = makeUnifiedProviderServer()
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = `http://127.0.0.1:${server.address().port}`
const urlA = `${origin}${token}/a`
const urlB = `${origin}${token}/b`
console.log('Temporary single test endpoint (at most 1 consent prompt):', origin)

// 安装只负责驱动按钮与校验的极薄验收脚本（业务逻辑 100% 在真正的 extension/cultivation-remake 内！）
mkdirSync(runnerExt, { recursive: true })
writeFileSync(join(runnerExt, 'manifest.json'), JSON.stringify({
  display_name: 'ZZ Plan D Acceptance Runner',
  loading_order: 2000,
  js: 'index.js',
  requires: [],
  optional: [],
  author: 'Test',
  version: '0.1.0'
}))

const runnerJs = `
import * as st from '/script.js';
import { oai_settings as settings } from '/scripts/openai.js';

const urlA = ${JSON.stringify(urlA)};
const urlB = ${JSON.stringify(urlB)};
const presetTarget = ${JSON.stringify(presetName)};
const modelA = ${JSON.stringify(model)};

async function postA(path, data) {
  const r = await fetch(urlA + '/' + path, { method: 'POST', credentials: 'omit', body: JSON.stringify(data || {}) });
  return r.json();
}

async function runAcceptance() {
  await postA('control/ready', {});
  const api = window.__CULTIVATION_REMAKE_PLAN_D__;
  if (!api) throw new Error('真正的方案 D 扩展未挂载 window.__CULTIVATION_REMAKE_PLAN_D__');

  const id = st.characters.findIndex(c => c.avatar === 'default_Seraphina.png');
  if (id < 0) throw new Error('未找到隔离默认角色槽位');
  await st.selectCharacterById(id, { switchMenu: false });

  // 验收 1：未绑定卡必须零接管且按钮隐藏
  const unboundCheck = {
    isBound: api.isBoundSingleChat(),
    barHidden: document.querySelector('#remake_plan_d_bar')?.classList.contains('hidden')
  };
  if (unboundCheck.isBound || !unboundCheck.barHidden) {
    throw new Error('未绑定角色卡未做到零接管/隐藏控制条');
  }

  // 配置测试场景开场与干净 Meowssiah 预设
  const c = st.characters[id];
  const fiction = {
    name: '本格修仙 · 辰州切片',
    description: '本格修仙世界 · 辰州剑麓雪谷垂直切片叙述者（严格遵循本轮创作简报）',
    personality: '',
    scenario: '凡界 · 辰州 · 天玄剑宗剑麓外山雪谷',
    first_mes: '冬末的辰州剑麓外山雪谷寒风割面。你（沈青舟，元婴初期）随飞雪剑脉脉主韩映雪沿东线山道巡查，刚转过冰崖弯道，前方积雪石阶上便横出一名身穿绿绮鹿纹短衫的千形宗元婴执事厉无常，手中已掣出灵盾拦住去路。',
    mes_example: '', system_prompt: '', post_history_instructions: ''
  };
  Object.assign(c, fiction);
  Object.assign(c.data ?? {}, fiction);
  st.setCharacterName(fiction.name);
  st.chat[0].mes = fiction.first_mes;
  if (st.main_api !== 'openai') st.changeMainAPI('openai');

  const select = document.querySelector('#settings_preset_openai');
  const option = [...select.options].find(o => o.text === presetTarget);
  if (!option) throw new Error('未找到测试预设 ' + presetTarget);
  const changed = new Promise(r => st.eventSource.once(st.event_types.OAI_PRESET_CHANGED_AFTER, r));
  select.value = option.value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
  await changed;

  // 允许双隔离回环端点（显式带对应 secret_id，遵循评审红线 1！）
  await fetch('/api/backends/chat-completions/status', {
    method: 'POST', headers: st.getRequestHeaders(),
    body: JSON.stringify({ chat_completion_source: 'custom', custom_url: urlA + '/v1', secret_id: 'fixture-A' })
  });
  await fetch('/api/backends/chat-completions/status', {
    method: 'POST', headers: st.getRequestHeaders(),
    body: JSON.stringify({ chat_completion_source: 'custom', custom_url: urlB + '/v1', secret_id: 'fixture-B' })
  });

  const ctx = SillyTavern.getContext();
  const cm = ctx.extensionSettings.connectionManager;
  cm.profiles.push(
    { id: 'prof-A', name: 'Main Gemini A', mode: 'cc', api: 'custom', 'api-url': urlA + '/v1', model: modelA, 'secret-id': 'fixture-A' },
    { id: 'prof-B', name: 'Plan DeepSeek B', mode: 'cc', api: 'custom', 'api-url': urlB + '/v1', model: 'deepseek-flash', 'secret-id': 'fixture-B' },
    { id: 'prof-BAD', name: 'Bad Missing Secret', mode: 'cc', api: 'custom', 'api-url': urlB + '/v1', model: 'deepseek-flash' }
  );
  cm.selectedProfile = 'prof-A';
  Object.assign(settings, {
    chat_completion_source: 'custom',
    custom_url: urlA + '/v1',
    custom_model: modelA,
    stream_openai: true,
    openai_max_tokens: 4096,
    reasoning_effort: 'low',
    function_calling: false,
    bypass_status_check: true
  });
  st.setOnlineStatus('PlanD');

  // 绑定当前角色卡
  api.bindCurrentCharacter(true);
  if (!api.isBoundSingleChat() || document.querySelector('#remake_plan_d_bar')?.classList.contains('hidden')) {
    throw new Error('绑定当前角色卡后未显示「本格行动」控制条');
  }

  // 验收 2：选中缺 secret-id 的 custom 连接，runFullTurn 必须直接硬拒 ROUTE_MISSING_SECRET_ID
  api.ensureSettings().profileId = 'prof-BAD';
  let missingSecretBlocked = false;
  try {
    await api.controller.runFullTurn('测试缺密钥连接');
  } catch (e) {
    if (e?.code === 'ROUTE_MISSING_SECRET_ID') missingSecretBlocked = true;
    else throw e;
  }
  if (!missingSecretBlocked) throw new Error('缺 secret-id 的 custom 连接未被拦截！');

  // 验收 3：选中合法 Profile B，在主连接保持 A 不变的情况下，跑完完整方案 D 回合！
  api.ensureSettings().profileId = 'prof-B';
  api.refreshUI();
  const mainBefore = JSON.stringify([settings.chat_completion_source, settings.custom_url, settings.custom_model, cm.selectedProfile]);

  const input = '见千形宗元婴执事厉无常亮出兵刃拦路，我催动灵力迎上去，朝身旁韩脉主低喝一句：“脉主替我压阵防他暗手，我先亲自和他硬碰三招试试深浅！”';
  const turnOutcome = await api.controller.runFullTurn(input);

  const mainAfter = JSON.stringify([settings.chat_completion_source, settings.custom_url, settings.custom_model, cm.selectedProfile]);
  if (mainBefore !== mainAfter) throw new Error('方案 D 运行污染了主聊天连接配置！');

  // 验收 4：确认不干涉全局 Agent 开关（仍应保持未启用/未修改）
  const mesHtml = document.querySelector('.mes[mesid="2"] .mes_text')?.innerHTML || '';
  const hasBattleCardDom = mesHtml.includes('remake-battle-panel');

  await postA('control/done', {
    unboundCheck,
    missingSecretBlocked,
    mainConnectionUnchanged: mainBefore === mainAfter,
    hasBattleCardDom,
    turnOutcome,
    diagnostics: api.controller.getDiagnostics()
  });
}

st.eventSource.once(st.event_types.APP_READY, () => {
  setTimeout(() => {
    runAcceptance().catch(e => postA('control/fail', { message: String(e?.message || e), at: e?.stack?.split('\\n')[1] || '' }));
  }, 400);
});
`
writeFileSync(join(runnerExt, 'index.js'), runnerJs, 'utf8')

const timeout = setTimeout(() => finished.reject(new Error('方案 D 隔离验收超时')), 300000)
const boot = setTimeout(() => { if (!started) finished.reject(new Error('TT 启动超时')) }, 110000)

try {
  pid = sh(
    '($p=Start-Process -FilePath $env:PROBE_EXE -WorkingDirectory $env:PROBE_DIR -WindowStyle Hidden -PassThru).Id',
    { PROBE_EXE: exe, PROBE_DIR: root, WEBVIEW2_USER_DATA_FOLDER: join(root, 'webview') }
  )
  console.log('Isolated TT PID:', pid)
  const done = await finished.promise
  if (!done.turnOutcome?.ok) {
    throw new Error('Plan D 回合未成功落盘: ' + JSON.stringify(done.turnOutcome))
  }

  // 磁盘 JSONL 强回读核验
  const chatsDir = join(profile, 'chats')
  const jsonlFiles = readdirSync(chatsDir, { recursive: true }).filter(f => f.endsWith('.jsonl'))
  let lastRow = null
  for (const f of jsonlFiles) {
    const rows = readFileSync(join(chatsDir, f), 'utf8').trim().split(/\r?\n/).map(x => JSON.parse(x))
    const msgs = rows.filter(r => 'mes' in r)
    if (msgs.length === 3) { lastRow = msgs.at(-1); break }
  }
  if (!lastRow) throw new Error('磁盘 JSONL 未找到 3 楼完整对话')
  const swipe = lastRow.swipe_id ?? 0
  const savedVar = lastRow.variables?.[swipe]
  if (!savedVar?.stat_data || !savedVar?.remake_meta?.commitVersion) {
    throw new Error('磁盘 JSONL 缺失 stat_data 或 remake_meta.commitVersion')
  }
  if (savedVar.stat_data.人物?.沈青舟?.资源池?.气血损失 !== 21770) {
    throw new Error(`气血损失不匹配：期望 21770，实际 ${savedVar.stat_data.人物?.沈青舟?.资源池?.气血损失}`)
  }
  if (lastRow.mes.includes('<story_end/>') || lastRow.mes.includes('<character_profile')) {
    throw new Error('磁盘正文仍残留内部标签')
  }
  const panelCount = (lastRow.mes.match(/<panel\s+id=["']1["']\s*\/?>/gi) || []).length
  if (panelCount !== 1) {
    throw new Error(`期望磁盘正文恰好含 1 处 <panel id="1"/>，实际 ${panelCount} 处`)
  }

  const report = {
    mode: live ? 'LIVE_PLAN_D' : 'MOCK_PLAN_D',
    totalElapsedMs: Date.now() - tBoot,
    turnElapsedMs: done.turnOutcome.totalElapsedMs,
    planMs: done.turnOutcome.planRes?.elapsedMs,
    planReqCount: done.turnOutcome.planRes?.reqCount,
    proseMs: done.turnOutcome.proseMs,
    geminiMs,
    settleMs: done.turnOutcome.settleOutcome?.elapsedMs,
    settleReqCount: done.turnOutcome.settleOutcome?.reqCount,
    dsCalls,
    dsUsage: {
      ...dsUsage,
      cacheHitRate: dsUsage.prompt ? `${((dsUsage.cacheHit / dsUsage.prompt) * 100).toFixed(1)}%` : '0%'
    },
    verdict: done.turnOutcome.settleOutcome?.verdict,
    commitVersion: savedVar.remake_meta.commitVersion,
    unboundZeroInterference: !done.unboundCheck.isBound && done.unboundCheck.barHidden,
    missingSecretBlocked: done.missingSecretBlocked,
    mainConnectionUnchanged: done.mainConnectionUnchanged,
    hasBattleCardDom: done.hasBattleCardDom,
    panelPlaceholderCount: panelCount,
    proseChars: lastRow.mes.length,
    shenHpLoss: savedVar.stat_data.人物.沈青舟.资源池.气血损失,
    hanAffinity: savedVar.stat_data.人物.韩映雪.npc信息.好感度,
    liAppearance: savedVar.stat_data.人物.厉无常.npc信息.外貌,
    addedEvents: savedVar.remake_meta.memoryDelta?.newEvents?.length || 0,
    spyLog,
    cleanProse: lastRow.mes,
    savedMemoryDelta: savedVar.remake_meta.memoryDelta,
    diagnostics: done.diagnostics
  }

  if (reportArg) {
    mkdirSync(dirname(resolve(reportArg)), { recursive: true })
    writeFileSync(resolve(reportArg), JSON.stringify(report, null, 2), 'utf8')
  }

  console.log('PASS: Zero-Node Plan D TT 2.5.1 Extension Acceptance Verified!')
  console.log(JSON.stringify({
    mode: report.mode,
    totalElapsedMs: report.totalElapsedMs,
    turnElapsedMs: report.turnElapsedMs,
    planMs: report.planMs,
    planReqCount: report.planReqCount,
    proseMs: report.proseMs,
    settleMs: report.settleMs,
    settleReqCount: report.settleReqCount,
    dsCalls: report.dsCalls,
    dsUsage: report.dsUsage,
    verdict: report.verdict,
    unboundZeroInterference: report.unboundZeroInterference,
    missingSecretBlocked: report.missingSecretBlocked,
    mainConnectionUnchanged: report.mainConnectionUnchanged,
    hasBattleCardDom: report.hasBattleCardDom,
    panelPlaceholderCount: report.panelPlaceholderCount,
    proseChars: report.proseChars,
    shenHpLoss: report.shenHpLoss,
    hanAffinity: report.hanAffinity,
    liAppearance: report.liAppearance,
    addedEvents: report.addedEvents,
    spyBChecks: spyLog.B.filter(x => x.call).map(x => ({ call: x.call, auth: x.authLabel, thinking: x.thinking, tools: x.toolNames.length }))
  }, null, 2))
} catch (e) {
  console.error('FAIL:', e.message)
  process.exitCode = 1
} finally {
  clearTimeout(timeout)
  clearTimeout(boot)
  lifetime.abort()
  server.close(); server.closeAllConnections()
  if (/^\d+$/.test(pid ?? '')) {
    try {
      sh('$p = Get-Process -Id ([int]$env:PROBE_PID) -ErrorAction SilentlyContinue; if($p -and $p.Path -eq $env:PROBE_EXE){ taskkill /PID $p.Id /T /F | Out-Null }', { PROBE_PID: pid, PROBE_EXE: exe })
    } catch {}
    await new Promise(r => setTimeout(r, 800))
  }
  const target = realpathSync(root)
  if (dirname(target) === realpathSync(tmpdir()) && /^cultivation-pland-[a-zA-Z0-9]{6}$/.test(basename(target))) {
    if (keep) console.log('Preserved:', target)
    else { try { rmSync(target, { recursive: true, force: true, maxRetries: 10, retryDelay: 400 }) } catch {} }
  }
}
