'use strict'
// 主图覆盖全世界。细看时只载入视口相交的原幅瓦片，离线 file 页面也能导出 PNG。
const backdrop = new Image()
backdrop.src = ATLAS.mini
const decoded = backdrop
  .decode()
  .then(() => {
    loaded = true
    paintSoon()
  })
  .catch(() => toast('底图加载失败，请检查编图目录'))
const tileCache = new Map(),
  tileW = 1068 / 8,
  tileH = 1112 / 8
function visibleTiles(v, scale) {
  if (v.s * scale <= 2) return []
  const keys = []
  const min = (c, w, t) => Math.floor((c + 44 - w / (2 * v.s)) / t)
  const max = (c, w, t) => Math.floor((c + 44 + w / (2 * v.s)) / t)
  for (let y = Math.max(0, min(v.y, v.h, tileH)); y <= Math.min(7, max(v.y, v.h, tileH)); y++) {
    for (let x = Math.max(1, min(v.x, v.w, tileW)); x <= Math.min(13, max(v.x, v.w, tileW)); x++)
      keys.push('8-' + x + '-' + y)
  }
  return keys.length > 36 ? [] : keys
}
function loadTile(key) {
  let entry = tileCache.get(key)
  if (entry) {
    tileCache.delete(key)
    tileCache.set(key, entry)
    return entry
  }
  entry = { image: null }
  tileCache.set(key, entry)
  entry.ready = new Promise((resolve) => {
    const script = document.createElement('script')
    let started = false
    const finish = (im) => {
      entry.image = im
      entry.done = true
      delete entry.read
      resolve(im)
      paintSoon()
      if (!im) toast('部分精细瓦片不可用，已用全图补齐')
      for (const [id, rec] of tileCache) {
        if (tileCache.size <= 36) break
        if (rec.done) tileCache.delete(id)
      }
    }
    entry.read = (src) => {
      started = true
      const im = new Image()
      im.src = src
      im.decode().then(
        () => finish(im),
        () => finish(null),
      )
    }
    script.onload = script.onerror = () => {
      script.remove()
      if (!started) finish(null)
    }
    script.src = key.startsWith('beichen-') ? '编图/北辰瓦片/' + key + '.js?v=beichen1' :
      key.startsWith('jinzhou-') ? '编图/锦州瓦片/' + key + '.js?v=jinzhou1' :
      key.startsWith('xilu02-') ? '编图/西陆二瓦片/' + key + '.js?v=erase1' :
      key.startsWith('xilu03-') ? '编图/西陆三瓦片/' + key + '.js?v=erase1' :
      key.startsWith('fanzu-') ? '编图/返祖瓦片/' + key + '.js?v=fanzu1' :
      key.startsWith('xianmi-') ? '编图/显密瓦片/' + key + '.js?v=xianmi1' :
      key.startsWith('yunv-') ? '编图/玉女瓦片/' + key + '.js?v=yunv1' :
      key.startsWith('dangu-') ? '编图/丹谷瓦片/' + key + '.js?v=dangu1' :
      key.startsWith('canghai-') ? '编图/沧海瓦片/' + key + '.js?v=canghai1' :
      key.startsWith('linyuan-') ? '编图/临渊瓦片/' + key + '.js?v=linyuan1' :
      key.startsWith('guanghan-') ? '编图/广寒瓦片/' + key + '.js?v=guanghan1' :
      key.startsWith('wanyao-') ? '编图/万妖瓦片/' + key + '.js?v=wanyao1' :
      key.startsWith('yunmeng-') ? '编图/云梦瓦片/' + key + '.js?v=yunmeng1' :
      key.startsWith('fusang-') ? '编图/扶桑瓦片/' + key + '.js?v=fusang1' :
      key.startsWith('abyss-') ? '编图/星渊瓦片/' + key + '.js?v=abyss1' :
      key.startsWith('strait-') ? '编图/关海瓦片/' + key + '.js?v=erase1' :
      key.startsWith('liang-') ? '编图/云梁瓦片/' + key + '.js?v=liang1' :
      key.startsWith('dune-') ? '编图/西漠瓦片/' + key + '.js?v=sun1' :
      key.startsWith('meadow-') ? '编图/南草原瓦片/' + key + '.js?v=prairie1' :
      key.startsWith('wood-') ? '编图/倒木岭瓦片/' + key + '.js?v=tree1' : '编图/水墨瓦片/' + key + '.js?v=erase1'
    document.head.append(script)
  })
  return entry
}
window.inkTile = (key, src) => tileCache.get(key)?.read?.(src)
// 各卷独立地形以相同的世界坐标依次叠入，屏幕和导出共用瓦片顺序。
const sheets = [{prefix:'wood',...fallenWood},{prefix:'meadow',...grassland},desertSheet,xilu02Sheet,xilu03Sheet,jinzhouSheet,beichenSheet,liangSheet,straitSheet,abyssSheet,fusangSheet,yunmengSheet,wanyaoSheet,guanghanSheet,linyuanSheet,canghaiSheet,danguSheet,yunvSheet,xianmiSheet,fanzuSheet]
function detailTiles(v, scale, sheet) {
  if (sheet.pack && !doc.packs.includes(sheet.pack)) return []
  if (doc.packs.includes(xilu02Sheet.pack) && ['wood', 'meadow', 'dune'].includes(sheet.prefix)) return []
  const [left, top, width, height] = sheet.frame
  const z = [2, 4, 8].find(n => n >= v.s * scale) || 16
  const x0 = (v.x - left - v.w / (2 * v.s)) * z
  const y0 = (v.y - top - v.h / (2 * v.s)) * z
  const x1 = Math.min(width * z, x0 + v.w * z / v.s)
  const y1 = Math.min(height * z, y0 + v.h * z / v.s)
  const tiles = []
  if (x1 <= 0 || y1 <= 0 || x0 >= width * z || y0 >= height * z) return tiles
  for (let j = Math.max(0, Math.floor(y0 / 1024)); j * 1024 < y1; j++)
    for (let i = Math.max(0, Math.floor(x0 / 1024)); i * 1024 < x1; i++) {
      const tile = [z, i, j].join('-')
      if (!sheet.empty?.has(tile))
        tiles.push({ key: sheet.prefix+'-'+tile, x: left + i * 1024 / z, y: top + j * 1024 / z, z })
    }
  return tiles
}
async function prepareTiles(v, scale) {
  const keys = visibleTiles(v, scale).concat(sheets.flatMap(s=>detailTiles(v, scale, s).map(t => t.key)))
  const values = await Promise.all(keys.map((key) => loadTile(key).ready))
  return new Map(keys.map((key, i) => [key, values[i]]))
}
function drawDetail(c, v, scale, snap, prepared, sheet) {
  const cells = detailTiles(v, scale, sheet)
  if (!cells.length) return
  const [l, t, width, height] = sheet.frame
  const [ox, oy] = toPixel([l, t], v)
  const mini = prepared ? null : loadTile(sheet.prefix+'-2-0-0').image
  for (const { key, x, y, z } of cells) {
    const image = prepared ? prepared.get(key) : loadTile(key).image
    if (!image && !mini) continue
    const [a,b] = toPixel([x,y],v)
    const [r,d] = toPixel([Math.min(l + width,x + 1024 / z), Math.min(t + height,y + 1024 / z)],v)
    c.save()
    c.beginPath()
    c.rect(snap(a), snap(b), snap(r) - snap(a), snap(d) - snap(b))
    c.clip()
    // 每个像素只合成一次。边缘相同的四像素出血供缩放采样。
    const s = v.s / (image ? z : 2), im = image || mini
    c.drawImage(im, (image ? a : ox) - 4*s, (image ? b : oy) - 4*s, im.width*s, im.height*s)
    c.restore()
  }
}
function drawSheet(c, v, show, prepared) {
  const scale = c.getTransform().a
  const [left, top] = toPixel([world.x, world.y], v)
  c.save()
  c.beginPath()
  c.rect(left, top, world.w * v.s, world.h * v.s)
  c.clip()
  c.drawImage(backdrop, left, top, world.w * v.s, world.h * v.s)
  const snap = (n) => Math.round(n * scale) / scale
  for (const key of visibleTiles(v, scale)) {
    const im = prepared ? prepared.get(key) : loadTile(key).image
    if (!im) continue
    const [, col, row] = key.split('-').map(Number)
    const [x, y] = toPixel([col * tileW - 44, row * tileH - 44], v)
    // 以同一个物理像素边界裁掉相邻图块的 4px 出血。
    c.save()
    c.beginPath()
    c.rect(snap(x), snap(y), snap(x + tileW * v.s) - snap(x), snap(y + tileH * v.s) - snap(y))
    c.clip()
    c.drawImage(im, x - v.s / 2, y - v.s / 2, (im.width * v.s) / 8, (im.height * v.s) / 8)
    c.restore()
  }
  for(const sheet of sheets) drawDetail(c, v, scale, snap, prepared, sheet)
  if (show.boundary) {
    c.beginPath()
    for (const { ids, path } of ATLAS.boundaries) {
      const d0 = typeof domainOfLegacyRegion === 'function' ? domainOfLegacyRegion(ids[0]) : null
      const d1 = typeof domainOfLegacyRegion === 'function' ? domainOfLegacyRegion(ids[1]) : null
      if (d0 && d1 && d0.id === d1.id) continue
      if (ids.includes(7) && ids.includes(8) && liangActive()) continue
      const points = path.map((p) => toPixel(p, v))
      c.moveTo(...points[0])
      for (let i = 1; i < points.length - 1; i++) {
        const [x, y] = points[i],
          [u, w] = points[i + 1]
        c.quadraticCurveTo(x, y, (x + u) / 2, (y + w) / 2)
      }
      c.lineTo(...points.at(-1))
    }
    c.lineCap = 'round'
    c.lineWidth = 3.8
    c.strokeStyle = '#fff4dad8'
    c.stroke()
    c.lineWidth = 1.65
    c.strokeStyle = '#485065ed'
    c.setLineDash([8, 3, 1, 3])
    c.stroke()
  }
  c.restore()
}
function drawNumbers(c, v) {
  c.save()
  c.font = 'bold ' + (v.w < 540 ? 12 : 16) + 'px "Microsoft YaHei",Georgia,serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineWidth = 4.2
  c.strokeStyle = '#fff5dd'
  c.fillStyle = '#5d391e'
  if (typeof WORLD_DOMAINS !== 'undefined') {
    for (const dom of WORLD_DOMAINS) {
      const [x, y] = toPixel(dom.label, v)
      const txt = dom.code + ' ' + dom.name
      c.strokeText(txt, x, y)
      c.fillText(txt, x, y)
    }
  } else {
    for (const { id, no: original, center } of ATLAS.regions) {
      if (id === 7 && liangActive()) continue
      const no = liangArea(id) ? '07·08' : original
      const [x, y] = toPixel(center, v)
      c.strokeText(no, x, y)
      c.fillText(no, x, y)
    }
  }
  c.restore()
}
