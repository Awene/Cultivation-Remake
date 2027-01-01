// 凡界空间图谱核心引擎：加载 17 大地域、1120 节点、125 圈地与 220 条商道水脉，
// 提供坐标距离/方位换算、几何多边形穿透检测与路网 Dijkstra 寻路。

export const G_TO_LI = 2500 // 比例尺基线：1 G ≈ 2,500 里（横跨凡界东西 ~1,350G ≈ 340 万里：凡人/炼气约百年，化神飞遁约一月）
export const TIER_RANK = { 高: 0, 中: 1, 低: 2 }

export const REALM_PROFILES = {
  凡人: { id: '凡人', l1RadiusG: 26, l2MaxNodes: 12, walkLiPerDay: 95, flyLiPerDay: 0, canFly: false, label: '凡人（徒步/车马）' },
  炼气: { id: '炼气', l1RadiusG: 34, l2MaxNodes: 15, walkLiPerDay: 110, flyLiPerDay: 0, canFly: false, label: '炼气（轻身/商舟）' },
  筑基: { id: '筑基', l1RadiusG: 54, l2MaxNodes: 18, walkLiPerDay: 260, flyLiPerDay: 650, canFly: true, label: '筑基（初御法器）' },
  金丹: { id: '金丹', l1RadiusG: 86, l2MaxNodes: 20, walkLiPerDay: 650, flyLiPerDay: 3600, canFly: true, label: '金丹（剑遁千里）' },
  元婴: { id: '元婴', l1RadiusG: 130, l2MaxNodes: 22, walkLiPerDay: 1800, flyLiPerDay: 20000, canFly: true, label: '元婴（瞬息万里）' },
  化神: { id: '化神', l1RadiusG: 185, l2MaxNodes: 24, walkLiPerDay: 5000, flyLiPerDay: 110000, canFly: true, label: '化神（缩地凌虚）' }
}

export function getRealmProfile(realm = '炼气') {
  return REALM_PROFILES[realm] || REALM_PROFILES.炼气
}

export function distG(a, b) {
  return Math.hypot(b[0] - a[0], b[1] - a[1])
}

export function gToLi(g) {
  return Math.max(1, Math.round(g * G_TO_LI))
}

export function formatDistance(g) {
  const li = gToLi(g)
  if (li >= 10000) return `${(li / 10000).toFixed(1)}万里`
  if (li >= 1000) return `${Math.round(li / 100) * 100}里`
  return `${li}里`
}

export function compassDirection(from, to) {
  const dx = to[0] - from[0]
  const dy = to[1] - from[1] // 地图坐标向下为南
  if (Math.hypot(dx, dy) < 0.5) return '同处'
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI // 0=东, 90=南, -90=北
  const dirs = [
    [-11.25, 11.25, '正东'], [11.25, 33.75, '东偏南'], [33.75, 56.25, '东南'], [56.25, 78.75, '南偏东'],
    [78.75, 101.25, '正南'], [101.25, 123.75, '南偏西'], [123.75, 146.25, '西南'], [146.25, 168.75, '西偏南'],
    [-168.75, -146.25, '西北'], [-146.25, -123.75, '北偏西'], [-123.75, -101.25, '正北'], [-101.25, -78.75, '正北'],
    [-78.75, -56.25, '北偏东'], [-56.25, -33.75, '东北'], [-33.75, -11.25, '东偏北']
  ]
  if (deg >= 168.75 || deg < -168.75) return '正西'
  for (const [lo, hi, name] of dirs) {
    if (deg >= lo && deg < hi) return name
  }
  return '正西'
}

export function formatDays(days) {
  if (!Number.isFinite(days) || days <= 0) return '片刻'
  if (days < 0.15) return '约一两个时辰'
  if (days < 0.5) return '约半日'
  if (days < 1.3) return '约1日'
  if (days < 25) return `约${Math.round(days)}日`
  if (days < 340) {
    const months = days / 30
    return months < 2 ? `约${Math.round(days)}日` : `约${months.toFixed(1).replace(/\.0$/, '')}个月`
  }
  const years = days / 365
  if (years < 10) return `约${years.toFixed(1).replace(/\.0$/, '')}年`
  return `约${Math.round(years)}年`
}

function pointInPoly([px, py], poly) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j]
    if (((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi)) {
      inside = !inside
    }
  }
  return inside
}

