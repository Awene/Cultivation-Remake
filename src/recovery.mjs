// 保持旧键及「单条对象、多条数组」格式。作用域、槽位及持久性在这里校验，
// 回合版本、正文、父档和候选包完整性由宿主在恢复前另行复核。
const isIndex = n => Number.isSafeInteger(n) && n >= 0
const isId = value => typeof value === 'string' && value.trim().length > 0
const atSlot = (list, floor, swipe) => floor === undefined ? list[0]
  : list.find(d => d.targetFloor === floor && d.targetSwipe === swipe)
const rejected = reason => ({ ok: false, persisted: false, memoryOnly: false, reason })
const saved = () => ({ ok: true, persisted: true, memoryOnly: false, reason: null })

function validSlots(chatId, list, identity) {
  const seen = new Set()
  const candidates = new Set(), operations = new Set()
  for (const d of list) {
    if (!d || typeof d !== 'object' || Array.isArray(d) || typeof d.toJSON === 'function' ||
        (d.chatId != null && d.chatId !== chatId) ||
        !isIndex(d.targetFloor) || !isIndex(d.targetSwipe)) return false
    const slot = `${d.targetFloor}:${d.targetSwipe}`
    if (seen.has(slot)) return false
    seen.add(slot)
    if (identity === undefined) continue
    const candidateId = d.binding?.candidateId
    if (d.chatId !== chatId || d.basis?.identity !== identity ||
        !isId(candidateId) || candidates.has(candidateId) ||
        !isId(d.operationId) || operations.has(d.operationId)) return false
    candidates.add(candidateId)
    operations.add(d.operationId)
  }
  return true
}

// 删候选只能变更宿主坐标与相应校验值，不能借改号更换操作、种子或已核验的包。
function fixedPayload({ targetFloor, targetSwipe, recoveryHash, ...body }) {
  return JSON.stringify(body)
}

function decode(raw) {
  if (raw === null) return []
  const data = JSON.parse(raw)
  return Array.isArray(data) ? data : [data]
}

/**
 * 同步恢复仓。ok 仅表示本页已接受变更，进入核验前必须另检 persisted。
 * 存储拒写、静默丢写或回读失败时保留本页的新阶段，包括未确认的删除。
 */
export function createLocalRecoveryStore(storage, prefix = 'cultivation_remake_plan_d') {
  return createStore(storage, prefix)
}

