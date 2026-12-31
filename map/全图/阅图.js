'use strict'
const $ = (s) => document.querySelector(s)
const { l, t, w, h, tile, scales, detail } = FANJIE
const renew = window.SIZHOU
const west = window.JINCHUAN
const steppe = window.DAOMU
const desert = window.SUNFALL
const liang = window.YUNLIANG
const strait = window.GUANHAI
const abyss = window.XINGYUAN
const sea = window.CANGHAI
const lotus = window.MINGLIAN
const wild = window.HUANGZHOU
const jade = window.BIHAI
const dawn = window.DONGXI
const ridge = window.ZELING
const south = window.NANJING
// 顺序既是图籍索引顺序，也是透明画幅从下至上的合卷顺序。
const chapters = [
  [steppe, 'S', null],
  [desert, 'D', null],
  [liang, 'Y', '05_梁州'],
  [strait, 'G', '合卷/04+11_辰州与青州'],
  [abyss, 'X', '06_星州'],
  [dawn, 'F', '14_旸洲'],
  [ridge, 'R', '合卷/12-13_苍州与泽州'],
  [sea, 'C', '合卷/07-08_沧洲与临洲'],
  [south, 'U', '合卷/15-17_丹琼梵'],
  [jade, 'B', '合卷/08-09_临洲与霜洲'],
  [lotus, 'M', '17_梵洲'],
  [wild, 'A', '合卷/10+17_荒洲与梵洲'],
  [renew, 'P', '合卷/01-04_西陆'],
].filter(([book]) => book)
const tileDirs = new Map([['', '全图'], ...chapters.filter(([, , dir]) => dir).map(([, prefix, dir]) => [prefix, dir])])
if (sea?.wash) tileDirs.set('H', sea.wash.dir)
// 图籍和选区不变。各卷拼接完成后，再按同一份海图设色和补岸。
const tides = renew && window.HAITU
if (tides) tileDirs.set('O', '潮海')
const shoreArt = new Map()
function drawShore(before) {
  for (const part of tides.patches) {
    if (Boolean(part.before) !== before) continue
    const [x, y] = pixel([part.l, part.t])
    const dx = part.w * view.s, dy = part.h * view.s
    if (x >= view.width || y >= view.height || x + dx <= 0 || y + dy <= 0) continue
    let im = shoreArt.get(part.id)
    if (!im) {
      im = new Image()
      water.watch(im)
      im.src = '潮海/' + part.id + '.webp'
      shoreArt.set(part.id, im)
    }
    water.track(im)
    if (im.complete && im.naturalWidth) ctx.drawImage(im, x, y, dx, dy)
  }
}
const legend = {
  i: 75,
  rank: 100,
  name: '玄甲海',
  type: '海图题识',
  kind: 'tale',
  x: 1024,
  y: 148,
  w: 9,
  h: 6,
  points: [[1024, 148]],
    text: '北海舟师传，冰下有神龟伏海，死而不朽。背甲大如山岭，海族曾依其高处筑城。如今石阶断在甲缝里，绛色珊瑚从空门洞中长了出来。春来冰开，船上偶能听见海底的市声。各家海图都绘有一龟，所标的方位却相去数千里。',
  explore: '找磨骨荒滩的老猎户借看嵌有贝门的黑甲，也可去归帆灯塔拓一份龟蛇纹，和舟师藏图对照。',
}
// 75 号留给玄甲海。各卷独立存图，热点共用全图索引。
const items = west ? [...FANJIE.items, legend, ...west.items, ...chapters.flatMap(([book]) => book.items)] : FANJIE.items
// 新旧卷共用的路段以最后校准的地表位置为准。
if (ridge) for (const o of items) if (ridge.connections[o.id]) Object.assign(o, ridge.connections[o.id])
if (south) for (const o of items) if (south.connections[o.id]) Object.assign(o, south.connections[o.id])
if (jade) for (const o of items) if (jade.connections[o.id]) Object.assign(o, jade.connections[o.id])
if (lotus) for (const o of items) if (lotus.connections[o.id]) Object.assign(o, lotus.connections[o.id])
if (wild) for (const o of items) if (wild.connections[o.id]) Object.assign(o, wild.connections[o.id])
// 新底图上的四州使用独立索引，老卷保留空位，避免邻区行程错位。
if (renew) for (const i of renew.reset) items[i] = {i,kind:'retired',points:[]}
const domains = window.FANJIE_LORE && window.bindGazetteer(items, window.FANJIE_LORE)
const places = west ? items : [...items, legend]
function plateFor(o) {
  return o.art
}
// 退役地点只留索引，不能题名、搜索和点选。
const interactive = places.filter((o) => o.kind !== 'area' && o.kind !== 'retired')
// 地志原节点保存在 points。实画校准线 trace 与纸面同坐标，供描线、命中和定位使用。
// 拐角最多收半个地理单位。长直线不弯曲，运斗的斜索和两端站房仍对齐。
function roundBends(nodes) {
  const result = [nodes[0]]
  for (let i = 1; i < nodes.length - 1; i++) {
    const [x, y] = nodes[i]
    const tangent = ([u, v]) => {
      const a = Math.min(0.45, 0.56 / (Math.hypot(u - x, v - y) || 1))
      return [x + (u - x) * a, y + (v - y) * a]
    }
    const [a, b] = tangent(nodes[i - 1]),
      [c, d] = tangent(nodes[i + 1])
    for (let j = 0; j <= 4; j++) {
      const t = j / 4,
        q = 1 - t
      result.push([q * q * a + 2 * t * q * x + t * t * c, q * q * b + 2 * t * q * y + t * t * d])
    }
  }
  result.push(nodes.at(-1))
  return result
}
const lines = items.map((o) => (o.trace ? roundBends(o.trace) : o.points))
const routePoints = (o) => lines[o.i] || o.points
const journeys = [
  {
    title: '穿山旧矿道',
    path: 6,
    steps: [
      [43, '入洞'],
      [6, '穿山'],
      [46, '出洞'],
    ],
  },
  {
    title: '松津矿道',
    path: 9,
    steps: [
      [14, '集货'],
      [8, '上索'],
      [13, '过岭'],
      [41, '下山'],
    ],
  },
]
if (west) {
  journeys.push(
    {title:'伏龙穿山道',path:20,steps:[[15,'北辰'],[47,'入山'],[44,'换驮'],[146,'锦州'],[120,'交货']]},
    {title:'合流引水',path:104,steps:[[100,'水源'],[87,'拦水'],[95,'抬水'],[149,'合流']]},
    {title:'衔雪地火',path:84,steps:[[155,'火口'],[84,'熔流'],[157,'悬炉']]},
  )
}
const currentSteps = (steps) => renew ? steps.map(([i,t])=>[renew.rename[i] ?? i,t])
  .filter(([i])=>items[i] && items[i].kind!=='retired') : steps
