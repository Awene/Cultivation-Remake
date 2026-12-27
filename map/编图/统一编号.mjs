// node 编图/统一编号.mjs [导出设计.json] [--dry-run]
// 支持两种输入源：
// 1. 显式传入编辑器「导出设计」生成的 .json 文件（或存在默认落盘 编图/最新设计稿.json），已校正的工程直接编译；
// 2. 若未传文件且无 最新设计稿.json，则从编辑器默认静态工程加载。
//
// 产物：
// - 编图/编号映射.json（永久锁定表：旧 ID <-> 正式 worldId，永不重排已有编号、删除空号不复用）
// - 编图/大域与编号.js（编辑器运行时注册表）
// - 编图/凡界图谱.json（游戏运行时 world_graph，含节点、圈地包含关系、吸附拓扑边与体检报告）
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const mapRoot = fileURLToPath(new URL('..', import.meta.url))
const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')

const rawArgs = process.argv.slice(2)
const dryRun = rawArgs.includes('--dry-run')
const inputArg = rawArgs.find(a => !a.startsWith('--'))
const resolvedInput = inputArg ? path.resolve(process.cwd(), inputArg) : ''

process.chdir(mapRoot)

const DOMAINS = [
  { id: 'dom_fj_01', code: '01', name: '赤州', group: '西陆', legacyIds: [1, 3], label: [520, 332], desc: '十日坠火成烬的西漠荒原与落日群岛，拜火坛与古文明太阳金字塔遗墟所在。' },
  { id: 'dom_fj_02', code: '02', name: '槎州', group: '西陆', legacyIds: [2], label: [604, 206], desc: '巨木倒木岭灵族秘境与塞外九曲胡杨大草原。' },
  { id: 'dom_fj_03', code: '03', name: '锦州', group: '西陆', legacyIds: [4], label: [776, 312], desc: '雪岭西麓、黄土层金梯田、锦川河网与闻弦湖文教商贸腹地。' },
  { id: 'dom_fj_04', code: '04', name: '辰州', group: '西陆', legacyIds: [5, 6], label: [962, 232], desc: '天玄剑宗统辖的北辰凡国、极昼寒原、泠川农原与东岬军前。' },
  { id: 'dom_fj_05', code: '05', name: '梁州', group: '西陆', legacyIds: [7, 8], label: [548, 494], desc: '云梁合境，问道仙宗、千机门、萝武门三宗鼎立与西南海角。' },
  { id: 'dom_fj_06', code: '06', name: '星州', group: '西陆', legacyIds: [9, 10], label: [614, 704], desc: '星蚀宗、沉星大泽与候潮群岛，星渊落星成海。' },
  { id: 'dom_fj_07', code: '07', name: '沧洲', group: '内海', legacyIds: [11, 12], label: [736, 548], desc: '纯海底碧落珊瑚国（鱼人族）与沧渊星纱国（水母族）。' },
  { id: 'dom_fj_08', code: '08', name: '临洲', group: '内海', legacyIds: [13, 14, 16], label: [918, 476], desc: '天下商海与情报枢纽临渊城（合欢宗、天衍楼）、珠帘碎岛与双月断璧旧庭。' },
  { id: 'dom_fj_09', code: '09', name: '霜洲', group: '内海', legacyIds: [15], label: [1032, 392], desc: '广寒宫独踞的霜花雪岳冰岛与沉月双屿。' },
  { id: 'dom_fj_10', code: '10', name: '荒洲', group: '内海', legacyIds: [17], label: [1016, 626], desc: '截时大阵失控畸变为万物返祖的太古恐龙禁地群岛，全境零宗门零凡人。' },
  { id: 'dom_fj_11', code: '11', name: '青州', group: '东陆', legacyIds: [18, 19, 21, 22, 23], label: [1458, 368], desc: '渡梭前线、千形宗、绫国锦圩、青丘狐庭、封闭的五毒教南林及东北海岸离岛。' },
  { id: 'dom_fj_12', code: '12', name: '苍州', group: '东陆', legacyIds: [20, 24], label: [1274, 466], desc: '梧桐火庭落凤一族与万妖古域七大妖族共治之地。' },
  { id: 'dom_fj_13', code: '13', name: '泽州', group: '东陆', legacyIds: [25], label: [1378, 580], desc: '云梦泽烟波大泽、九汊巫盟与湖心湘灵阁。' },
  { id: 'dom_fj_14', code: '14', name: '旸洲', group: '东陆', legacyIds: [26, 27], label: [1508, 692], desc: '东海日出旸谷所照的扶桑神木半岛与蓬莱仙宗群岛。' },
  { id: 'dom_fj_15', code: '15', name: '丹州', group: '南陆', legacyIds: [28, 29], label: [1288, 668], desc: '中南琉璃地火雪山、琉璃丹宗百草药海与青鸟门瑶池连湖。' },
  { id: 'dom_fj_16', code: '16', name: '琼州', group: '南陆', legacyIds: [33, 34], label: [1174, 832], desc: '琥珀松林原、雪鹿部族与极光忘情雪原玉女宗。' },
  { id: 'dom_fj_17', code: '17', name: '梵洲', group: '南陆', legacyIds: [30, 31, 32, 35], label: [1016, 758], desc: '菩提禅宗烟雨南朝、幽冥府不死腐地火山、血莲密教大祀雪岭与海外断时孤岛。' }
]