function createStore(storage, prefix, identity) {
  const keyOf = chatId => `${prefix}:draft:${chatId}`
  const unsaved = new Map()
  function read(chatId) {
    if (!chatId) return { list: [], issue: 'INVALID_TARGET' }
    const pending = unsaved.get(chatId)
    let raw, disk, issue = null
    try { raw = storage.getItem(keyOf(chatId)) ?? null }
    catch { issue = 'READ_FAILED' }
    if (!issue) {
      try {
        disk = decode(raw)
        if (!validSlots(chatId, disk, identity)) issue = 'CORRUPT'
      } catch { issue = 'CORRUPT' }
    }
    if (pending) {
      // 回读临时失败后可自动确认。另一页面改动了原记录时停写，仍允许导出本页结果。
      if (!issue && raw === pending.next) unsaved.delete(chatId)
      else {
        if (!issue && raw !== pending.base) issue = 'CHANGED'
        return { list: decode(pending.next), raw, disk, issue, pending: true }
      }
    }
    return { list: issue ? [] : disk, raw, disk, issue }
  }

  function write(chatId, state, list) {
    if (!validSlots(chatId, list, identity)) return rejected('INVALID_TARGET')
    let next
    try {
      next = list.length ? JSON.stringify(list.length === 1 ? list[0] : list) : null
    } catch { return rejected('SERIALIZE_FAILED') }
    if (next === state.raw) {
      unsaved.delete(chatId)
      return saved()
    }
    const key = keyOf(chatId)
    let reason = 'WRITE_FAILED'
    try {
      if (next === null) storage.removeItem(key)
      else storage.setItem(key, next)
      reason = 'READBACK_FAILED'
      if ((storage.getItem(key) ?? null) === next) {
        unsaved.delete(chatId)
        return saved()
      }
    } catch { /* 浏览器禁用存储、空间不足或回读异常，均不可声称已持久化。 */ }
    unsaved.set(chatId, { base: state.raw, next })
    return { ok: true, persisted: false, memoryOnly: true, reason }
  }

  function safeGet(key) {
    try { return JSON.parse(storage.getItem(key)) }
    catch { return null }
  }
  function safeSet(key, data) {
    try { storage.setItem(key, JSON.stringify(data)) }
    catch { /* 诊断和记忆去重日志不阻塞游戏。 */ }
  }

  const api = {
    saveDraft(chatId, draft) {
      const state = read(chatId)
      if (state.issue) return rejected(state.issue)
      if (!validSlots(chatId, [draft], identity)) return rejected('INVALID_TARGET')
      const prior = atSlot(state.list, draft.targetFloor, draft.targetSwipe)
      // 新操作也不能直接覆盖缺少操作号的旧草稿。同一操作有了结算包就不再接受旧阶段。
      if (prior && (prior.operationId !== draft.operationId || (prior.candidate && !draft.candidate) ||
          (identity !== undefined && prior.binding.candidateId !== draft.binding.candidateId)))
        return rejected('CHANGED')
      return write(chatId, state, [draft, ...state.list.filter(d => d !== prior)])
    },
    draftTargets(chatId) {
      return read(chatId).list.map(({targetFloor,targetSwipe,operationId})=>({targetFloor,targetSwipe,operationId}))
    },
    loadDraft(chatId, floor, swipe) {
      return atSlot(read(chatId).list, floor, swipe) ?? null
    },
    clearDraft(chatId, floor, swipe, expectedOperationId, expectedCandidateId) {
      const state = read(chatId)
      if (state.issue) return rejected(state.issue)
      if (floor === undefined) {
        if (expectedOperationId !== undefined || expectedCandidateId !== undefined || swipe !== undefined)
          return rejected('INVALID_TARGET')
        return write(chatId, state, [])
      }
      if (!isIndex(floor) || !isIndex(swipe)) return rejected('INVALID_TARGET')
      const prior = atSlot(state.list, floor, swipe)
      if (prior && ((expectedOperationId !== undefined && prior.operationId !== expectedOperationId) ||
          (expectedCandidateId !== undefined && prior.binding?.candidateId !== expectedCandidateId)))
        return rejected('CHANGED')
      // 原位置已空但操作仍在别处，说明删候选刚刚改了号，不能误报已清理。
      if (!prior && identity !== undefined && state.list.some(d =>
        d.operationId === expectedOperationId || d.binding.candidateId === expectedCandidateId))
        return rejected('CHANGED')
      return write(chatId, state, state.list.filter(d => d !== prior))
    },
    // 同一次改号的所有候选先一起映射并验重，避免依次移动覆盖相邻草稿。
    remapDrafts(chatId, map) {
      const state = read(chatId)
      if (state.issue) return rejected(state.issue)
      let next
      try {
        next = state.list.map(identity === undefined ? map : draft => {
          const before = fixedPayload(draft)
          const moved = map(draft)
          if (moved !== null && before !== fixedPayload(moved)) throw Error('草稿内容被改写')
          return moved
        }).filter(Boolean)
      } catch { return rejected('REMAP_FAILED') }
      return write(chatId, state, next)
    },
    draftIssue: chatId => read(chatId).issue,
    draftStatus(chatId, floor, swipe) {
      const state = read(chatId)
      const draft = atSlot(state.list, floor, swipe)
      if (state.pending) {
        const prior = atSlot(state.disk || [], floor, swipe)
        if (state.issue || JSON.stringify(prior) !== JSON.stringify(draft))
          return { persisted: false, memoryOnly: true }
      }
      return { persisted: !!draft, memoryOnly: false }
    },
    draftInMemoryOnly: chatId => read(chatId).pending === true,
    appendDiagnostic(chatId, entry, maxEntries = 10) {
      if (!chatId) return []
      const key = `${prefix}:diag:${chatId}`
      const data = safeGet(key)
      const list = Array.isArray(data) ? data : []
      // 仅保留脱敏摘要字段
      const sanitized = {
        ts: new Date().toISOString(),
        stage: entry.stage || '',
        ...(typeof entry.candidateKey==='string'&&/^[a-z0-9_-]{1,96}$/i.test(entry.candidateKey)&&{candidateKey:entry.candidateKey}),
        ...(entry.ref&&{ref:Object.fromEntries(['releaseId','rulesVersion','contentSetId','manifestHash']
          .filter(k=>typeof entry.ref[k]==='string'&&/^[A-Za-z0-9_./-]{1,96}$/.test(entry.ref[k])).map(k=>[k,entry.ref[k]]))}),
        ...(Number.isSafeInteger(entry.floor)&&Number.isSafeInteger(entry.swipe)&&{floor:entry.floor,swipe:entry.swipe,
          ...Object.fromEntries(['elapsed','counts'].map(k=>[k,Object.fromEntries(['plan','write','settle']
            .filter(s=>Number.isFinite(entry[k]?.[s])).map(s=>[s,entry[k][s]]))]))}),
        status: entry.status || '',
        elapsedMs: entry.elapsedMs || 0,
        reqCount: entry.reqCount || 0,
        retries: entry.retries || 0,
        failureCategory: entry.failureCategory || '',
        summary: String(entry.summary || '').slice(0, 260)
      }
      list.unshift(sanitized)
      const trimmed = list.slice(0, maxEntries)
      safeSet(key, trimmed)
      return trimmed
    },
    loadDiagnostics(chatId) {
      const list = chatId ? safeGet(`${prefix}:diag:${chatId}`) : null
      return Array.isArray(list) ? list : []
    },
    hasMemoryCommit(chatId, commitVersion) {
      if (!chatId || !commitVersion) return false
      const ledger = safeGet(`${prefix}:mem_commits:${chatId}`) || {}
      return Object.hasOwn(ledger, commitVersion) && Boolean(ledger[commitVersion])
    },
    recordMemoryCommit(chatId, commitVersion, delta) {
      if (!chatId || !commitVersion) return false
      const key = `${prefix}:mem_commits:${chatId}`
      const ledger = safeGet(key) || {}
      if (typeof ledger !== 'object' || Array.isArray(ledger) || Object.hasOwn(ledger, commitVersion)) return false
      ledger[commitVersion] = { ts: Date.now(), added: delta?.newEvents?.length || 0, updated: delta?.updatedEvents?.length || 0 }
      safeSet(key, ledger)
      return true
    }
  }
  if (identity === undefined) {
    // 同页重选同一账号、角色与聊天时复用内存中的未落盘结果。
    const scopes = new Map()
    api.forScope = id => {
      if (!isId(id)) throw TypeError('恢复仓缺少有效作用域')
      if (!scopes.has(id)) {
        const child = createStore(storage, `${prefix}:scope:${encodeURIComponent(id)}`, id)
        // S1 草稿独立读取，仅供导出。无身份依据的旧草稿不能自动归入新仓或参与重试。
        child.loadLegacyDraft = (chatId, floor, swipe) => {
          const { list } = read(chatId)
          return atSlot(list.filter(d => d.basis?.identity === id), floor, swipe)
            ?? atSlot(list.filter(d => !Object.hasOwn(d, 'basis')), floor, swipe)
            ?? null
        }
        scopes.set(id, child)
      }
      return scopes.get(id)
    }
  }
  return api
}
