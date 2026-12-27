// 验证 TT 2.5.1 普通后端转发接口（/api/backends/chat-completions/generate 与 ConnectionManagerRequestService）
// 能否在「扩展零接触明文密钥」的前提下，完整透传：
//   1. tools / tool_choice
//   2. 响应里的 choices[0].message.tool_calls
//   3. 二轮回传的 assistant.tool_calls + role:"tool" + tool_call_id
//   4. thinking: { type: "disabled" }（分别实测顶层 thinking、custom_include_body、extra_body、deepseek 源）
//
// 用法：
//   node prototype/vertical-slice/probe-passthrough.mjs          # 纯本机抓包验证（免费，看到 TT Rust 后端发给上游的精确报文）
//   node prototype/vertical-slice/probe-passthrough.mjs --live   # 附加真实 DeepSeek Flash 二轮工具闭环实测（密钥仅写入临时隔离 TT 的 secrets.json，扩展 JS 零接触密钥）

import { execFileSync } from 'node:child_process'
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, basename, dirname } from 'node:path'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { deepseekKey } from '../p0/planner.mjs'

const live = process.argv.includes('--live')
const install = process.env.TT_ROOT || 'D:/application/TauriTavern'
const sh = (command, env = {}) => execFileSync(
  'powershell.exe',
  ['-NoProfile', '-NonInteractive', '-Command', "$ErrorActionPreference='Stop';" + command],
  { env: { ...process.env, ...env, DEEPSEEK_API_KEY: '' }, encoding: 'utf8', timeout: 20000 }
).trim()

if (sh("if (Get-Process -Name tauritavern -ErrorAction SilentlyContinue) { 'busy' }")) {
  throw new Error('请先从系统托盘退出日常 TT，再运行隔离转发接口探测')
}

const realDsKey = live ? deepseekKey() : null
const root = mkdtempSync(join(tmpdir(), 'cultivation-pt-'))
const exe = join(root, 'tauritavern.exe')
const profile = join(root, 'data/default-user')
const extension = join(profile, 'extensions/remake-passthrough-probe')

console.log('TT Passthrough Probe:', root, live ? 'SPY + LIVE DEEPSEEK' : 'SPY ONLY')
copyFileSync(join(install, 'tauritavern.exe'), exe)
cpSync(join(install, 'default'), join(root, 'default'), { recursive: true })
cpSync(join(install, 'frontend-templates'), join(root, 'frontend-templates'), { recursive: true })

const defaultsFile = join(root, 'default/content/settings.json')
const defaults = JSON.parse(readFileSync(defaultsFile, 'utf8'))
defaults.firstRun = false
writeFileSync(defaultsFile, JSON.stringify(defaults))
writeFileSync(join(root, 'portable.flag'), '')

mkdirSync(extension, { recursive: true })
writeFileSync(join(extension, 'manifest.json'), JSON.stringify({
  display_name: 'Remake Passthrough Probe',
  loading_order: 1000,
  js: 'index.js',
  requires: [],
  optional: [],
  author: 'Awene',
  version: '0.0.1'
}))

// 在隔离 TT 实例的 secrets.json 写入测试密钥（绝不传给扩展 JS！）
// - api_key_custom: 本机抓包测试用哨兵密钥（验证 TT 后端自动从 secrets 注入 Authorization 头）
// - api_key_deepseek: --live 时放入真实 DeepSeek Key（退出自动销毁）
const DUMMY_CUSTOM_SENTINEL = 'sk-spy-sentinel-never-in-extension'
const secretsPayload = {
  api_key_custom: [{ id: 'spy-custom-1', label: 'Spy Custom', value: DUMMY_CUSTOM_SENTINEL, active: true }]
}
if (live && realDsKey) {
  secretsPayload.api_key_deepseek = [{ id: 'live-ds-1', label: 'Live DeepSeek', value: realDsKey, active: true }]
}
writeFileSync(join(profile, 'secrets.json'), JSON.stringify(secretsPayload, null, 2))