const legacyToDom = new Map()
const domByCode = new Map()
for (const d of DOMAINS) {
  domByCode.set(d.code, d)
  for (const lid of d.legacyIds) legacyToDom.set(lid, d)
}

// 读取 ATLAS.rle 做精确像素和螺旋最近陆地搜索
const rawAtlas = fs.readFileSync('编图/底图.js', 'utf8')
const atlas = JSON.parse(rawAtlas.slice(rawAtlas.indexOf('{'), rawAtlas.lastIndexOf('}') + 1))
const rW = 3840, rH = 2266
const tagData = Buffer.from(atlas.rle, 'base64').toString('binary')
const tagMap = new Uint8Array(rW * rH)
let off = 0
for (let i = 0; i < tagData.length; i += 3) {
  const count = tagData.charCodeAt(i + 1) * 256 + tagData.charCodeAt(i + 2)
  tagMap.fill(tagData.charCodeAt(i), off, off + count)
  off += count
}

function landRegionAt([x, y]) {
  const i = Math.floor((x - 211) * 2.4), j = Math.floor((y - 39) * 2.4)
  if (i < 0 || j < 0 || i >= rW || j >= rH) return 0
  return tagMap[j * rW + i]
}

function nearestLandRegion([x, y]) {
  const exact = landRegionAt([x, y])
  if (exact) return exact
  const cx = Math.floor((x - 211) * 2.4), cy = Math.floor((y - 39) * 2.4)
  for (let r = 2; r <= 320; r += 2) {
    const step = Math.max(2, Math.floor(r / 12))
    for (let dx = -r; dx <= r; dx += step) {
      for (const dy of [-r, r]) {
        const ix = cx + dx, iy = cy + dy
        if (ix >= 0 && iy >= 0 && ix < rW && iy < rH) {
          const v = tagMap[iy * rW + ix]
          if (v) return v
        }
      }
    }
    for (let dy = -r; dy <= r; dy += step) {
      for (const dx of [-r, r]) {
        const ix = cx + dx, iy = cy + dy
        if (ix >= 0 && iy >= 0 && ix < rW && iy < rH) {
          const v = tagMap[iy * rW + ix]
          if (v) return v
        }
      }
    }
  }
  return 0
}

for (const d of DOMAINS) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const lid of d.legacyIds) {
    const r = atlas.regions.find(q => q.id === lid)
    if (!r) continue
    x0 = Math.min(x0, r.box[0]); y0 = Math.min(y0, r.box[1])
    x1 = Math.max(x1, r.box[2]); y1 = Math.max(y1, r.box[3])
  }
  d.box = [Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1)]
}

function centerOfGeom(g) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const [x, y] of g.points) {
    if (x < x0) x0 = x; if (y < y0) y0 = y
    if (x > x1) x1 = x; if (y > y1) y1 = y
  }
  return [(x0 + x1) / 2, (y0 + y1) / 2]
}

function resolvePointDomain(item) {
  // 若作者在编辑器中显式保存了 domainCode，优先尊重
  if (item.domainCode && domByCode.has(item.domainCode)) return domByCode.get(item.domainCode)
  const id = item.id || ''
  const zone = item.zone || ''
  const pt = item.reference?.centerG || centerOfGeom(item.geom)
  if (id.startsWith('canghai-')) return legacyToDom.get(11)
  if (id.startsWith('linyuan-') || id.startsWith('duanbi-')) return legacyToDom.get(16)
  if (id.startsWith('guanghan-')) return legacyToDom.get(15)
  if (id.startsWith('fanzu-')) return legacyToDom.get(17)
  if (id.startsWith('fusang-')) return legacyToDom.get(26)
  if (id.startsWith('yunmeng-')) return legacyToDom.get(25)
  if (id.startsWith('wanyao-')) return legacyToDom.get(24)
  if (id.startsWith('dangu-')) return legacyToDom.get(28)
  if (id.startsWith('yunv-')) return legacyToDom.get(33)
  if (id.startsWith('xianmi-')) return legacyToDom.get(30)
  if (id.startsWith('abyss-')) return legacyToDom.get(9)
  if (id.startsWith('liang-')) return legacyToDom.get(8)
  if (id.startsWith('beichen-')) return legacyToDom.get(5)
  if (id.startsWith('west04-')) return legacyToDom.get(4)
  if (id.startsWith('xilu-02')) return legacyToDom.get(2)
  if (id.startsWith('xilu-01') || id.startsWith('xilu-03')) return legacyToDom.get(3)
  if (id.startsWith('strait-')) {
    if (zone.startsWith('06 ')) return legacyToDom.get(6)
    return legacyToDom.get(19)
  }
  const exact = landRegionAt(pt)
  if (exact) return legacyToDom.get(exact)
  const near = nearestLandRegion(pt)
  if (near) return legacyToDom.get(near)
  return DOMAINS[0]
}

