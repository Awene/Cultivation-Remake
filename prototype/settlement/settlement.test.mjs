import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { parseInlineProfiles, validateAndStageSettlement, atomicCommit, hashText } from './mvu-commit.mjs'
import { runSettlementAgent } from './agent.mjs'
import { createWorldSystem, parseYaml } from '../world/index.mjs'
import { MemoryEngine } from '../memory/memory.mjs'

const REMAKE = 'd:/application/Tavern/settings/git/世界书/Cultivation-Remake'
const rawGraph = JSON.parse(fs.readFileSync(path.join(REMAKE, 'map/编图/凡界图谱.json'), 'utf8'))
const lorePacks = [parseYaml(fs.readFileSync(path.join(REMAKE, 'lore/fanjie/04_辰州.yaml'), 'utf8'))]
const world = createWorldSystem(rawGraph, lorePacks)

function makeMockStore(chatId, floor, swipe, proseText) {
  const { cleanProse } = parseInlineProfiles(proseText)
  let liveMeta = { chatId, floor, swipe, textHash: hashText(cleanProse) }
  const statDb = new Map()
  const memCommits = []
  return {
    setLiveMeta: (m) => { liveMeta = { ...liveMeta, ...m } },
    readTargetMeta: () => liveMeta,
    writeStatData: (fl, sw, data) => statDb.set(`${fl}:${sw}`, structuredClone(data)),
    readStatData: (fl, sw) => statDb.get(`${fl}:${sw}`) || null,
    commitMemoryDelta: (fl, sw, delta) => memCommits.push({ fl, sw, delta }),
    getStatCount: () => statDb.size,
    getMemCommits: () => memCommits
  }
}

function makeBaseStagedSave() {
  return {
    地点: { 世界: '凡界', 地域: '04 · 辰州', 节点: 'loc_fj_04_001', 节点名: '天玄剑宗', 具体地点: '听雪台' },
    人物: {
      沈青舟: { 修炼进度: { 大境界: '元婴', 小境界: '初期' }, 资源池: { 气血损失: 21658, 灵气损失: 0 } },
      韩映雪: { 人物ID: 'npc_fj_04_002', npc信息: { 性格: '短促直白', 外貌: '深蓝长发', 着装: '星斗纹劲装', 道侣: false, 好感度: 52, 关系: '飞雪剑脉脉主' } },
      厉无常: { 人物ID: 'npc_enemy_li', npc信息: { 性格: '', 外貌: '', 着装: '绿绮鹿纹短衫', 道侣: false, 好感度: -80, 关系: '敌修' } }
    }
  }
}

const mem = new MemoryEngine({
  events: [
    { id: 'evt_needle_1780', floor: 1780, status: 'active', summary: '向合浦城哑叔借青铜分水符未还', participants: ['player', 'npc_old_boatman'], knownBy: ['player', 'npc_old_boatman'], keywords: ['合浦城', '哑叔', '青铜分水符'] }
  ],
  volumes: [],
  chapters: [],
  floors: {}
})

test('parseInlineProfiles 正确抽取 <character_profile> 并净化可见正文', () => {
  const raw = '雪谷风紧。\n<character_profile id="npc_enemy_li"><appearance>颧骨高耸，左颊有火疤。</appearance><clothing>灰褐鹿纹短衫</clothing><personality>阴狠惜命</personality><background>千形宗外派机关执事</background></character_profile>\n厉无常举盾迎上。'
  const { cleanProse, profiles } = parseInlineProfiles(raw)
  assert.equal(profiles.length, 1)
  assert.equal(profiles[0].id, 'npc_enemy_li')
  assert.equal(profiles[0].外貌, '颧骨高耸，左颊有火疤。')
  assert.equal(cleanProse.includes('<character_profile'), false)
  assert.equal(cleanProse.includes('雪谷风紧。'), true)
})

test('Layer 1 程序自动修复：好感超幅自动钳制 + 精确地名自动映射正式节点 ID', () => {
  const staged = makeBaseStagedSave()
  const res = validateAndStageSettlement({
    verdict: 'OK',
    location: { nodeId: '松津城', specificPlace: '南门药铺' },
    npcUpdates: [{ name: '韩映雪', affinityDelta: 25, fields: { 关系: '并肩退敌的同脉挚友' } }],
    memoryOps: { addEvents: [], updateEvents: [] }
  }, { stagedSave: staged, worldTools: world.tools, memEngine: mem, floor: 2405, swipe: 0 })

  assert.equal(res.ok, true)
  assert.equal(res.finalSave.地点.节点, 'loc_fj_04_005')
  assert.equal(res.finalSave.人物.韩映雪.npc信息.好感度, 62) // 52 + 10 (钳制)
  assert.equal(res.finalSave.人物.沈青舟.资源池.气血损失, 21658) // 硬数值原样保留
  assert.equal(res.autoRepairs.length, 2)
})

