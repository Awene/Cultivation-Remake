// node prototype/vertical-slice/probe-isolation.mjs [--slow]
// TT 2.5.1 离线契约检查。仅临时便携实例、合成凭据、本机回环；不读取日常用户目录。
// 比对端点、模型与实际收到的凭据标签。收到取消确认前，上游不会提前返回。
import { execFileSync } from 'node:child_process'
import {
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  realpathSync,
  rmSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, basename, dirname } from 'node:path'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'

const install = process.env.TT_ROOT || 'D:/application/TauriTavern'
const slow = process.argv.includes('--slow')
function sh(command, env = {}) {
  return execFileSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', "$ErrorActionPreference='Stop';" + command],
    { env: { ...process.env, ...env, DEEPSEEK_API_KEY: '' }, encoding: 'utf8', timeout: 20000 },
  ).trim()
}
if (sh("if (Get-Process -Name tauritavern -ErrorAction SilentlyContinue) { 'busy' }"))
  throw Error('请先退出日常 TT')
const root = mkdtempSync(join(tmpdir(), 'cultivation-isolation-'))
const exe = join(root, 'tauritavern.exe')
const profile = join(root, 'data/default-user')
const extension = join(profile, 'extensions/remake-isolation')
const token = '/' + randomUUID()
const keys = ['A', 'B'].map((label) => ({
  id: 'fixture-' + label,
  label,
  active: label === 'A',
  value: randomUUID(),
}))
const rows = [],
  servers = [],
  timers = []
const result = Promise.withResolvers()
let pid, timeout

function handler(site) {
  return async (req, res) => {
    if (!req.url.startsWith(token + '/')) return res.writeHead(404).end()
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Headers', '*')
    res.setHeader('Access-Control-Allow-Private-Network', 'true')
    if (req.method === 'OPTIONS') return res.writeHead(204).end()
    const json = (data) => {
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify(data))
    }
    try {
      const parts = []
      for await (const buf of req) parts.push(buf)
      const body = JSON.parse(Buffer.concat(parts).toString() || '{}')
      const path = req.url.slice(token.length)
      if (path === '/report') {
        json({})
        result.resolve(body)
        return
      }
      if (path === '/started') return json(rows.some((r) => r.test === body.test))
      if (path === '/v1/models') {
        rows.push({
          test: 'status',
          site,
          auth: keys.find((k) => req.headers.authorization === 'Bearer ' + k.value)?.label ?? 'other',
        })
        return json({ data: [{ id: 'model-' + site }] })
      }
      if (path !== '/v1/chat/completions') return res.writeHead(404).end()
      const test = body.messages.find((m) => m.role === 'user')?.content
      const auth = keys.find((k) => req.headers.authorization === 'Bearer ' + k.value)?.label ?? 'other'
      const row = {
        test,
        site,
        auth,
        model: body.model,
        tools: body.tools?.length,
        choice: body.tool_choice,
        thinking: body.thinking?.type,
        reasoning: body.reasoning,
        stream: body.stream,
      }
      rows.push(row)
      const start = Date.now()
      res.once('close', () => {
        row.closedMs = Date.now() - start
        row.early = !res.writableFinished
      })
      if (test === 'sse') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream' })
        function part(delta, finish_reason = null) {
          res.write(
            'data: ' +
              JSON.stringify({
                id: 'fake',
                object: 'chat.completion.chunk',
                model: body.model,
                choices: [{ index: 0, delta, finish_reason }],
              }) +
              '\n\n',
          )
        }
        part({
          role: 'assistant',
          tool_calls: [
            { index: 0, id: 'call_x', type: 'function', function: { name: 'check', arguments: '{"x":' } },
          ],
        })
        await sleep(60)
        part({ tool_calls: [{ index: 0, function: { arguments: '3}' } }] })
        part({}, 'tool_calls')
        return res.end('data: [DONE]\n\n')
      }
      if (test.startsWith('strict') && body.thinking) {
        res.statusCode = 400
        return json({ error: { message: 'fixture: unsupported thinking' } })
      }
      const delay = test.startsWith('abort') ? 3200 : test === 'sibling' ? 750 : test === 'slow' ? 65000 : 80
      timers.push(
        setTimeout(() => {
          if (res.destroyed) return
          json({
            id: 'mock',
            object: 'chat.completion',
            model: body.model,
            choices: [
              {
                index: 0,
                finish_reason: 'tool_calls',
                message: {
                  role: 'assistant',
                  content: null,
                  tool_calls: [
                    { id: 'call_x', type: 'function', function: { name: 'check', arguments: '{"x":3}' } },
                  ],
                },
              },
            ],
          })
        }, delay),
      )
    } catch (e) {
      res.destroy()
      result.reject(e)
    }
  }
}

