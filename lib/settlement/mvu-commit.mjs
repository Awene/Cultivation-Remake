// 最小版 MVU 事务结算与三层纠错引擎（Stage → Validate/Self-Repair → Atomic Commit）
// 原则：
// 1. 第一步规划与战斗引擎的所有已结算变更都暂存在 stagedSave，第三步不能重算或覆盖。
// 2. 本模块核验冲突、叙事与记忆。额外事实和未结算字段由回合层在提交副本上逐项核对后写入。
// 3. 三层纠错：
//    - Layer 1 程序自动修复：好感超幅钳制、地点旧 ID / 精确地名自愈、空白裁剪；
//    - Layer 2 Agent 自我修复：幻觉人物名、无效节点 ID、不存在的旧事件 ID、越权改硬数值 → 返回精确错误路径与候选清单打回修正（最多 3 次）；
//    - Layer 3 原子写回核对：按 (chatId, floor, swipe, textHash) 四元组锁死目标楼层，验证通过后一次性写回 MVU 与记忆库。

import { verifyDisclosures } from '../memory/disclosure.mjs'
import { stageMilestones } from '../memory/milestones.mjs'

const ALLOWED_NPC_NARRATIVE_FIELDS = new Set(['外貌', '着装', '性格', '关系', '道侣'])
const FORBIDDEN_NUMERIC_KEYWORDS = ['气血', '灵气', '灵石', '属性', '技艺', '装备', '功法', '寿元', '境界', '资源池', '战况', '持有']
const ALLOWED_EVENT_TYPES = new Set(['约定', '借物', '恩情', '仇怨', '秘密', '身份揭示', '关系转折', '探索', '委托', '物品来历', '见闻', '重大战果'])
const ALLOWED_EVENT_STATUS = new Set(['active', 'fulfilled', 'expired', 'corrected'])

// 纯 JS 确定性 64 位双 FNV-1a 哈希（零 node:* 依赖，Node 与浏览器/TT WebView 输出完全一致）
export function hashText(text) {
  const s = String(text || '')
  let h1 = 0x811c9dc5n
  let h2 = 0xcbf29ce484222325n
  for (let i = 0; i < s.length; i++) {
    const c = BigInt(s.charCodeAt(i))
    h1 ^= c
    h1 = BigInt.asUintN(32, h1 * 0x01000193n)
    h2 ^= c
    h2 = BigInt.asUintN(64, h2 * 0x100000001b3n)
  }
  const hi = BigInt.asUintN(32, (h2 >> 32n) ^ h1).toString(16).padStart(8, '0')
  const lo = BigInt.asUintN(32, h2).toString(16).padStart(8, '0')
  return hi + lo
}

// 折叠正文里重复出现的同编号 <panel id="N"/>（仅保留最后落定的一处）
export function dedupePanelPlaceholders(text) {
  const raw = String(text || '')
  const re = /<panel\s+id=["']([^"']+)["']\s*\/?>/gi
  const matches = [...raw.matchAll(re)]
  if (matches.length <= 1) return raw
  const lastIndexById = new Map()
  matches.forEach((m, idx) => lastIndexById.set(m[1].trim(), idx))
  let seenIdx = 0
  return raw.replace(re, (full, id) => {
    const keep = lastIndexById.get(id.trim()) === seenIdx
    seenIdx++
    return keep ? full : ''
  }).replace(/\n{3,}/g, '\n\n').trim()
}

