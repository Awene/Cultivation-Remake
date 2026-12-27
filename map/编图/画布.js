'use strict'
const world = { x: 211, y: 39, w: 1600, h: 944 }
const radiusLimit = Math.ceil(Math.hypot(world.w, world.h))
$('#radiusG').max = radiusLimit
let prairieView = false
const areaBox = (id = selectedArea) =>
  (typeof selectedDomain === 'string' && selectedDomain && DOMAIN_BY_ID.has(selectedDomain)) ? DOMAIN_BY_ID.get(selectedDomain).box :
  prairieView && id === 2 && !xiluActive() ? grassland.box :
  xiluView && id === 2 ? xiluOverview :
  xiluGroup(id) ? xiluBoxes[id] :
  xianmiView && id === 30 ? xianmiOverview :
  xianmiGroup(id) ? xianmiBoxes[id] :
  yunvView && id === 33 ? yunvOverview :
  yunvGroup(id) ? yunvBoxes[id] :
  danguView && id === 28 ? danguOverview :
  danguGroup(id) ? danguBoxes[id] :
  canghaiView && id === 11 ? canghaiOverview :
  canghaiGroup(id) ? canghaiBoxes[id] :
  linyuanView && id === 16 ? linyuanOverview :
  linyuanGroup(id) ? linyuanBoxes[id] :
  wanyaoView && id === 24 ? wanyaoOverview :
  wanyaoGroup(id) ? wanyaoBoxes[id] :
  fusangView && id === 26 ? fusangOverview :
  fusangGroup(id) ? fusangBoxes[id] :
  id === 25 && yunmengActive() ? yunmengBox :
  id === 17 && fanzuActive() ? fanzuBox :
  id === 15 && guanghanActive() ? guanghanBox :
  id === 14 && duanbiActive() ? duanbiBox :
  id === 5 && beichenActive() ? beichenBox :
  abyssView && id === 9 ? abyssOverview :
  abyssGroup(id) ? abyssBoxes[id] :
  straitView && id === 19 ? straitOverview :
  straitGroup(id) && straitBoxes[id] ? straitBoxes[id] :
  liangArea(id) ? [335,398,723,619] :
  id === 3 && doc.packs.includes(desertSheet.pack) ? [303,187,717,420] :
  (id ? ATLAS.regions[id - 1].box : [211, 39, 1811, 983])
const layers = {
  boundary: true,
  numbers: false,
  names: true,
  point: true,
  radius: true,
  line: true,
  inner: false,
  area: true,
  comment: true,
}
const toggles = {
  boundary: '分区边界',
  numbers: '区域编号',
  names: '地名',
  point: '地点',
  radius: '地点绘制圈',
  line: '路线',
  inner: '树腹通路',
  area: '范围',
  comment: '批注',
}
const ctx = map.getContext('2d'),
  stage = $('#stage'),
  sprites = {}
for (const [k, p] of Object.entries(paths)) sprites[k] = new Path2D(p)
const bounds = (x, a, b) => Math.min(b, Math.max(a, x))
const inSheet = ([x, y]) => x >= world.x && y >= world.y && x <= world.x + world.w && y <= world.y + world.h
const round = (n) => Math.round(n * 100) / 100
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const bbox = (pts) => {
  const x = pts.map((p) => p[0]),
    y = pts.map((p) => p[1])
  return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]
}
const centerOf = (g) => {
  const [x, y, r, b] = bbox(g.points)
  return [(x + r) / 2, (y + b) / 2]
}
const translated = (g, to, from) => ({
  ...g,
  points: g.points.map(([x, y]) => [round(x + to[0] - from[0]), round(y + to[1] - from[1])]),
})
function extentPoints(g) {
  if (!g.radiusG) return g.points
  const [[x, y]] = g.points, r = g.radiusG
  return [[x - r, y - r], [x + r, y + r]]
}
function rectView([l, t, r, b], w, h, pad = 30, above = pad, below = pad) {
  const s = Math.min(Math.max(50, w - 2 * pad) / (r - l), Math.max(50, h - above - below) / (b - t))
  return { w, h, s, x: (l + r) / 2, y: (t + b) / 2 + (below - above) / (2 * s) }
}
let view = { w: 0, h: 0, x: 960, y: 238, s: 2 },
  fitted = true,
  frame = 0,
  hits = [],
  mode = 'pan',
  erasingNodes = false,
  pinsOnlyMode = false,
  linesOnlyMode = false,
  topoViewMode = false,
  savedLayerState = null,
  targetId = '',
  draft = [],
  draftPast = [],
  draftFuture = [],
  mouse,
  gesture,
  loaded = false
function toPixel([x, y], v = view) {
  return [(x - v.x) * v.s + v.w / 2, (y - v.y) * v.s + v.h / 2]
}
function toWorld([x, y], v = view) {
  return [round(v.x + (x - v.w / 2) / v.s), round(v.y + (y - v.h / 2) / v.s)]
}
function localXY(e) {
  const r = map.getBoundingClientRect()
  return [e.clientX - r.left, e.clientY - r.top]
}
function cursorWorld(e) {
  return toWorld(localXY(e))
}
const minimum = { line: 2, area: 3, point: 1 }
const visible = (d) => d.geom && layers[d.type === '批注' ? 'comment' : d.geom.kind]
function reveal(d) {
  layers[d.type === '批注' ? 'comment' : d.geom.kind] = true
  syncLayers()
}
const tagData = atob(ATLAS.rle),
  tagMap = new Uint8Array(3840 * 2266)
let offset = 0
for (let i = 0; i < tagData.length; i += 3) {
  const count = tagData.charCodeAt(i + 1) * 256 + tagData.charCodeAt(i + 2)
  tagMap.fill(tagData.charCodeAt(i), offset, offset + count)
  offset += count
}
function regionOf([x, y]) {
  const i = Math.floor((x - 211) * 2.4),
    j = Math.floor((y - 39) * 2.4)
  const land = i >= 0 && i < 3840 && j >= 0 && j < 2266 ? tagMap[j * 3840 + i] : 0
  return abyssLand(x,y,straitLand(x,y,land))
}
function paintSoon() {
  if (!frame)
    frame = requestAnimationFrame(() => {
      frame = 0
      const dpr = map.width / view.w
      if (!view.w || !view.h) return
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      hits = render(ctx, view, false)
      // 只有可编辑的顶点才显示删点工具，锁定范围和隐藏的路线均不参与。
      const hasNodes = hits.some(h => h.vertex != null)
      $('#eraseNodes').hidden = !hasNodes
      if (!hasNodes && erasingNodes) setErasingNodes(false)
      $('#compass').hidden = view.s < 1.1
      $('#ratio').textContent = Math.round((view.s / homeView().s) * 100) + '%'
    })
}
const homeView = () =>
  rectView(areaBox(), view.w, view.h, view.w < 630 ? 15 : 44, view.h < 390 ? 46 : 66, view.h < 390 ? 33 : 56)