test('Layer 2 Agent 自我修复闭环：首次提交含幻觉 ID 与越权数值 → 打回报错 → 第二次自修通过并原子提交', async () => {
  const staged = makeBaseStagedSave()
  const prose = '沈青舟重伤退回松津城南门药铺，韩映雪一路护送。'
  const store = makeMockStore('chat_1', 2405, 0, prose)

  let turn = 0
  const fakeAgent = async (messages) => {
    turn++
    if (turn === 1) {
      // 模拟第 1 次幻觉：拼错人物名、编造脏节点 ID、编造不存在的 eventId、且试图篡改气血
      return {
        message: {
          tool_calls: [{
            id: 'c1',
            function: {
              name: 'submit_settlement',
              arguments: JSON.stringify({
                verdict: 'OK',
                location: { nodeId: 'loc_fake_999', specificPlace: '南门药铺' },
                npcUpdates: [{ name: '韩映雪仙子', affinityDelta: 4, fields: { 气血: '补满' } }],
                memoryOps: { updateEvents: [{ id: 'evt_hallucinated_1', status: 'fulfilled' }] }
              })
            }
          }]
        }
      }
    }
    // 确认错误回执准确送回给 Agent
    const lastTool = JSON.parse(messages.at(-1).content)
    assert.equal(lastTool.accepted, false)
    assert.ok(lastTool.errors.length >= 3)
    // 第 2 次自我修复后重新提交
    return {
      message: {
        tool_calls: [{
          id: 'c2',
          function: {
            name: 'submit_settlement',
            arguments: JSON.stringify({
              verdict: 'OK',
              location: { nodeId: 'loc_fj_04_005', specificPlace: '南门药铺' },
              npcUpdates: [{ name: '韩映雪', affinityDelta: 4, fields: { 关系: '雪谷护退的旧脉主' } }],
              memoryOps: {
                addEvents: [{
                  type: '重大战果', importance: '高', status: 'active',
                  participants: ['player', 'npc_fj_04_002', 'npc_enemy_li'],
                  knownBy: ['player', 'npc_fj_04_002', 'npc_enemy_li'],
                  summary: '雪谷遭遇千形宗执事厉无常伏击，沈青舟重伤退入松津城。',
                  keywords: ['雪谷', '厉无常', '松津城']
                }],
                updateEvents: []
              }
            })
          }
        }]
      }
    }
  }

  const res = await runSettlementAgent({
    askModel: fakeAgent,
    rawProse: prose,
    factsLocked: ['沈青舟重伤退回松津城'],
    stagedSave: staged,
    worldTools: world.tools,
    memEngine: mem,
    store,
    targetMeta: { chatId: 'chat_1', floor: 2405, swipe: 0 }
  })

  assert.equal(res.status, 'COMMITTED')
  assert.equal(res.submitAttempts, 2)
  assert.equal(store.getStatCount(), 1)
  assert.equal(store.readStatData(2405, 0).人物.韩映雪.npc信息.好感度, 56)
  assert.equal(store.readStatData(2405, 0).地点.节点, 'loc_fj_04_005')
  assert.equal(store.getMemCommits()[0].delta.newEvents.length, 1)
})

test('HARD_CONFLICT 拦截：正文把重伤停手写成斩杀强敌 → 暂停提交且 0 脏写入', async () => {
  const staged = makeBaseStagedSave()
  const prose = '沈青舟一剑斩下厉无常首级，顺手收走丹曦塔盾。'
  const store = makeMockStore('chat_1', 2405, 0, prose)

  const res = await runSettlementAgent({
    askModel: async () => ({
      message: {
        tool_calls: [{
          id: 'c1',
          function: {
            name: 'submit_settlement',
            arguments: JSON.stringify({
              verdict: 'HARD_CONFLICT',
              conflicts: ['正文称“一剑斩下厉无常首级并收走丹曦塔盾”，与硬结果“沈青舟重伤停手、厉无常存活”严重冲突']
            })
          }
        }]
      }
    }),
    rawProse: prose,
    factsLocked: ['沈青舟重伤，厉无常存活且仍在对峙'],
    stagedSave: staged,
    worldTools: world.tools,
    memEngine: mem,
    store,
    targetMeta: { chatId: 'chat_1', floor: 2405, swipe: 0 }
  })

  assert.equal(res.status, 'PAUSED_HARD_CONFLICT')
  assert.equal(store.getStatCount(), 0)
  assert.equal(store.getMemCommits().length, 0)
})

test('Layer 3 四元组写回锁：结算途中玩家切换候选 swipe → 拒绝覆盖保护存档', () => {
  const staged = makeBaseStagedSave()
  const prose = '正常正文。'
  const store = makeMockStore('chat_1', 2405, 0, prose)
  const cand = validateAndStageSettlement({ verdict: 'OK' }, { stagedSave: staged, floor: 2405, swipe: 0 })
  // 模拟玩家在结算 2 秒间切换到了 swipe 1
  store.setLiveMeta({ swipe: 1 })
  const commit = atomicCommit(cand, {
    targetGuard: { chatId: 'chat_1', floor: 2405, swipe: 0, textHash: hashText(prose) },
    store
  })
  assert.equal(commit.committed, false)
  assert.equal(commit.reason, 'TARGET_MISMATCH')
  assert.equal(store.getStatCount(), 0)
})
