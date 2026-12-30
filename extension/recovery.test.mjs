import test from 'node:test'
import assert from 'node:assert/strict'
import { createLocalRecoveryStore } from './cultivation-remake/src/recovery.mjs'

const key = 'cultivation_remake_plan_d:draft:chat'
const settling = { chatId: 'chat', targetFloor: 2, targetSwipe: 0, operationId: 'A', status: 'SETTLING' }
const ready = { ...settling, status: 'PENDING_SAVE', candidate: { commitVersion: 'v1' } }
const other = { ...settling, targetSwipe: 1, operationId: 'B' }
const persistent = { persisted: true, memoryOnly: false }
const local = { persisted: false, memoryOnly: true }

function fixture() {
  const data = new Map()
  const storage = {
    getItem: k => data.get(k),
    setItem: (k, v) => data.set(k, v),
    removeItem: k => data.delete(k)
  }
  const reopen = () => createLocalRecoveryStore(storage)
  return { data, storage, reopen, store: reopen() }
}

test('兼容旧单条记录、数组和定制键，清理只影响指定聊天、候选及操作', () => {
  const { data, storage, store, reopen } = fixture()
  const legacy = { chatId: 'chat', targetFloor: 2, targetSwipe: 0, status: 'PENDING_SETTLEMENT' }
  data.set(key, JSON.stringify(legacy))
  assert.deepEqual(store.loadDraft('chat'), legacy)
  assert.equal(store.saveDraft('chat', settling).reason, 'CHANGED')
  const separate = createLocalRecoveryStore(storage, 'test')
  assert.equal(separate.loadDraft('chat'), null)
  assert.equal(store.saveDraft('chat', other).persisted, true)
  assert.deepEqual(JSON.parse(data.get(key)), [other, legacy])
  assert.deepEqual(reopen().loadDraft('chat', 2, 0), legacy)
  assert.deepEqual(reopen().loadDraft('chat'), other)
  assert.equal(store.saveDraft('chat', { ...other, operationId: 'C' }).ok, false)
  assert.equal(store.clearDraft('chat', 2, 1, 'C').ok, false)
  assert.deepEqual(store.loadDraft('chat', 2, 1), other)
  assert.equal(store.clearDraft('chat', 2, 1, 'B').persisted, true)
  assert.deepEqual(JSON.parse(data.get(key)), legacy)
  assert.equal(store.clearDraft('chat').persisted, true)
  assert.equal(data.has(key), false)
})

test('核验后持久化拒写，本页持有独立结果副本，刷新后仅剩核验中，重试持久化可恢复', () => {
  const { storage, store, reopen } = fixture()
  store.saveDraft('chat', other)
  store.saveDraft('chat', settling)
  const write = storage.setItem
  storage.setItem = () => { throw Error('quota') }
  const draft = structuredClone(ready)
  assert.deepEqual(store.saveDraft('chat', draft), { ok: true, ...local, reason: 'WRITE_FAILED' })
  draft.candidate.commitVersion = 'mutated'
  store.loadDraft('chat', 2, 0).candidate.commitVersion = 'changed'
  assert.deepEqual(store.loadDraft('chat', 2, 0), ready)
  assert.deepEqual(store.draftStatus('chat', 2, 0), local)
  assert.deepEqual(store.draftStatus('chat', 2, 1), persistent)
  assert.equal(store.draftInMemoryOnly('chat'), true)
  assert.deepEqual(reopen().loadDraft('chat', 2, 0), settling)
  storage.setItem = write
  assert.equal(store.saveDraft('chat', settling).ok, false)
  assert.equal(store.saveDraft('chat', ready).persisted, true)
  assert.equal(store.draftInMemoryOnly('chat'), false)
  assert.deepEqual(reopen().loadDraft('chat', 2, 0), ready)
  assert.deepEqual(reopen().loadDraft('chat', 2, 1), other)
})