function pointInPoly([px, py], poly) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j]
    if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi + 1e-12) + xi)) {
      inside = !inside
    }
  }
  return inside
}

// 决定数据源：CLI 参数 > 编图/最新设计稿.json > 默认编辑器静态态
const defaultExportPath = '编图/最新设计稿.json'
let sourceLabel = ''
let data
if (resolvedInput) {
  if (!fs.existsSync(resolvedInput)) throw new Error('找不到指定的设计 JSON 文件：' + resolvedInput)
  data = JSON.parse(fs.readFileSync(resolvedInput, 'utf8'))
  sourceLabel = resolvedInput
} else if (fs.existsSync(defaultExportPath)) {
  data = JSON.parse(fs.readFileSync(defaultExportPath, 'utf8'))
  sourceLabel = path.resolve(defaultExportPath)
}
// 旧全图从命令行编译也要经过同一轮迁移，否则会用旧稿覆盖已补齐的地点和交通线。
// 只在隔离的浏览器内存中转换，不改原始 JSON，也不改作者日常浏览器的存档。
const oldAtlas = data?.packs?.includes('barrier-juexingling-v1') &&
  !data.packs.includes('fanjie-17-formal-20261227') && data.items?.some(d => d.id === 'canghai-eaststeps12')
if (!sourceLabel || oldAtlas) {
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try {
    const p = await browser.newPage()
    const href = new URL('../凡界舆图编辑器.html', import.meta.url).href
    await p.goto(href)
    await p.waitForFunction(() => typeof loaded !== 'undefined' && loaded && typeof handoff === 'function')
    data = await p.evaluate(raw => {
      if (raw) doc = alignAtlas(validate(raw))
      return handoff()
    }, data ?? null)
    sourceLabel = oldAtlas ? sourceLabel + '（已在内存中校正）' : '编辑器默认静态工程'
  } finally {
    await browser.close()
  }
}

if (!Array.isArray(data?.items)) throw new Error('无效的编辑器导出 JSON：缺少 items 数组')

const lockPath = '编图/编号映射.json'
const existingLock = fs.existsSync(lockPath)
  ? JSON.parse(fs.readFileSync(lockPath, 'utf8'))
  : { version: 1, realm: 'fj', items: {} }

const placed = data.items.filter(d => d.geom && d.type !== '批注')
const isBarrierItem = d => d.type === '屏障' || (d.geom?.kind !== 'point' && (d.name || '').trim() === '屏障')
const barrierItems = placed.filter(isBarrierItem)
const points = placed.filter(d => d.geom.kind === 'point' && !isBarrierItem(d))
const lines = placed.filter(d => d.geom.kind === 'line' && !isBarrierItem(d))
const areas = placed.filter(d => d.geom.kind === 'area' && !isBarrierItem(d))

const degreeMap = new Map()
for (const pt of points) degreeMap.set(pt.id, 0)
for (const ln of lines) {
  const touched = new Set()
  for (const p of ln.geom.points) {
    let bestId = null, bestD = 5.5
    for (const pt of points) {
      const d = Math.hypot(pt.geom.points[0][0] - p[0], pt.geom.points[0][1] - p[1])
      if (d < bestD) { bestD = d; bestId = pt.id }
    }
    if (bestId) touched.add(bestId)
  }
  for (const id of touched) degreeMap.set(id, (degreeMap.get(id) || 0) + 1)
}

function defaultTier(item) {
  if (item.geom.kind !== 'point') return '中'
  const t = item.type
  const deg = degreeMap.get(item.id) || 0
  if (t === '宗门' || t === '城市') return '高'
  if (t === '港口' && deg >= 2) return '高'
  if (t === '秘境' && (item.geom.radiusG || 0) >= 5.2) return '高'
  if (['港口', '秘境', '遗迹', '矿藏', '山川', '洞穴'].includes(t)) return '中'
  if (t === '聚落' && (deg >= 2 || (item.geom.radiusG || 0) >= 4.6)) return '中'
  if (t === '水域' && deg >= 1) return '中'
  return '低'
}

const typeOrder = ['宗门', '城市', '港口', '秘境', '聚落', '遗迹', '山川', '水域', '矿藏', '洞穴', '物产', '猎场', '妖兽', '商路', '其他']
const tierOrder = { 高: 0, 中: 1, 低: 2 }

const itemDomain = new Map()
for (const pt of points) itemDomain.set(pt.id, resolvePointDomain(pt))
for (const ar of areas) itemDomain.set(ar.id, resolvePointDomain(ar))
for (const ln of lines) {
  const doms = new Set()
  for (const p of [ln.geom.points[0], ln.geom.points.at(-1)]) {
    const r = nearestLandRegion(p)
    if (r) doms.add(legacyToDom.get(r).code)
  }
  if (doms.size === 1) {
    itemDomain.set(ln.id, domByCode.get([...doms][0]))
  } else {
    itemDomain.set(ln.id, { id: 'dom_fj_00', code: '00', name: '跨州干线' })
  }
}

