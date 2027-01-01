// 3,000 楼尺度封顶记忆引擎原型（三级封顶金字塔 + 热冷事件账本 + 单人里程碑 + 原文回查）
// 原则：
// 1. 常驻上下文永远 O(1) 常数封顶（卷纲 <= 15、当前卷章节 <= 15、预捞事件 <= 8）；
// 2. 所有旧章与完结事件沉入本地索引库，零模型成本本地预捞 + DeepSeek 工具按需深查；
// 3. 每条事件显式标注 knownBy，严守防全知边界。

import { milestonesFor } from './milestones.mjs'

export function estimateTokens(text) {
  if (!text) return 0
  const han = (text.match(/[\u4e00-\u9fa5]/g) || []).length
  return Math.ceil(han * 1.15 + (text.length - han) * 0.35)
}

function normalizeQueryTerms(query) {
  if (!query) return []
  const raw = Array.isArray(query) ? query : String(query).split(/[\s,，、；;|]+/)
  const out = new Set()
  for (const part of raw) {
    const t = String(part || '').trim()
    if (!t) continue
    out.add(t)
    // 中文长词拆 2-gram 提升模糊回忆命中率
    if (/^[\u4e00-\u9fa5]{4,}$/.test(t)) {
      for (let i = 0; i <= t.length - 2; i++) out.add(t.slice(i, i + 2))
    }
  }
  return [...out]
}

function scoreTextMatch(haystack, terms) {
  if (!haystack || !terms.length) return 0
  let hits = 0
  for (const t of terms) {
    if (haystack.includes(t)) hits += t.length >= 2 ? 2 : 1
  }
  return hits
}

const STRONG_EVENT_TYPES = new Set(['约定', '借物', '恩情', '仇怨', '秘密', '身份揭示', '关系转折'])
const MEDIUM_EVENT_TYPES = new Set(['探索', '委托', '物品来历'])

function typePriorityScore(ev) {
  let s = 0
  if (STRONG_EVENT_TYPES.has(ev.type)) s += 18
  else if (MEDIUM_EVENT_TYPES.has(ev.type)) s += 6
  if (ev.importance === '高') s += 10
  return s
}

export class MemoryEngine {
  constructor(archive, readFloor = null) {
    this.archive = {volumes:[],chapters:[],events:[],...archive}
    this.volumeById = new Map((archive.volumes || []).map(v => [v.id, v]))
    this.eventById = new Map((archive.events || []).map(e => [e.id, e]))
    // 正式宿主按需读取聊天。离线原型用独立摘录，不将整线正文复制进记忆或草稿。
    this.floorMap = readFloor ?? new Map(Object.entries(archive.floors || {}).map(([k, v]) => [Number(k), v]))
    this._eventHaystacks = (archive.events || []).filter(ev=>ev.status!=='corrected' &&
      !(ev.floor>archive.currentFloor)).map(ev => ({
      ev,
      hay: `${ev.summary || ''} ${(ev.keywords || []).join(' ')} ${ev.nodeName || ''} ${ev.type || ''} ${ev.note || ''}`
    }))
  }

  // 计算每个检索词在当前事件库里的文档频次与逆文档频次权重（稀有词高权、泛词如“散修/灵石”降权）
  _termStats(terms) {
    const N = Math.max(1, this._eventHaystacks.length)
    const stats = []
    for (const t of terms) {
      let df = 0
      for (const row of this._eventHaystacks) {
        if (row.hay.includes(t)) df++
      }
      const ratio = df / N
      // 稀有词（出现率 < 25%）给高 IDF 权重；泛滥词（> 40%）大幅压低，避免淹没结果
      const idf = Math.log((N + 1) / (df + 1)) + 0.5
      const weight = ratio > 0.4 ? idf * 0.25 : idf * (t.length >= 2 ? 1.4 : 0.8)
      stats.push({ term: t, df, ratio, weight, isSpecific: df > 0 && ratio < 0.25 })
    }
    return stats
  }