// 从 Gemini 正文中解析 <character_profile id="npc_xxx">...</character_profile> 并返回去标签且面板去重后的干净正文
export function parseInlineProfiles(rawProse, requests = null) {
  const text = String(rawProse || '')
  const profiles = []
  const tagRe = /<character_profile\b([^>]*)>([\s\S]*?)(<\/character_profile\s*>|$)/gi
  const seen = new Set()
  const duplicate = new Set()
  const stripped = text.replace(tagRe, (_, attrs, inner, closed) => {
    const ref = attrs.trim().match(/^id\s*=\s*(['"])([^'"]+)\1(?:\s+panelId\s*=\s*(['"])(\d+)\3)?$/i)
    const who=ref?.[2].trim()
    const matches=requests?.filter(x=>(x.characterId ?? x.id)===who && (!ref?.[4] || x.panelId===ref[4]))
    if (!closed || !who || (requests && matches.length!==1) || /<character_profile\b/i.test(inner)) return ''
    const req=matches?.[0]
    const id=req?.id ?? who
    if (seen.has(id)) { duplicate.add(id); return '' }
    seen.add(id)
    const profile = {id}
    for (const [tag,key] of Object.entries({...inlineFields,...(req && gradeFields)})) {
      if (req && !req.fields.includes(tag)) continue
      const matches = [...inner.matchAll(new RegExp(`<${tag}>([^<>]*)<\\/${tag}>`, 'gi'))]
      const value = matches.length === 1 ? matches[0][1].trim() : ''
      if (value && value.length <= 600) profile[key] = value
    }
    if (Object.keys(profile).length > 1) profiles.push(profile)
    return req?.panelId ? `<panel id="${req.panelId}"/>` : ''
  }).replace(/<character_profile\b[^>]*$|<\/character_profile\s*>/gi,'').replace(/\n{3,}/g, '\n\n').trim()
  for (let i=profiles.length-1; i>=0; i--) if (duplicate.has(profiles[i].id)) profiles.splice(i,1)
  return { cleanProse: dedupePanelPlaceholders(stripped), profiles }
}

export const inlineFields = {appearance:'外貌',clothing:'着装',personality:'性格',background:'背景'}
export const gradeFields = {
  identity:'可见身份', history:'身世片段', habit:'行事习惯', goal:'眼前所求', connections:'已知关系',
  aspiration:'人生心愿', values:'价值取舍', plans:'近期打算', relationship:'关系转折', experience:'共同经历'
}