function segIntersect(a, b, c, d) {
  const ccw = (p, q, r) => (r[1] - p[1]) * (q[0] - p[0]) - (q[1] - p[1]) * (r[0] - p[0])
  const d1 = ccw(a, b, c), d2 = ccw(a, b, d), d3 = ccw(c, d, a), d4 = ccw(c, d, b)
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
}

function segmentCrossesPoly(a, b, poly) {
  if (!poly || poly.length < 3) return false
  if (pointInPoly(a, poly) || pointInPoly(b, poly)) return true
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  if (pointInPoly(mid, poly)) return true
  for (let i = 0; i < poly.length; i++) {
    const c = poly[i], d = poly[(i + 1) % poly.length]
    if (segIntersect(a, b, c, d)) return true
  }
  return false
}

function distPointToSeg(p, a, b) {
  const vx = b[0] - a[0], vy = b[1] - a[1]
  const len2 = vx * vx + vy * vy
  if (len2 < 1e-9) return distG(p, a)
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / len2))
  return distG(p, [a[0] + t * vx, a[1] + t * vy])
}

// 识别具有强环境/飞行/通行警示的圈地关键词
const HAZARD_KEYWORDS = ['陨石', '陨坑', '返祖', '截时', '禁地', '瘴', '腐地', '火山', '血池', '封航', '妖兽', '古战场', '雷', '鬼', '沉渊', '断时']

export function isHazardArea(area) {
  const txt = `${area.name || ''} ${area.desc || ''}`
  return HAZARD_KEYWORDS.some(k => txt.includes(k))
}

