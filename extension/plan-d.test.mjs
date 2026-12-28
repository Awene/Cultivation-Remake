// 方案 D 全量离线单测与故障注入验收套件（覆盖《方案CD评审.md》第 2、3、4 节全部核心红线）
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  validateProfileRoute,
  inspectProfileBadge,
  buildSafeToolOverrideArgs,
  TransportError
} from './cultivation-remake/src/transport.mjs'
import { runPlanDToolLoop } from './cultivation-remake/src/tool-loop.mjs'
import {
  PLAN_D_PLANNER_TOOLS,
  PLAN_D_SETTLEMENT_TOOLS,
  createPlanDTurnSession,
  createLocalRecoveryStore
} from './cultivation-remake/src/slice-session.mjs'
import {
  createTurnCoordinator,
  isBoundSingleChat
} from './cultivation-remake/src/host-tt.mjs'
import {
  parseInlineProfiles,
  atomicCommit,
  hashText
} from './cultivation-remake/lib/settlement/mvu-commit.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = path.join(__dirname, 'cultivation-remake/data')

const staticData = {
  rawGraph: JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'fanjie_graph.json'), 'utf8')),
  loreDomains: JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'lore_domains.json'), 'utf8')),
  hanPreset: JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'preset_han.json'), 'utf8')),
  hanLore: JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'lore_han.json'), 'utf8'))
}

function makeMemoryStorage() {
  const m = new Map()
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k)
  }
}

const VALID_CUSTOM_FLASH = {
  id: 'prof-ds-b',
  name: 'Custom DS Flash',
  mode: 'cc',
  api: 'custom',
  'api-url': 'http://127.0.0.1:9999/v1',
  model: 'deepseek-flash',
  'secret-id': 'fixture-B'
}

test('① 双 custom 缺 secret-id 硬拒：连 status 都不发，防止静默串主连接密钥', () => {
  const missingKey = { ...VALID_CUSTOM_FLASH, 'secret-id': '' }
  assert.throws(
    () => validateProfileRoute(missingKey),
    (e) => e instanceof TransportError && e.code === 'ROUTE_MISSING_SECRET_ID'
  )
  const badge = inspectProfileBadge(missingKey)
  assert.equal(badge.level, 'err')
  assert.equal(badge.code, 'ROUTE_MISSING_SECRET_ID')

  const okRoute = validateProfileRoute(VALID_CUSTOM_FLASH)
  assert.equal(okRoute.secretId, 'fixture-B')
  assert.equal(okRoute.verified, true)
})

test('② 关思考按源适配：DeepSeek Flash 优先 include_reasoning=false，禁止任意 YAML 覆写，未知端点不塞私有字段', () => {
  const dsCustomRoute = validateProfileRoute(VALID_CUSTOM_FLASH)
  const args1 = buildSafeToolOverrideArgs(dsCustomRoute, { tools: PLAN_D_PLANNER_TOOLS })
  assert.equal(args1.include_reasoning, false)
  assert.equal('custom_include_body' in args1, false)
  assert.equal('thinking' in args1, false)

  const dsBuiltinRoute = validateProfileRoute({
    id: 'ds-native', name: 'DeepSeek', mode: 'cc', api: 'deepseek', model: 'deepseek-flash'
  })
  const args2 = buildSafeToolOverrideArgs(dsBuiltinRoute, { tools: PLAN_D_PLANNER_TOOLS })
  assert.equal(args2.include_reasoning, false)

  const unknownCustom = validateProfileRoute({
    ...VALID_CUSTOM_FLASH, model: 'my-local-qwen-32b'
  })
  const args3 = buildSafeToolOverrideArgs(unknownCustom, { tools: PLAN_D_PLANNER_TOOLS })
  assert.equal('include_reasoning' in args3, false)
  assert.equal('thinking' in args3, false)
})

test('③ 运行期间连接配置变更：await 前后检测 routeFingerprint 变化立即中止并丢弃回包', async () => {
  const route = validateProfileRoute(VALID_CUSTOM_FLASH)
  let currentProfile = { ...VALID_CUSTOM_FLASH }
  let sendCount = 0

  const res = await runPlanDToolLoop({
    stage: 'plan',
    route,
    getLiveProfile: () => currentProfile,
    systemPrompt: 'sys',
    userContent: 'usr',
    tools: PLAN_D_PLANNER_TOOLS,
    terminalTool: 'submit_plan_handoff',
    sideEffectTools: ['advance_battle'],
    execTool: () => ({ ok: true }),
    hostSendRequest: async () => {
      sendCount++
      // 模拟请求飞在半空中时，用户在连接管理器把密钥或端点改了！
      currentProfile = { ...VALID_CUSTOM_FLASH, 'secret-id': 'fixture-OTHER' }
      return { choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: 'hi' } }] }
    }
  })

  assert.equal(sendCount, 1)
  assert.equal(res.status, 'ROUTE_CHANGED')
})