// ---------------------------------------------------------------------
// 核心校验 + 内存合并（不改传入的 stagedSave 原对象，返回候选提交包或可修复错误）
// ---------------------------------------------------------------------
export function validateAndStageSettlement(proposal, {
  stagedSave,
  worldTools = null,
  memEngine = null,
  domainId = '',
  floor = 1,
  swipe = 0,
  timeText = '',
  extractedProfiles = [],
  visibleProse = '',
  playerInput = '',
  sceneBeats = [],
  appearedNpcIds = [],
  strictMissingProfileCheck = false
}) {
  const errors = []
  const autoRepairs = []

  if (!proposal || typeof proposal !== 'object') {
    return { ok: false, errors: [{ path: '$', reason: '提案必须为合法 JSON 对象' }], autoRepairs }
  }

  // 1. 核验结论分级（OK / SOFT_DRIFT / HARD_CONFLICT）
  const verdict = proposal.verdict
  if (!['OK', 'SOFT_DRIFT', 'HARD_CONFLICT'].includes(verdict)) {
    errors.push({ path: 'verdict', reason: `无效的 verdict「${verdict}」，必须为 OK、SOFT_DRIFT 或 HARD_CONFLICT` })
  }

  if (verdict === 'HARD_CONFLICT') {
    const conflicts = Array.isArray(proposal.conflicts) ? proposal.conflicts.filter(Boolean) : []
    if (!conflicts.length) {
      errors.push({ path: 'conflicts', reason: 'verdict 为 HARD_CONFLICT 时，必须列出至少 1 条具体冲突说明与正文片段' })
      return { ok: false, errors, autoRepairs }
    }
    return {
      ok: true,
      action: 'PAUSE_HARD_CONFLICT',
      verdict,
      conflicts,
      autoRepairs
    }
  }

  const finalSave = structuredClone(stagedSave)
  finalSave.人物 ??= {}
  const validCharNames = Object.keys(finalSave.人物)

  // 2. 校验是否有人试图通过任意未知键越权修改受保护硬数值
  if (proposal.rawNumericPatches && Object.keys(proposal.rawNumericPatches).length) {
    errors.push({
      path: 'rawNumericPatches',
      reason: '禁止结算 Agent 直接修改气血、灵气、灵石、装备、功法、境界等硬数值字段！硬数值已由前期引擎暂存自动继承。'
    })
  }

  // 3. 校验地点更新（复用真实 worldTools.validateLocationUpdate 三层纠错！）
  if (proposal.location && (proposal.location.nodeId || proposal.location.specificPlace)) {
    if (worldTools && proposal.location.nodeId) {
      const locRes = worldTools.validateLocationUpdate({
        nodeId: proposal.location.nodeId,
        domain: proposal.location.domain || '',
        specificPlace: proposal.location.specificPlace || ''
      })
      if (!locRes.ok) {
        errors.push({
          path: 'location.nodeId',
          reason: locRes.error,
          candidates: locRes.candidates
        })
      } else {
        if (locRes.repaired && locRes.repairNote) autoRepairs.push(`[Layer1 地点自愈] ${locRes.repairNote}`)
        finalSave.地点 = {
          ...(finalSave.地点 || {}),
          ...locRes.value
        }
      }
    } else if (proposal.location.specificPlace) {
      finalSave.地点 = {
        ...(finalSave.地点 || {}),
        具体地点: String(proposal.location.specificPlace).trim()
      }
    }
  }

  // 4. 校验并应用人物叙事补丁（只允许叙事字段；Layer 1 自动钳制好感；Layer 2 拦截幻觉人名/越权字段）
  if (proposal.npcUpdates!==undefined && !Array.isArray(proposal.npcUpdates))
    errors.push({path:'npcUpdates',reason:'须为人物变更数组'})
  const npcUpdates = Array.isArray(proposal.npcUpdates) ? proposal.npcUpdates : []
  const updatedNpcNames = new Set()

  for (let i = 0; i < npcUpdates.length; i++) {
    const u = npcUpdates[i]
    const basePath = `npcUpdates[${i}]`
    const name = String(u?.name || '').trim()
    if (!name || !Object.hasOwn(finalSave.人物, name)) {
      errors.push({
        path: `${basePath}.name`,
        reason: `人物「${name || '(空)'}」不在当前暂存存档的人物表中，禁止凭空写脏人物。`,
        validNames: validCharNames
      })
      continue
    }
    if (updatedNpcNames.has(name)) {
      errors.push({path:basePath,reason:name+' 每轮只允许一项人物变更，请合并好感和叙事字段'})
      continue
    }
    if (u.fields!==undefined && (!u.fields || typeof u.fields!=='object' || Array.isArray(u.fields))) {
      errors.push({path:basePath+'.fields',reason:'叙事字段须为对象'})
      continue
    }
    updatedNpcNames.add(name)
    const target = finalSave.人物[name]
    target.npc信息 ??= { 性格: '', 外貌: '', 着装: '', 道侣: false, 好感度: 0, 关系: '' }

    // 检查是否混入受保护的硬数值字段
    for (const k of Object.keys(u.fields || {})) {
      if (FORBIDDEN_NUMERIC_KEYWORDS.some(bad => k.includes(bad))) {
        errors.push({
          path: `${basePath}.fields.${k}`,
          reason: `禁止通过结算补丁篡改受保护的硬数值字段「${k}」，只允许修改：${[...ALLOWED_NPC_NARRATIVE_FIELDS].join('、')}`
        })
      } else if (!ALLOWED_NPC_NARRATIVE_FIELDS.has(k)) {
        errors.push({
          path: `${basePath}.fields.${k}`,
          reason: `未知叙事字段「${k}」，仅允许：${[...ALLOWED_NPC_NARRATIVE_FIELDS].join('、')}`
        })
      }
    }

    // 好感度增量：Layer 1 程序自动钳制单次 [-10, +10] 与总值 [-100, +100]
    if (u.affinityDelta !== undefined) {
      const rawDelta = u.affinityDelta
      if (!Number.isSafeInteger(rawDelta)) {
        errors.push({ path: `${basePath}.affinityDelta`, reason: `好感度变化必须为数字，收到：${u.affinityDelta}` })
      } else {
        let delta = Math.round(rawDelta)
        if (delta > 10) {
          autoRepairs.push(`[Layer1 好感钳制] ${name} 单次好感增量 +${delta} 超过上限，已自动钳制为 +10`)
          delta = 10
        } else if (delta < -10) {
          autoRepairs.push(`[Layer1 好感钳制] ${name} 单次好感降幅 ${delta} 超过下限，已自动钳制为 -10`)
          delta = -10
        }
        const prev = Number(target.npc信息.好感度 || 0)
        target.npc信息.好感度 = Math.max(-100, Math.min(100, prev + delta))
      }
    }

    // 写入允许的叙事字段
    for (const [k, v] of Object.entries(u.fields || {})) {
      if (!ALLOWED_NPC_NARRATIVE_FIELDS.has(k)) continue
      if (k === '道侣') {
        if (typeof v!=='boolean') {
          errors.push({path:basePath+'.fields.道侣',reason:'道侣须为布尔值'})
          continue
        }
        const want = v
        if (want && !target.npc信息.道侣 && target.npc信息.好感度 < 60) {
          errors.push({
            path: `${basePath}.fields.道侣`,
            reason: `${name} 当前好感度为 ${target.npc信息.好感度}（未满 60），不能直接设为道侣；请核对正文或取消道侣变更。`
          })
        } else {
          target.npc信息.道侣 = want
        }
      } else if (typeof v === 'string' && v.trim()) {
        target.npc信息[k] = v.trim()
      }
    }
  }

  // 把正文里提取的 <character_profile> 自动合并进对应人物（若存在且未显式报错）
  for (const prof of extractedProfiles || []) {
    const matchedName = validCharNames.find(n => finalSave.人物[n]?.人物ID === prof.id)
      ?? validCharNames.find(n => n === prof.id && !finalSave.人物[n]?.人物ID)
    if (matchedName) {
      const info = (finalSave.人物[matchedName].npc信息 ??= { 性格: '', 外貌: '', 着装: '', 道侣: false, 好感度: 0, 关系: '' })
      if (prof.外貌 && !info.外貌) info.外貌 = prof.外貌
      if (prof.着装 && !info.着装) info.着装 = prof.着装
      if (prof.性格 && !info.性格) info.性格 = prof.性格
      if (prof.背景) {
        finalSave.人物[matchedName].生平 = [...new Set([...(finalSave.人物[matchedName].生平 || []), prof.背景])]
      }
    } else if (strictMissingProfileCheck) {
      errors.push({
        path: `extractedProfiles.${prof.id}`,
        reason: `正文出现新人物档案 <character_profile id="${prof.id}">，但在当前暂存人物表中未找到匹配角色，请确认人物名。`,
        validNames: validCharNames
      })
    }
  }

  // 5. 校验记忆账本增改（addEvents / updateEvents），并严格校验 participants / knownBy 人物 ID 防串人！
  const validNpcIdMap = {}
  const validEntityIds = new Set(['player'])
  for (const name of validCharNames) {
    const cid = finalSave.人物[name]?.人物ID
    if (cid) {
      validNpcIdMap[name] = cid
      validEntityIds.add(cid)
    }
  }
  const memOps = proposal.memoryOps===undefined ? {} : proposal.memoryOps
  if (!memOps || typeof memOps!=='object' || Array.isArray(memOps))
    return {ok:false,errors:[{path:'memoryOps',reason:'记忆提案须为对象'}],autoRepairs}
  for (const key of ['addEvents','updateEvents','milestones']) {
    if (memOps[key]!==undefined && !Array.isArray(memOps[key]))
      errors.push({path:'memoryOps.'+key,reason:'须为数组'})
  }
  const newEvents = []
  const updatedEvents = []
  const validQuote = text => typeof text==='string' && text.trim().length>=2 &&
    text.length<=300 && !/[<>]/.test(text) && visibleProse.includes(text.trim())

  const addList = Array.isArray(memOps.addEvents) ? memOps.addEvents : []
  if (addList.length>2)
    return {ok:false,errors:[{path:'memoryOps.addEvents',reason:'单轮最多新增两件重要事实，请择取后重新提交'}],autoRepairs}
  for (let i = 0; i < addList.length; i++) {
    const ev = addList[i]
    const pth = `memoryOps.addEvents[${i}]`
    if (!ev?.summary || String(ev.summary).trim().length < 8) {
      errors.push({ path: `${pth}.summary`, reason: '新增事件 summary 过短或缺失（至少 8 字清晰事实）' })
      continue
    }
    let evType = String(ev.type || '见闻').trim()
    if (!ALLOWED_EVENT_TYPES.has(evType)) {
      autoRepairs.push(`[Layer1 事件类型自愈] 未知事件类型「${evType}」已归一化为「见闻」`)
      evType = '见闻'
    }
    const status = ALLOWED_EVENT_STATUS.has(ev.status) ? ev.status : 'active'
    if (!Array.isArray(ev.participants) || !Array.isArray(ev.knownBy)) {
      errors.push({path:pth,reason:'请分别列出 participants 和 knownBy，不能由参与者推断知情者。'})
      continue
    }
    const participants = [...new Set(ev.participants)]
    const knownBy = [...new Set(ev.knownBy)]
    if (ev.quote && !validQuote(ev.quote)) {
      errors.push({path:pth+'.quote',reason:'事件原话须摘自本轮可见正文，最多 300 字，不需要原话时请省略。'})
      continue
    }

    const badParticipants = participants.filter(id => !validEntityIds.has(id))
    const badKnownBy = knownBy.filter(id => !validEntityIds.has(id))
    if (badParticipants.length || badKnownBy.length) {
      const field = badParticipants.length ? 'participants' : 'knownBy'
      const invalid = badParticipants.length ? badParticipants : badKnownBy
      errors.push({
        path: `${pth}.${field}`,
        reason: `${field} 包含不在当前存档人物表中的 ID：${invalid.join('、')}，请核对精确人物 ID。`,
        validEntityIds: { 玩家: 'player', ...validNpcIdMap }
      })
      continue
    }

    newEvents.push({
      id: `evt_f${floor}_s${swipe}_${i + 1}`,
      floor,
      swipe,
      time: timeText || '',
      era: finalSave.人物[Object.keys(finalSave.人物)[0]]?.修炼进度?.大境界 || '元婴',
      domainId: domainId || finalSave.地点?.地域 || '',
      nodeId: finalSave.地点?.节点 || '',
      nodeName: finalSave.地点?.节点名 || finalSave.地点?.具体地点 || '',
      type: evType,
      importance: ['高', '中', '低'].includes(ev.importance) ? ev.importance : '中',
      status,
      participants,
      knownBy,
      dueTime: ev.dueTime || undefined,
      summary: String(ev.summary).trim(),
      ...(ev.quote && {quote:ev.quote.trim()}),
      keywords: Array.isArray(ev.keywords) ? ev.keywords.filter(Boolean).slice(0, 8) : []
    })
  }

  for (let i = 0; i < (memOps.updateEvents || []).length; i++) {
    const up = memOps.updateEvents[i]
    const pth = `memoryOps.updateEvents[${i}]`
    const eid = String(up?.id || '').trim()
    if (!eid) {
      errors.push({ path: `${pth}.id`, reason: '更新旧事件必须提供精确的 eventId' })
      continue
    }
    if (memEngine && !memEngine.eventById.has(eid)) {
      const activeHints = (memEngine.archive?.events || [])
        .filter(x => x.status === 'active')
        .slice(-8)
        .map(x => ({ id: x.id, floor: x.floor, summary: x.summary.slice(0, 40) }))
      errors.push({
        path: `${pth}.id`,
        reason: `事件 ID「${eid}」不存在于当前分支记忆库中，请核对后修正或调用 search_memory 查找正确 ID。`,
        activeCandidates: activeHints
      })
      continue
    }
    if (up.status!==undefined && !ALLOWED_EVENT_STATUS.has(up.status)) {
      errors.push({ path: `${pth}.status`, reason: `无效事件状态「${up.status}」，必须为 active / fulfilled / expired / corrected` })
      continue
    }
    const original=memEngine?.eventById.get(eid)
    if (updatedEvents.some(e=>e.id===eid)) {
      errors.push({path:pth,reason:'同一事件只更新一次，请合并状态和新增知情者。'})
      continue
    }
    if (Object.keys(up).some(k=>!['id','status','note','addKnownBy','quote'].includes(k)) ||
        !Array.isArray(up.addKnownBy ?? []) || (!up.status && !up.addKnownBy?.length)) {
      errors.push({path:pth,reason:'旧事件只允许更新状态或用 addKnownBy 追加知情者，不可替换原名单。'})
      continue
    }
    const update={id:eid}
    if (up.status) Object.assign(update,{status:up.status,note:String(up.note || '').trim()})
    if (up.addKnownBy?.length) {
      if (!original || original.status==='corrected' || up.status==='corrected' ||
          up.addKnownBy.some(id=>!validEntityIds.has(id)) || !validQuote(up.quote)) {
        errors.push({path:pth+'.addKnownBy',reason:'只能向有效旧事追加已建档人物 ID 或 player，quote 须摘录本轮正文明确传达此事的原句。'})
        continue
      }
      const added=[...new Set(up.addKnownBy)].filter(id=>!original.knownBy?.includes(id))
      if (added.length) Object.assign(update,{addKnownBy:added,quote:up.quote.trim()})
    }
    if (update.status || update.addKnownBy) updatedEvents.push(update)
  }

  if (errors.length) {
    return { ok: false, errors, autoRepairs }
  }

  const memoryDelta = { newEvents, updatedEvents }
  if (memOps.milestones!==undefined) {
    try {
      const ops=stageMilestones(memOps.milestones,{mem:memEngine,save:finalSave,appeared:appearedNpcIds,
        newEvents,updatedEvents,floor,swipe})
      if (ops.length) memoryDelta.milestones=ops
    } catch (error) {
      return {ok:false,errors:[{path:'memoryOps.milestones',reason:error.message}],autoRepairs}
    }
  }
  try {
    verifyDisclosures(memEngine?.archive,memoryDelta,finalSave,visibleProse,playerInput,sceneBeats)
  } catch (error) {
    return {ok:false,errors:[{path:'memoryOps.updateEvents.addKnownBy',reason:error.message}],autoRepairs}
  }
  const commitVersion = hashText(JSON.stringify({ finalSave, memoryDelta }))

  return {
    ok: true,
    action: 'READY_TO_COMMIT',
    verdict,
    commitVersion,
    softDriftNotes: Array.isArray(proposal.softDriftNotes) ? proposal.softDriftNotes : [],
    autoRepairs,
    finalSave,
    memoryDelta
  }
}