  // 获取常驻金字塔（稳定前缀，利于 KV Cache 命中）
  buildStablePyramidText({ maxVolumes = 15, maxActiveChapters = 15 } = {}) {
    const past = this.archive.past
    const vols = (this.archive.volumes || []).slice(past?.through ?? 0).slice(-maxVolumes)
    const activeVolId = this.archive.activeVolumeId || vols.at(-1)?.id
    const activeChapters = (this.archive.chapters || [])
      .filter(c => c.volumeId === activeVolId)
      .slice(-maxActiveChapters)

    const lines = ['## 一、编年卷纲（稳定前情总览 · 仅记主脉）']
    if (past && vols.length<maxVolumes) lines.push(`- [前尘总纲 · 第1至${past.through}卷] ${past.summary}`)
    for (const v of vols) {
      lines.push(`- [第${v.index}卷 · ${v.title}｜${v.floorRange[0]}~${v.floorRange[1]}楼｜${v.era}｜${v.timeSpan}] ${v.summary}`)
    }

    lines.push('')
    lines.push(`## 二、当前卷近期章节纪要（仅常驻当前卷最近 ${activeChapters.length} 章，更早 ${this.archive.chapters.length - activeChapters.length} 章已沉底可检索）`)
    for (const c of activeChapters) {
      lines.push(`- [${c.id} · ${c.title}｜${c.floorRange[0]}~${c.floorRange[1]}楼] ${c.summary}`)
    }
    return {
      text: lines.join('\n'),
      volumeCount: vols.length,
      activeChapterCount: activeChapters.length,
      archivedChapterCount: this.archive.chapters.length - activeChapters.length
    }
  }

  // 规划前本地 JS 零成本预捞原子事件（硬封顶 Top K）
  preRecallEvents({ currentNodeId, currentDomainId, presentNpcIds = [], playerInput = '', limit = 8 } = {}) {
    const inputTerms = normalizeQueryTerms(playerInput)
    const tStats = inputTerms.length ? this._termStats(inputTerms) : []
    const presentSet = new Set(presentNpcIds)
    const scored = []

    for (const { ev, hay } of this._eventHaystacks) {
      let score = 0
      const reasons = []

      const hitNpc = (ev.participants || []).some(p => presentSet.has(p))
      if (hitNpc) {
        score += ev.status === 'active' ? 110 : (ev.importance === '高' ? 60 : 25)
        reasons.push('在场人物关联')
      } else if ((ev.knownBy || []).some(id=>id!=='player' && presentSet.has(id))) {
        score += ev.status==='active' ? 45 : 15
        reasons.push('在场人物知情')
      }

      if (ev.nodeId && ev.nodeId === currentNodeId) {
        score += ev.status === 'active' ? 85 : 22
        reasons.push('当前地点旧事')
      } else if (ev.domainId && ev.domainId === currentDomainId && ev.status === 'active') {
        score += 40
        reasons.push('本州未了事项')
      }

      if (ev.status === 'active' && ev.importance === '高') {
        score += 30
        reasons.push('高优先未了')
      }

      if (tStats.length) {
        let wHit = 0
        for (const ts of tStats) {
          if ((ts.isSpecific || (this._eventHaystacks.length<=8 && ts.term.length>=2)) && hay.includes(ts.term)) wHit += ts.weight
        }
        if (wHit > 0) {
          score += Math.min(110, wHit * 18) + (ev.status === 'active' ? 20 : 0) + typePriorityScore(ev) * 0.5
          reasons.push('稀有词精准命中')
        }
      }

      if (score > 0) scored.push({ ev, score, reasons })
    }

    scored.sort((a, b) => b.score - a.score || b.ev.floor - a.ev.floor)
    return scored.slice(0, limit)
  }

  // 格式化事件条目并附带严格防全知知情提示
  formatEventLine(ev, presentNpcNamesById = {}) {
    const statusLabel = {
      active: '未履行/进行中',
      fulfilled: '已履行/已结清',
      expired: '已失效/已终结',
      corrected: '已更正'
    }[ev.status] || ev.status

    const presentIds = Object.keys(presentNpcNamesById)
    const unaware = presentIds.filter(id => !(ev.knownBy || []).includes(id)).map(id => presentNpcNamesById[id])
    const aware = presentIds.filter(id => (ev.knownBy || []).includes(id)).map(id => presentNpcNamesById[id])

    let visibilityNote = ''
    if (presentIds.length) {
      if (unaware.length && !aware.length) {
        visibilityNote = ` ⚠️[防全知警报：在场的 ${unaware.join('、')} 完全不知此事，严禁透露给其认知或台词]`
      } else if (unaware.length) {
        visibilityNote = ` [知情:${aware.join('、')}；⚠️不知情:${unaware.join('、')}]`
      } else {
        visibilityNote = ` [在场均知情:${aware.join('、')}]`
      }
    }

    const due = ev.dueTime ? `｜期限:${ev.dueTime}` : ''
    const hasRaw = this.floorMap.has(ev.floor) ? '｜可调 get_floor_excerpt 回查原文' : ''
    const who=(ev.knownBy || []).join('、') || '无'
    return `- [${ev.id}｜${ev.floor}楼｜${ev.era || ''}｜${ev.nodeName || ''}｜${ev.type}｜状态:${statusLabel}${due}${hasRaw}｜knownBy:${who}] ${ev.summary}${ev.note?'（'+ev.note+'）':''}${visibilityNote}`
  }