export function createWorldGraph(raw) {
  const domains = raw.domains || []
  const nodes = raw.nodes || []
  const junctions = raw.junctions || []
  const areas = raw.areas || []
  const routes = raw.routes || []
  const barriers = raw.barriers || []
  const overland = raw.overland || []

  const domainById = new Map(domains.map(d => [d.id, d]))
  const domainByCode = new Map(domains.map(d => [d.code, d]))
  const domainByName = new Map(domains.map(d => [d.name, d]))

  const nodeById = new Map()
  const junctionById = new Map(junctions.map(j => [j.id, j]))
  const pointCoordOf = (id) => nodeById.get(id)?.coord || junctionById.get(id)?.coord || null
  const pointNameOf = (id) => nodeById.get(id)?.name || (junctionById.has(id) ? '航/河交汇口' : id)
  const nodeByLegacyId = new Map()
  const nodesByName = new Map()
  const nodesByDomain = new Map(domains.map(d => [d.id, []]))

  for (const n of nodes) {
    nodeById.set(n.id, n)
    if (n.legacyId) nodeByLegacyId.set(n.legacyId, n)
    const key = n.name.trim()
    if (!nodesByName.has(key)) nodesByName.set(key, [])
    nodesByName.get(key).push(n)
    if (nodesByDomain.has(n.domainId)) nodesByDomain.get(n.domainId).push(n)
  }

  const areaById = new Map(areas.map(a => [a.id, a]))
  const routeById = new Map(routes.map(r => [r.id, r]))

  // 构建通商/水脉邻接表（adj：正式商路水脉）+ 同陆隐式越野邻接表（overlandAdj：不跨海的近距穿行）
  const adj = new Map([...nodes.map(n => [n.id, []]), ...junctions.map(j => [j.id, []])])
  const overlandAdj = new Map(nodes.map(n => [n.id, []]))
  const crossDomainLinks = new Map(domains.map(d => [d.id, []]))

  for (const [u, v, lenG] of overland) {
    if (!nodeById.has(u) || !nodeById.has(v)) continue
    const base = {
      routeId: 'overland',
      routeName: '陆地穿行/小径',
      routeType: '越野',
      modeTag: '越野穿行',
      lengthG: lenG,
      restricted: false,
      restrictionReason: '',
      isOverland: true
    }
    overlandAdj.get(u).push({ ...base, from: u, to: v })
    overlandAdj.get(v).push({ ...base, from: v, to: u })
  }

  for (const r of routes) {
    const seq = (r.via || []).filter(id => nodeById.has(id) || junctionById.has(id))
    if (seq.length < 2) continue
    // 标注路线上的特殊限制（如渡梭口封航、废弃通道）
    const text = `${r.name} ${r.desc}`
    const restricted = /封航|废弃|断绝|禁行/.test(text)
    const isSea = r.type === '水域'
    const isCave = r.type === '洞穴'
    const modeTag = isSea ? '水/海航' : isCave ? '洞穴/隧道' : '陆路'

    for (let i = 0; i < seq.length - 1; i++) {
      const u = seq[i], v = seq[i + 1]
      if (u === v) continue
      const cu = pointCoordOf(u), cv = pointCoordOf(v)
      if (!cu || !cv) continue
      const segG = Math.max(1, Math.round(distG(cu, cv) * 10) / 10)
      const edgeBase = {
        routeId: r.id,
        routeName: r.name,
        routeType: r.type,
        modeTag,
        lengthG: segG,
        restricted,
        restrictionReason: restricted ? (text.includes('封航') ? '常年封航' : '通道废弃/险阻') : ''
      }
      if (r.flow !== 'reverse') adj.get(u).push({ ...edgeBase, from: u, to: v })
      if (r.flow !== 'forward') adj.get(v).push({ ...edgeBase, from: v, to: u })

      const nu = nodeById.get(u), nv = nodeById.get(v)
      if (nu && nv && nu.domainId !== nv.domainId) {
        crossDomainLinks.get(nu.domainId)?.push({
          exitNodeId: u, exitNodeName: nu.name,
          targetDomainId: nv.domainId, targetDomainName: nv.domain,
          targetNodeId: v, targetNodeName: nv.name,
          routeName: r.name, modeTag, restricted
        })
        crossDomainLinks.get(nv.domainId)?.push({
          exitNodeId: v, exitNodeName: nv.name,
          targetDomainId: nu.domainId, targetDomainName: nu.domain,
          targetNodeId: u, targetNodeName: nu.name,
          routeName: r.name, modeTag, restricted
        })
      }
    }
  }

  // 计算每个大地域最近的 4 个邻接大地域（结合跨州干线 + 中心距离）
  const domainNeighbors = new Map()
  for (const d of domains) {
    const linked = new Set((crossDomainLinks.get(d.id) || []).map(x => x.targetDomainId))
    const list = domains
      .filter(o => o.id !== d.id)
      .map(o => ({
        domain: o,
        linked: linked.has(o.id),
        distG: distG(d.label, o.label),
        dir: compassDirection(d.label, o.label)
      }))
      .sort((a, b) => (b.linked - a.linked) || (a.distG - b.distG))
    domainNeighbors.set(d.id, list)
  }

  // 在混合图（正式商路 1.0x + 同陆近距越野 2.2x + 12G 切换惩罚）上执行 Dijkstra 寻路：
  // - 不在路上的起终点自动完成 A ─[越野]→ A1 ─[官道/海航]→ B1 ─[越野]→ B；
  // - 同陆近邻（如扶桑神木东西两侧）若绕路代价远超 2.2x 穿行，自动走陆地穿行捷径；
  // - 绝不跨海越野；若目标位于无海航孤岛，额外返回「最近可抵出海港」接驳前段。
  function shortestCommercialPath(fromId, toId, options = {}) {
    if (!nodeById.has(fromId) || !nodeById.has(toId)) return null
    if (fromId === toId) return { reachable: true, hops: [], legs: [], totalG: 0, usedRestricted: false, usedOverland: false }
    const blockedRouteIds = new Set(options.blockedRouteIds || [])
    const allowRestricted = Boolean(options.allowRestricted)
    const allowOverland = options.allowOverland !== false
    const overlandMult = options.overlandMult ?? 2.2
    const overlandSwitchPenalty = options.overlandSwitchPenalty ?? 12

    const dist = new Map([[fromId, 0]])
    const prev = new Map()
    const visited = new Set()
    const frontier = new Set([fromId])

    while (frontier.size > 0) {
      let cur = null, best = Infinity
      for (const id of frontier) {
        const d = dist.get(id)
        if (d < best) { best = d; cur = id }
      }
      if (cur === null || cur === toId) break
      frontier.delete(cur)
      visited.add(cur)

      const curPrev = prev.get(cur)
      const list = allowOverland && overlandAdj.has(cur)
        ? (adj.get(cur) || []).concat(overlandAdj.get(cur) || [])
        : (adj.get(cur) || [])

      for (const edge of list) {
        if (blockedRouteIds.has(edge.routeId)) continue
        if (edge.restricted && !allowRestricted) continue
        if (visited.has(edge.to)) continue
        let cost = edge.lengthG
        if (edge.isOverland) {
          // 连续越野只收一次切出路网的固定惩罚，避免多跳小步越野被重复扣罚
          cost = edge.lengthG * overlandMult + (curPrev?.isOverland ? 0 : overlandSwitchPenalty)
        } else if (edge.restricted) {
          cost += 300
        }
        const alt = best + cost
        if (alt < (dist.get(edge.to) ?? Infinity)) {
          dist.set(edge.to, alt)
          prev.set(edge.to, edge)
          frontier.add(edge.to)
        }
      }
    }

    function buildResult(endId) {
      const hops = []
      let cur = endId
      let totalG = 0
      let usedRestricted = false
      let usedOverland = false
      while (cur !== fromId) {
        const e = prev.get(cur)
        hops.push(e)
        totalG += e.lengthG
        if (e.restricted) usedRestricted = true
        if (e.isOverland) usedOverland = true
        cur = e.from
      }
      hops.reverse()

      const legs = []
      for (const h of hops) {
        const last = legs.at(-1)
        const prevWasJunc = last && junctionById.has(last.to)
        const sameOverland = last && last.isOverland && h.isOverland
        if (last && (sameOverland || last.routeId === h.routeId || (prevWasJunc && !last.isOverland && !h.isOverland && last.modeTag === h.modeTag))) {
          last.to = h.to
          last.toName = pointNameOf(h.to)
          last.lengthG = Math.round((last.lengthG + h.lengthG) * 10) / 10
          if (!sameOverland && last.routeId !== h.routeId && !last.routeName.includes(h.routeName)) {
            last.routeName = last.routeName + '→' + h.routeName
          }
          last.via.push(h.to)
        } else {
          legs.push({
            routeId: h.routeId,
            routeName: h.routeName,
            modeTag: h.modeTag,
            isOverland: Boolean(h.isOverland),
            from: h.from,
            fromName: pointNameOf(h.from),
            to: h.to,
            toName: pointNameOf(h.to),
            lengthG: h.lengthG,
            restricted: h.restricted,
            restrictionReason: h.restrictionReason,
            via: [h.from, h.to]
          })
        }
      }
      return { hops, legs, totalG: Math.round(totalG * 10) / 10, usedRestricted, usedOverland }
    }

    if (!prev.has(toId)) {
      if (!allowRestricted) {
        const fallback = shortestCommercialPath(fromId, toId, { ...options, allowRestricted: true })
        if (fallback?.reachable) return { ...fallback, usedRestricted: true }
      }
      // 目标位于无商船直达的孤岛/海底孤域：自动找出从起点可达且距终点最近的“出海接驳点/港口”
      const targetNode = nodeById.get(toId)
      let bestReach = null, bestScore = Infinity
      for (const id of visited) {
        const n = nodeById.get(id)
        if (!n) continue
        const gap = distG(n.coord, targetNode.coord)
        // 略微偏好港口作为出海接驳点
        const score = gap - (n.type === '港口' ? 8 : 0)
        if (score < bestScore) { bestScore = score; bestReach = { node: n, gapG: Math.round(gap * 10) / 10 } }
      }
      const partial = bestReach && bestReach.node.id !== fromId ? buildResult(bestReach.node.id) : { hops: [], legs: [], totalG: 0, usedRestricted: false, usedOverland: false }
      return {
        reachable: false,
        hops: partial.hops,
        legs: partial.legs,
        totalG: partial.totalG,
        usedRestricted: partial.usedRestricted,
        usedOverland: partial.usedOverland,
        seaGap: bestReach ? {
          embarkNodeId: bestReach.node.id,
          embarkNodeName: bestReach.node.name,
          embarkDomain: bestReach.node.domain,
          embarkType: bestReach.node.type,
          gapG: bestReach.gapG
        } : null
      }
    }

    return { reachable: true, ...buildResult(toId) }
  }

  // 直线飞越扫描：检测两点连线沿途经过的大地域、圈地（特别标出禁区/险地）与顺路高重要度大城
  function scanStraightCorridor(fromId, toId) {
    const a = nodeById.get(fromId), b = nodeById.get(toId)
    if (!a || !b) return null
    const totalG = distG(a.coord, b.coord)
    const dir = compassDirection(a.coord, b.coord)

    // 1. 采样直线上 24 个点，按顺序收集经过的大地域序列
    const domSeq = []
    const steps = Math.max(8, Math.min(40, Math.ceil(totalG / 18)))
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const px = a.coord[0] + (b.coord[0] - a.coord[0]) * t
      const py = a.coord[1] + (b.coord[1] - a.coord[1]) * t
      // 找最近节点归属大地域（过滤远海空段，仅距最近节点 <= 36G 视为飞越该域）
      let bestDom = null, bestD = 42
      for (const n of nodes) {
        const d = Math.hypot(n.coord[0] - px, n.coord[1] - py)
        if (d < bestD) { bestD = d; bestDom = n.domainId }
      }
      if (bestDom && domSeq.at(-1) !== bestDom) domSeq.push(bestDom)
    }
    if (domSeq[0] !== a.domainId) domSeq.unshift(a.domainId)
    if (domSeq.at(-1) !== b.domainId) domSeq.push(b.domainId)

    // 2. 扫描直线穿过的圈地（area），区分普通地貌与危险/禁区
    const crossedAreas = []
    for (const ar of areas) {
      if (segmentCrossesPoly(a.coord, b.coord, ar.points)) {
        const cx = ar.points.reduce((s, p) => s + p[0], 0) / ar.points.length
        const cy = ar.points.reduce((s, p) => s + p[1], 0) / ar.points.length
        const progress = totalG > 0.1
          ? ((cx - a.coord[0]) * (b.coord[0] - a.coord[0]) + (cy - a.coord[1]) * (b.coord[1] - a.coord[1])) / (totalG * totalG)
          : 0
        crossedAreas.push({
          id: ar.id,
          name: ar.name,
          domain: ar.domain,
          type: ar.type,
          hazard: isHazardArea(ar),
          desc: ar.desc,
          progress
        })
      }
    }
    crossedAreas.sort((x, y) => x.progress - y.progress)

    // 2b. 扫描直线穿过的不可通行「屏障」
    const crossedBarriers = []
    for (const bar of barriers) {
      let hit = false
      if (bar.kind === 'area') {
        hit = segmentCrossesPoly(a.coord, b.coord, bar.points)
      } else if (bar.points?.length >= 2) {
        for (let i = 0; i < bar.points.length - 1; i++) {
          if (segIntersect(a.coord, b.coord, bar.points[i], bar.points[i + 1])) { hit = true; break }
        }
      }
      if (hit) crossedBarriers.push({ id: bar.id, name: bar.name, desc: bar.desc })
    }

    // 3. 找出直线走廊 28G 内顺路可落脚的高重要度地标（不含起终点本身）
    const waypoints = []
    if (totalG > 25) {
      for (const n of nodes) {
        if (n.id === fromId || n.id === toId || n.tier !== '高') continue
        const perp = distPointToSeg(n.coord, a.coord, b.coord)
        if (perp <= 28) {
          const t = ((n.coord[0] - a.coord[0]) * (b.coord[0] - a.coord[0]) + (n.coord[1] - a.coord[1]) * (b.coord[1] - a.coord[1])) / (totalG * totalG)
          if (t > 0.08 && t < 0.92) {
            waypoints.push({ id: n.id, name: n.name, domain: n.domain, type: n.type, offsetG: Math.round(perp), progress: t })
          }
        }
      }
      waypoints.sort((x, y) => x.progress - y.progress)
    }

    return {
      from: a,
      to: b,
      totalG: Math.round(totalG * 10) / 10,
      totalLi: gToLi(totalG),
      dir,
      domains: domSeq.map(id => domainById.get(id)).filter(Boolean),
      crossedAreas,
      crossedBarriers,
      hazards: crossedAreas.filter(x => x.hazard),
      highWaypoints: waypoints.slice(0, 6)
    }
  }

  return {
    raw,
    realm: raw.realm || { id: 'w_fanjie', code: 'fj', name: '凡界' },
    domains,
    nodes,
    junctions,
    areas,
    routes,
    barriers,
    domainById,
    domainByCode,
    domainByName,
    nodeById,
    junctionById,
    pointCoordOf,
    nodeByLegacyId,
    nodesByName,
    nodesByDomain,
    areaById,
    routeById,
    adj,
    overlandAdj,
    crossDomainLinks,
    domainNeighbors,
    shortestCommercialPath,
    scanStraightCorridor
  }
}