test('④ 取消信号识别：sendRequest 抛外层普通 Error(cause=AbortError) 时按 signal.aborted 准确判 ABORTED', async () => {
  const route = validateProfileRoute(VALID_CUSTOM_FLASH)
  const controller = new AbortController()
  const res = await runPlanDToolLoop({
    stage: 'plan',
    route,
    getLiveProfile: () => VALID_CUSTOM_FLASH,
    systemPrompt: 'sys',
    userContent: 'usr',
    tools: PLAN_D_PLANNER_TOOLS,
    terminalTool: 'submit_plan_handoff',
    sideEffectTools: ['advance_battle'],
    signal: controller.signal,
    execTool: () => { throw new Error('取消后不应执行工具') },
    hostSendRequest: async (_id, _msgs, _max, opts) => {
      controller.abort()
      const inner = new DOMException('aborted', 'AbortError')
      throw new Error('Request aborted by wrapper', { cause: inner })
    }
  })
  assert.equal(res.status, 'ABORTED')
})

test('⑤ 协议边界：拒绝“副作用工具 + 终止工具”同批混排，也拒绝重复 tool_call.id 与无工具纯文本 stop', async () => {
  const route = validateProfileRoute(VALID_CUSTOM_FLASH)

  // 5A: 混批拒绝后在下一轮单独执行并成功
  let turn = 0
  let battleRuns = 0
  const resMixed = await runPlanDToolLoop({
    stage: 'plan',
    route,
    getLiveProfile: () => VALID_CUSTOM_FLASH,
    systemPrompt: 'sys',
    userContent: 'usr',
    tools: PLAN_D_PLANNER_TOOLS,
    terminalTool: 'submit_plan_handoff',
    sideEffectTools: ['advance_battle'],
    execTool: (name) => {
      if (name === 'advance_battle') { battleRuns++; return { ok: true } }
      return { accepted: true, action: 'PLAN_READY' }
    },
    hostSendRequest: async () => {
      turn++
      if (turn === 1) {
        return {
          choices: [{
            finish_reason: 'tool_calls',
            message: {
              role: 'assistant',
              content: null,
              tool_calls: [
                { id: 'c1', type: 'function', function: { name: 'advance_battle', arguments: '{"rounds":3}' } },
                { id: 'c2', type: 'function', function: { name: 'submit_plan_handoff', arguments: '{}' } }
              ]
            }
          }]
        }
      }
      if (turn === 2) {
        return {
          choices: [{
            finish_reason: 'tool_calls',
            message: { role: 'assistant', content: null, tool_calls: [{ id: 'c3', type: 'function', function: { name: 'advance_battle', arguments: '{"rounds":3}' } }] }
          }]
        }
      }
      return {
        choices: [{
          finish_reason: 'tool_calls',
          message: { role: 'assistant', content: null, tool_calls: [{ id: 'c4', type: 'function', function: { name: 'submit_plan_handoff', arguments: JSON.stringify({elapsedSeconds:0,beats:[{order:1,summary:'停步'}],stopAt:'等待回应'}) } }] }
        }]
      }
    }
  })
  assert.equal(resMixed.status, 'TERMINAL_ACCEPTED')
  assert.equal(battleRuns, 1) // 混批那轮未误执行战斗！

  // 5B: HTTP 200 + finish_reason=stop 但缺少终止工具绝不当成成功
  const resNoTool = await runPlanDToolLoop({
    stage: 'plan',
    route,
    getLiveProfile: () => VALID_CUSTOM_FLASH,
    systemPrompt: 'sys',
    userContent: 'usr',
    tools: PLAN_D_PLANNER_TOOLS,
    terminalTool: 'submit_plan_handoff',
    execTool: () => ({}),
    hostSendRequest: async () => ({
      choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: '我直接口头规划完了' } }]
    })
  })
  assert.equal(resNoTool.status, 'PAUSED_NO_TERMINAL_TOOL')

  // 5C: 同批重复 tool_call.id 立即中止
  const resDup = await runPlanDToolLoop({
    stage: 'plan',
    route,
    getLiveProfile: () => VALID_CUSTOM_FLASH,
    systemPrompt: 'sys',
    userContent: 'usr',
    tools: PLAN_D_PLANNER_TOOLS,
    terminalTool: 'submit_plan_handoff',
    execTool: () => ({}),
    hostSendRequest: async () => ({
      choices: [{
        finish_reason: 'tool_calls',
        message: {
          role: 'assistant',
          content: null,
          tool_calls: [
            { id: 'dup', type: 'function', function: { name: 'search_nodes', arguments: '{"query":"松津城"}' } },
            { id: 'dup', type: 'function', function: { name: 'search_nodes', arguments: '{"query":"合浦城"}' } }
          ]
        }
      }]
    })
  })
  assert.equal(resDup.status, 'PAUSED_PROTOCOL_ERROR')
})