  // 组装单轮给 DeepSeek 规划 Agent 的记忆块（固定封顶）
  assemblePlannerMemory({
    currentNodeId,
    currentDomainId,
    presentNpcIds = [],
    presentNpcNamesById = {},
    presentNpcGradesById = {},
    playerInput = '',
    recentTurns = [],
    eventLimit = 8
  }) {
    const pyramid = this.buildStablePyramidText()
    const milestonesLines = []
    for (const npcId of presentNpcIds) {
      // 旧版基准数据只有 label，限离线规划示例使用。正式档案须验证等级与事件来源。
      const ms = presentNpcGradesById[npcId]
        ? milestonesFor(this,npcId,presentNpcGradesById[npcId])
        : this.archive.npcMilestones?.[npcId]?.filter(m=>m.label && !m.eventIds)
      if (ms?.length) {
        const name = presentNpcNamesById[npcId] || npcId
        milestonesLines.push(`### 在场熟人里程碑 · ${name}（永久精选 ${ms.length} 条，其余历史沉淀在冷库）`)
        for (const m of ms) milestonesLines.push(`- [${m.floor}楼 · ${m.label || '共同经历'}] ${m.text}`)
      }
    }

    const recalled = this.preRecallEvents({
      currentNodeId,
      currentDomainId,
      presentNpcIds,
      playerInput,
      limit: eventLimit
    })

    const dynamicLines = []
    if (milestonesLines.length) dynamicLines.push(...milestonesLines, '')
    dynamicLines.push(`## 三、自动预捞相关事件（自全库 ${this.archive.events.length} 条事件中按硬配额取前 ${recalled.length} 条；若不足请调 search_memory）`)
    if (!recalled.length) {
      dynamicLines.push('- （本轮无直接预捞命中，如有模糊回忆请调用 search_memory / search_chapters）')
    } else {
      for (const { ev, reasons } of recalled) {
        dynamicLines.push(`${this.formatEventLine(ev, presentNpcNamesById)}  (召回:${reasons.join('+')})`)
      }
    }

    if (recentTurns.length) {
      dynamicLines.push('', `## 四、近期干净对话（最近 ${recentTurns.length} 楼）`)
      for (const t of recentTurns) {
        dynamicLines.push(`[第${t.floor}楼 · ${t.time}] 玩家：${t.userText}\n助手摘要：${t.assistantText}`)
      }
    }

    const stableText = pyramid.text
    const dynamicText = dynamicLines.join('\n')
    const fullText = `${stableText}\n\n${dynamicText}`

    return {
      stableText,
      dynamicText,
      fullText,
      stats: {
        ...pyramid,
        totalEventsInArchive: this.archive.events.length,
        preRecalledEvents: recalled.length,
        stableTokens: estimateTokens(stableText),
        dynamicTokens: estimateTokens(dynamicText),
        totalMemoryTokens: estimateTokens(fullText)
      }
    }
  }

  // DeepSeek 工具 ①：检索全量原子事件库（含所有冷库已结清/已失效事件）
  // 优化：① 稀有词 IDF 加权 + 泛词过滤；② 强剧情类型（借物/约定/恩情/仇怨/秘密）与高重要度优先于日常杂务
  searchMemory({ query = '', participant = '', nodeName = '', status = 'all', era = '', limit = 10 } = {}) {
    const terms = normalizeQueryTerms(query)
    const tStats = terms.length ? this._termStats(terms) : []
    const hasSpecificTerm = tStats.some(x => x.isSpecific)
    const out = []

    for (const { ev, hay } of this._eventHaystacks) {
      if (status && status !== 'all' && ev.status !== status) continue
      if (era && ev.era !== era) continue
      if (participant && !(ev.participants || []).includes(participant)) continue
      if (nodeName && !(ev.nodeName || '').includes(nodeName) && !ev.summary.includes(nodeName)) continue

      let score = 0
      if (tStats.length) {
        let weightedHits = 0
        let specificHits = 0
        let anyHit = false
        for (const ts of tStats) {
          if (hay.includes(ts.term)) {
            anyHit = true
            weightedHits += ts.weight
            if (ts.isSpecific) specificHits++
          }
        }
        if (!anyHit) continue
        // 若查询里包含至少一个稀有词，则过滤掉只撞中泛词（如只撞中“散修”）的噪音条
        if (hasSpecificTerm && specificHits === 0) continue
        score += weightedHits * 10
      }

      // 强剧情类型 + 活跃态 + 重要度加权（避免按地点查历史旧账时被近期普通交易杂务挤掉）
      score += typePriorityScore(ev)
      if (ev.status === 'active') score += 16
      // 同分或同档内才轻微偏向较近楼层（最多贡献 +5 分，绝不盖过强剧情事件）
      score += Math.min(5, (ev.floor || 0) / 600)

      out.push({ ev, score })
    }
    out.sort((a, b) => b.score - a.score || b.ev.floor - a.ev.floor)
    return {
      totalMatched: out.length,
      items: out.slice(0, Math.min(15, limit)).map(({ ev }) => ({
        id: ev.id,
        floor: ev.floor,
        time: ev.time,
        era: ev.era,
        nodeName: ev.nodeName,
        type: ev.type,
        status: ev.status,
        dueTime: ev.dueTime || null,
        participants: ev.participants,
        knownBy: ev.knownBy,
        summary: ev.summary,
        ...(ev.note && {note:ev.note}),
        ...(ev.quote && {quote:ev.quote}),
        hasRawExcerpt: this.floorMap.has(ev.floor)
      }))
    }
  }

