import test from 'node:test'
import assert from 'node:assert/strict'
import { createVerticalSliceEngine, SLICE_SCENE } from './slice-engine.mjs'

test('垂直切片 5 模块引擎端到端离线闭环：规划+真战斗 → 编译简报 → 自修结算 → 原子提交包', () => {
  const engine = createVerticalSliceEngine()
  const planMsg = engine.getPlanningUserMessage()
  assert.ok(planMsg.includes('天玄剑宗'))
  assert.ok(planMsg.includes('韩映雪'))
  assert.ok(planMsg.includes('厉无常'))

  // 1. 规划：必须先打战斗，否则 submit_plan_handoff 拒绝
  const earlyReject = engine.execPlannerTool('submit_plan_handoff', {})
  assert.equal(earlyReject.accepted, false)

  const battle = engine.execPlannerTool('advance_battle', { rounds: 3, battleType: '死斗', allyJoin: false })
  assert.equal(battle.panelId, '1')
  assert.equal(battle.stopReason, '玩家重伤')
  assert.ok(battle.hiddenEnemyTrumpCardsCount >= 5)

  const handoffAck = engine.execPlannerTool('submit_plan_handoff', {
    scene: { nodeId: 'loc_fj_04_001', specificPlace: '剑麓外山雪谷', timeAnchor: SLICE_SCENE.timeText, timeAdvance: '数息', presentNpcIds: ['npc_fj_04_002', 'npc_enemy_li'] },
    refs: {
      locations: ['loc_fj_04_001'],
      characters: [
        { id: 'npc_fj_04_002', fields: ['appearance', 'manner', 'deep', 'confession'] }, // 故意塞一个越权 confession，验证安检拦截！
        { id: 'npc_enemy_li', fields: ['appearance', 'manner'] }
      ],
      events: [],
      mvu: []
    },
    beats: [
      { order: 1, summary: '沈青舟与厉无常在雪谷两息交锋，沈青舟重伤停手，韩映雪压阵未出手。', panelId: '1', newFacts: ['沈青舟重伤'], observableBy: ['player', 'npc_fj_04_002', 'npc_enemy_li'] }
    ],
    factsLocked: ['沈青舟重伤停手', '厉无常存活对峙'],
    visibilityGuards: ['沈青舟不知厉无常未显露功法'],
    writingFuel: {
      sensory: ['雪谷风雪'],
      subtextCues: ['韩映雪微沉眸色'],
      pacing: '急转重伤后紧绷停笔',
      doNotInvent: ['不新增路人']
    },
    profilesToGenerate: [{ id: 'npc_enemy_li', fields: ['appearance', 'clothing', 'personality', 'background'] }],
    stopAt: '停在双方对峙瞬间。'
  })
  assert.equal(handoffAck.accepted, true)

  const brief = engine.getCompiledBriefForGemini()
  assert.ok(brief.includes('沿用当前预设的文风和视角'))
  assert.ok(brief.includes('<panel id="1"/>'))
  assert.ok(brief.includes('<story_end/>'))
  assert.ok(engine.getSnapshotSummary().securityLog.some(l => l.includes('拦截越权人物切面')))

  // 2. 结算：先故意传错一次人物名与越权气血触发 Layer-2 自修打回，再传正确提案通过
  const rawProse = '雪谷交锋两息，沈青舟重伤稳住身形。\n<character_profile id="npc_enemy_li"><appearance>左颊灼疤</appearance><clothing>鹿纹短衫</clothing><personality>阴冷</personality><background>千形宗执事</background></character_profile>\n<panel id="1"/>\n韩映雪迈前半步压阵。'
  const settleMsg = engine.getSettlementUserMessage(rawProse)
  assert.ok(settleMsg.includes('左颊灼疤'))

  const badAttempt = engine.execSettlementTool('submit_settlement', {
    verdict: 'OK',
    npcUpdates: [{ name: '韩映雪仙子', affinityDelta: 3, fields: { 气血: '满血' } }]
  })
  assert.equal(badAttempt.accepted, false)
  assert.equal(badAttempt.remainingAttempts, 2)

  const goodAttempt = engine.execSettlementTool('submit_settlement', {
    verdict: 'OK',
    npcUpdates: [{ name: '韩映雪', affinityDelta: 3, fields: { 关系: '雪谷护持的飞雪剑脉脉主' } }],
    memoryOps: {
      addEvents: [{
        type: '仇怨', importance: '高', status: 'active',
        participants: ['player', 'npc_fj_04_002', 'npc_enemy_li'],
        knownBy: ['player', 'npc_fj_04_002', 'npc_enemy_li'],
        summary: '剑麓雪谷遭千形宗执事厉无常伏击，沈青舟重伤停手。',
        keywords: ['雪谷', '厉无常', '千形宗']
      }],
      updateEvents: []
    }
  })
  assert.equal(goodAttempt.accepted, true)

  const pkg = engine.getCommitPackage()
  assert.equal(pkg.action, 'COMMIT')
  assert.equal(engine.getSnapshotSummary().shenHpLossExpected, 21770)
  assert.equal(pkg.statData.人物.沈青舟.资源池.气血损失, engine.getSnapshotSummary().shenHpLossExpected)
  assert.equal(pkg.statData.人物.韩映雪.npc信息.好感度, 55)
  assert.equal(pkg.statData.人物.厉无常.npc信息.外貌, '左颊灼疤')
  assert.equal(pkg.cleanProse.includes('<character_profile'), false)
  assert.equal(pkg.cleanProse.includes('<panel id="1"/>'), true)
})
