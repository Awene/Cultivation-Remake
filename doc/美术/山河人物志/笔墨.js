// 复用开局页的朱笔、日月与物件图标。其余纹样按 32 格描绘。
const marks = {
  舆图:'M3 8l8-4 10 4 8-4v20l-8 4-10-4-8 4ZM11 4v20M21 8v20M5 19l3-6 3 4 5-6 3 7 5-4 3 3M14 21l4 1',
  历练:'M15 5H6l-2 3h4v15m9-18h9a2 2 0 0 0-2 2v18c0 5-5 4-5 0v-1H3q0 4 4 4h14M12 11h7m-7 5h5m-5 4h7M27 5q3 0 3 4h-6',
  传闻:'M3 17q3-6 10-8l5-6 1 5 10 2-9 4 4 11-8-3-11 7 6-11 7-5m-8 0-8-3 5 7m10 0 3 6M4 23l3-1',
  联络:'M3 10l13-7 13 7v16H3zM3 10l13 10 13-10M4 25l9-8m6 0 9 8M12 10h8m-6 3h4',
  战况:'m4 3 5 1 14 17-2 2L4 8Zm14 22 7-7m-2 5 6 6m-3-1 2-2M19 12l5-8 5-1-1 5-7 7M14 19l-4 5-2-2 3-5M4 18l9 9M3 29l6-6m-5 3 2 2',
  详情:'M4 28q0-6 8-10v-2q-3-4-2-8 1-5 6-5t6 5q1 4-2 8v2q8 4 8 10M9 20l10 9m4-9-7 6M10 10q5 0 10-5M14 3q2-4 4 0',
  技艺:'M14 4h4l1 4h-6zM7 8h18M10 9C5 12 4 19 8 23c4 4 12 4 16 0 4-4 3-11-2-14M7 12H3q-1 6 4 7m18-7h4q1 6-4 7M11 25l-2 4m12-4 2 4M16 12q6 6 0 10-6-3 0-10Z',
  修行:'M16 3a13 13 0 1 0 .01 0M16 3a6.5 6.5 0 0 0 0 13 6.5 6.5 0 0 1 0 13M16 9v1m0 12v1',
  装备:'M12 4 4 8 1 19l6 2 3-8-2 15h16l-2-15 3 8 6-2-3-11-8-4-4 8-4-8Zm0 0 7 13m1-13-7 13M10 17h12m-12 3h12M4 17l4 2m20-2-4 2',
  随行:'M5 16c-2-3-4-2-4 1 0 5 6 6 4-1ZM10 4c-5-1-4 10 0 9 3 0 3-8 0-9ZM22 4c5-1 4 10 0 9-3 0-3-8 0-9ZM27 16c2-3 4-2 4 1 0 5-6 6-4-1ZM16 15c-5 0-13 13-6 13l6-2 6 2c7 0-1-13-6-13Z',
  气血:'M16 2c-1 8-10 12-10 19a10 10 0 0 0 20 0C26 14 17 9 16 2ZM10 20q0 5 5 6',
  灵气:'M16 25C4 15 14 10 16 3c2 7 12 12 0 22ZM16 27Q4 27 3 12q6 1 9 8m4 7q12 0 13-15-6 1-9 8M4 23q1 5 12 6t12-6',
  修为:'M2 15Q14 14 16 1q2 13 14 14-12 2-14 15Q14 17 2 15Zm10 0 4-5 4 5-4 6zM4 8l5-5m14 0 5 5M4 23l5 5m14 0 5-5',
  level:'M16 1c3 5 5 6 1 11v16h-2V12q-5-4 1-11ZM4 6q5 0 8 8m8 0q3-8 8-8M1 14l11 6m8 0 11-6M5 24l7-1m8 0 7 1M16 29v1',
  date:'M16 5a11 11 0 1 1-.1 0M16 1v7m0 16v7M1 16h7m16 0h7M16 11v6l5 2M5 5l3 3m16 16 3 3m0-22-3 3M5 27l3-3',
  snow:'M16 2v28M4 9l24 14M4 23 28 9M12 4l4 4 4-4M12 28l4-4 4 4M4 14l6-1-2-6m20 7-6-1 2-6M4 18l6 1-2 6m20-7-6 1 2 6',
  search:'M23 14a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM21 21l8 8',
  zoom:'M4 12V4h8m8 0h8v8m0 8v8h-8m-8 0H4v-8M10 16h12m-6-6v12',
  down:'M6 11l10 10 10-10', up:'M6 21l10-10 10 10', right:'M11 6l10 10-10 10',
  close:'M6 6l20 20M6 26 26 6', plus:'M6 16h20M16 6v20', minus:'M6 16h20',
  rewind:'M4 12a12 12 0 1 1 0 9M4 4v9h9m3-5v9l5 3',
  pin:'M16 30s11-10 11-17a11 11 0 1 0-22 0c0 7 11 17 11 17Zm4-17a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  star:'M16 2l4 9 10 1-8 7 2 10-8-5-8 5 2-10-8-7 10-1z',
  root:'M16 2C16 9 6 13 6 20a10 10 0 0 0 20 0c0-7-10-11-10-18ZM9 21q2-5 7-1t7-2',
  body:'M16 2l7 8-7 19-7-19zM16 9v12M4 10q0 14 8 17M28 10q0 14-8 17',
  orbit:'M22 4a13 13 0 1 0 6 7M19 6q-13 1-11 15M22 9l2-6 2 6 5 1-5 2-2 5-2-5-5-2Z'
}
const icon = k => folio.art.icons[k] || '<svg viewBox="0 0 32 32" class="ic" aria-hidden="true"><path d="'+marks[k]+'"/></svg>'
const ink = folio.art.brush
const esc = s => String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const num = new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2}).format
const isOn = flag => ' aria-pressed="'+flag+'"'
const expanded = flag => ' aria-expanded="'+flag+'"'
function button(key, content, attrs='', cls='') {
  return `<button type="button" data-key="${key}" class="${cls}" ${attrs}>${content}</button>`
}
function smallButton(key, symbol, label, attrs='') {
  return button(key,icon(symbol),`aria-label="${label}" title="${label}" ${attrs}`,'small')
}
function imageTag(face, label, cls='', eager=true) {
  return `<img class="${cls}" src="${face.src}" width="800" height="1000" alt="${esc(label)}" ${eager?'fetchpriority="high"':'loading="lazy"'}>`
}
function avatar(p) {
  const f=valley.portraits[p.id]
  if(!f)return '<span class="avatar silhouette">'+imageTag(valley.shadow(p),'','',false)+'</span>'
  if(f.crop)return '<span class="avatar custom" style="'+cropStyle(f.crop.avatar)+'">'+imageTag(f,'','',false)+'</span>'
  return `<span class="avatar" style="--x:${f.x}%;--y:${f.y}%;--scale:${f.zoom*100}%">${imageTag(f,'','',false)}</span>`
}
function facts(entries,cls='') {
  return '<dl class="facts '+cls+'">'+entries.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')+'</dl>'
}
function heading(title,aside='') {
  return `<div class="subhead"><h3>${title}</h3>${aside}</div>`
}
function record(id, name, hint, body, badge='') {
  const open = view.note===id
  return `<div class="record">${button('note:'+id,
    `<span>${badge ? '<small>'+badge+'</small>' : ''}${name}</span><span>${hint} ${icon(open?'up':'down')}</span>`,
    expanded(open),'entry')}${open?'<div class="reading">'+body+'</div>':''}</div>`
}
function meter(label, n, max) {
  const caption = label==='修为' ? num(n)+'%' : num(n)+' <small>/ '+num(max)+'</small>'
  return `<div class="meter" data-ink="${label}">
    <span>${icon(label)}${label}</span><b>${caption}</b>
    <i aria-hidden="true"><em style="width:${Math.min(100,Math.max(0,n/max*100))}%"></em></i>
  </div>`
}