const token = '/' + randomUUID()
const captured = []
const finished = Promise.withResolvers()
let pid = null
let started = false

const server = createServer(async (req, res) => {
  if (!req.url.startsWith(token + '/')) { res.writeHead(404).end(); return }
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', '*')
  res.setHeader('Access-Control-Allow-Private-Network', 'true')
  if (req.method === 'OPTIONS') { res.writeHead(204).end(); return }

  const route = req.url.slice(token.length + 1)
  const json = v => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(v)) }

  try {
    const parts = []
    for await (const b of req) parts.push(b)
    const bodyText = Buffer.concat(parts).toString()
    const body = bodyText ? JSON.parse(bodyText) : {}

    if (route === 'spy/v1/models') return json({ data: [{ id: 'deepseek-flash' }] })

    if (route === 'spy/v1/chat/completions') {
      const authHeader = req.headers.authorization || ''
      const sawSentinelKey = authHeader === `Bearer ${DUMMY_CUSTOM_SENTINEL}`
      const idx = captured.length + 1
      captured.push({
        callIndex: idx,
        sawSentinelKey,
        authPresent: Boolean(authHeader),
        topLevelKeys: Object.keys(body),
        model: body.model,
        stream: body.stream,
        hasTools: Array.isArray(body.tools) && body.tools.length > 0,
        toolsCount: Array.isArray(body.tools) ? body.tools.length : 0,
        toolNames: Array.isArray(body.tools) ? body.tools.map(t => t?.function?.name) : [],
        tool_choice: body.tool_choice,
        thinking: body.thinking,
        reasoning_effort: body.reasoning_effort,
        extra_body: body.extra_body,
        messagesShape: (body.messages || []).map(m => ({
          role: m.role,
          hasContent: Boolean(m.content),
          hasToolCalls: Array.isArray(m.tool_calls) && m.tool_calls.length > 0,
          toolCallIds: Array.isArray(m.tool_calls) ? m.tool_calls.map(tc => tc.id) : undefined,
          tool_call_id: m.tool_call_id
        }))
      })

      const hasToolResult = (body.messages || []).some(m => m.role === 'tool')
      if (!hasToolResult) {
        return json({
          id: `spy_turn_${idx}`,
          object: 'chat.completion',
          created: Math.floor(Date.now() / 1000),
          model: body.model || 'deepseek-flash',
          choices: [{
            index: 0,
            finish_reason: 'tool_calls',
            message: {
              role: 'assistant',
              content: null,
              tool_calls: [{
                id: 'call_spy_001',
                type: 'function',
                function: {
                  name: 'advance_battle',
                  arguments: JSON.stringify({ rounds: 3, battleType: '死斗' })
                }
              }]
            }
          }],
          usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 }
        })
      }
      return json({
        id: `spy_turn_${idx}`,
        object: 'chat.completion',
        created: Math.floor(Date.now() / 1000),
        model: body.model || 'deepseek-flash',
        choices: [{
          index: 0,
          finish_reason: 'stop',
          message: {
            role: 'assistant',
            content: '二轮工具回传接收成功！'
          }
        }],
        usage: { prompt_tokens: 160, completion_tokens: 12, total_tokens: 172 }
      })
    }

    if (route === 'config') {
      started = true
      return json({ live })
    }
    if (route === 'report') {
      json({ ok: true })
      finished.resolve(body)
      return
    }
    if (route === 'fail') {
      json({ ok: true })
      finished.reject(new Error(`${body.message} @ ${body.at}`))
      return
    }
    res.writeHead(404).end()
  } catch (e) {
    if (!res.headersSent) res.writeHead(500)
    res.end(String(e?.message || e))
    finished.reject(e)
  }
})

server.listen(0, '127.0.0.1')
await once(server, 'listening')
const endpoint = `http://127.0.0.1:${server.address().port}${token}`
console.log('Temporary spy endpoint:', new URL(endpoint).origin)

