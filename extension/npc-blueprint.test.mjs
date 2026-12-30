import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { parseYaml } from '../prototype/world/yaml-lite.mjs'
import { resolveBlueprintArgs } from '../prototype/world/npc-blueprint.mjs'
import { buildNpcCatalog } from './build-npcs.mjs'
import { createNpcRegistry } from '../prototype/npc/registry.mjs'
import { createPlanDTurnSession } from './cultivation-remake/src/slice-session.mjs'

function books(dir) {
  const base = new URL('../lore/' + dir + '/', import.meta.url)
  return fs.readdirSync(base).filter(f => f.endsWith('.yaml')).sort()
    .map(f => parseYaml(fs.readFileSync(new URL(f, base), 'utf8')))
}
const read = name => JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/' + name + '.json', import.meta.url)))
const domains = books('fanjie')
const characters = books('characters')
const data = { rawGraph: read('fanjie_graph'), hanLore: read('lore_han'), hanPreset: read('preset_han'),
  loreDomains: domains, npcCatalog: read('characters') }

test('新增蓝图逐项保留布尔值、显式 null 和缺省，人物书自身冲突在编目时拦截', () => {
  const name = '新角色'
  function resolve(gender, local, spec = {}, initialPurity) {
    const row = {name, args: {姓名: name, L: 2, ...local}}
    const c = {gender, initialPurity, preset: {blueprintArgs: {姓名: name, L: 3, ...spec}}}
    return resolveBlueprintArgs(row, c)
  }
  for (const gender of ['女', '男']) {
    const key = gender === '女' ? '元阴' : '元阳'
    const other = key === '元阴' ? '元阳' : '元阴'
    const local = {[key]: false, [other]: null}
    assert.deepEqual(resolve(gender, local), {姓名: name, L: 3, ...local})
    assert.equal(resolve(gender, local, {}, true)[key], true)
    assert.equal(resolve(gender, {[key]: true}, {}, false)[key], false)
    assert.equal(resolve(gender, local, {[key]: true})[key], true)
    assert.equal(resolve(gender, local, {[other]: true})[key], false)
    assert.equal(resolve(gender, local, {[key]: null})[key], null)
    assert.equal(resolve(gender, {})[key], true)
    assert.throws(() => resolve(gender, local, {[key]: false}, true), /冲突.*新角色/)
    assert.throws(() => resolve(gender, {[key]: 'false'}), /布尔值/)
    assert.throws(() => resolve(gender, local, {}, null), /initialPurity/)
  }
  assert.deepEqual(resolveBlueprintArgs({name, args: {姓名: name}}), {姓名: name})
})

test('逐本对照 T2 人物书与原始名册，省略、明确为假和不具备分别保留', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(buildNpcCatalog(domains))), data.npcCatalog)
  const catalog = new Map(data.npcCatalog.map(e => [e.id, e]))
  const nodes = new Map(domains.flatMap(d => d.nodes).map(n => [n.id, n]))
  for (const c of characters.filter(c => c.tier === 'T2')) {
    const local = nodes.get(c.homeNodeId).roster.find(r => r.name === c.name).args
    const args = catalog.get(c.id).args
    for (const key of ['元阴', '元阳']) {
      const field = c.gender === '女' ? '元阴' : '元阳'
      const explicit = c.preset.blueprintArgs[key]
      const initial = key === field ? c.initialPurity : undefined
      const expected = explicit !== undefined ? explicit : initial !== undefined ? initial : local[key]
      if (expected !== undefined) assert.equal(args[key], expected, c.name + key)
    }
  }
})

