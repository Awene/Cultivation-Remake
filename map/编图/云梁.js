'use strict'
// 开卷只增补一次。更新过、移动过、删掉的地点均由用户的本机稿决定。
function liangActive(){
  return doc.packs.includes(liangSheet.pack)
}
function liangArea(id){
  return (id===7||id===8)&&liangActive()
}
function liangName(){
  return doc.areaNotes[8]?.title.trim()||'云梁'
}
function initialLiang(source){
  if(source.packs.includes(liangSheet.pack))return source
  const ids=new Set(source.items.map(o=>o.id))
  const additions=liangDraft.items.filter(o=>!ids.has(o.id))
  const notes={...liangDraft.notes}
  for(const k of Object.keys(notes)){
    const saved=[source.areaNotes[8]?.[k],source.areaNotes[7]?.[k]].filter(x=>x?.trim())
    if(saved.length)notes[k]=k==='title'?saved[0]:[...new Set(saved)].join('\n')
  }
  return validate({...source,
    items:[...source.items,...structuredClone(additions)],
    areaNotes:{...source.areaNotes,8:notes},
    packs:[...source.packs,liangSheet.pack]})
}
const liangIds = new Set(liangFormal.ids)
const liangPrimary = new Set([...liangRevision.primary,...liangFormal.extra.filter(o=>['万樯港','攒日塔','赤甑山'].includes(o.name)).map(o=>o.id)])
// 旧稿和作者在编辑器里改过的中间稿都可直接更新。逐字段比较，保留后续改动。
function reviseLiang(source) {
  if (!source.packs.includes(liangSheet.pack) || source.packs.includes(liangRevision.pack)) return source
  const changes = new Map(liangRevision.changed.map(d => [d.id, d.fields]))
  const items = source.items.filter(d => !liangRevision.remove.includes(d.id)).map(o => {
    const fields = changes.get(o.id)
    if (!fields) return o
    const copy = { ...o }
    for (const [key, field] of Object.entries(fields)) {
      if (field.accepted.some(value => JSON.stringify(value) === JSON.stringify(o[key])))
        copy[key] = structuredClone(field.value)
    }
    return copy
  })
  const existing = new Map(items.map(o => [o.id, o]))
  for (const place of liangRevision.extra) {
    const earlier = existing.get(place.id)
    if (!earlier) items.push(structuredClone(place))
    else {
      // 本机稿已有作者亲自标的矿、火山、海路、萝武门，沿用其 UUID 与手写批注。
      const copy = { ...earlier }
      const { mine, luo, cone, ocean } = liangRevision.authorIds
      for (const k of ['zone','desc']) if (!copy[k].trim()) copy[k] = place[k]
      if (copy.id === mine) {
        if (copy.name === '大型灵石矿') copy.name = place.name
        if (copy.type === '其他') copy.type = place.type
      }
      if (copy.id === cone) {
        if (copy.name === '火山') copy.name = place.name
        if (copy.type === '其他') copy.type = place.type
      }
      if ((copy.id === luo || copy.id === cone) && copy.geom && copy.geom.kind === 'point' && !copy.geom.radiusG)
        copy.geom = { ...copy.geom, radiusG:place.geom.radiusG }
      if (copy.id === ocean) {
        if (copy.name === '海路') copy.name = place.name
        if (JSON.stringify(copy.geom?.points) === JSON.stringify(place.geom.points.slice(0,-1)))
          copy.geom = structuredClone(place.geom)
      }
      items[items.indexOf(earlier)] = copy
    }
  }
  const notes = { ...source.areaNotes[8] }
  for (const k of Object.keys(liangRevision.notes))
    if (!notes[k]?.trim() || notes[k] === liangDraft.notes[k]) notes[k] = liangRevision.notes[k]
  return validate({ ...source, items, areaNotes:{...source.areaNotes,8:notes},
    packs:[...source.packs,liangRevision.pack] })
}
// 按原稿逐字段补齐名字。已有本轮手标点的稿件不补回后删的点。
function finishLiang(source) {
  const { pack, removed, changed, extra } = liangFormal
  if (source.packs.includes(pack)) return source
  const delta = new Map(changed.map(d => [d.id,d.fields]))
  const existing = new Set(source.items.map(o=>o.id))
  const edited = extra.some(d=>existing.has(d.id))
  const same = (a,b) => JSON.stringify(a) === JSON.stringify(b)
  const items = source.items.filter(o=>o.id!==removed.id ||
    Object.keys(removed).some(k=>!same(o[k],removed[k]))).map(o=>{
    if (!delta.has(o.id)) return o
    const copy = { ...o }
    for (const [key,field] of Object.entries(delta.get(o.id))) {
      if (field.accepted.some(value=>same(o[key]??null,value))) {
        if (field.value===undefined) delete copy[key]
        else copy[key]=structuredClone(field.value)
      }
    }
    return copy
  })
  if (!edited) items.push(...structuredClone(extra))
  return validate({ ...source,items,packs:[...source.packs,pack] })
}
// 西瓷道只撤去原线。若作者已改线、改名或写过批注，留给作者自己的草稿。
const porcelainChange = 'liang-porcelain-quay-v1'
function openPorcelainQuay(source) {
  if (source.packs.includes(porcelainChange)) return source
  const items = source.items.filter(d => !(d.id === 'dc33c21a-9f63-41d8-bf00-34e19c1bd0b9' &&
    d.name === '道路' && d.type === '商路' && d.state === '构想' && !d.zone && !d.desc && !d.note &&
    d.flow === 'forward' && d.geom?.kind === 'line' && !d.geom.locked &&
    JSON.stringify(d.geom.points) === '[[736.21,404.65],[706.98,410.56],[687.54,419.34]]'))
  return validate({...source,items,packs:[...source.packs,porcelainChange]})
}
function withLiang(source) {
  return openPorcelainQuay(finishLiang(reviseLiang(initialLiang(source))))
}
function installLiang(saved) {
  if (doc.packs.includes(liangFormal.pack)) {
    if (doc.packs.includes(porcelainChange)) return false
    const next = openPorcelainQuay(doc)
    if (saved) {
      if (!localStorage.getItem(STASH+'.beforePorcelainQuay')) localStorage.setItem(STASH+'.beforePorcelainQuay', saved)
      localStorage.setItem(STASH, JSON.stringify(next))
    }
    doc = next
    return true
  }
  const requested = /^#(07|08|07-08)$/.test(location.hash) || location.hash === '#' + encodeURIComponent('云梁')
  if (!liangActive() && !requested &&
    (!doc.packs.includes(desertSheet.pack) || (saved && localStorage.getItem(STASH+'.liangV1')))) return false
  const next = withLiang(doc)
  if (saved) {
    const key = STASH+(doc.packs.includes(liangRevision.pack) ? '.beforeLiangFormal' : liangActive() ? '.beforeLiangRevision' : '.beforeLiang')
    if (!localStorage.getItem(key)) localStorage.setItem(key, saved)
    localStorage.setItem(STASH, JSON.stringify(next))
    localStorage.setItem(STASH+'.liangV1','1')
  }
  doc = next
  return true
}

function liangMinor(o, scale, output) {
  return !output && liangIds.has(o.id) && scale < 4 && !liangPrimary.has(o.id)
}
// 主航线两端和途中都有城镇。只挪线路徽标，折点与航道走向始终不变。
function spaceRouteBadges(data, scale, output, ids, minor) {
  const points = [], routes = []
  for (const o of data) {
    if (!ids.has(o.id)) continue
    if (o.kind === 'line') routes.push(o)
    else {
      points.push(o.pos)
      if (o.kind === 'point' && !minor(o, scale, output)) points.push([o.pos[0],o.pos[1]-18])
    }
  }
  for (const o of routes) {
    if (o.sel) continue
    const dist = minor(o, scale, output) ? 19 : 31
    const options = o.id === liangRevision.authorIds.ocean ? [0.05,0.1,0.16] : [0.5,0.38,0.62,0.26,0.74,0.16,0.84]
    let best = -1
    for (const frac of options) {
      const p = midway(o.pts, frac)
      const space = points.reduce((m,q)=>Math.min(m,distance(q,p)),Infinity)
      if (space > best) {
        o.pos = p
        best = space
        if (space >= dist) break
      }
    }
    points.push(o.pos)
  }
}