// 注入隔离 TT 扩展探测脚本（零明文密钥！）
const probeJs = `
import * as st from '/script.js';

const endpoint = ${JSON.stringify(endpoint)};

async function postHost(path, data) {
  const r = await fetch(endpoint + '/' + path, {
    method: 'POST',
    body: JSON.stringify(data || {}),
    credentials: 'omit',
  });
  return r.json();
}

async function callBackendGenerate(payload) {
  const r = await fetch('/api/backends/chat-completions/generate', {
    method: 'POST',
    headers: st.getRequestHeaders(),
    body: JSON.stringify(payload),
  });
  const text = await r.text();
  let parsed = null;
  try { parsed = JSON.parse(text); } catch {}
  return { ok: r.ok, status: r.status, body: parsed || text.slice(0, 500) };
}

async function run() {
  const cfg = await postHost('config', {});
  const ctx = SillyTavern.getContext();
  const report = {
    capabilities: {
      hasConnectionManagerRequestService: Boolean(ctx.ConnectionManagerRequestService),
      cmrsKeys: ctx.ConnectionManagerRequestService ? Object.keys(ctx.ConnectionManagerRequestService) : [],
      cmrsProtoKeys: ctx.ConnectionManagerRequestService ? Object.getOwnPropertyNames(Object.getPrototypeOf(ctx.ConnectionManagerRequestService)) : [],
      hasGenerateRaw: typeof ctx.generateRaw === 'function',
      hasSecretsApi: Boolean(window.__TAURITAVERN__?.api),
      ttApiKeys: window.__TAURITAVERN__?.api ? Object.keys(window.__TAURITAVERN__.api) : [],
    },
    tests: {},
  };

  // 先注册允许本机 spy 自定义端点
  await fetch('/api/backends/chat-completions/status', {
    method: 'POST',
    headers: st.getRequestHeaders(),
    body: JSON.stringify({ chat_completion_source: 'custom', custom_url: endpoint + '/spy/v1' }),
  });

  const sampleTools = [{
    type: 'function',
    function: {
      name: 'advance_battle',
      description: '结算 1~3 轮战斗并返回战报',
      parameters: {
        type: 'object',
        properties: {
          rounds: { type: 'integer' },
          battleType: { type: 'string', enum: ['死斗', '切磋'] },
        },
        required: ['rounds', 'battleType'],
        additionalProperties: false,
      },
    },
  }];

  // Test 1A: 顶层 thinking + tools + custom source (验证是否自动带入 secrets.json 里的 api_key_custom)
  const t1a = await callBackendGenerate({
    chat_completion_source: 'custom',
    custom_url: endpoint + '/spy/v1',
    model: 'deepseek-flash',
    stream: false,
    max_tokens: 512,
    temperature: 0,
    messages: [
      { role: 'system', content: '你是修仙规划员' },
      { role: 'user', content: '请先调用 advance_battle(rounds=3, battleType="死斗")' },
    ],
    tools: sampleTools,
    tool_choice: 'auto',
    thinking: { type: 'disabled' },
  });
  report.tests.t1a_topLevelThinking = {
    status: t1a.status,
    ok: t1a.ok,
    returnedToolCalls: t1a.body?.choices?.[0]?.message?.tool_calls || null,
    finishReason: t1a.body?.choices?.[0]?.finish_reason || null,
    error: t1a.ok ? null : t1a.body,
  };

  // Test 1B: custom_include_body (YAML 字符串，SillyTavern 标准附加请求体字段) 传 thinking
  const t1b = await callBackendGenerate({
    chat_completion_source: 'custom',
    custom_url: endpoint + '/spy/v1',
    model: 'deepseek-flash',
    stream: false,
    max_tokens: 512,
    temperature: 0,
    messages: [
      { role: 'system', content: '你是修仙规划员' },
      { role: 'user', content: '测试 custom_include_body 透传 thinking' },
    ],
    tools: sampleTools,
    tool_choice: 'auto',
    custom_include_body: 'thinking:\\n  type: disabled',
  });
  report.tests.t1b_customIncludeBody = {
    status: t1b.status,
    ok: t1b.ok,
    returnedToolCalls: t1b.body?.choices?.[0]?.message?.tool_calls || null,
    error: t1b.ok ? null : t1b.body,
  };

  // Test 1C: 二轮多轮工具回传（assistant.tool_calls + role:"tool" + tool_call_id）
  const assistantMsg = t1a.body?.choices?.[0]?.message || {
    role: 'assistant',
    content: '',
    tool_calls: [{ id: 'call_spy_001', type: 'function', function: { name: 'advance_battle', arguments: '{"rounds":3}' } }],
  };
  const t1c = await callBackendGenerate({
    chat_completion_source: 'custom',
    custom_url: endpoint + '/spy/v1',
    model: 'deepseek-flash',
    stream: false,
    max_tokens: 512,
    temperature: 0,
    messages: [
      { role: 'system', content: '你是修仙规划员' },
      { role: 'user', content: '请先调用 advance_battle' },
      assistantMsg,
      { role: 'tool', tool_call_id: assistantMsg.tool_calls?.[0]?.id || 'call_spy_001', content: JSON.stringify({ hpLoss: 21658, stopReason: '玩家重伤' }) },
    ],
    tools: sampleTools,
    tool_choice: 'auto',
    custom_include_body: 'thinking:\\n  type: disabled',
  });
  report.tests.t1c_turn2ToolResult = {
    status: t1c.status,
    ok: t1c.ok,
    replyContent: t1c.body?.choices?.[0]?.message?.content || null,
    error: t1c.ok ? null : t1c.body,
  };

  // Test 2: 若 ConnectionManagerRequestService.sendRequest 存在，测它能否按 profileId 调工具并传 custom 参数
  if (ctx.ConnectionManagerRequestService && typeof ctx.ConnectionManagerRequestService.sendRequest === 'function') {
    try {
      const fakeProfile = {
        id: 'remake-spy-profile',
        mode: 'cc',
        name: 'Remake Spy Profile',
        api: 'custom',
        'api-url': endpoint + '/spy/v1',
        model: 'deepseek-flash',
        'secret-id': 'spy-custom-1',
      };
      ctx.extensionSettings.connectionManager.profiles.push(fakeProfile);
      const res = await ctx.ConnectionManagerRequestService.sendRequest(
        'remake-spy-profile',
        [
          { role: 'system', content: '你是修仙规划员' },
          { role: 'user', content: '通过 ConnectionManagerRequestService 测试工具透传' },
        ],
        512,
        { stream: false, extractData: false, includePreset: false, includeInstruct: false },
        { tools: sampleTools, tool_choice: 'auto', custom_include_body: 'thinking:\\n  type: disabled' }
      );
      report.tests.t2_cmrsSendRequest = {
        ok: true,
        resultKeys: res && typeof res === 'object' ? Object.keys(res) : typeof res,
        returnedToolCalls: res?.choices?.[0]?.message?.tool_calls || res?.tool_calls || null,
        preview: JSON.stringify(res).slice(0, 400),
      };
    } catch (err) {
      report.tests.t2_cmrsSendRequest = { ok: false, error: String(err?.message || err) };
    }
  }

  // Test 3 (--live): 通过 TT 自己的 /api/backends/chat-completions/generate 走 chat_completion_source="deepseek" 直连真实 DeepSeek Flash（扩展零密钥！）
  if (cfg.live) {
    const t0 = Date.now();
    const live1 = await callBackendGenerate({
      chat_completion_source: 'deepseek',
      model: 'deepseek-flash',
      stream: false,
      max_tokens: 512,
      temperature: 0,
      messages: [
        { role: 'system', content: '你是测试规划员。用户让你试招时，先调用 advance_battle(rounds=3, battleType="死斗")；拿到战报后用一句话总结结果。' },
        { role: 'user', content: '我与厉无常硬碰三招试试深浅！' },
      ],
      tools: sampleTools,
      tool_choice: 'auto',
      custom_include_body: 'thinking:\\n  type: disabled',
    });
    const live1Msg = live1.body?.choices?.[0]?.message;
    let live2 = null;
    if (live1.ok && live1Msg?.tool_calls?.length) {
      live2 = await callBackendGenerate({
        chat_completion_source: 'deepseek',
        model: 'deepseek-flash',
        stream: false,
        max_tokens: 512,
        temperature: 0,
        messages: [
          { role: 'system', content: '你是测试规划员。用户让你试招时，先调用 advance_battle(rounds=3, battleType="死斗")；拿到战报后用一句话总结结果。' },
          { role: 'user', content: '我与厉无常硬碰三招试试深浅！' },
          live1Msg,
          { role: 'tool', tool_call_id: live1Msg.tool_calls[0].id, content: JSON.stringify({ roundsSettled: 2, stopReason: '玩家重伤', shenHpLoss: 21658, enemyHpPct: 74 }) },
        ],
        tools: sampleTools,
        tool_choice: 'auto',
        custom_include_body: 'thinking:\\n  type: disabled',
      });
    }
    report.tests.t3_liveDeepSeekDirect = {
      elapsedMs: Date.now() - t0,
      turn1: {
        ok: live1.ok,
        status: live1.status,
        toolCalls: live1Msg?.tool_calls || null,
        hasReasoningContent: Boolean(live1Msg?.reasoning_content),
        usage: live1.body?.usage || null,
        error: live1.ok ? null : live1.body,
      },
      turn2: live2 ? {
        ok: live2.ok,
        status: live2.status,
        content: live2.body?.choices?.[0]?.message?.content || null,
        hasReasoningContent: Boolean(live2.body?.choices?.[0]?.message?.reasoning_content),
        usage: live2.body?.usage || null,
        error: live2.ok ? null : live2.body,
      } : null,
    };
  }

  await postHost('report', report);
}

st.eventSource.once(st.event_types.APP_READY, () => {
  run().catch(e => postHost('fail', { message: String(e?.message || e), at: e?.stack?.split('\\n')[1] || '' }));
});
`
writeFileSync(join(extension, 'index.js'), probeJs, 'utf8')

