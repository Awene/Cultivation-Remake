'use strict'
const $ = (s) => document.querySelector(s),
  $$ = (s) => Array.from(document.querySelectorAll(s))
const paths = {
  city: 'M2 21h20M3 20V9h3v3h3V9h6v3h3V9h3v11M8 8V5h8v3M6 5l6-3 6 3M10 20v-3a2 2 0 0 1 4 0v3',
  table: 'M3 4h18v16H3zM3 9h18M3 15h18M10 9v11',
  peak: 'M1 19 9 5l6 10 3-5 5 9H1M6 11l3 2 2-2M14 5h5m-3-2h5',
  temple: 'M2 10q6 0 10-6 4 6 10 6l-2 2H4zM6 12v7m4-7v7m4-7v7m4-7v7M3 19h18M1 22h22M12 4V1',
  pick: 'm3 21 13-13M5 5q11-5 14 14l-5-8L5 5ZM16 8l3-3M1 21h7',
  paw: 'M5 14Q2 14 2 10T6 9Q8 14 5 14ZM8 8Q5 3 9 2q3 0 2 5T8 8Zm8 0q3-5-1-6-3 0-2 5t3 1Zm3 6q3 0 3-4t-4-1q-2 5 1 5ZM7 16q5-10 10 0 5 7-5 4-10 3-5-4Z',
  beast: 'M8 8Q4 7 4 2L10 7H14L20 2Q20 7 16 8M8 8L2 7Q3 11 6 12L5 15L10 21H14L19 15L18 12Q21 11 22 7L16 8M8 12L10 13M16 12L14 13M11 17H13L12 18Z',
  ruin: 'M2 21h20M4 18h15M5 16V8h4v8m5 0v-3l4-2v5M3 8h11l2-4H5zM17 7l3-3 2 4',
  star: 'M12 2q1 9 10 10-9 1-10 10-1-9-10-10 9-1 10-10ZM4 2v5M2 4h5m13 13v5m-2-2h5',
  cave: 'M1 20 4 9l6-6 7 2 4 6 2 9H1M6 20l2-7 4-4 4 3 2 8M12 9l1 5 1-3',
  village: 'M2 11 12 3l10 8M4 10v10h16V10M9 20v-6h6v6M2 20h20',
  anchor: 'M12 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm0 0v13m-4-10h8M2 14q2 6 10 7 8-1 10-7M2 18v-4h4m12 0h4v4',
  route:
    'M5 17a2.5 2.5 0 1 0 .1 0H5m14-10a2.5 2.5 0 1 0-.1 0H19M8 19h8a3.5 3.5 0 0 0 0-7H8a3.5 3.5 0 0 1 0-7h7',
  wave: 'M1 8Q4 5 8 8t8 0q3-3 7 0M1 13q3-3 7 0t8 0q3-3 7 0M1 18q3-3 7 0t8 0q3-3 7 0',
  barrier: 'M2 12h20M5 7l2 10M11 7l2 10M17 7l2 10M2 7h20M2 17h20',
  leaf: 'M4 18Q1 6 11 6q7 0 10-4-1 21-16 16Zm-2 4 14-12',
  pen: 'M3 21l1-5L17 3a2 2 0 0 1 4 4L8 20zM14 6l4 4M4 16l4 4M13 21h8',
  pin: 'M12 22Q4 14 4 9a8 8 0 1 1 16 0q0 5-8 13ZM9 9a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  area: 'M3 7 14 3l7 11-10 7-8-4ZM2 6h3v3H2zM12 2h3v3h-3zM19 13h3v3h-3zM9 19h3v3H9z',
  pointer: 'M5 3l15 9-7 1-4 7z',
  layers: 'm2 8 10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
  undo: 'M4 4v6h6m-6 0Q8 5 14 7t5 9q-1 4-7 4',
  redo: 'M20 4v6h-6m6 0q-4-5-10-3t-5 9q1 4 7 4',
  download: 'M12 2v13m-5-5 5 5 5-5M3 15v6h18v-6',
  upload: 'M12 16V3M7 8l5-5 5 5M3 15v6h18v-6',
  help: 'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M9 9a3 3 0 1 1 5 2l-2 2v1m0 3v.2',
  close: 'M5 5l14 14m0-14L5 19',
  plus: 'M4 12h16M12 4v16',
  minus: 'M4 12h16',
  search: 'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0m12 5 6 6',
  grip: 'M9 6v1m6-1v1M9 12v1m6-1v1M9 18v1m6-1v1',
  pane: 'M3 4h18v16H3zM9 4v16',
  back: 'M20 12H4m7-7-7 7 7 7',
  trash: 'M4 6h16M9 6V3h6v3M6 7l1 14h10l1-14M10 10v7m4-7v7',
  copy: 'M9 9h12v12H9zM15 6V3H3v12h3',
  fit: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M9 12h6m-3-3v6',
  target: 'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M1 12h5m12 0h5M12 1v5m0 12v5M11 12h2',
  image: 'M3 3h18v18H3zM3 16l5-5 6 6 3-3 4 4M14 8h2',
  file: 'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 4h6',
}
function icon(k) {
  return (
    '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' +
    (k === 'grip' ? 3 : 1.7) +
    '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    paths[k] +
    '"/></svg>'
  )
}
$$('[data-i]').forEach((el) => el.insertAdjacentHTML('afterbegin', icon(el.dataset.i)))
const esc = (t) =>
  String(t).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const STASH = 'fan-jie-24547-z05.v1',
  legacyFormat = 'fan-jie/24547/05@1',
  format = 'fan-jie/24547/world@2'