test('静默丢写与回读异常都暂停，后续能读回同一份结果时再确认', () => {
  const { storage, store, reopen } = fixture()
  const write = storage.setItem, read = storage.getItem
  storage.setItem = () => {}
  assert.deepEqual(store.saveDraft('chat', settling), { ok: true, ...local, reason: 'READBACK_FAILED' })
  assert.equal(reopen().loadDraft('chat'), null)
  storage.setItem = (k, v) => {
    write(k, v)
    storage.getItem = () => { throw Error('blocked') }
  }
  assert.equal(store.saveDraft('chat', settling).persisted, false)
  assert.equal(store.draftIssue('chat'), 'READ_FAILED')
  assert.deepEqual(store.loadDraft('chat'), settling)
  assert.deepEqual(store.draftStatus('chat', 2, 0), local)
  storage.getItem = read
  assert.equal(store.draftIssue('chat'), null)
  assert.deepEqual(store.draftStatus('chat', 2, 0), persistent)
})

test('确认后清理失败，本页不会再读出旧记录，重试也不能清掉其他页面的新操作', () => {
  const { storage, store, reopen } = fixture()
  store.saveDraft('chat', ready)
  const remove = storage.removeItem
  storage.removeItem = () => { throw Error('denied') }
  assert.deepEqual(store.clearDraft('chat', 2, 0, 'A'), { ok: true, ...local, reason: 'WRITE_FAILED' })
  assert.deepEqual(store.draftStatus('chat', 2, 0), local)
  assert.equal(store.loadDraft('chat'), null)
  assert.deepEqual(reopen().loadDraft('chat'), ready)
  storage.removeItem = () => {}
  assert.equal(store.clearDraft('chat', 2, 0, 'A').reason, 'READBACK_FAILED')
  storage.removeItem = remove
  const next = { ...settling, operationId: 'C' }
  const tab = reopen()
  tab.clearDraft('chat', 2, 0, 'A')
  tab.saveDraft('chat', next)
  assert.equal(store.draftIssue('chat'), 'CHANGED')
  assert.equal(store.clearDraft('chat', 2, 0, 'A').ok, false)
  assert.deepEqual(tab.loadDraft('chat'), next)
})

test('候选整体移动会验重，写入失败时保留新位置，其他聊天不受影响', () => {
  const { storage, store, reopen } = fixture()
  store.saveDraft('chat', ready)
  store.saveDraft('chat', other)
  store.saveDraft('second', { ...ready, chatId: 'second' })
  const collision = store.remapDrafts('chat', d => ({ ...d, targetSwipe: 0 }))
  assert.equal(collision.ok, false)
  assert.equal(store.remapDrafts('chat', () => { throw Error('bad hash') }).reason, 'REMAP_FAILED')
  assert.deepEqual(store.loadDraft('chat', 2, 0), ready)
  const write = storage.setItem
  storage.setItem = () => {}
  assert.equal(store.remapDrafts('chat', d => d.targetSwipe ? { ...d, targetSwipe: 0 } : null).memoryOnly, true)
  assert.deepEqual(store.loadDraft('chat', 2, 0), { ...other, targetSwipe: 0 })
  assert.equal(store.loadDraft('chat', 2, 1), null)
  assert.deepEqual(reopen().loadDraft('chat', 2, 0), ready)
  storage.setItem = write
  assert.equal(store.remapDrafts('chat', d => d).persisted, true)
  assert.equal(reopen().loadDraft('chat', 2, 0).operationId, 'B')
  assert.equal(store.loadDraft('second', 2, 0).operationId, 'A')
})

test('损坏、重复、串档和读取失败都不得当作空位写入或删除', () => {
  const { data, storage, store } = fixture()
  for (const raw of ['{', 'null', '{}', JSON.stringify([ready, settling]), JSON.stringify({ ...ready, chatId: 'other' })]) {
    data.set(key, raw)
    assert.equal(store.draftIssue('chat'), 'CORRUPT')
    assert.equal(store.loadDraft('chat'), null)
    assert.equal(store.saveDraft('chat', ready).ok, false)
    assert.equal(store.clearDraft('chat').ok, false)
    assert.equal(store.remapDrafts('chat', () => null).ok, false)
    assert.equal(data.get(key), raw)
  }
  data.set(key, JSON.stringify(ready))
  assert.equal(store.saveDraft('chat', { ...other, chatId: 'other' }).ok, false)
  assert.equal(store.saveDraft('chat', { ...other, targetSwipe: -1 }).ok, false)
  assert.equal(store.saveDraft('chat', { ...other, invalid: 1n }).reason, 'SERIALIZE_FAILED')
  storage.getItem = () => { throw Error('denied') }
  assert.equal(store.draftIssue('chat'), 'READ_FAILED')
  assert.equal(store.clearDraft('chat', 2, 0).ok, false)
  assert.deepEqual(JSON.parse(data.get(key)), ready)
})