const timeout = setTimeout(() => finished.reject(new Error('探测超时')), 150000)
const boot = setTimeout(() => { if (!started) finished.reject(new Error('TT 启动超时')) }, 90000)

try {
  pid = sh(
    '($p=Start-Process -FilePath $env:PROBE_EXE -WorkingDirectory $env:PROBE_DIR -WindowStyle Hidden -PassThru).Id',
    { PROBE_EXE: exe, PROBE_DIR: root, WEBVIEW2_USER_DATA_FOLDER: join(root, 'webview') }
  )
  console.log('Isolated TT PID:', pid)
  const report = await finished.promise
  console.log(JSON.stringify({ capturedUpstreamRequests: captured, extensionReport: report }, null, 2))
} catch (e) {
  console.error('FAIL:', e.message)
  process.exitCode = 1
} finally {
  clearTimeout(timeout)
  clearTimeout(boot)
  server.close()
  server.closeAllConnections()
  if (/^\d+$/.test(pid ?? '')) {
    try {
      sh('$p = Get-Process -Id ([int]$env:PROBE_PID) -ErrorAction SilentlyContinue; if($p -and $p.Path -eq $env:PROBE_EXE){ taskkill /PID $p.Id /T /F | Out-Null }', { PROBE_PID: pid, PROBE_EXE: exe })
    } catch {}
    await new Promise(r => setTimeout(r, 800))
  }
  const target = realpathSync(root)
  if (dirname(target) === realpathSync(tmpdir()) && /^cultivation-pt-[a-zA-Z0-9]{6}$/.test(basename(target))) {
    try { rmSync(target, { recursive: true, force: true, maxRetries: 10, retryDelay: 400 }) } catch {}
  }
}