if (renew) journeys.length = 0
const chapterJourneys = chapters.flatMap(([book]) => book.journeys)
  .filter(r=>!renew || items[r.path]?.kind!=='retired')
journeys.push(...chapterJourneys)
if (lotus) for (const [path, stops] of lotus.transfers) {
  const road = chapterJourneys.find(r => r.path === path)
  if (road) road.steps.push(...stops.filter(([i]) => !road.steps.some(([j]) => j === i)))
}
if (wild) for (const [path, after, id, tag] of wild.links) {
  const road = chapterJourneys.find(r => r.path === path)
  const at = road?.steps.findIndex(([i]) => i === after)
  if (at >= 0 && !road.steps.some(([i]) => i === id)) road.steps.splice(at + 1, 0, [id, tag])
}
if (renew) for (const r of chapterJourneys) r.steps=currentSteps(r.steps)
const related = chapters.flatMap(([book]) => book.related)
  .map(r=>({...r,steps:currentSteps(r.steps)})).filter(r=>r.steps.length>1)
const journey = (id) => journeys.find((r) => r.path === id) ||
  (lotus && items[id]?.region === '冥莲' && lotus.journeys.find(r => r.steps.some(([i]) => i === id))) ||
  journeys.find((r) => r.steps.some(([i]) => i === id))
// 两处可相互定位，潮汊之间没有固定航线。
const nightMarket = {
  title: '舷下夜市',
  steps: [[23, '白日藏身'], [58, '入夜开市']],
}
function itinerary(id) {
  const lake = west && {title:'闻弦泛舟',steps:[[139,'候舟'],[140,'入斋'],[152,'寻坊']]}
  const road = journey(id) || (nightMarket.steps.some(([i]) => i === id) && nightMarket)
    || (lake && lake.steps.some(([i]) => i === id) && lake)
    || related.find((group) => group.steps.some(([i]) => i === id))
  $('#itinerary').hidden = !road
  if (!road) return
  $('#pathTitle').textContent = road.title
  if (road.path !== undefined) {
    const whole = document.createElement('button')
    whole.textContent = '查看全程'
    whole.onclick = () => {
      if (chapterJourneys.includes(road)) openPlace(road.path, false)
      if (phones.matches) toggle(false)
      locate(road.path)
    }
    $('#pathTitle').append(whole)
  }
  const steps = [...road.steps]
  // 港口、山口和跨卷路头均能换线。兼顾朝另一方向写入行程的接点。
  for (const leg of chapterJourneys) {
    if (leg.path === road.path || steps.some(([i]) => i === leg.path)) continue
    if (leg.steps.some(([i]) => i === id)) steps.push([leg.path, '转行'])
  }
  const buttons = steps.map(([i, part]) => {
    const b = document.createElement('button')
    const tag = document.createElement('span')
    tag.textContent = part
    b.append(tag, items[i].name)
    b.setAttribute('aria-current', String(i === id))
    b.onclick = () => openPlace(i, true)
    return b
  })
  $('#legs').replaceChildren(...buttons)
}
function journeyPoints(road) {
  const pts = routePoints(items[road.path])
  if (!west) return pts
  if (road.path === 20) {
    // 原洞群的东西两端是深渊裂口与陷月窟。全程再接东关与西麓的运货路。
    const gate = items[15], city = items[120]
    const descent = items[98].trace.filter(([,y]) => y > pts.at(-1)[1])
    return [[gate.x,gate.y],...pts,...roundBends([...descent,[city.x,city.y]])]
  }
  if (road.path === 104) {
    const headwater = items[105].trace.filter(([x]) => x > pts[0][0])
    return [...roundBends(headwater), ...pts]
  }
  return pts
}
function directionTip(pts, s, reverse = false) {
  const [x,y] = reverse ? pts[0] : pts.at(-1)
  const [a,b] = reverse ? pts[1] : pts.at(-2)
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate(Math.atan2(y-b,x-a))
  ctx.scale(1/s,1/s)
  ctx.setLineDash([])
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(-7,-4); ctx.lineTo(0,0); ctx.lineTo(-7,4)
  ctx.stroke()
  ctx.restore()
}
function drawJourney(road, s) {
  const pts = journeyPoints(road)
  const route = items[road.path]
  if (route.buried && route.surfaceOnly) return
  const below = road.path === 6 || road.path === 20 || route.inner || route.buried
  ctx.save()
  ctx.strokeStyle = below || route.water || road.path === 104 ? '#245763dc' : '#a04021ce'
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.lineWidth = 1.9 / s
  if (below) ctx.setLineDash([5 / s, 5 / s])
  function stroke(points) {
    ctx.beginPath()
    for (const [x,y] of points) ctx.lineTo(x,y)
    ctx.stroke()
  }
  if (route.tunnel) {
    const [a,b] = route.tunnel
    stroke(roundBends(route.trace.slice(0, a+1)))
    stroke(roundBends(route.trace.slice(b)))
    if (!route.surfaceOnly && active === route.i) {
      ctx.save()
      ctx.setLineDash([5 / s, 5 / s])
      stroke(roundBends(route.trace.slice(a, b+1)))
      ctx.restore()
    }
  } else if (route.ferry) {
    // 西汊换舟处用水色虚线，桥面与车道用实线。
    const [a,b] = route.ferry
    stroke(roundBends(route.trace.slice(0,a+1)))
    stroke(roundBends(route.trace.slice(b)))
    ctx.save()
    ctx.strokeStyle = '#245763dc'
    ctx.setLineDash([5 / s,4 / s])
    stroke(roundBends(route.trace.slice(a,b+1)))
    ctx.restore()
  } else stroke(pts)
  ctx.setLineDash([])
  if (route.inner && !route.water) {
    ctx.save()
    ctx.setLineDash([3/s,4/s])
    stroke([[609.8,164.8],[609.8,182.65]])
    ctx.restore()
  }
  if (route.flow === 'both') {
    directionTip(pts,s)
    directionTip(pts,s,true)
    ctx.restore()
    return
  }
  let next = below ? 34 : 50
  for (let i = 1; i < pts.length; i++) {
    const [x, y] = pts[i - 1],
      [u, v] = pts[i]
    if (route.surfaceOnly && route.tunnel && i >= route.tunnel[0]*5 && i <= route.tunnel[1]*5-4) continue
    const d = Math.hypot(u - x, v - y) * s
    while (next <= d && d > 0) {
      ctx.save()
      ctx.translate(x + ((u - x) * next) / d, y + ((v - y) * next) / d)
      ctx.rotate(Math.atan2(v - y, u - x))
      ctx.scale(1 / s, 1 / s)
      ctx.beginPath()
      ctx.moveTo(-4, -4)
      ctx.lineTo(3, 0)
      ctx.lineTo(-4, 4)
      ctx.stroke()
      ctx.restore()
      next += below ? 83 : 108
    }
    next -= d
  }
  ctx.restore()
}
const types = {
  8: '索道',
  15: '关隘',
  16: '王都',
  17: '边城',
  18: '城池',
  39: '灵植',
  52: '古都',
  58: '夜市',
}
for (const [i, type] of Object.entries(types)) items[i].type = type
const canvas = $('#atlas'),
  ctx = canvas.getContext('2d'),
  stage = $('#stage'),
  tip = $('#tip'),
  panel = $('#panel'),
  list = $('#list'),
  dialog = $('#unroll')