// 序列化到隔离 WebView，仅注入回环地址和开关。
async function probe(st, settings, urls, slow) {
  const host = async (path, data) =>
    (await fetch(urls.A + path, { method: 'POST', credentials: 'omit', body: JSON.stringify(data) })).json()
  try {
    const ctx = SillyTavern.getContext()
    const cm = ctx.extensionSettings.connectionManager
    const service = ctx.ConnectionManagerRequestService
    const api = (route, body, signal) =>
      fetch('/api/backends/chat-completions/' + route, {
        method: 'POST',
        headers: st.getRequestHeaders(),
        body: JSON.stringify(body),
        signal,
      })
    const out = { status: {}, tests: {} }
    for (const id of ['A', 'B']) {
      const url = urls[id] + '/v1'
      const s = await api('status', { chat_completion_source: 'custom', custom_url: url })
      out.status[id] = s.status
      if (!s.ok) throw Error('status ' + s.status)
      cm.profiles.push({
        id,
        name: 'fixture ' + id,
        mode: 'cc',
        api: 'custom',
        'api-url': url,
        model: 'model-' + id,
        'secret-id': 'fixture-' + id,
      })
    }
    out.status.explicitB = (
      await api('status', { chat_completion_source: 'custom', custom_url: urls.B + '/v1', secret_id: 'fixture-B' })
    ).status
    cm.selectedProfile = 'A'
    cm.selectedItem = { kind: 'profile', id: 'A' }
    Object.assign(settings, {
      chat_completion_source: 'custom',
      custom_url: urls.A + '/v1',
      custom_model: 'model-A',
    })
    for (const [id, key] of [
      ['missing', undefined],
      ['invalid', 'fixture-removed'],
    ]) {
      cm.profiles.push({ ...cm.profiles.find((p) => p.id === 'B'), id, name: 'fixture ' + id, 'secret-id': key })
    }
    const snapshot = () => [
      settings.chat_completion_source,
      settings.custom_url,
      settings.custom_model,
      cm.selectedProfile,
      cm.selectedItem?.id,
    ]
    cm.profiles.push({
      ...cm.profiles.find((p) => p.id === 'A'),
      id: 'flash',
      name: 'flash',
      model: 'deepseek-flash',
    })
    const initial = snapshot()
    const unchanged = () => JSON.stringify(snapshot()) === JSON.stringify(initial)
    const tools = [
      {
        type: 'function',
        function: {
          name: 'check',
          description: 'fixture',
          parameters: { type: 'object', properties: { x: { type: 'integer' } } },
        },
      },
    ]
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
    async function test(name, id, cmrs = true, include = 'thinking:\n  type: disabled') {
      const controller = new AbortController()
      const signal = controller.signal
      const t = Date.now()
      const stream = name === 'sse'
      const args = { tools, tool_choice: 'auto', custom_include_body: include }
      if (name.endsWith('NoReason')) args.include_reasoning = false
      if (name.endsWith('Top')) args.thinking = { type: 'disabled' }
      if (name === 'rawExplicit') args.secret_id = 'fixture-B'
      const messages = [{ role: 'user', content: name }]
      const record = (out.tests[name] = {})
      async function send() {
        if (cmrs)
          return await service.sendRequest(
            id,
            messages,
            2400,
            { stream, signal, extractData: false, includePreset: false, includeInstruct: false },
            args,
          )
        const source = name.startsWith('ds') ? 'deepseek' : name.startsWith('oa') ? 'openai' : 'custom'
        const route =
          source === 'custom'
            ? { custom_url: urls[id] + '/v1', model: 'model-' + id }
            : { reverse_proxy: urls[id] + '/v1', model: 'deepseek-flash' }
        const r = await api(
          'generate',
          { chat_completion_source: source, ...route, messages, stream, max_tokens: 2400, ...args },
          signal,
        )
        record.status = r.status
        if (stream) {
          const text = await r.text()
          const data = text
            .split(/\r?\n/)
            .filter((l) => l.startsWith('data:') && !l.includes('[DONE]'))
            .map((l) => JSON.parse(l.slice(5)).choices[0])
          record.parts = data.length
          record.tool = data.map((c) => c.delta.tool_calls?.[0]?.function.arguments || '').join('')
          record.finish = data.at(-1)?.finish_reason
          record.done = text.includes('[DONE]')
          return
        }
        return r.json()
      }
      if (name === 'preAborted') controller.abort()
      const pending = send()
        .then(
          (r) => {
            record.tool ??= r?.choices?.[0]?.message?.tool_calls?.[0]?.function?.name ?? null
            record.errorBody = !!r?.error
            if (name.startsWith('strict')) record.finish = r?.choices?.[0]?.finish_reason
            if (name.startsWith('strict') || !record.tool) record.shape = Object.keys(r ?? {}).slice(0, 10)
          },
          (e) => {
            record.error = [e.name, e.cause?.name, e.cause?.cause?.name].filter(Boolean)
          },
        )
        .finally(() => (record.ms = Date.now() - t))
      if (name.startsWith('abort')) {
        for (let i = 0; i < 50; i++) {
          if (await host('/started', { test: name })) {
            record.seen = true
            break
          }
          await wait(30)
        }
        await wait(180)
        record.abortAt = Date.now() - t
        controller.abort()
      }
      await pending
      record.unchanged = unchanged()
    }
    await test('baseline', 'A')
    await test('soloB', 'B')
    await Promise.all([test('parallelA', 'A'), test('parallelB', 'B')])
    for (let i = 0; i < 5; i++) await Promise.all([test('A' + i, 'A'), test('B' + i, 'B')])
    await test('rawB', 'B', false)
    await test('rawExplicit', 'B', false)
    await test('flashTop', 'flash', true, '')
    await test('flashNoReason', 'flash', true, '')
    await test('flashYaml', 'flash')
    for (const tag of ['ds', 'oa']) {
      await test(tag + 'Top', 'A', false, '')
      await test(tag + 'NoReason', 'A', false, '')
      await test(tag + 'Yaml', 'A', false)
    }
    await test('reasoning', 'A', true, 'reasoning:\n  enabled: false')
    await test('strict', 'A', false)
    await test('strictService', 'A')
    await test('missing', 'missing')
    await test('invalid', 'invalid')
    await test('sse', 'A', false)
    await test('preAborted', 'A')
    await Promise.all([test('abortService', 'A'), test('abortFetch', 'A', false), test('sibling', 'B')])
    await wait(3500)
    await test('post', 'A')
    if (slow) await test('slow', 'A')
    await host('/report', out)
  } catch (e) {
    await host('/report', { failed: e.message, frame: e.stack?.split('\n')[1] })
  }
}

