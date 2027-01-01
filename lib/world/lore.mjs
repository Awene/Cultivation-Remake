// 世界书 v2.1 解析、三层继承、三灯软绿灯扫描与占位兜底层。
// 支持：
// 1. 载入单份或多份 YAML / JSON 域世界书包（见 doc/世界书/样板_04_辰州.yaml），自动校验野外 Q <= 3 红线；
// 2. 大地域(17) → 圈地(125) → 节点(1,121) → 地标 四级环境继承（qi / demographics / npcBias / ecology / tension）；
// 3. 门外(outside) / 门内(inside) 地标分层与当前具体地标按需展开；
// 4. 秘境多场景跃迁层(gm.layers)逐层解锁防剧透（附 preset / blueprint 蓝图）；
// 5. 动态传闻池拼装 + heardByPlayer 防复读 + loreHooks 兜底；
// 6. 规划前「软绿灯」轻量关键词预扫描（仅给 DeepSeek 50~80 字 brief 索引，绝不越权直通 Gemini）。

import { parseYaml } from './yaml-lite.mjs'
import { isNodeHidden } from './tools.mjs'

const REALM_BY_L = ['凡人', '炼气', '筑基', '金丹', '元婴', '化神', '炼虚', '合体', '大乘']

// 规划、正文、结算和楼末展示共用同一份地域与知情筛选。
export function localRumors(node, rows = []) {
  if (!node) return []
  const available = (rows || []).filter(r => {
    if (!r || r.heardByPlayer || (r.status && r.status !== '流传中')) return false
    return r.originNodeId === node.id || r.spreadScope === '全凡界' ||
      (r.spreadScope === '本州' && r.domainId === node.domainId)
  })
  // 新到旧排列。本州与全凡界同题撞车时沿用先传来的那一条。
  return available.filter((r,i)=>!r.title || available.findLastIndex(x=>x.title===r.title)===i).slice(0,3)
}

export function normalizeLoreInput(input) {
  const out = { domains: {}, areas: {}, nodes: {} }
  if (!input) return out
  const list = Array.isArray(input) ? input : [input]
  for (const raw of list) {
    if (!raw) continue
    const pack = typeof raw === 'string' ? parseYaml(raw) : raw
    if (!pack || typeof pack !== 'object') continue
    if (pack.domain?.id) out.domains[pack.domain.id] = pack.domain
    if (pack.domains && typeof pack.domains === 'object') {
      if (Array.isArray(pack.domains)) {
        for (const d of pack.domains) if (d?.id) out.domains[d.id] = d
      } else {
        Object.assign(out.domains, pack.domains)
      }
    }
    if (Array.isArray(pack.areas)) {
      for (const a of pack.areas) if (a?.id) out.areas[a.id] = a
    } else if (pack.areas && typeof pack.areas === 'object') {
      Object.assign(out.areas, pack.areas)
    }
    if (Array.isArray(pack.nodes)) {
      for (const n of pack.nodes) if (n?.id) out.nodes[n.id] = n
    } else if (pack.nodes && typeof pack.nodes === 'object') {
      Object.assign(out.nodes, pack.nodes)
    }
  }
  return out
}