let selectedArea = 2
const makeItem = (id, name, type, zone, desc) => ({
  id,
  name,
  type,
  zone,
  desc,
  note: '',
  state: '构想',
  geom: null,
})
// 批次只追加一次。已删除的条目不会在刷新、撤销或导入之后重生。
function includeIdeas(draft, packs = []) {
  const included = Array.isArray(packs) ? packs.filter((p) => typeof p === 'string') : []
  const result = { ...draft, packs: included }
  function append(pack, rows) {
    if (included.includes(pack)) return
    const existing = new Set(result.items.map((d) => d.id))
    const extra = rows.filter(([id]) => !existing.has(id)).map((row) => makeItem(...row))
    result.items = result.items.concat(extra)
    included.push(pack)
  }
  append(plainPack, plainIdeas)
  reviseRealms(result)
  append(westPack, westIdeas)
  append(landformPack, landformIdeas)
  for (const { pack, ideas } of themePacks) append(pack, ideas)
  return result
}
function initialDraft() {
  const items = initialPlaces.map(([n, t, pts, d], i) => ({
    ...makeItem('ref' + i, n, t, '手绘参考', d),
    geom: { kind: pts.length > 1 ? 'line' : 'point', points: pts.map((pair) => pair.slice()) },
  }))
  return includeIdeas({
    format,
    areaNotes: { 5: { title: '', intro: baseNotes, remark: '' } },
    items: items.concat(suggestions.map((row, i) => makeItem('idea' + i, ...row))),
  })
}
const seed = initialDraft(),
  freshId = () => crypto.randomUUID(),
  byId = (id) => doc.items.find((d) => d.id === id)
let doc = structuredClone(seed),
  tab = 'pool',
  filter = '全部',
  active = '',
  edited = '',
  past = [],
  future = [],
  merge = '',
  timer,
  libScroll = 0
const popup = $('#modal'),
  map = $('#map'),
  kindNames = { point: '地点', area: '范围', line: '路线' }