// 统计所有已被占用的最大序号（含已删除条目留存记录，永不复用空号）
const maxSeq = new Map()
const usedWorldIds = new Set()
for (const rec of Object.values(existingLock.items)) {
  if (rec.worldId) usedWorldIds.add(rec.worldId)
  const m = /^(loc|area|route)_fj_(\d{2})_(\d{3})$/.exec(rec.worldId || '')
  if (m) {
    const k = `${m[1]}_${m[2]}`
    maxSeq.set(k, Math.max(maxSeq.get(k) || 0, Number(m[3])))
    continue
  }
  const mb = /^bar_fj_(\d{3})$/.exec(rec.worldId || '')
  if (mb) maxSeq.set('bar_00', Math.max(maxSeq.get('bar_00') || 0, Number(mb[1])))
}
function nextSeq(prefix, domCode) {
  const k = `${prefix}_${domCode}`
  let n = (maxSeq.get(k) || 0) + 1
  let cand = `${prefix}_fj_${domCode}_${String(n).padStart(3, '0')}`
  while (usedWorldIds.has(cand)) {
    n++
    cand = `${prefix}_fj_${domCode}_${String(n).padStart(3, '0')}`
  }
  maxSeq.set(k, n)
  usedWorldIds.add(cand)
  return cand
}

const newItemsAssigned = []
function assignGroup(list, prefix) {
  const sorted = list.slice().sort((a, b) => {
    const da = itemDomain.get(a.id).code, db = itemDomain.get(b.id).code
    if (da !== db) return da.localeCompare(db)
    const ta = tierOrder[a.tier || defaultTier(a)] ?? 9, tb = tierOrder[b.tier || defaultTier(b)] ?? 9
    if (ta !== tb) return ta - tb
    const oa = typeOrder.indexOf(a.type), ob = typeOrder.indexOf(b.type)
    if (oa !== ob) return (oa === -1 ? 99 : oa) - (ob === -1 ? 99 : ob)
    return (a.name || '').localeCompare(b.name || '', 'zh-CN') || a.id.localeCompare(b.id)
  })
  for (const item of sorted) {
    const dom = itemDomain.get(item.id)
    const prev = existingLock.items[item.id]
    const explicitTier = ['高', '中', '低'].includes(item.tier) ? item.tier : null
    const explicitHidden = typeof item.hidden === 'boolean' ? item.hidden : null

    if (prev && prev.worldId) {
      prev.name = item.name
      prev.type = item.type
      prev.domainId = dom.id
      prev.domainCode = dom.code
      prev.domainName = dom.name
      if (explicitTier) prev.tier = explicitTier
      else if (!prev.tier) prev.tier = defaultTier(item)
      if (explicitHidden !== null) prev.hidden = explicitHidden
      continue
    }

    // 若编辑器已现场生成合法且未冲突的 worldId，沿用它；否则顺序分配
    let worldId = ''
    if (typeof item.worldId === 'string' && new RegExp(`^${prefix}_fj_\\d{2}_\\d{3}$`).test(item.worldId) && !usedWorldIds.has(item.worldId)) {
      worldId = item.worldId
      usedWorldIds.add(worldId)
      const m = /^(loc|area|route)_fj_(\d{2})_(\d{3})$/.exec(worldId)
      if (m) {
        const k = `${m[1]}_${m[2]}`
        maxSeq.set(k, Math.max(maxSeq.get(k) || 0, Number(m[3])))
      }
    } else {
      worldId = nextSeq(prefix, dom.code)
    }

    const rec = {
      worldId,
      kind: item.geom.kind,
      name: item.name,
      type: item.type,
      domainId: dom.id,
      domainCode: dom.code,
      domainName: dom.name,
      tier: explicitTier || defaultTier(item),
      hidden: explicitHidden ?? false
    }
    existingLock.items[item.id] = rec
    newItemsAssigned.push(`${rec.worldId} ${rec.domainName}·${rec.name}(${rec.type}/${rec.tier})`)
  }
}

assignGroup(points, 'loc')
assignGroup(areas, 'area')
assignGroup(lines, 'route')

// 只将曾公开使用过的旧地名带入图谱。编辑器曾用的「道路」「湖泊」等草稿名不作别名。
const formerPointNames = new Map([['loc_fj_03_056', '瀑布'], ['loc_fj_04_062', '黑市']])
const graphNodes = points.map(pt => {
  const meta = existingLock.items[pt.id]
  const coord = pt.geom.points[0].map(n => Math.round(n * 100) / 100)
  const inAreas = areas
    .filter(ar => pointInPoly(coord, ar.geom.points))
    .map(ar => existingLock.items[ar.id].worldId)
  return {
    id: meta.worldId,
    legacyId: pt.id,
    name: pt.name.trim(),
    ...(formerPointNames.has(meta.worldId) ? { alias: formerPointNames.get(meta.worldId) } : {}),
    type: pt.type,
    domainId: meta.domainId,
    domain: meta.domainName,
    tier: meta.tier,
    hidden: !!meta.hidden,
    coord,
    areas: inAreas,
    zone: pt.zone || '',
    desc: pt.desc || ''
  }
})