function resize() {
  const w = map.clientWidth,
    h = map.clientHeight,
    dpr = Math.min(2, devicePixelRatio)
  map.width = Math.round(w * dpr)
  map.height = Math.round(h * dpr)
  view.w = w
  view.h = h
  if (fitted) view = homeView()
  paintSoon()
}
function fitArea() {
  fitted = true
  view = homeView()
  paintSoon()
}
function allBox() {
  const pts = doc.items.flatMap((d) => d.geom ? extentPoints(d.geom) : []),
    [x, y, r, b] = areaBox()
  return bbox(
    pts.concat([
      [x, y],
      [r, b],
    ]),
  )
}
function fitAll() {
  view = rectView(allBox(), view.w, view.h, 53, 88, 62)
  fitted = false
  paintSoon()
}
function focusObject(d, near = false) {
  reveal(d)
  const c = centerOf(d.geom),
    [x, y] = toPixel(c)
  if (!near && x > 55 && x < view.w - 55 && y > 90 && y < view.h - 75) return
  fitted = false
  if (near) {
    const [x, y, r, b] = bbox(extentPoints(d.geom))
    view = rectView([x - 27, y - 24, r + 27, b + 24], view.w, view.h, 55, 80, 52)
    view.s = Math.min(14, view.s)
  } else {
    view.x = c[0]
    view.y = c[1]
  }
  paintSoon()
}
function zoom(f, p = [view.w / 2, view.h / 2]) {
  fitted = false
  const prev = view.s
  view.s = bounds(prev * f, Math.min(0.28, view.w / 1750, view.h / 1100), 24)
  view.x += (p[0] - view.w / 2) * (1 / prev - 1 / view.s)
  view.y += (p[1] - view.h / 2) * (1 / prev - 1 / view.s)
  clampView()
  paintSoon()
}
function clampView() {
  view.x = bounds(view.x, 211, 1811)
  view.y = bounds(view.y, 39, 983)
}
function render(c, v, output, show = layers, prepared) {
  const compact = v.s < ((straitView || abyssView || fusangView || wanyaoView || linyuanView || canghaiView || danguView || yunvView || xianmiView || xiluView) && output !== 'all' ? 1.12 : 1.6)
  const objects = [],
    occupied = [],
    all = doc.items.filter((d) => {
      if (!d.geom) return false
      if (d.id === fallenWood.tunnel && d.geom.kind === 'line') {
        return output === 'all' || show.inner || (!output && active === d.id)
      }
      return output === 'all' || visible(d)
    })
  const line = (pts, close) => {
    c.beginPath()
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
    if (close) c.closePath()
  }
  const project = (p) => toPixel(p, v)
  c.save()
  c.fillStyle = '#e3d4bd'
  c.fillRect(0, 0, v.w, v.h)
  if (loaded) {
    c.imageSmoothingQuality = 'high'
    drawSheet(c, v, show, prepared)
  }
  c.lineJoin = c.lineCap = 'round'
  const data = all.map((d) => {
    const geom = !output && gesture?.preview && gesture.id === d.id ? gesture.preview : d.geom
    const pts = geom.points.map(project),
      sel = !output && active === d.id,
      kind = geom.kind
    let pos = kind === 'line' ? midway(pts) : project(centerOf(geom))
    const badge = grassland.badge[d.id] || desertBadges[d.id] || liangDraft.badges[d.id] || straitDraft.badges[d.id] || abyssDraft.badges[d.id] || fusangDraft.badges[d.id] || yunmengDraft.badges[d.id] || wanyaoDraft.badges[d.id] || guanghanDraft.badges[d.id] || linyuanDraft.badges[d.id] || duanbiDraft.badges[d.id] || canghaiDraft.badges[d.id] || danguDraft.badges[d.id] || yunvDraft.badges[d.id] || xianmiDraft.badges[d.id] || fanzuDraft.badges[d.id] || xiluDraft.badges[d.id] || beichenDraft.badges[d.id]
    if (kind === 'area' && badge) {
      const [u,v] = badge, [l,t,r,b] = bbox(pts)
      pos = [l + u*(r-l), t + v*(b-t)]
    }
    const [color, sym] = palette[d.type]
    const radius = geom.radiusG && (show.radius || output === 'all') ? geom.radiusG * v.s : 0
    return { id: d.id, d, sel, kind, pts, pos, color, sym, radius, locked: geom.locked }
  })
  if (liangActive() && !compact) spaceRouteBadges(data, v.s, output, liangIds, liangMinor)
  if (abyssActive()) spaceRouteBadges(data, v.s, output, abyssIds, abyssMinor)
  if (fusangActive()) spaceRouteBadges(data, v.s, output, fusangIds, fusangMinor)
  if (yunmengActive()) spaceRouteBadges(data, v.s, output, yunmengIds, yunmengMinor)
  if (wanyaoActive()) spaceRouteBadges(data, v.s, output, wanyaoIds, wanyaoMinor)
  if (guanghanActive()) spaceRouteBadges(data, v.s, output, guanghanIds, guanghanMinor)
  if (linyuanActive()) spaceRouteBadges(data, v.s, output, linyuanIds, linyuanMinor)
  if (duanbiActive()) spaceRouteBadges(data, v.s, output, duanbiIds, duanbiMinor)
  if (canghaiActive()) spaceRouteBadges(data, v.s, output, canghaiIds, canghaiMinor)
  if (danguActive()) spaceRouteBadges(data, v.s, output, danguIds, danguMinor)
  if (yunvActive()) spaceRouteBadges(data, v.s, output, yunvIds, yunvMinor)
  if (xianmiActive()) spaceRouteBadges(data, v.s, output, xianmiIds, xianmiMinor)
  if (fanzuActive()) spaceRouteBadges(data, v.s, output, fanzuIds, fanzuMinor)
  if (xiluActive()) spaceRouteBadges(data, v.s, output, xiluIds, xiluMinor)
  if (beichenActive()) spaceRouteBadges(data, v.s, output, beichenIds, beichenMinor)
  if (straitActive()) spaceRouteBadges(data, v.s, output, straitIds, straitMinor)
  // 绘制圈只给制图时估算占地。圆心跟着针尖，圈面和圆周都不拦截地图操作。
  for (const o of data) {
    if (!o.radius) continue
    c.save()
    c.beginPath()
    c.arc(...o.pos, o.radius, 0, 2 * Math.PI)
    if (o.sel) {
      c.fillStyle = o.color + '16'
      c.fill()
    }
    c.strokeStyle = '#fffae8bb'
    c.lineWidth = o.sel ? 4 : 2.5
    c.stroke()
    c.strokeStyle = o.color + (o.sel ? 'ff' : 'b3')
    c.lineWidth = o.sel ? 2 : 1.4
    c.setLineDash(o.radius < 15 ? [3, 3] : [7, 5])
    c.stroke()
    c.restore()
  }
  // 再多范围也不遮住地点。选择后显示可调整的顶点。
  for (const o of data
    .filter((o) => o.kind !== 'point')
    .sort((a, b) => (b.kind === 'area') - (a.kind === 'area'))) {
    const area = o.kind === 'area'
    const boldLine = linesOnlyMode && !area && !output
    line(o.pts, area)
    if (area) {
      c.fillStyle = o.color + (o.locked && !o.sel && /^(prairie|liang|strait|abyss|fusang|yunmeng|wanyao|guanghan|linyuan|duanbi|canghai|dangu|yunv|xianmi|fanzu|xilu)-/.test(o.id) ? '12' : '36')
      // 星渊的夜空与暘谷的金渊已画入地形。保留锁定外沿，避免再覆一层色。
      if ((o.id !== 'abyss-sky' && o.id !== 'fusang-yanggu') || o.sel) c.fill()
    }
    c.lineWidth = o.sel ? (boldLine ? 7.2 : 6) : boldLine ? (compact ? 4.4 : 6.4) : compact ? 2.5 : 4.5
    c.strokeStyle = boldLine ? '#fffaf0e8' : '#fff8dcc9'
    c.stroke()
    c.setLineDash(area ? [] : [7, 5])
    c.lineWidth = o.sel ? (boldLine ? 3.8 : 3.1) : boldLine ? (compact ? 2.4 : 3.4) : compact ? 1.25 : 2.2
    c.strokeStyle = o.color
    c.stroke()
    c.setLineDash([])
    if ((!compact || boldLine) && !area && o.d.flow && o.d.flow !== 'none') arrowHeads(c, o)
    if (!o.locked) objects.push({ ...o, shape: true })
  }
  // 远看时优先留出城港、山门和主要通路的题名位置。
  const detailed = id => liangIds.has(id) || straitIds.has(id) || abyssIds.has(id) || fusangIds.has(id) || yunmengIds.has(id) || wanyaoIds.has(id) || guanghanIds.has(id) || linyuanIds.has(id) || duanbiIds.has(id) || canghaiIds.has(id) || danguIds.has(id) || yunvIds.has(id) || xianmiIds.has(id) || fanzuIds.has(id) || xiluIds.has(id)
  const primary = id => liangPrimary.has(id) || straitDraft.primary.has(id) || abyssDraft.primary.has(id) || fusangDraft.primary.has(id) || yunmengDraft.primary.has(id) || wanyaoDraft.primary.has(id) || guanghanDraft.primary.has(id) || linyuanDraft.primary.has(id) || duanbiDraft.primary.has(id) || canghaiDraft.primary.has(id) || danguDraft.primary.has(id) || yunvDraft.primary.has(id) || xianmiDraft.primary.has(id) || fanzuDraft.primary.has(id) || xiluDraft.primary.has(id) || beichenDraft.primary.has(id)
  const priority = o => {
    if (o.sel) return 3
    if (liangIds.has(o.id) && ['宗门','城市'].includes(o.d.type)) return 2
    if ((straitDraft.primary.has(o.id) || abyssDraft.primary.has(o.id) || fusangDraft.primary.has(o.id) || yunmengDraft.primary.has(o.id) || wanyaoDraft.primary.has(o.id) || guanghanDraft.primary.has(o.id) || linyuanDraft.primary.has(o.id) || duanbiDraft.primary.has(o.id) || canghaiDraft.primary.has(o.id) || danguDraft.primary.has(o.id) || yunvDraft.primary.has(o.id) || xianmiDraft.primary.has(o.id) || fanzuDraft.primary.has(o.id) || xiluDraft.primary.has(o.id) || beichenDraft.primary.has(o.id)) && ['宗门','城市','港口'].includes(o.d.type)) return 2
    return primary(o.id) ? 1 : 0
  }
  const ordered = data.sort((a, b) => priority(b) - priority(a))
  const r = output ? 13 : 12
  for (const o of ordered) {
    const [x, y] = o.pos
    if (x < -90 || y < -40 || x > v.w + 90 || y > v.h + 45) continue
    // 合境落点多，初看时突出主城和水工，次级圆点仍可点按放大。
    // 开启“仅看标点”时完整展开全部标点；开启“仅看连线”时简化所有地点为彩点并完整展开全部路线徽标。
    const forceSmall = (linesOnlyMode || topoViewMode) && !output && o.kind === 'point'
    const minor = (pinsOnlyMode || ((linesOnlyMode || topoViewMode) && o.kind === 'line')) ? false : (liangMinor(o, v.s, output) || straitMinor(o, v.s, output) || abyssMinor(o, v.s, output) || fusangMinor(o, v.s, output) || yunmengMinor(o, v.s, output) || wanyaoMinor(o, v.s, output) || guanghanMinor(o, v.s, output) || linyuanMinor(o, v.s, output) || duanbiMinor(o, v.s, output) || canghaiMinor(o, v.s, output) || danguMinor(o, v.s, output) || yunvMinor(o, v.s, output) || xianmiMinor(o, v.s, output) || fanzuMinor(o, v.s, output) || xiluMinor(o, v.s, output))
    if ((forceSmall || compact || minor) && !o.sel) {
      o.small = true
      o.p = [x, y]
      if (!forceSmall && minor && !compact) {
        // 合览密集处只让小圆点避开城门和路线徽标。引线仍指向原坐标。
        if (straitIds.has(o.id) || abyssIds.has(o.id) || fusangIds.has(o.id) || yunmengIds.has(o.id) || wanyaoIds.has(o.id) || guanghanIds.has(o.id) || linyuanIds.has(o.id) || duanbiIds.has(o.id) || canghaiIds.has(o.id) || danguIds.has(o.id) || yunvIds.has(o.id) || xianmiIds.has(o.id) || fanzuIds.has(o.id) || xiluIds.has(o.id)) {
          const free = (u,t) => !occupied.some(([l,a,r,b]) => u>l-5 && u<r+5 && t>a-5 && t<b+5)
            && !ordered.some(other=>other!==o && Math.abs(u-other.pos[0])<9 && Math.abs(t-other.pos[1])<9)
          if (!free(x,y)) {
            search: for (const gap of ((abyssIds.has(o.id) || fusangIds.has(o.id) || yunmengIds.has(o.id) || wanyaoIds.has(o.id) || guanghanIds.has(o.id) || linyuanIds.has(o.id) || duanbiIds.has(o.id) || canghaiIds.has(o.id) || danguIds.has(o.id) || yunvIds.has(o.id) || xianmiIds.has(o.id) || fanzuIds.has(o.id) || xiluIds.has(o.id)) ? [10,16,22,28,36,43,50,58,66] : [10,16,22,28,36])) {
              for (const [dx,dy] of [[1,0],[-1,0],[0,-1],[0,1],[.7,-.7],[-.7,-.7],[.7,.7],[-.7,.7]]) {
                const p = [x+dx*gap,y+dy*gap]
                if (free(...p)) { o.p = p; break search }
              }
            }
          }
        }
        const [u,t] = o.p
        occupied.push([u-6,t-6,u+6,t+6])
      }
      continue
    }
    o.p = [x, y - (o.kind === 'point' ? r + 6 : 0)]
    // 选中直线时给线段中点留出操作空间，仍可拖动徽标整体平移。
    if (o.sel && o.kind === 'line' && mode === 'pan') {
      const [l, t, right, bottom] = bbox(o.pts)
      if (right - l >= bottom - t) o.p[1] += y < 80 ? 34 : -34
      else o.p[0] += x > v.w - 60 ? -34 : 34
    }
    occupied.push([o.p[0] - r - 3, o.p[1] - r - 3, o.p[0] + r + 3, o.p[1] + r + 3])
  }
  const intersects = ([l, t, r, b]) => occupied.some((q) => l < q[2] && r > q[0] && t < q[3] && b > q[1])
  c.font = 'bold ' + (output ? 16 : 15) + 'px STKaiti,KaiTi,SimSun,serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (const o of ordered) {
    if (o.small || !o.p || (!show.names && !o.sel)) continue
    const [x, y] = o.p
    let name = o.d.name.trim() || '未命名'
    if (name.length > 14) name = name.slice(0, 13) + '…'
    const w = c.measureText(name).width + 16,
      h = 25
    const places = [
      [x + 16, y - h / 2],
      [x - w - 16, y - h / 2],
      [x - w / 2, y - 44],
      [x - w / 2, y + 20],
      [x + 12, y - 38],
      [x - w - 12, y - 38],
    ]
    if (o.kind === 'line') places.unshift([x - w / 2, y - 46], [x - w / 2, y + 19])
    if (primary(o.id) || (output && detailed(o.id))) {
      // 局部密集时沿徽标四周找最近的空位，远处题签用引线连回实际落点。
      for (const gap of [19, 29, 40, 53, 66]) {
        for (const dx of [0, -gap, gap, -w/2, w/2]) {
          places.push([x-w/2+dx,y-gap-h],[x-w/2+dx,y+gap])
        }
        for (const dy of [0, -gap/2, gap/2])
          places.push([x+gap,y-h/2+dy],[x-gap-w,y-h/2+dy])
      }
    }
    const ok = ([u, t]) => u > 0 && t > 0 && u + w < v.w && t + h < v.h
    const pos =
      places.find((p) => ok(p) && !intersects([p[0] - 1, p[1] - 2, p[0] + w + 1, p[1] + h + 2])) ||
      ((o.sel || output) && places.find(ok))
    if (!pos) continue
    const [u, t] = pos
    o.label = [u, t, u + w, t + h]
    occupied.push(o.label)
    if (detailed(o.id)) {
      const end = [bounds(x,u,u+w),bounds(y,t,t+h)]
      if (distance(o.p,end)>22) {
        c.save()
        c.beginPath()
        c.moveTo(x,y)
        c.lineTo(...end)
        c.strokeStyle = '#fff9e9'
        c.lineWidth = 3
        c.stroke()
        c.strokeStyle = o.color
        c.lineWidth = 1
        c.stroke()
        c.restore()
      }
    }
    c.save()
    c.shadowColor = '#38271335'
    c.shadowBlur = 4
    c.shadowOffsetY = 1
    c.fillStyle = o.sel ? '#153e37' : '#fffaebf5'
    c.beginPath()
    c.roundRect(u, t, w, h, 5)
    c.fill()
    c.restore()
    c.strokeStyle = o.sel ? '#e5cb96' : o.color + '77'
    c.lineWidth = 0.8
    c.stroke()
    c.fillStyle = o.sel ? '#fff9e3' : '#302e23'
    c.fillText(name, u + w / 2, t + h / 2 + 1)
  }
  for (const o of ordered.reverse()) {
    if (!o.p) continue
    const [x, y] = o.p
    c.save()
    c.translate(x, y)
    if (o.small) {
      if (o.p !== o.pos && distance(o.p,o.pos)>1) {
        c.beginPath()
        c.moveTo(o.pos[0]-x,o.pos[1]-y)
        c.lineTo(0,0)
        c.lineWidth = 1
        c.strokeStyle = o.color+'bb'
        c.stroke()
      }
      c.beginPath()
      c.arc(0, 0, bounds(3 * v.s, 2, 4), 0, Math.PI * 2)
      c.fillStyle = o.color
      c.strokeStyle = '#fff9e9'
      c.lineWidth = 1
      c.fill()
      c.stroke()
      c.restore()
      objects.push(o)
      continue
    }
    if (o.sel) {
      c.fillStyle = '#fef6c4c0'
      c.beginPath()
      c.arc(0, 0, r + 5, 0, 7)
      c.fill()
      c.strokeStyle = '#915530'
      c.lineWidth = 1.3
      c.stroke()
    }
    if (o.kind === 'point') {
      c.beginPath()
      c.moveTo(-6, 8)
      c.lineTo(0, r + 6)
      c.lineTo(6, 8)
      c.strokeStyle = '#fffaed'
      c.lineWidth = 3
      c.stroke()
      c.fillStyle = o.color
      c.fill()
    }
    c.beginPath()
    c.arc(0, 0, r, 0, Math.PI * 2)
    c.lineWidth = 1.7
    c.strokeStyle = '#fff9e9'
    c.fillStyle = o.color
    c.fill()
    c.stroke()
    if (o.d.note || o.d.state === '待改') {
      c.beginPath()
      c.arc(10, -9, 4, 0, 7)
      c.fillStyle = '#c04826'
      c.fill()
      c.stroke()
    }
    c.scale(0.72, 0.72)
    c.translate(-12, -12)
    c.lineWidth = 1.9
    c.stroke(sprites[o.sym])
    c.restore()
    if (o.locked && !output) {
      c.save()
      c.translate(x - 10, y + 9)
      c.fillStyle = '#234c42'
      c.strokeStyle = '#fffae8'
      c.lineWidth = 1.5
      c.beginPath()
      c.arc(0, 0, 7, 0, Math.PI * 2)
      c.fill()
      c.stroke()
      c.beginPath()
      c.arc(0, -1.5, 2.3, Math.PI, 2 * Math.PI)
      c.stroke()
      c.fillStyle = c.strokeStyle
      c.fillRect(-3.4, -1.5, 6.8, 5)
      c.restore()
    }
    objects.push(o)
  }
  if (show.numbers) drawNumbers(c, v)
  if (!output) {
    const sel = data.find((d) => d.sel && !d.locked)
    if (sel && mode === 'pan') {
      if (sel.radius) drawRadiusHandle(c, objects, sel, v)
      else if (sel.kind !== 'point') drawHandles(c, objects, sel.pts, sel.kind, sel.color, sel.id)
    }
    if (draft.length) {
      const pts = (gesture?.obj?.drawing && gesture.preview ? gesture.preview.points : draft).map(project)
      const hoverHandle = mouse && hit(mouse, true)
      line(!erasingNodes && mouse && !gesture?.obj && !hoverHandle ? pts.concat([mouse]) : pts, mode === 'area')
      if (mode === 'area') {
        c.fillStyle = '#20675622'
        c.fill()
      }
      c.strokeStyle = '#1f5648'
      c.setLineDash([6, 4])
      c.lineWidth = 2.4
      c.stroke()
      c.setLineDash([])
      if (mode === 'area' && pts.length >= 3) {
        line([pts.at(-1), pts[0]], false)
        c.setLineDash([2, 5])
        c.stroke()
        c.setLineDash([])
      }
      drawHandles(c, objects, pts, mode, '#1f5648', null)
    }
  }
  c.restore()
  if (topoViewMode && !output) drawTopologyOverlay(c, v, project)
  return objects
}
// 实时计算并叠加路径拓扑预览（与 编图/统一编号.mjs 及 prototype/world/graph.mjs 使用完全一致的算法：
// 1. 仅统计交通线（商路/水域/洞穴），长城等非路径不纳入；
// 2. 起终点<=8.5G、途经<=5.5G 自动吸附真实节点；
// 3. 跨线 T 字交汇/海航分叉/河道汇流自动合成虚拟交汇点（青色菱形 ◆）；
// 4. 水域允许一端为山间自然河源/入海口（蓝灰圈 ○源/口），仅真断头报红圈 ×未吸附）
function drawTopologyOverlay(c, v, project) {
  const trafficTypes = new Set(['商路', '水域', '洞穴'])
  const pts = []
  const lines = []
  const barriers = []
  for (const d of doc.items) {
    if (!d.geom || d.type === '批注') continue
    const geom = gesture?.preview && gesture.id === d.id ? gesture.preview : d.geom
    if (d.type === '屏障' || (geom.kind !== 'point' && (d.name || '').trim() === '屏障')) {
      barriers.push({ d, kind: geom.kind, pts: geom.points })
      continue
    }
    if (geom.kind === 'point') pts.push({ id: d.id, name: d.name, type: d.type, coord: geom.points[0] })
    else if (geom.kind === 'line' && trafficTypes.has(d.type)) lines.push({ d, pts: geom.points })
  }
  const distToSeg = (p, a, b) => {
    const vx = b[0] - a[0], vy = b[1] - a[1], l2 = vx * vx + vy * vy
    if (l2 < 1e-9) return { d: Math.hypot(p[0] - a[0], p[1] - a[1]), proj: a, t: 0 }
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / l2))
    const proj = [a[0] + t * vx, a[1] + t * vy]
    return { d: Math.hypot(p[0] - proj[0], p[1] - proj[1]), proj, t }
  }
  const snapPt = (p, maxD) => {
    let best = null, bestD = maxD
    for (const n of pts) {
      const dist = Math.hypot(n.coord[0] - p[0], n.coord[1] - p[1])
      if (dist < bestD) { bestD = dist; best = n }
    }
    return best
  }
  const junctions = []
  const getOrAddJunc = (coord) => {
    for (const j of junctions) if (Math.hypot(j.coord[0] - coord[0], j.coord[1] - coord[1]) <= 6.0) return j
    const j = { id: 'junc_' + junctions.length, coord, isJunc: true }
    junctions.push(j)
    return j
  }
  for (const { d, pts: lpts } of lines) {
    for (const endPt of [lpts[0], lpts.at(-1)]) {
      if (snapPt(endPt, 8.5)) continue
      let bestHit = null, bestD = 5.5
      for (const other of lines) {
        if (other.d.id === d.id) continue
        for (let i = 0; i < other.pts.length - 1; i++) {
          const res = distToSeg(endPt, other.pts[i], other.pts[i + 1])
          if (res.d < bestD) { bestD = res.d; bestHit = res.proj }
        }
      }
      if (bestHit) getOrAddJunc(bestHit)
    }
  }
  const snapJunc = (p, maxD) => {
    let best = null, bestD = maxD
    for (const j of junctions) {
      const dist = Math.hypot(j.coord[0] - p[0], j.coord[1] - p[1])
      if (dist < bestD) { bestD = dist; best = j }
    }
    return best
  }

  const deg = new Map(pts.map(n => [n.id, 0]))
  const edges = []
  const unsnapped = []
  const waterEnds = []
  for (const { d, pts: lpts } of lines) {
    const cumLen = [0]
    for (let i = 1; i < lpts.length; i++) cumLen.push(cumLen[i - 1] + Math.hypot(lpts[i][0] - lpts[i - 1][0], lpts[i][1] - lpts[i - 1][1]))
    const ordered = []
    for (let i = 0; i < lpts.length; i++) {
      const isEnd = i === 0 || i === lpts.length - 1
      const hitN = snapPt(lpts[i], isEnd ? 8.5 : 5.5)
      if (hitN) ordered.push({ pos: cumLen[i], node: hitN })
      else {
        const hitJ = snapJunc(lpts[i], isEnd ? 7.0 : 5.5)
        if (hitJ) ordered.push({ pos: cumLen[i], node: hitJ })
      }
      if (i < lpts.length - 1) {
        const segLen = cumLen[i + 1] - cumLen[i]
        for (const j of junctions) {
          const res = distToSeg(j.coord, lpts[i], lpts[i + 1])
          if (res.d <= 5.5) ordered.push({ pos: cumLen[i] + res.t * segLen, node: j })
        }
      }
    }
    ordered.sort((a, b) => a.pos - b.pos)
    const via = []
    for (const h of ordered) if (via.at(-1)?.id !== h.node.id) via.push(h.node)

    const sHit = snapPt(lpts[0], 8.5) || snapJunc(lpts[0], 7.0)
    const eHit = snapPt(lpts.at(-1), 8.5) || snapJunc(lpts.at(-1), 7.0)
    if (sHit && via[0]?.id !== sHit.id) via.unshift(sHit)
    if (eHit && via.at(-1)?.id !== eHit.id) via.push(eHit)

    const isNaturalWaterEnd = d.type === '水域' && via.length >= 2 && (Boolean(sHit) || Boolean(eHit))
    if (!sHit) {
      if (isNaturalWaterEnd) waterEnds.push({ coord: lpts[0], name: d.name })
      else unsnapped.push({ coord: lpts[0], name: d.name })
    }
    if (!eHit) {
      if (isNaturalWaterEnd) waterEnds.push({ coord: lpts.at(-1), name: d.name })
      else unsnapped.push({ coord: lpts.at(-1), name: d.name })
    }

    const restricted = /封航|废弃|断绝|禁行/.test((d.name || '') + ' ' + (d.desc || ''))
    const col = restricted ? '#c9402e' : d.type === '水域' ? '#146ca0' : d.type === '洞穴' ? '#7146a0' : '#147a5e'
    for (let i = 0; i < via.length - 1; i++) {
      const a = via[i], b = via[i + 1]
      if (a.id === b.id) continue
      if (!a.isJunc) deg.set(a.id, (deg.get(a.id) || 0) + 1)
      if (!b.isJunc) deg.set(b.id, (deg.get(b.id) || 0) + 1)
      edges.push({ a, b, col, restricted, flow: d.flow || 'both' })
    }
  }

  c.save()
  c.lineCap = 'round'
  // 0. 高亮不可通行「屏障」（暗绯粗双线 + 斜纹警示）
  for (const b of barriers) {
    const ppts = b.pts.map(project)
    if (ppts.length < 2) continue
    c.beginPath()
    ppts.forEach(([x, y], idx) => idx ? c.lineTo(x, y) : c.moveTo(x, y))
    if (b.kind === 'area') {
      c.closePath()
      c.fillStyle = 'rgba(139, 30, 36, 0.18)'
      c.fill()
    }
    c.setLineDash([])
    c.strokeStyle = 'rgba(255, 248, 236, 0.9)'
    c.lineWidth = 8.5
    c.stroke()
    c.strokeStyle = '#8b1e24'
    c.lineWidth = 4.2
    c.stroke()
    c.setLineDash([4, 8])
    c.strokeStyle = '#f5d0c5'
    c.lineWidth = 2.0
    c.stroke()
    c.setLineDash([])
  }
  // 1. 直线拓扑边
  for (const e of edges) {
    const [x1, y1] = project(e.a.coord), [x2, y2] = project(e.b.coord)
    if (Math.max(x1, x2) < -60 || Math.min(x1, x2) > v.w + 60 || Math.max(y1, y2) < -60 || Math.min(y1, y2) > v.h + 60) continue
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2)
    c.setLineDash(e.restricted ? [7, 5] : [])
    c.strokeStyle = 'rgba(255, 251, 238, 0.88)'
    c.lineWidth = 6.2
    c.stroke()
    c.strokeStyle = e.col
    c.lineWidth = 3.2
    c.stroke()
    if (e.flow === 'forward' || e.flow === 'reverse') {
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2
      const ang = Math.atan2(y2 - y1, x2 - x1) + (e.flow === 'reverse' ? Math.PI : 0)
      c.save(); c.translate(mx, my); c.rotate(ang)
      c.setLineDash([])
      c.beginPath(); c.moveTo(7, 0); c.lineTo(-5, -4.8); c.lineTo(-3, 0); c.lineTo(-5, 4.8); c.closePath()
      c.fillStyle = e.col; c.strokeStyle = '#fffbee'; c.lineWidth = 1.2; c.stroke(); c.fill()
      c.restore()
    }
  }
  c.setLineDash([])
  // 2. 虚拟 T 字交汇点（青色菱形 ◆）
  for (const j of junctions) {
    const [x, y] = project(j.coord)
    if (x < -20 || x > v.w + 20 || y < -20 || y > v.h + 20) continue
    const r = 6.2
    c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath()
    c.fillStyle = '#fffdf5'; c.fill()
    c.lineWidth = 2.2; c.strokeStyle = '#0e7c86'; c.stroke()
  }
  // 3. 连通节点圆环与度数
  let connectedCount = 0
  c.font = 'bold 10.5px ui-monospace, Consolas, sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (const n of pts) {
    const dCount = deg.get(n.id) || 0
    if (dCount > 0) connectedCount++
    const [x, y] = project(n.coord)
    if (x < -30 || x > v.w + 30 || y < -30 || y > v.h + 30) continue
    if (dCount > 0) {
      const r = v.s >= 1.8 ? 8.5 : 5.2
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2)
      c.fillStyle = '#fffdf5'; c.fill()
      c.lineWidth = 2.4; c.strokeStyle = '#146b53'; c.stroke()
      if (v.s >= 1.8) {
        c.fillStyle = '#124e3d'
        c.fillText(String(dCount), x, y + 0.5)
      }
    } else {
      c.beginPath(); c.arc(x, y, 3.2, 0, Math.PI * 2)
      c.fillStyle = 'rgba(120, 110, 96, 0.45)'; c.fill()
    }
  }
  // 4. 自然河源/河口柔和蓝圈（非报错）
  for (const w of waterEnds) {
    const [x, y] = project(w.coord)
    if (x < -30 || x > v.w + 30 || y < -30 || y > v.h + 30) continue
    c.beginPath(); c.arc(x, y, 5.5, 0, Math.PI * 2)
    c.fillStyle = 'rgba(20, 108, 160, 0.16)'; c.fill()
    c.lineWidth = 1.6; c.strokeStyle = '#2876a8'; c.stroke()
  }
  // 5. 真未吸附断点红虚圈
  c.font = 'bold 11px "Microsoft YaHei", sans-serif'
  for (const u of unsnapped) {
    const [x, y] = project(u.coord)
    if (x < -80 || x > v.w + 80 || y < -40 || y > v.h + 40) continue
    c.beginPath(); c.arc(x, y, 11, 0, Math.PI * 2)
    c.fillStyle = 'rgba(214, 48, 36, 0.18)'; c.fill()
    c.setLineDash([4, 3]); c.lineWidth = 2; c.strokeStyle = '#c92a20'; c.stroke()
    c.setLineDash([])
    if (v.s >= 1.5) {
      const tag = '×未吸附(' + (u.name || '线') + ')'
      const tw = c.measureText(tag).width + 10
      c.fillStyle = 'rgba(186, 36, 26, 0.92)'
      c.beginPath(); c.roundRect(x - tw / 2, y - 28, tw, 17, 5); c.fill()
      c.fillStyle = '#fff'
      c.fillText(tag, x, y - 19)
    }
  }
  c.restore()
  const guide = $('#guide')
  if (guide) {
    guide.textContent = `拓扑预览｜已连通 ${connectedCount} 节点 · 交汇口 ${junctions.length} 处(◆) · 拓扑边 ${edges.length} 条 · 屏障 ${barriers.length} 处 · 真未吸附 ${unsnapped.length} 处`
  }
}
// 沿折线的实际长度安放方向标记，保证短段也能连成一条有方向的商路。
function arrowHeads(c, o) {
  const segments = o.pts.slice(1).map((p, i) => distance(o.pts[i], p))
  const total = segments.reduce((a, b) => a + b, 0)
  if (total < 48) return
  const marks = Math.max(1, Math.floor(total / 230))
  function arrow(x, y, angle) {
    c.save()
    c.translate(x, y)
    c.rotate(angle)
    c.beginPath()
    c.moveTo(6, 0)
    c.lineTo(-6, -5.3)
    c.lineTo(-4, 0)
    c.lineTo(-6, 5.3)
    c.closePath()
    c.fillStyle = o.color
    c.lineWidth = 1.2
    c.strokeStyle = '#fff8df'
    c.stroke()
    c.fill()
    c.restore()
  }
  for (let k = 0; k < marks * 2; k++) {
    let offset = ((k + 0.5) * total) / (marks * 2)
    for (const [i, len] of segments.entries()) {
      if (offset > len || !len) {
        offset -= len
        continue
      }
      const [x, y] = o.pts[i],
        [u, v] = o.pts[i + 1]
      const reverse = o.d.flow === 'reverse' || (o.d.flow === 'both' && k % 2 === 0)
      arrow(
        x + ((u - x) * offset) / len,
        y + ((v - y) * offset) / len,
        Math.atan2(v - y, u - x) + (reverse ? Math.PI : 0),
      )
      break
    }
  }
}
function drawNodeButton(c, x, y, hot) {
  c.save()
  c.beginPath()
  c.arc(x, y, hot ? 10 : 8.5, 0, 2 * Math.PI)
  c.fillStyle = erasingNodes ? (hot ? '#802512' : '#b24429') : (hot ? '#b74f2b' : '#176558')
  c.fill()
  c.strokeStyle = '#fffbee'
  c.lineWidth = 1.7
  c.stroke()
  c.beginPath()
  c.moveTo(x - 4, y)
  c.lineTo(x + 4, y)
  if (!erasingNodes) {
    c.moveTo(x, y - 4)
    c.lineTo(x, y + 4)
  }
  c.stroke()
  c.restore()
}
function drawHandles(c, objects, pts, kind, color, id) {
  const drawing = id === null
  const edges = kind === 'area' && pts.length > 2 ? pts.length : pts.length - 1
  for (let i = 0; !erasingNodes && i < edges; i++) {
    const a = pts[i],
      b = pts[(i + 1) % pts.length],
      len = distance(a, b)
    if (!len) continue
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    let [x, y] = mid
    // 短边把手柄挪到旁边，点按时仍精确插入该边中点。
    if (len < 42) {
      x += (22 * (b[1] - a[1])) / len
      y -= (22 * (b[0] - a[0])) / len
      c.strokeStyle = color
      c.lineWidth = 1.3
      c.beginPath()
      c.moveTo(...mid)
      c.lineTo(x, y)
      c.stroke()
    }
    if (x < -15 || y < -15 || x > c.canvas.clientWidth + 15 || y > c.canvas.clientHeight + 15) continue
    drawNodeButton(c, x, y, mouse && distance(mouse, [x, y]) < 13)
    // 闭合边插在数组末尾，原起点和其他顶点的编号保持不变。
    objects.push({ id, drawing, insert: true, edge: i + 1, pos: [x, y], snap: mid })
  }
  const hot = erasingNodes && mouse && hit(mouse, drawing)
  pts.forEach((p, vertex) => {
    if (erasingNodes) drawNodeButton(c, ...p, hot?.vertex === vertex)
    else dot(c, p, 5.3, color)
    objects.push({ id, drawing, vertex, pos: p })
  })
}
function drawRadiusHandle(c, objects, o, v) {
  const [x, y] = o.pos
  const dragging = gesture?.obj?.resize && gesture.id === o.id
  // 极小的圈旁边拉出一截引线，使圆点不占用地点图标。
  const gap = dragging ? gesture.obj.gap : Math.max(0, 20 - o.radius)
  const reach = o.radius + gap
  const angles = [1, 3, 0, 4, 2, 5, 7, 6].map(i => i * Math.PI / 4)
  const angle = dragging && mouse ? Math.atan2(mouse[1] - y, mouse[0] - x) : angles.find(a => {
    const u = x + reach * Math.cos(a), t = y + reach * Math.sin(a)
    return u > 14 && u < v.w - 14 && t > 55 && t < v.h - 44
  })
  if (angle === undefined) return
  const pos = [x + reach * Math.cos(angle), y + reach * Math.sin(angle)]
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.strokeStyle = o.color
  c.lineWidth = 1.5
  c.setLineDash([3, 4])
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(reach, 0)
  c.stroke()
  c.setLineDash([])
  c.translate(reach, 0)
  c.beginPath()
  c.arc(0, 0, 10, 0, 2 * Math.PI)
  c.fillStyle = dragging ? '#b74f2b' : '#176558'
  c.fill()
  c.strokeStyle = '#fffbed'
  c.stroke()
  c.stroke(new Path2D('M-6 0H6M-3 -3L-6 0L-3 3M3 -3L6 0L3 3'))
  c.restore()
  objects.push({ id: o.id, resize: true, pos, gap, cursor: ['ew', 'nwse', 'ns', 'nesw'][Math.round(angle * 4 / Math.PI) % 4] + '-resize' })
}
function dot(c, [x, y], r, col) {
  c.beginPath()
  c.arc(x, y, r, 0, 7)
  c.fillStyle = '#fffceb'
  c.strokeStyle = col
  c.lineWidth = 2
  c.fill()
  c.stroke()
}
function midway(points, fraction = 0.5) {
  const lengths = points.slice(1).map((p, i) => distance(points[i], p))
  let left = lengths.reduce((a, b) => a + b, 0) * fraction
  for (const [i, l] of lengths.entries()) {
    if (l && left <= l) return points[i].map((x, k) => x + ((points[i + 1][k] - x) * left) / l)
    left -= l
  }
  return points[0]
}
function hit(p, draftOnly = false) {
  const [x, y] = p
  // 节点密集时只删除离指针最近的一个，点到线段或其他标记不做修改。
  if (erasingNodes) {
    let nearest = null, limit = 12
    for (const h of hits) {
      if (h.vertex == null || h.drawing !== draftOnly) continue
      const d = distance(p, h.pos)
      if (d < limit) {
        limit = d
        nearest = h
      }
    }
    return nearest
  }
  for (let i = hits.length - 1; i >= 0; i--) {
    const h = hits[i]
    if (!!h.drawing !== draftOnly) continue
    if (h.insert || h.resize) {
      if (distance(p, h.pos) < (h.resize ? 14 : 12)) return h
      continue
    }
    if (h.vertex != null) {
      if (distance(p, h.pos) < 10) return h
      continue
    }
    if (h.shape) {
      let inside = false
      for (let a = 0, b = h.pts.length - 1; a < h.pts.length; b = a++) {
        if (a === 0 && h.kind === 'line') continue
        const [u, v] = h.pts[b],
          [U, V] = h.pts[a],
          dx = U - u,
          dy = V - v
        const t = bounds(((x - u) * dx + (y - v) * dy) / (dx * dx + dy * dy || 1), 0, 1)
        const snap = [u + t * dx, v + t * dy]
        if (distance(p, snap) <= 6) return { ...h, edge: a || h.pts.length, snap, insert: h.id === active }
        if (v > y !== V > y && x < (dx * (y - v)) / dy + u) inside = !inside
      }
      if (inside && h.kind === 'area') return h
    } else {
      const l = !h.locked && h.label
      if (
        distance(p, h.p) < (h.small ? 7 : 15) ||
        distance(p, h.pos) < 7 ||
        (l && x >= l[0] && x <= l[2] && y >= l[1] && y <= l[3])
      )
        return h
    }
  }
  return null
}