function toast(s) {
  clearTimeout(timer)
  $('#toast').textContent = s
  $('#toast').hidden = false
  timer = setTimeout(() => ($('#toast').hidden = true), 2800)
}
function save() {
  try {
    localStorage.setItem(STASH, JSON.stringify(doc))
    $('#save').textContent = '已存到本机'
    $('#save').className = ''
  } catch {
    $('#save').textContent = '未能保存，请导出'
    $('#save').className = 'warn'
  }
}
function before(key = '') {
  if (!key || key !== merge) {
    past.push(JSON.stringify(doc))
    if (past.length > 70) past.shift()
  }
  merge = key
  future = []
  historyButtons()
}
function historyButtons() {
  const drawing = mode === 'line' || mode === 'area'
  $('#undo').disabled = !(drawing ? draftPast : past).length
  $('#redo').disabled = !(drawing ? draftFuture : future).length
}
function changed() {
  save()
  historyButtons()
  paintSoon()
  if (!edited) renderList()
  else drawInfo()
}
function travel(isRedo) {
  if (mode === 'line' || mode === 'area') return undoDraft(isRedo)
  const a = isRedo ? future : past,
    b = isRedo ? past : future
  if (!a.length) return
  resetTool()
  merge = ''
  b.push(JSON.stringify(doc))
  doc = JSON.parse(a.pop())
  fillPicker()
  if (!byId(active)) active = ''
  if (byId(edited)) edit(edited, false)
  else browse()
  changed()
}
$('#undo').onclick = () => travel(false)
$('#redo').onclick = () => travel(true)
function bindField(node, key, general = false) {
  node.oninput = () => {
    const item = general ? null : byId(edited)
    if (!general && !item) return
    before((general ? 'area-' + selectedArea : item.id) + key)
    const obj = general ? (doc.areaNotes[selectedArea] ??= { title: '', intro: '', remark: '' }) : item
    obj[key] = node.value
    if (general && key === 'title') {
      fillPicker()
      $('#notesHeading').textContent = areaName(selectedArea)
    }
    if (key === 'type') styleBadge(obj)
    save()
    paintSoon()
  }
  node.onblur = () => (merge = '')
}
const fields = ['name', 'type', 'state', 'zone', 'desc', 'note']
bindField($('#flow'), 'flow')
$('#tier').onchange = () => {
  const item = byId(edited)
  if (!item) return
  before(item.id + 'tier')
  item.tier = $('#tier').value
  save()
  paintSoon()
}
$('#hiddenFlag').onchange = () => {
  const item = byId(edited)
  if (!item) return
  before(item.id + 'hidden')
  item.hidden = $('#hiddenFlag').checked
  save()
  paintSoon()
}
$('#worldIdBtn').onclick = () => {
  const txt = $('#worldIdBtn').textContent
  if (!txt) return
  navigator.clipboard?.writeText(txt).then(() => toast('已复制正式编号：' + txt), () => toast('正式编号：' + txt))
}
Object.keys(palette).forEach((t) => $('#type').add(new Option(t, t)))
fields.forEach((k) => bindField($('#' + k), k))
for (const k of ['title', 'intro', 'remark']) bindField($('#' + k), k, true)
const groups = {
  全部: [],
  秘境: ['秘境'],
  城市: ['城市'],
  景观: ['山川', '水域'],
  物产: ['物产'],
  矿藏: ['矿藏'],
  猎场: ['猎场'],
  妖兽: ['妖兽'],
  遗迹: ['遗迹'],
  洞穴: ['洞穴'],
  聚落: ['聚落', '宗门', '港口'],
  商路: ['商路'],
  屏障: ['屏障'],
  批注: ['批注'],
  其他: ['其他'],
}
// 各卷独立补入，合并筛选只看来源，不另建副本。
const collections = [
  ['oldBook', '旧卡世界书', '旧卡', { oldLand: '山海', oldFolk: '人间', oldRuins: '遗境' }],
  ['works', '作品取材', '作品', { workNovel: '小说', workScreen: '影视动画', workGame: '游戏' }],
]
const parentSource = new Map()
const sourceOptions = [
  ['steppe', '草原妖兽', '草原平地'],
  ['flora02', '沼泽灵植', '灵植平地'],
  ['marsh02', '灵族林泽', '灵族平地'],
]
for (const [key, label, short, children] of collections) {
  sourceOptions.push([key, label, short + '平地'])
  for (const [id, name] of Object.entries(children)) {
    parentSource.set(id, key)
    sourceOptions.push([id, short + '·' + name, name + '平地'])
  }
}
for (const select of [$('#ideaPack'), $('#tableScope')]) {
  select.querySelector('[value="all"]').after(...sourceOptions.map(([id, text]) => new Option(text, id)))
  select.querySelector('[value="all-flat"]')?.after(
    ...sourceOptions.map(([id, , flat]) => new Option(flat, id + '-flat')),
  )
}
function listWorks(select, scope, current = '') {
  const [source] = scope.split('-')
  const show = source === 'works' || parentSource.get(source) === 'works'
  const field = select.closest('label') || select
  field.hidden = !show
  select.replaceChildren(new Option('全部作品', ''))
  if (!show) return
  const titles = new Set()
  for (const topic of themeTags.values()) {
    if (topic.work && (source === 'works' || topic.source === source)) titles.add(topic.work.title)
  }
  for (const title of titles) select.add(new Option(title, title))
  if (titles.has(current)) select.value = current
}
function ideaScope() {
  return $('#ideaPack').value + ($('#plainOnly').checked ? '-flat' : '')
}
function matchesIdea(d, category, scope, query, work) {
  const [source, flat] = scope.split('-')
  const topic = themeTags.get(d.id) ?? landformTags.get(d.id)
  const pack = topic?.source ?? (westTags.has(d.id) ? 'west04' : plainIdeaIds.has(d.id) ? 'plain05' : '')
  return (
    (category === '全部' || groups[category].includes(d.type)) &&
    (source === 'all' || source === pack || source === parentSource.get(pack)) &&
    (!work || work === topic?.work?.title) &&
    (!flat || d.zone.includes('平地')) &&
    (fields.some((k) => d[k].toLowerCase().includes(query)) ||
      (typeof atlasFormerNames !== 'undefined' && atlasFormerNames.get(d.id)?.some(n => n.includes(query))) ||
      (resolveWorldMeta(d)?.worldId?.toLowerCase().includes(query)) ||
      (resolveWorldMeta(d)?.domainName?.includes(query)) ||
      westTags.get(d.id)?.includes(query) ||
      topic?.keywords.toLowerCase().includes(query) ||
      (parentSource.get(pack) === 'oldBook' && '旧卡世界书'.includes(query)) ||
      (sites.has(d.id) &&
        (oldRealms.get(d.id)[1].includes(query) || oldRealms.get(d.id)[3].includes(query))) ||
      (groups.景观.includes(d.type) && '自然景观'.includes(query)))
  )
}
function renderList() {
  const n = doc.items.filter((d) => d.geom).length
  $('#placed').textContent = n
  if (edited || tab === 'notes') return
  const local = tab === 'map' && (Boolean(selectedDomain) || !!selectedArea)
  $('#localScope').hidden = !local
  $('#localScope span').textContent = selectedDomain && DOMAIN_BY_ID.has(selectedDomain)
    ? '仅列出 ' + DOMAIN_BY_ID.get(selectedDomain).code + ' · ' + DOMAIN_BY_ID.get(selectedDomain).name + ' 落点'
    : xiluView ? '仅列出槎州西漠两区落点' : xianmiView ? '仅列出显密幽冥三区落点' : yunvView ? '仅列出玉女雪林两区落点' : danguView ? '仅列出丹谷瑶池两区落点' : canghaiView ? '仅列出沧海沉国两区落点' : linyuanView ? '仅列出临渊海枢两区落点' : wanyaoView ? '仅列出万妖古域两区落点' : fusangView ? '仅列出扶桑蓬莱两区落点' : abyssView ? '仅列出星渊两区落点' : straitView ? '仅列出关海四区落点' : prairieView ? '仅列出南草原落点' : liangArea(selectedArea) ? '仅列出 07·08 区落点' : '仅列出 ' + String(selectedArea).padStart(2, '0') + ' 区落点'
  const base = doc.items.filter(
    (d) =>
      Boolean(d.geom) === (tab === 'map') && (!local || !$('#localOnly').checked || inCurrentArea(d.geom,d)),
  )
  const keys = Object.keys(groups).filter((k) =>
    k === '全部' || (tab === 'pool' && k === '妖兽') || base.some((d) => groups[k].includes(d.type)))
  if (!keys.includes(filter)) filter = '全部'
  $('#filters').innerHTML = keys
    .map((k) => '<button class="' + (filter === k ? 'on' : '') + '">' + k + '</button>')
    .join('')
  const query = $('#query').value.trim().toLowerCase()
  $('#access').hidden = filter !== '秘境'
  for (const btn of $$('[data-access]'))
    btn.setAttribute('aria-pressed', String(btn.dataset.access === query))
  const scope = ideaScope()
  const work = $('#ideaWork').value
  const list = base.filter(
    (d) => (!$('#noted').checked || d.note.trim()) && matchesIdea(d, filter, scope, query, work),
  )
  // 只改变侧栏顺序，叠放和全图导出仍按原稿。跨区视野先列本轮的西漠标记。
  if (local && selectedArea === 3 && $('#localOnly').checked) {
    const priority = d => desertIds.has(d.id) ? 0 : d.id.startsWith('sun03-') || desertChanges.has(d.id) ? 1 : 2
    list.sort((a,b)=>priority(a)-priority(b))
  }
  if (tab === 'pool') {
    const priority = (d) => {
      const source = themeTags.get(d.id)?.source
      if (source === 'steppe') return filter === '妖兽' ? 0 : 10
      if (source === 'flora02') {
        if (selectedArea !== 2) return 10
        return filter === '物产' ? 0 : 3
      }
      if (source === 'wild02') return selectedArea === 2 ? 1 : 9
      if (source === 'marsh02') return selectedArea === 2 ? 2 : 10
      if (parentSource.has(source) || source === 'beasts') return 10
      if (themeTags.has(d.id)) return selectedArea === 4 ? 1 : 8
      if (landformTags.has(d.id)) return selectedArea === 4 ? 2 : 7
      if (westTags.has(d.id)) return selectedArea === 4 ? 3 : 6
      return plainIdeaIds.has(d.id) ? 4 : /^(idea|ref)\d+$/.test(d.id) ? 5 : 0
    }
    list.sort((a, b) => priority(a) - priority(b))
  }
  $('#found').textContent = list.length + ' 项' + (tab === 'pool' ? '未落图' : '已落图')
  $('#libTip').lastChild.textContent = tab === 'map' ? '点击条目定位，拖动地图上的标记可移位'
    : filter === '妖兽' ? '拖放标出没点，点开可画迁徙路线或圈领地' : '拖到地图放置，点开可修改或写意见'
  $('#rows').innerHTML =
    list
      .map((d) => {
        const [color, k] = palette[d.type],
          txt = d.note ? '批注 · ' + d.note : d.desc || d.type,
          meta = resolveWorldMeta(d),
          tierBadge = meta && d.geom?.kind === 'point' ? '<span class="tierPill t-' + meta.tier + '">' + meta.tier + '</span>' : '',
          idTag = meta ? '<span class="rowIdTag">' + esc(meta.worldId) + '</span>' : ''
        return (
          '<div class="row" tabindex="0" role="listitem" data-id="' +
          esc(d.id) +
          '"><span class="grip">' +
          icon('grip') +
          '</span><span class="emblem" style="--c:' +
          color +
          '">' +
          icon(k) +
          '</span><div class="rowBody"><div class="rowTitle">' +
          tierBadge +
          '<strong>' +
          esc(d.name || '未命名') +
          '</strong>' +
          (d.note ? icon('pen') : '') +
          (d.state === '构想' ? '' : '<i>' + d.state + '</i>') +
          '<small>' +
          esc(meta ? meta.domainName : (d.zone || d.type)) +
          '</small></div><div class="sub">' +
          idTag +
          esc(txt) +
          '</div></div></div>'
        )
      })
      .join('') || (filter === '妖兽' && tab === 'pool' && scope !== 'all'
        ? '<p class="empty">当前筛选没有匹配的妖兽。<br><button id="showBeasts">查看全部妖兽</button></p>'
        : '<p class="empty">这里暂时没有条目</p>')
  const showBeasts = $('#showBeasts')
  if (showBeasts) showBeasts.onclick = () => {
    browse('pool', true)
    filter = '妖兽'
    renderList()
  }
  // 从原有两批 02 区物产也可直接切到新灵植。各来源的条数仍独立统计。
  if (tab === 'pool' && filter === '物产' && ['marsh02', 'wild02'].includes($('#ideaPack').value)) {
    const remaining = base.filter(d => d.type === '物产' && themeTags.get(d.id)?.source === 'flora02').length
    if (remaining) {
      const button = document.createElement('button')
      button.id = 'showFlora'
      button.textContent = '查看沼泽灵植 · ' + remaining + ' 项未落图'
      button.onclick = () => {
        $('#ideaPack').value = 'flora02'
        $('#plainOnly').checked = $('#noted').checked = false
        $('#query').value = ''
        $('#ideaPack').onchange()
      }
      $('#rows').append(button)
    }
  }
}
function expandSide() {
  $('main').classList.remove('closed')
}
function browse(next = tab, clear = false) {
  // 返回时只退出绘图模式，不再刷新即将关闭的地点表单。
  setTool('pan')
  edited = ''
  active = ''
  merge = ''
  tab = next
  $('#editor').hidden = true
  $('#library').hidden = false
  $('#notes').hidden = tab !== 'notes'
  $('#browse').hidden = tab === 'notes'
  areaFields()
  $$('[data-tab]').forEach((x) => x.classList.toggle('on', x.dataset.tab === tab))
  if (clear) {
    filter = '全部'
    $('#query').value = ''
    $('#noted').checked = false
    $('#localOnly').checked = false
    $('#ideaPack').value = 'all'
    listWorks($('#ideaWork'), 'all')
    $('#plainOnly').checked = false
    libScroll = 0
  }
  renderList()
  $('#rows').scrollTop = libScroll
  paintSoon()
}
function styleBadge(d) {
  const [c, k] = palette[d.type]
  $('#badge').style.setProperty('--c', c)
  $('#badge').innerHTML = icon(k)
  const beast = d.type === '妖兽'
  const title = beast ? '妖兽名称' : '地点名称'
  $('#name').placeholder = title
  $('#name').setAttribute('aria-label', title)
  $('#zoneTitle').textContent = beast ? '栖息地' : '建议地带'
  $('#descTitle').textContent = beast ? '外形与习性' : '设定'
  $('#desc').placeholder = beast ? '长什么样？独居还是群居？何时出没？' : '这里有什么？'
  for (const [kind, normal, special] of [['point', '放地点', '标出没点'], ['line', '画线', '画迁徙线'], ['area', '圈范围', '圈领地']])
    $('#drawAs [data-as="' + kind + '"]').lastChild.textContent = beast ? special : normal
}
function edit(id, focus = true) {
  const d = byId(id)
  if (!d) return
  expandSide()
  setTool('pan')
  if (!edited) libScroll = $('#rows').scrollTop
  edited = id
  active = id
  merge = ''
  $('#editor').hidden = false
  $('#library').hidden = true
  $('#form').scrollTop = 0
  $('#back').lastChild.textContent = tab === 'map' ? '已落图' : tab === 'notes' ? '区域设定' : '灵感库'
  for (const k of fields) $('#' + k).value = d[k]
  const original = seed.items.find((x) => x.id === id)
  const site = sites.get(id)
  const allowUpdate = site && siteKeys.some((k) => d[k] !== site[k])
  const topic = themeTags.get(id)
  $('#original summary').textContent = allowUpdate ? '查看地点版秘境' : topic?.work ? '查看灵感与作品出处' : '查看原始灵感'
  $('#applySite').hidden = !allowUpdate
  $('#original').hidden = !original
  $('#original').open = false
  const link = $('#workLink')
  link.hidden = !topic?.work
  link.removeAttribute('href')
  link.textContent = ''
  if (original) {
    const lines = [original.name, original.zone, original.desc]
    if (topic?.work) {
      link.href = topic.work.url
      link.textContent = '《' + topic.work.title + '》 ↗'
      lines.unshift('取材 · ' + topic.work.motif, '')
    } else if (parentSource.get(topic?.source) === 'oldBook') lines.push('检索词 · ' + topic.keywords)
    $('#original p').textContent = lines.join('\n')
  }
  styleBadge(d)
  drawInfo()
  if (focus && d.geom) focusObject(d, view.s < 1.6)
  paintSoon()
}
function drawInfo() {
  const d = byId(edited)
  if (!d) return
  const g = d.geom
  const meta = resolveWorldMeta(d)
  $('#worldMetaRow').hidden = !meta
  if (meta) {
    $('#worldIdBtn').textContent = meta.worldId
    $('#domainBadge').textContent = meta.domainCode === '00' ? (meta.domainName || '跨州干线') : (meta.domainCode + ' · ' + meta.domainName)
  }
  $('#tierRow').hidden = !meta || g?.kind !== 'point'
  if (meta && g?.kind === 'point') {
    $('#tier').value = meta.tier
    $('#hiddenFlag').checked = !!meta.hidden
  }
  $('#flowRow').hidden = g?.kind !== 'line'
  $('#flow').value = d.flow || 'none'
  $('#pointRange').hidden = g?.kind !== 'point'
  $('#addRadius').hidden = !!g?.radiusG
  $('#radiusSize').hidden = !g?.radiusG
  $('#radiusG').value = g?.radiusG ?? ''
  $('#areaLockRow').hidden = g?.kind !== 'area'
  $('#areaLock').checked = !!g?.locked
  $('#again').disabled = !!g?.locked
  $('#again').title = g?.locked ? '先取消锁定再重画' : ''
  $('#geo').textContent = g
    ? kindNames[g.kind] +
      '  ·  ' +
      (g.kind === 'point'
        ? 'G  ' + g.points[0].join(' , ')
        : g.points.length + ' 个节点' + (g.locked ? '　拖动空地可平移地图' : '　拖 ＋ 加点，右击节点删除'))
    : '放置后仍能拖动，或先写批注'
  $('#drawAs').hidden = !!g
  $('#onMap').hidden = !g
  $('#again').textContent = '重画…'
}
function setRadius(value) {
  const d = byId(edited)
  if (d?.geom?.kind !== 'point') return
  if (value === (d.geom.radiusG || 0)) return
  before()
  if (value) {
    d.geom.radiusG = value
    layers.radius = true
    reveal(d)
  } else delete d.geom.radiusG
  changed()
}
$('#addRadius').onclick = () => {
  focusObject(byId(edited))
  setRadius(round(bounds(64 / view.s, 0.01, radiusLimit)))
}
$('#clearRadius').onclick = () => setRadius(0)
$('#radiusG').onchange = (e) => {
  const value = round(e.target.valueAsNumber)
  if (value > 0 && value <= radiusLimit) setRadius(value)
  else {
    toast('半径可填 0.01 到 ' + radiusLimit + ' G')
    drawInfo()
  }
}
$('#radiusG').onkeydown = (e) => {
  if (e.key === 'Escape') {
    e.stopPropagation()
    e.target.value = byId(edited).geom.radiusG
  }
  if (e.key === 'Enter' || e.key === 'Escape') e.target.blur()
}
$('#areaLock').onchange = (e) => {
  const g = byId(edited)?.geom
  if (g?.kind !== 'area') return
  before()
  if (e.target.checked) g.locked = true
  else delete g.locked
  changed()
}
function addEntry(obj, geom = null) {
  before()
  obj.geom = geom
  doc.items.unshift(obj)
  edit(obj.id, false)
  changed()
  if (obj.type === '批注') $('#note').focus()
  else $('#name').select()
}
$('#back').onclick = () => browse()
$('#applySite').onclick = () => {
  const d = byId(edited),
    site = sites.get(edited)
  if (
    !d ||
    !site ||
    !confirm(
      '用「' + site.name + '」的地点版替换名称、类别、地带和设定？位置、意向和批注都会保留，可撤销。',
    )
  )
    return
  before()
  Object.assign(d, site)
  edit(d.id, false)
  changed()
  toast('已套用地点版，原有地图位置未变')
}
$$('[data-tab]').forEach((btn) => (btn.onclick = () => browse(btn.dataset.tab, true)))
$('#query').oninput = () => {
  renderList()
  $('#rows').scrollTop = 0
}
for (const btn of $$('[data-access]'))
  btn.onclick = () => {
    const q = $('#query')
    q.value = q.value === btn.dataset.access ? '' : btn.dataset.access
    q.oninput()
  }