export function validateLorePack(lorePack, graph) {
  const errors = []
  const checkWildQ = (ownerLabel, eco) => {
    if (!eco) return
    for (const item of eco.produce || []) {
      const qs = Array.isArray(item.Q) ? item.Q : [item.Q]
      if (qs.some(q => Number(q) > 3)) {
        errors.push(`${ownerLabel} 野外物产「${item.name}」品质超标 Q=${JSON.stringify(item.Q)}（红线：野外须 <= 3 地品）`)
      }
    }
    for (const b of eco.wildBeasts || []) {
      const qs = Array.isArray(b.Q) ? b.Q : [b.Q]
      if (qs.some(q => Number(q) > 3)) {
        errors.push(`${ownerLabel} 野外妖兽「${b.物种 || b.原型}」品质超标 Q=${JSON.stringify(b.Q)}（红线：野外须 <= 3 地品）`)
      }
    }
  }

  for (const [id, d] of Object.entries(lorePack.domains || {})) {
    if (graph && !graph.domainById.has(id)) errors.push(`未知大域 ID：${id}`)
    checkWildQ(`大域 ${id}`, d.gm?.ecology)
  }
  for (const [id, a] of Object.entries(lorePack.areas || {})) {
    if (graph && !graph.areaById.has(id)) errors.push(`未知圈地 ID：${id}`)
    checkWildQ(`圈地 ${id}`, a.gm?.ecology)
  }
  for (const [id, n] of Object.entries(lorePack.nodes || {})) {
    if (graph && !graph.nodeById.has(id)) errors.push(`未知节点 ID：${id}`)
    checkWildQ(`节点 ${id}`, n.gm?.ecology)
    const seenSites = new Set()
    const studies = n.gm?.studies ?? []
    if (!Array.isArray(studies)) errors.push(`节点 ${id} 现场机缘须为列表`)
    else for (const s of studies) {
      if (!s || typeof s.site !== 'string' || !s.site.trim() || seenSites.has(s.site)
        || (s.place !== undefined && (typeof s.place !== 'string' || !s.place.trim()))
        || (s.rubbing !== undefined && typeof s.rubbing !== 'boolean')
        || Boolean(s.book) === Boolean(s.bookId)) {
        errors.push(`节点 ${id} 现场机缘须有唯一名称、有效地点和唯一书目`)
      }
      seenSites.add(s?.site)
    }
    for (const r of n.roster || []) {
      if (r.mode === 'preset' && (!r.npcId || r.tool || r.args)) {
        errors.push(`节点 ${id} 人物「${r.name}」预设须指定 npcId，不能同时生成蓝图`)
      }
      if (r.mode === 'blueprint' && (!r.tool || !r.args)) {
        errors.push(`节点 ${id} 人物「${r.name}」blueprint 缺少 tool/args`)
      }
    }
  }
  return { ok: errors.length === 0, errors }
}

export function formatDemographicsLine(demo) {
  if (!demo) return ''
  const parts = []
  if (demo.cultivatorDensity) parts.push(`修士密度:${demo.cultivatorDensity}`)
  if (typeof demo.realmCap === 'number') {
    parts.push(`常驻上限:${REALM_BY_L[demo.realmCap] || 'L' + demo.realmCap}(L${demo.realmCap})`)
  }
  if (demo.realmWeights && typeof demo.realmWeights === 'object') {
    const rw = Object.entries(demo.realmWeights)
      .filter(([, v]) => Number(v) > 0)
      .map(([k, v]) => {
        const li = Number(String(k).replace(/^L/i, ''))
        const lbl = Number.isInteger(li) && REALM_BY_L[li] ? REALM_BY_L[li] : k
        return `${lbl}${v}%`
      })
    if (rw.length) parts.push(`境界:${rw.join('/')}`)
  }
  if (demo.races && typeof demo.races === 'object') {
    const rc = Object.entries(demo.races).filter(([, v]) => Number(v) > 0).map(([k, v]) => `${k}${v}%`)
    if (rc.length) parts.push(`种族:${rc.join('/')}`)
  }
  if (demo.raceOrigins && typeof demo.raceOrigins === 'object') {
    const origs = Object.entries(demo.raceOrigins)
      .filter(([, arr]) => Array.isArray(arr) && arr.length)
      .map(([k, arr]) => `${k}[${arr.join('/')}]`)
    if (origs.length) parts.push(`常见原身:${origs.join('、')}`)
  }
  return parts.join('｜')
}

function mergeEcology(list) {
  const produce = []
  const wildBeasts = []
  const seenP = new Set(), seenB = new Set()
  for (const eco of list) {
    if (!eco) continue
    for (const p of eco.produce || []) {
      if (seenP.has(p.name)) continue
      seenP.add(p.name)
      produce.push(p)
    }
    for (const b of eco.wildBeasts || []) {
      const key = `${b.类别 || ''}:${b.物种 || b.原型}`
      if (seenB.has(key)) continue
      seenB.add(key)
      wildBeasts.push(b)
    }
  }
  return { produce, wildBeasts }
}