const graphAreas = areas.map(ar => {
  const meta = existingLock.items[ar.id]
  return {
    id: meta.worldId,
    legacyId: ar.id,
    name: ar.name.trim(),
    type: ar.type,
    domainId: meta.domainId,
    domain: meta.domainName,
    desc: ar.desc || '',
    points: ar.geom.points.map(p => p.map(n => Math.round(n * 100) / 100))
  }
})

const TRAFFIC_TYPES = new Set(['商路', '水域', '洞穴'])

function distToSeg(p, a, b) {
  const vx = b[0] - a[0], vy = b[1] - a[1]
  const l2 = vx * vx + vy * vy
  if (l2 < 1e-9) return { d: Math.hypot(p[0] - a[0], p[1] - a[1]), proj: a, t: 0 }
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / l2))
  const proj = [a[0] + t * vx, a[1] + t * vy]
  return { d: Math.hypot(p[0] - proj[0], p[1] - proj[1]), proj, t }
}

function snapNode(p, maxDist = 5.5) {
  let best = null, bestD = maxDist
  for (const n of graphNodes) {
    const d = Math.hypot(n.coord[0] - p[0], n.coord[1] - p[1])
    if (d < bestD) { bestD = d; best = n }
  }
  return best
}

function polylineLen(pts) {
  let s = 0
  for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
  return Math.round(s * 100) / 100
}

// 1. 仅对真实交通线（商路/水域/洞穴）构建路径拓扑；长城/熔岩等非通行线不进入拓扑且不报未吸附
const trafficLines = lines.filter(ln => TRAFFIC_TYPES.has(ln.type))

// 2. 自动识别跨线 T 字交汇点 / 海航分叉 / 河道汇流，合成虚拟交汇点 junc_fj_NNN
const graphJunctions = []
function getOrCreateJunction(coord) {
  for (const j of graphJunctions) {
    if (Math.hypot(j.coord[0] - coord[0], j.coord[1] - coord[1]) <= 6.0) return j
  }
  const j = {
    id: 'junc_fj_' + String(graphJunctions.length + 1).padStart(3, '0'),
    coord: coord.map(n => Math.round(n * 100) / 100)
  }
  graphJunctions.push(j)
  return j
}

for (const ln of trafficLines) {
  for (const endPt of [ln.geom.points[0], ln.geom.points.at(-1)]) {
    if (snapNode(endPt, 8.5)) continue
    let bestHit = null, bestD = 5.5
    for (const other of trafficLines) {
      if (other.id === ln.id) continue
      const opts = other.geom.points
      for (let i = 0; i < opts.length - 1; i++) {
        const res = distToSeg(endPt, opts[i], opts[i + 1])
        if (res.d < bestD) { bestD = res.d; bestHit = res.proj }
      }
    }
    if (bestHit) getOrCreateJunction(bestHit)
  }
}

function snapJunction(p, maxDist = 6.0) {
  let best = null, bestD = maxDist
  for (const j of graphJunctions) {
    const d = Math.hypot(j.coord[0] - p[0], j.coord[1] - p[1])
    if (d < bestD) { bestD = d; best = j }
  }
  return best
}