for (const box of $$('.ideaScope input, #ideaPack, #ideaWork'))
  box.onchange = () => {
    if (box.id === 'ideaPack') listWorks($('#ideaWork'), box.value)
    renderList()
    $('#rows').scrollTop = 0
  }
$('#filters').onclick = (e) => {
  if (e.target.closest('button')) {
    if (filter === '秘境' && $$('[data-access]').some((btn) => btn.dataset.access === $('#query').value))
      $('#query').value = ''
    filter = e.target.textContent
    renderList()
    $('#rows').scrollTop = 0
  }
}
$('#add').onclick = () => {
  const type = filter === '妖兽' || filter === '物产' ? filter : '其他'
  addEntry(makeItem(freshId(), type === '其他' ? '新地点' : '新' + type, type, '', ''))
}
$('#copy').onclick = () => {
  const d = byId(edited)
  addEntry({ ...d, id: freshId(), name: d.name.slice(0, 43) + ' · 副本' })
}
$('#del').onclick = () => {
  if (!confirm('删除“' + (byId(edited).name || '未命名') + '”和这条批注？可以撤销。')) return
  before()
  doc.items = doc.items.filter((d) => d.id !== edited)
  browse()
  changed()
}
$('#take').onclick = () => {
  before()
  byId(edited).geom = null
  browse('pool', true)
  changed()
  toast('已移回灵感库，保留了修改和批注')
}
$('#locate').onclick = () => focusObject(byId(edited), true)
$('#again').onclick = () => {
  $('#pointRange').hidden = $('#areaLockRow').hidden = true
  $('#drawAs').hidden = false
  $('#onMap').hidden = true
  $('#geo').textContent = '选择新形状，画完后替换原位置'
}
$$('[data-as]').forEach((b) => (b.onclick = () => setTool(b.dataset.as, edited)))
$('#all').onclick = () => fitAll()
$('#clean').onclick = () => {
  if (!confirm('移除凡界所有区域的标记、线和范围？所有地点会回到灵感库，可以撤销。')) return
  before()
  doc.items.forEach((d) => (d.geom = null))
  browse('pool', true)
  changed()
}
$('#fold').onclick = () => $('main').classList.toggle('closed')
$('#rows').onkeydown = (e) => {
  if (e.key === 'Enter') edit(e.target.closest('.row')?.dataset.id)
}
// 指针捕获使离线页面、触控和非标准拖放环境使用同一套地图坐标。
$('#rows').onpointerdown = (e) => {
  const row = e.target.closest('.row')
  if (!row || e.button !== 0) return
  const d = byId(row.dataset.id),
    ghost = $('#ghost')
  const x = e.clientX,
    y = e.clientY
  let drag = false
  row.setPointerCapture(e.pointerId)
  function move(ev) {
    if (!drag && Math.hypot(ev.clientX - x, ev.clientY - y) < 5) return
    drag = true
    ghost.hidden = false
    ghost.textContent = d.name || '新地点'
    ghost.style.left = ev.clientX + 'px'
    ghost.style.top = ev.clientY + 'px'
  }
  function end(ev) {
    row.onpointermove = row.onpointerup = row.onpointercancel = null
    ghost.hidden = true
    if (ev.type === 'pointercancel') return
    if (!drag) return edit(d.id)
    if (document.elementFromPoint(ev.clientX, ev.clientY) !== map) return
    if (d.geom?.locked) return toast('请先点开这片范围，取消锁定后再移动')
    const pos = cursorWorld(ev)
    if (!inSheet(pos)) {
      toast('请放在纸面内')
      return
    }
    if (!d.geom && d.type === '商路') {
      edit(d.id, false)
      setTool('line', d.id)
      append(localXY(ev), pos)
      return
    }
    const g = d.geom ? translated(d.geom, pos, centerOf(d.geom)) : { kind: 'point', points: [pos] }
    if (!g.points.every(inSheet)) {
      toast('超出底图范围')
      return
    }
    before()
    resetTool()
    d.geom = g
    active = d.id
    reveal(d)
    changed()
    toast('已放置 ' + d.name + '，点标记可编辑')
  }
  row.onpointermove = move
  row.onpointerup = row.onpointercancel = end
}
