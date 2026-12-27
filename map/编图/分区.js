'use strict'
// 导航和图层是个人阅读习惯。切换它们不会改变地点、撤销记录和区域设定。
const picker = $('#region')
// 正式题名作为分区默认名，保留编辑者在本机工程另取的名称。
for (const [id, title] of [[2, '槎州'], [3, '十日遗墟'], [4, '锦州'], [5, '北辰']]) {
  ATLAS.regions.find((r) => r.id === id).title = title
}
const optionsKey = STASH + '.view'
let manualNumbers = null
let selectedDomain = ''
const validArea = (id) => Number.isInteger(id) && id >= 0 && id <= ATLAS.regions.length
const areaName = (id) =>
  selectedDomain && DOMAIN_BY_ID.has(selectedDomain)
    ? DOMAIN_BY_ID.get(selectedDomain).code + ' · ' + DOMAIN_BY_ID.get(selectedDomain).name
    : liangArea(id) ? '07·08 · ' + liangName() : id
      ? ATLAS.regions[id - 1].no + ' · ' + (doc.areaNotes[id]?.title.trim() || ATLAS.regions[id - 1].title)
      : '凡界全图'
function fillPicker() {
  const nodes = [new Option('凡界全图（十七境）', 0)]
  // 一、主导航：凡界 17 大地域（十二州五洲）
  let dGroup
  for (const dom of WORLD_DOMAINS) {
    const label = dom.group + ' · 大地域'
    if (dGroup?.label !== label) {
      dGroup = document.createElement('optgroup')
      dGroup.label = label
      nodes.push(dGroup)
    }
    const legacyTxt = dom.legacyIds.map(n => String(n).padStart(2, '0')).join('·')
    dGroup.append(new Option(`${dom.code} · ${dom.name}（原${legacyTxt}）`, dom.id))
  }
  // 二、保留原 35 细分绘图区折叠在底部，方便按旧卷号核图
  const legacyGroup = document.createElement('optgroup')
  legacyGroup.label = '── 原 35 细分绘图区（对照）──'
  for (const reg of ATLAS.regions) {
    if (reg.id === 7 && liangActive()) continue
    const title = liangArea(reg.id) ? '07·08 · ' + liangName() : reg.no + ' · ' + (doc.areaNotes[reg.id]?.title.trim() || reg.title)
    legacyGroup.append(new Option(title, reg.id))
  }
  nodes.push(legacyGroup)
  picker.replaceChildren(...nodes)
  picker.value = selectedDomain || String(selectedArea)
  const domObj = selectedDomain ? DOMAIN_BY_ID.get(selectedDomain) : null
  $('#fit').textContent = domObj ? domObj.name : liangArea(selectedArea) ? '07·08' : selectedArea ? String(selectedArea).padStart(2, '0') + ' 区' : '居中'
  $('#fit').title = '回到' + (domObj ? domObj.code + ' ' + domObj.name : areaName(selectedArea))
}
function storeViewOptions() {
  try {
    localStorage.setItem(
      optionsKey,
      JSON.stringify({ id: selectedArea, domain: selectedDomain, boundary: layers.boundary, numbers: manualNumbers, prairieView, straitView, abyssView, fusangView, wanyaoView, linyuanView, canghaiView, danguView, yunvView, xianmiView, xiluView }),
    )
  } catch {}
}
function loadViewOptions() {
  try {
    const prefs = JSON.parse(localStorage.getItem(optionsKey))
    if (!prefs) return
    if (typeof prefs.domain === 'string' && DOMAIN_BY_ID.has(prefs.domain)) {
      selectedDomain = prefs.domain
      selectedArea = DOMAIN_BY_ID.get(selectedDomain).legacyIds[0]
    } else if (validArea(prefs.id)) {
      selectedDomain = ''
      selectedArea = prefs.id
    }
    prairieView = selectedArea === 2 && !xiluActive() && prefs.prairieView === true
    xiluView = selectedArea === 2 && xiluActive() && prefs.xiluView === true
    abyssView = selectedArea === 9 && abyssActive() && prefs.abyssView === true
    fusangView = selectedArea === 26 && fusangActive() && prefs.fusangView === true
    wanyaoView = selectedArea === 24 && wanyaoActive() && prefs.wanyaoView === true
    linyuanView = selectedArea === 16 && linyuanActive() && prefs.linyuanView === true
    canghaiView = selectedArea === 11 && canghaiActive() && prefs.canghaiView === true
    danguView = selectedArea === 28 && danguActive() && prefs.danguView === true
    yunvView = selectedArea === 33 && yunvActive() && prefs.yunvView === true
    xianmiView = selectedArea === 30 && xianmiActive() && prefs.xianmiView === true
    straitView = selectedArea === 19 && straitActive() && prefs.straitView === true
    if (typeof prefs.boundary === 'boolean') layers.boundary = prefs.boundary
    if (typeof prefs.numbers === 'boolean') manualNumbers = prefs.numbers
    return Boolean(selectedDomain) || validArea(prefs.id)
  } catch {}
}
function chooseDomain(domId) {
  const dom = DOMAIN_BY_ID.get(domId)
  if (!dom) return
  selectedDomain = dom.id
  selectedArea = dom.legacyIds[0]
  prairieView = straitView = abyssView = fusangView = wanyaoView = linyuanView = canghaiView = danguView = yunvView = xianmiView = xiluView = false
  merge = ''
  fillPicker()
  layers.numbers = manualNumbers ?? false
  syncLayers()
  if (edited && byId(edited)?.geom && mode === 'pan') browse()
  else {
    areaFields()
    renderList()
  }
  $('#hover').hidden = true
  fitArea()
  storeViewOptions()
}
function areaFields() {
  const notes = doc.areaNotes[selectedArea]
  $('#notesHeading').textContent = areaName(selectedArea)
  $('#areaLabel').hidden = !selectedArea
  const published = { 2: '02', 3: '03', 4: '04', 5: '北辰', 7: '07', 8: '08' }
  $('#openAtlas').hidden = !published[selectedArea]
  $('#openAtlas').href = '凡界舆图.html#' + (published[selectedArea] || '')
  $('#title').placeholder = liangArea(selectedArea) ? '云梁' : ATLAS.regions[selectedArea - 1]?.title || ''
  for (const k of ['title', 'intro', 'remark']) $('#' + k).value = notes?.[k] || ''
  $('#clean').hidden = !!selectedArea
}
function chooseArea(id, south = false, strait = false, abyss = false, fusang = false, wanyao = false, linyuan = false, canghai = false, dangu = false, yunv = false, xianmi = false, xilu = false) {
  if (!validArea(id)) return
  selectedDomain = ''
  prairieView = id === 2 && south && !xiluActive() && doc.packs.includes(grassland.pack)
  xiluView = id === 2 && xilu && xiluActive()
  abyssView = id === 9 && abyss && abyssActive()
  fusangView = id === 26 && fusang && fusangActive()
  wanyaoView = id === 24 && wanyao && wanyaoActive()
  linyuanView = id === 16 && linyuan && linyuanActive()
  canghaiView = id === 11 && canghai && canghaiActive()
  danguView = id === 28 && dangu && danguActive()
  yunvView = id === 33 && yunv && yunvActive()
  xianmiView = id === 30 && xianmi && xianmiActive()
  straitView = id === 19 && strait && straitActive()
  selectedArea = liangArea(id) ? 8 : id
  merge = ''
  fillPicker()
  layers.numbers = manualNumbers ?? !id
  syncLayers()
  if (edited && byId(edited)?.geom && mode === 'pan') browse()
  else {
    areaFields()
    renderList()
  }
  $('#hover').hidden = true
  fitArea()
  storeViewOptions()
}
picker.onchange = () => {
  if (DOMAIN_BY_ID.has(picker.value)) {
    chooseDomain(picker.value)
  } else if (picker.value === 'xilu') chooseArea(2,false,false,false,false,false,false,false,false,false,false,true)
  else if (xiluGroup(+picker.value)) chooseArea(+picker.value)
  else if (picker.value === 'xianmi') chooseArea(30,false,false,false,false,false,false,false,false,false,true)
  else if (xianmiGroup(+picker.value)) chooseArea(+picker.value)
  else if (picker.value === 'yunv') chooseArea(33,false,false,false,false,false,false,false,false,true)
  else if (yunvGroup(+picker.value)) chooseArea(+picker.value)
  else if (picker.value === 'dangu') chooseArea(28,false,false,false,false,false,false,false,true)
  else if (danguGroup(+picker.value)) chooseArea(+picker.value)
  else if (picker.value === 'canghai') chooseArea(11,false,false,false,false,false,false,true)
  else if (canghaiGroup(+picker.value)) chooseArea(+picker.value)
  else if (picker.value === 'linyuan') chooseArea(16,false,false,false,false,false,true)
  else if (linyuanGroup(+picker.value)) chooseArea(+picker.value)
  else if (picker.value === 'wanyao') chooseArea(24,false,false,false,false,true)
  else if (wanyaoGroup(+picker.value)) chooseArea(+picker.value)
  else if (picker.value === 'fusang') chooseArea(26,false,false,false,true)
  else if (fusangGroup(+picker.value)) chooseArea(+picker.value)
  else if (picker.value === 'abyss') chooseArea(9,false,false,true)
  else if (abyssGroup(+picker.value)) chooseArea(+picker.value)
  else if (picker.value === 'strait') chooseArea(19,false,true)
  else if (straitGroup(+picker.value)) chooseArea(+picker.value)
  else if (picker.value === '8' && liangActive()) chooseArea(8)
  else if (picker.value === 'prairie') chooseArea(2, true)
  else return chooseArea(+picker.value)
  if (mode === 'pan' && tab === 'map') {
    browse('map', true)
    $('#localOnly').checked = true
    renderList()
  }
}
function numberAt(p) {
  if (!layers.numbers || mode !== 'pan' || view.s >= 1.6) return 0
  let closest = 0,
    best = view.w < 540 ? 18 : 28
  for (const dom of WORLD_DOMAINS) {
    const d = distance(toPixel(dom.label), p)
    if (d < best) {
      best = d
      closest = dom.id
    }
  }
  return closest
}
$('#world').onclick = () => chooseArea(0)
$('#localOnly').onchange = renderList
// 只筛列表。海上无归属的标记按视框计入，跨区路线可在多个区域查找。
function inCurrentArea(g, item) {
  if (selectedDomain && DOMAIN_BY_ID.has(selectedDomain)) {
    const dom = DOMAIN_BY_ID.get(selectedDomain)
    const meta = item ? resolveWorldMeta(item) : null
    if (meta) {
      if (meta.domainId === dom.id) return true
      if (g.kind === 'line') {
        return g.points.some(p => {
          const d = domainOfPoint(p)
          return d && d.id === dom.id
        })
      }
      return false
    }
    return g.points.some(p => {
      const lid = regionOf(p)
      return lid ? dom.legacyIds.includes(lid) : (p[0] >= dom.box[0] && p[0] <= dom.box[2] && p[1] >= dom.box[1] && p[1] <= dom.box[3])
    })
  }
  if (!selectedArea) return true
  if (xiluView || (xiluGroup(selectedArea) && xiluIds.has(item?.id))) return inXilu(g,item)
  if (xianmiView || (xianmiGroup(selectedArea) && xianmiIds.has(item?.id))) return inXianmi(g,item)
  if (yunvView || (yunvGroup(selectedArea) && yunvIds.has(item?.id))) return inYunv(g,item)
  if (danguView || (danguGroup(selectedArea) && danguIds.has(item?.id))) return inDangu(g,item)
  if (canghaiView || (canghaiGroup(selectedArea) && canghaiIds.has(item?.id))) return inCanghai(g,item)
  if (linyuanView || (linyuanGroup(selectedArea) && linyuanIds.has(item?.id))) return inLinyuan(g,item)
  if (wanyaoView || (wanyaoGroup(selectedArea) && wanyaoIds.has(item?.id))) return inWanyao(g,item)
  if (fusangView || (fusangGroup(selectedArea) && fusangIds.has(item?.id))) return inFusang(g,item)
  if (selectedArea === 25 && yunmengActive() && yunmengIds.has(item?.id)) return true
  if (selectedArea === 25 && fusangIds.has(item?.id)) return false
  if (selectedArea === 17 && fanzuActive() && fanzuIds.has(item?.id)) return true
  if (selectedArea === 15 && guanghanActive() && guanghanIds.has(item?.id)) return true
  if (selectedArea === 14 && duanbiActive() && duanbiIds.has(item?.id)) return true
  if (abyssView || (abyssGroup(selectedArea) && abyssIds.has(item?.id))) return inAbyss(g,item)
  if (straitView || (straitGroup(selectedArea) && straitIds.has(item?.id))) return inStrait(g,item)
  // 群岛仍按原区号归属，同时能在 03 区编辑近岸航线的起点和终点。
  if (selectedArea === 3 && (item?.id.startsWith('sun03-') || desertIds.has(item?.id))) return true
  if (liangArea(selectedArea) && item) {
    if (liangIds.has(item.id)) return true
    // 旧陆地区号在北山以北的沙地留有少量凸角。仅擦过区界的线面仍归邻州。
    if (g.kind !== 'point' && g.points.every(([,y])=>y<420) && g.points.some(p=>[3,4].includes(regionOf(p)))) return false
  }
  if (prairieView) return item?.id.startsWith('prairie-') || g.points.some(inPrairie)
  const box = areaBox()
  return g.points.some((p) => {
    const id = regionOf(p)
    return id ? id === selectedArea || (liangArea(selectedArea) && liangArea(id)) : p[0] >= box[0] && p[0] <= box[2] && p[1] >= box[1] && p[1] <= box[3]
  })
}