// ---------------------------------------------------------------------
// Layer 3：唯一原子写回入口（四元组校验 + 非破坏性合并 + commitVersion 幂等与版本冲突守卫 + 写后回读核对）
// ---------------------------------------------------------------------
export function atomicCommit(candidate, { targetGuard, store, expectedBaseCommitVersion = null, panels = null }) {
  if (!candidate?.ok || candidate.action !== 'READY_TO_COMMIT') {
    return { committed: false, reason: '候选包未通过校验，拒绝落盘' }
  }

  // 1. 写入前核对四元组：(chatId, floor, swipe, textHash)
  const live = store.readTargetMeta()
  if (
    live.chatId !== targetGuard.chatId ||
    live.floor !== targetGuard.floor ||
    live.swipe !== targetGuard.swipe ||
    live.textHash !== targetGuard.textHash
  ) {
    return {
      committed: false,
      reason: 'TARGET_MISMATCH',
      detail: `目标楼层或正文版本已变动（期望 ${targetGuard.chatId}#${targetGuard.floor}[${targetGuard.swipe}]:${targetGuard.textHash}，实际 ${live.chatId}#${live.floor}[${live.swipe}]:${live.textHash}），已中止写入保护存档。`
    }
  }

  const commitVersion = candidate.commitVersion || hashText(JSON.stringify({ finalSave: candidate.finalSave, memoryDelta: candidate.memoryDelta }))

  // 2. 核对目标楼层的既有 commitVersion（防同楼同文二次落盘串版本 + 支持部分失败后按 commitVersion 幂等补录记忆）
  const prevVar = typeof store.readVariable === 'function' ? store.readVariable(targetGuard.floor, targetGuard.swipe) : null
  const existingCommitVersion = prevVar?.remake_meta?.commitVersion
    ?? (typeof store.readCommitVersion === 'function' ? store.readCommitVersion(targetGuard.floor, targetGuard.swipe) : null)

  if (existingCommitVersion && existingCommitVersion === commitVersion) {
    // 同一提交包已成功写盘：跳过重复写 stat_data，仅幂等补齐尚未完成的记忆索引
    if (!store.hasMemoryCommit?.(commitVersion)) {
      store.commitMemoryDelta(targetGuard.floor, targetGuard.swipe, candidate.memoryDelta, commitVersion)
    }
    return {
      committed: true,
      alreadyCommitted: true,
      commitVersion,
      floor: targetGuard.floor,
      swipe: targetGuard.swipe,
      verdict: candidate.verdict,
      autoRepairs: candidate.autoRepairs,
      softDriftNotes: candidate.softDriftNotes,
      addedEvents: candidate.memoryDelta.newEvents.length,
      updatedEvents: candidate.memoryDelta.updatedEvents.length
    }
  }

  if (existingCommitVersion && existingCommitVersion !== expectedBaseCommitVersion) {
    return {
      committed: false,
      reason: 'VERSION_CONFLICT',
      detail: `目标楼层已存在其他提交版本（磁盘=${existingCommitVersion}，基线期望=${expectedBaseCommitVersion || '无'}），拒绝覆盖以防重复入账。`
    }
  }

  // 3. 一次性写入（若宿主支持 writeVariable 则非破坏性保留无关字段，并将 memoryDelta 与 commitVersion 同包写入！）
  if (typeof store.writeVariable === 'function' && typeof store.readVariable === 'function') {
    const mergedVariable = {
      ...(prevVar && typeof prevVar === 'object' ? prevVar : {}),
      stat_data: {
        ...(prevVar?.stat_data && typeof prevVar.stat_data === 'object' ? prevVar.stat_data : {}),
        ...structuredClone(candidate.finalSave)
      },
      // 宿主和核验包不能共用面板、记忆、章节等对象，否则宿主改写时比对依据也会被更改。
      remake_meta: structuredClone({
        commitVersion,
        ...(Object.hasOwn(candidate,'memoryParent') && {memoryParent:candidate.memoryParent}),
        ...(candidate.chapterOrigin && {chapterOrigin:candidate.chapterOrigin}),
        ...(candidate.chapterPosition && {chapterPosition:candidate.chapterPosition}),
        floor: targetGuard.floor,
        swipe: targetGuard.swipe,
        textHash: targetGuard.textHash,
        verdict: candidate.verdict,
        autoRepairs: candidate.autoRepairs,
        softDriftNotes: candidate.softDriftNotes,
        ...(candidate.fallbackChanges && {fallbackChanges:candidate.fallbackChanges}),
        memoryDelta: candidate.memoryDelta,
        ...(panels ? { panels } : {})
      })
    }
    store.writeVariable(targetGuard.floor, targetGuard.swipe, mergedVariable, commitVersion)
    const readBackVar = store.readVariable(targetGuard.floor, targetGuard.swipe)
    if (!readBackVar || readBackVar.remake_meta?.commitVersion !== commitVersion) {
      return { committed: false, reason: 'READBACK_MISMATCH', detail: '写入后变量回读 commitVersion 不一致，已标记待核对' }
    }
  } else {
    store.writeStatData(targetGuard.floor, targetGuard.swipe, candidate.finalSave, commitVersion)
    const readBack = store.readStatData(targetGuard.floor, targetGuard.swipe)
    if (!readBack || hashText(JSON.stringify(readBack)) !== hashText(JSON.stringify(candidate.finalSave))) {
      return { committed: false, reason: 'READBACK_MISMATCH', detail: '写入后磁盘回读不一致，已标记待重结算' }
    }
  }

  // 4. MVU 落盘确认一致后，按 commitVersion 幂等同步写入外部记忆事件账本
  if (!store.hasMemoryCommit?.(commitVersion)) {
    store.commitMemoryDelta(targetGuard.floor, targetGuard.swipe, candidate.memoryDelta, commitVersion)
  }

  return {
    committed: true,
    alreadyCommitted: false,
    commitVersion,
    floor: targetGuard.floor,
    swipe: targetGuard.swipe,
    verdict: candidate.verdict,
    autoRepairs: candidate.autoRepairs,
    softDriftNotes: candidate.softDriftNotes,
    addedEvents: candidate.memoryDelta.newEvents.length,
    updatedEvents: candidate.memoryDelta.updatedEvents.length
  }
}
