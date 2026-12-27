// TT 2.5.1 全自动 5 模块垂直切片端到端试跑脚本
// 用法：
//   node prototype/vertical-slice/host.mjs                # 离线模拟模式（零 API 费，验证 TT 2.5.1 原生双 Agent + 真实 5 模块闭环 + JSONL 落盘）
//   node prototype/vertical-slice/host.mjs --live         # 真实双模型实测（DeepSeek Flash 规划/结算 + OpenRouter Gemini 4 Hydrogen 流式正文）
//   node prototype/vertical-slice/host.mjs --live --view  # 跑完后保持 TT 界面打开（可截图或手动查看战报卡与 Agent 时间线）
//   node prototype/vertical-slice/host.mjs --live --keep  # 保留临时便携目录供检查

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
import { readStory } from '../p0/turn.mjs'
import {
  SLICE_SCENE,
  TT_PLANNER_TOOLS,
  TT_SETTLEMENT_TOOLS,
  PLANNER_SYSTEM_PROMPT,
  SETTLEMENT_SYSTEM_PROMPT,
  createVerticalSliceEngine
} from './slice-engine.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const live = process.argv.includes('--live')
const showAgent = !process.argv.includes('--hide-agent')
const inspect = process.argv.includes('--view')
const keep = process.argv.includes('--keep')
const reportArg = process.argv.find(x => x.startsWith('--report='))?.slice(9) || ''
const install = process.env.TT_ROOT || 'D:/application/TauriTavern'
const model = defaultModel

const sh = (command, env = {}) => execFileSync(
  'powershell.exe',
  ['-NoProfile', '-NonInteractive', '-Command', "$ErrorActionPreference='Stop';" + command],
  { env: { ...process.env, ...env, DEEPSEEK_API_KEY: '' }, encoding: 'utf8', timeout: 20000 }
).trim()

if (sh("if (Get-Process -Name tauritavern -ErrorAction SilentlyContinue) { 'busy' }")) {
  throw new Error('请先从系统托盘退出日常运行的 TT，再启动隔离垂直切片试跑')
}

const dsKey = live ? deepseekKey() : null
const orKey = live ? routerKey() : null

const engine = createVerticalSliceEngine()
const root = mkdtempSync(join(tmpdir(), 'cultivation-vs-'))
const exe = join(root, 'tauritavern.exe')
const profile = join(root, 'data/default-user')
const extension = join(profile, 'extensions/remake-slice')

console.log('TT Vertical Slice:', root, live ? 'LIVE (DS Flash + Gemini 4H)' : 'MOCK (Offline)')
copyFileSync(join(install, 'tauritavern.exe'), exe)
cpSync(join(install, 'default'), join(root, 'default'), { recursive: true })
cpSync(join(install, 'frontend-templates'), join(root, 'frontend-templates'), { recursive: true })

const defaultsFile = join(root, 'default/content/settings.json')
const defaults = JSON.parse(readFileSync(defaultsFile, 'utf8'))
defaults.firstRun = false
writeFileSync(defaultsFile, JSON.stringify(defaults))
writeFileSync(join(root, 'portable.flag'), '')

mkdirSync(extension, { recursive: true })
mkdirSync(join(profile, 'OpenAI Settings'), { recursive: true })
writeFileSync(join(profile, 'OpenAI Settings', presetName + '.json'), JSON.stringify(prepareMeow()))
writeFileSync(join(extension, 'manifest.json'), JSON.stringify({
  display_name: 'Remake Vertical Slice',
  loading_order: 1000,
  js: 'index.js',
  requires: [],
  optional: [],
  author: 'Awene',
  version: '0.1.0'
}))

const token = '/' + randomUUID()
const lifetime = new AbortController()
const { signal } = lifetime
const finished = Promise.withResolvers()

let pid
let started = false
let generated = false
let storyRaw = ''
let dsCalls = 0
let dsUsage = { prompt: 0, cacheHit: 0, completion: 0 }
let geminiMs = 0
let tStart = Date.now()
const stageLogs = []