test('旧诊断和记忆账本仍按聊天隔离，忽略请求头并限量保留摘要', () => {
  const { store, reopen, data } = fixture()
  for (let n = 0; n < 11; n++) store.appendDiagnostic('chat', { stage: 'test', headers: 'secret', summary: '回'.repeat(300) })
  const log = reopen().loadDiagnostics('chat')
  assert.equal(log.length, 10)
  assert.equal(log[0].summary.length, 260)
  assert.equal(log[0].headers, undefined)
  assert.equal(store.recordMemoryCommit('chat', 'v1', { newEvents: [{}] }), true)
  assert.equal(reopen().recordMemoryCommit('chat', 'v1', {}), false)
  assert.equal(store.hasMemoryCommit('other', 'v1'), false)
  data.set('cultivation_remake_plan_d:mem_commits:chat', '42')
  assert.equal(store.recordMemoryCommit('chat', 'v2', {}), false)
})

function scoped(identity, draft = settling) {
  return {
    ...draft, basis: { identity }, binding: { candidateId: 'candidate-' + draft.operationId },
    storySwipe: draft.targetSwipe
  }
}

test('S2 同名聊天的不同身份独立读写草稿、诊断、账本和仅本页结果', () => {
  const { storage, store, reopen } = fixture()
  for (const invalid of ['', '  ', undefined, null, 42]) assert.throws(() => store.forScope(invalid))
  const a = store.forScope('甲'), b = store.forScope('乙')
  assert.equal(a.saveDraft('chat', scoped('甲')).persisted, true)
  assert.equal(b.loadDraft('chat'), null)
  assert.equal(b.saveDraft('chat', scoped('甲')).ok, false)
  assert.equal(b.saveDraft('chat', scoped('乙')).persisted, true)
  assert.equal(a.saveDraft('second', { ...scoped('甲', ready), chatId: 'second' }).persisted, true)
  a.appendDiagnostic('chat', { summary: '仅甲' })
  assert.ok(a.recordMemoryCommit('chat', 'v1', {}))
  assert.deepEqual(b.loadDiagnostics('chat'), [])
  assert.equal(b.hasMemoryCommit('chat', 'v1'), false)
  const write = storage.setItem
  storage.setItem = () => { throw Error('quota') }
  assert.equal(a.saveDraft('chat', scoped('甲', ready)).memoryOnly, true)
  assert.equal(store.forScope('甲'), a)
  assert.deepEqual(store.forScope('甲').loadDraft('chat'), scoped('甲', ready))
  assert.deepEqual(reopen().forScope('甲').loadDraft('chat'), scoped('甲'))
  assert.deepEqual(store.forScope('乙').loadDraft('chat'), scoped('乙'))
  assert.equal(b.draftInMemoryOnly('chat'), false)
  assert.equal(a.draftInMemoryOnly('second'), false)
  storage.setItem = write
  assert.equal(a.saveDraft('chat', scoped('甲', ready)).persisted, true)
  assert.equal(b.clearDraft('chat', 2, 0, 'A', 'candidate-A').persisted, true)
  assert.deepEqual(reopen().forScope('甲').loadDraft('chat'), scoped('甲', ready))
  assert.equal(store.loadDraft('chat'), null)
})

