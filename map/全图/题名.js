// 浏览器和原幅共用题名的排版与避让。输入和输出位置皆为 G 坐标。
globalThis.titlePlan = function (items, px, selected = -1, verbose = false, compact = false) {
  const boxes = [], list = []
  // 全图避让顺序不变。只索引实际相交的格子，跨格同一框只计一次。
  const grid = new Map(), stride = 256, hits = [], seen = new Uint32Array(items.length * 3 + 8)
  let stamp = 0
  function insert(q) {
    const id = boxes.length
    boxes.push(q)
    const a=Math.floor(q[0]/24),b=Math.floor(q[1]/24),c=Math.floor(q[2]/24),d=Math.floor(q[3]/24)
    for(let y=b;y<=d;y++) for(let x=a;x<=c;x++){
      const i = y*stride+x
      const cell = grid.get(i)
      if(cell)cell.push(id)
      else grid.set(i,[id])
    }
  }
  const asc=(a,b)=>a-b
  function costOf(r) {
    const a=Math.floor(r[0]/24),b=Math.floor(r[1]/24),c=Math.floor(r[2]/24),d=Math.floor(r[3]/24)
    hits.length=0
    stamp++
    for(let y=b;y<=d;y++) for(let x=a;x<=c;x++){
      const cell = grid.get(y*stride+x)
      if(!cell)continue
      for(let k=0;k<cell.length;k++){
        const id=cell[k]
        if(seen[id]===stamp)continue
        seen[id]=stamp
        const q=boxes[id]
        if(q[0] < r[2] && q[2] > r[0] && q[1] < r[3] && q[3] > r[1])hits.push(id)
      }
    }
    if(hits.length===0)return 0
    if(hits.length===1)return overlap(boxes[hits[0]],r)
    if(a!==c||b!==d)hits.sort(asc)
    let covered=0
    for(let j=0;j<hits.length;j++)covered+=overlap(boxes[hits[j]],r)
    return covered
  }
  const frames = {
    赤州: [273, 127, 746, 490],
    辰州: [799, 83, 1185, 394],
    北辰: [796, 98, 1108, 378],
    锦州: [622, 135, 922, 501],
    槎州: [410, 76, 787, 370],
    朔野: [402, 98, 766, 350],
    十日遗墟: [301, 182, 719, 426],
    云梁: [327, 380, 757, 634],
    关海: [1009, 133, 1727, 563],
    星渊: [431, 571, 799, 829],
    泽岭: [1001, 267, 1495, 715],
    南境: [941, 537, 1419, 931],
    沧海: [631, 413, 919, 669],
    冥莲: [741, 577, 1079, 895],
    荒洲: [893, 489, 1147, 927],
    璧海: [824, 287, 1142, 571],
    东曦: [1351, 465, 1769, 847],
  }
  const inside = (b, region) => {
    const [l, t, r, d] = frames[region || '北辰'] || frames.锦州
    return b[0] >= l && b[1] >= t && b[2] <= r && b[3] <= d
  }
  const rect = (x, y, w, h) => [x - w / 2, y - h / 2, x + w / 2, y + h / 2]
  const overlap = (p, q) =>
    Math.max(0, Math.min(p[2], q[2]) - Math.max(p[0], q[0])) *
    Math.max(0, Math.min(p[3], q[3]) - Math.max(p[1], q[1]))
  for (const o of items)
    if (o.kind !== 'area' && o.kind !== 'tale' && o.kind !== 'retired' && !o.transit && !(o.kind === 'line' && !o.w))
      insert(rect(o.x, o.y, o.w ? o.w * 0.82 : 1.25, o.h ? o.h * 0.78 : 1.25))
  for (const o of items) if (o.extraHit) insert(rect(...o.extraHit))
  const order = items.filter(o => o.kind !== 'retired' && !o.buried).sort((a, b) => (b.i === selected) - (a.i === selected) || a.rank - b.rank)
  for (const o of order) {
    if (o.kind === 'tale') continue
    const { i, x, y, w, h, name, major } = o,
      sel = i === selected
    const line = o.kind === 'line' && !o.underground,
      area = o.kind === 'area'
    if ((o.direction || o.inner) && !sel) continue
    if (o.transit && ![6, 43, 46].includes(selected)) continue
    if (area && i !== 61 && !(o.region && verbose) && (verbose || px < 2.4 || px > 6.7)) continue
    if (i === 61 && !verbose && px < 2.4) continue
    const min = sel
      ? 0
      : area && o.region
        ? 2.4
      : o.underground
        ? 5.15
        : major
          ? (compact ? 0 : 1.65)
          : line
            ? 7.5
            : o.rank < 30
              ? 3.15
              : o.rank < 40
                ? 4.1
                : 5.85
    if (px < min && !verbose) continue
    const base = i === 16 ? 4.2 : major ? 3.68 : area ? 3.65 : line ? 2.15 : 2.55
    const s = verbose
      ? base
      : Math.max((sel ? 18 : major && !compact ? 16 : compact && px < .8 ? 12 : 13) / px, Math.min(base, (sel ? 30 : major ? 25 : 19) / px))
    const red = major || i === 52,
      dimensions = [(name.length + (major ? 0.9 : 0.21)) * s, 1.18 * s]
    const [a, b] = dimensions
    let best
    const offsets = [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ]
    // 流芳药王城和港埠挨得近，概览时可将港名向东错至海面。
    if (compact && name === '流芳海港') offsets.push([0.81, 0])
    // 照盐城北岸的鼍伏在堤边。小比例尺下把城印抬过浅滩，放大后恢复贴城题名。
    const shoalGap = name === '照盐城' && !verbose ? Math.min(1.2, Math.max(0, s - 3.68)) : 0
    const east = [1, 5, 19, 25, 29, 35, 37, 38, 41, 44, 64, 67, 71, 94].includes(i)
    const top = [2, 3, 8, 10, 13, 14, 32, 42, 45, 47, 48, 51, 53, 59].includes(i)
    const vertical = o.vertical ?? [0, 5, 21, 31, 34, 36, 37, 39, 40, 43, 45, 46, 51, 54, 55, 62, 64].includes(i)
    for (const vert of i === 64 ? [true] : [false, true]) {
      if (vert && major) continue
      const A = vert ? b : a,
        B = vert ? a : b
      for (const [j, [dx, dy]] of offsets.entries()) {
        if ((i === 16 || i === 64) && (dx !== 1 || dy !== 0)) continue
        // 千形宗东台下是悬笼。题名在台下时让印边止于索道以西。
        const cageGap = name === '千形宗' && !dx && dy > 0 ? Math.min(4.9, Math.max(0, A / 2 - 2.35)) : 0
        const tx =
            x - cageGap +
            (i === 64 ? 2.8 : i === 16 ? 1.26 : 0) +
            dx * ((dx && dy ? 0.31 : 0.5) * w + A * 0.5 + 0.17),
          ty = y + (i === 16 ? 2.0 : 0) + dy * ((dx && dy ? 0.32 : 0.5) * h + B * 0.5 + 0.15 + shoalGap)
        const r = rect(tx, ty, A + 0.53, B + 0.56)
        if (!inside(r, o.region)) continue
        // 重叠面积非负，固定代价已不占优的位置可以提前跳过。维持同分时的原先顺序。
        if (best && best.cost <= j * 0.3 + (vert !== vertical ? 3 : 0) + (j >= 4 ? 2 : 0)
            + (east && dx !== 1 ? 1.8 : 0) + (top && dy !== -1 ? 2.4 : 0)) continue
        const covered = costOf(r)
        const cover = covered / (A * B)
        const cost =
          cover * 200 +
          j * 0.3 +
          (vert !== vertical ? 3 : 0) +
          (j >= 4 ? 2 : 0) +
          (east && dx !== 1 ? 1.8 : 0) +
          (top && dy !== -1 ? 2.4 : 0)
        if (!best || cost < best.cost) best = { i, tx, ty, s, vert, red, r, cover, cost }
      }
    }
    if (!best) continue
    if (!verbose && !sel && best.cover > (px < 4 && !major ? 0.055 : 0.26)) continue
    insert(best.r)
    list.push(best)
  }
  return list
}
// 地下只留小朱点。点位、题名和地表画共用 G 坐标，不将地底景物透视到山面。
globalThis.subsurfaceMarks = function (c, items, s) {
  if (s < 2.4) return
  c.save()
  for (const o of items) {
    if (!o.underground || o.transit) continue
    const radius = Math.max(3.25 / s, Math.min(0.64, 5 / s))
    c.beginPath()
    c.arc(o.x, o.y, radius, 0, Math.PI * 2)
    c.fillStyle = '#893c28'
    c.fill()
    c.strokeStyle = '#f8ebd3'
    c.lineWidth = radius * 0.28
    c.stroke()
    c.beginPath()
    c.arc(o.x, o.y, radius * 0.34, 0, Math.PI * 2)
    c.fillStyle = '#f7e9ce'
    c.fill()
  }
  c.restore()
}
globalThis.writeNames = function (c, items, plan, kai, brush, selected = -1) {
  for (const { i, tx, ty, s, vert, red } of [...plan].reverse()) {
    const o = items[i],
      special = i === selected,
      water = o.water || [12, 23, 29, 41, 46, 66, 70, 71, 72].includes(i)
    const col = special
      ? '#af2714'
      : water
        ? '#164b55'
        : red
          ? '#4a2818'
          : o.kind === 'line'
            ? '#763d22'
            : o.kind === 'area'
              ? '#76553ddd'
              : '#30271f'
    c.save()
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.lineJoin = 'round'
    c.font = (o.major || o.kind === 'area' ? '' : '600 ') + s + 'px ' + (o.major ? brush : kai)
    const txt = o.name
    for (const [n, ch] of [...txt].entries()) {
      const t = (n - (txt.length - 1) / 2) * s
      const x = vert ? tx : tx + t - (o.major ? s * 0.31 : 0),
        y = vert ? ty + t : ty
      c.strokeStyle = '#f8e9d3cc'
      c.lineWidth = s * 0.143
      c.strokeText(ch, x, y)
      c.fillStyle = col
      c.fillText(ch, x, y)
    }
    if (o.major) {
      c.translate(tx + txt.length * 0.5 * s, ty - 0.12 * s)
      c.rotate(0.07)
      c.fillStyle = '#a53720'
      c.fillRect(-s * 0.318, -s * 0.39, s * 0.636, s * 0.78)
      c.fillStyle = '#fff1cd'
      c.font = 0.56 * s + 'px ' + kai
      c.fillText(o.seal || ['宗', '港', '关', '京', '城', '城', '港'][i - 13], 0, 0)
    }
    c.restore()
  }
}