// 离线 Mock DeepSeek 驱动（让离线回归也能完整走过 TT 2.5.1 原生双 Agent + 真实 5 模块工具链！）
function mockDeepSeekResponse(data) {
  const tools = data.tools || []
  const names = tools.map(t => t.function.name)
  const called = data.messages.flatMap(m => m.tool_calls || []).map(c => c.function.name)
  const isPlan = names.some(n => n.includes('advance_battle'))

  let fnName, fnArgs
  if (isPlan) {
    const battleTool = names.find(n => n.includes('advance_battle'))
    const handoffTool = names.find(n => n.includes('submit_plan_handoff'))
    if (!called.includes(battleTool)) {
      fnName = battleTool
      fnArgs = { rounds: 3, battleType: '死斗', allyJoin: false }
    } else if (!called.includes(handoffTool)) {
      fnName = handoffTool
      fnArgs = {
        scene: { nodeId: 'loc_fj_04_001', specificPlace: '剑麓外山雪谷', timeAnchor: SLICE_SCENE.timeText, timeAdvance: '数息', presentNpcIds: ['npc_fj_04_002', 'npc_enemy_li'] },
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
          { order: 1, summary: '沈青舟迎上厉无常并放出灵兽乘风，厉无常放出剑匣傀儡藏雪迎敌。', panelId: '', newFacts: ['双方亮出灵兽与傀儡'], observableBy: ['player', 'npc_fj_04_002', 'npc_enemy_li'] },
          { order: 2, summary: '两息硬碰中双方主攻皆落空，乘风抓裂厉无常下装致其流血，藏雪两度重创沈青舟致其重伤停手并喂丹救主。', panelId: '1', newFacts: ['沈青舟重伤', '厉无常流血服丹'], observableBy: ['player', 'npc_fj_04_002', 'npc_enemy_li'] },
          { order: 3, summary: '韩映雪始终未拔剑，见状微沉神色上前半步替沈青舟挡风口，厉无常稳住藏雪与二人对峙。', panelId: '', newFacts: ['战斗暂停对峙'], observableBy: ['player', 'npc_fj_04_002', 'npc_enemy_li'] }
        ],
        factsLocked: ['沈青舟重伤停手', '厉无常存活对峙', '韩映雪未出手参战'],
        visibilityGuards: ['沈青舟不知厉无常尚有未出手功法底牌'],
        writingFuel: {
          sensory: ['雪谷碎雪横卷', '青石阶结冰打滑', '傀儡剑匣金属冷响'],
          subtextCues: ['韩映雪停住敲剑穗的指节往前迈半步', '厉无常压住发颤裤腿保持警戒'],
          pacing: '骤然交锋 → 两息急转重伤 → 停手紧绷对峙',
          doNotInvent: ['不新增其他宗门路人', '不虚构未发生的斩杀或缴获']
        },
        profilesToGenerate: [{ id: 'npc_enemy_li', fields: ['appearance', 'clothing', 'personality', 'background'] }],
        stopAt: '停在沈青舟勉力稳住身形、韩映雪迈前半步挡风口、厉无常阴冷蓄势等待玩家决定退或联手的瞬间。'
      }
    } else {
      fnName = 'workspace_finish'
      fnArgs = { reason: 'plan_completed' }
    }
  } else {
    const settleTool = names.find(n => n.includes('submit_settlement'))
    if (!called.includes(settleTool)) {
      fnName = settleTool
      fnArgs = {
        verdict: 'OK',
        npcUpdates: [{ name: '韩映雪', affinityDelta: 3, fields: { 关系: '雪谷压阵护持的飞雪剑脉脉主' } }],
        memoryOps: {
          addEvents: [{
            type: '仇怨', importance: '高', status: 'active',
            participants: ['player', 'npc_fj_04_002', 'npc_enemy_li'],
            knownBy: ['player', 'npc_fj_04_002', 'npc_enemy_li'],
            summary: '剑麓雪谷遭遇千形宗元婴执事厉无常伏击，沈青舟独战两息重伤停手，韩映雪压阵未拔剑。',
            keywords: ['剑麓雪谷', '厉无常', '千形宗', '藏雪']
          }],
          updateEvents: []
        }
      }
    } else {
      fnName = 'workspace_finish'
      fnArgs = { reason: 'settlement_completed' }
    }
  }

  return {
    id: 'mock_ds_' + dsCalls,
    model: 'deepseek-flash',
    object: 'chat.completion',
    created: Math.floor(Date.now() / 1000),
    choices: [{
      index: 0,
      finish_reason: 'tool_calls',
      message: {
        role: 'assistant',
        content: null,
        tool_calls: [{ id: 'tc_' + dsCalls, type: 'function', function: { name: fnName, arguments: JSON.stringify(fnArgs) } }]
      }
    }]
  }
}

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
    const data = JSON.parse(Buffer.concat(parts).toString() || '{}')

    if (route === 'log') {
      stageLogs.push(data)
      console.log('log:', JSON.stringify(data))
      if (data.ui && showAgent && (!data.ui.running || !data.ui.visible)) {
        throw new Error('TT 原生实时进度条未显示')
      }
      return json({})
    }
    if (route === 'fail') throw new Error(`${data.message} @ ${data.at}`)

    if (route === 'init' && !started) {
      started = true
      return json({
        scene: SLICE_SCENE,
        preset: presetName,
        model,
        showAgent,
        plannerTools: TT_PLANNER_TOOLS,
        settlementTools: TT_SETTLEMENT_TOOLS,
        plannerSystemPrompt: PLANNER_SYSTEM_PROMPT,
        settlementSystemPrompt: SETTLEMENT_SYSTEM_PROMPT,
        planningUserMessage: engine.getPlanningUserMessage()
      })
    }

    if (route === 'ds/v1/models') return json({ data: [{ id: 'deepseek-flash' }] })
    if (route === 'v1/models') return json({ data: [{ id: model }] })

    if (route === 'ds/v1/chat/completions') {
      dsCalls++
      const names = (data.tools || []).map(t => t.function.name)
      console.log(`DS#${dsCalls}`, data.model, 'tools:', names.length, 'msgs:', data.messages?.length)
      if (data.model !== 'deepseek-flash' || data.stream || dsCalls > 16 || !names.includes('workspace_finish')) {
        throw new Error('非预期的 TT Agent DeepSeek 请求')
      }
      if (!live) return json(mockDeepSeekResponse(data))

      const maxTokens = names.some(n => n.includes('submit_plan_handoff')) ? 2400 : 1400
      const resp = await fetch('https://api.deepseek.com/chat/completions', {
        method: 'POST',
        redirect: 'error',
        headers: { Authorization: 'Bearer ' + dsKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'deepseek-flash',
          messages: data.messages,
          tools: data.tools,
          temperature: 0,
          max_tokens: maxTokens,
          thinking: { type: 'disabled' }
        }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(60000)])
      })
      if (!resp.ok) throw new Error(`DeepSeek HTTP ${resp.status}: ${(await resp.text()).slice(0, 300)}`)
      const reply = await resp.json()
      const u = reply.usage || {}
      dsUsage.prompt += u.prompt_tokens || 0
      dsUsage.cacheHit += u.prompt_cache_hit_tokens || 0
      dsUsage.completion += u.completion_tokens || 0
      console.log('  -> DS calls:', reply.choices?.[0]?.message?.tool_calls?.map(c => c.function.name), 'tok:', u.total_tokens)
      return json(reply)
    }

    if (route.startsWith('tool/shared/')) {
      const toolName = route.slice('tool/shared/'.length)
      return json(engine.execPlannerTool(toolName, data.args))
    }
    if (route.startsWith('tool/plan/')) {
      const toolName = route.slice('tool/plan/'.length)
      return json(engine.execPlannerTool(toolName, data.args))
    }
    if (route.startsWith('tool/settle/')) {
      const toolName = route.slice('tool/settle/'.length)
      return json(engine.execSettlementTool(toolName, data.args))
    }
    if (route === 'plan-brief') {
      return json({ brief: engine.getCompiledBriefForGemini() })
    }
    if (route === 'settle-prompt') {
      return json({ userContent: engine.getSettlementUserMessage(data.rawStory) })
    }
    if (route === 'commit-package') {
      return json(engine.getCommitPackage())
    }

    if (route === 'v1/chat/completions' && !generated) {
      generated = true
      const streamStart = Date.now()
      const { messages } = data
      const rawText = JSON.stringify(messages)
      checkMeow(messages)
      console.log('TT Gemini payload:', data.model, 'msgs:', messages.length, 'stream:', data.stream, 'tools:', data.tools?.length ?? 0, 'chars:', rawText.length)
      if (!data.stream || data.model !== model || data.tools != null || data.tool_choice != null ||
          !rawText.includes('本轮创作简报') ||
          messages.some(m => !['system', 'assistant', 'user'].includes(m.role) || m.tool_calls || m.function_call) ||
          rawText.length > 50000) {
        throw new Error('Gemini 请求负载安检不通过（含工具残留或结构异常）')
      }

      const stop = new AbortController()
      res.on('close', () => { if (!res.writableEnded) stop.abort() })
      res.setHeader('Content-Type', 'text/event-stream')
      res.setHeader('Cache-Control', 'no-cache')

      if (!live) {
        const mockStory = [
          '雪谷寒风骤紧，碎雪横扑青石阶。沈青舟低喝一声迎上，袖中清风一卷，灵兽乘风振翅掠出。',
          '<character_profile id="npc_enemy_li"><appearance>约四十出头，颧骨瘦削高耸，左颊斜贯暗红灼疤。</appearance><clothing>绿绮鹿纹短衫配银汉藤纹裤</clothing><personality>阴冷狠辣，善驱傀儡打消耗</personality><background>千形宗派往辰州东线的元婴机关执事</background></character_profile>',
          '对面厉无常扯落黑布放出剑匣傀儡藏雪。两息硬碰，双方主攻皆落空；乘风利爪撕裂厉无常下装血洒雪地，藏雪却贴地两度重创沈青舟足踝与膝侧并弹出灵丹送入厉无常口中。沈青舟靴底滑出半尺，气息骤然萎靡。',
          '<panel id="1"/>',
          '韩映雪始终未拔剑，按在旧剑穗上的指节停了一顿，神色微沉，悄然向前迈出半步替沈青舟挡住风口。雪谷对面，厉无常捂着渗血裤腿稳住蓄势的藏雪，冷冷盯住二人。'
        ].join('\n')
        storyRaw = mockStory
        for (const chunk of [mockStory.slice(0, 80), mockStory.slice(80, 220), mockStory.slice(220), '\n<story_end/>']) {
          res.write('data: ' + JSON.stringify({ model, choices: [{ index: 0, delta: { content: chunk }, finish_reason: null }] }) + '\n\n')
        }
        geminiMs = Date.now() - streamStart
        res.end('data: {"choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n')
        return
      }

      const upstream = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        redirect: 'error',
        headers: { Authorization: 'Bearer ' + orKey, 'Content-Type': 'application/json' },
        signal: AbortSignal.any([signal, stop.signal, AbortSignal.timeout(150000)]),
        body: JSON.stringify({
          model,
          messages,
          stream: true,
          max_tokens: 4096,
          reasoning: { effort: 'low', exclude: true }
        })
      })
      if (!upstream.ok) throw new Error(`OpenRouter HTTP ${upstream.status}: ${(await upstream.text()).slice(0, 300)}`)

      let transcript = ''
      const decoder = new TextDecoder()
      for await (const chunk of upstream.body) {
        transcript += decoder.decode(chunk, { stream: true })
        res.write(chunk)
      }
      let reason = ''
      let acc = ''
      for (const line of transcript.split(/\r?\n/)) {
        if (!line.startsWith('data:') || line.includes('[DONE]')) continue
        const ev = JSON.parse(line.slice(5))
        if (ev.error) throw new Error('OpenRouter stream error: ' + JSON.stringify(ev.error))
        const ch = ev.choices?.[0]
        acc += ch?.delta?.content ?? ''
        if (ch?.finish_reason) reason = ch.finish_reason
      }
      geminiMs = Date.now() - streamStart
      if (reason !== 'stop') throw new Error('Gemini 流式未正常结束: ' + reason)
      storyRaw = readStory(acc)
      console.log(`Gemini 4H done in ${geminiMs}ms (${storyRaw.length} chars)`)
      res.end()
      return
    }

    if (route === 'done') {
      json({})
      finished.resolve(data)
      return
    }

    throw new Error('未知或乱序路由: ' + route)
  } catch (e) {
    if (!res.headersSent) res.writeHead(500)
    res.end(String(e?.message || e))
    finished.reject(e)
  }
})