function openFight(s){
  const r=s.execPlannerTool('create_battle',{battleType:'死斗',participants:[{id:'player',team:1},{id:'npc_enemy_li',team:2,will:'死战'}]})
  assert.ok(r.accepted,r.error)
}
test('⑥ 旧参数不能强拉不在场人物，同参重放，改参不覆盖战果', () => {
  const session = createPlanDTurnSession(staticData)
  const old={rounds:1,battleType:'切磋',allyJoin:false}
  const previousStat={...session.exportRecoveryDraft().stagedSave,presentNpcIds:[]}
  const alone=createPlanDTurnSession(staticData,{previousStat})
  assert.equal(alone.execPlannerTool('advance_battle',old).accepted,false)
  openFight(session)
  const first=session.execPlannerTool('advance_battle',{rounds:3})
  assert.ok(first.roundsSettled)
  assert.deepEqual(session.execPlannerTool('advance_battle',{rounds:3}),first)
  const after=session.exportRecoveryDraft().stagedSave
  for(const params of [old,{rounds:1}])assert.equal(session.execPlannerTool('advance_battle',params).accepted,false)
  assert.deepEqual(session.exportRecoveryDraft().stagedSave,after)
  assert.equal(session.getStats().battleExecCount,1)
})

test('⑦ 故障注入修复 2 + 实战瑕疵修复：panel 去重、participants 串 ID 拦截、结算 3 次硬停（第 4 次必拒）', () => {
  const session = createPlanDTurnSession(staticData)
  openFight(session)
  session.execPlannerTool('advance_battle', { rounds: 3 })
  const handoff = session.execPlannerTool('submit_plan_handoff', {
    elapsedSeconds: 0,
    scene: { nodeId: 'loc_fj_04_001', specificPlace: '剑麓外山雪谷', timeAnchor: '7217年12月6日', timeAdvance: '数息', presentNpcIds: ['npc_fj_04_002', 'npc_enemy_li'] },
    refs: { locations: ['loc_fj_04_001'], characters: [{ id: 'npc_fj_04_002', fields: ['appearance', 'manner'] }], events: [], mvu: [] },
    beats: [
      { order: 1, summary: '首息试探碰撞。', panelId: '1', newFacts: [], observableBy: ['player'] },
      { order: 2, summary: '二息沈青舟重伤停手。', panelId: '1', newFacts: ['重伤'], observableBy: ['player'] }
    ],
    factsLocked: ['沈青舟重伤停手'],
    visibilityGuards: ['不知敌方底牌'],
    writingFuel: { sensory: ['寒风'], subtextCues: ['韩映雪微沉眸色'], pacing: '急转', doNotInvent: ['不添路人'] },
    profilesToGenerate: [],
    stopAt: '停在对峙瞬间'
  })
  assert.equal(handoff.accepted, true)
  // 编译器自动去重，简报中 <panel id="1"/> 在节拍区仅出现一次
  const brief = session.getGeminiBriefText()
  assert.equal(brief.match(/<panel id="1"\/>/g)?.length, 1)

  // 正文若仍输出两处 <panel id="1"/>，parseInlineProfiles 自动折叠成 1 处
  const dupProse = '第一段。\n<panel id="1"/>\n第二段。\n<panel id="1"/>\n结尾。'
  const { cleanProse } = parseInlineProfiles(dupProse)
  assert.equal(cleanProse.match(/<panel id="1"\/>/g)?.length, 1)

  // 结算快照带 [人物ID]
  const settleMsg = session.buildSettlementUserMessage(dupProse)
  assert.ok(settleMsg.includes('韩映雪 [人物ID: npc_fj_04_002]'))
  assert.ok(settleMsg.includes('厉无常 [人物ID: npc_enemy_li]'))

  // 第 1 次：误填 npc_fj_04_004（白秋禾）被 Layer-2 拦下
  const a1 = session.execSettlementTool('submit_settlement', {
    verdict: 'OK',
    memoryOps: {
      addEvents: [{
        type: '仇怨', importance: '高', status: 'active',
        participants: ['player', 'npc_enemy_li', 'npc_fj_04_004'],
        knownBy: ['player', 'npc_enemy_li', 'npc_fj_04_004'],
        summary: '雪谷遭遇千形宗执事厉无常伏击重伤。',
        keywords: ['雪谷', '厉无常']
      }]
    }
  })
  assert.equal(a1.accepted, false)
  assert.ok(a1.errors.some(e => e.path.includes('participants')))

  // 第 2、3 次继续非法提交 → 第 3 次耗尽触发程序硬停
  const a2 = session.execSettlementTool('submit_settlement', { verdict: 'OK', npcUpdates: [{ name: '错名1' }] })
  assert.equal(a2.accepted, false)
  assert.equal(a2.exhausted, false)
  const a3 = session.execSettlementTool('submit_settlement', { verdict: 'OK', npcUpdates: [{ name: '错名2' }] })
  assert.equal(a3.accepted, false)
  assert.equal(a3.exhausted, true)

  // 第 4 次哪怕传合法提案也必须硬拒！（堵住评审故障注入漏洞）
  const a4 = session.execSettlementTool('submit_settlement', { verdict: 'OK' })
  assert.equal(a4.accepted, false)
  assert.equal(a4.exhausted, true)
})