const phones = matchMedia('(max-width:950px)'),
  motion = matchMedia('(prefers-reduced-motion:reduce)')
const clamp = (a, b, c) => Math.max(b, Math.min(a, c))
const view = { x: l + w / 2, y: t + h / 2, s: 1, width: 1, height: 1 }
let active = -1,
  planCompact = false,
  over = -1,
  hoveredPart = null,
  activePart = null,
  labels = true,
  plan = [],
  planScale = -1,
  planSelection = -1,
  dpr = 1,
  fit = true,
  raf = 0,
  animation = 0,
  category = '全部'
const base = new Image(),
  cache = new Map(),
  frameTiles = new Set()
// 窄屏上分区全览的倍率较低，优先显示可点选的城邑和宗门。
const compactTitles = () => view.width <= 760 && view.s >= 0.65 && view.s < 1.65
const homeScale = () => Math.min((view.width - 16) / w, (view.height - 14) / h)
const pixel = ([x, y]) => [(x - view.x) * view.s + view.width / 2, (y - view.y) * view.s + view.height / 2]
const world = ([x, y]) => [(x - view.width / 2) / view.s + view.x, (y - view.height / 2) / view.s + view.y]
const xy = (e) => {
  const a = canvas.getBoundingClientRect()
  return [e.clientX - a.left, e.clientY - a.top]
}
function renderSoon() {
  if (!raf) raf = requestAnimationFrame(paint)
}
const water = FanjieWater.create({
  redraw:renderSoon, asset:path=>path, warn:()=>{ $('#warning').hidden=false }
})
const wheelZoom = FanjieWater.wheel({
  scale:()=>view.s, min:homeScale, max:detail.z*1.6, zoom, rate:0.00195, limit:300
})
const zhou = window.ZHOU_ATLAS && window.createZhouLayer?.(
  window.ZHOU_ATLAS, $('#borders'), renderSoon, () => { $('#warning').hidden = false }
)
function getTile(key) {
  let im = cache.get(key)
  if (!im) {
    im = new Image()
    water.watch(im)
    const dir = tileDirs.get(key[0])
    im.src = dir ? dir + '/凡界瓦片/' + key.slice(1) + '.webp' : tileDirs.get('') + '/凡界瓦片/' + key + '.webp'
  } else cache.delete(key)
  cache.set(key, im)
  water.track(im)
  frameTiles.add(key)
  return im
}
// 每级瓦片外留四像素。局部加密层与全图共用一个视口和一套地理坐标。
function paintLevel({ l, t, w, h }, z, prefix = '') {
  const { width, height, s } = view,
    [x0, y0] = pixel([l, t])
  if (x0 >= width || y0 >= height || x0 + w * s <= 0 || y0 + h * s <= 0) return
  ctx.save()
  ctx.beginPath()
  ctx.rect(x0, y0, w * s, h * s)
  ctx.clip()
  const size = (tile * s) / z,
    b = (4 * s) / z,
    round = (x) => Math.round(x * dpr) / dpr
  const endX = Math.min(Math.ceil((width - x0) / size), Math.ceil((w * z) / tile)),
    endY = Math.min(Math.ceil((height - y0) / size), Math.ceil((h * z) / tile))
  for (let j = Math.max(0, Math.floor(-y0 / size)); j < endY; j++)
    for (let i = Math.max(0, Math.floor(-x0 / size)); i < endX; i++) {
      const im = getTile(prefix + z + '-' + i + '-' + j)
      if (!im.complete || !im.naturalWidth) continue
      const x = x0 + i * size,
        y = y0 + j * size
      ctx.save()
      ctx.beginPath()
      ctx.rect(round(x), round(y), round(x + size) - round(x), round(y + size) - round(y))
      ctx.clip()
      ctx.drawImage(im, x - b, y - b, size + b * 2, size + b * 2)
      ctx.restore()
    }

  ctx.restore()
}
function paintTerrain(x0, y0, s) {
  const { width, height } = view
  if (base.naturalWidth) ctx.drawImage(base, x0, y0, w * s, h * s)
  const z = scales.find((v) => v >= s * dpr * 0.94) || scales.at(-1)
  // 高倍时在新卷腹地直接使用当代卷底作占位，防止旧城在解码期间闪现。
  if (renew) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(0,0,width,height)
    for (const [idx,point] of renew.interior.entries()) {
      const [a,b] = pixel(point)
      if(idx)ctx.lineTo(a,b)
      else ctx.moveTo(a,b)
    }
    ctx.closePath()
    ctx.clip('evenodd')
  }
  paintLevel(FANJIE,z)
  if(renew)ctx.restore()
  if (!renew && s * dpr > 8.5) paintLevel(detail, detail.mid)
  if (!renew && s * dpr > 17) paintLevel(detail, detail.z)
  if (west && !renew) {
    paintLevel(west, z, 'J')
    if (s * dpr > 8.5) paintLevel(west, west.mid, 'J')
    if (s * dpr > 17) paintLevel(west, west.z, 'J')
  }
  // 外沿透明，每卷只叠一档，避免接缝处误涂两遍。
  for (const [book, prefix] of chapters) {
    if (renew && (book===desert || book===steppe)) continue
    paintLevel(book, s * dpr > 17 ? book.z : s * dpr > 8.5 ? book.mid : z, prefix)
    // 薄染仅覆内海水色。近看继续取原卷的精绘，后续岸景随各自分卷叠加。
    if (book === sea && book.wash) paintLevel(book.wash, z, 'H')
  }
  if (tides) {
    drawShore(true)
    paintLevel(FANJIE, z, 'O')
    drawShore(false)
  }
  // 先保留本帧仍可见的瓦片。高分屏合卷可能一次超过 96 片，逐片淘汰会反复解码。
  const budget = Math.max(56, frameTiles.size + 4)
  while (cache.size > budget) cache.delete(cache.keys().next().value)
}
function paint() {
  raf = 0
  frameTiles.clear()
  const { s, width, height } = view
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, height)
  const [x0, y0] = pixel([l, t])
  ctx.save()
  ctx.beginPath()
  ctx.rect(x0, y0, w * s, h * s)
  ctx.clip()
  water.draw(ctx,FANJIE,x0,y0,s,dpr,homeScale(),width,height,base,()=>paintTerrain(x0,y0,s))
  ctx.translate(x0, y0)
  ctx.scale(s, s)
  ctx.translate(-l, -t)
  zhou?.borders(ctx, s)
  const path = journey(active)
  if (path && (path.path === active || (s >= 1.55 && !items[path.path].inner && !items[path.path].buried))) drawJourney(path, s)
  for (const id of new Set([active, over])) {
    if (id < 0 || s < 1.55) continue
    if (id === path?.path || (id === 8 && path?.path === 9)) continue
    const o = places[id]
    if (o.buried && o.surfaceOnly) continue
    ctx.save()
    ctx.strokeStyle = id === active ? '#ae3b1bd9' : '#9a471eb3'
    ctx.lineWidth = 1.5 / s
    ctx.lineCap = 'round'
    ctx.beginPath()
    if (o.kind === 'line' && !o.underground) {
      routePoints(o).forEach(([x, y], i) => {
        if (!i || (o.tunnel && i >= o.tunnel[0] * 5 && i <= o.tunnel[1] * 5 - 4)) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      })
      ctx.lineWidth = 3.4 / s
      ctx.strokeStyle = '#bb3413ba'
      if (o.direction) ctx.setLineDash([7 / s, 6 / s])
    } else {
      const [cx, cy, width, height] = (id === over ? hoveredPart : activePart) || [o.x, o.y, o.w, o.h]
      const a = width * 0.5 + 4 / s,
        u = height * 0.5 + 4 / s
      for (const dx of [-1, 1])
        for (const dy of [-1, 1]) {
          const x = cx + dx * a,
            y = cy + dy * u
          ctx.moveTo(x - dx * a * 0.32, y)
          ctx.lineTo(x, y)
          ctx.lineTo(x, y - dy * u * 0.32)
        }
    }
    ctx.stroke()
    if (o.direction) directionTip(routePoints(o),s)
    ctx.restore()
  }
  // 平移和瓦片解码不改变题名的世界坐标，只有选点和缩放需要重排。
  const compact = compactTitles()
  const overview = zhou && s <= homeScale() + 1e-6
  const labelScale = labels && !overview && (s >= 1.65 || compact) ? s : 0
  if (planScale !== labelScale || planSelection !== active || compact !== planCompact) {
    planCompact = compact
    planScale = labelScale
    planSelection = active
    plan = labelScale ? titlePlan(items, s, active, false, compact) : []
  }
  if (labels && !labelScale && zhou) {
    zhou.names(ctx, s)
  } else if (labels && !labelScale) {
    ctx.save()
    ctx.translate(931, 133)
    const font = Math.min(34, Math.max(13, 19 / s))
    ctx.font = font + 'px STXingkai,KaiTi,serif'
    ctx.textAlign = 'right'
    ctx.fillStyle = '#533a29'
    ctx.fillText(renew ? '辰 州' : '北 辰', 30, 53)
    if (west) ctx.fillText('锦 州', -195, 124)
    if (steppe) ctx.fillText('槎 州', -332, 41)
    if (desert) ctx.fillText(renew ? '赤 州' : '十日遗墟', -382, 217)
    if (liang) ctx.fillText('云 梁', -377, 377)
    if (strait) ctx.fillText('关 海', 410, 157)
    if (south) {ctx.fillText('南 朝', 211, 563); ctx.fillText('流芳药海', 421, 580); ctx.fillText('琥珀松林', 273, 673)}
    if (jade) ctx.fillText('璧 海', 108, 313)
    if (wild) ctx.fillText('荒 洲', 109, 486)
    if (lotus) {ctx.fillText('幽 冥', -5, 566); ctx.fillText('大 祀', 72, 641)}
    if (sea) ctx.fillText('沧 海', -132, 394)
    if (abyss) ctx.fillText('星 渊', -271, 613)
    if (ridge) {ctx.fillText('万妖古域', 362, 344); ctx.fillText('云梦泽', 461, 462)}
    if (dawn) {ctx.fillText('扶 桑', 566, 510); ctx.fillText('蓬 莱', 730, 638)}
    ctx.restore()
  }
  if (labels) subsurfaceMarks(ctx, items, s)
  const [left, top] = world([-6,-6]), [right, bottom] = world([width+6,height+6])
  const visibleNames = plan.filter(({r}) => r[0] <= right && r[1] <= bottom && r[2] >= left && r[3] >= top)
  writeNames(ctx, items, visibleNames, 'STKaiti,KaiTi,serif', 'STXingkai,KaiTi,serif', active)
  ctx.restore()
  const percent = Math.round((s / homeScale()) * 100) + '%'
  if ($('#percent').textContent !== percent) $('#percent').textContent = percent
}
function clampView() {
  const a = clamp((view.width * 0.38) / view.s, 0, w / 2),
    b = clamp((view.height * 0.38) / view.s, 0, h / 2)
  view.x = clamp(view.x, l + a, l + w - a)
  view.y = clamp(view.y, t + b, t + h - b)
}
function resize() {
  view.width = canvas.clientWidth
  view.height = canvas.clientHeight
  dpr = Math.min(devicePixelRatio || 1, 2)
  canvas.width = Math.round(view.width * dpr)
  canvas.height = Math.round(view.height * dpr)
  if (fit) {
    view.x = l + w / 2
    view.y = t + h / 2
    view.s = homeScale()
  } else {
    view.s = Math.max(view.s, homeScale())
    clampView()
  }
  renderSoon()
}
function hideTip() {
  over = -1
  tip.hidden = true
  renderSoon()
}
function move(x, y, s) {
  cancelAnimationFrame(animation)
  const from = { ...view },
    start = performance.now()
  function step(now) {
    const u = motion.matches ? 1 : 1 - (1 - clamp((now - start) / 390, 0, 1)) ** 3
    view.x = from.x + u * (x - from.x)
    view.y = from.y + u * (y - from.y)
    view.s = from.s * (s / from.s) ** u
    clampView()
    renderSoon()
    if (u < 1) animation = requestAnimationFrame(step)
  }
  animation = requestAnimationFrame(step)
}
// 关海、星渊和东曦各有子区。相邻区域共享卷面，切卷时只换视口和分区按钮。
const districts = $('#districts')
// 州与旧卷不是一一对应。复用旧卷的子区画框，全州定位按新图谱。
const provinceBooks = new Map((domains || []).map(d => {
  const areas = {}
  for (const code of d.legacyIds) {
    const id = code === 17 ? '荒洲' : String(code).padStart(2, '0')
    const area = chapters.find(([book]) => book !== renew && book.areas?.[id])?.[0].areas[id]
    if (area) areas[id] = area
  }
  if (d.code === '11') areas.青丘境 = { name: '青丘境', box: [1540,352,1714,491] }
  if (d.code === '14') areas.暘谷 = { name: '暘谷', box: [1560,571,1754,710] }
  // 给外缘港口与文字留空，避免图谱画框取整后切去离岸点。
  const box = [...d.box]
  for (const o of interactive) {
    if (o.kind !== 'point' || o.domainCode !== d.code) continue
    box[0] = Math.min(box[0], o.x - o.w / 2 - 5)
    box[1] = Math.min(box[1], o.y - o.h / 2 - 5)
    box[2] = Math.max(box[2], o.x + o.w / 2 + 5)
    box[3] = Math.max(box[3], o.y + o.h / 2 + 5)
  }
  return [d.code, { domainBox: box, areas: Object.keys(areas).length ? areas : null }]
}))
function focusDomain(code) {
  if (renew?.areas[code]) return focusChapter(renew, code)
  focusChapter(provinceBooks.get(code))
}
function showDistricts(book, selected) {
  districts.hidden = !book
  if (!book) return
  const areas = Object.entries(book.areas).sort(([a], [b]) => Number(a)-Number(b))
  if (book === dawn) areas.unshift(['南林', {name:'五毒教'}])
  if (book === dawn) areas.push(['暘谷',{name:'暘谷'}])
  if (book === strait) areas.push(['青丘境', { name: '青丘境' }])
  districts.replaceChildren(...areas.map(([id,{name}]) => {
    const b = document.createElement('button')
    b.dataset.focus = id
    b.setAttribute('aria-pressed', String(id === selected))
    b.textContent = book.areas[id]?.short ?? name
    b.title = name
    b.onclick = () => focusChapter(book, id)
    return b
  }))
}
function focusChapter(book, id) {
  const area = book.areas?.[id]
  const [x0,y0,x1,y1] = area?.box || book.domainBox || (book === renew && renew ? [302,98,1165,483] : id === '青丘境' ? [1540, 352, 1714, 491]
    : book === south ? [960,552,1403,921]
    : book === ridge ? [1104,298,1473,682]
    : book === dawn ? (id === '南林' ? [1416,472,1603,584] : id === '暘谷' ? [1560,571,1754,710] : [1360,470,1748,838])
    : book === jade ? [860,322,1129,560]
    : book === wild ? wild.areas.荒洲.box
    : book === lotus ? [797,646,1062,875]
    : book === sea ? [654,427,892,656]
    : book === abyss ? [445,600,784,817]
    : book === strait ? [1022,151,1720,560]
    : [314,385,742,631])
  hideTip()
  back()
  toggle(false)
  showDistricts(book.areas && book, id)
  fit = false
  const w = Math.max(1, view.width - 22)
  const h = Math.max(1, view.height - (book.areas ? 72 : 20))
  move((x0+x1)/2, (y0+y1)/2, Math.min(w/(x1-x0),h/(y1-y0)))
}
function home() {
  showDistricts(null)
  cancelAnimationFrame(animation)
  fit = true
  hideTip()
  back()
  toggle(false)
}
function north() {
  if (renew) return focusChapter(renew,'04')
  showDistricts(null)
  back()
  toggle(false)
  fit = false
  move(951, 244, Math.min(view.width / 297, view.height / 263))
}
function daomu(south = false) {
  if (renew && south!==true) return focusChapter(renew,'02')
  showDistricts(null)
  back()
  toggle(false)
  fit = false
  if (south === true) return move(608,279,Math.min(view.width/296,view.height/150))
  move(600, 228, Math.min(view.width / 308, view.height / 257))
}
function sunfall() {
  if (renew) return focusChapter(renew,'01')
  showDistricts(null)
  back()
  toggle(false)
  fit = false
  move(509, 299, Math.min(view.width / 416, view.height / 241))
}
function jinchuan() {
  if (renew) return focusChapter(renew,'03')
  showDistricts(null)
  back()
  toggle(false)
  fit = false
  move(772, 308, Math.min(view.width / 258, view.height / 294))
}
function zoom(f, p = [view.width / 2, view.height / 2], target = p) {
  cancelAnimationFrame(animation)
  hideTip()
  const [x, y] = world(p)
  view.s = clamp(view.s * f, homeScale(), Math.max(detail.z * 1.6, homeScale()))
  fit = view.s === homeScale()
  view.x = fit ? l + w / 2 : x - (target[0] - view.width / 2) / view.s
  view.y = fit ? t + h / 2 : y - (target[1] - view.height / 2) / view.s
  clampView()
  renderSoon()
}
function locate(i) {
  activePart = null
  if (!places[i] || places[i].kind === 'area' || places[i].kind === 'retired') return
  const o = places[i],
    region = o.kind === 'line' && (!o.underground || o.transit)
  const path = journey(i)
  // 部落是草原上的交互落点，定位时同时展示周边牧地。
  const pts = i === 49 ? items[61].zone : path ? journeyPoints(path) : routePoints(o)
  const xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1])
  const x0 = Math.min(...xs),
    y0 = Math.min(...ys),
    x1 = Math.max(...xs),
    y1 = Math.max(...ys)
  const whole = region || path?.path === 6 || i === 20 || i === 8 || i === 49
  const x = whole ? (x0 + x1) / 2 : o.x,
    y = whole ? (y0 + y1) / 2 : o.y
  const s = whole
    ? Math.min(view.width / (x1 - x0 + 17), view.height / (y1 - y0 + 17))
    : Math.min(view.width / (o.w + 44), view.height / (o.h + 40))
  fit = false
  hideTip()
  move(x, y, clamp(s, homeScale(), detail.z))
}
// 在分散的草洲或迁牧队上，框选实际点到的那一处。
function spotDistance([a, b, w, h], x, y) {
  return Math.hypot((x - a) / (w * 0.49 + 3 / view.s), (y - b) / (h * 0.49 + 3 / view.s))
}
function partAt(id, point) {
  const parts = places[id]?.hits
  if (!parts) return null
  const [x, y] = world(point)
  let closest = null, cost = 1.15
  for (const part of parts) {
    const d = spotDistance(part, x, y)
    if (d < cost) {
      closest = part
      cost = d
    }
  }
  return closest
}
function hitTest(p) {
  const [x, y] = world(p),
    s = view.s
  // 全览时，城名优先于背后未题名的道路中点。
  if (s < 3.15 && labels) {
    for (const {i,r} of plan)
      if (items[i].major && x >= r[0] && y >= r[1] && x <= r[2] && y <= r[3]) return i
  }
  if (s < 1.55) {
    if (!compactTitles() || !labels) return -1
    for (const {i} of plan) {
      const o = items[i]
      if (o.major && spotDistance([o.x,o.y,o.w,o.h], x, y) <= 1) return i
    }
    return -1
  }
  // 只有地点与道路可命中。地貌题名也不触发地志。
  let exact = -1,
    limit = 4
  for (const o of interactive) {
    if (o.buried && o.surfaceOnly) continue
    if ((o.direction || o.inner || o.buried) && o.i !== active) continue
    if (o.transit && journey(active)?.path !== 6) continue
    if (o.underground && (!labels || s < 2.4)) continue
    if (o.extraHit) {
      const [cx,cy,w,h] = o.extraHit
      if (Math.abs(x-cx)<w/2 && Math.abs(y-cy)<h/2) return o.i
    }
    const d = s * Math.hypot(x - o.x, y - o.y)
    if (d < limit || (o.underground && d < 10 && exact === -1)) {
      exact = o.i
      limit = d
    }
  }
  if (exact !== -1) return exact
  for (const { i, r } of plan)
    if (places[i].kind !== 'area' && x >= r[0] && y >= r[1] && x <= r[2] && y <= r[3]) return i
  let best = -1,
    cost = 1.15
  for (const o of interactive)
    if (!o.underground && o.kind !== 'line' && o.w) {
      // 散居的浮洲与迁牧车队共用地志。只在各处画面上响应，给水道和空草场留空。
      let u = o.hits ? Infinity : Math.hypot((o.x - x) / (o.w * 0.49 + 3 / s), (o.y - y) / (o.h * 0.49 + 3 / s))
      if (o.hits) for (const part of o.hits) u = Math.min(u, spotDistance(part, x, y))
      if (u < cost) {
        cost = u
        best = o.i
      }
    }
  if (best >= 0 && cost < 0.76) return best
  const near = best
  best = -1
  let radius = 6 / s + 0.43
  for (const o of items)
    if (
      (o.kind === 'line' && !o.underground && (!o.direction || o.i === active) && (!(o.inner || o.buried) || (!o.surfaceOnly && active === o.i))) ||
      o.i === 8 ||
      (o.transit && labels && s >= 2.4 && journey(active)?.path === 6)
    ) {
      if (o.hits?.some(part => spotDistance(part, x, y) < 1)) return o.i
      const points = routePoints(o)
      for (let i = 1; i < points.length; i++) {
        // roundBends 为每个内部节点保留五个采样点。山腹段只在选中该路时命中。
        if (o.tunnel && (o.surfaceOnly || active !== o.i) && i >= o.tunnel[0] * 5 && i <= o.tunnel[1] * 5 - 4) continue
        const [a, b] = points[i - 1],
          [u, v] = points[i],
          dx = u - a,
          dy = v - b
        const f = clamp(((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1), 0, 1)
        const d = Math.hypot(x - a - f * dx, y - b - f * dy)
        if (d < radius) {
          radius = d
          best = o.i
        }
      }
    }
  if (best >= 0) return best
  return near
}
const fingers = new Map()
let down
function pair() {
  const [a, b] = [...fingers.values()]
  return { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }
}
canvas.onpointerdown = (e) => {
  if (e.button !== 0) return
  cancelAnimationFrame(animation)
  hideTip()
  const pos = xy(e)
  fingers.set(e.pointerId, pos)
  canvas.setPointerCapture(e.pointerId)
  down = { pos, x: view.x, y: view.y, moved: fingers.size > 1 }
}
canvas.onpointermove = (e) => {
  const p = xy(e)
  if (fingers.has(e.pointerId)) {
    const prev = fingers.size > 1 ? pair() : null
    fingers.set(e.pointerId, p)
    if (prev) {
      const next = pair()
      zoom(next.d / prev.d, prev.mid, next.mid)
      return
    }
    const dx = p[0] - down.pos[0],
      dy = p[1] - down.pos[1]
    if (down.moved || Math.hypot(dx, dy) > 4) {
      down.moved = true
      fit = false
      canvas.style.cursor = 'grabbing'
      view.x = down.x - dx / view.s
      view.y = down.y - dy / view.s
      clampView()
      renderSoon()
    }
  } else if (e.pointerType !== 'touch') {
    const id = hitTest(p)
    const part = partAt(id, p)
    if (id !== over || part !== hoveredPart) {
      hoveredPart = part
      over = id
      renderSoon()
    }
    canvas.style.cursor = id >= 0 ? 'pointer' : 'grab'
    tip.hidden = id < 0
    if (id >= 0) {
      tip.textContent = places[id].name + (places[id].underground ? ' · 地下' : '')
      tip.style.left = clamp(p[0] + 16, 5, view.width - tip.offsetWidth - 5) + 'px'
      tip.style.top = clamp(p[1] - tip.offsetHeight - 14, 5, view.height - tip.offsetHeight - 5) + 'px'
    }
  }
}
function release(e) {
  if (!fingers.delete(e.pointerId)) return
  if (fingers.size) {
    down = { pos: fingers.values().next().value, x: view.x, y: view.y, moved: true }
    return
  }
  canvas.style.cursor = 'grab'
  if (!down.moved && e.type === 'pointerup') {
    const i = hitTest(xy(e))
    if (phones.matches && !panel.hidden) toggle(false)
    else if (i >= 0) openPlace(i, false, partAt(i, xy(e)))
    else if (active !== -1) back()
  }
  down = null
}
canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = release
canvas.onpointerleave = hideTip
canvas.onwheel = e => wheelZoom.spin(e, xy(e))
window.addEventListener('pointerdown', wheelZoom.stop, true)
window.addEventListener('keydown', wheelZoom.stop, true)
window.addEventListener('resize', wheelZoom.stop)
window.addEventListener('hashchange', wheelZoom.stop)
canvas.ondblclick = (e) => {
  if (hitTest(xy(e)) < 0) zoom(1.8, xy(e))
}
const groups = {
  全部: () => true,
  ...(domains ? Object.fromEntries(domains.map(d => [d.name, o => o.domains.includes(d.code)])) : {
    ...(south ? {南境: (o) => o.region === '南境'} : {}),
    ...(ridge ? {泽岭: (o) => o.region === '泽岭'} : {}),
    ...(dawn ? {扶桑蓬莱: (o) => o.region === '东曦'} : {}),
    ...(jade ? {璧海: (o) => o.region === '璧海'} : {}),
    ...(wild ? {荒洲: (o) => o.region === '荒洲'} : {}),
    ...(lotus ? {冥莲: (o) => o.region === '冥莲'} : {}),
    ...(sea ? {沧海: (o) => o.region === '沧海'} : {}),
    ...(abyss ? {星渊: (o) => o.region === '星渊'} : {}),
    ...(strait ? {关海: (o) => o.region === '关海'} : {}),
    ...(liang ? {云梁: (o) => o.region === '云梁'} : {}),
    ...(renew ? {赤州:o=>o.region==='赤州'} : desert ? {十日遗墟: (o) => o.region === '十日遗墟'} : {}),
    ...(steppe ? {槎州: (o) => o.region === '槎州', 妖兽: (o) => o.type === '妖兽'} : {}),
    ...(west ? {锦州: (o) => o.region === '锦州', ...(renew ? {辰州:o=>o.region==='辰州'} : {北辰: (o) => !o.region})} : {}),
  }),
  ...(domains ? {妖兽: (o) => o.type === '妖兽'} : {}),
  城邑: (o) => o.major || ['宗门', '聚落', '港口', '夜市'].includes(o.type),
  遗迹: (o) => ['遗迹', '古都'].includes(o.type) || o.i === 75,
  山水: (o) => ['山川', '水域', '故河', '河川', '水利', '熔岩'].includes(o.type),
  秘境: (o) => ['秘境', '洞穴', '猎场', '洞群'].includes(o.type),
  物产: (o) => ['矿藏', '物产', '灵植'].includes(o.type),
  道路: (o) => (o.kind === 'line' && (!o.water || chapterJourneys.some(r => r.path === o.i)) && ![11, 12].includes(o.i) && o.type !== '熔岩') || o.i === 8,
  地下: (o) => o.underground || o.inner || o.buried || o.tunnel,
}
function toggle(value) {
  panel.hidden = !value
  $('#toggle').setAttribute('aria-expanded', String(value))
  hideTip()
  resize()
}
function row(o) {
  const b = document.createElement('button')
  b.dataset.place = o.i
  const image = new Image()
  image.alt = ''
  image.loading = 'lazy'
  image.src = plateFor(o)
  const title = document.createElement('strong')
  title.textContent = o.name
  const hint = document.createElement('small')
  hint.textContent = (west ? (o.domainName || o.region || '北辰') + ' · ' : '') + o.type
  b.append(image, title, hint)
  b.onclick = () => openPlace(o.i, true)
  return b
}
const regionAlias = new Map([...(renew ? [['十日遗墟','赤州'],['北辰','辰州']] : []),['倒木岭', '槎州'], ['锦川', '锦州']])
function search() {
  const input = $('#query').value.trim()
  const q = regionAlias.get(input) || input
  const province = domains?.find(d => d.name === q)
  const results = interactive.filter(
    (o) =>
      groups[category](o) &&
      (province ? o.domains.includes(province.code) : [o.name, o.alias || '', o.type, o.domainName || '', o.text, o.explore || '', o.i === 6 ? '废矿道' : '', o.region || '北辰'].some((s) => s.includes(q))),
  )
  results.sort(
    (a, b) => (q ? Number(b.name.includes(q)) - Number(a.name.includes(q)) : 0) || a.rank - b.rank,
  )
  $('#num').textContent = results.length + ' 则'
  list.replaceChildren(...results.map(row))
  list.scrollTop = 0
  if (!results.length) {
    const p = document.createElement('p')
    p.textContent = '本卷未见记载，可试试其他分类或地名。'
    list.append(p)
  }
}
for (const name of Object.keys(groups)) {
  const b = document.createElement('button')
  b.textContent = name
  b.setAttribute('aria-pressed', String(category === name))
  b.onclick = () => {
    category = name
    for (const k of $('#genres').children) k.setAttribute('aria-pressed', String(b === k))
    search()
  }
  $('#genres').append(b)
}
function openPlace(id, travel, part = null) {
  const o = places[id]
  if (!o || o.kind === 'area' || o.kind === 'retired') return
  active = id
  activePart = part
  $('#index').hidden = true
  $('#read').hidden = false
  // 兼容单卷入口的离线资源替换。
  $('#painting').src = plateFor(o)
  $('#painting').alt = o.name + '图'
  $('#rubric').textContent = (o.domainName || o.region || '北辰') + (o.inner ? '　/　树腹　/　' : o.underground || o.buried ? '　/　地下　/　' : '　/　') + o.type
  $('#title').textContent = o.name
  $('#desc').textContent = o.text
  $('#visit').hidden = !o.explore
  $('#hook').textContent = o.explore || ''
  itinerary(id)
  const distance = (other) => Math.hypot(other.x - o.x, other.y - o.y)
  const neighbors = interactive
    .filter((n) => n !== o)
    .sort((a, b) => distance(a) - distance(b))
    .slice(0, 4)
  $('#near').replaceChildren(...neighbors.map(row))
  $('.scroll').scrollTop = 0
  toggle(true)
  if (travel) locate(id)
  if (!phones.matches && !travel) {
    const [x, y] = pixel(part || [o.x, o.y])
    if (x < 15 || x > view.width - 15 || y < 15 || y > view.height - 15) locate(id)
  }
}
function back() {
  active = -1
  $('#index').hidden = false
  $('#read').hidden = true
  renderSoon()
}
function full() {
  if (active < 0) return
  $('#unroll img').src = $('#painting').src
  $('#unroll img').alt = $('#painting').alt
  $('#unroll div').textContent = places[active].name
  dialog.showModal()
}
$('#scene').onclick = full
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close()
}
$('#shut').onclick = () => dialog.close()
$('#home').onclick = home
$('#north').onclick = north
for (const [id, book] of [['liang',liang], ['south',south], ['sea',sea], ['lotus',lotus], ['wild',wild], ['jade',jade], ['strait',strait], ['abyss',abyss], ['dawn',dawn], ['ridge',ridge]]) {
  if (book) $('#'+id).onclick = () => focusChapter(book)
  else $('#'+id)?.remove()
}
if (desert) $('#desert').onclick = sunfall
else $('#desert')?.remove()
if (steppe) $('#steppe').onclick = daomu
else $('#steppe')?.remove()
if (west) $('#west').onclick = jinchuan
else {
  $('#west')?.remove()
  $('.volume').innerHTML = '山川志 <i></i> 西陆 · 北辰'
  $('.intro h2').textContent = '北辰故地'
  $('.intro p').textContent = '西倚雪岭，北临冰海。照雪河自群峰间折向东南，载百山之铁、诸部之裘，入望海京。故河以北，犹有前朝旧津。'
}
if (domains) for (const b of document.querySelectorAll('#domainNav [data-code]')) {
  b.onclick = () => focusDomain(b.dataset.code)
}
$('#toggle').onclick = () => toggle(panel.hidden)
$('#back').onclick = back
$('#close').onclick = () => toggle(false)
$('#locate').onclick = () => {
  if (phones.matches) toggle(false)
  locate(active)
}
$('#plus').onclick = () => zoom(1.4)
$('#minus').onclick = () => zoom(1 / 1.4)
$('#labels').onclick = () => {
  labels = !labels
  $('#labels').setAttribute('aria-pressed', String(labels))
  renderSoon()
}
$('#query').oninput = search
window.addEventListener('keydown', (e) => {
  if (dialog.open || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.key === 'Escape') {
    if (active >= 0) back()
    else toggle(false)
    return
  }
  if (e.target.tagName === 'INPUT') return
  if (e.key === '+' || e.key === '=') zoom(1.4)
  else if (e.key === '-') zoom(1 / 1.4)
  else if (e.key === '0') home()
  else if (e.key.toLowerCase() === 'n') north()
  else if (south && e.key.toLowerCase() === 'u') focusChapter(south)
  else if (ridge && e.key.toLowerCase() === 'w') focusChapter(ridge)
  else if (dawn && e.key.toLowerCase() === 'f') focusChapter(dawn)
  else if (jade && e.key.toLowerCase() === 'b') focusChapter(jade)
  else if (wild && e.key.toLowerCase() === 'a') focusChapter(wild, '荒洲')
  else if (lotus && e.key.toLowerCase() === 'm') focusChapter(lotus)
  else if (sea && e.key.toLowerCase() === 'c') focusChapter(sea)
  else if (abyss && e.key.toLowerCase() === 'x') focusChapter(abyss)
  else if (strait && e.key.toLowerCase() === 'g') focusChapter(strait)
  else if (liang && e.key.toLowerCase() === 'y') focusChapter(liang)
  else if (desert && e.key.toLowerCase() === 'd') sunfall()
  else if (steppe && e.key.toLowerCase() === 's') daomu()
  else if (west && e.key.toLowerCase() === 'j') jinchuan()
  else if (e.key === '/') {
    e.preventDefault()
    back()
    toggle(true)
    $('#query').focus()
  } else if (e.key.startsWith('Arrow')) {
    e.preventDefault()
    cancelAnimationFrame(animation)
    fit = false
    view.x += ((Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')) * 60) / view.s
    view.y += ((Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')) * 60) / view.s
    clampView()
    renderSoon()
  }
})
function readHash() {
  let key
  try {
    key = decodeURIComponent(location.hash.slice(1))
    key = regionAlias.get(key) || key
  } catch {
    return
  }
  const domain = domains?.find(d => key === d.name || key === 'dom_fj_' + d.code || key === '区域' + d.code)
  if (domain) return focusDomain(domain.code)
  if (renew) {
    if (['四州','西陆','01-04'].includes(key)) return focusChapter(renew)
    const id=Object.keys(renew.areas).find(n=>[n,renew.areas[n].name,'dom_fj_'+n,'区域'+n].includes(key))
    if (id) return focusChapter(renew,id)
    if (key==='黑市') key='舷下夜市'
    if (key==='瀑布') key='锦源瀑'
    if (key==='废矿道') key='废弃洞穴通道'
    if (key==='无名道场') key='残响台'
  }
  if (south && ['南境','28-29-30-33-34'].includes(key)) return focusChapter(south)
  if (ridge && ['泽岭','20-24-25','万妖'].includes(key)) return focusChapter(ridge)
  if (dawn && ['东曦','26-27','扶桑蓬莱','南林','暘谷'].includes(key)) return focusChapter(dawn,key)
  if (jade && ['璧海','14-16'].includes(key)) return focusChapter(jade)
  if (lotus && ['冥莲','31-32'].includes(key)) return focusChapter(lotus)
  if (sea && ['沧海','11-13'].includes(key)) return focusChapter(sea)
  if (abyss && ['星渊','09-10'].includes(key)) return focusChapter(abyss)
  if (strait && ['关海','青丘境'].includes(key)) return focusChapter(strait, key)
  // 旧版数字链接仍按原分区解释。大域可用图谱编号或名称定位。
  if (wild && ['dom_fj_10','区域10','荒洲','返祖兽岛'].includes(key)) return focusChapter(wild,'荒洲')
  for (const book of [wild, lotus, jade, south, sea, ridge, dawn, abyss, strait]) {
    if (!book) continue
    const region = Object.keys(book.areas).find(k => k === key || book.areas[k].name === key || book.areas[k].short === key)
    if (region) return focusChapter(book, region)
  }
  if (liang && ['云梁','07','08','07-08'].includes(key)) return focusChapter(liang)
  if (desert && ['03','十日遗墟','西漠'].includes(key)) return sunfall()
  if (steppe && ['槎州','02','西北林泽','朔野'].includes(key)) return daomu()
  if (steppe && key === '南草原') return daomu(true)
  if (key === '北辰' || key === '05') return north()
  if (west && ['锦州','04','雪岭西麓'].includes(key)) return jinchuan()
  if (!renew && (key === '赤土牧场' || key === items[61].id)) return openPlace(49, true)
  if (key === '废矿道') return openPlace(6, true)
  if (key === '黑市') return openPlace(58, true)
  if (west && key === '无名道场') key = 'west04-G11'
  if (!key) return home()
  const p = interactive.find((o) => o.name === key || o.id === key || o.worldId === key)
  if (p) {
    const book = p.region === '荒洲' ? wild : p.region === '冥莲' ? lotus : p.region === '璧海' ? jade : p.region === '南境' ? south : p.region === '沧海' ? sea : p.region === '泽岭' ? ridge : p.region === '东曦' ? dawn : p.region === '星渊' ? abyss : p.region === '关海' ? strait : null
    const province = provinceBooks.get(p.domainCode)
    if (province && !renew.areas[p.domainCode]) showDistricts(province.areas && province)
    else showDistricts(renew?.areas[p.domainCode] ? renew : book, p.domainCode)
    openPlace(p.i, true)
  }
}
window.onhashchange = readHash
base.onload = renderSoon
base.src = '合卷/卷底.webp'
new ResizeObserver(resize).observe(stage)
search()
toggle(false)
readHash()