// 3. 沿每条交通折线按行进顺序收集全部命中的真实节点与虚拟交汇点（含落在折线段上的 T 字交汇点）
const unSnappedRoutes = []
const graphRoutes = trafficLines.map(ln => {
  const meta = existingLock.items[ln.id]
  const pts = ln.geom.points
  const orderedHits = []

  // 计算每个折点的累计弧长，确保线段中段插进来的虚拟交汇点严格按沿线先后排序
  const cumLen = [0]
  for (let i = 1; i < pts.length; i++) {
    cumLen.push(cumLen[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  }

  for (let i = 0; i < pts.length; i++) {
    const isEnd = i === 0 || i === pts.length - 1
    const hitNode = snapNode(pts[i], isEnd ? 8.5 : 5.5)
    if (hitNode) {
      orderedHits.push({ pos: cumLen[i], id: hitNode.id })
    } else {
      const hitJunc = snapJunction(pts[i], isEnd ? 7.0 : 5.5)
      if (hitJunc) orderedHits.push({ pos: cumLen[i], id: hitJunc.id })
    }
    if (i < pts.length - 1) {
      const segLen = cumLen[i + 1] - cumLen[i]
      for (const j of graphJunctions) {
        const res = distToSeg(j.coord, pts[i], pts[i + 1])
        if (res.d <= 5.5) {
          orderedHits.push({ pos: cumLen[i] + res.t * segLen, id: j.id })
        }
      }
    }
  }
  orderedHits.sort((a, b) => a.pos - b.pos)
  // 河口弯折时，相邻几段会反复擦过同一个交汇点。已接在端点的交汇点只记一次。
  const startHit = snapNode(pts[0], 8.5) || snapJunction(pts[0], 7.0)
  const endHit = snapNode(pts.at(-1), 8.5) || snapJunction(pts.at(-1), 7.0)
  const via = []
  for (const h of orderedHits) {
    if (h.id.startsWith('junc_') && (h.id === startHit?.id || h.id === endHit?.id)) continue
    if (via.at(-1) !== h.id) via.push(h.id)
  }
  if (startHit && via[0] !== startHit.id) via.unshift(startHit.id)
  if (endHit && via.at(-1) !== endHit.id) via.push(endHit.id)

  // 水域允许一端为山间自然河源/入海口（只要已连入至少 2 个有效点形成水路）；商路/洞穴两端均须落点或交汇
  const isNaturalWaterEnd = ln.type === '水域' && via.length >= 2 && (Boolean(startHit) || Boolean(endHit))
  if ((!startHit || !endHit || via.length < 2) && !isNaturalWaterEnd) {
    unSnappedRoutes.push({
      id: meta.worldId,
      name: ln.name.trim(),
      type: ln.type,
      domain: meta.domainName,
      missingStart: !startHit,
      missingEnd: !endHit,
      snappedCount: via.length,
      p0: pts[0].map(Math.round),
      pLast: pts.at(-1).map(Math.round)
    })
  }
  return {
    id: meta.worldId,
    legacyId: ln.id,
    name: ln.name.trim(),
    type: ln.type,
    domainId: meta.domainId,
    domain: meta.domainName,
    flow: ln.flow || 'both',
    lengthG: polylineLen(pts),
    from: startHit?.id || via[0] || null,
    to: endHit?.id || via.at(-1) || null,
    via,
    desc: ln.desc || ''
  }
})

const tierStats = { 高: 0, 中: 0, 低: 0 }
const domainCounts = Object.fromEntries(DOMAINS.map(d => [d.code + ' ' + d.name, 0]))
for (const n of graphNodes) {
  tierStats[n.tier] = (tierStats[n.tier] || 0) + 1
  const d = DOMAINS.find(q => q.id === n.domainId)
  if (d) domainCounts[d.code + ' ' + d.name]++
}
const dupNodes = []
const nameBucket = new Map()
for (const n of graphNodes) {
  if (!nameBucket.has(n.name)) nameBucket.set(n.name, [])
  nameBucket.get(n.name).push(n.id)
}
for (const [name, ids] of nameBucket) if (ids.length > 1) dupNodes.push({ name, ids })

// 4. 预计算「同陆近距越野隐式边」：
//    - 不在编辑器画多余杂线，由程序借 ATLAS.rle 精确验证两点连线 100% 走实陆（绝不跨海）
//    - 用于解决两类问题：① 不在路网上的起终点自动“越野上路/下路”（A→A1→...→B1→B）；② 像扶桑神木东西两侧同陆近邻自动穿行而不必绕大圈
const directRoadPairs = new Set()
for (const r of graphRoutes) {
  for (let i = 0; i < r.via.length - 1; i++) {
    const a = r.via[i], b = r.via[i + 1]
    directRoadPairs.add(a < b ? `${a}|${b}` : `${b}|${a}`)
  }
}
function isSolidLandAt([x, y]) {
  if (landRegionAt([x, y]) > 0) return true
  // 允许极窄内河/溪流（半径 1.8G 采样仍见陆地即视为可涉渡内河，真正海峡宽>=6G 会干净拦截）
  for (const [dx, dy] of [[1.8, 0], [-1.8, 0], [0, 1.8], [0, -1.8]]) {
    if (landRegionAt([x + dx, y + dy]) > 0) return true
  }
  return false
}
function segIntersect(a, b, c, d) {
  const ccw = (p, q, r) => (r[1] - p[1]) * (q[0] - p[0]) - (q[1] - p[1]) * (r[0] - p[0])
  const d1 = ccw(a, b, c), d2 = ccw(a, b, d), d3 = ccw(c, d, a), d4 = ccw(c, d, b)
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
}
const graphBarriers = barrierItems.map((b) => {
  const prev = existingLock.items[b.id]
  let worldId = prev?.worldId && /^bar_fj_\d{3}$/.test(prev.worldId) ? prev.worldId : ''
  if (!worldId) {
    if (typeof b.worldId === 'string' && /^bar_fj_\d{3}$/.test(b.worldId) && !usedWorldIds.has(b.worldId)) {
      worldId = b.worldId
      const mb = /^bar_fj_(\d{3})$/.exec(worldId)
      if (mb) maxSeq.set('bar_00', Math.max(maxSeq.get('bar_00') || 0, Number(mb[1])))
    } else {
      let n = (maxSeq.get('bar_00') || 0) + 1
      worldId = 'bar_fj_' + String(n).padStart(3, '0')
      while (usedWorldIds.has(worldId)) { n++; worldId = 'bar_fj_' + String(n).padStart(3, '0') }
      maxSeq.set('bar_00', n)
    }
    usedWorldIds.add(worldId)
    existingLock.items[b.id] = {
      worldId,
      kind: b.geom.kind,
      name: (b.name || '屏障').trim(),
      type: '屏障',
      domainId: 'dom_fj_00',
      domainCode: '00',
      domainName: '地面屏障',
      tier: '高',
      hidden: false
    }
    newItemsAssigned.push(`${worldId} 地面屏障·${(b.name || '屏障').trim()}`)
  } else {
    prev.name = (b.name || '屏障').trim()
    prev.type = '屏障'
    prev.domainName = '地面屏障'
  }
  return {
    id: worldId,
    legacyId: b.id,
    name: (b.name || '屏障').trim(),
    kind: b.geom.kind,
    desc: b.desc || '',
    points: b.geom.points.map(p => p.map(n => Math.round(n * 100) / 100))
  }
})
function crossesAnyBarrier(pA, pB) {
  for (const bar of graphBarriers) {
    const pts = bar.points
    if (bar.kind === 'area' && pts.length >= 3) {
      if (pointInPoly(pA, pts) || pointInPoly(pB, pts) || pointInPoly([(pA[0] + pB[0]) / 2, (pA[1] + pB[1]) / 2], pts)) return true
      for (let i = 0; i < pts.length; i++) if (segIntersect(pA, pB, pts[i], pts[(i + 1) % pts.length])) return true
    } else if (pts.length >= 2) {
      for (let i = 0; i < pts.length - 1; i++) if (segIntersect(pA, pB, pts[i], pts[i + 1])) return true
    }
  }
  return false
}
function isOverlandPassable(a, b) {
  // 排除纯海底沧洲（11/12）节点产生陆地越野边
  if (a.domainId === 'dom_fj_07' || b.domainId === 'dom_fj_07') return false
  const d = Math.hypot(b.coord[0] - a.coord[0], b.coord[1] - a.coord[1])
  if (d < 0.5 || d > 52) return false
  // 任何穿越「屏障」折线或圈地的直线严禁生成陆地越野边
  if (crossesAnyBarrier(a.coord, b.coord)) return false
  const steps = Math.max(8, Math.ceil(d / 2.5))
  for (let i = 1; i < steps; i++) {
    const t = i / steps
    const px = a.coord[0] + (b.coord[0] - a.coord[0]) * t
    const py = a.coord[1] + (b.coord[1] - a.coord[1]) * t
    if (!isSolidLandAt([px, py])) return false
  }
  return true
}

const overlandSet = new Set()
const graphOverland = []
for (let i = 0; i < graphNodes.length; i++) {
  const a = graphNodes[i]
  if (a.domainId === 'dom_fj_07') continue
  const cands = []
  for (let j = 0; j < graphNodes.length; j++) {
    if (i === j) continue
    const b = graphNodes[j]
    const d = Math.hypot(b.coord[0] - a.coord[0], b.coord[1] - a.coord[1])
    if (d > 52) continue
    const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`
    if (directRoadPairs.has(key)) continue
    cands.push({ b, d, key })
  }
  cands.sort((x, y) => x.d - y.d)
  let picked = 0
  for (const { b, d, key } of cands) {
    if (picked >= 6) break
    if (!isOverlandPassable(a, b)) continue
    picked++
    if (!overlandSet.has(key)) {
      overlandSet.add(key)
      graphOverland.push([a.id, b.id, Math.round(d * 10) / 10])
    }
  }
}

const worldGraph = {
  version: '1.1',
  realm: { id: 'w_fanjie', code: 'fj', name: '凡界' },
  generatedAt: new Date().toISOString(),
  domains: DOMAINS,
  stats: {
    domains: DOMAINS.length,
    nodes: graphNodes.length,
    junctions: graphJunctions.length,
    areas: graphAreas.length,
    routes: graphRoutes.length,
    barriers: graphBarriers.length,
    overlandLinks: graphOverland.length,
    tiers: tierStats,
    crossDomainRoutes: graphRoutes.filter(r => r.domainId === 'dom_fj_00').length,
    unSnappedRoutes: unSnappedRoutes.length,
    dupNodes: dupNodes.length
  },
  nodes: graphNodes,
  junctions: graphJunctions,
  areas: graphAreas,
  routes: graphRoutes,
  barriers: graphBarriers,
  overland: graphOverland
}

if (!dryRun) {
  fs.writeFileSync(lockPath, JSON.stringify(existingLock, null, 2) + '\n', 'utf8')
  fs.writeFileSync('编图/凡界图谱.json', JSON.stringify(worldGraph, null, 2) + '\n', 'utf8')

  const compactRegistry = {}
  for (const [legacyId, rec] of Object.entries(existingLock.items)) {
    compactRegistry[legacyId] = [rec.worldId, rec.domainCode, rec.tier, rec.hidden ? 1 : 0]
  }
  const jsOut = `'use strict'
// 自动生成自 编图/统一编号.mjs（源锁定表：编图/编号映射.json）。
// 凡界 17 大地域（十二州五洲）与全图统一稳定 ID 体系（dom_fj_XX / loc_fj_XX_NNN / area_fj_XX_NNN / route_fj_XX_NNN）。
const WORLD_DOMAINS = ${JSON.stringify(DOMAINS)}
const LEGACY_TO_DOMAIN = new Map()
const DOMAIN_BY_ID = new Map()
const DOMAIN_BY_CODE = new Map()
for (const dom of WORLD_DOMAINS) {
  DOMAIN_BY_ID.set(dom.id, dom)
  DOMAIN_BY_CODE.set(dom.code, dom)
  for (const lid of dom.legacyIds) LEGACY_TO_DOMAIN.set(lid, dom)
}
// legacyId -> [worldId, domainCode, defaultTier, defaultHidden]
const WORLD_ID_REGISTRY = ${JSON.stringify(compactRegistry)}
const WORLD_ID_MAX_SEQ = ${JSON.stringify(Object.fromEntries(maxSeq))}

function domainOfLegacyRegion(legacyId) {
  return LEGACY_TO_DOMAIN.get(legacyId) || null
}

function domainOfPoint(p, item) {
  if (item) {
    const reg = WORLD_ID_REGISTRY[item.id]
    if (reg && DOMAIN_BY_CODE.has(reg[1])) return DOMAIN_BY_CODE.get(reg[1])
  }
  if (p && typeof regionOf === 'function') {
    const lid = regionOf(p)
    if (lid && LEGACY_TO_DOMAIN.has(lid)) return LEGACY_TO_DOMAIN.get(lid)
  }
  if (p) {
    let best = WORLD_DOMAINS[0], bestD = Infinity
    for (const dom of WORLD_DOMAINS) {
      const d = Math.hypot(dom.label[0] - p[0], dom.label[1] - p[1])
      if (d < bestD) { bestD = d; best = dom }
    }
    return best
  }
  return null
}

function resolveWorldMeta(item) {
  if (!item || !item.geom || item.type === '批注') return null
  const reg = WORLD_ID_REGISTRY[item.id]
  const isBar = item.type === '屏障' || (item.geom.kind !== 'point' && (item.name || '').trim() === '屏障')
  if (isBar) {
    let worldId = (typeof item.worldId === 'string' && /^bar_fj_\\d{3}$/.test(item.worldId)) ? item.worldId : (reg ? reg[0] : '')
    if (!worldId) {
      const next = (WORLD_ID_MAX_SEQ['bar_00'] || 0) + 1
      WORLD_ID_MAX_SEQ['bar_00'] = next
      worldId = 'bar_fj_' + String(next).padStart(3, '0')
      item.worldId = worldId
    }
    return { worldId, domainId: 'dom_fj_00', domainCode: '00', domainName: '地面屏障', tier: '高', hidden: false }
  }
  const prefix = item.geom.kind === 'point' ? 'loc' : item.geom.kind === 'area' ? 'area' : 'route'
  let domainCode = reg ? reg[1] : (item.domainCode || '')
  if (!domainCode) {
    if (item.geom.kind === 'line') {
      const d0 = domainOfPoint(item.geom.points[0])
      const d1 = domainOfPoint(item.geom.points.at(-1))
      domainCode = (d0 && d1 && d0.code === d1.code) ? d0.code : '00'
    } else {
      const dom = domainOfPoint(item.geom.points[0], item)
      domainCode = dom ? dom.code : '01'
    }
  }
  let worldId = reg ? reg[0] : (item.worldId || '')
  if (!worldId) {
    const k = prefix + '_' + domainCode
    const next = (WORLD_ID_MAX_SEQ[k] || 0) + 1
    WORLD_ID_MAX_SEQ[k] = next
    worldId = prefix + '_fj_' + domainCode + '_' + String(next).padStart(3, '0')
    item.worldId = worldId
    item.domainCode = domainCode
  }
  const domObj = domainCode === '00' ? { id: 'dom_fj_00', code: '00', name: '跨州干线' } : (DOMAIN_BY_CODE.get(domainCode) || WORLD_DOMAINS[0])
  const tier = item.tier || (reg ? reg[2] : (item.geom.kind === 'point' ? (['宗门', '城市'].includes(item.type) ? '高' : ['港口', '秘境', '遗迹'].includes(item.type) ? '中' : '低') : '中'))
  const hidden = typeof item.hidden === 'boolean' ? item.hidden : Boolean(reg ? reg[3] : false)
  return { worldId, domainId: domObj.id, domainCode: domObj.code, domainName: domObj.name, tier, hidden }
}
`
  fs.writeFileSync('编图/大域与编号.js', jsOut, 'utf8')
}

console.log(JSON.stringify({
  dryRun,
  source: sourceLabel,
  domains: DOMAINS.length,
  nodes: graphNodes.length,
  areas: graphAreas.length,
  routes: graphRoutes.length,
  barriers: graphBarriers.length,
  crossDomainRoutes: worldGraph.stats.crossDomainRoutes,
  tiers: tierStats,
  newItemsAssigned,
  dupNodes,
  unSnappedRouteCount: unSnappedRoutes.length,
  unSnappedRoutes: unSnappedRoutes.slice(0, 15)
}, null, 2))