// 只断言拟采用的正向契约。漏传 ID、直接 fetch 等反例单独列出，便于升级后复核。
function checkContracts(report, active) {
  if (report.failed) throw Error(report.failed)
  const tests = report.tests
  const row = (name) => rows.find((r) => r.test === name)
  const checks = {}
  const cases = [
    'baseline',
    'soloB',
    'parallelA',
    'parallelB',
    ...Array.from({ length: 5 }, (_, i) => ['A' + i, 'B' + i]).flat(),
  ]
  checks.profileRouting = cases.every((name) => {
    const site = name === 'soloB' || name === 'parallelB' || name.startsWith('B') ? 'B' : 'A'
    const r = row(name)
    return r?.site === site && r.auth === site && r.model === 'model-' + site && tests[name]?.tool === 'check'
  })
  checks.mainUntouched =
    active.length === 1 && active[0] === 'fixture-A' && Object.values(tests).every((t) => t.unchanged)
  checks.invalidIdRejected = !row('invalid') && !!tests.invalid.error
  checks.explicitId =
    rows.filter((r) => r.test === 'status' && r.site === 'B').at(-1)?.auth === 'B' &&
    row('rawExplicit')?.auth === 'B'
  checks.cancel =
    ['abortService', 'abortFetch'].every(
      (name) => tests[name].seen && tests[name].error?.includes('AbortError') && row(name)?.early,
    ) &&
    !row('preAborted') &&
    tests.preAborted.error?.includes('AbortError') &&
    tests.sibling.tool === 'check' &&
    tests.post.tool === 'check'
  checks.sse = tests.sse.tool === '{"x":3}' && tests.sse.finish === 'tool_calls' && tests.sse.done
  checks.thinking = ['flashNoReason', 'dsNoReason', 'flashYaml', 'dsYaml', 'oaYaml'].every(
    (name) =>
      row(name)?.thinking === 'disabled' &&
      row(name).tools === 1 &&
      row(name).choice === 'auto' &&
      tests[name].tool === 'check',
  )
  checks.strictRejected = !!tests.strictService.error
  if (slow) checks.slow = tests.slow?.tool === 'check' && row('slow')?.closedMs >= 64000
  console.log(
    JSON.stringify({
      checks,
      unsafeFallbacks: rows.filter((r) => r.site === 'B' && r.auth === 'A').map((r) => r.test),
    }),
  )
  if (Object.values(checks).includes(false)) process.exitCode = 1
}