  // DeepSeek 工具 ②：检索全部历史章节（含已封卷的 150+ 旧章）
  searchChapters({ query = '', era = '', volumeIndex = null, limit = 6 } = {}) {
    const terms = normalizeQueryTerms(query)
    const out = []
    for (const ch of this.archive.chapters || []) {
      const vol = this.volumeById.get(ch.volumeId)
      if (volumeIndex && (vol?.index ?? ch.volumeIndex) !== volumeIndex) continue
      if (era && (ch.era ?? vol?.era) !== era) continue
      let score = 1
      if (terms.length) {
        const hay = `${ch.title} ${ch.summary} ${(ch.keywords || []).join(' ')}`
        const m = scoreTextMatch(hay, terms)
        if (m === 0) continue
        score += m * 10
      }
      out.push({ ch, vol, score })
    }
    out.sort((a, b) => b.score - a.score || b.ch.floorRange[1] - a.ch.floorRange[1])
    return {
      totalMatched: out.length,
      items: out.slice(0, Math.min(10, limit)).map(({ ch, vol }) => ({
        id: ch.id,
        volume: vol ? `第${vol.index}卷·${vol.title}` : ch.volumeIndex ? `第${ch.volumeIndex}卷·未封卷` : ch.volumeId,
        floorRange: ch.floorRange,
        title: ch.title,
        summary: ch.summary
      }))
    }
  }

  // DeepSeek 工具 ③：按楼层精确回查原始对话原文
  getFloorExcerpt({ floor }) {
    const f = this.floorMap.get(Number(floor))
    if (!f) return { found: false, message: `第 ${floor} 楼无独立存档摘录` }
    return { found: true, ...f }
  }
}

export const MEMORY_TOOL_DEFS = [
  {
    type: 'function',
    function: {
      name: 'search_memory',
      description: '检索全存档原子事件账本（涵盖 1~2400 楼全部活跃与已归档事件）。当预捞记忆不足、玩家提起模糊旧事或需核对旧账状态时调用。',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: '关键词（可空格分隔多个，如 "雨夜 断指 茶摊" 或 "合浦城 旧账"）' },
          participant: { type: 'string', description: '可选：人物 ID 或姓名' },
          nodeName: { type: 'string', description: '可选：地点名关键字' },
          status: { type: 'string', enum: ['all', 'active', 'fulfilled', 'expired'], description: '默认 all；只查未了事项传 active' },
          era: { type: 'string', description: '可选：境界阶段，如 炼气 / 筑基 / 金丹 / 元婴' }
        },
        additionalProperties: false
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'search_chapters',
      description: '检索当前分支已总结的章节，含旧卷。纪要只供定位经历，不代表人物知情。',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: '关键词' },
          era: { type: 'string', description: '可选：境界阶段，如 炼气 / 筑基 / 金丹' },
          volumeIndex: { type: 'integer', minimum: 1, description: '可选：指定卷号' }
        },
        additionalProperties: false
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'get_floor_excerpt',
      description: '按楼层号回查原始对话摘录，用于核对当年确切原话、暗语、契约条款。只有先通过事件或章节锁定楼号后才调用。',
      parameters: {
        type: 'object',
        properties: {
          floor: { type: 'integer', description: '目标楼层号，如 186' }
        },
        required: ['floor'],
        additionalProperties: false
      }
    }
  }
]