function setErasingNodes(on) {
  erasingNodes = on
  $('#eraseNodes').setAttribute('aria-pressed', String(on))
  $('#eraseNodes span').textContent = on ? '退出删点' : '删节点'
  $('#hover').hidden = true
  mouse = null
  hints()
  paintSoon()
}
$('#eraseNodes').onclick = () => setErasingNodes(!erasingNodes)
function resetTool() {
  setTool('pan')
  drawInfo()
}
function setTool(next, id = '') {
  if (erasingNodes) setErasingNodes(false)
  mode = next
  targetId = id
  draft = []
  draftPast = []
  draftFuture = []
  gesture = null
  $('#hover').hidden = true
  $$('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === mode))
  map.style.cursor = mode === 'pan' ? 'grab' : 'crosshair'
  hints()
  paintSoon()
}
function hints() {
  historyButtons()
  const multi = mode === 'line' || mode === 'area'
  const target = byId(targetId)
  $('#hint').hidden = mode === 'pan'
  const action = erasingNodes ? '点 − 删节点，Esc 退出' : draft.length >= 2 ? '拖 ＋ 插入拐点' : '点击加点，回车完成'
  $('#hint span').textContent =
    (target ? target.name + ' · ' : '') +
    (multi ? action + ' · ' + draft.length + ' 点' : mode === 'comment' ? '点击地图写批注' : '点击地图放置')
  $('#finish').hidden = $('#last').hidden = !multi
  $('#last').disabled = !draftPast.length
  $('#last').title = '撤销上次画线操作'
  $('#finish').disabled = draft.length < minimum[mode]
}
function complete() {
  const type = mode === 'comment' ? '批注' : mode === 'line' ? '商路' : mode === 'area' ? '山川' : '其他'
  const g = { kind: mode === 'comment' ? 'point' : mode, points: draft }
  if (!minimum[g.kind] || g.points.length < minimum[g.kind]) return
  if (g.kind === 'area') {
    const a = g.points[0]
    if (
      !g.points.slice(2).some((p, i) => {
        const b = g.points[i + 1]
        return Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (p[0] - a[0]) * (b[1] - a[1])) > 0.00001
      })
    ) {
      toast('范围需要至少三个不在同一直线上的点')
      return
    }
  }
  const d = byId(targetId)
  if (d) {
    before()
    if (g.kind === 'point' && d.geom?.radiusG) g.radiusG = d.geom.radiusG
    d.geom = g
    if (g.kind === 'line' && d.type === '商路') d.flow ??= 'forward'
    else if (g.kind !== 'line') delete d.flow
    edit(d.id, false)
    changed()
  } else {
    const obj = makeItem(freshId(), type === '批注' ? '地图批注' : '新' + kindNames[g.kind], type, '', '')
    if (g.kind === 'line') obj.flow = 'forward'
    addEntry(obj, g)
  }
  reveal(byId(edited))
  resetTool()
}
function append(p, worldPoint) {
  if (!inSheet(worldPoint)) return toast('请在纸面内放置')
  if (draft.length && distance(p, toPixel(draft.at(-1))) < 5) {
    complete()
    return
  }
  if (mode === 'area' && draft.length > 2 && distance(p, toPixel(draft[0])) < 9) {
    complete()
    return
  }
  if (mode === 'point' || mode === 'comment') draft.push(worldPoint)
  else setDraft(draft.concat([worldPoint]))
  if (mode === 'point' || mode === 'comment') complete()
}
function setDraft(next) {
  draftPast.push(draft)
  if (draftPast.length > 100) draftPast.shift()
  draftFuture = []
  draft = next
  mouse = null
  hints()
  paintSoon()
}
function undoDraft(redo) {
  const from = redo ? draftFuture : draftPast,
    to = redo ? draftPast : draftFuture
  if (!from.length) return
  to.push(draft)
  draft = from.pop()
  mouse = null
  hints()
  paintSoon()
}
$('#last').onclick = () => undoDraft(false)
$('#finish').onclick = complete
$('#cancel').onclick = resetTool
$$('[data-tool]').forEach((b) => (b.onclick = () => setTool(b.dataset.tool)))
$('#fit').onclick = fitArea
$('#plus').onclick = () => zoom(1.4)
$('#minus').onclick = () => zoom(1 / 1.4)
map.onwheel = (e) => {
  e.preventDefault()
  if (!gesture) zoom(Math.exp(-bounds(e.deltaY, -300, 300) * 0.0019), localXY(e))
  $('#hover').hidden = true
}
function syncFocusButtons() {
  for (const [sel, state] of [['#pinsOnly', pinsOnlyMode], ['#linesOnly', linesOnlyMode], ['#topoView', topoViewMode]]) {
    const btn = $(sel)
    if (btn) {
      btn.classList.toggle('on', state)
      btn.setAttribute('aria-pressed', String(state))
    }
  }
}
function setPinsOnly(on) {
  if (on === pinsOnlyMode) return
  if (on && linesOnlyMode) setLinesOnly(false)
  if (on && topoViewMode) setTopoView(false)
  pinsOnlyMode = on
  if (on) {
    savedLayerState = { point: layers.point, names: layers.names, line: layers.line, area: layers.area, radius: layers.radius, inner: layers.inner }
    layers.point = true
    layers.names = true
    layers.line = false
    layers.area = false
    layers.radius = false
    layers.inner = false
  } else if (savedLayerState) {
    Object.assign(layers, savedLayerState)
    savedLayerState = null
  }
  syncFocusButtons()
  syncLayers()
  paintSoon()
}
function setLinesOnly(on) {
  if (on === linesOnlyMode) return
  if (on && pinsOnlyMode) setPinsOnly(false)
  if (on && topoViewMode) setTopoView(false)
  linesOnlyMode = on
  if (on) {
    savedLayerState = { point: layers.point, names: layers.names, line: layers.line, area: layers.area, radius: layers.radius, inner: layers.inner }
    layers.point = true
    layers.names = true
    layers.line = true
    layers.area = false
    layers.radius = false
    layers.inner = true
  } else if (savedLayerState) {
    Object.assign(layers, savedLayerState)
    savedLayerState = null
  }
  syncFocusButtons()
  syncLayers()
  paintSoon()
}
function setTopoView(on) {
  if (on === topoViewMode) return
  if (on && pinsOnlyMode) setPinsOnly(false)
  if (on && linesOnlyMode) setLinesOnly(false)
  topoViewMode = on
  if (on) {
    savedLayerState = { point: layers.point, names: layers.names, line: layers.line, area: layers.area, radius: layers.radius, inner: layers.inner }
    layers.point = true
    layers.names = false
    layers.line = true
    layers.area = false
    layers.radius = false
    layers.inner = false
  } else {
    if (savedLayerState) {
      Object.assign(layers, savedLayerState)
      savedLayerState = null
    }
    const guide = $('#guide')
    if (guide) guide.textContent = '拖动画布平移　·　滚轮缩放　·　点选标记编辑'
  }
  syncFocusButtons()
  syncLayers()
  paintSoon()
}
if ($('#pinsOnly')) $('#pinsOnly').onclick = () => setPinsOnly(!pinsOnlyMode)
if ($('#linesOnly')) $('#linesOnly').onclick = () => setLinesOnly(!linesOnlyMode)
if ($('#topoView')) $('#topoView').onclick = () => setTopoView(!topoViewMode)
function syncLayers() {
  $('#opts').innerHTML = Object.entries(toggles)
    .map(
      ([key, txt]) =>
        '<label><input type="checkbox" data-layer="' +
        key +
        '" ' +
        (layers[key] ? 'checked' : '') +
        '>' +
        txt +
        '</label>',
    )
    .join('')
}
$('#opts').onchange = (e) => {
  const key = e.target.dataset.layer
  layers[key] = e.target.checked
  if (pinsOnlyMode && ['line', 'area', 'radius', 'inner'].includes(key) && layers[key]) {
    pinsOnlyMode = false
    savedLayerState = null
    syncFocusButtons()
  }
  if (linesOnlyMode && (['area', 'radius'].includes(key) && layers[key] || (key === 'line' && !layers[key]))) {
    linesOnlyMode = false
    savedLayerState = null
    syncFocusButtons()
  }
  if (key === 'numbers') manualNumbers = layers.numbers
  storeViewOptions()
  paintSoon()
}
function layerMenu(b) {
  $('#opts').hidden = !b
  $('#layers').setAttribute('aria-expanded', b)
}
$('#layers').onclick = () => layerMenu($('#opts').hidden)
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#layers,#opts')) layerMenu(false)
})
let touches = new Map(),
  pinch