test('⑧ 故障注入修复 3：atomicCommit 非破坏性合并 + 记忆故障重试幂等 + VERSION_CONFLICT 防重复入账', () => {
  const cleanProse = '雪谷交锋两息，沈青舟重伤稳住身形。\n<panel id="1"/>'
  const textHash = hashText(cleanProse)
  let varSlot = { thirdPartyPlugin: { keepMe: 999 }, stat_data: { 旧外围字段: '保活' } }
  let statWrites = 0
  let memWrites = 0
  let failFirstMem = true
  const committedMemVersions = new Set()

  const store = {
    readTargetMeta: () => ({ chatId: 'chat_A', floor: 2, swipe: 0, textHash }),
    readVariable: () => structuredClone(varSlot),
    writeVariable: (_fl, _sw, merged) => { statWrites++; varSlot = structuredClone(merged) },
    hasMemoryCommit: (ver) => committedMemVersions.has(ver),
    commitMemoryDelta: (_fl, _sw, _delta, ver) => {
      if (failFirstMem) { failFirstMem = false; throw new Error('模拟外部记忆存储瞬断') }
      memWrites++
      committedMemVersions.add(ver)
    }
  }

  const cand = {
    ok: true,
    action: 'READY_TO_COMMIT',
    verdict: 'OK',
    commitVersion: 'ver_abc_111',
    finalSave: { 地点: { 节点: 'loc_fj_04_001' }, 人物: { 沈青舟: { 资源池: { 气血损失: 21658 } } } },
    memoryDelta: { newEvents: [{ id: 'e1', summary: '测试事件一二三四五六七八' }], updatedEvents: [] },
    autoRepairs: [],
    softDriftNotes: []
  }

  // 第 1 次：stat_data 写入成功，但记忆存储抛错
  assert.throws(() => atomicCommit(cand, { targetGuard: { chatId: 'chat_A', floor: 2, swipe: 0, textHash }, store }))
  assert.equal(statWrites, 1)
  assert.equal(varSlot.thirdPartyPlugin.keepMe, 999) // 第三方字段完整保留！
  assert.equal(varSlot.stat_data.旧外围字段, '保活') // 原无关 stat_data 字段保留！

  // 第 2 次重试同一提交包：因 commitVersion 已落盘，不再重复写 stat_data，仅幂等补齐记忆索引
  const retry1 = atomicCommit(cand, { targetGuard: { chatId: 'chat_A', floor: 2, swipe: 0, textHash }, store })
  assert.equal(retry1.committed, true)
  assert.equal(retry1.alreadyCommitted, true)
  assert.equal(statWrites, 1)
  assert.equal(memWrites, 1)

  // 第 3 次重复调用：完全幂等，记忆也不再重复写入！
  const retry2 = atomicCommit(cand, { targetGuard: { chatId: 'chat_A', floor: 2, swipe: 0, textHash }, store })
  assert.equal(retry2.committed, true)
  assert.equal(statWrites, 1)
  assert.equal(memWrites, 1)

  // 同楼同正文换一个不同 commitVersion 试图硬覆写 → VERSION_CONFLICT 拦截！
  const conflicting = { ...cand, commitVersion: 'ver_different_222' }
  const blocked = atomicCommit(conflicting, { targetGuard: { chatId: 'chat_A', floor: 2, swipe: 0, textHash }, store, expectedBaseCommitVersion: null })
  assert.equal(blocked.committed, false)
  assert.equal(blocked.reason, 'VERSION_CONFLICT')
})