function mergeCombatEnv(list) {
  const hazards = [], arrays = []
  for (const env of list) {
    if (!env) continue
    for (const h of env.hazards || []) hazards.push(h)
    for (const a of env.arrays || []) arrays.push(a)
  }
  return { hazards, arrays }
}

// 地志保留原文。会话中的蓝图按编目时的身份关联，共用登场目录的 ID 和生成参数。
function bindNpcRosters(nodes, catalog) {
  const byHome = new Map(catalog.map(e => [e.homeNodeId + '/' + e.name, e]))
  for (const node of Object.values(nodes)) {
    if (!node.roster?.length) continue
    const roster = node.roster.map(row => {
      if (row.mode !== 'blueprint') return row
      const entry = byHome.get(node.id + '/' + row.name)
      if (!entry || (row.npcId && row.npcId !== entry.id)) return row
      return { ...row, npcId: entry.id, args: entry.args }
    })
    nodes[node.id] = { ...node, roster }
  }
}

export function createLoreProvider(graph, customLoreInput = {}, npcCatalog) {
  const pack = normalizeLoreInput(customLoreInput)
  if (npcCatalog?.length) bindNpcRosters(pack.nodes, npcCatalog)
  const domainLoreMap = pack.domains
  const areaLoreMap = pack.areas
  const nodeLoreMap = pack.nodes
  const validation = validateLorePack(pack, graph)

  function getDomainLore(domainId) {
    const dom = graph.domainById.get(domainId)
    if (!dom) return null
    const custom = domainLoreMap[domainId]
    if (custom) {
      return {
        domainId: dom.id,
        code: dom.code,
        name: dom.name,
        title: `${dom.code} · ${dom.name}`,
        isPlaceholder: false,
        brief: custom.brief || dom.desc || '',
        overview: custom.public?.overview || custom.overview || custom.brief || dom.desc || '',
        rules: custom.public?.rules || custom.localRules || '',
        loreHooks: custom.public?.loreHooks || [],
        qi: custom.qi || { level: 1.0, element: '均衡' },
        demographics: custom.demographics || null,
        gm: custom.gm || {},
        trigger: custom.trigger || { mode: 'auto', keys: [dom.name] }
      }
    }

    const domNodes = graph.nodesByDomain.get(domainId) || []
    const sects = domNodes.filter(n => n.type === '宗门').map(n => `${n.name}(${n.id})`)
    const cities = domNodes.filter(n => n.type === '城市').map(n => n.name)
    return {
      domainId: dom.id,
      code: dom.code,
      name: dom.name,
      title: `${dom.code} · ${dom.name}`,
      isPlaceholder: true,
      brief: dom.desc || `${dom.name}大地域`,
      overview: dom.desc || `[占位·${dom.name}大域总纲：气候风土、凡人国度与灵气环境待补写]`,
      factions: sects.length
        ? `域内宗门：${sects.join('、')}；主要城池：${cities.slice(0, 5).join('、') || '见域内聚落'}`
        : `无正统宗门坐镇（城池/要地：${cities.slice(0, 5).join('、') || '见域内散落据点'}）`,
      rules: `[占位·${dom.name}通行与风俗规矩]`,
      loreHooks: [],
      qi: { level: 1.0, element: '均衡' },
      demographics: null,
      gm: {},
      trigger: { mode: 'auto', keys: [dom.name] }
    }
  }

  function getAreaLore(areaId) {
    const ar = graph.areaById.get(areaId)
    if (!ar) return null
    const custom = areaLoreMap[areaId]
    if (custom) {
      return {
        areaId: ar.id,
        name: custom.name || ar.name,
        type: custom.type || ar.type,
        isPlaceholder: false,
        brief: custom.brief || ar.desc || '',
        summary: custom.public?.overview || custom.brief || ar.desc || '',
        rules: custom.public?.rules || '',
        qi: custom.qi || null,
        demographics: custom.demographics || null,
        gm: custom.gm || {},
        trigger: custom.trigger || { mode: 'auto', keys: [ar.name] }
      }
    }
    return {
      areaId: ar.id,
      name: ar.name,
      type: ar.type,
      isPlaceholder: true,
      brief: ar.desc || `${ar.name}（${ar.type}圈地）`,
      summary: ar.desc || `[占位·圈地「${ar.name}」的生态、气候与通行风险设定]`,
      rules: '',
      qi: null,
      demographics: null,
      gm: {},
      trigger: { mode: 'auto', keys: [ar.name] }
    }
  }

  // 三层继承合成：大域 → 圈地 → 节点 → 当前地标 qiBonus
  function resolveEffectiveEnv(nodeId, specificPlace = '') {
    const node = graph.nodeById.get(nodeId)
    if (!node) return null
    const domLore = getDomainLore(node.domainId)
    const areaLores = (node.areas || []).map(aid => getAreaLore(aid)).filter(Boolean)
    const custom = nodeLoreMap[nodeId] || null

    let qi = { ...(domLore?.qi || { level: 1.0, element: '均衡' }) }
    let qiSource = `${domLore?.name || ''}基准`
    for (const a of areaLores) {
      if (a.qi) { qi = { ...qi, ...a.qi }; qiSource = `圈地·${a.name}` }
    }
    if (custom?.qi) { qi = { ...qi, ...custom.qi }; qiSource = `节点·${node.name}` }

    const landmarks = custom?.public?.landmarks || []
    const matchedLandmark = specificPlace
      ? landmarks.find(lm => specificPlace.includes(lm.name) || lm.name.includes(specificPlace))
      : null
    if (matchedLandmark && typeof matchedLandmark.qiBonus === 'number') {
      qi = { ...qi, level: Math.round((qi.level + matchedLandmark.qiBonus) * 100) / 100, landmarkBonus: matchedLandmark.qiBonus }
      qiSource += ` + 地标「${matchedLandmark.name}」(+${matchedLandmark.qiBonus})`
    }

    let demographics = domLore?.demographics || null
    let demoSource = domLore?.demographics ? `${domLore.name}基准` : ''
    for (const a of areaLores) {
      if (a.demographics) { demographics = a.demographics; demoSource = `圈地·${a.name}` }
    }
    if (custom?.demographics) { demographics = custom.demographics; demoSource = `节点·${node.name}` }

    const npcBias = custom?.gm?.npcBias || areaLores.find(a => a.gm?.npcBias)?.gm?.npcBias || domLore?.gm?.npcBias || null
    const ecology = mergeEcology([custom?.gm?.ecology, ...areaLores.map(a => a.gm?.ecology), domLore?.gm?.ecology])
    const combatEnv = mergeCombatEnv([custom?.gm?.combatEnv, ...areaLores.map(a => a.gm?.combatEnv)])
    const tension = [...new Set([
      ...(custom?.gm?.tension || []),
      ...areaLores.flatMap(a => a.gm?.tension || []),
      ...(domLore?.gm?.tension || [])
    ])]

    return {
      qi,
      qiSource,
      demographics,
      demoSource,
      demographicsLine: formatDemographicsLine(demographics),
      npcBias,
      ecology,
      combatEnv,
      tension,
      matchedLandmark
    }
  }

  function assembleRumors(node, custom, dynamicRumors = []) {
    const freshDynamic = localRumors(node, dynamicRumors)
    if (freshDynamic.length > 0) {
      return {
        source: 'dynamic',
        items: freshDynamic.map(r => `[动态·${r.spreadScope || '本地'}] ${r.text}`)
      }
    }
    const hooks = custom?.public?.loreHooks || []
    if (hooks.length > 0) {
      return {
        source: 'loreHooks',
        items: hooks.slice(0, 2).map(h => `[古老传说] ${h}`)
      }
    }
    return { source: 'none', items: [] }
  }

  function getNodeLore(nodeId, options = {}) {
    const {
      mode = 'planner',
      isInside = false,
      specificPlace = '',
      secretLayer = 0,
      dynamicRumors = [],
      overrides = {}
    } = options
    const node = graph.nodeById.get(nodeId)
    if (!node) return null
    const ov = overrides.nodes?.[nodeId] || {}
    const custom = nodeLoreMap[nodeId]
    const effectiveName = ov.name || custom?.name || node.name
    const effectiveTier = ov.tier || custom?.tier || node.tier
    const effectiveHidden = isNodeHidden(node,overrides,undefined,custom)
    const statusNote = ov.statusNote || ''
    const env = resolveEffectiveEnv(nodeId, specificPlace)

    if (custom) {
      const allLandmarks = custom.public?.landmarks || []
      const visibleLandmarks = allLandmarks.filter(lm => isInside || lm.visibility !== 'inside')
      const hiddenInsideCount = allLandmarks.filter(lm => lm.visibility === 'inside').length
      const activeLandmark = env.matchedLandmark && (isInside || env.matchedLandmark.visibility !== 'inside')
        ? env.matchedLandmark
        : null

      const allLayers = custom.gm?.layers || []
      const curLayerNum = Math.max(0, Math.min(allLayers.length, Number(secretLayer) || 0))
      const unlockedLayers = curLayerNum > 0 ? allLayers.slice(0, curLayerNum) : []
      const currentLayerObj = curLayerNum > 0 ? allLayers[curLayerNum - 1] : null
      const rumorPack = assembleRumors(node, custom, dynamicRumors)

      return {
        nodeId: node.id,
        name: effectiveName,
        type: node.type,
        template: custom.template || node.type,
        tier: effectiveTier,
        hidden: effectiveHidden,
        isPlaceholder: false,
        statusNote,
        brief: custom.brief || node.desc || '',
        description: custom.brief || node.desc || '',
        overview: custom.public?.overview || '',
        dangerHint: custom.public?.dangerHint || '',
        rules: custom.public?.rules || '',
        landmarks: visibleLandmarks,
        activeLandmark,
        hiddenInsideLandmarkCount: isInside ? 0 : hiddenInsideCount,
        rumors: rumorPack.items,
        rumorSource: rumorPack.source,
        qi: env.qi,
        qiSource: env.qiSource,
        // 秘境按层解锁视图（正文严禁见到未抵达的深层与 BOSS/掉落剧透）
        secretRealm: allLayers.length ? {
          totalLayers: allLayers.length,
          currentLayer: curLayerNum,
          currentLayerScene: currentLayerObj ? {
            layer: currentLayerObj.layer,
            name: currentLayerObj.name,
            difficultyL: currentLayerObj.difficultyL,
            scene: currentLayerObj.scene
          } : null,
          unlockedNames: unlockedLayers.map(l => `第${l.layer}层·${l.name}`)
        } : null,
        // 核心人物公开名录（正文可见已公开身份，不暴露蓝图参数）
        publicRoster: (custom.roster || []).map(r => `${r.role}·${r.name}（${r.summary}）`),
        ...(mode === 'planner' ? {
          demographics: env.demographics,
          demoSource: env.demoSource,
          demographicsLine: env.demographicsLine,
          npcBias: env.npcBias,
          shopCap: custom.gm?.shopCap || null,
          roster: custom.roster || [],
          combatEnv: env.combatEnv,
          ecology: env.ecology,
          tension: env.tension,
          studies: custom.gm?.studies || [],
          gmLayers: allLayers,
          secrets: custom.gm?.secrets || [],
          availableNpcs: custom.gm?.resources?.npcs || [],
          availableItems: custom.gm?.resources?.items || [],
          availableEquipment: custom.gm?.resources?.equipment || []
        } : {})
      }
    }

    // 占位兜底模式（尚未撰写正式世界书的节点）
    const baseDesc = node.desc?.trim() || `${effectiveName}，位于${node.domain}的${node.type}。`
    const rumorPack = assembleRumors(node, null, dynamicRumors)
    if (effectiveTier === '低') {
      return {
        nodeId: node.id,
        name: effectiveName,
        type: node.type,
        template: node.type,
        tier: effectiveTier,
        hidden: effectiveHidden,
        isPlaceholder: true,
        statusNote,
        brief: baseDesc,
        description: baseDesc,
        overview: '',
        rules: '',
        landmarks: [],
        activeLandmark: null,
        hiddenInsideLandmarkCount: 0,
        rumors: rumorPack.items,
        rumorSource: rumorPack.source,
        qi: env.qi,
        qiSource: env.qiSource,
        secretRealm: null,
        publicRoster: [],
        ...(mode === 'planner' ? {
          demographics: env.demographics,
          demoSource: env.demoSource,
          demographicsLine: env.demographicsLine,
          npcBias: env.npcBias,
          shopCap: null,
          roster: [],
          combatEnv: env.combatEnv,
          ecology: env.ecology,
          tension: env.tension,
          gmLayers: [],
          secrets: [],
          availableNpcs: [],
          availableItems: [],
          availableEquipment: []
        } : {})
      }
    }

    const isHigh = effectiveTier === '高'
    return {
      nodeId: node.id,
      name: effectiveName,
      type: node.type,
      template: node.type,
      tier: effectiveTier,
      hidden: effectiveHidden,
      isPlaceholder: true,
      statusNote,
      brief: baseDesc,
      description: baseDesc,
      overview: isHigh
        ? `[占位·高档全景风貌：${effectiveName}的建筑格局、灵气浓度与日常气象]`
        : `[占位·中档风貌：${effectiveName}的典型景致、往来人群与主要产出/险情]`,
      rules: isHigh
        ? `[占位·势力与入内规矩：${effectiveName}由何方主事、外客拜访/交易/禁令条款]`
        : `[占位·通行与交易常识：进入${effectiveName}的常见规矩或风险提示]`,
      landmarks: [],
      activeLandmark: null,
      hiddenInsideLandmarkCount: 0,
      rumors: rumorPack.items.length
        ? rumorPack.items
        : (isHigh
            ? [`[占位·古老传说：关于${effectiveName}的公开传闻]`]
            : [`[占位·传闻：关于${effectiveName}的一则坊间消息]`]),
      rumorSource: rumorPack.items.length ? rumorPack.source : 'placeholder',
      qi: env.qi,
      qiSource: env.qiSource,
      secretRealm: null,
      publicRoster: [],
      ...(mode === 'planner' ? {
        demographics: env.demographics,
        demoSource: env.demoSource,
        demographicsLine: env.demographicsLine,
        npcBias: env.npcBias,
        shopCap: null,
        roster: [],
        combatEnv: env.combatEnv,
        ecology: env.ecology,
        tension: env.tension,
        gmLayers: [],
        secrets: [{ scope: '仅规划可见', text: `[占位·隐藏线索：${effectiveName}的未公开真相或奇遇条件]` }],
        availableNpcs: [`npc_placeholder_${node.id}_1`],
        availableItems: [`item_placeholder_${node.id}_1`],
        availableEquipment: isHigh ? [`equip_placeholder_${node.id}_relic`] : []
      } : {})
    }
  }

  // 软绿灯预扫描：扫描「本轮玩家输入 + 最近 N 轮对话」
  // 仅返回 50~80 字 brief 索引卡喂给 DeepSeek，绝不越权直通 Gemini！
  function scanSoftGreenLight(chatText = '', options = {}) {
    const text = String(chatText || '').trim()
    if (!text) return []
    const {
      excludeIds = new Set(),
      discoveredIds = new Set(),
      overrides = {},
      limit = 6
    } = options
    const exSet = excludeIds instanceof Set ? excludeIds : new Set(excludeIds)
    const discSet = discoveredIds instanceof Set ? discoveredIds : new Set(discoveredIds)

    const hits = []
    function tryMatch({ id, kind, name, domain, keys, excludeKeys = [], brief, hasSecrets = false, hasLayers = false, hasRoster = false, weight = 0 }) {
      if (!id || exSet.has(id)) return
      for (const ex of excludeKeys) {
        if (ex && text.includes(ex)) return
      }
      let bestPos = -1, bestKey = ''
      for (const k of keys) {
        if (!k || k.length < 2) continue
        const pos = text.lastIndexOf(k)
        if (pos > bestPos || (pos === bestPos && pos >= 0 && k.length > bestKey.length)) {
          bestPos = pos
          bestKey = k
        }
      }
      if (bestPos < 0) return
      hits.push({
        id,
        kind,
        name,
        domain: domain || '',
        matchedKey: bestKey,
        lastPos: bestPos,
        keyLen: bestKey.length,
        weight,
        brief: (brief || '').slice(0, 95),
        hasSecrets,
        hasLayers,
        hasRoster
      })
    }

    // 1. 17 大地域
    for (const d of graph.domains) {
      const dl = domainLoreMap[d.id]
      const keys = dl?.trigger?.keys?.length ? dl.trigger.keys : [d.name]
      if (dl?.trigger?.mode === 'spatial_only') continue
      tryMatch({
        id: d.id,
        kind: '大地域',
        name: `${d.code}·${d.name}`,
        domain: d.name,
        keys,
        excludeKeys: dl?.trigger?.excludeKeys,
        brief: dl?.brief || d.desc || `${d.name}大地域`,
        hasSecrets: false,
        weight: 20
      })
    }

    // 2. 地面屏障
    for (const bar of graph.barriers || []) {
      const shortName = bar.name.replace(/(天堑屏障|屏障)$/g, '')
      const keys = shortName && shortName.length >= 2 ? [bar.name, shortName] : [bar.name]
      tryMatch({
        id: bar.id,
        kind: '地面屏障',
        name: bar.name,
        domain: '跨州天堑',
        keys,
        brief: bar.desc || `${bar.name}（陆行不可直越，御空可飞越）`,
        weight: 18
      })
    }

    // 3. 圈地（仅命中具名圈地或已有正式世界书的圈地）
    for (const a of graph.areas) {
      const al = areaLoreMap[a.id]
      if (al?.trigger?.mode === 'spatial_only') continue
      const keys = al?.trigger?.keys?.length ? al.trigger.keys : (a.name.length >= 3 ? [a.name] : [])
      if (!keys.length) continue
      tryMatch({
        id: a.id,
        kind: '圈地',
        name: a.name,
        domain: a.domain,
        keys,
        excludeKeys: al?.trigger?.excludeKeys,
        brief: al?.brief || a.desc || `${a.domain}·${a.name}（${a.type}圈地）`,
        hasSecrets: Boolean(al?.gm?.secrets?.length),
        weight: al ? 16 : 8
      })
    }

    // 4. 节点（低档默认 spatial_only 彻底防误触发；未发现隐蔽点默认闭灯）
    for (const n of graph.nodes) {
      const nl = nodeLoreMap[n.id]
      const ov = overrides.nodes?.[n.id] || {}
      const effTier = ov.tier || nl?.tier || n.tier
      if (isNodeHidden(n,overrides,discSet,nl)) continue
      const trigMode = nl?.trigger?.mode || (effTier === '低' ? 'spatial_only' : 'auto')
      if (trigMode === 'spatial_only') continue
      const effName = ov.name || nl?.name || n.name
      const keys = nl?.trigger?.keys?.length ? [...new Set([effName, ...nl.trigger.keys])] : [effName]
      tryMatch({
        id: n.id,
        kind: nl?.template || n.type,
        name: effName,
        domain: n.domain,
        keys,
        excludeKeys: nl?.trigger?.excludeKeys,
        brief: nl?.brief || n.desc || `${n.domain}·${effName}（${n.type}）`,
        hasSecrets: Boolean(nl?.gm?.secrets?.length),
        hasLayers: Boolean(nl?.gm?.layers?.length),
        hasRoster: Boolean(nl?.roster?.length),
        weight: (nl ? 24 : 10) + (effTier === '高' ? 6 : 2)
      })
    }

    // 按对话中最近提及位置 > 正式世界书权重 > 关键词长度排序
    hits.sort((a, b) => (b.lastPos - a.lastPos) || (b.weight - a.weight) || (b.keyLen - a.keyLen))
    return hits.slice(0, Math.max(1, limit))
  }

  return {
    pack,
    validation,
    getDomainLore,
    getAreaLore,
    getNodeLore,
    resolveEffectiveEnv,
    scanSoftGreenLight,
    hasCustomNodeLore: (id) => Boolean(nodeLoreMap[id]),
    listCustomLoreIds: () => ({
      domains: Object.keys(domainLoreMap),
      areas: Object.keys(areaLoreMap),
      nodes: Object.keys(nodeLoreMap)
    })
  }
}