test('S2 旧键只读导出，不按同名聊天认领旧草稿或回退到旧键', () => {
  const { data, store, reopen } = fixture()
  const before = { ...ready, basis: { identity: '甲' } }
  const another = { ...other, basis: { identity: '乙' } }
  const unknown = { chatId: 'chat', targetFloor: 2, targetSwipe: 2 }
  const raw = JSON.stringify([unknown, another, before])
  data.set(key, raw)
  const a = store.forScope('甲'), b = store.forScope('乙')
  assert.equal(a.loadDraft('chat'), null)
  assert.deepEqual(a.loadLegacyDraft('chat'), before)
  assert.deepEqual(b.loadLegacyDraft('chat'), another)
  assert.equal(a.loadLegacyDraft('chat', 2, 1), null)
  assert.equal(b.loadLegacyDraft('chat', 2, 0), null)
  assert.deepEqual(a.loadLegacyDraft('chat', 2, 2), unknown)
  assert.equal(a.saveDraft('chat', before).ok, false)
  assert.equal(a.saveDraft('chat', unknown).ok, false)
  assert.ok(a.saveDraft('chat', scoped('甲')).ok)
  assert.ok(a.clearDraft('chat', 2, 0, 'A', 'candidate-A').ok)
  assert.equal(a.loadDraft('chat'), null)
  assert.ok(b.remapDrafts('chat', () => null).ok)
  assert.equal(data.get(key), raw)
  assert.deepEqual(reopen().forScope('乙').loadLegacyDraft('chat'), another)
})

test('S2 同一物理位置不可冒用另一候选或操作，删候选改号保留种子并阻止旧坐标回写', () => {
  const { store, reopen } = fixture()
  const current = store.forScope('甲')
  const first = scoped('甲', ready), next = scoped('甲', other)
  assert.ok(current.saveDraft('chat', first).persisted)
  assert.equal(current.saveDraft('chat', { ...first, binding: next.binding }).ok, false)
  assert.equal(current.saveDraft('chat', { ...first, operationId: 'B' }).ok, false)
  assert.equal(current.saveDraft('chat', { ...next, binding: first.binding }).ok, false)
  assert.equal(current.saveDraft('chat', { ...next, operationId: 'A' }).ok, false)
  assert.equal(current.clearDraft('chat', 2, 0, 'A', 'candidate-B').ok, false)
  assert.ok(current.saveDraft('chat', next).persisted)
  const edit = current.remapDrafts('chat', d => { d.binding.candidateId += '!'; return d })
  assert.equal(edit.ok, false)
  assert.equal(current.remapDrafts('chat', d => ({ ...d, storySwipe: 0 })).ok, false)
  assert.deepEqual(current.loadDraft('chat', 2, 0), first)
  const moved = { ...next, targetSwipe: 0, recoveryHash: '移位后' }
  assert.ok(current.remapDrafts('chat', d => d.targetSwipe === 0 ? null : moved).persisted)
  assert.equal(current.clearDraft('chat', 2, 0, 'A', 'candidate-A').ok, false)
  assert.equal(current.clearDraft('chat', 2, 1, 'B', 'candidate-B').reason, 'CHANGED')
  assert.equal(current.saveDraft('chat', next).ok, false)
  assert.deepEqual(reopen().forScope('甲').loadDraft('chat', 2, 0), moved)
  assert.equal(current.loadDraft('chat', 2, 1), null)
  assert.equal(current.clearDraft('chat', 2, 0, 'B', 'candidate-B').persisted, true)
  assert.equal(current.clearDraft('chat', 2, 0, 'B', 'candidate-B').persisted, true)
})

test('S2 作用域内损坏、串入他人记录或缺少逻辑身份时停写，其他作用域不受影响', () => {
  const { data, store } = fixture()
  const current = store.forScope('甲')
  const body = scoped('甲')
  assert.ok(current.saveDraft('chat', body).persisted)
  const [scopedKey] = data.keys()
  for (const invalid of [null, scoped('乙'), { ...body, operationId: '' }, { ...body, chatId: undefined },
    { ...body, binding: {} }, { ...body, basis: undefined }, [body, { ...body, targetSwipe: 1 }]]) {
    const raw = JSON.stringify(invalid)
    data.set(scopedKey, raw)
    assert.equal(current.draftIssue('chat'), 'CORRUPT')
    assert.equal(current.loadDraft('chat'), null)
    assert.equal(current.saveDraft('chat', body).ok, false)
    assert.equal(current.remapDrafts('chat', () => null).ok, false)
    assert.equal(current.clearDraft('chat').ok, false)
    assert.equal(data.get(scopedKey), raw)
  }
  assert.ok(store.forScope('乙').saveDraft('chat', scoped('乙')).persisted)
})