server.listen(0, '127.0.0.1')
await once(server, 'listening')
const endpoint = `http://127.0.0.1:${server.address().port}${token}`
console.log('Temporary test endpoint:', new URL(endpoint).origin)

const turnSrc = readFileSync(resolve(__dirname, '../p0/turn.mjs'), 'utf8')
const probeSrc = readFileSync(resolve(__dirname, 'slice-probe.js'), 'utf8')
const nativeSrc = readFileSync(resolve(__dirname, 'slice-native.js'), 'utf8')
writeFileSync(join(extension, 'slice-native.js'), nativeSrc)
writeFileSync(join(extension, 'index.js'), turnSrc + '\n' + probeSrc.replace('__PROBE_URL__', endpoint))

const timeout = setTimeout(() => finished.reject(new Error('TT 垂直切片超时')), 360000)
const boot = setTimeout(() => { if (!started) finished.reject(new Error('TT 启动超时')) }, 110000)

try {
  pid = sh(
    '($p=Start-Process -FilePath $env:PROBE_EXE -WorkingDirectory $env:PROBE_DIR -WindowStyle Hidden -PassThru).Id',
    { PROBE_EXE: exe, PROBE_DIR: root, WEBVIEW2_USER_DATA_FOLDER: join(root, 'webview') }
  )
  console.log('Isolated TT PID:', pid)
  const doneInfo = await finished.promise
  const snap = engine.getSnapshotSummary()
  const commitPkg = engine.getCommitPackage()

  // 磁盘 JSONL 回读强核验！
  const chatsDir = join(profile, 'chats')
  const jsonlFiles = readdirSync(chatsDir, { recursive: true }).filter(f => f.endsWith('.jsonl'))
  let matchedRow = null
  for (const f of jsonlFiles) {
    const rows = readFileSync(join(chatsDir, f), 'utf8').trim().split(/\r?\n/).map(x => JSON.parse(x))
    const msgRows = rows.filter(r => 'mes' in r)
    const last = msgRows.at(-1)
    if (msgRows.length === 3 && last?.mes === commitPkg.cleanProse) {
      matchedRow = last
      break
    }
  }
  if (!matchedRow) throw new Error('磁盘 JSONL 未找到与净化正文一致的第 3 楼记录')
  const savedVar = matchedRow.variables?.[doneInfo.swipe]
  if (!savedVar?.stat_data) throw new Error('磁盘 JSONL 缺失 variables[swipe].stat_data')
  if (savedVar.stat_data.人物?.沈青舟?.资源池?.气血损失 !== snap.shenHpLossExpected) {
    throw new Error(`硬数值气血损失不一致：期望 ${snap.shenHpLossExpected}，磁盘 ${savedVar.stat_data.人物?.沈青舟?.资源池?.气血损失}`)
  }
  if (savedVar.stat_data.地点?.节点 !== 'loc_fj_04_001') {
    throw new Error('磁盘地点节点 ID 不一致: ' + savedVar.stat_data.地点?.节点)
  }
  if (matchedRow.mes.includes('<story_end/>') || matchedRow.mes.includes('<character_profile')) {
    throw new Error('磁盘正文仍残留内部标签')
  }

  const report = {
    mode: live ? 'LIVE' : 'MOCK',
    totalElapsedMs: Date.now() - tStart,
    geminiMs,
    dsCalls,
    dsUsage: {
      ...dsUsage,
      cacheHitRate: dsUsage.prompt ? `${((dsUsage.cacheHit / dsUsage.prompt) * 100).toFixed(1)}%` : '0%'
    },
    doneInfo,
    briefTokens: snap.briefTokens,
    styleWarnings: snap.styleWarnings,
    securityLog: snap.securityLog,
    battleSummary: commitPkg.panels?.['1']?.summary,
    savedStatData: savedVar.stat_data,
    savedMemoryDelta: savedVar.remake_meta?.memoryDelta,
    extractedProfiles: commitPkg.extractedProfiles,
    cleanProse: matchedRow.mes,
    hasPanelPlaceholder: matchedRow.mes.includes('<panel id="1"/>'),
    stageLogs
  }

  if (reportArg) {
    mkdirSync(dirname(resolve(reportArg)), { recursive: true })
    writeFileSync(resolve(reportArg), JSON.stringify(report, null, 2), 'utf8')
    console.log('Report written to:', resolve(reportArg))
  }

  console.log('PASS: TT 2.5.1 5-Module Vertical Slice + JSONL Readback Verified!')
  console.log(JSON.stringify({
    mode: report.mode,
    totalElapsedMs: report.totalElapsedMs,
    geminiMs: report.geminiMs,
    dsCalls: report.dsCalls,
    dsUsage: report.dsUsage,
    runCount: doneInfo.runCount,
    verdict: doneInfo.verdict,
    panelRendered: doneInfo.panelRendered,
    hasPanelPlaceholder: report.hasPanelPlaceholder,
    proseChars: report.cleanProse.length,
    shenHpLoss: report.savedStatData.人物.沈青舟.资源池.气血损失,
    hanAffinity: report.savedStatData.人物.韩映雪.npc信息.好感度,
    liAppearance: report.savedStatData.人物.厉无常.npc信息.外貌,
    addedEvents: report.savedMemoryDelta?.newEvents?.length ?? 0,
    styleWarnings: report.styleWarnings
  }, null, 2))
} catch (e) {
  console.error('FAIL:', e.message)
  process.exitCode = 1
} finally {
  clearTimeout(timeout)
  clearTimeout(boot)
  if (inspect) {
    console.log('Waiting for UI inspection in:', root)
    const deadline = Date.now() + 240000
    while (Date.now() < deadline && !existsSync(join(root, 'close-probe'))) {
      await new Promise(done => setTimeout(done, 500))
    }
  }
  lifetime.abort()
  server.close()
  server.closeAllConnections()
  if (/^\d+$/.test(pid ?? '')) {
    try {
      sh('$p = Get-Process -Id ([int]$env:PROBE_PID) -ErrorAction SilentlyContinue; if($p -and $p.Path -eq $env:PROBE_EXE){ taskkill /PID $p.Id /T /F | Out-Null }', { PROBE_PID: pid, PROBE_EXE: exe })
    } catch {}
    await new Promise(r => setTimeout(r, 800))
  }
  const target = realpathSync(root)
  if (dirname(target) !== realpathSync(tmpdir()) || basename(target) !== basename(root) || !/^cultivation-vs-[a-zA-Z0-9]{6}$/.test(basename(target))) {
    throw new Error('unexpected temp path')
  }
  if (keep) {
    console.log('Preserved isolated slice dir:', target)
  } else {
    try {
      rmSync(target, { recursive: true, force: true, maxRetries: 10, retryDelay: 400 })
    } catch (cleanErr) {
      console.warn('Warning: temp dir cleanup deferred:', cleanErr.code || cleanErr.message)
    }
  }
}
