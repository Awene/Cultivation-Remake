// AI 空间工具集（供 DeepSeek 规划、DeepSeek 结算与提交脚本直接调用）：
// 1. search_nodes: 检索合法有效的正式节点 ID
// 2. get_location: 读取单个节点的世界书详情（区分规划/正文可见性）
// 3. query_travel: 直线飞遁走廊分析 + 通商路网最短链参考（纯参考，不绑死移动）
// 4. validate_location_update: MVU 落盘三层校验与地域自动纠偏

import { compassDirection, distG, formatDays, formatDistance, getRealmProfile, gToLi, TIER_RANK } from './graph.mjs'

export function isNodeHidden(node, overrides = {}, discoveredSet = new Set(), lore = null) {
  const ov = overrides.nodes?.[node.id]
  const hidden = typeof ov?.hidden === 'boolean' ? ov.hidden : Boolean(node.hidden || lore?.hidden)
  return hidden && !discoveredSet.has(node.id)
}

export function createWorldTools(graph, loreProvider) {
  // “黑市”“瀑布”也是普通名词。仅在完整输入旧名时识别，保留同名地点的歧义保护。
  const oldNames = new Map()
  for (const node of graph.nodes) {
    if (node.alias) oldNames.set(node.alias, oldNames.has(node.alias) ? null : node)
  }

  function namedNode(name, domain = '') {
    const exact = graph.nodesByName.get(name)
    if (exact) return exact.length === 1 ? exact[0] : null
    const former = oldNames.get(name)
    if (!former || (domain && resolveDomainFilter(domain) !== former.domainId)) return null
    return former
  }

  function resolveId(ref) {
    if (!ref || graph.nodeById.has(ref)) return ref
    return namedNode(String(ref).trim())?.id ?? ref
  }

  function resolveDomainFilter(domainInput) {
    if (!domainInput) return null
    const s = String(domainInput).trim()
    if (graph.domainById.has(s)) return graph.domainById.get(s).id
    if (graph.domainByCode.has(s)) return graph.domainByCode.get(s).id
    if (graph.domainByName.has(s)) return graph.domainByName.get(s).id
    const m = /^(\d{2})/.exec(s)
    if (m && graph.domainByCode.has(m[1])) return graph.domainByCode.get(m[1]).id
    for (const d of graph.domains) {
      if (s.includes(d.name)) return d.id
    }
    return null
  }

  // 1. 节点检索工具（规划 & 结算共用）
  function searchNodes(params = {}) {
    const {
      query = '',
      domain = '',
      type = '',
      tier = '',
      nearNodeId = '',
      maxDistanceG = Infinity,
      includeHidden = true,
      discoveredIds = [],
      overrides = {},
      limit = 10
    } = params

    const q = String(query || '').trim().toLowerCase()
    const domId = resolveDomainFilter(domain)
    const origin = nearNodeId ? graph.nodeById.get(resolveId(nearNodeId)) : null
    const discoveredSet = new Set(discoveredIds)

    const hits = []
    for (const node of graph.nodes) {
      const hiddenNow = isNodeHidden(node, overrides, discoveredSet, loreProvider.pack.nodes[node.id])
      if (!includeHidden && hiddenNow) continue
      if (domId && node.domainId !== domId) continue
      if (type && node.type !== type) continue
      const effTier = overrides.nodes?.[node.id]?.tier || node.tier
      if (tier && effTier !== tier) continue

      const dG = origin ? distG(origin.coord, node.coord) : null
      if (origin && dG > maxDistanceG) continue

      const effName = overrides.nodes?.[node.id]?.name || node.name
      let score = 0
      if (q) {
        const idL = node.id.toLowerCase()
        const nameL = effName.toLowerCase()
        const domL = node.domain.toLowerCase()
        const descL = `${node.zone} ${node.desc}`.toLowerCase()
        if (idL === q || nameL === q) score = 100
        else if (node.alias === q) score = 95
        else if (nameL.startsWith(q) || idL.startsWith(q)) score = 75
        else if (nameL.includes(q)) score = 55
        else if (domL.includes(q) && nameL) score = 25
        else if (descL.includes(q)) score = 20
        else continue
      } else {
        score = 10
      }

      hits.push({
        score,
        tierRank: TIER_RANK[effTier] ?? 2,
        dG: dG ?? 99999,
        item: {
          id: node.id,
          name: effName,
          domainId: node.domainId,
          domain: `${graph.domainById.get(node.domainId)?.code || ''} · ${node.domain}`,
          type: node.type,
          tier: effTier,
          hidden: hiddenNow,
          ...(origin ? {
            direction: compassDirection(origin.coord, node.coord),
            distanceG: Math.round(dG * 10) / 10,
            distanceText: formatDistance(dG)
          } : {}),
          summary: (node.desc || '').slice(0, 60)
        }
      })
    }

    hits.sort((a, b) => (b.score - a.score) || (a.tierRank - b.tierRank) || (a.dG - b.dG))
    return {
      total: hits.length,
      items: hits.slice(0, Math.max(1, Math.min(30, limit))).map(h => h.item)
    }
  }

  // 2. 单点世界书读取工具
  function getLocation({ nodeId, mode = 'planner', overrides = {}, discoveredIds = [] } = {}) {
    nodeId = resolveId(nodeId)
    const node = graph.nodeById.get(nodeId)
    if (!node) return { ok: false, error: `未知节点 ID：${nodeId}` }
    const discoveredSet = new Set(discoveredIds)
    const hiddenNow = isNodeHidden(node, overrides, discoveredSet, loreProvider.pack.nodes[node.id])
    if (mode === 'writer' && hiddenNow) {
      return { ok: false, error: `节点 ${nodeId} 尚未被玩家发现，正文阶段禁止直接读取` }
    }
    const lore = loreProvider.getNodeLore(nodeId, { mode, overrides })
    const domLore = loreProvider.getDomainLore(node.domainId)
    const areaLores = (node.areas || []).map(aid => loreProvider.getAreaLore(aid)).filter(Boolean)
    const directEdges = (graph.adj.get(nodeId) || []).filter(e => {
      if (mode !== 'writer') return true
      const target = graph.nodeById.get(e.to)
      return target && !isNodeHidden(target,overrides,discoveredSet,loreProvider.pack.nodes[e.to])
    }).map(e => ({
      routeId: e.routeId,
      routeName: e.routeName,
      modeTag: e.modeTag,
      toId: e.to,
      toName: graph.nodeById.get(e.to)?.name || e.to,
      distanceText: formatDistance(e.lengthG),
      restricted: e.restricted,
      restrictionReason: e.restrictionReason
    }))
    return {
      ok: true,
      node: lore,
      domain: domLore,
      areas: areaLores,
      directRoutes: directEdges
    }
  }

  // 3. 空间行程与路线参考工具（直线飞遁 + 通商通道双参考）
  function queryTravel({ fromNodeId, toNodeId, realm = '炼气', blockedRouteIds = [] } = {}) {
    fromNodeId = resolveId(fromNodeId)
    toNodeId = resolveId(toNodeId)
    const a = graph.nodeById.get(fromNodeId)
    const b = graph.nodeById.get(toNodeId)
    if (!a || !b) {
      return { ok: false, error: `起点或终点节点无效（from=${fromNodeId}, to=${toNodeId}）` }
    }
    const profile = getRealmProfile(realm)
    const corridor = graph.scanStraightCorridor(fromNodeId, toNodeId)
    const commercial = graph.shortestCommercialPath(fromNodeId, toNodeId, { blockedRouteIds })

    // 推算飞遁与常规混合行程耗时（越野段速度按官道 0.6x 估算）
    const flyDays = profile.canFly && profile.flyLiPerDay > 0
      ? corridor.totalLi / profile.flyLiPerDay
      : null
    const commTotalLi = commercial.legs?.length ? gToLi(commercial.totalG) : null
    const commDays = commercial.legs?.length
      ? commercial.legs.reduce((s, l) => s + gToLi(l.lengthG) / (l.isOverland ? profile.walkLiPerDay * 0.6 : profile.walkLiPerDay), 0)
      : null

    // 拼出简明可直接注入模型的人话摘要
    const lines = []
    lines.push(`【行程参考】${a.domain}·${a.name}(${a.id}) → ${b.domain}·${b.name}(${b.id})｜境界：${profile.id}`)
    lines.push(
      `· 直线方位与飞遁：${corridor.dir}，直线约 ${formatDistance(corridor.totalG)}（${corridor.totalG}G）` +
      (flyDays !== null ? `，御空直飞${formatDays(flyDays)}` : `，当前境界尚不能长途御空`)
    )
    if (corridor.domains.length > 0) {
      lines.push(`· 直线飞越域序：${corridor.domains.map(d => d.name).join(' → ')}`)
    }
    if (corridor.crossedBarriers?.length > 0) {
      const bText = corridor.crossedBarriers
        .map(b => `${b.name}${b.desc ? '（' + b.desc.split('。')[0] + '）' : ''}`)
        .join('、')
      if (profile.canFly) {
        lines.push(`· ℹ️ 途经地面屏障：${bText}（陆行/不能飞行者不可直越；当前「${profile.id}」境界可直接御空飞越）`)
      } else {
        lines.push(`· ⛔ 地面屏障阻断：${bText}（当前「${profile.id}」境界尚不能飞行，陆路绝不可直越，须按下方路线绕行）`)
      }
    }
    if (corridor.hazards.length > 0) {
      lines.push(`· ⚠️ 沿线险地/禁区警示：${corridor.hazards.map(h => `${h.domain}·${h.name}`).join('、')}`)
    }
    if (corridor.highWaypoints.length > 0) {
      lines.push(`· 沿线可落脚要地：${corridor.highWaypoints.map(w => `${w.domain}·${w.name}(${w.id})`).join('、')}`)
    }
    if (commercial.reachable && commercial.legs.length > 0) {
      const chain = commercial.legs
        .map(l => `${l.fromName}─[${l.isOverland ? '越野穿行' : `${l.routeName}/${l.modeTag}`}${l.restricted ? '·受限' : ''}]→${l.toName}`)
        .join('；')
      const modeLabel = commercial.usedOverland ? '陆海与越野衔接路线参考' : '常规通商路线参考'
      lines.push(`· ${modeLabel}（约 ${formatDistance(commercial.totalG)}，${formatDays(commDays)}）：${chain}`)
      if (commercial.usedRestricted) {
        lines.push(`· ⚠️ 提示：常规商路须经受限/封航路段，须设法绕行、潜渡或改走御空。`)
      }
    } else if (fromNodeId !== toNodeId) {
      const gap = commercial.seaGap
      if (gap) {
        const preChain = commercial.legs?.length
          ? commercial.legs.map(l => `${l.fromName}─[${l.isOverland ? '越野穿行' : `${l.routeName}/${l.modeTag}`}]→${l.toName}`).join('；')
          : `起点已在 ${gap.embarkDomain}·${gap.embarkNodeName}`
        lines.push(`· 常规接驳参考（至最近出海点，约 ${formatDistance(commercial.totalG)}）：${preChain}`)
        lines.push(`· ⚠️ 末段跨海提示：抵 ${gap.embarkDomain}·${gap.embarkNodeName}(${gap.embarkNodeId}) 后距目标尚隔无航线海域约 ${formatDistance(gap.gapG)}，须自备舟楫、雇船或御空渡海。`)
      } else {
        lines.push(`· 常规通商路线参考：目标孤悬海外，须自备舟楫或御空前往。`)
      }
    }

    return {
      ok: true,
      from: { id: a.id, name: a.name, domainId: a.domainId, domain: a.domain, coord: a.coord },
      to: { id: b.id, name: b.name, domainId: b.domainId, domain: b.domain, coord: b.coord },
      realm: profile.id,
      straight: {
        direction: corridor.dir,
        distanceG: corridor.totalG,
        distanceLi: corridor.totalLi,
        distanceText: formatDistance(corridor.totalG),
        canFly: profile.canFly,
        estimatedFlyDays: flyDays !== null ? Math.round(flyDays * 100) / 100 : null,
        estimatedFlyText: flyDays !== null ? formatDays(flyDays) : '不可长途御空',
        domains: corridor.domains.map(d => ({ id: d.id, code: d.code, name: d.name })),
        barriers: corridor.crossedBarriers || [],
        hazards: corridor.hazards,
        highWaypoints: corridor.highWaypoints
      },
      commercial: {
        reachable: commercial.reachable,
        totalG: commercial.legs?.length ? commercial.totalG : null,
        totalLi: commTotalLi,
        distanceText: commercial.legs?.length ? formatDistance(commercial.totalG) : null,
        estimatedDays: commDays !== null ? Math.round(commDays * 100) / 100 : null,
        estimatedText: commDays !== null ? formatDays(commDays) : null,
        usedRestricted: Boolean(commercial.usedRestricted),
        usedOverland: Boolean(commercial.usedOverland),
        legs: commercial.legs || [],
        seaGap: commercial.seaGap || null
      },
      summaryText: lines.join('\n')
    }
  }

  // 4. MVU 地点字段写入校验与三层纠错（供结算提交脚本使用）
  function validateLocationUpdate(proposal = {}) {
    const rawNode = String(proposal.nodeId ?? proposal.节点 ?? '').trim()
    const rawDomain = String(proposal.domain ?? proposal.地域 ?? '').trim()
    const specificPlace = String(proposal.specificPlace ?? proposal.具体地点 ?? '').trim()

    if (!rawNode) {
      return { ok: false, error: '缺少必填字段「节点」（须为合法正式节点 ID，如 loc_fj_04_001）', candidates: [] }
    }

    // 优先正式编号，其次旧编号、正式地名、限定州内的旧名。只改完整旧名，保留具体场所描述。
    const official = graph.nodeById.get(rawNode)
    const legacy = graph.nodeByLegacyId.get(rawNode)
    const node = official || legacy || namedNode(rawNode, rawDomain)
    if (node) {
      const dom = graph.domainById.get(node.domainId)
      const officialDomain = `${dom.code} · ${dom.name}`
      const repairs = []
      if (!official) repairs.push(`已将${legacy ? '旧编辑器编号' : '地名'}「${rawNode}」自动映射为正式节点 ID「${node.id}」`)
      if (rawDomain && rawDomain !== officialDomain && rawDomain !== dom.name) {
        repairs.push(`地域已按节点归属自动校正为「${officialDomain}」`)
      }
      const oldPlace = specificPlace && specificPlace === node.alias
      if (oldPlace) repairs.push(`具体地点已恢复正式名称「${node.name}」`)
      return {
        ok: true,
        repaired: repairs.length > 0,
        repairNote: repairs.join('。'),
        value: {
          世界: graph.realm.name,
          地域: officialDomain,
          节点: node.id,
          节点名: node.name,
          具体地点: oldPlace ? node.name : specificPlace || node.name
        }
      }
    }

    // 情况 C：第 2 层 Agent 修复——拒绝脏 ID，返回最相近的合法候选供结算 AI 修正
    const fuzzy = searchNodes({ query: rawNode, domain: rawDomain, limit: 5, includeHidden: true })
    const fallback = fuzzy.items.length > 0
      ? fuzzy.items
      : (rawDomain ? searchNodes({ domain: rawDomain, tier: '高', limit: 5, includeHidden: true }).items : [])

    return {
      ok: false,
      error: `无效的节点 ID「${rawNode}」，未在凡界正式节点表中找到对应条目。请调用 search_nodes 或从下方候选中选用合法节点 ID。`,
      candidates: fallback.map(c => ({ id: c.id, name: c.name, domain: c.domain, type: c.type }))
    }
  }

  return { searchNodes, getLocation, queryTravel, validateLocationUpdate }
}