function fingers() {
  const [p, q] = Array.from(touches.values())
  return { p: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], d: distance(p, q) || 1 }
}
map.onpointerdown = (e) => {
  if (e.button !== 0 && e.button !== 1) return
  const p = localXY(e)
  map.setPointerCapture(e.pointerId)
  touches.set(e.pointerId, p)
  $('#hover').hidden = true
  if (touches.size > 1) {
    pinch = fingers()
    gesture = null
    return
  }
  const pick = e.button === 0 && !e.shiftKey
  const area = pick && !erasingNodes && numberAt(p)
  const obj = pick && !area ? hit(p, mode !== 'pan') : null
  gesture = { p, view: { ...view }, area, obj, id: obj?.id, ptr: e.pointerId, moved: false, button: e.button }
}
map.onpointermove = (e) => {
  const p = localXY(e),
    w = toWorld(p),
    g = gesture
  mouse = p
  if (touches.has(e.pointerId)) touches.set(e.pointerId, p)
  if (pinch && touches.size >= 2) {
    const n = fingers()
    zoom(n.d / pinch.d, pinch.p)
    view.x -= (n.p[0] - pinch.p[0]) / view.s
    view.y -= (n.p[1] - pinch.p[1]) / view.s
    pinch = n
    clampView()
    paintSoon()
    return
  }
  const reg = regionOf(w)
  $('#pos').textContent =
    'G  ' + w[0].toFixed(1) + ' , ' + w[1].toFixed(1) + (reg ? '  ·  ' + (domainOfLegacyRegion(reg)?.code + ' ' + domainOfLegacyRegion(reg)?.name || areaName(reg)) : '  ·  海域')
  if (!g) {
    const area = !erasingNodes && !e.shiftKey && numberAt(p)
    const h = !area && hit(p, mode !== 'pan')
    map.style.cursor = area
      ? 'zoom-in'
      : h?.resize ? h.cursor
      : h?.insert
        ? 'copy'
        : h?.vertex != null
          ? (erasingNodes ? 'pointer' : 'move')
          : mode !== 'pan'
            ? 'crosshair'
            : h
              ? 'pointer'
              : 'grab'
    const tip = $('#hover'),
      d = byId(h?.id)
    tip.hidden = !area && !h?.insert && (!d || h.vertex != null)
    if (!tip.hidden) {
      tip.textContent = area
        ? areaName(area) + '　点击定位'
        : h.resize ? '拖动调整绘制半径 · ' + d.geom.radiusG + ' G'
        : h.insert
          ? '点击增加节点，按住拖出拐点'
          : (d.name || '未命名') +
            ' · ' +
            d.state +
            '\n' +
            (d.note || d.desc || d.type).slice(0, 90)
      tip.style.left = bounds(p[0] + 16, 6, view.w - tip.offsetWidth - 6) + 'px'
      tip.style.top = bounds(p[1] - tip.offsetHeight - 20, 6, view.h - tip.offsetHeight - 6) + 'px'
    }
    if (draft.length || (active && byId(active)?.geom?.kind !== 'point')) paintSoon()
    return
  }
  if (g.ptr !== e.pointerId || (!g.moved && distance(p, g.p) < 4)) return
  g.moved = true
  map.style.cursor = 'grabbing'
  if (g.obj?.resize) {
    const original = byId(g.id).geom
    const r = (distance(p, toPixel(original.points[0], g.view)) - g.obj.gap) / g.view.s
    g.preview = { ...original, radiusG: round(bounds(r, 0.01, radiusLimit)) }
    $('#pos').textContent = '绘制半径 ' + g.preview.radiusG + ' G'
  } else if (g.obj && !g.obj.locked && !erasingNodes) {
    const original = g.obj.drawing ? { kind: mode, points: draft } : byId(g.id).geom
    // 从按下时的几何数据生成预览。无论收到多少次 move，抬起时只提交一个新增节点。
    const next =
      g.obj.insert || g.obj.vertex != null
        ? { kind: original.kind, points: original.points.slice() }
        : translated(original, w, toWorld(g.p, g.view))
    if (g.obj.insert) next.points.splice(g.obj.edge, 0, w)
    else if (g.obj.vertex != null) next.points[g.obj.vertex] = w
    if (next.points.every(inSheet)) g.preview = next
  } else {
    fitted = false
    view.x = g.view.x - (p[0] - g.p[0]) / view.s
    view.y = g.view.y - (p[1] - g.p[1]) / view.s
    clampView()
  }
  paintSoon()
}
function release(e, cancel = false) {
  touches.delete(e.pointerId)
  if (touches.size < 2) pinch = null
  const g = gesture
  if (!g || g.ptr !== e.pointerId) return
  gesture = null
  map.style.cursor = mode === 'pan' ? 'grab' : 'crosshair'
  paintSoon()
  if (cancel) return
  if (erasingNodes) {
    if (!g.moved && g.button === 0 && g.obj?.vertex != null) removeVertex(g.obj)
    return
  }
  if (g.obj?.resize && (!g.preview || g.preview.radiusG === byId(g.id).geom.radiusG)) return
  if (g.obj?.insert && !g.moved) {
    const source = g.obj.drawing ? { kind: mode, points: draft } : byId(g.id).geom
    const points = source.points.slice()
    points.splice(g.obj.edge, 0, toWorld(g.obj.snap, g.view))
    g.preview = { kind: source.kind, points }
  }
  if (g.obj?.drawing && g.preview) {
    setDraft(g.preview.points)
    return
  }
  if (g.moved || g.preview) {
    if (g.preview) {
      before()
      byId(g.id).geom = g.preview
      if (edited && edited !== g.id) edit(g.id, false)
      active = g.id
      changed()
    }
    return
  }
  if (g.button !== 0) return
  if (g.area) return typeof g.area === 'string' ? chooseDomain(g.area) : chooseArea(g.area)
  if (mode !== 'pan') {
    if (g.obj?.vertex != null) {
      if (g.obj.vertex === draft.length - 1 || (mode === 'area' && g.obj.vertex === 0 && draft.length >= 3))
        complete()
      return
    }
    append(g.p, toWorld(g.p))
    return
  }
  if (!g.obj) {
    if (edited) browse()
    else active = ''
    return
  }
  const near = g.obj.small
  edit(g.id, false)
  if (near) focusObject(byId(g.id), true)
}
map.onpointerup = (e) => release(e)
map.onpointercancel = map.onlostpointercapture = (e) => release(e, true)
map.onpointerleave = () => {
  $('#hover').hidden = true
  mouse = null
  paintSoon()
}
function removeVertex(h) {
  mouse = null
  if (h.drawing) return setDraft(draft.filter((_, i) => i !== h.vertex))
  const g = byId(h.id)?.geom
  if (!g || h.id !== active || g.locked || !g.points[h.vertex]) return
  if (g.points.length <= minimum[g.kind]) return toast('至少需要 ' + minimum[g.kind] + ' 个顶点')
  before()
  g.points.splice(h.vertex, 1)
  changed()
}
map.oncontextmenu = (e) => {
  e.preventDefault()
  const h = hit(localXY(e), mode !== 'pan')
  if (h?.vertex != null) return removeVertex(h)
  if (mode === 'pan' || erasingNodes) return
  if (draft.length) $('#last').click()
  else resetTool()
}
window.addEventListener('keydown', (e) => {
  if (popup.open || $('#roster').open) return
  const typing = e.target.matches('input,textarea,select')
  const ctrl = e.ctrlKey || e.metaKey,
    k = e.key.toLowerCase()
  if (ctrl && k === 's') {
    e.preventDefault()
    if (e.target === $('#radiusG')) e.target.blur()
    $('#export').click()
    return
  }
  if (e.key === 'Escape') {
    if (gesture) {
      gesture = null
      mouse = null
      paintSoon()
    } else if (!$('#opts').hidden) layerMenu(false)
    else if (erasingNodes) setErasingNodes(false)
    else if (mode !== 'pan') resetTool()
    else if (edited) browse()
    else {
      active = ''
      paintSoon()
    }
    return
  }
  if (typing) return
  if (ctrl && (k === 'z' || k === 'y')) {
    e.preventDefault()
    travel(k === 'y' || e.shiftKey)
    return
  }
  if (e.key === 'Enter' && draft.length) {
    e.preventDefault()
    complete()
  }
  if (e.key === 'Backspace' && draft.length) {
    e.preventDefault()
    $('#last').click()
  }
})