test('⑨ 重载恢复与「仅重试结算」：持久化草稿不含密钥，恢复后零战斗重演并保留原战损', () => {
  const storage = makeMemoryStorage()
  const rec = createLocalRecoveryStore(storage)

  // 原始回合：打完战斗 → 导出草稿并落 localStorage
  const s1 = createPlanDTurnSession(staticData)
  openFight(s1)
  s1.execPlannerTool('advance_battle', { rounds: 3 })
  const handoff=s1.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,
    scene:{presentNpcIds:['npc_enemy_li','npc_fj_04_002']},
    refs:{characters:[{id:'npc_enemy_li'},{id:'npc_fj_04_002'}]},
    profilesToGenerate:[{id:'npc_enemy_li',fields:['appearance','personality']}],
    beats:[{order:1,summary:'雪谷重伤停手',panelId:'1'}],stopAt:'停手'})
  assert.ok(handoff.accepted,handoff.error)
  const rawProse = '雪谷重伤停手。\n<character_profile id="npc_enemy_li"><appearance>阴鸷灼疤</appearance><clothing>鹿纹短衫</clothing><personality>阴冷</personality><background>千形宗执事</background></character_profile>\n<panel id="1"/>'
  const draft = s1.exportRecoveryDraft({ chatId: 'chat_reload', targetFloor: 2, targetSwipe: 0, rawProse, status: 'PENDING_SETTLEMENT' })
  const hpLoss = draft.stagedSave.人物.沈青舟.资源池.气血损失
  assert.equal(draft.stagedSave.人物.沈青舟.体质.效果.受伤倍率, '-5.52%')
  assert.equal(hpLoss, 21770)
  rec.saveDraft('chat_reload', draft)
  rec.appendDiagnostic('chat_reload', { stage: 'settle', status: 'TIMEOUT', elapsedMs: 60000, summary: '模拟结算超时' })

  // 断言持久化草稿与诊断日志绝不含敏感字段
  const draftJson = JSON.stringify(rec.loadDraft('chat_reload'))
  assert.equal(draftJson.includes('Authorization'), false)
  assert.equal(draftJson.includes('sk-'), false)

  // 模拟重载后恢复：用草稿重建会话，仅跑结算，battleExecCount 必须保持 0！
  const loaded = rec.loadDraft('chat_reload')
  const s2 = createPlanDTurnSession(staticData, { restoredDraft: loaded })
  s2.buildSettlementUserMessage(loaded.rawProse)
  const ok = s2.execSettlementTool('submit_settlement', {
    verdict: 'OK',
    npcUpdates: [{ name: '韩映雪', affinityDelta: 2 }]
  })
  assert.equal(ok.accepted, true)
  const pkg = s2.getCommitCandidate()
  assert.equal(s2.getStats().battleExecCount, 0) // 零重演战斗！
  assert.equal(pkg.finalSave.人物.沈青舟.资源池.气血损失, hpLoss) // 原战果完整保留！
  assert.equal(pkg.finalSave.人物.厉无常.npc信息.外貌, '阴鸷灼疤')
})

test('⑩ 独占锁防并发、旧 finally 不误释放新锁、未绑定卡与群聊零接管', () => {
  const coord = createTurnCoordinator()
  const lock1 = coord.acquire()
  assert.throws(() => coord.acquire(), (e) => e.code === 'CONCURRENT_TURN')

  // 取消并释放旧锁，开新锁后再次调用旧锁 release() 绝不能把新锁放掉！
  lock1.revokeAndAbort('停止')
  assert.throws(() => lock1.assertActive(), (e) => e.code === 'ABORTED')
  lock1.release()
  const lock2 = coord.acquire()
  lock1.release() // 模拟迟到的旧 finally
  assert.equal(coord.isRunning(), true)
  assert.doesNotThrow(() => lock2.assertActive())
  lock2.release()
  assert.equal(coord.isRunning(), false)

  // 未绑定单人卡与群聊必须零接管
  const baseCtx = {
    characterId: 0,
    characters: [{ avatar: 'other_card.png', name: '普通路人卡' }],
    extensionSettings: {}
  }
  assert.equal(isBoundSingleChat(baseCtx), false)
  const groupCtx = {
    groupId: 'grp_1',
    characterId: 0,
    characters: [{ avatar: 'remake.png', name: '本格修仙', data: { extensions: { cultivation_remake_bound: true } } }],
    extensionSettings: { cultivationRemakePlanD: { boundCharacters: { 'remake.png': true } } }
  }
  assert.equal(isBoundSingleChat(groupCtx), false)
})