try {
  copyFileSync(join(install, 'tauritavern.exe'), exe)
  for (const dir of ['default', 'frontend-templates'])
    cpSync(join(install, dir), join(root, dir), { recursive: true })
  const defaultsFile = join(root, 'default/content/settings.json')
  const defaults = JSON.parse(readFileSync(defaultsFile, 'utf8'))
  defaults.firstRun = false
  writeFileSync(defaultsFile, JSON.stringify(defaults))
  writeFileSync(join(root, 'portable.flag'), '')
  mkdirSync(extension, { recursive: true })
  writeFileSync(join(profile, 'secrets.json'), JSON.stringify({ api_key_custom: keys }))
  writeFileSync(
    join(extension, 'manifest.json'),
    JSON.stringify({
      display_name: 'Isolation fixture',
      loading_order: 1000,
      js: 'index.js',
      requires: [],
      optional: [],
      author: 'Awene',
      version: '0.0.1',
    }),
  )
  const urls = {}
  for (const site of ['A', 'B']) {
    const server = createServer(handler(site))
    servers.push(server)
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    urls[site] = 'http://127.0.0.1:' + server.address().port + token
  }
  console.log(
    '临时可信端点（仅本轮测试）',
    Object.values(urls).map((url) => new URL(url).origin),
  )
  writeFileSync(
    join(extension, 'index.js'),
    [
      "import * as st from '/script.js'",
      "import { oai_settings } from '/scripts/openai.js'",
      probe.toString(),
      'st.eventSource.once(st.event_types.APP_READY,()=>probe(st,oai_settings,' +
        JSON.stringify(urls) +
        ',' +
        slow +
        '))',
    ].join('\n'),
  )
  pid = sh(
    '($p=Start-Process -FilePath $env:PROBE_EXE -WorkingDirectory $env:PROBE_DIR -WindowStyle Hidden -PassThru).Id',
    { PROBE_EXE: exe, PROBE_DIR: root, WEBVIEW2_USER_DATA_FOLDER: join(root, 'webview') },
  )
  timeout = setTimeout(() => result.reject(Error('TT probe timeout')), slow ? 200000 : 130000)
  const report = await result.promise
  const current = JSON.parse(readFileSync(join(profile, 'secrets.json'), 'utf8')).api_key_custom
  const active = current.filter((k) => k.active).map((k) => k.id)
  console.log(JSON.stringify({ active, rows, report }))
  checkContracts(report, active)
} finally {
  clearTimeout(timeout)
  for (const timer of timers) clearTimeout(timer)
  for (const server of servers) {
    server.close()
    server.closeAllConnections()
  }
  if (/^\d+$/.test(pid ?? '')) {
    sh(
      '$p=Get-Process -Id ([int]$env:PROBE_PID) -ErrorAction SilentlyContinue; if($p -and $p.Path -eq $env:PROBE_EXE){ Stop-Process -Id $p.Id -Force }',
      { PROBE_PID: pid, PROBE_EXE: exe },
    )
    await sleep(1000)
  }
  const target = realpathSync(root)
  if (
    dirname(target) === realpathSync(tmpdir()) &&
    /^cultivation-isolation-[a-zA-Z0-9]{6}$/.test(basename(target))
  ) {
    rmSync(target, { recursive: true, force: true, maxRetries: 10, retryDelay: 400 })
  }
}