test('十七州名册、规划查找和准备登场共用目录，公开提示不输出原始蓝图或私密初值', () => {
  const before = JSON.stringify(domains)
  const base = createPlanDTurnSession(data).exportRecoveryDraft().stagedSave
  const save = { 人物: {} }
  const registry = createNpcRegistry({catalog: data.npcCatalog, save, seed: 'roster', outfit: () => '', dead: () => false})
  for (const node of domains.flatMap(d => d.nodes).filter(n => n.roster?.length)) {
    const nodeId = node.id
    const previousStat = structuredClone(base)
    Object.assign(previousStat.地点, {节点: nodeId, 节点名: node.name, 具体地点: ''})
    const s = createPlanDTurnSession(data, {previousStat, playerInput: '去天光之门、星蚀宗、千形宗或天玄剑宗怎么走？'})
    const location = s.buildPlanningUserMessage().split('=== 地点背景 ===\n')[1].split('\n\n===')[0]
    assert.doesNotMatch(location, /｜入参:|"元[阴阳]":/)
    const planner = s.world.tools.getLocation({nodeId, mode: 'planner'}).node
    const ctx = s.world.vision.assembleContext({currentNodeId: nodeId, realm: '筑基'})
    assert.doesNotMatch(ctx.planner.text, /｜入参:|"元[阴阳]":/)
    for (const r of planner.roster) {
      const e = registry.entries.get(r.npcId)
      assert.equal(e?.name, r.name, nodeId + '/' + r.name)
      assert.equal(e.homeNodeId, nodeId)
      assert.ok(location.includes(e.name + ' [' + e.id + ']'), node.name + '/' + e.name)
      const found = s.execPlannerTool('search_character', {query: e.name, nodeId})
      assert.ok(found.result.items.some(item => item.id === e.id), e.name)
      if (r.mode !== 'blueprint') continue
      assert.deepEqual(r.args, e.args, e.name)
      const visible = registry.execute('prepare_character', {id: e.id}, save)
      const body = registry.drafts.get(e.id).人物.体质
      for (const key of ['元阴', '元阳']) {
        if (r.args[key] !== undefined) assert.equal(body[key], r.args[key], e.name + key)
        assert.ok(!Object.hasOwn(visible.体质, key))
      }
    }
  }
  assert.equal(JSON.stringify(domains), before)
  assert.deepEqual(save.人物, {})
})

function meet(session, e, first) {
  const {id, name} = e
  const preview = session.execPlannerTool('prepare_character', {id})
  assert.equal(preview.accepted, true, preview.error)
  assert.equal(preview.result.已登场, !first)
  const quote = name + '走上前来'
  const plan = session.execPlannerTool('submit_plan_handoff', {
    scene: {presentNpcIds: [id]}, elapsedSeconds: 0, refs: {characters: [{id, fields: ['appearance']}]},
    beats: [{order: 1, summary: quote}], profilesToGenerate: [], stopAt: '相见后'
  })
  assert.equal(plan.accepted, true, plan.error)
  const draft = session.exportRecoveryDraft()
  assert.equal(draft.debuts.length, first ? 1 : 0)
  const restored = createPlanDTurnSession(data, {restoredDraft: JSON.parse(JSON.stringify(draft))})
  restored.buildSettlementUserMessage(quote + '。')
  const check = restored.execSettlementTool('submit_settlement', {
    verdict: 'OK', appearanceReviews: first ? [{id, quote}] : []
  })
  assert.equal(check.accepted, true, check.error)
  return {planned: first ? draft.debuts[0].人物 : draft.stagedSave.人物[name], save: restored.getCommitCandidate().finalSave}
}

test('所有 T2 逐人核对规划、草稿恢复和首次登场提交，重逢保留旧档实值', () => {
  for (const c of characters.filter(c => c.tier === 'T2')) {
    const e = data.npcCatalog.find(n => n.id === c.id)
    const {name} = e
    const {planned, save} = meet(createPlanDTurnSession(data), e, true)
    for (const key of ['元阴', '元阳']) {
      if (e.args[key] !== undefined) assert.equal(planned.体质[key], e.args[key], name)
      assert.equal(save.人物[name].体质[key], planned.体质[key], name)
    }
    if (!['妩烟', '宋徽音', '法蒂玛', '沧澜·赤鳍'].includes(name)) continue
    const key = e.gender === '女' ? '元阴' : '元阳'
    assert.equal(save.人物[name].体质[key], false, name)
    save.人物[name].体质[key] = true
    const next = meet(createPlanDTurnSession(data, {previousStat: save}), e, false)
    assert.equal(next.planned.体质[key], true, name)
    assert.equal(next.save.人物[name].体质[key], true, name)
  }
})