test('终止工具必须独占整批，截断、过滤和超时均不执行，即使返回了可解析参数',async()=>{
  const route=validateProfileRoute(VALID_CUSTOM_FLASH)
  const call=(args,i)=>({id:'c'+i,type:'function',function:{name:'submit_settlement',arguments:JSON.stringify(args)}})
  const ok={verdict:'OK'}, conflict={verdict:'HARD_CONFLICT',conflicts:['矛盾']}
  for(const [finish,args,late=false] of [['length',[ok]],['content_filter',[ok]],['tool_calls',[ok,conflict]],
    ['tool_calls',[conflict,ok]],['tool_calls',[ok],true],['tool_calls',[null]],
    ['tool_calls',[{...ok,memoryOps:{addEvents:{}}}]],['tool_calls',[{...ok,verdict:'NO'}]]]){
    let calls=0
    const r=await runPlanDToolLoop({stage:'settle',route,tools:PLAN_D_SETTLEMENT_TOOLS,
      terminalTool:'submit_settlement',maxTurns:1,perRequestTimeoutMs:late?5:1000,
      systemPrompt:'核验',userContent:'正文',execTool(){calls++;return {accepted:true}},
      hostSendRequest:async()=>{
        if(late) await new Promise(resolve=>setTimeout(resolve,25))
        return {choices:[{finish_reason:finish,message:{role:'assistant',tool_calls:args.map(call)}}]}
      }})
    assert.equal(calls,0)
    assert.notEqual(r.status,'TERMINAL_ACCEPTED')
    if(late) assert.equal(r.status,'TIMEOUT')
  }
})

test('只填时长或跳号不放行，正文面板按实际行动顺序，遗漏面板仍允许补尾',()=>{
  const s=createPlanDTurnSession(staticData)
  assert.equal(s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:301}).accepted,false)
  for(const step of [1,2]) assert.ok(s.execPlannerTool('advance_scene',
    {step,mode:'wait',duration:{unit:'秒',value:1}}).accepted)
  const hand={elapsedSeconds:0,stopAt:'等候',beats:[1,2].map(order=>({order,summary:'等候',panelId:String(order)}))}
  assert.equal(s.execPlannerTool('submit_plan_handoff',{...hand,beats:[...hand.beats].reverse()}).accepted,false)
  assert.ok(s.execPlannerTool('submit_plan_handoff',hand).accepted)
  assert.throws(()=>s.parseStory('等候。<panel id="2"/><panel id="1"/>'),/顺序/)
  assert.ok(s.parseStory('等候。<panel id="1"/>').cleanProse)
  assert.equal(s.parseStory('等候。<panel id="1"/><panel id="1"/><panel id="2"/>').cleanProse.match(/<panel/g).length,2)
})

test('传授灵兽按序重试不重复结算，规划与结算查询同一地点',()=>{
  const s=createPlanDTurnSession(staticData)
  const find=fn=>fn('search_nodes',{query:'天玄剑宗'}).items[0].id
  assert.equal(find(s.execPlannerTool),'loc_fj_04_001')
  const a={step:1,beast:'乘风',artId:'沈青舟/心法',slot:1}
  const r=s.execPlannerTool('teach_beast',a)
  assert.ok(r.accepted,r.error)
  assert.deepEqual(s.execPlannerTool('teach_beast',a),r)
  assert.ok(s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,
    beats:[{order:1,summary:'传授',panelId:r.panelId}],stopAt:'传授结束'}).accepted)
  s.buildSettlementUserMessage('你向乘风传功。<panel id="1"/>')
  assert.equal(find(s.execSettlementTool),'loc_fj_04_001')
  assert.ok(s.execSettlementTool('submit_settlement',{verdict:'OK'}).accepted)
})
