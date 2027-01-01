"use strict"
const folio={art:{"icons":{"day":"<svg aria-hidden=\"true\" class=\"ic \" viewBox=\"0 0 32 32\"><path d=\"M16 9a7 7 0 1 0 .01 0M16 2v4m0 20v4M2 16h4m20 0h4M6 6l3 3m14 14 3 3M6 26l3-3M23 9l3-3\"/></svg>","night":"<svg aria-hidden=\"true\" class=\"ic \" viewBox=\"0 0 32 32\"><path d=\"M19 3a13 13 0 1 0 10 18A13 13 0 0 1 19 3ZM22 10l2-5 1 5 5 1-5 2-1 5-2-5-5-2Z\"/></svg>","人族":"<svg aria-hidden=\"true\" class=\"ic \" viewBox=\"0 0 32 32\"><path d=\"M4 28Q3 21 11 18l1-2C5 6 10 4 16 4s11 4 4 12l1 2q8 3 7 10M10 19l9 10m3-10-6 6M9 9q8-1 10-4m-6-1q3-6 6 0\"/></svg>","sword":"<svg aria-hidden=\"true\" class=\"ic \" viewBox=\"0 0 32 32\"><path d=\"M5 28l7-7-2-2 13-15 6-1-1 6-15 13-2-2m-5-4 10 10m-4-6 12-12\"/></svg>","囊":"<svg aria-hidden=\"true\" class=\"ic \" viewBox=\"0 0 32 32\"><path d=\"M11 10 6 4l6 1 4-3 4 3 6-1-5 6q10 9 5 16-10 6-20 0-5-7 5-16Zm-2 0h14M9 13l14-4m-7 6 4 5-4 5-4-5z\"/></svg>","book":"<svg aria-hidden=\"true\" class=\"ic \" viewBox=\"0 0 32 32\"><path d=\"M15 8Q10 4 3 5v19q8-1 13 3 5-4 13-3V5q-8-1-13 3v19M7 11h5m-5 4h5m8-4h5m-5 4h5\"/></svg>","hill":"<svg aria-hidden=\"true\" class=\"ic \" viewBox=\"0 0 32 32\"><path d=\"M2 25 10 12l4 5 6-12 10 20M9 25l6-10m2 7 4-8 4 8M4 28h23M9 6a2.4 2.4 0 1 0 0 .1\"/></svg>","scroll":"<svg aria-hidden=\"true\" class=\"ic \" viewBox=\"0 0 32 32\"><path d=\"M7 4h18a3 3 0 0 1 0 6h-3m0 12V7c0-4 6-4 6 0M8 22V7c0-2-3-2-4 0v3h4M4 23h15c0 7 7 6 7 0h-4M4 23q0 5 5 5h14M12 11h6m-6 5h5\"/></svg>","stars":"<svg aria-hidden=\"true\" class=\"ic \" viewBox=\"0 0 32 32\"><path d=\"M3 16Q14 14 16 3q2 11 13 13-11 2-13 13Q14 18 3 16Zm13-6 4 6-4 6-4-6Z\"/></svg>","机":"<svg aria-hidden=\"true\" class=\"ic \" viewBox=\"0 0 32 32\"><path d=\"M3 2h26M6 2v12M26 2v12M16 2v3M11 10a5 5 0 1 0 10 0a5 5 0 1 0-10 0M14 10h.1M18 10h.1M6 14l3 6 4-4h6l4 4 3-6M13 16l-2 8h10l-2-8M14 24l-3 5m7-5 3 5\"/></svg>","gold":"<svg aria-hidden=\"true\" class=\"ic \" viewBox=\"0 0 32 32\"><path d=\"M16 2 5 12l6 14 5 4 5-4 6-14ZM5 12h22M16 2l-5 10 5 18 5-18Z\"/></svg>","沙漏":"<svg aria-hidden=\"true\" class=\"ic \" viewBox=\"0 0 32 32\"><path d=\"M6 3h20M6 29h20M8 3q0 10 8 13 8-3 8-13M8 29q0-10 8-13 8 3 8 13M11 8h10m-9 17 4-3 4 3Z\"/></svg>","next":"<svg aria-hidden=\"true\" class=\"ic \" viewBox=\"0 0 32 32\"><path d=\"M3 16h25M18 9q2 4 10 7-8 3-10 7M8 13l4 3-4 3\"/></svg>","prev":"<svg aria-hidden=\"true\" class=\"ic \" viewBox=\"0 0 32 32\"><path d=\"M21 5 10 16l11 11\"/></svg>","飞羽":"<svg aria-hidden=\"true\" class=\"ic \" viewBox=\"0 0 32 32\"><path d=\"M3 29 22 10M7 23Q5 4 29 3l-2 8-6 2 4 1q-3 10-18 9M13 18l-1-6\"/></svg>","珮":"<svg aria-hidden=\"true\" class=\"ic \" viewBox=\"0 0 32 32\"><path d=\"M16 1v5m-4 0h8l2 5-6 4-6-4zM9 10a9 9 0 1 0 14 0M12 15a4 4 0 1 0 8 0M16 25v6m-2-6-2 5m6-5 2 5\"/></svg>"},"brush":"<svg aria-hidden=\"true\" viewBox=\"0 0 160 52\" preserveAspectRatio=\"none\" fill=\"currentColor\"><path d=\"M5 47 21 44 3 43l9-2-6-4 3-7 6-2-10-1 6-2-2-9 10-1-10-3 6-4Q77 7 129 3l23 1-16 4 22-1-22 6 12-1-1 7 8 1-14 2 12 3-3 4-4 1 1 7 8 3-23 2 17 1-13 2Q90 44 5 47Zm23 2q100-3 115-1ZM13 6l45-3 9 1Z\"/><path opacity=\".44\" d=\"M0 21 29 6l122-2 7 11-6 26L14 45Z\"/></svg>"}}
;
// 一份楼层文档只有一个只读投影。所有写入都回到宿主的候选校验。
const port=window.frameElement.folioPort
const {theme:RemakeTheme,icons:RemakeIcons,model}=port
const escapeText=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
function forDisplay(obj){
  if(typeof obj==='string')return escapeText(obj)
  if(Array.isArray(obj))return obj.map(forDisplay)
  if(obj&&typeof obj==='object')return Object.fromEntries(Object.entries(obj).map(([key,v])=>[key,forDisplay(v)]))
  return obj
}
const people=forDisplay(model.people)
for(const p of people){
  // 仅拆分主角详情页的展示副本，避免与普通状态重复，并保留战况页的原记录。
  const ability=p.id==='su'&&p.conditions?.find(x=>x.relic)
  if(ability){
    p.relic={...ability.relic,name:ability.name}
    p.conditions=p.conditions.filter(x=>x!==ability)
  }
  p.titles=[...new Set(p.title.split(/\r?\n/).map(s=>s.trim()).filter(Boolean))]
  if(p.elements)p.root=p.elements+' · '+p.rootGrade
}
const valley={
  cast:()=>people,sample:()=>people,start:{技艺:people[0].skills},
  portraits:{su:port.portrait},shadow:p=>({src:port.media((p.sex==='女'?'女':'男')+'修剪影.png')})
}
const npcSample={orders:p=>model.people.find(x=>x.id===p.id)?.orders??[]}
const gearCatalog={worn:[]},escortCatalog=people.flatMap(p=>p.entourage)
const artCatalog={active:['近身','御物','咒法','神识','幻术','辅助']}
function notifyError(e){
  const help=document.querySelector('#editHelp')
  if(help)help.textContent=e.message
  else{
    const toast=document.querySelector('dialog[open] footer')||document.querySelector('#notice')
    if(toast.id==='notice'){toast.textContent=e.message;showFeedback()}
    else{
      let err=toast.querySelector('[role=alert]')
      if(!err){err=document.createElement('span');err.role='alert';toast.prepend(err)}
      err.textContent=e.message
    }
  }
}
let pending=false
async function persist(id,operation){
  if(pending||port.readonly)return false
  pending=true
  try{
    await port.run(id,operation)
    return '已保存本楼修改。'
  }catch(e){notifyError(e);return false}
  finally{pending=false}
}
function fillActionDraft(command,previous=''){
  try{port.draft(command,previous)}catch(e){notifyError(e)}
}
function quests(){
  const group=(label,value)=>value?'<p><b>'+label+'</b>　'+esc(value)+'</p>':''
  const open=model.quests.map((q,i)=>record('task'+i,esc(q.name),esc(q.status),
    [['目标',q.goal],['委托方',q.client],['进展',q.progress],['交付',q.delivery],['交物',q.items],['期限',q.deadline],['回报',q.reward]]
      .map(([label,value])=>group(label,value)).join(''))).join('')
  const done=model.closed.map(([name,q],i)=>record('closed'+i,esc(name),esc(q?.状态??'已结案'),
    esc(typeof q==='object'?Object.values(q).filter(v=>typeof v==='string').join(' · '):q))).join('')
  return heading('历练')+(open||'<p class="empty">暂无在办委托。</p>')+heading('已结案')+(done||'<p class="empty">暂无结案记录。</p>')
}
;
// 复用开局页的朱笔、日月与物件图标。其余纹样按 32 格描绘。
const marks = {
  trash:'M4 8h24M12 8V4h8v4M7 8l1.6 20h14.8L25 8M13 13v10m6-10v10',
  背景:'M3 6q7-2 13 2 6-4 13-2v20q-7-2-13 2-6-4-13-2ZM16 8v20M6 11q4-1 7 1m-7 4q4-1 7 1m-7 4q3-1 5 0M21 5v12l2-2 2 2V5',
  舆图:'M3 8l8-4 10 4 8-4v20l-8 4-10-4-8 4ZM11 4v20M21 8v20M5 19l3-6 3 4 5-6 3 7 5-4 3 3M14 21l4 1',
  历练:'M15 5H6l-2 3h4v15m9-18h9a2 2 0 0 0-2 2v18c0 5-5 4-5 0v-1H3q0 4 4 4h14M12 11h7m-7 5h5m-5 4h7M27 5q3 0 3 4h-6',
  传闻:'M3 17q3-6 10-8l5-6 1 5 10 2-9 4 4 11-8-3-11 7 6-11 7-5m-8 0-8-3 5 7m10 0 3 6M4 23l3-1',
  联络:'M3 10l13-7 13 7v16H3zM3 10l13 10 13-10M4 25l9-8m6 0 9 8M12 10h8m-6 3h4',
  消息:'M7 10h22v16H7v-5m0-8v-3l11 9 11-9M8 25l7-8m6 0 7 8M2 16h8m-9 3h5M8 6h13',
  制造:'M7 5l4-3 10 9-4 4-3-3L5 23l-3-3 10-10ZM4 26h23m-17 3h14M14 26l-2-6h17l-3 3h-4v3M25 9v6m-3-3h6',
  在场:'M2 27q0-6 8-9v-2Q3 5 12 4q9 1 2 12v2q8 3 8 9ZM20 6q8-2 6 7l-2 4q6 3 6 8h-5',
  道侣:'M16 27C9 21 2 16 2 10c0-7 10-9 14-1 4-8 14-6 14 1 0 6-7 11-14 17ZM7 11q0-3 3-3',
  众生录:'M4 5h24v23H4ZM9 5v23M2 10h5M2 16h5M2 22h5M14 10h9v6h-9ZM14 21h7',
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
  分全部:'M4 4h9v9H4zM19 4h9v9h-9zM4 19h9v9H4zM19 19h9v9h-9z',
  分丹药:'M10 3h12v4H10zM12 7v4C3 16 4 26 10 29h12c6-3 7-13-2-18V7M11 11h10m-5 5a4.5 4.5 0 1 1-.01 0M16 19l-1 1',
  分符箓:'M6 3h20v26l-5-3-5 3-5-3-5 3ZM10 7l3 2 3-2 3 2 3-2M11 13h10l-8 5h7l-4 6m0-13v5',
  分典籍:'M3 5q7-2 13 3 6-5 13-3v21q-7-2-13 2-6-4-13-2ZM16 8v20M7 10l5 1.5M7 15l5 1.5M20 12l5-1.5M20 17l5-1.5',
  分素材:'M5 29q7-11 17-18M11 21Q8 6 29 3q0 19-14 20M8 17Q3 14 3 8q5 0 8 3M11 27q7 4 13-2',
  分杂物:'M4 15v12h24V15M3 15V9l4-4h18l4 4v6H19M13 15H3M3 10h26M13 13h6v6h-6zM9 15v12m14-12v12',
  wrench:'M28 8a8 8 0 0 1-10 10L8 28a3 3 0 1 1-4-4l10-10A8 8 0 0 1 24 4l-5 5 1 3 3 1 5-5ZM6 26h.3',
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
const esc = s => String(s ?? '').replace(/&(?!(?:amp|quot|lt|gt|#39);)/g,'&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const num = new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2}).format
const isOn = flag => ' aria-pressed="'+flag+'"'
const expanded = flag => ' aria-expanded="'+flag+'"'
function button(key, content, attrs='', cls='') {
  return `<button type="button" data-key="${esc(key)}" class="${cls}" ${attrs}>${content}</button>`
}
function smallButton(key, symbol, label, attrs='') {
  return button(key,icon(symbol),`aria-label="${label}" title="${label}" ${attrs}`,'small')
}
function imageTag(face, label, cls='', eager=true) {
  return `<img class="${cls}" src="${face.src}" width="800" height="1000" alt="${esc(label)}" ${eager?'fetchpriority="high"':'loading="lazy"'}>`
}
function publicFace(p){
  const f=valley.portraits[p.id]
  return p.hiddenLook&&!f?.blob?null:f
}
function avatar(p) {
  const f=publicFace(p)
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
;
// 取自自定义开局 ui/opening/insignia.mjs，离线页面仅携带用到的纹印。
const rimArt="<svg class=\"sealRim\" aria-hidden=\"true\" viewBox=\"0 0 100 100\"><path d=\"M9 36A43 43 0 0 1 42 8M58 8A43 43 0 0 1 91 36M91 64A43 43 0 0 1 58 92M42 92A43 43 0 0 1 9 64M5 40A46 46 0 0 1 31 8M69 92A46 46 0 0 0 95 60\"/><path fill=\"currentColor\" d=\"m50 2 4 5-4 5-4-5ZM50 88l4 5-4 5-4-5ZM7 44l3 6-3 6-3-6Zm86 0 3 6-3 6-3-6Z\"/></svg>"
const stamps={
  "阴阳": "<svg class=\"sealStroke\" viewBox=\"0 0 48 48\" aria-hidden=\"true\"><path class=\"washInk\" d=\"M24 4a20 20 0 1 0 0 40A10 10 0 0 0 24 24 10 10 0 0 1 24 4\"/><path d=\"M24 4a20 20 0 1 0 .1 0 M24 4a10 10 0 0 0 0 20 10 10 0 0 1 0 20\"/><path class=\"gilt\" d=\"M24 10 27 14 24 18 21 14Z M24 30 27 34 24 38 21 34Z\"/></svg>",
  "飞羽": "<svg class=\"sealStroke\" viewBox=\"0 0 48 48\" aria-hidden=\"true\"><path class=\"washInk\" d=\"M10 36 44 4 40 17 32 20 38 21 24 28 28 31Z\"/><path d=\"M5 43Q16 26 37 12M10 36Q9 9 44 4L40 17 32 20 38 21Q34 28 24 28L28 31Q19 36 10 36Z M14 29L16 18M18 25 31 23M24 20 25 12\"/><path class=\"gilt\" d=\"M17 40Q35 39 41 28M5 27Q6 18 12 13M9 4l1 4 4 1-4 1-1 4-1-4-4-1 4-1Z\"/></svg>",
  "盾": "<svg class=\"sealStroke\" viewBox=\"0 0 48 48\" aria-hidden=\"true\"><path class=\"washInk\" d=\"M24 9V38Q35 29 36 14Z M24 3V9L12 14Q14 31 24 38V45Q7 34 6 10Z\"/><path d=\"M24 3Q33 10 42 10Q41 34 24 45Q7 34 6 10Q15 10 24 3Z M24 9 36 14Q35 29 24 38Q13 29 12 14Z\"/><path class=\"gilt\" d=\"M24 14 30 22 24 30 18 22Z M14 22H18M30 22H34\"/></svg>",
  "sword": "<svg class=\"sealStroke\" viewBox=\"0 0 48 48\" aria-hidden=\"true\"><path class=\"washInk\" d=\"M18 29 44 4 40 15 20 32Z\"/><path d=\"M4 42 15 31M16 28 34 8 44 4 40 15 20 32M23 36Q17 30 9 26L8 21 16 25 23 32 28 39 23 38Z M9 35l4 4-5 5-4-4Z\"/><path class=\"gilt\" d=\"M21 27 39 9M12 26l9 9M8 36l4 4M28 10l-4 1-1 4-1-4-4-1 4-1 1-4 1 4Z\"/></svg>",
  "扇": "<svg class=\"sealStroke\" viewBox=\"0 0 48 48\" aria-hidden=\"true\"><path class=\"washInk\" d=\"M24 41 3 18 13 11Z M24 41V8L35 11Z\"/><path d=\"M24 41 3 18Q24-4 45 18Z M24 39 13 11M24 39V8M24 39 35 11M10 25Q24 12 38 25M21 43l6-6\"/><path class=\"gilt\" d=\"M6 21Q24 1 42 21M22 40 24 43 27 40\"/></svg>",
  "冠": "<svg class=\"sealStroke\" viewBox=\"0 0 48 48\" aria-hidden=\"true\"><path class=\"washInk\" d=\"M10 31 5 17Q20 29 24 5 28 29 43 17L38 31Q24 27 10 31Z\"/><path d=\"M5 17Q12 17 14 22L13 12Q20 14 24 4Q28 14 35 12L34 22Q36 17 43 17L38 33Q24 29 10 33Z M10 34 9 39Q24 35 39 39L38 34M3 32Q24 26 45 32\"/><path class=\"gilt\" d=\"M24 13 29 21 24 27 19 21Z M14 24 18 26M34 24 30 26M16 37 14 42M32 37 34 42\"/></svg>",
  "袍": "<svg class=\"sealStroke\" viewBox=\"0 0 48 48\" aria-hidden=\"true\"><path class=\"washInk\" d=\"M16 6 7 11 2 27 10 31 15 20 14 25H20L26 17Z M33 28 37 41 24 43 28 28Z\"/><path d=\"M17 5 7 11 2 27 10 31 15 20 11 41Q24 44 37 41L33 20 38 31 46 27 41 11 31 5Q24 7 17 5L26 19M31 5 18 25M36 9 26 24M12 9 22 19M15 24H33M14 28H34\"/><path class=\"gilt\" d=\"M5 23l7 3M43 23l-7 3M18 39 23 28M25 27 29 36M22 25l3-3 3 3-3 3Z\"/></svg>",
  "裳": "<svg class=\"sealStroke\" viewBox=\"0 0 48 48\" aria-hidden=\"true\"><path class=\"washInk\" d=\"M14 11Q12 26 4 37L13 40Q18 32 20 12Z M28 12 35 40 44 37Q37 28 33 11Z\"/><path d=\"M15 5Q24 8 33 5L34 11Q24 13 14 11Z M15 11Q11 29 4 37Q24 47 44 37Q37 29 33 11M20 12Q19 26 13 40M28 12Q29 26 35 40M24 13V32\"/><path class=\"gilt\" d=\"M8 33Q24 41 40 33M24 8 27 11 24 15 21 11Z M28 10 32 23\"/></svg>",
  "靴": "<svg class=\"sealStroke\" viewBox=\"0 0 48 48\" aria-hidden=\"true\"><path class=\"washInk\" d=\"M8 6Q18 10 29 4L28 10 23 30 26 36 8 34 10 23Z\"/><path d=\"M8 6Q18 10 29 4L26 25Q29 31 38 29Q45 28 44 34Q43 42 18 41L6 39 8 31Q10 17 8 6ZM9 12Q19 16 28 10M7 34Q33 40 44 32\"/><path class=\"gilt\" d=\"M13 28Q22 27 22 18Q13 17 16 23Q19 25 19 21M9 29L16 35M27 27 22 32\"/></svg>",
  "披": "<svg class=\"sealStroke\" viewBox=\"0 0 48 48\" aria-hidden=\"true\"><path class=\"washInk\" d=\"M24 20 35 15 31 19Q40 29 44 40L35 41Z M24 20 13 15 17 19Q8 28 4 40L13 41Z\"/><path d=\"M13 15Q15 4 24 3Q33 4 35 15L31 19Q40 29 44 40Q36 39 29 44L24 20 19 44Q12 39 4 40Q8 28 17 19Z M13 15 24 20 35 15M17 14 24 20 31 14\"/><path class=\"gilt\" d=\"M10 36Q17 31 20 25M38 36Q31 31 28 25M24 16l4 4-4 4-4-4Z\"/></svg>",
  "衫": "<svg class=\"sealStroke\" viewBox=\"0 0 48 48\" aria-hidden=\"true\"><path class=\"washInk\" d=\"M12 11 24 21V28L12 27 7 17Z M24 32L36 31 38 40 24 37Z\"/><path d=\"M14 4Q15 12 7 17L12 27 10 40 24 37 38 40 36 27 41 17Q33 12 34 4M12 11 24 21 36 11M12 27Q24 29 36 27M12 31Q24 33 36 31M24 22V37\"/><path class=\"gilt\" d=\"M14 5Q16 15 24 17Q32 15 34 5M19 11l5 6 5-6M19 29l5-4 5 4\"/></svg>",
  "袜": "<svg class=\"sealStroke\" viewBox=\"0 0 48 48\" aria-hidden=\"true\"><path class=\"washInk\" d=\"M18 5Q28 8 38 6L37 12Q27 14 17 11Z M34 26Q24 25 25 38L32 35Q37 34 34 26Z\"/><path d=\"M18 5Q28 8 38 6L34 26Q38 34 31 36L14 43Q5 44 5 36L16 25Z M17 11Q27 14 37 12M34 26Q24 25 25 38M9 33Q15 33 16 42\"/><path class=\"gilt\" d=\"M16 22Q24 28 31 23M18 29Q25 26 24 20L21 17 20 21 23 21\"/></svg>",
  "珮": "<svg class=\"sealStroke\" viewBox=\"0 0 48 48\" aria-hidden=\"true\"><path class=\"washInk\" d=\"M15 12A14 14 0 1 0 33 12L30 18A8 8 0 1 1 18 18Z\"/><path d=\"M24 2V9M19 6 24 12 29 6M15 12A14 14 0 1 0 33 12L24 19Z M18 18A8 8 0 1 0 30 18M24 36V46M21 36 18 44M27 36 30 44\"/><path class=\"gilt\" d=\"M24 9 28 13 24 17 20 13Z M12 21l4 3-2 3M36 21l-4 3 2 3M21 31l3 3 3-3\"/></svg>",
  "elixir": "<svg class=\"sealStroke\" viewBox=\"0 0 48 48\" aria-hidden=\"true\"><path class=\"washInk\" d=\"M17 23Q0 41 24 44Q11 37 21 23Z M19 5H29V10H19Z\"/><path d=\"M19 5H29V10H19Z M20 10C8 19 20 21 14 25C3 35 14 44 24 44C34 44 45 35 34 25C28 21 40 19 28 10M14 20 33 22 41 17M33 22 42 27\"/><path class=\"gilt\" d=\"M24 24Q25 31 31 33Q25 34 24 40Q23 34 17 33Q23 31 24 24Z M10 12l1-4 4-1-4-1-1-4-1 4-4 1 4 1Z\"/></svg>",
  "leaf": "<svg aria-hidden=\"true\" class=\"ic sealStroke\" viewBox=\"0 0 32 32\"><path d=\"M5 28Q9 13 23 9M8 23C2 9 15 9 27 3q2 24-19 20Zm5-7 4 1 2-5\"/></svg>",
  "book": "<svg aria-hidden=\"true\" class=\"ic sealStroke\" viewBox=\"0 0 32 32\"><path d=\"M15 8Q10 4 3 5v19q8-1 13 3 5-4 13-3V5q-8-1-13 3v19M7 11h5m-5 4h5m8-4h5m-5 4h5\"/></svg>",
  "charm": "<svg aria-hidden=\"true\" class=\"ic sealStroke\" viewBox=\"0 0 32 32\"><path d=\"M6 25L11 3l16 4-6 22zM12 9l10 2m-6 2 3 5-7 2 4 4m6-9-9 1\"/></svg>",
  "scroll": "<svg aria-hidden=\"true\" class=\"ic sealStroke\" viewBox=\"0 0 32 32\"><path d=\"M7 4h18a3 3 0 0 1 0 6h-3m0 12V7c0-4 6-4 6 0M8 22V7c0-2-3-2-4 0v3h4M4 23h15c0 7 7 6 7 0h-4M4 23q0 5 5 5h14M12 11h6m-6 5h5\"/></svg>",
  "gold": "<svg aria-hidden=\"true\" class=\"ic sealStroke\" viewBox=\"0 0 32 32\"><path d=\"M16 2 5 12l6 14 5 4 5-4 6-14ZM5 12h22M16 2l-5 10 5 18 5-18Z\"/></svg>"
}
;
// 原图等比浮在人物页上，保留图片自带的背景，透明区域只用于返回。
const gallery=(()=>{
  const shell=document.querySelector('#gallery')
  const control=(key,title,content)=>`<button type="button" data-tool="${key}" title="${title}" aria-label="${title}">${content}</button>`
  shell.innerHTML=`<div class="canvas"><img width="800" height="1000" draggable="false" alt=""></div>
    <footer><h2></h2>${control('less','缩小',icon('minus'))}<output>100%</output>
    ${control('more','放大',icon('plus'))}
    ${control('return','返回人物',icon('close'))}</footer>`
  const frame=shell.querySelector('.canvas'), image=frame.querySelector('img')
  let pic=image
  const ctl=k=>shell.querySelector('[data-tool="'+k+'"]')
  const points=new Map()
  let scale=1, x=0, y=0, fitWidth=0, fitHeight=0, box, lastTap, moved=false
  const clamp=(v,m)=>Math.max(-m,Math.min(m,v))
  function paint(){
    if(!box)return
    x=clamp(x,Math.max(0,(fitWidth*scale-box.width)/2))
    y=clamp(y,Math.max(0,(fitHeight*scale-box.height)/2))
    pic.style.transform=`translate(${x}px,${y}px) scale(${scale})`
    shell.querySelector('output').value=num(Math.round(scale*100))+'%'
    ctl('less').disabled=scale<=1
    ctl('more').disabled=scale>=8
    frame.classList.toggle('zoomed',scale>1)
  }
  let motion=null,closing=false,entering=false
  // 还原卡面 cover 缩放、偏移和裁边。只动画同一张原图，不改变长宽比。
  function travel(back,done){
    const source=document.querySelector('.likeness .painting')
    const window=source?.closest('.paintingWindow')||source
    if(!box||!window||source.src!==pic.src||matchMedia('(prefers-reduced-motion: reduce)').matches){done();return}
    const r=window.getBoundingClientRect()
    if(!r.width||!r.height){done();return}
    const css=getComputedStyle(source)
    const [u,v]=css.objectPosition.split(' ').map(n=>parseFloat(n)/100)
    const z=Math.max(r.width/box.width,r.height/box.height)*(Number(css.getPropertyValue('--fz'))||1)
    const w=box.width-r.width/z,h=box.height-r.height/z
    const dx=r.left-box.left-w*u*z,dy=r.top-box.top-h*v*z
    const start={transform:'translate('+dx+'px,'+dy+'px) scale('+z+')',
      clipPath:'inset('+[h*v,w*(1-u),h*(1-v),w*u].map(n=>Math.max(0,n)+'px').join(' ')+')',opacity:.68}
    const end={transform:'none',clipPath:'inset(0px)',opacity:1}
    const timing={duration:back?220:285,easing:back?'cubic-bezier(.45,0,.48,1)':'cubic-bezier(.2,.75,.26,1)'}
    const path=frame.animate(back?[end,start]:[start,end],timing)
    const toolbar=shell.querySelector('footer').animate({opacity:back?[1,0,0]:[0,0,1]},timing)
    const animations=[path,toolbar]
    if(back&&scale>1)animations.push(pic.animate([{transform:pic.style.transform},{transform:'none'}],timing))
    motion={path,animations}
    path.onfinish=()=>{motion=null;done()}
  }
  function finishMotion(){
    if(!motion||closing)return
    motion.path.onfinish=null
    for(const a of motion.animations)a.cancel()
    motion=null
  }
  function measure(){
    if(!shell.open||motion||closing)return
    // 随行剪影与试画由独立方形画位组成，上传的图片保留原始宽高比。
    const width=pic===image?image.naturalWidth:1,height=pic===image?image.naturalHeight:1
    if(!width||!height)return
    shell.style.setProperty('--aspect',width/height)
    box=frame.getBoundingClientRect()
    const a=Math.min(box.width/width,box.height/height)
    fitWidth=a*width;fitHeight=a*height
    pic.style.width=fitWidth+'px';pic.style.height=fitHeight+'px'
    paint()
    if(entering){
      entering=false
      travel(false,measure)
    }
  }
  function zoom(level,dx=0,dy=0){
    if(closing)return
    finishMotion()
    const next=Math.min(8,Math.max(1,level))
    x=dx+(x-dx)*next/scale
    y=dy+(y-dy)*next/scale
    scale=next
    paint()
  }
  function show(p,plate=''){
    if(shell.open||(!plate&&!publicFace(p)?.src))return
    closing=false;entering=true
    lastTap=null;scale=1;x=y=0;box=null
    shell.querySelector('h2').textContent=p.rawName
    const label=p.rawName+'立绘'
    const back=view.tab==='随行'?'返回随行':'返回人物'
    ctl('return').title=back
    ctl('return').setAttribute('aria-label',back)
    if(plate){
      pic=document.createElement('div')
      pic.className='galleryPlate'
      pic.setAttribute('role','img')
      pic.setAttribute('aria-label',label)
      pic.innerHTML=plate
      frame.replaceChildren(pic)
    }else{
      image.alt=label
      image.src=publicFace(p).src
    }
    shell.showModal()
    measure()
    ctl('return').focus({preventScroll:true})
  }
  function hide(){
    if(!shell.open||closing)return
    points.clear()
    entering=false
    function close(){
      motion=null;closing=false
      shell.close()
      if(pic!==image){frame.replaceChildren(image);pic=image}
      image.removeAttribute('src')
      document.querySelector('[data-key="portrait"],[data-key="allyZoom"]')?.focus({preventScroll:true})
    }
    closing=true
    if(motion){
      motion.path.onfinish=close
      for(const animation of motion.animations)animation.reverse()
    }else travel(true,close)
  }
  function exit(){
    if(closing)return
    if(history.state?.artPage){history.back();return}
    view.portrait=false;hide();reflect()
  }
  shell.addEventListener('cancel',event=>{event.preventDefault();exit()})
  shell.addEventListener('click',event=>{
    const tool=event.target.closest('button')?.dataset.tool
    if(tool==='return'||event.target===shell)exit()
    if(tool==='more')zoom(scale*1.5)
    if(tool==='less')zoom(scale/1.5)
  })
  shell.addEventListener('keydown',event=>{
    if(event.ctrlKey||event.metaKey||event.altKey)return
    switch(event.key){
      case '+':case '=':zoom(scale*1.5);break
      case '-':zoom(scale/1.5);break
      case '0':zoom(1);break
      case 'ArrowLeft':x+=60;break
      case 'ArrowRight':x-=60;break
      case 'ArrowUp':y+=60;break
      case 'ArrowDown':y-=60;break
      default:return
    }
    event.preventDefault();paint()
  })
  const local=e=>({x:e.clientX-box.left-box.width/2,y:e.clientY-box.top-box.height/2})
  frame.addEventListener('wheel',e=>{
    e.preventDefault()
    if(!box)return
    const at=local(e)
    zoom(scale*Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),180)*.0025),at.x,at.y)
  },{passive:false})
  function center(){
    const [a,b]=points.values()
    return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)}:{...a,d:0}
  }
  frame.addEventListener('pointerdown',e=>{
    if(e.button!==0||!box||points.size===2||closing)return
    finishMotion()
    frame.setPointerCapture(e.pointerId)
    points.set(e.pointerId,local(e))
    moved=points.size>1
    if(moved)lastTap=null
  })
  frame.addEventListener('pointermove',e=>{
    if(!points.has(e.pointerId))return
    const a=center()
    points.set(e.pointerId,local(e))
    const b=center()
    if(a.d&&b.d)zoom(scale*b.d/a.d,a.x,a.y)
    x+=b.x-a.x;y+=b.y-a.y
    moved ||= Math.hypot(b.x-a.x,b.y-a.y)>1
    paint()
  })
  frame.addEventListener('pointerup',e=>{
    if(!points.delete(e.pointerId)||moved)return
    const at=local(e)
    if(lastTap&&e.timeStamp-lastTap.t<340&&Math.hypot(at.x-lastTap.x,at.y-lastTap.y)<30){
      zoom(scale>1?1:2.5,at.x,at.y);lastTap=null
    }else lastTap={...at,t:e.timeStamp}
  })
  frame.addEventListener('lostpointercapture',e=>points.delete(e.pointerId))
  new ResizeObserver(measure).observe(frame)
  image.addEventListener('load',measure)
  return {show,hide,active:()=>shell.open,open(){
    view.portrait=true
    const url=new URL(location.href), params=new URLSearchParams(url.hash.slice(1))
    params.set('portrait','1');url.hash=params.toString()
    try{history.pushState({artPage:true},'',url)}catch{}
    show(valley.cast(view.scene,view.local).find(p=>p.id===view.person))
  }}
})()
;
const collections = {
  主角:p=>p.id==='su', 在场:p=>!!p.present, 道侣:p=>p.partner,
  关注:p=>!!p.star, 众生录:p=>p.id!=='su'
}
const sheets = ['详情','修行','技艺','装备','行囊','随行']
const npcSheets = [...sheets,'背景']
const sheetsFor = id=>id==='su'?sheets:npcSheets
function adjacentSheet(dir){
  const tabs=sheetsFor(view.person)
  return tabs[(tabs.indexOf(view.tab)+(dir==='prev'?-1:1)+tabs.length)%tabs.length]
}
const recentKey='山河人物志/最近查看/'+port.scope
let recent=[]
try {
  const ids=JSON.parse(localStorage.getItem(recentKey))
  if(Array.isArray(ids))recent=ids.filter(id=>typeof id==='string'&&id!=='su').slice(0,4)
} catch { /* 本地文件可在禁用存储时打开。 */ }
function remember(id){
  if(id==='su')return
  recent=[id,...recent.filter(x=>x!==id)].slice(0,4)
  try { localStorage.setItem(recentKey,JSON.stringify(recent)) } catch {}
}
const rosterSize=8
const groupIcon=k=>k==='关注'?'star':k
function personNav(list,p,group){
  const hero=list[0]
  return '<nav aria-label="选择人物" class="personNav">'+Object.keys(collections).map(k=>{
    const current=(view.roster||view.group)===k,main=k==='主角'
    if(current&&!main&&!view.roster){
      const label=k+' · '+p.name+'，'+(group.indexOf(p)+1)+' / '+group.length+'，展开名册'
      return button('group:'+k,ink+icon(groupIcon(k))+'<span>'+p.name+'</span>'+icon('down'),
        isOn(true)+expanded(false)+' title="'+label+'" aria-label="'+label+'"','activeNpc')
    }
    const count=list.filter(collections[k]).length
    const hint=main?hero.name+' · 主角':k+'，'+count+' 人'
    const label=main?'<span>'+hero.name+'</span>':icon(groupIcon(k))+'<span>'+k+'</span><small>'+count+'</small>'
    return button('group:'+k,(current?ink:'')+label,
      isOn(current)+(main?'':expanded(view.roster===k))+' title="'+hint+'" aria-label="'+hint+'"',
      main&&hero.rawName.length>3?'longName':'')
  }).join('')+'</nav>'
}
function matches(list,group=view.roster,query=view.q){
  const q=esc(query.trim())
  return list.filter(p=>collections[group](p)&&(!q||[p.name,p.title,p.rank,p.race,p.relation,p.status,p.importance].some(s=>s?.includes(q))))
}
function readingGroup(list){
  const found=matches(list,view.group,view.within)
  if(found.some(p=>p.id===view.person))return found
  // 校录修改了称呼或身份后，原筛选词可能不再适用。
  view.within=''
  return list.filter(collections[view.group])
}
function favor(p){
  return p.favor==null?'':'<span class="favor" title="好感度 '+p.favor+'">'+icon('道侣')+'<span class="assist">好感度</span>'+p.favor+'</span>'
}
function personEntry(p,large,solo){
  const face=publicFace(p)
  const picture=large&&!face?.crop?imageTag(face||valley.shadow(p),'','rosterArt'+(face?'':' shade')):avatar(p)
  const badge=p.star?'<i class="watchMark" title="已关注">'+icon('star')+'<span class="assist">已关注</span></i>':''
  const title=p.titles[0]||p.race||''
  const shortTitle=large&&!solo?title.replace(/\s*·\s*/g,'·'):title
  const line='<span class="personName"><b>'+p.name+'</b>'+badge+favor(p)+'</span>'
  const rank='<span class="personRank">'+(p.present?'<i>在场</i>':'')+
    [p.relation,p.rank].filter(Boolean).map(x=>'<span>'+x+'</span>').join('')+'</span>'
  const note=solo?'<span class="personStory">'+(p.story||p.publicFacts.共同经历||p.appearance||p.clothes||'')+'</span><span class="enterProfile">查看人物'+icon('right')+'</span>':''
  return button('choose:'+p.id,'<span class="rosterFace">'+picture+'</span><span class="personText">'+
    line+rank+'<span class="personTitle">'+shortTitle+'</span>'+note+'</span>',isOn(view.person===p.id)+' title="'+[p.name,title].filter(Boolean).join(' · ')+'"','personEntry')
}
function rosterResults(list) {
  const found=matches(list),total=Math.ceil(found.length/rosterSize)
  const page=view.page=Math.max(1,Math.min(total,view.page))
  const prev=smallButton('page:prev','prev','上一页',page===1?'disabled':'')
  const next=smallButton('page:next','right','下一页',page===total?'disabled':'')
  const jump=total>5?'<input type="number" id="rosterJump" name="rosterJump" autocomplete="off" min="1" max="'+total+'" value="'+page+'" aria-label="跳至人物页" inputmode="numeric">':page
  const seen=recent.map(id=>found.find(x=>x.id===id)).filter(Boolean)
  const recentLine=seen.length&&view.roster==='众生录'&&!view.q?
    '<div class="recent"><span>最近查看</span>'+seen.map(p=>button('choose:'+p.id,p.name,'title="'+[p.name,p.title].filter(Boolean).join(' · ')+'"')).join('')+'</div>':''
  const large=found.length<=3&&!view.q
  const rows=found.slice((page-1)*rosterSize,page*rosterSize)
  return '<div class="rosterMeta"><span>'+found.length+' 人</span>'+
    (total>1?prev+'<span>'+jump+' / '+total+'</span>'+next:'')+'</div>'+
    (found.length?'<div class="rosterGrid'+(large?' paintings':'')+'" data-count="'+found.length+'">'+
      rows.map(p=>personEntry(p,large,large&&found.length===1)).join('')+'</div>':
      '<p class="empty">'+(view.q?'没有找到相符的人物。':view.roster==='关注'?'还没有关注的人物，可在人物页点亮星标。':'暂无'+view.roster+'人物。')+'</p>')+recentLine
}
function roster(list){
  return '<section class="directory" aria-label="'+view.roster+'名单"><div class="rosterBar"><h3>'+view.roster+'</h3>'+
    '<label class="search">'+icon('search')+'<input type="search" name="name" maxlength="80" autocomplete="off" aria-label="查找人物" placeholder="称呼、门派、境界…" value="'+esc(view.q)+'"></label>'+
    smallButton('closeRoster','close','收起名单')+'</div><div id="results">'+rosterResults(list)+'</div></section>'
}
function sheetNav(){
  return '<nav class="sheetNav" aria-label="人物资料">'+sheetsFor(view.person).map(k=>
    button('sheet:'+k,icon(k==='行囊'?'囊':k)+k,isOn(view.tab===k&&!view.roster))
  ).join('')+'</nav>'
}

const attributes=['悟性','根骨','气感','机敏','神魂']
// 人物卡两面共享同一片画幅。翻面时保留原节点，大图由独立按钮打开。
function characterCard(p){
  const f=publicFace(p),turned=view.note==='history'
  const looks=[p.appearance,p.clothes].filter(Boolean)
  const role=p.id==='su'?'身世':looks.length?'形貌与衣着':'人物见闻'
  const art=f?.crop?'<span class="paintingWindow" style="'+cropStyle(f.crop.card)+'">'+imageTag(f,p.rawName+'近像','painting custom')+'</span>':
    f?imageTag(f,p.rawName+'近像','painting'):imageTag(valley.shadow(p),p.rawName+'剪影','painting shadowArt')
  const mark=p.race?'<span class="seal">'+p.race+'</span>':''
  const rank=p.rank?icon('level')+p.rank:''
  const [primary,...others]=p.titles
  const count=others.length?'<i aria-label="另有 '+others.length+' 项身份">+'+others.length+'</i>':''
  const byline=primary?'<span class="byline"><span>'+primary.replace(/\s*·\s*/g,'<em>·</em>')+'</span>'+count+'</span>':''
  const roles=others.length||primary?.length>12?'<div class="identities"><h4>身份</h4><ul>'+
    p.titles.map(t=>'<li>'+t+'</li>').join('')+'</ul></div>':''
  const flip='aria-label="翻看'+p.name+'的'+role+'" aria-description="'+[p.race,p.rank,p.title].filter(Boolean).join('，')+'" title="翻看'+role+(roles?'与身份':'')+'"'
  const front=button('history',art+
    '<span class="inscription"><span class="nameRow'+(p.rawName.length>5?' longLabel':'')+'"><b>'+p.name+'</b>'+mark+'<span class="rank">'+rank+'</span></span>'+
    byline+'</span>',flip,'likeness')
  const tools=(f?smallButton('portrait','zoom','放大查看'+p.name+'立绘','aria-haspopup="dialog"'):'')+
    (historical()?'':smallButton('editArt','pencil','更换'+p.name+'立绘','aria-haspopup="dialog"'))
  const story=looks.length?looks.map(s=>'<p>'+s+'</p>').join(''):'<p>'+(p.story||p.title||'目前只知其称呼。')+'</p>'
  const back='<header><h3>'+button('front',role,'aria-label="翻回'+p.name+'的正面"')+'</h3></header>'+
    '<div class="backText" tabindex="0" role="region" aria-label="'+p.name+'的'+role+'">'+
    (p.id!=='su'&&p.rawName.length>5?'<h4>'+p.name+'</h4>':'')+story+roles+(p.secret?'<div class="secret">'+secretContent(p)+'</div>':'')+'</div>'
  return '<div class="portraitCard"><div class="turning'+(turned?' turned':'')+'">'+
    '<div class="faceFront" '+(turned?'inert':'')+'>'+front+'<div class="artTools">'+tools+'</div></div>'+
    '<section class="faceBack" '+(turned?'':'inert')+'>'+back+'</section></div></div>'
}
function secretContent(p){
  const show=view.secret&&p?.secret
  return '<span>人物秘闻</span>'+button('secret',show?'重新遮墨':ink+'揭墨查看',expanded(!!show))+
    (show?'<p>'+p.secret+'</p>':'')
}
function flipCard(back,showRoles=false){
  const card=book.querySelector('.portraitCard .turning,.allyPortrait .turning,.gearCard .turning')
  if(!card)return
  view.note=back?'history':''
  view.secret=false
  const secret=card.querySelector('.secret')
  if(secret)secret.innerHTML=secretContent()
  turnFace(card,back,back?'front':'history',showRoles)
}
function flipBody(back){
  const card=book.querySelector('.bodyCard .turning')
  if(!card)return
  view.bodyBack=back
  turnFace(card,back,back?'bodyFront':'bodyBack')
}
function turnFace(card,back,focusKey,showRoles=false){
  const copy=card.querySelector('.backText')
  const roles=copy.querySelector('.identities')
  copy.scrollTop=showRoles&&roles?roles.offsetTop-copy.offsetTop:0
  card.classList.toggle('turned',back)
  card.querySelector('.faceFront').inert=back
  card.querySelector('.faceBack').inert=!back
  card.querySelector('[data-key="'+focusKey+'"]').focus({preventScroll:true})
  reflect()
}
// 本入口只读当前楼层投影。未携带也可查看白羽，不向行囊或状态条补一条记录。
function relicIcon(relic,size){
  const def=relic?{kind:'天地灵宝',name:relic.name}:{kind:'开局选项',name:'不携带'}
  return RemakeIcons.icon(def,{size})
}
function relicStatus(r){
  if(!r)return '未携带'
  if(r.id==='gu')return r.bound?'已结契':'未结契'
  if(r.id==='field')return r.paused?'战时暂停':'战外生效'
  return '常驻'
}
function relicEntry(p){
  const r=p.relic,hint=r?r.name+' · '+relicStatus(r):relicStatus(r)
  return button('inspect:天地灵宝',relicIcon(r,34)+'天地灵宝'+icon('right'),
    'aria-haspopup="dialog" aria-controls="inspect" title="'+hint+'" aria-label="天地灵宝，'+hint+'，查看详情"','relicEntry')
}
function showRelic(dialog,p){
  if(p.id!=='su')return
  const r=p.relic,id=r?.id||'none'
  const detail={
    gu:['本世尚可施蛊一次。','点名在场且在世的一人施蛊，无视境界，必定结契。受蛊人永久听从你的明确命令，仍保有自己的性格和意识。'],
    bound:['本世已用尽，不能再次施蛊。','受蛊人永久听从你的明确命令，仍保有自己的性格和意识。结契后无法改换受蛊人。'],
    furnace:['新制与配方复刻时自动生效。','新制与复刻必成。正常降品后再升一品，最高天品。词条预算增加五成，消耗品产量翻倍。可与普通器具叠加，素材加工与改铸除外。'],
    ring:['隐匿判定必定成功。','战外可在行动中直接描述隐身。旁人仍能看见行动的后果。交战时无法借此隐身或脱离战斗。'],
    field:[r?.paused?'战后自动恢复。':'仅影响战外剧情，交战时暂停。','附近能交流的智慧生物会自然接纳你的干涉，好感与关系数值不变。动物、妖兽和怪物不受影响。'],
    none:['本世未选择天地灵宝。','只携所学与行囊，凭自身入道。']
  }
  const [headline,effect]=detail[r?.bound?'bound':id]
  const note=r?'灵宝随身，不占装备栏，无法穿脱、转交或关闭。':'天地灵宝只在开局时选择。'
  const {portrait,wide}=port.relicArt(id)
  dialog.dataset.mode='天地灵宝'
  dialog.innerHTML='<header><h2 id="panelTitle">天地灵宝</h2>'+smallButton('dismiss','close','关闭详情')+'</header>'+
    '<div class="relicContents" role="region" aria-label="灵宝图文" tabindex="0" data-relic="'+id+'">'+
      '<figure class="relicPlate"><picture>'+(wide?'<source media="(max-width:640px)" width="1672" height="941">':'')+
      '<img width="1122" height="1402" alt="'+(r?r.name+'立绘':'云山间的白羽')+'"></picture></figure>'+
      '<section class="relicText"><div class="relicHeading"><h3>'+(r?.name||'无灵宝')+'</h3>'+
      '<span class="relicStatus'+(r?.bound||r?.paused?' stopped':'')+'">'+relicStatus(r)+'</span></div>'+
      '<p class="relicHeadline">'+headline+'</p><div class="relicDivider" aria-hidden="true"><i></i></div>'+
      '<h4>'+(r?.idea||'自行问道')+'</h4><p class="relicEffect">'+effect+'</p><p class="relicNote">'+note+'</p></section></div>'
  const plate=dialog.querySelector('.relicPlate'),img=plate.querySelector('img')
  // 无开局图包时会收到 1×1 占位图，仍保留共用图鉴和完整文字。
  function fallback(){plate.innerHTML=relicIcon(r,112)}
  img.onerror=fallback
  img.onload=()=>{if(img.naturalWidth<=1)fallback()}
  if(wide)plate.querySelector('source').srcset=wide
  img.src=portrait
  dialog.showModal()
}
function details(p,list){
  const npc=p.id!=='su'
  if(npc&&!p.meters){
    const facts=[['外貌',p.appearance],['着装',p.clothes]].filter(([,v])=>v)
    const roots=p.root||p.body||p.stats?foundations(p):
      '<div class="npcNotes" role="region" aria-label="已知资料" tabindex="0"><dl>'+
      '<div><dt>根基</dt><dd class="unseen">灵根、体质尚不详</dd></div>'+factRows(facts)+'</dl></div>'
    const footer=p.status||p.conditions?.length||p.age?'<div class="footnote">'+(p.age?ring('寿元',...p.age):'')+statusLine(p)+'</div>':''
    return '<article class="characterSheet npcSheet sparse" aria-label="'+p.name+'人物概览">'+characterCard(p)+
      '<div class="npcIntro">'+bondLine(p,list)+'</div>'+roots+footer+'</article>'
  }
  const footer=npc?bondLine(p,list,statusLine(p)):statusLine(p)+relicEntry(p)
  return '<article class="characterSheet'+(npc?' npcSheet':'')+'" aria-label="'+p.name+'人物概览">'+
    characterCard(p)+vitalPanel(p)+foundations(p)+'<div class="footnote">'+footer+'</div></article>'
}
function bondLine(p,list,status=''){
  const level=p.importance+(p.locked?icon('lock')+'<span class="assist">已锁定</span>':'')
  const badge=historical()||!npcSample.orders(p,list).length?'<b class="importance" data-level="'+p.importance+'">'+level+'</b>':
    button('inspect:人物重要性',level+icon('down'),'data-level="'+p.importance+'" aria-haspopup="dialog" title="调整人物重要性"','importance')
  return '<div class="bond">'+badge+
    (p.relation?'<span class="relation" title="'+p.relation+'">'+p.relation+'</span>':'')+favor(p)+
    (status||'<span class="whereabouts'+(p.present?' here':'')+'">'+icon('pin')+(p.present?'在场':'不在场')+'</span>')+watchMark(p)+'</div>'
}
function factRows(rows){
  return rows.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')
}
function background(p,list){
  const rows=Object.entries(p.publicFacts)
  if(p.story)rows.unshift(['所见',p.story])
  if(!rows.length){
    if(p.appearance)rows.push(['外貌',p.appearance])
    if(p.clothes)rows.push(['着装',p.clothes])
  }
  if(p.relation?.length>4)rows.unshift(['关系',p.relation])
  if(!rows.length&&p.title)rows.push(['身份',p.title])
  const record=rows.length?'<dl>'+factRows(rows)+'</dl>':
    '<p class="empty">目前只知其称呼。</p>'
  return '<article class="characterSheet npcSheet biography" aria-label="'+p.name+'的背景">'+characterCard(p)+
    '<div class="npcIntro">'+bondLine(p,list)+'</div><div class="npcNotes" role="region" tabindex="0" aria-label="已知档案">'+record+'</div></article>'
}
function watchMark(p){
  const reason=historical()?'本楼只读':''
  const label=reason||(p.star?'取消特别关注':'特别关注')+p.name
  return button('watch',icon('star'),isOn(!!p.star)+(reason?' disabled':'')+
    ' title="'+label+'" aria-label="'+label+'"','watch')
}
function knownInfo(p,mode){
  if(mode==='人物重要性'&&!historical()){
    const choices=npcSample.orders(p,valley.cast(view.scene,view.local))
    if(!choices.length)return ''
    return '<div class="inset gradeOrders"><h3>'+p.importance+' · '+(p.locked?'已锁定':'未锁定')+'</h3>'+
      '<p>调级后保留已知档案。锁定只阻止自动升级。</p><div>'+
      choices.map(([label],i)=>button('grade:'+i,label)).join('')+'</div></div>'
  }
  return ''
}
// 一个格位对应一件物品或一门功法。复用开局页的品色和纹印。
function stamp(key,grade=''){
  return `<i class="token" aria-hidden="true" data-grade="${grade}">${rimArt}${stamps[key]||icon(key)}</i>`
}
function caption(p,heading,extra=''){
  return `<header class="kitTitle"><h2>${p.name}</h2><span>${heading}</span>${extra}</header>`
}
function choiceBar(keys,value,prefix,label){
  return `<nav class="choices" aria-label="${label}">${keys.map(k=>button(prefix+':'+k,k,isOn(value===k))).join('')}</nav>`
}
function itemInfo(picture,title,summary,desc,extra=''){
  return `<section class="itemInfo" aria-live="polite">
    <div class="itemTitle">${picture}<div><h3>${title}</h3><small>${summary}</small></div></div>
    ${extra}<p>${desc}</p></section>`
}
function emptyKit(p,title,msg){
  return caption(p,title)+'<div class="noKit">'+icon(title==='行囊'?'囊':title)+'<p>'+msg+'</p></div>'
}
function goodsArt([type,name,,,summary,studyData,art]){
  const rank=studyData?.grade??summary?.match(/([凡黄玄地天])品/)?.[1]
  const kind=studyData?.kind==='丹方'?'配方':type==='典籍'?'典籍':type==='装备'?'装备':'物品'
  return RemakeIcons.icon(art,{kind,type:type==='装备'?art.位置:type,name,rank})
}
function pageArrow(dir){
  const left=dir==='prev'
  const next=adjacentSheet(dir)
  return smallButton('flip:'+dir,left?'prev':'right',(left?'上一页':'下一页')+'，'+next)
}
function character(list) {
  const p=list.find(x=>x.id===view.person)??list[0]
  const npc=p.id!=='su',group=npc&&!view.roster?readingGroup(list):null
  const nav=personNav(list,p,group)
  if(view.roster)return nav+'<div class="stage rosterStage">'+roster(list)+'</div>'
  const content={详情:()=>details(p,list),修行:study.page,技艺:study.crafts,装备:outfit.page,行囊:pack.page,随行:escort.page,背景:()=>background(p,list)}[view.tab]
  const body=`<section class="leaf" aria-label="${p.name} · ${view.tab}" data-tab="${view.tab}">${content(p)}</section>`
  const arrows=npc&&group.length>1?smallButton('flip:prev','prev','上一位人物')+smallButton('flip:next','right','下一位人物'):
    pageArrow('prev')+pageArrow('next')
  return nav+'<div class="stage">'+body+arrows+'</div>'+sheetNav()
}
;
// 与 prototype/combat/rules.mjs 的层级及 growth/scales.mjs 的无加成技艺换算一致。
const study=(()=>{
  const realms=['凡人','炼气','筑基','金丹','元婴','化神','炼虚','合体','大乘']
  const stages=['凡人',...realms.slice(1).flatMap(r=>['前期','中期','后期'].map(s=>r+s))]
  function progress(rank){
    const i=stages.indexOf(rank)
    if(i<0)return {}
    const level=i===0?0:1+Math.floor((i-1)/3)+(i-1)%3/5
    return {level,scale:Math.round(10**level)}
  }
  const score=(scale,value)=>Math.round(5*Math.log10(scale+value/5))
  const slots=['心法','身法','护体']
  const section=(txt,aside='')=>'<h3 class="studyRule">'+txt+'<i></i><small>'+aside+'</small></h3>'
  function frontispiece(name,type,rank,landscape,picture){
    return '<header class="frontispiece" data-art="'+landscape+'"><h3>'+picture+name+
      '</h3><span class="folioMeta">'+type+'<i></i>'+rank+'</span></header>'
  }
  // 槽位及主动类型取自战斗准备与功法定义。阵法仅加入结阵候选，不能当作常驻增益。
  const kinds=[...slots,...artCatalog.active,'阵法']
  const landscape=k=>({心法:'moon',身法:'wind',护体:'waterfall',神识:'moon',御物:'wind',幻术:'moon',辅助:'waterfall'})[k]||'maple'
  function rankLock(p,a){
    const level=progress(p.rank).level
    if(level==null)return '境界未明'
    return level<realms.indexOf(a.大境界)?'需达到'+a.大境界:''
  }
  const isRunning=(p,a)=>!rankLock(p,a)&&(slots.includes(a.类型)?p.运转功法[a.类型]===a.id:!p.停用功法.includes(a.id))
  function lockReason(p,a){
    if(historical())return '本楼记录只读'
    if(model.battle)return '交锋中，战后可调整'
    if(p.id!=='su'||!a)return '仅查看已见功法'
    return rankLock(p,a)
  }
  function change(index){
    if(view.person!=='su'||view.tab!=='修行'||historical())return ''
    const p=structuredClone(register.current('su').data),a=p.moves[index]?.[4]
    if(!a||lockReason(p,a))return ''
    persist('su',{type:'move',id:a.id,enabled:!isRunning(p,a)})
    return ''
  }
  function fee(a){
    if(a.类型==='阵法')return '每轮灵气 '+num(a.维持费)
    if(!a.消耗)return '无消耗'
    const [resource,n]=a.消耗.split(/[:：]\s*/)
    return resource+' '+num(+n)
  }
  function control(p,index,a){
    if(p.id!=='su')return p.moves[index][3]==='运转中'?'<small class="artLock">运转中</small>':''
    if(!a)return ''
    const on=isRunning(p,a),passive=slots.includes(a.类型)
    const lock=lockReason(p,a)
    const idle=p.运转功法[a.类型]?'换用':'运转'
    const label=passive?(on?'停运':idle):(on?'停用':'启用')
    const attrs='aria-label="'+(passive?label:a.类型==='阵法'?'自动结阵 · ':'战斗选招 · ')+a.名称+'" title="'+(lock||label+a.名称)+'"'
    if(lock)return '<small class="artLock">'+(historical()?(on?(passive?'运转中':'已启用'):'未启用'):lock)+'</small>'
    if(passive)return button('toggleMove:'+index,on?'<span>运转中</span><span>停运</span>':idle,attrs+isOn(on),'equipArt')
    return button('toggleMove:'+index,'<i></i><span>'+(on?'已开':'已关')+'</span>',attrs+' role="switch" aria-checked="'+on+'"','artSwitch')
  }
  function row(p,i,all){
    const [k,name,,,a]=p.moves[i]
    const badge=RemakeIcons.icon(a,{kind:'功法',type:k,name})
    const basic=a&&Object.entries(a.基础数值||{}).find(([,n])=>n>0)
    const stat=slots.includes(k)&&basic?basic[0]+' '+num(basic[1]):a?fee(a):''
    const meta=a?'<small><em data-quality="'+a.品质+'">'+a.品质+'品</em><span class="moveRealm">'+a.大境界+'</span>'+(a.五行?'<span>'+a.五行+'</span>':'')+'<i></i>'+stat+'</small>':'<small>已见 · '+k+'</small>'
    const entry=button('move:'+i,badge+'<span><b>'+name+(all?'<em class="artCategory">'+k+'</em>':'')+'</b>'+meta+'</span>',
      'aria-haspopup="dialog" title="查看'+name+'详情"','artLink')
    return '<div class="moveRow" data-index="'+i+'">'+entry+control(p,i,a)+'</div>'
  }
  function page(p){
    if(!p.moves?.length)return '<div class="noKit">'+icon('修行')+'<p>尚未见过此人施展功法。</p></div>'
    const mine=p.id==='su',k=view.kind||(mine?p.moves[view.move]?.[0]||p.moves[0][0]:'')
    const groups=kinds.map(type=>{
      const n=p.moves.filter(m=>m[0]===type).length
      const art=RemakeIcons.icon(null,{kind:'功法',type,empty:!n&&slots.includes(type)})
      return button('kind:'+type,'<span class="kindSeal">'+art+'<small>'+n+'</small></span><span>'+type+'</span>',
        isOn(type===k)+' aria-label="'+type+'，'+n+' 门"'+(!n?' disabled':''),'artKind')
    }).join('')
    const list=p.moves.map((m,i)=>!k||m[0]===k?row(p,i,!k):'').join('')
    const plan=mine?button('inspect:战斗配置','<span>'+icon('战况')+'</span><b>战斗配置</b>',
      'aria-haspopup="dialog" title="战斗配置总览"','artPlan'):
      button('allMoves','<span>'+icon('分全部')+'</span><b>全部</b>',isOn(!k)+' aria-label="全部功法，'+p.moves.length+' 门"','artPlan')
    return '<div class="artBook"><nav class="artKinds" aria-label="功法种类">'+groups+plan+'</nav>'+
      '<section class="artRows" aria-label="'+(k||'全部')+'功法">'+list+'</section></div>'
  }
  function mount(){
    const el=document.querySelector('.artRows')
    if(!el)return
    const item=el.querySelector('[data-index="'+view.move+'"]')
    if(item&&item.offsetTop+item.offsetHeight>el.clientHeight)el.scrollTop=item.offsetTop
  }

  function plan(p){
    const ready=p.moves.map(m=>m[4]).filter(a=>a&&isRunning(p,a))
    const ofKind=k=>ready.filter(a=>a.类型===k)
    const emblem=a=>RemakeIcons.icon(a,{kind:'功法'})
    const active=ready.filter(a=>artCatalog.active.includes(a.类型)),arrays=ofKind('阵法')
    const running=slots.map(k=>{
      const a=ofKind(k)[0]
      return '<div><dt>'+k+'</dt><dd>'+(a?emblem(a)+'<b>'+a.名称+'</b>':
        RemakeIcons.icon(null,{kind:'功法',type:k,empty:true})+'<small>未运转</small>')+'</dd></div>'
    }).join('')
    const names=arts=>arts.map(a=>'<li>'+emblem(a)+'<span>'+a.名称+'</span></li>').join('')
    const groups=artCatalog.active.map(k=>{
      const arts=ofKind(k)
      return arts.length?'<div><dt>'+k+'</dt><dd><ul>'+names(arts)+'</ul></dd></div>':''
    }).join('')
    const title='<div class="planSky"><div class="battleSeal">'+icon('战况')+'</div><div><h3>战斗配置</h3>'+
      '<span>'+esc(p.name)+'</span></div></div>'
    return title+'<div class="artPlanBody" tabindex="0" role="region" aria-label="战斗配置总览">'+
      section('运转功法',slots.filter(k=>ofKind(k).length).length+' / '+slots.length)+
      '<dl class="planSlots">'+running+'</dl>'+section('主动招式',active.length+' 门')+
      (groups?'<dl class="planMoves">'+groups+'</dl>':'<p>未启用主动招式</p>')+
      section('结阵候选',arrays.length+' 门')+
      (arrays.length?'<ul class="planArrays">'+names(arrays)+'</ul>':'<p>暂无候选阵法</p>')+
      '<p class="planNote">配置保存在当前候选。托管选招还受装备、消耗和战况限制，阵法需另行注灵。</p></div>'
  }

  // 与自定义开局 treasures.mjs 的图鉴采用同一套品色、星轨和五行纹印。
  const stars='<svg viewBox="0 0 170 148" class="starTracks" aria-hidden="true" fill="none" stroke="currentColor">'+
    '<circle cx="85" cy="74" r="68" stroke-dasharray="1 5"/><circle cx="85" cy="74" r="65" stroke-width=".55"/>'+
    '<ellipse cx="85" cy="74" rx="89" ry="32" transform="rotate(-32 85 74)" stroke-width=".7"/>'+
    '<path fill="currentColor" stroke="none" d="M18 92Q19 100 27 101 19 102 18 110 17 102 9 101 17 100 18 92M142 20Q143 29 152 30 143 31 142 40 141 31 132 30 141 29 142 20M128 122l3 4-3 4-3-4Z"/></svg>'
  function detail(p,skill){
    const [k,name,description,,a]=skill?[skill.类型,skill.名称,skill.描述,null,skill]:p.moves[view.move]
    const passive=slots.includes(k),formation=k==='阵法'
    const meta=a?'<b>'+a.品质+'品</b>'+a.大境界:'已见'
    const crest='<div class="folioCrest" data-rank="'+(a?.品质||'')+'">'+
      '<div class="grandSeal" aria-hidden="true">'+stars+RemakeIcons.icon(a,{kind:'功法',type:k,name})+'</div>'+
      '<div class="artTitle"><div>'+meta+'</div><h3>'+esc(name)+'</h3><span>'+k+
      (a?.五行?elementBadge(a.五行):'')+'</span></div></div>'
    const text='<div class="artText">'+description.split(/\n+/).map(t=>'<p>'+esc(t)+'</p>').join('')+'</div>'
    const scroll=body=>'<div class="artScroll" tabindex="0" role="region" aria-label="'+name+'详情">'+body+'</div>'
    if(!a)return crest+scroll(text)
    const values=Object.entries(a.基础数值||{}).filter(([,v])=>v>0)
    if(formation)values.push(['每轮灵气',a.维持费])
    else if(!passive){
      const [resource,n]=a.消耗?.split(/[:：]\s*/)||['消耗',0]
      values.push([resource+'消耗',Number(n)])
    }
    const stats='<dl class="artStats">'+values.map(([label,n])=>'<div><dt>'+label+'</dt><dd>'+num(n)+'</dd></div>').join('')+'</dl>'
    const effectTitle=passive?'运转效果':formation?'阵法效果':'施展效果'
    const effects=a.词条.length?section(effectTitle)+'<ul class="artEffects">'+a.词条.map(s=>'<li>'+esc(s).replace(/([+−-]?\d+(?:,\d{3})*(?:\.\d+)?%?)/g,'<strong>$1</strong>')+'</li>').join('')+'</ul>':''
    const condition=a.需外部提供?.length?'<p class="artNeed">联动所需　'+a.需外部提供.join('、')+'</p>':''
    if(skill||view.tab==='行囊'||p.id!=='su')return crest+scroll(stats+effects+condition+text)
    const on=isRunning(p,a),old=p.moves.find(m=>m[4].id===p.运转功法[k])
    const lock=lockReason(p,a)
    const label=passive?(on?'停运':old?'换用此法':'运转此法'):formation?(on?'移出候选':'加入候选'):(on?'战斗停用':'战斗启用')
    const hint=passive?(on?'正在运转':old?'将替换「'+old[1]+'」':k+'位空置'):formation?(on?'已列入结阵候选':'未列入结阵候选'):(on?'战斗中可自动选用':'战斗中不自动选用')
    const footer='<footer><span'+(on?' class="lit"':'')+'>'+(lock||hint)+'</span>'+(lock?'':button('toggleMove:'+view.move,label,'','apply'))+'</footer>'
    return crest+scroll(stats+effects+condition+text)+footer
  }

  // 四个参考档等距，档内按实际熟练度插值。封顶仅用于图形，不影响判定、研读或存档。
  const grades=['基础','兼修','专精','大师'],marks=[5,15,40,80]
  const compact=new Intl.NumberFormat('zh-CN',{notation:'compact',maximumSignificantDigits:3})
  function proficiency(value,scale){
    if(!scale)return {distance:0,tier:'',above:false}
    let from=0
    for(let i=0;i<marks.length;i++){
      const to=marks[i]*scale
      if(value<to)return {distance:(i+(value-from)/(to-from))/4,tier:grades[i-1]||(value?'初学':'未习'),above:false}
      from=to
    }
    return {distance:1,tier:'大师',above:value>from}
  }
  const spark='M0-8 Q1-1 8 0 Q1 1 0 8 Q-1 1-8 0 Q-1-1 0-8Z'
  function skillWheel(group,items,scale,selected){
    const keys=Object.keys(items)
    const data=keys.map(k=>proficiency(items[k],scale))
    const point=(i,r)=>{
      const a=i*Math.PI/3
      return [Math.round(120+Math.sin(a)*r),Math.round(120-Math.cos(a)*r)]
    }
    const outline=f=>keys.map((_,i)=>point(i,74*f(i)).join(',')).join(' ')
    const web=[1,.75,.5,.25].map(r=>'<polygon points="'+outline(()=>r)+'"/>').join('')
    const rays=keys.map((k,i)=>'<path d="M120 120L'+point(i,74)+'"'+(k===selected?' class="chosen"':'')+'/>').join('')
    const dots=keys.map((k,i)=>{
      const d=data[i]
      if(!items[k]||!scale)return ''
      const shape=d.above?'<path class="masterStar" d="'+spark+'"/>':'<circle r="3.5"/>'
      return '<g transform="translate('+point(i,d.distance*74)+')">'+
        (k===selected?'<circle class="selectedDot" r="7"/>':'')+shape+'</g>'
    }).join('')
    const areas=keys.map((k,i)=>'<path data-craft="'+k+'" d="M120 120L'+point(i-.5,91)+'L'+point(i+.5,91)+'Z">'+
      '<title>'+k+' · 熟练度 '+num(items[k])+'</title></path>').join('')
    const labels=keys.map((k,i)=>{
      const name=k+'，熟练度 '+num(items[k])+(data[i].above?'，超过同阶大师':'')
      return button('craft:'+k,'<span>'+k+'</span><b>'+compact.format(items[k])+'</b>',
        isOn(k===selected)+' aria-label="'+name+'" title="'+name+'"','axisLabel')
    }).join('')
    return '<section class="wheelGroup" data-group="'+group+'" data-current="'+keys.includes(selected)+'">'+
      '<h3>'+group+'</h3><div class="skillWheel" role="group" aria-label="'+group+'技艺">'+
      '<svg aria-hidden="true" viewBox="0 0 240 240">'+
      '<g class="wheelWeb"><circle cx="120" cy="120" r="79"/>'+web+rays+'</g>'+
      '<polygon class="wheelFill" points="'+outline(i=>data[i].distance)+'"/>'+
      '<g class="wheelDots">'+dots+'</g><g class="wheelHit">'+areas+'</g></svg>'+labels+'</div></section>'
  }
  function skillLinks(p,key,combat){
    const action=(id,sign,label,value,attrs='')=>button(id,icon(sign)+label+'<b>'+value+'</b>'+icon('right'),attrs,'skillJump')
    const kind=key==='炼体'?'近身':key
    const moves=p.moves.filter(m=>m[0]===kind)
    const recipes=(p.recipes||[]).filter(r=>r.skill===key)
    const books=p.bag.filter(x=>x[0]==='典籍'&&x[2]>0)
    const idx=books.findIndex(x=>x[5]?.skill===key)
    const related=combat&&moves.length?action('practice:'+kind,'修行',kind+'功法',moves.length+' 门'):''
    const recipe=recipes.length?action('inspect:配方','技艺','已学配方',recipes.length+' 张','aria-haspopup="dialog"'):''
    const book=idx<0?'':action('skillBook:'+idx,'历练','随身典籍',
      '<span>'+esc(books[idx][1])+'</span><span>'+num(books[idx][2])+' 册</span>','title="查看'+esc(books[idx][1])+'"')
    const empty=combat?'暂无相关功法或典籍':(['驯兽','培育'].includes(key)?'暂无相关典籍':'尚未掌握'+key+'配方')
    return '<div class="skillLinks">'+((related+recipe+book)||'<p>'+empty+'</p>')+'</div>'
  }
  function crafts(p){
    if(!p.skills)return '<div class="noKit">'+icon("技艺")+'<p>尚不清楚此人的技艺。</p></div>'
    const {scale}=progress(p.rank)
    const key=view.craft,combat=Object.hasOwn(p.skills.战斗类,key)
    const value=(combat?p.skills.战斗类:p.skills.生产类)[key]
    const {tier,distance,above}=proficiency(value,scale)
    const tabs='<nav class="wheelTabs" aria-label="技艺类别">'+
      button('discipline:战斗类','战斗类',isOn(combat))+button('discipline:生产类','生产类',isOn(!combat))+'</nav>'
    const charts=Object.entries(p.skills).map(([k,items])=>skillWheel(k,items,scale,key)).join('')
    const title='<header class="skillTitle" data-art="'+landscape(key)+'"><div><h3>'+key+'</h3>'+
      (tier?'<em>'+tier+'</em>':'')+'</div><span>熟练度 <b>'+num(value)+'</b></span>'+
      (scale?'<span>判定分 <b>'+score(scale,value)+'</b></span>':'')+'</header>'
    const ratio=above?value/(marks.at(-1)*scale):1
    const note=above?(ratio<1.01?'已超大师线':'大师线 × '+(ratio>=10000?compact.format(ratio):num(ratio))):''
    const scaleBar=scale?'<div class="tierScale">'+section('同阶参考',note)+
      '<ol style="--reached:'+distance*100+'%">'+marks.map((m,i)=>{
        const v=m*scale,exact=grades[i]+' '+num(v)
        return '<li class="'+(value>=v?'passed':'')+'" title="'+exact+'" aria-label="'+exact+'">'+
          grades[i]+'<i></i><span>'+compact.format(v)+'</span></li>'
      }).join('')+'</ol></div>':'<p>境界未明，暂无同阶参考。</p>'
    const caption=scale?'<p class="wheelLegend"><span>外圈为同阶大师</span><svg aria-hidden="true" viewBox="-9 -9 18 18"><path d="'+spark+'"/></svg>超出大师线</p>':''
    return '<div class="craftPage"><div class="wheelPair">'+tabs+charts+caption+'</div>'+
      '<section class="skillDetail" aria-live="polite">'+title+scaleBar+skillLinks(p,key,combat)+'</section></div>'
  }

  // 按 craft_batch 的用料顺序，首项为主材，每份消耗每一项各一个。
  const learned=p=>(p.recipes||[]).filter(r=>r.skill===view.craft)
  function recipe(p,index,inline=false){
    const options=learned(p),entry=options[index]
    if(!entry)return '<p class="inset">暂无已学配方。</p>'
    const picks=options.map((r,i)=>button('selectRecipe:'+i,RemakeIcons.icon(null,
      {kind:'配方',type:r.type,name:r.name,rank:r.quality})+esc(r.name),isOn(i===index),'recipeChoice')).join('')
    const product=RemakeIcons.icon(null,{kind:entry.type==='装备'?'装备':'物品',type:entry.type,
      name:entry.product,rank:entry.quality,element:entry.element,size:46})
    // 按素材编号核对，同名分叠和重复用料都按合计数核对。
    const stock=new Map(),cost=new Map()
    for(const [type,,count,,,,item] of p.bag)if(type==='素材')stock.set(item.id,(stock.get(item.id)||0)+count)
    for(const name of entry.materials)cost.set(name,(cost.get(name)||0)+1)
    const needs=[...cost].map(([name,each],i)=>{
      const held=stock.get(name)||0
      return '<tr data-held="'+held+'" data-each="'+each+'"><th scope="row"><div><small>'+(i?'辅材':'主材')+'</small>'+
        RemakeIcons.icon(p.bag.find(x=>x[0]==='素材'&&x[6]?.id===name)?.[6],{kind:'物品',type:'素材',name,rank:entry.quality,size:26})+esc(entry.labels[entry.materials.indexOf(name)])+
        '</div></th><td data-need></td><td>'+num(held)+'</td><td data-balance></td></tr>'
    }).join('')
    const locked=model.traveling||historical()||p.id!=='su'||view.scene==='fight'
    return '<div class="recipeSheet"><nav aria-label="已学配方">'+picks+'</nav>'+
      '<section class="recipeProduct" data-art="'+landscape(entry.skill)+'">'+product+'<h3>'+esc(entry.product)+'</h3><span>'+
      entry.realm+' · <em data-quality="'+entry.quality+'">'+entry.quality+'品</em></span></section>'+
      '<p>'+esc(entry.text)+'</p><section class="measureRecipe">'+section('备料清单')+
      '<div class="batchStep">'+smallButton('batchDown','minus','少一份')+
      '<output id="recipeQty" aria-label="制作份数"></output>'+smallButton('batchUp','plus','多一份')+'</div></section>'+
      '<table class="materialList" aria-label="配方用料与行囊库存"><thead><tr><th scope="col">材料</th>'+
      '<th scope="col">所需</th><th scope="col">行囊</th><th scope="col">状态</th></tr></thead><tbody>'+needs+'</tbody></table></div>'+
      '<footer class="recipeAction"><div><p id="stockNote" role="status"></p>'+
      (locked?'<small>只可查阅</small>':inline?'':'<small id="craftHint">仅填入指令，发送后结算。</small>')+'</div>'+
      (locked?'':button('makeRecipe:'+index,'制作',inline?'aria-describedby="stockNote"':'aria-describedby="stockNote craftHint"','apply'))+'</footer>'
  }
  function batch(panel,step){
    const qty=panel.querySelector('#recipeQty')
    if(!qty)return
    const n=Math.min(9999,Math.max(1,Number(qty.dataset.value||1)+step))
    qty.dataset.value=n
    qty.value=num(n)+' 份'
    panel.querySelector('[data-key="batchDown"]').disabled=n===1
    panel.querySelector('[data-key="batchUp"]').disabled=n===9999
    const missing=new Set()
    let available=9999,wide=n>=1000
    for(const row of panel.querySelectorAll('.materialList tbody tr')){
      const held=Number(row.dataset.held),each=Number(row.dataset.each)
      const required=n*each,short=required-held
      available=Math.min(available,Math.floor(held/each))
      if(held>=10000)wide=true
      row.querySelector('[data-need]').textContent=num(required)
      row.querySelector('[data-balance]').textContent=short>0?'缺 '+num(short):'齐备'
      row.classList.toggle('short',short>0)
      if(short>0)missing.add(row.querySelector('small').textContent)
    }
    panel.querySelector('.materialList').classList.toggle('wide',wide)
    const summary=panel.querySelector('#stockNote')
    const make=panel.querySelector('[data-key^="makeRecipe:"]')
    if(make)make.disabled=missing.size>0
    summary.classList.toggle('short',missing.size>0)
    summary.textContent=missing.size?[...missing].join('、')+'不足':'材料齐备'
    if(available){
      const limit=document.createElement('span')
      limit.textContent='最多 '+num(available)+' 份'
      summary.append(limit)
    }
  }
  function recipeCommand(p,index,panel){
    const entry=learned(p)[index],n=Number(panel.querySelector('#recipeQty')?.dataset.value)
    if(!entry||historical()||view.scene==='fight'||panel.querySelector('.materialList .short')||p.id!=='su'||!Number.isInteger(n)||n<1||n>9999)return ''
    return '我按已学的《'+entry.name+'》制作 '+n+' 份'+entry.product+'。'
  }

  function reading(p,item,{level,scale},insight=p.stats[0]){
    const [,name,count,text,summary,data]=item
    if(!data)return {name,count,text,summary,notice:summary}
    const {grade,realm,skill,kind}=data
    const source=realms.indexOf(realm)
    const [offset,base]={凡:[-4,2],黄:[-2,2],玄:[0,3],地:[2,3],天:[4,4]}[grade]
    const hours=[1,1,1,2,2,3,3,4,4][source]*base
    const raw=p.skills.战斗类[skill]??p.skills.生产类[skill]
    const points=scale?score(scale,raw)+(insight-10)/5:null
    const gate=source*5+offset
    const lock=view.scene==='fight'?'交锋中，暂不可研读':points==null||level==null?'境界未明':
      level<source?'需达到'+realm:points<gate?'还差 '+num(gate-points)+' 分':''
    return {name,count,text,kind,grade,skill,hours,gate,points,summary:realm+' · '+grade+'品',lock,notice:lock||'可研读'}
  }
  // 读完按书号，习得按内容编号。同一功法的另一本传本可能尚未读过。
  function bookState(p,item){
    const data=item[5]
    if(!data)return null
    const read=!!data.bookId&&p.研读进度?.[data.bookId]===true
    const recipe=data.配方ID?(p.recipes||[]).findIndex(r=>r.id===data.配方ID):-1
    const move=data.功法ID?(p.moves||[]).findIndex(m=>m[4]?.id===data.功法ID):-1
    const learned=recipe>=0||move>=0
    if(!read&&!learned)return null
    return {read,learned,recipe,move,label:learned?'已习得':'已研读'}
  }
  function readBook(p,item){
    const state=bookState(p,item)
    if(state)return {...item[5],state,lock:state.label}
    if(p.id!=='su')return null
    return item[5]??null
  }
  function teaching(p,u,a){
    // 授技取主人驯兽判定分和灵兽悟性，大境界上限取灵兽自身。
    const {level}=progress(u.rank)
    const {scale}=progress(p.rank)
    const meta={grade:a.品质,realm:a.大境界,skill:'驯兽',kind:'功法'}
    return reading(p,['典籍',a.名称,1,a.描述,'',meta],{level,scale},u.属性.悟性)
  }
  return {teaching,page,crafts,recipe,batch,recipeCommand,slots,detail,change,plan,mount,readBook,bookState,rankLock,fee}
})()
;
const battleView=(()=>{

  const parts=['头部','上身','下身','足部']
  const defaults={unit:'su',reply:'',main:'attack',target:'',part:parts[0],extra:'skip',recipient:''}
  let choice={...defaults},lastDraft=''
  const close=()=>smallButton('back','up','收起战况')
  const quoted=name=>'「'+name+'」'
  const unitName=unit=>quoted(unit.rawName??unit.name)
  const amount=([n,max])=>num(n)+' / '+num(max)

  function read(list){
    const me=list[0],held=escort.group(me)
    const b=forDisplay(model.battle)
    for(const u of b.units)u.portrait=u.person?avatar(list.find(x=>x.id===u.id)):RemakeIcons.icon(u,{kind:u.kind,name:u.name})
    return {...b,me,held,pet:b.units.find(u=>u.主人==='su'&&!u.离场)}
  }
  function pool(label,pair){
    const known=Number.isFinite(pair?.[0])&&pair[1]>0
    return '<div class="fieldPool" data-pool="'+label+'"><span>'+icon(label)+label+'</span>'+
      (known?'<b>'+amount(pair)+'</b><i aria-hidden="true" style="--level:'+Math.round(Math.max(0,Math.min(1,pair[0]/pair[1]))*100)+'%"></i>':'<b>未明</b>')+'</div>'
  }
  function unitRow(u){
    const ready=u.meters?.[1]>0
    const percent=ready?Math.floor(u.meters[0]/u.meters[1]*100):null
    const hp=u.meters?.[0]>0&&percent===0?'&lt;1%':percent==null?'':percent+'%'
    const owner=u.主人?'<em>'+u.kind+'</em>':''
    const hint=[u.status,u.rank].filter(Boolean).join(' · ')
    return button('battleUnit:'+u.id,u.portrait+'<span class="fieldIdentity"><b>'+u.name+owner+'</b><small>'+
      hint+'</small></span>'+(hp?'<span class="fieldHp">'+hp+'</span>':''),
      isOn(choice.unit===u.id)+' aria-controls="fieldReading" title="'+[u.name,hint,hp].filter(Boolean).join(' · ')+'"'+
      (u.离场?' data-left="true"':''),
      'fieldUnit'+(u.主人?' fieldCompanion':''))
  }
  function unitReading(ctx){
    const u=ctx.units.find(x=>x.id===choice.unit)||ctx.units[0]
    const target=orders(ctx)?.main.targets?.some(t=>t.id===choice.unit)?
      button('battleUnit:aim','设为目标','','battleLink'):''
    const formation=ctx.阵法.find(x=>x.id===choice.unit)
    if(formation){
      const facts=[holders(formation,ctx),formation.cost!=null?'每轮灵气 '+num(formation.cost):'',
        formation.toughness!=null?'坚韧度 '+num(formation.toughness):''].filter(Boolean)
      return '<header><h4>'+esc(formation.name)+' <small>阵法 · '+formation.阵营+'</small></h4>'+target+'</header>'+
        pool('灵气',formation.mana)+'<p>'+facts.join(' · ')+'</p>'+(formation.note?'<p>'+esc(formation.note)+'</p>':'')
    }
    const self=u.id==='su'
    const weapon=self?ctx.me.gear.filter(g=>g[0].startsWith('武器')&&g[1]).map(g=>g[1]+' '+g[4]+'%'):u.equipment
    const effects=u.conditions||[]
    const label=s=>s.name+(s.layers?' '+num(s.layers)+' 层':'')
    const badges=effects.map(s=>'<span data-effect="'+s.type+'" title="'+esc(s.text)+'">'+s.name+
      (s.layers?'<b>'+num(s.layers)+'</b>':'')+'</span>').join('')
    const state=effects.length?'<details class="fieldStates"><summary>状态详情</summary><dl>'+
      effects.map(s=>'<div><dt>'+label(s)+(s.source?' · '+s.source:'')+'</dt><dd>'+s.text+'</dd></div>').join('')+'</dl></details>':''
    const info=u.person&&!battlePreview?smallButton('visit:'+u.id,'right','查看'+u.name+'的人物资料'):''
    const owner=ctx.units.find(p=>p.id===u.主人)
    const identity=[self?'本人':u.kind||u.阵营,u.rank].filter(Boolean).join(' · ')
    return '<header><h4>'+u.name+' <small>'+identity+'</small></h4><div>'+target+info+'</div></header>'+
      '<div class="fieldPools">'+pool(u.kind==='傀儡'?'结构':'气血',u.meters?.slice(0,2))+
      pool('灵气',u.meters?.slice(2,4))+'</div>'+
      (badges?'<div class="fieldEffects" aria-label="状态与层数">'+badges+'</div>':'')+
      '<div class="fieldEquipment"><p>'+[self&&effects.length?'':u.status,owner?owner.name+'的随行':'',...weapon].filter(Boolean).join(' · ')+'</p>'+state+'</div>'
  }
  function holders(formation,ctx){
    if(formation.status)return esc(formation.status)
    const owners=formation.owners.map(id=>ctx.units.find(u=>u.id===id)?.name).filter(Boolean)
    return owners.length?owners.join('、')+(owners.length>1?'共持':'维持'):''
  }
  function formations(ctx){
    return ctx.阵法.map(f=>{
      const art=RemakeIcons.icon({...f,类型:'阵法'},{kind:'功法'})
      return button('battleUnit:'+f.id,art+'<span>'+esc(f.name)+'</span><small>'+holders(f,ctx)+'</small><b>'+amount(f.mana)+'</b>',
        isOn(choice.unit===f.id)+' aria-controls="fieldReading"','fieldFormation')
    }).join('')
  }
  function field(ctx){
    const teams=[...new Set(ctx.units.map(u=>u.阵营))]
    const solo=teams.length>4&&teams.length===ctx.units.length
    const arrays=formations(ctx)
    const crowded=ctx.units.length>8?' fieldCrowded':''
    return '<div class="fieldOverview'+crowded+'"><div class="fieldTeams'+(solo?' fieldSolos':'')+'">'+teams.map((team,index)=>{
      const list=ctx.units.filter(u=>u.阵营===team)
      const seated=ctx.units.find(u=>u.id===ctx.me.id)?.阵营===team
      const side=seated?'own':'opponent-'+index%3
      const active=list.filter(u=>!u.离场).length
      const count=active===list.length?active:active+'/'+list.length
      return '<section data-side="'+side+'"><h4>'+team+(solo?'':' <small title="在场 '+active+'，共 '+list.length+'">'+count+'</small>')+'</h4>'+
        list.map(unitRow).join('')+'</section>'
    }).join('')+'</div><section id="fieldReading" class="fieldReading" aria-live="polite">'+unitReading(ctx)+
      '</section></div>'+(arrays?'<div class="fieldFormations">'+arrays+'</div>':'')
  }

  function orders({me,held,units,pet,阵法,类型}){
    const own=units.find(u=>u.id===me.id)
    if(historical()||!own||own.离场||me.meters[0]<=0)return null
    const active=units.filter(u=>!u.离场&&u.meters?.[0]!==0)
    const enemies=active.filter(u=>u.阵营!==own.阵营)
    const friends=active.filter(u=>u.阵营===own.阵营)
    const move=(id,label,say,targets)=>({id,label,say,targets})
    const main=[
      move('attack','近身攻击',t=>'近身攻击'+unitName(t),enemies),
      move('precise','精准攻击',t=>'瞄准'+unitName(t)+'的'+choice.part+'进行近身攻击',enemies),
      move('disturb','干扰',t=>'干扰'+unitName(t),enemies),
      move('guard','保护',t=>'保护'+unitName(t),friends.filter(u=>u.id!==me.id)),
      move('hold','留手',t=>'留手攻击'+unitName(t),enemies),
      move('capture','俘获',t=>'尝试俘获'+unitName(t),类型==='死斗'?enemies:[]),
      move('arrayBreak','破阵',f=>'破除'+unitName(f),阵法.filter(f=>f.阵营!==own.阵营&&f.active!==false)),
      move('auto','本轮托管',()=> '将主动作交给托管'),
      move('skip','跳过',()=> '跳过主动作')
    ]
    const extra=[
      move('skip','跳过',()=> '跳过额外动作'),
      {...move('gather','聚气',()=> '聚气'),note:'恢复灵气'},
      move('leave','逃跑',()=> '尝试逃跑')
    ]
    const arts=[]
    for(const [,name,,,art] of me.moves){
      if(!art||study.rankLock(me,art))continue
      const fee=study.fee(art)
      if(art.类型==='阵法'){
        extra.push({...move('array/'+art.id,'结阵 · '+name,()=> '结成'+quoted(name)),
          icon:RemakeIcons.icon(art,{kind:'功法'}),note:fee})
      }else if(artCatalog.active.includes(art.类型)){
        const [resource,cost]=art.消耗?.split(/[:：]\s*/)??[]
        const remaining=resource==='灵气'?me.meters[2]:resource==='气血'?me.meters[0]:Infinity
        const assist=art.类型==='辅助'
        arts.push({...move('art/'+art.id,name,t=>'施展'+quoted(name)+(assist?'辅助':'攻击')+unitName(t),
          assist?friends:enemies),icon:RemakeIcons.icon(art,{kind:'功法'}),note:fee,
          disabled:+cost>remaining||resource==='气血'&&+cost===remaining?'资源不足':''})
      }
    }
    for(const weapon of me.gear){
      const [slot,name,,,integrity,item]=weapon
      if(!slot.startsWith('武器')||!name||!integrity||!item?.攻击动作?.御物)continue
      arts.push({...move('weapon/'+slot,'御物 · '+name,t=>'御使'+slot+'的'+quoted(item.名称??name)+'攻击'+unitName(t),enemies),
        icon:RemakeIcons.icon(item,{kind:'装备'}),note:item.攻击动作.御物})
    }
    main.splice(1,0,...arts)

    for(const item of me.bag){
      const [,name,n,,,,,effect]=item
      if(!n||!effect)continue
      extra.push({...move('item/'+item[6].id,name,t=>'对'+(t.id===me.id?'自己':unitName(t))+'使用一份'+quoted(name),item[8]?enemies:friends),
        icon:goodsArt(item),note:'余 '+n+' 份 · '+effect})
    }
    if(pet)extra.push(move('return','收回 '+pet.name,()=> '收回'+pet.kind+unitName(pet)))
    for(const u of held){
      if(u.名称===pet?.rawName||u.health<=0)continue
      extra.push({...move('deploy/'+u.id,'放出 '+u.name,()=> '放出'+u.类别+quoted(u.名称)),
        icon:escort.thumbnail(u)})
    }
    const choices=(list,key)=>list.filter(a=>!a.targets||a.targets.length).map(a=>({...a,
      selected:a.targets?.find(t=>t.id===choice[key])||a.targets?.[0]}))
    const primaries=choices(main,'target'),extras=choices(extra,'recipient')
    const selected=(list,key)=>list.find(a=>a.id===choice[key]&&!a.disabled)||list.find(a=>!a.disabled)
    return {primaries,extras,main:selected(primaries,'main'),extra:selected(extras,'extra')}
  }
  function selects(label,key,list,selected,targetKey){
    const opts=list.map(a=>'<option value="'+esc(a.id)+'"'+(a===selected?' selected':'')+
      (a.disabled?' disabled':'')+'>'+a.label+(a.disabled?' · '+a.disabled:'')+'</option>').join('')
    const targets=selected.targets||[]
    const who=targets.length?
      '<select name="'+targetKey+'" aria-label="'+label+'目标">'+targets.map(t=>
        '<option value="'+t.id+'"'+(t===selected.selected?' selected':'')+'>'+t.name+'</option>').join('')+'</select>':''
    const aim=selected.id==='precise'?'<label class="orderAim">瞄准<select aria-label="瞄准部位" name="part">'+parts.map(p=>
      '<option'+(p===choice.part?' selected':'')+'>'+p+'</option>').join('')+'</select></label>':''
    return '<fieldset class="orderSlot"><legend>'+label+'</legend><div class="orderFields">'+
      (selected.icon?'<span class="orderIcon">'+selected.icon+'</span>':'')+
      '<select name="'+key+'" aria-label="'+label+'">'+opts+'</select>'+who+'</div>'+aim+
      (selected.note?'<small class="orderEffect">'+esc(selected.note)+'</small>':'')+'</fieldset>'
  }
  function draft(ctx,order){
    if(!order||ctx.待回应&&!choice.reply)return ''
    const asker=ctx.units.find(u=>u.id===ctx.待回应?.求饶者)
    if(choice.reply==='accept'&&asker)return '我同意'+unitName(asker)+'的停手请求。'
    const reply=asker?'我拒绝'+unitName(asker)+'的停手请求。':''
    return reply+'本轮我'+order.main.say(order.main.selected)+'，额外动作'+
      (order.extra.id==='skip'?'跳过':order.extra.say(order.extra.selected))+'。'
  }
  function composer(ctx){
    const order=orders(ctx)
    if(historical())return '<p class="fieldInactive">本楼记录只读</p>'
    if(!order)return '<p class="fieldInactive">'+(ctx.spectator?'观战中':ctx.me.meters[0]<=0?'已失去行动能力':'已离场')+'</p>'
    const asker=ctx.units.find(u=>u.id===ctx.待回应?.求饶者)
    const reply=asker?'<div class="fieldReply"><span>'+asker.name+'请求停手</span><div>'+
      button('battleReply:accept','同意停手',isOn(choice.reply==='accept'))+
      button('battleReply:refuse','拒绝，继续交锋',isOn(choice.reply==='refuse'))+'</div></div>':''
    const command=draft(ctx,order)
    const pick=choice.reply==='accept'?'':'<div class="orderGrid">'+
      selects('主动作','main',order.primaries,order.main,'target')+
      selects('额外动作','extra',order.extras,order.extra,'recipient')+'</div>'
    return reply+pick+'<div class="orderFooter"><p id="roundDraft" aria-live="polite">'+
      (command?esc(command):'先选择如何回应停手请求。')+'</p>'+
      button('battleFill','填入对话框',(command?'':'disabled')+' aria-describedby="roundDraft"','battleFill')+'</div>'
  }
  function page(list){
    if(!model.battle?.units.length)return '<div class="battleIdle">'+heading('战况',close())+
      '<p class="empty">眼下没有交战。</p>'+''+'</div>'
    const ctx=read(list)
    if(!ctx.units.some(u=>u.id===choice.unit)&&!ctx.阵法.some(f=>f.id===choice.unit))choice.unit=ctx.units[0].id
    return '<div class="battlePage">'+field(ctx)+
      '<section id="battleOrders" class="battleOrders" aria-label="本轮指令">'+composer(ctx)+'</section></div>'
  }

  function refresh(ctx,focus){
    const node=book.querySelector('#battleOrders')
    node.innerHTML=composer(ctx)
    if(focus)node.querySelector(focus)?.focus({preventScroll:true})
  }
  function activate(action,arg){
    if(view.scene!=='fight'||view.world!=='战况')return
    const ctx=read(valley.cast(view.scene,view.local))
    if(action==='battleUnit'){
      if(arg==='aim'){
        choice.target=choice.unit
        refresh(ctx,'select[name="target"]')
        return
      }
      if(!ctx.units.some(u=>u.id===arg)&&!ctx.阵法.some(f=>f.id===arg))return
      choice.unit=arg
      for(const entry of book.querySelectorAll('[data-key^="battleUnit:"][aria-pressed]'))
        entry.setAttribute('aria-pressed',entry.dataset.key==='battleUnit:'+arg)
      book.querySelector('#fieldReading').innerHTML=unitReading(ctx)
    }else if(action==='battleReply'){
      if(!orders(ctx)||!ctx.待回应||!['accept','refuse'].includes(arg))return
      choice.reply=arg
      refresh(ctx,'[data-key="battleReply:'+arg+'"]')
    }else{
      const command=draft(ctx,orders(ctx))
      if(!command)return
      fillActionDraft(command,lastDraft)
      lastDraft=command
    }
  }
  function change(select){
    if(!select.matches('#battleOrders select'))return false
    choice[select.name]=select.value
    const ctx=read(valley.cast(view.scene,view.local))
    refresh(ctx,'select[name="'+select.name+'"]')
    book.querySelector('#fieldReading').innerHTML=unitReading(ctx)
    return true
  }
  return {page,activate,change,reset(){choice={...defaults}}}
})()
;
// 凡界舆图与山河人物志共用。缩放不改世界坐标，近景图、地名、命中检测由各入口维护。
const FanjieWater = (() => {
// 行卷仅供镜头变化期间使用。停稳后按旧版顺序分层复绘，题字、点击坐标、纸雾和水色始终独立。
function makeTravel(redraw,asset,warn) {
  const cache = new Map(), waiting = new Set()
  let last, moving=false, timer=0, disposed=false, zoomingIn=false, target=0, allowance=0
  const notify=()=>{if(!disposed)redraw()}
  // 精绘瓦片可能挤掉浏览器中原有的解码结果。只为运动时复用的三张大图保留位图。
  const plates=new Map()
  function plate(im){
    if(!im?.naturalWidth||disposed||typeof createImageBitmap!=='function')return im
    if(!plates.has(im)){
      plates.set(im,null)
      createImageBitmap(im).then(bitmap=>{
        if(disposed)bitmap.close()
        else plates.set(im,bitmap)
      },()=>{})
    }
    return plates.get(im)||im
  }
  function track(im){
    if(!im.complete)waiting.add(im)
  }
  function arrived(e){
    if(waiting.delete(e.target)&&!waiting.size&&!moving)notify()
  }
  function step(x,y,s,width,height,dpr) {
    if(!last||x!==last.x||y!==last.y||s!==last.s||width!==last.width||height!==last.height||dpr!==last.dpr){
      if(last)zoomingIn=s>last.s
      last={x,y,s,width,height,dpr}
      moving=true
      waiting.clear()
      clearTimeout(timer)
      const frame=last
      timer=setTimeout(()=>requestAnimationFrame(()=>{
        if(!disposed&&last===frame){moving=false;notify()}
      }),155)
    }
    return moving||waiting.size>0
  }
  function cells(sheet,x,y,s,dpr,W,H,z,load){
    const block=sheet.tile*s/z,bleed=4*s/z
    const left=Math.max(0,Math.floor(-x/block)),top=Math.max(0,Math.floor(-y/block))
    const endX=Math.min(Math.ceil((W-x)/block),Math.ceil(sheet.w*z/sheet.tile))
    const endY=Math.min(Math.ceil((H-y)/block),Math.ceil(sheet.h*z/sheet.tile))
    const parts=[]
    let ready=true
    for(let j=top;j<endY;j++)for(let i=left;i<endX;i++){
      const key=z+'-'+i+'-'+j
      let im=cache.get(key)
      if(!im&&load&&allowance>0){
        allowance--
        im=new Image()
        im.decoding='async'
        im.onerror=()=>{if(!disposed)warn()}
        // 解码就绪才替换低倍画面。预取结果不打断静止时的精绘。
        const done=()=>{im.ready=!!im.naturalWidth;if(!disposed&&target===z&&moving)notify()}
        im.onload=()=>{
          if(disposed||cache.get(key)!==im)return
          if(!window.createImageBitmap){done();return}
          createImageBitmap(im).then(bitmap=>{
            if(disposed||cache.get(key)!==im){bitmap.close();return}
            im.bitmap=bitmap
            done()
          },done)
        }
        im.src=asset('云水/行卷/凡界瓦片/'+key+'.webp')
      }
      if(!im){ready=false;continue}
      cache.delete(key);cache.set(key,im)
      if(!im.ready)ready=false
      parts.push([im,x+i*block,y+j*block])
    }

    return {parts,block,bleed,ready}
  }
  function draw(ctx,sheet,x,y,s,dpr,W,H,base){
    const ratio=s*Math.min(dpr,1.08)
    const z=ratio<=2.12?2:ratio<=4.25?4:8
    allowance=2
    target=z
    const layer=(n,load)=>cells(sheet,x,y,s,dpr,W,H,n,load)
    const level=z>2?layer(z,true):null
    const parent=z===8&&!level.ready?layer(4,false):null
    // 在到达下一档之前预取。只加载当前视窗，跨档时不丢掉上一档。
    if(zoomingIn&&ratio>=1.76&&z===2)layer(4,true)
    if(zoomingIn&&ratio>=3.52&&z===4)layer(8,true)
    if(!zoomingIn&&ratio<=5.1&&z===8)layer(4,true)
    // 缺片时只补该块，已在屏幕里的山川不跟着整屏退回 2 倍。
    if(!level?.ready&&!parent?.ready&&base?.naturalWidth)ctx.drawImage(plate(base),x,y,sheet.w*s,sheet.h*s)
    const round=u=>Math.round(u*dpr)/dpr
    function drawReady(chunk){
      if(!chunk)return
      const {block,bleed,parts}=chunk
      for(const [im,a,b] of parts){
        if(!im.ready)continue
        ctx.save()
        ctx.beginPath()
        ctx.rect(round(a),round(b),round(a+block)-round(a),round(b+block)-round(b))
        ctx.clip()
        ctx.drawImage(im.bitmap||im,a-bleed,b-bleed,block+2*bleed,block+2*bleed)
        ctx.restore()
      }
    }
    drawReady(parent)
    drawReady(level)
    // 预取与本帧相邻，必须等本帧取样完成才释放位图。
    const budget=Math.max(24,6+(level?.parts.length||0)+(parent?.parts.length||0))
    while(cache.size>budget){
      const key=cache.keys().next().value
      cache.get(key).bitmap?.close()
      cache.delete(key)
    }
  }
  return {step,draw,track,arrived,plate,get pending(){return waiting.size},get moving(){return moving},
    dispose(){
      disposed=true
      clearTimeout(timer)
      for(const im of cache.values())im.bitmap?.close()
      for(const bitmap of plates.values())bitmap?.close()
      plates.clear();cache.clear();waiting.clear()
    }}
}

// 远海浅染与纸雾。世界坐标只由调用方提供，视窗密度管取图，开卷相对倍率管渐变。
function createSeaWash(redraw,asset,travel,issue) {
  const recent=new Map()
  const url=name=>asset('云水/'+name+'.webp')
  const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
  const fade=(value,a,b)=>1-smooth(Math.log(value/a)/Math.log(b/a))
  let ended=false
  function image(name,preload=false){
    const im=new Image()
    im.decoding='async'
    im.onload=()=>{
      if(ended)return
      if(preload)travel?.plate(im)
      redraw()
    }
    im.onerror=()=>{ if(!ended)issue(name) }
    im.src=url(name)
    return im
  }
  const fog=image('纸雾',true),low=image('远海',true)
  const tile=name=>{
    let im=recent.get(name)
    if(!im)im=image('青潮/凡界瓦片/'+name)
    else recent.delete(name)
    recent.set(name,im)
    return im
  }
  // 画面已有原海和岸景；每一个像素最多叠一次青潮和一次纸雾。
  function paint(ctx,sheet,x,y,s,dpr,home,W,H,travelling){
    const factor=Math.max(1,s/home)
    const alpha=fade(factor,1.75,8),mist=fade(factor,1.02,3.35)
    if(ended||alpha<=0||!Number.isFinite(factor))return
    const width=sheet.w*s,height=sheet.h*s
    // 常规插件随包带两层卷底，不访问高清资源；拖动时使用相同的渐变曲线。
    if(!travel||travelling){
      if(!low.naturalWidth)return
      ctx.save()
      ctx.globalAlpha=alpha
      ctx.drawImage(travel?.plate(low)||low,x,y,width,height)
      if(mist>0&&fog.naturalWidth){
        ctx.globalAlpha=mist
        ctx.drawImage(travel?.plate(fog)||fog,x,y,width,height)
      }
      ctx.restore()
      return
    }
    const z=sheet.scales.find(n=>n>=s*dpr*.94)||sheet.scales.at(-1)
    const block=sheet.tile*s/z, bleed=4*s/z
    const maxI=Math.ceil(Math.min(width,W-x)/block),maxJ=Math.ceil(Math.min(height,H-y)/block)
    const round=u=>Math.round(u*dpr)/dpr
    const cells=[]
    for(let j=Math.max(0,Math.floor(-y/block));j<maxJ;j++)
      for(let i=Math.max(0,Math.floor(-x/block));i<maxI;i++){
        const im=tile([z,i,j].join('-'))
        cells.push([x+i*block,y+j*block,im])
      }
    ctx.save()
    ctx.globalAlpha=alpha
    ctx.beginPath();ctx.rect(x,y,width,height);ctx.clip()
    if(cells.some(cell=>!cell[2].naturalWidth)&&low.naturalWidth){
      // 视口内整批图块就绪才替换低倍图，平移/变级时避免半幅亮暗或重复罩色。
      ctx.drawImage(low,x,y,width,height)
    }else{
      for(const [tx,ty,im] of cells){
        if(!im.naturalWidth)continue
        ctx.save()
        ctx.beginPath()
        ctx.rect(round(tx),round(ty),round(tx+block)-round(tx),round(ty+block)-round(ty))
        ctx.clip()
        ctx.drawImage(im,tx-bleed,ty-bleed,block+bleed*2,block+bleed*2)
        ctx.restore()
      }
    }
    if(mist>0&&fog.naturalWidth){
      ctx.globalAlpha=mist
      ctx.drawImage(fog,x,y,width,height)
    }
    ctx.restore()
    while(recent.size>Math.max(24,cells.length+4))recent.delete(recent.keys().next().value)
  }
  return {paint,dispose(){ended=true;recent.clear()}}
}

function create({redraw,asset,full=true,warn=()=>{}}){
  const travel=full?makeTravel(redraw,asset,warn):null
  const wash=createSeaWash(redraw,asset,travel,warn)
  function watch(im){
    // 原瓦片在同一视窗下成批就绪后只重绘一次。失败也须解除等待。
    im.onload=travel?travel.arrived:redraw
    im.onerror=e=>{travel?.arrived(e);warn()}
  }
  function draw(ctx,sheet,x,y,s,dpr,home,W,H,base,original){
    travel?.plate(base)
    const canUsePlate=s<=Math.max(8.5,home*8.01)
    const moving=travel?.step(x,y,s,W,H,dpr)&&canUsePlate
    if(!moving)original()
    if(moving||(canUsePlate&&travel?.pending))travel.draw(ctx,sheet,x,y,s,dpr,W,H,base)
    if(base?.naturalWidth)wash.paint(ctx,sheet,x,y,s,dpr,home,W,H,moving)
  }
  return {
    watch,track(im){travel?.track(im)},draw,
    get settling(){return !!(travel?.moving||travel?.pending)},
    dispose(){travel?.dispose();wash.dispose()}
  }
}

// 同一方向的滚轮刻度合并到一个目标，反转即止。触控板、双指与减少动态效果模式保持直接跟手。
function wheel({scale,min,max,zoom,rate,limit}){
  const reduced=matchMedia('(prefers-reduced-motion:reduce)')
  let raf=0,goal,anchor,start,from
  function stop(){
    if(raf)cancelAnimationFrame(raf)
    raf=0
  }
  function tick(now){
    raf=0
    const t=Math.min(1,Math.max(0,(now-start)/132))
    const next=t===1?goal:from*(goal/from)**(1-(1-t)**2.5)
    zoom(next/scale(),anchor)
    if(t<1)raf=requestAnimationFrame(tick)
  }
  function spin(e,p){
    e.preventDefault()
    const delta=Math.max(-limit,Math.min(limit,e.deltaY*(e.deltaMode===1?32:e.deltaMode===2?limit:1)))
    if(!delta)return
    const f=Math.exp(-delta*rate)
    if(reduced.matches||Math.abs(delta)<40){
      stop()
      zoom(f,p)
      return
    }
    const s=scale()
    if(!(s>0))return
    const same=raf&&(goal-s)*(f-1)>0
    const to=Math.max(min(),Math.min(max,(same?goal:s)*f))
    stop()
    if(to===s)return
    goal=to
    from=s
    anchor=p
    start=performance.now()
    raf=requestAnimationFrame(tick)
  }
  return {spin,stop}
}
return {create,wheel}
})()
;
// 每个视口只缓存当前和刚刚划过的瓦片。题名独立于底图，瓦片到达不重建按钮。
function createFolioPainter(canvas,camera,near,atlas,asset,fullMap){
  // 两种人物志都从调用者传入地址。旧楼、独立页和安装包不依赖当前文档地址。
  const water=near?null:FanjieWater.create({
    redraw:refresh,asset,full:fullMap,warn:()=>{canvas.dataset.washError='true'}
  })
  const ctx=canvas.getContext('2d'),cache=new Map(),{sheet,volumes,tides,borders}=atlas
  let raf=0,disposed=false,frame=0
  function refresh(){
    if(!disposed&&!raf)raf=requestAnimationFrame(draw)
  }
  function image(path){
    let im=cache.get(path)
    if(!im){
      im=new Image()
      if(water&&path!=='合卷/卷底.webp')water.watch(im)
      else im.onload=refresh
      im.src=asset(path)
    }else cache.delete(path)
    cache.set(path,im)
    if(path!=='合卷/卷底.webp')water?.track(im)
    return im.naturalWidth?im:null
  }
  function draw(){
    raf=0
    const {x,y,s,W,H,dpr}=camera
    if(!W||!H)return
    const dx=W/2-x*s,dy=H/2-y*s,ratio=s*dpr
    const round=n=>Math.round(n*dpr)/dpr
    ctx.setTransform(dpr,0,0,dpr,0,0)
    ctx.clearRect(0,0,W,H)
    frame=0
    function visible({l,t,w,h}){
      return dx+l*s<W&&dy+t*s<H&&dx+(l+w)*s>0&&dy+(t+h)*s>0
    }
    function place(path,{l,t,w,h}){
      const im=image(path)
      frame++
      if(im)ctx.drawImage(im,dx+l*s,dy+t*s,w*s,h*s)
    }
    function tiles(book,dir,z){
      if(!visible(book))return
      const left=dx+book.l*s,top=dy+book.t*s,size=sheet.tile*s/z,bleed=4*s/z
      const endX=Math.ceil(Math.min(W-left,book.w*s)/size),endY=Math.ceil(Math.min(H-top,book.h*s)/size)
      ctx.save()
      ctx.beginPath()
      ctx.rect(left,top,book.w*s,book.h*s)
      ctx.clip()
      for(let j=Math.max(0,Math.floor(-top/size));j<endY;j++)for(let i=Math.max(0,Math.floor(-left/size));i<endX;i++){
        const im=image(dir+'/凡界瓦片/'+z+'-'+i+'-'+j+'.webp')
        frame++
        if(!im)continue
        const a=left+i*size,b=top+j*size
        ctx.save()
        ctx.beginPath()
        ctx.rect(round(a),round(b),round(a+size)-round(a),round(b+size)-round(b))
        ctx.clip()
        ctx.drawImage(im,a-bleed,b-bleed,size+2*bleed,size+2*bleed)
        ctx.restore()
      }
      ctx.restore()
    }
    ctx.save()
    ctx.beginPath()
    ctx.rect(dx+sheet.l*s,dy+sheet.t*s,sheet.w*s,sheet.h*s)
    ctx.clip()
    const left=dx+sheet.l*s,top=dy+sheet.t*s,base=image('合卷/卷底.webp')
    frame++
    function original(){
      if(base)ctx.drawImage(base,left,top,sheet.w*s,sheet.h*s)
      // 卷底是现行各卷 2 px/G 的合成。近景按正式发布顺序从同一组带出血瓦片合卷。
      if(fullMap&&(near||ratio>2)){
        const z=sheet.scales.find(n=>n>=ratio*.94)||sheet.scales.at(-1)
        ctx.save()
        ctx.beginPath()
        ctx.rect(0,0,W,H)
        for(const [i,[a,b]] of volumes.at(-1)[0].interior.entries()){
          if(!i)ctx.moveTo(dx+a*s,dy+b*s)
          else ctx.lineTo(dx+a*s,dy+b*s)
        }
        ctx.closePath()
        ctx.clip('evenodd')
        tiles(sheet,'全图',z)
        ctx.restore()
        for(const [book,dir] of volumes){
          tiles(book,dir,near?book.mid:ratio>17?book.z:ratio>8.5?book.mid:z)
          if(book.wash)tiles(book.wash,book.wash.dir,z)
        }
        for(const before of [true,false]){
          if(!before)tiles(sheet,'潮海',z)
          for(const part of tides.patches)if(!!part.before===before&&visible(part))place('潮海/'+part.id+'.webp',part)
        }
      }
    }
    if(water)water.draw(ctx,sheet,left,top,s,dpr,Math.min((W-10)/sheet.w,(H-10)/sheet.h),W,H,base,original)
    else original()
    if(camera.borders){
      ctx.translate(dx+sheet.l*s,dy+sheet.t*s)
      ctx.scale(s,s)
      for(const [i,path] of borders.entries()){
        if(i)ctx.setLineDash([4/s,4/s])
        ctx.lineWidth=3/s;ctx.strokeStyle='#633d2c85';ctx.stroke(path)
        ctx.lineWidth=1.4/s;ctx.strokeStyle='#fff1cc';ctx.stroke(path)
      }
    }
    ctx.restore()
    // 只画行卷时先保留上一视窗，超近景滚动中也须持续回收不再使用的精绘瓦片。
    if(frame>1||!water?.settling){
      const limit=Math.max(near?12:40,frame)
      while(cache.size>limit)cache.delete(cache.keys().next().value)
    }
  }
  return {now(){if(!disposed){cancelAnimationFrame(raf);draw()}},destroy(){
    water?.dispose()
    disposed=true;cancelAnimationFrame(raf)
    for(const im of cache.values())im.onload=im.onerror=null
    cache.clear()
  }}
}
;
// 按凡界舆图.html 的顺序读实画图籍，不启动正式阅图页，也不改地图和存档。
const worldAtlas=(()=>{
  const layers=[
    ['YUNLIANG','05_梁州'],['GUANHAI','合卷/04+11_辰州与青州'],['XINGYUAN','06_星州'],
    ['DONGXI','14_旸洲'],['ZELING','合卷/12-13_苍州与泽州'],['CANGHAI','合卷/07-08_沧洲与临洲'],
    ['NANJING','合卷/15-17_丹琼梵'],['BIHAI','合卷/08-09_临洲与霜洲'],['MINGLIAN','17_梵洲'],
    ['HUANGZHOU','合卷/10+17_荒洲与梵洲'],['SIZHOU','合卷/01-04_西陆']
  ]
  const base=port.mapRoot
  const packed=port.atlas
  const asset=path=>packed?.[path]||base+path
  const clamp=(v,min,max)=>Math.min(max,Math.max(min,v))
  let loading,atlas,time,small,full
  function load(key,path){
    if(globalThis[key])return
    return new Promise((done,fail)=>{
      const script=document.createElement('script')
      script.src=base+path+'.js'
      script.onload=()=>{script.remove();done()}
      script.onerror=()=>{script.remove();fail(Error('无法加载'+path))}
      document.head.append(script)
    })
  }
  async function read(){
    await Promise.all([
      load('FANJIE','全图/图籍'),...layers.map(([id,dir])=>load(id,dir+'/图籍')),
      load('ZHOU_ATLAS','州界/图层'),load('HAITU','潮海/海图'),load('FANJIE_LORE','地志/介绍')
    ])
    const {FANJIE:sheet,FANJIE_LORE:lore,ZHOU_ATLAS:plate,HAITU:tides}=globalThis
    const volumes=layers.map(([key,dir])=>[globalThis[key],dir])
    const items=new Map()
    // 舍弃旧西陆题名，按实画中心而非道路端点定位。两处地志补点沿用合卷.js 的坐标。
    for(const book of [sheet,...volumes.map(([book])=>book)]){
      for(const i of book.reset||[])items.delete(i)
      for(const o of book.items)items.set(o.i,o)
    }
    const drawn=new Map([...items.values()].filter(o=>o.kind==='point').map(o=>[o.id,o]))
    const regions=plate.places.map(([name,x,y],i)=>{
      const {box,code}=lore.domains.find(d=>d.name===name)
      return {name,x,y,box,id:'dom_fj_'+code,i}
    })
    const places=[]
    for(const [key,node] of Object.entries(lore.nodes)){
      const plot=drawn.get(key)
      if(!plot&&!node.coord)continue
      const [x,y]=plot?[plot.x,plot.y]:node.coord
      const province=regions.find(d=>d.id==='dom_fj_'+node.id.split('_')[2])
      places.push({...node,x,y,domain:province?.name,type:node.type||plot?.type,major:plot?.major,
        aliases:[node.alias,plot?.alias,plot?.name].filter(Boolean).join(' ')})
    }
    const all=[...regions,...places]
    const byId=new Map(all.map(p=>[p.id,p]))
    const search=text=>{
      const q=text.trim().toLowerCase()
      if(!q)return regions
      const exact=[],matches=[],more=[]
      for(const p of all){
        if(p.name===q||p.id===q)exact.push(p)
        else if(p.name.includes(q))matches.push(p)
        else if(p.domain===q||p.aliases?.toLowerCase().includes(q))more.push(p)
      }
      return [...exact,...matches,...more]
    }
    return {sheet,volumes,tides,regions,places,byId,search,borders:plate.lines.map(d=>new Path2D(d))}
  }
  function ready(){
    return loading??=read().then(data=>atlas=data).catch(error=>{loading=null;throw error})
  }
  function here(){
    const node=atlas.byId.get(time?.node)
    if(node&&(!time.sect||node.name===time.sect))return node
    const matches=atlas.places.filter(p=>p.name===(time?.sect||time?.where))
    if(matches.length===1)return matches[0]
    const local=matches.filter(p=>p.domain===time?.domain)
    return local.length===1?local[0]:null
  }
  const stageHTML=near=>'<div class="faStage" '+(near?'':'tabindex="0" ')+
    'role="group" aria-label="'+(near?'当前位置附近':'拖动或用方向键平移，双指或正负号缩放，0 全览，斜杠查地名')+'">'+
    '<canvas width="1" height="1" aria-hidden="true"></canvas><div class="faMarks"></div></div>'
  function markPlaces(host,c,home,selected,near){
    const {s,W,H}=c
    const labels=[],used=[]
    const pos=p=>[W/2+(p.x-c.x)*s,H/2+(p.y-c.y)*s]
    // 窄屏整州入框时倍率仍不足 1，选州后也应能直接点到州内城镇。
    const crowded=c.overview||s<.65
    if(c.names&&crowded){
      const width=clamp(s*117,33,96)
      host.style.setProperty('--title-width',width+'px')
      host.style.setProperty('--province-ink','url("'+asset('州界/舒体.webp')+'")')
      const pins=[home,selected].filter(Boolean).map(pos)
      for(const p of atlas.regions){
        let [a,b]=pos(p)
        if(a<0||b<0||a>W||b>H)continue
        // 缩至全图时，州名让开所在地朱点。落点仍是原图坐标。
        for(const [u,v] of pins){
          if(Math.abs(a-u)<width*.43+11&&Math.abs(b-v)<width*.24+10)
            a=clamp(u+Math.sign(a-u||1)*(width*.43+11),width/2,W-width/2)
        }
        labels.push('<button type="button" data-map-id="'+p.id+'" class="faProvince" style="left:'+a+'px;top:'+b+
          'px"><i style="background-position:'+(p.i%4*100/3)+'% '+Math.floor(p.i/4)*25+'%"></i><span class="assist">'+esc(p.name)+'</span></button>')
      }
    }
    const candidates=[]
    for(const p of atlas.places){
      if(p!==home&&p!==selected&&(!c.names||crowded||s<3&&!p.major))continue
      const [a,b]=pos(p)
      if(a<8||b<8||a>W-8||b>H-8)continue
      const rank=p===selected?0:p===home?1:p.major?2:p.type==='聚落'?3:4
      candidates.push({a,b,p,rank})
    }
    const within=(x,y,w,h)=>x>=w+3&&x<=W-w-3&&y>h+2&&y<H-h-2&&
      !(near&&y<h+64&&(x<w+47||x>W-w-113))&&
      !used.some(([u,v,r,t])=>Math.abs(x-u)<w+r+4&&Math.abs(y-v)<h+t+4)
    for(const {a,b,p,rank} of candidates.sort((a,b)=>a.rank-b.rank)){
      const flag=rank<2
      if(!flag&&!within(a,b,6,6))continue
      let tag=''
      if(!crowded&&c.names){
        const w=p.name.length*(flag?10:8.5)+(flag?12:4),h=flag?16:12
        const offsets=[[0,flag?-38:-23],[0,flag?38:23],[w+13,0],[-w-13,0]]
        for(const [u,v] of offsets){
          const x=clamp(a+u,w+4,W-w-4),y=b+v
          if(!within(x,y,w,h)||Math.abs(y-b)<h&&Math.abs(x-a)<w+5)continue
          if(!flag&&candidates.some(q=>q.p!==p&&Math.abs(x-q.a)<w+6&&Math.abs(y-q.b)<h+5))continue
          used.push([x,y,w,h])
          tag='<span style="left:calc(50% + '+(x-a)+'px);top:calc(50% + '+(y-b)+'px)">'+esc(p.name)+'</span>'
          break
        }
      }
      if(!tag&&!flag&&s<4)continue
      used.push([a,b,flag?12:7,flag?12:7])
      const own=p===home
      labels.push('<button type="button" data-map-id="'+p.id+'" class="faMark'+(own?' faHere':flag?' faChosen':'')+
        '" style="left:'+a+'px;top:'+b+'px" aria-label="'+(own?'当前位置，':'')+esc(p.name)+'"'+(own?' aria-current="location"':'')+'>'+tag+'</button>')
    }
    host.innerHTML=labels.join('')
  }
  function viewport(stage,home,near,select,updated){
    const canvas=stage.querySelector('canvas'),marks=stage.querySelector('.faMarks')
    const sheet=atlas.sheet
    const c={W:0,H:0,dpr:1,x:0,y:0,s:1,borders:false,names:true}
    const painter=createFolioPainter(canvas,c,near,atlas,asset,port.fullMap)
    let focus=near?home:null,free=false,active=null,tick=0
    const fit=()=>Math.min(Math.max(1,c.W-10)/sheet.w,Math.max(1,c.H-10)/sheet.h)
    const wheel=near?null:FanjieWater.wheel({
      scale:()=>c.s,min:fit,max:48,zoom,rate:.0021,limit:350
    })
    function update(){
      tick=0
      if(!c.W||!c.H)return
      const min=fit()
      if(!free){
        if(!focus||focus.box){
          const [l,t,r,b]=focus?.box||[sheet.l,sheet.t,sheet.l+sheet.w,sheet.t+sheet.h]
          c.x=(l+r)/2;c.y=(t+b)/2
          c.s=focus?Math.max(min,Math.min(c.W/(r-l),c.H/(b-t))*.92):min
        }else{
          c.x=focus.x;c.y=focus.y
          c.s=near?clamp(c.W/81,9,12):clamp(c.W/81,9.5,19)
        }
      }
      c.s=clamp(c.s,min,48)
      c.overview=!near&&c.s<=min*1.0001
      if(!near){
        const u=Math.min(sheet.w/2,c.W*.4/c.s),v=Math.min(sheet.h/2,c.H*.4/c.s)
        c.x=clamp(c.x,sheet.l+u,sheet.l+sheet.w-u)
        c.y=clamp(c.y,sheet.t+v,sheet.t+sheet.h-v)
      }
      painter.now()
      markPlaces(marks,c,home,active,near)
      updated?.(c.s/min,c.s>=48)
    }
    function schedule(){
      if(!tick)tick=requestAnimationFrame(update)
    }
    function resize({width,height}){
      if(!stage.isConnected)return
      const dpr=Math.min(devicePixelRatio||1,2)
      if(width===c.W&&height===c.H&&dpr===c.dpr)return
      wheel?.stop()
      // 手动缩放后隐藏州域目录会改变画布高度。保持相对于全览的倍率，转屏同理。
      const ratio=free&&c.W&&c.H?c.s/fit():0
      c.W=width;c.H=height;c.dpr=dpr
      // 全览目录出现时先按新尺寸重置基准，避免下一帧重绘前的放大沿用旧比例。
      if(!near&&!free&&!focus)c.s=fit()
      if(ratio&&width&&height)c.s=clamp(ratio*fit(),fit(),48)
      canvas.width=Math.round(width*c.dpr)
      canvas.height=Math.round(height*c.dpr)
      schedule()
    }
    const observer=new ResizeObserver(([entry])=>resize(entry.contentRect))
    observer.observe(stage)
    function center(p,detail=false){
      wheel?.stop()
      focus=p;active=detail?p:null;free=false
      schedule()
    }
    function zoom(factor,[x,y]=[c.W/2,c.H/2],[u,v]=[x,y]){
      free=true
      const s=clamp(c.s*factor,fit(),48)
      c.x+=(x-c.W/2)/c.s-(u-c.W/2)/s
      c.y+=(y-c.H/2)/c.s-(v-c.H/2)/s
      c.s=s
      schedule()
    }
    let drag=false
    stage.onclick=e=>{
      if(drag&&e.detail)return
      const id=e.target.closest('[data-map-id]')?.dataset.mapId
      if(id)select(atlas.byId.get(id))
    }
    if(!near){
      const pointers=new Map()
      let rect
      const xy=e=>[e.clientX-rect.left,e.clientY-rect.top]
      const span=()=>{
        const [[a,b],[x,y]]=[...pointers.values()]
        return {mid:[(a+x)/2,(b+y)/2],size:Math.max(1,Math.hypot(a-x,b-y))}
      }
      stage.onpointerdown=e=>{
        wheel.stop()
        if(e.button!==0||pointers.size>=2)return
        if(!pointers.size){
          drag=false
          rect=stage.getBoundingClientRect()
        }
        pointers.set(e.pointerId,xy(e))
        if(pointers.size===2)drag=true
      }
      stage.onpointermove=e=>{
        if(!pointers.has(e.pointerId))return
        if(!e.buttons&&e.pointerType==='mouse'){pointers.clear();return}
        const prev=pointers.get(e.pointerId),next=xy(e)
        if(!drag&&Math.hypot(next[0]-prev[0],next[1]-prev[1])<5)return
        drag=true
        stage.setPointerCapture(e.pointerId)
        stage.classList.add('faDrag')
        const from=pointers.size===2&&span()
        pointers.set(e.pointerId,next)
        if(from){
          const to=span()
          zoom(to.size/from.size,from.mid,to.mid)
        }else zoom(1,prev,next)
      }
      stage.onpointercancel=stage.onpointerup=e=>{
        pointers.delete(e.pointerId)
        if(!pointers.size)stage.classList.remove('faDrag')
      }
      // 手指从题名开始拖动时，原按钮会先丢失隐式捕获，勿中断画布的新捕获。
      stage.onlostpointercapture=e=>{if(e.target===stage)stage.onpointerup(e)}
      stage.addEventListener('wheel',e=>{
        const r=stage.getBoundingClientRect()
        wheel.spin(e,[e.clientX-r.left,e.clientY-r.top])
      },{passive:false})
      stage.ondblclick=e=>{
        if(e.target.closest('button'))return
        const r=stage.getBoundingClientRect()
        zoom(2,[e.clientX-r.left,e.clientY-r.top])
      }
    }
    return {center,resize:()=>resize(stage.getBoundingClientRect()),
      zoom(...args){wheel?.stop();zoom(...args)},toggle(key){c[key]=!c[key];schedule();return c[key]},
      destroy(){wheel?.stop();observer.disconnect();cancelAnimationFrame(tick);painter.destroy()}}
  }
  function page(){
    return '<div class="nearAtlas">'+stageHTML(true)+
      '<span class="faNorth" aria-hidden="true">北<i></i></span>'+
      '<button type="button" data-map-open aria-haspopup="dialog">'+icon('zoom')+'全图</button>'+
      '<p role="status" class="faWait">山川入卷…</p></div>'
  }
  function mount(hero){
    small?.destroy();small=null
    time=hero?.time
    const root=document.querySelector('.nearAtlas')
    if(!root)return
    const wait=root.querySelector('.faWait')
    root.querySelector('[data-map-open]').onclick=()=>open()
    ready().then(()=>{
      if(!root.isConnected)return
      const p=here()
      if(!p){wait.textContent='此地尚未标入舆图，可在全图中查找。';return}
      wait.hidden=true
      small=viewport(root.querySelector('.faStage'),p,true,p=>open(p.id))
    }).catch(()=>{wait.textContent='图籍未能展开，请检查地图目录后重试。'})
  }
  function tool(action,symbol,text,title){
    return '<button type="button" data-ma="'+action+'" aria-label="'+title+'" title="'+title+'">'+icon(symbol)+'<span>'+text+'</span></button>'
  }
  function open(target=''){
    if(full){full.jump?.(target);return}
    const previous=document.activeElement
    const dialog=document.createElement('dialog')
    dialog.className='folioAtlas'
    dialog.setAttribute('aria-label','凡界舆图')
    dialog.innerHTML='<header><h2>凡界舆图</h2>'+
      '<div class="faSearch">'+icon('search')+
      '<input type="search" name="map-location" autocomplete="off" spellcheck="false" aria-label="查地名或州域" placeholder="查地名、州域…" aria-controls="faResults">'+
      '<div id="faResults" hidden></div></div>'+tool('close','close','收起','收起全图')+'</header>'+
      '<div class="faScene">'+stageHTML(false)+'<p role="status" class="faWait">山川入卷…</p>'+
      '<aside class="faLore" hidden aria-label="地志"></aside><div class="faIndex" hidden></div></div>'+
      '<footer>'+tool('here','pin','此地','定位至当前位置')+tool('fit','舆图','全览','返回全览')+
      tool('edges','hill','州界','显示或隐藏州界')+tool('titles','背景','地名','显示或隐藏地名')+
      '<div class="faScale">'+tool('minus','minus','','缩小')+'<output aria-label="缩放比例"></output>'+tool('plus','plus','','放大')+
      '</div></footer>'
    const find=k=>dialog.querySelector(k)
    const control=k=>find('[data-ma="'+k+'"]')
    const stage=find('.faStage'),input=find('input'),results=find('#faResults'),index=find('.faIndex'),aside=find('.faLore')
    const wait=find('.faWait')
    const active=full={dialog}
    let map,home
    function close(){dialog.close()}
    function clear(){
      results.hidden=true
      input.setAttribute('aria-expanded','false')
    }
    function choose(p){
      clear()
      input.value=''
      if(p&&!p.box){
        index.hidden=true
        aside.hidden=false
        aside.innerHTML='<div>'+tool('less','close','','收起地志')+'<span>'+esc([p.domain,p.type].filter(Boolean).join(' · '))+'</span>'+
          '<h3>'+esc(p.name)+'</h3></div>'+
          (p.art&&(port.fullMap||packed?.[p.art])?'<img src="'+esc(asset(p.art))+'" width="600" height="360" alt="'+esc(p.name)+'风物">':'')+
          '<p>'+esc(p.text||'此处暂未收录地志。')+'</p>'
        const img=aside.querySelector('img')
        if(img)img.onerror=()=>img.hidden=true
        aside.scrollTop=0
      }else aside.hidden=true
      map.center(p,!!p&&!p.box)
      stage.focus({preventScroll:true})
    }
    function suggest(q){
      const choices=atlas.search(q).slice(0,30)
      results.innerHTML=choices.length?choices.map(p=>'<button type="button" data-to="'+p.id+'">'+
        esc(p.name)+'<small>'+esc(p.domain?[p.domain,p.type].filter(Boolean).join(' · '):'州域')+'</small></button>').join(''):
        '<p role="status">未找到此地，请换个地名。</p>'
      results.scrollTop=0
      results.hidden=false
      input.setAttribute('aria-expanded','true')
    }
    function jump(value){
      if(!value){choose(null);return}
      const match=atlas.byId.get(value)||atlas.search(value).find(p=>p.name===value)
      if(match)choose(match)
      else{input.value=value;input.focus();suggest(value)}
    }
    control('close').onclick=close
    const restore=port.expandAtlas()
    dialog.onclose=()=>{
      map?.destroy()
      dialog.remove()
      restore()
      full=null
      if(previous?.isConnected)previous.focus({preventScroll:true})
      else document.querySelector('[data-map-open]')?.focus({preventScroll:true})
    }
    dialog.onkeydown=e=>e.stopPropagation()
    input.disabled=true
    document.body.append(dialog)
    dialog.showModal()
    stage.focus({preventScroll:true})
    ready().then(()=>{
      if(!dialog.open)return
      home=here()
      active.jump=jump
      wait.hidden=true
      input.disabled=false
      control('here').disabled=!home
      control('edges').setAttribute('aria-pressed','false')
      control('titles').setAttribute('aria-pressed','true')
      index.innerHTML=atlas.regions.map(p=>'<button type="button" data-to="'+p.id+'">'+esc(p.name)+'</button>').join('')
      map=viewport(stage,home,false,choose,(factor,max)=>{
        control('plus').disabled=max
        control('minus').disabled=factor<=1.0001
        find('output').textContent=Math.round(factor*100)+'%'
        index.hidden=factor>1.0001||!aside.hidden
      })
      dialog.onclick=e=>{
        const b=e.target.closest('button')
        if(!e.target.closest('.faSearch'))clear()
        if(b?.dataset.to)choose(atlas.byId.get(b.dataset.to))
        switch(b?.dataset.ma){
          case 'fit':choose(null);break
          case 'here':choose(home);break
          case 'less':
            aside.hidden=true
            // 先让画布接收新尺寸，再交还键盘焦点。同帧的方向键不应按旧画布平移。
            map.resize()
            stage.focus({preventScroll:true})
            break
          case 'plus':map.zoom(1.5);break
          case 'minus':map.zoom(1/1.5);break
          case 'edges':b.setAttribute('aria-pressed',String(map.toggle('borders')));break
          case 'titles':b.setAttribute('aria-pressed',String(map.toggle('names')));break
        }
      }
      input.oninput=input.onfocus=input.onclick=()=>suggest(input.value)
      dialog.onfocusin=e=>{if(!e.target.closest('.faSearch'))clear()}
      dialog.onkeydown=e=>{
        e.stopPropagation()
        if(e.isComposing||e.altKey||e.ctrlKey||e.metaKey)return
        if(e.key==='Escape'){
          e.preventDefault()
          if(results.hidden)close()
          else{clear();stage.focus({preventScroll:true})}
          return
        }
        if(e.target.closest('.faSearch')){
          if(e.key==='Enter'&&e.target===input){e.preventDefault();results.querySelector('button')?.click()}
          if(e.key==='ArrowDown'||e.key==='ArrowUp'){
            e.preventDefault()
            const list=[input,...results.querySelectorAll('button')]
            list[(list.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)+list.length)%list.length].focus()
          }
          return
        }
        if(e.key==='/'){e.preventDefault();input.focus();return}
        if(e.target.closest('.faLore'))return
        const arrows={ArrowLeft:[74,0],ArrowRight:[-74,0],ArrowUp:[0,74],ArrowDown:[0,-74]}
        if(arrows[e.key])map.zoom(1,[0,0],arrows[e.key])
        else if(['+','='].includes(e.key))map.zoom(1.5)
        else if(e.key==='-')map.zoom(1/1.5)
        else if(['0','Home'].includes(e.key))choose(null)
        else return
        e.preventDefault()
      }
      jump(target)
    }).catch(()=>{wait.textContent='图籍未能展开，请检查地图目录后重试。'})
  }
  return {page,mount,open}
})()
;
// 传闻沿用坊间传闻图册，来讯只读同一候选已经送达的主线。消息页不写入存档。
const newsView=(()=>{
  const kinds=['全部','联络','传闻'],size=4
  const subjects=['灵气潮汐','航路异闻','妖兽异动','素材奇遇','民间悬赏','坊市集会','秘境传闻','通缉逃犯','宝物现世','古迹奇谭','市井见闻']
  const clean=x=>typeof x==='string'?x.trim():''
  function stamp(t){
    // 与修仙历的时辰、月长一致，只比较先后，不以本机日期推算流传期。
    const hour=[...'子丑寅卯辰巳午未申酉戌亥'].findIndex(k=>t?.时辰===k+'时')
    if(hour<0||![t.年,t.月,t.日,t.秒].every(Number.isSafeInteger)||t.年<1||t.月<1||t.月>12||
      t.日<1||t.日>[31,28,31,30,31,30,31,31,30,31,30,31][t.月-1]||t.秒<0||t.秒>=7200)return NaN
    return (((t.年*12+t.月)*32+t.日)*12+hour)*7200+t.秒
  }
  function rows(save,list=[],story=''){
    const delivered=save?.联络?.上轮
    const refs=Array.isArray(delivered)?delivered.filter(x=>x?.人物ID&&clean(x.称呼)&&clean(x.渠道)):[]
    const prefix=x=>'【'+x.称呼+' · '+x.渠道+'】'
    const lines=clean(story).split(/\r?\n/)
    const contacts=refs.map(x=>{
      const label=prefix(x),found=lines.filter(line=>line.startsWith(label))
      // 不从上一条相似的称呼或私下切镜猜原文。重复、缺正文时只列通知。
      const line=found.length===1&&refs.filter(r=>prefix(r)===label).length===1?found[0].slice(label.length).trim():''
      const channel=x.渠道
      const people=list.filter(p=>p.id===x.人物ID)
      return {id:'contact-'+x.人物ID,group:'联络',title:x.称呼,topic:channel,
        person:people.length===1?people[0].id:'',body:line.length<=600&&!/[<>]/.test(line)?line:''}
    })
    const now=stamp(save?.时间),pool=save?.传闻?.条目
    const reports=(Array.isArray(pool)?pool:[]).filter(r=>r?.heardByPlayer===true&&
      ['流传中','已解决'].includes(r.status)&&stamp(r.published)<=now&&now<stamp(r.expires)&&clean(r.text))
      .sort((a,b)=>stamp(b.published)-stamp(a.published))
      .map(r=>{
        const origin=clean(r.originName),title=clean(r.title),prefix=origin+'·'+title+'。'
        const text=clean(r.text),date=r.published
        return {id:'rumor-'+r.id,group:'传闻',title:title||'坊间传闻',topic:clean(r.kind),
          body:origin&&title&&text.startsWith(prefix)?text.slice(prefix.length).trim():text,
          origin,originNodeId:clean(r.originNodeId),scope:clean(r.spreadScope),solved:r.status==='已解决',
          published:date.年+'年'+date.月+'月'+date.日+'日'}
      })
    return contacts.concat(reports)
  }
  function restore(params){
    const old=params.get('world'),group=params.get('newsKind')
    const legacy=['传闻','联络'].includes(old)
    const previous=old==='传闻'?[['pine','rumor-pine'],['market','rumor-market']]:
      old==='联络'?[['letter0','contact-ji'],['letter1','contact-xu']]:[]
    const item=previous.find(([note])=>note===params.get('note'))?.[1]
    return {...(legacy&&{world:'消息'}),newsKind:legacy?old:kinds.includes(group)?group:'全部',
      newsQuery:(params.get('newsQuery')||'').slice(0,48),newsId:(params.get('newsId')||item||'').slice(0,128)}
  }
  // 原文只在当前页面使用。回复草稿留在内存，不写到书签或同名人物身上。
  const drafts=new Map()
  let all=[],cast=[],visible=[],active,first,editing=''
  const readonly=()=>historical()||view.scene==='fight'
  const sender=x=>x.person&&cast.find(p=>p.id===x.person)
  const reference=x=>[view.scene,x.id,x.topic,x.body].join('\n')
  function filter(){
    const q=view.newsQuery.trim().toLowerCase()
    visible=all.filter(x=>(view.newsKind==='全部'||view.newsKind===x.group)&&
      [x.title,x.topic,x.origin,x.body,x.scope,x.solved?'已解决':''].some(s=>s?.toLowerCase().includes(q)))
    const index=Math.max(0,visible.findIndex(x=>x.id===view.newsId))
    first=index-index%size
    active=visible[index]
    if(view.newsId&&view.newsId!==active?.id)view.newsId=''
  }
  function page(list,save,story){
    save=model.news;story=model.story
    cast=list
    all=rows(save,list,story)
    const choices=kinds.map(k=>button('newsKind:'+k,k+'<small>'+(k==='全部'?all.length:all.filter(x=>x.group===k).length)+'</small>',isOn(view.newsKind===k))).join('')
    return '<section class="newsDesk" aria-label="传闻与联络">'+
      '<div class="newsTools"><nav class="choices" aria-label="消息分类">'+choices+'</nav>'+
      '<label class="search">'+icon('search')+'<input id="newsSearch" type="search" name="newsSearch" autocomplete="off" maxlength="48" aria-label="搜索消息" placeholder="搜索消息…" value="'+esc(view.newsQuery)+'"></label></div>'+
      '<div class="newsBody">'+body()+'</div></section>'
  }
  function miniature(x){
    const i=subjects.indexOf(x.topic),n=i<0?11:i
    return '<span class="newsMini" aria-hidden="true" style="--nx:'+n%3*50+'%;--ny:'+Math.floor(n/3)*100/3+'%"></span>'
  }
  function entry(x,i){
    const p=sender(x),art=x.group==='传闻'?miniature(x):p?avatar(p):icon('联络')
    const subtitle=x.origin||x.topic
    const status=x.solved?'<em>已解</em>':''
    return button('newsPick:'+i,'<span class="newsThumb">'+art+'</span><span class="newsTitle"><b>'+esc(x.title)+'</b><small>'+esc(subtitle)+'</small></span>'+status,
      isOn(x===active)+' aria-controls="newsSheet"','newsEntry')
  }
  function pager(){
    if(visible.length<=size)return ''
    const end=first+size>=visible.length
    return '<nav class="newsPager" aria-label="消息翻页">'+
      smallButton('newsPage:prev','right','上一页',first?'':'disabled')+
      '<span>'+(first/size+1)+' / '+Math.ceil(visible.length/size)+'</span>'+
      smallButton('newsPage:next','right','下一页',end?'disabled':'')+'</nav>'
  }
  function empty(){
    const text=view.newsQuery?'没有找到相符的消息。':
      view.newsKind==='联络'?'本楼没有送达的来讯。':view.newsKind==='传闻'?'眼下没有听过的传闻。':'尚无来讯或传闻。'
    return '<div class="newsEmpty"><span class="newsBird" aria-hidden="true"></span><p role="status">'+text+'</p>'+
      (view.newsQuery?button('newsClear','清空搜索'):'')+'</div>'
  }
  function body(){
    filter()
    if(!active)return empty()
    return '<div class="newsIndex"><nav aria-label="消息目录">'+visible.slice(first,first+size).map((x,i)=>entry(x,first+i)).join('')+'</nav>'+pager()+'</div>'+
      '<article id="newsSheet" aria-live="polite" aria-atomic="true">'+detail(active)+'</article>'
  }
  function intent(x){
    if(readonly())return
    if(x.group==='传闻'){
      if(!x.solved)return ['打听','我想打听'+(x.origin?'从'+x.origin+'传来的':'')+'「'+x.title+'」一事。']
    }else if(x.topic==='青鸟信驿')return ['取信','我想去青鸟信驿领取'+x.title+'寄来的信。']
    else if(x.topic==='亲访'){
      if(/候见|等候|等你/.test(x.body))return ['应见','我去迎一迎正在等候的'+x.title+'。']
      return ['询问','我想问问'+x.title+'来访时留下了什么话。']
    }else return ['回讯']
  }
  function detail(x){
    const rumor=x.group==='传闻',p=sender(x),option=intent(x)
    const status=rumor?(x.solved?'已解决':'待查证'):x.topic==='青鸟信驿'?'待领取':x.topic==='亲访'?'来访通知':'已送达'
    const sign=rumor?'传闻':x.topic==='青鸟信驿'?'信驿':x.topic==='亲访'?'来访':'来讯'
    const art=rumor?miniature(x):'<span class="newsBird" aria-hidden="true"></span>'
    // 校录器已转义人物展示字段。MVU 引用和正文在此单独转义。
    const meta=rumor?[esc(x.topic),x.scope&&esc(x.scope)+'流传']:[esc(p?.relation),esc(x.topic)]
    const line=meta.filter(Boolean).join('　')
    const origin=rumor?esc(x.origin):p?.title
    let links=''
    if(p&&/^[\w-]+$/.test(p.id))links+=button('visit:'+p.id,icon('详情')+'人物')
    if(rumor&&(x.originNodeId||x.origin)&&typeof worldAtlas!=='undefined')links+=button('newsAction:atlas',icon('舆图')+'舆图')
    if(option)links+=button('newsAction:act',option[0],option[1]?'':'aria-expanded="false" aria-controls="newsCompose"','newsMain')
    const foot=historical()?'本楼只供回看':view.scene==='fight'?'交锋后再处理':''
    if(option&&!option[1]&&editing===reference(x))queueMicrotask(()=>{
      if(active===x&&view.world==='消息')compose(true,false)
    })
    return '<div class="newsStory" tabindex="0" role="region" aria-label="消息正文">'+
      '<header><span class="newsSeal">'+sign+'</span><div><h3>'+esc(x.title)+'</h3><span>'+line+'</span></div>'+art+'</header>'+
      '<p>'+esc(x.body||'来讯内容请查看本楼正文。')+'</p>'+
      '<div class="newsSource">'+(origin?'<span>'+(rumor?icon('pin'):'')+origin+'</span>':'')+
      (x.published?'<time>'+esc(x.published)+'</time>':'')+'</div></div>'+
      '<footer><span class="newsState">'+status+'</span>'+(foot?'<small>'+foot+'</small>':'')+links+'</footer>'+
      (option&&!option[1]?'<div id="newsCompose" hidden></div>':'')
  }
  function compose(open,focus=true){
    const el=book.querySelector('#newsCompose')
    if(!el)return
    const control=book.querySelector('[data-key="newsAction:act"]')
    control.setAttribute('aria-expanded',String(open))
    el.hidden=!open
    editing=open?reference(active):''
    if(!open){el.replaceChildren();control.focus({preventScroll:true});return}
    const key=reference(active)
    el.innerHTML='<label for="newsText">回讯给'+esc(active.title)+'</label>'+
      '<textarea id="newsText" name="newsText" rows="4" maxlength="300" placeholder="写下想说的话…">'+esc(drafts.get(key)||'')+'</textarea>'+
      '<div>'+button('newsAction:cancel','取消')+button('newsAction:fill','填入','','newsMain')+'</div>'
    const input=el.querySelector('textarea')
    input.oninput=()=>{drafts.set(key,input.value);input.setCustomValidity('')}
    input.onkeydown=e=>{if(e.key==='Escape'&&!e.isComposing){e.preventDefault();compose(false)}}
    if(focus)input.focus()
  }
  function search(value){
    view.newsQuery=value.slice(0,48)
    view.newsId=''
    book.querySelector('.newsBody').innerHTML=body()
    $('#notice').textContent='找到 '+visible.length+' 条消息'
    reflect()
  }
  function activate(action,arg){
    if(view.world!=='消息'||view.fold)return
    if(action==='newsKind'&&kinds.includes(arg)){
      view.newsKind=arg;view.newsId=''
      draw('newsKind:'+arg)
    }else if(action==='newsClear'){
      const input=book.querySelector('#newsSearch')
      input.value='';search('');input.focus()
    }else if(action==='newsPick'||action==='newsPage'){
      const i=action==='newsPick'?Number(arg):first+(arg==='prev'?-size:size)
      if(!visible[i])return
      view.newsId=visible[i].id
      draw('newsPick:'+i)
    }else if(action==='newsAction'&&active){
      if(arg==='atlas'&&typeof worldAtlas!=='undefined'){worldAtlas.open(active.originNodeId||active.origin);return}
      const option=intent(active)
      if(!option)return
      if(arg==='act'){
        if(option[1])fillActionDraft(option[1])
        else compose(true)
      }else if(arg==='cancel')compose(false)
      else if(arg==='fill'&&!option[1]){
        const input=book.querySelector('#newsText')
        if(!input)return
        const message=input.value.trim()
        if(!message){input.setCustomValidity('请先写下回讯。');input.reportValidity();return}
        drafts.delete(reference(active))
        compose(false)
        fillActionDraft('我想给'+active.title+'回讯：“'+message.replace(/[\r\n]+/g,' ')+'”')
      }
    }
  }
  return {rows,restore,page,activate,search}
})()
;
function workshop([p]){
  const all=p.recipes||[]
  if(!all.length)return heading('制造')+'<p class="empty">尚未习得配方。</p>'
  const skills=[...new Set(all.map(r=>r.skill))]
  if(!skills.includes(view.craft))view.craft=skills[0]
  const n=all.filter(r=>r.skill===view.craft).length
  if(view.design>=n)view.design=0
  return '<div class="workshop"><nav aria-label="制造技艺" class="choices">'+skills.map(k=>
    button('work:'+k,k+'<small>'+all.filter(r=>r.skill===k).length+'</small>',isOn(view.craft===k))
  ).join('')+'</nav>'+study.recipe(p,view.design,true)+'</div>'
}
const worldPages={舆图:worldAtlas.page,历练:quests,消息:newsView.page,制造:workshop,战况:battleView.page}
function worldMenu(){
  return '<nav aria-label="山河见闻" class="world">'+Object.keys(worldPages).map(k=>
    button('world:'+k,icon(k)+k,expanded(view.world===k),view.scene==='fight'&&k==='战况'?'lit':'')
  ).join('')+'</nav>'
}
function region(list){
  if(view.world==='战况')return '<section class="interior region battleRegion" aria-label="战况">'+battleView.page(list)+'</section>'
  return `<section class="interior region" aria-label="${view.world}">${worldPages[view.world](list)}
    <div class="back">${button('back',icon('up')+'收起'+view.world+'，返回人物')}</div></section>`
}
;
const elements=['金','木','水','火','土']
const rootLabel=s=>s?('零单双三四五'[s.length]+'灵根'):'未检测'
const register=(()=>{
  const read=(p,path)=>path.split('.').reduce((v,k)=>v[k],p)
  function write(p,path,value){
    const keys=path.split('.'),key=keys.pop()
    keys.reduce((v,k)=>v[k],p)[key]=value
  }
  function fields(p){
    const entries=[]
    let group='人物'
    const field=(path,label,kind='text',max=32,min=0,step=1)=>entries.push({group,path,label,kind,max,min,step})
    const number=(path,label,max=999999999,min=0,step=1)=>field(path,label,'number',max,min,step)
    const prose=(path,label,max=300)=>field(path,label,'textarea',max)
    field('name',p.id==='su'?'姓名':'称呼','text',p.id==='su'?16:32)
    if(p.race)field('race','种族','text',12)
    if(p.rank)field('rank','境界','text',16)
    if(p.id==='su'||p.title)prose('title','身份（可留空，每行一项，首行显示在正面）',600)
    if(p.age){number('age.0','年龄');number('age.1','寿命',999999999,1)}
    if(p.apparent!=null)number('apparent','外观年龄')
    if(p.favor!=null)number('favor','好感度',100,-100)
    prose('story',p.id==='su'?'身世与经历':'已见片段',1000)
    if(p.appearance)prose('appearance','外貌',600)
    if(p.clothes)prose('clothes','着装',600)
    for(const key of Object.keys(p.publicFacts||{}))prose('publicFacts.'+key,key,600)
    if(p.meters||p.status){
      group='状态'
      if(p.meters){
        ;['当前气血','气血上限','当前灵气','灵气上限'].forEach((k,i)=>i%2===0&&number('meters.'+i,k,999999999,i%2))
        number('meters.4','修为进度（%）',100,0,.01)
      }
      if(p.status){field('status','叙述状态名','text',16);prose('statusText','状态说明')}
    }
    group='根基'
    if(p.elements&&!p.variant)field('elements','灵根','elements')
    if(p.body)field('body','体质名称','text',18)
    if(p.body)prose('bodyDesc','体质描述',180)
    if(p.body)prose('traitText','叙述词条',180)
    group='五维'
    if(p.stats)attributes.forEach((name,i)=>number('stats.'+i,name,9999))
    if(p.birth)attributes.forEach((name,i)=>number('birth.'+i,'先天'+name,9999))

    if(p.id!=='su')return entries
    group='修行'
    if(p.practice){
      for(const k of ['丹毒','天谴'])number('practice.'+k,k+'（%）',100,0,.01)
    }
    p.moves?.forEach(([type,name],i)=>prose('moves.'+i+'.2',name+' · 描述',1200))
    if(p.skills){
      group='技艺'
      for(const [type,skills] of Object.entries(p.skills))for(const k of Object.keys(skills))number('skills.'+type+'.'+k,k+'熟练度')
    }
    group='装备'
    p.gear?.forEach(([slot,name],i)=>{
      if(!name)return
      number('gear.'+i+'.4',name+' · 完整度（%）',100)
      prose('gear.'+i+'.2',slot+' · '+name+'描述')
    })
    group='行囊';number('purse','灵石')
    p.bag.forEach(([,name],i)=>{number('bag.'+i+'.2',name+'数量');prose('bag.'+i+'.3',name+'描述',1200)})
    group='随行'
    p.entourage.forEach((u,i)=>{
      const k='entourage.'+i+'.'
      field(k+'别名',u.名称+'称呼');prose(k+'描述',u.名称+'描述',600)
      if(u.类别==='灵兽')field(k+'rank',u.名称+'境界')
    })
    if(p.time&&!model.traveling){
      group='时地'
      number('time.year','年',999999,1)
      number('time.month','月',12,1);number('time.day','日',31,1);number('time.second','秒',7199)
      for(const [k,label] of Object.entries({hour:'时辰',weather:'天气',sect:'所在',where:'具体地点'}))field('time.'+k,label,'text',64)
    }
    return entries
  }
  function validate(f,v){
    if(f.kind==='number')return typeof v==='number'&&Number.isFinite(v)&&v>=f.min&&v<=f.max&&
      (f.step===1?Number.isInteger(v):Math.abs(v*100-Math.round(v*100))<1e-7)
    if(f.kind==='elements')return typeof v==='string'&&/^[金木水火土]{1,5}$/.test(v)&&new Set(v).size===v.length
    return typeof v==='string'&&v.length<=f.max&&(f.path==='title'||v.trim().length>0)
  }
  const sum=a=>a.reduce((n,x)=>n+x,0)
  function current(id){const data=model.people.find(p=>p.id===id);return {seed:data,data}}
  return {read,fields,validate,sum,current}
})()
function editForm(p,preferred){
  const source=register.current(p.id).data
  const schema=register.fields(source)
  const groups=[...new Set(schema.map(f=>f.group))]
  groups.splice(1,0,'立绘')
  const rootNote=view.trial&&p.elements?'（人物原有'+p.elements+'，预览组合未写入）':''
  const active=groups.includes(preferred)?preferred:groups[0]
  const renderField=f=>{
    const raw=register.read(source,f.path),v=escapeText(raw)
    const name=' name="'+f.path+'" autocomplete="off"'
    if(f.kind==='elements'){
      return '<fieldset class="selectRoot"><legend>灵根'+rootNote+'</legend>'+elements.map(k=>
        '<label><input type="checkbox" name="elements" value="'+k+'" '+(raw.includes(k)?'checked':'')+'>'+elementBadge(k)+'</label>').join('')+'</fieldset>'
    }
    const control=f.kind==='number'?
      '<input type="number" required inputmode="'+(f.step===1?'numeric':'decimal')+'"'+name+' value="'+v+'" min="'+f.min+'" max="'+f.max+'" step="'+f.step+'">':
      f.kind==='textarea'?'<textarea '+(f.path==='title'?'rows="3"':'required rows="2"')+name+' maxlength="'+f.max+'">'+v+'</textarea>':
      '<input type="text" required'+name+' maxlength="'+f.max+'" value="'+v+'">'
    return '<label class="field '+f.kind+'"><span>'+escapeText(f.label)+'</span>'+control+'</label>'
  }
  const nav=groups.map(k=>button('section:'+k,k,isOn(active===k))).join('')
  const pages=groups.map(k=>'<section class="editGrid" data-section="'+k+'" '+(k===active?'':'hidden')+'>'+
    (k==='立绘'?illustrations.form(p):(k==='根基'?lockedTraits(p):k==='状态'?fixedConditions(p):'')+
      schema.filter(f=>f.group===k).map(renderField).join(''))+'</section>').join('')
  return '<form id="editForm" novalidate><nav aria-label="编辑分组" class="sections">'+nav+'</nav>'+
    '<div class="scrollFields">'+pages+'</div><p id="editHelp" role="status">只修改本楼当前候选。程序生成的词条已锁定。</p>'+
    '<footer>'+button('reset','撤销编辑')+button('dismiss','取消')+'<button type="submit" class="apply">保存修改</button></footer></form>'
}
function switchSection(k){
  const form=document.querySelector('#editForm')
  for(const page of form.querySelectorAll('section[data-section]'))page.hidden=page.dataset.section!==k
  for(const b of form.querySelectorAll('nav button'))b.setAttribute('aria-pressed',b.dataset.key==='section:'+k)
  form.querySelector('.scrollFields').scrollTop=0
}
async function saveChanges(form,id,reset){
  const entry=register.current(id)
  const p=structuredClone(reset?entry.seed:entry.data)
  const schema=register.fields(p)
  function error(path,message){
    const f=schema.find(x=>x.path===path)
    switchSection(f.group)
    const input=form.querySelector('[name="'+path+'"]')
    input.setAttribute('aria-invalid','true')
    input.setAttribute('aria-describedby','editHelp')
    input.focus()
    form.querySelector('#editHelp').textContent=message
    return false
  }
  const data=new FormData(form),changes={}
  for(const f of schema){
    const field=form.querySelector('[name="'+f.path+'"]')
    const raw=data.get(f.path)
    const v=f.kind==='elements'?data.getAll(f.path).join(''):f.kind==='number'?field.valueAsNumber:raw.trim()
    const old=register.read(p,f.path)
    if(f.kind==='elements'?v.length===old.length&&[...v].every(k=>old.includes(k)):f.kind==='number'?v===old:raw===(old??''))continue
    if(!register.validate(f,v)){
      const issue=f.kind==='elements'?'请至少选一种灵根。':f.kind==='number'?
        f.label+'须在 '+num(f.min)+' 至 '+num(f.max)+' 之间，'+(f.step===1?'请填整数。':'最多两位小数。'):f.label+'不能为空。'
      return error(f.path,issue)
    }
    changes[f.path]=v
  }
  if(!Object.keys(changes).length)return '资料未变。'
  return persist(id,{type:'edit',fields:changes})
}
;
// 相对取景位置按可拖动的余量保存，原图和大图都不裁切。
function cropStyle(pos){
  return '--fx:'+pos.x+'%;--fy:'+pos.y+'%;--fz:'+pos.z
}
function cropDefaults(face,ally=false){
  const card={x:50,y:ally?50:face?.custom?35:6,z:1}
  const avatar={x:50,y:ally?50:30,z:1}
  if(face&&!face.custom&&face.zoom>1){
    avatar.z=face.zoom
    avatar.x=(face.zoom*face.x-50)/(face.zoom-1)
    avatar.y=(face.zoom*1.25*face.y-45)/(face.zoom*1.25-1)
  }
  return {card,avatar}
}
// 试画只引用画位。与上传图共用两套取景，原图不写入人物资料。
function cropImage(face,mode){
  const style=' style="'+cropStyle(face.crop[mode])+'"'
  return face.src?'<img'+style+' width="256" height="256" draggable="false" alt="" src="'+face.src+'">':
    '<span class="artSample" data-print="'+face.sample+'"'+style+'></span>'
}
const illustrations=(()=>{
  const defaults={...valley.portraits},panel=document.querySelector('#inspect')
  // 《随行四景》各自的头像起始取景。新上传的图从正中开始。
  const sampleHeads=[{x:86,y:40,z:2.7},{x:73,y:0,z:2.7},{x:73,y:0,z:3},{x:81,y:1,z:3}]
  const companions=new Map(escortCatalog.map(u=>[u.id,sampleHeads[u.画位]?u.画位:null]))
  const formats=['image/png','image/jpeg','image/webp','image/avif']
  let db, draft=null
  function show(id,record){
    const old=valley.portraits[id]
    if(old?.blob)URL.revokeObjectURL(old.src)
    // 兼容早期仅保存 Blob 的换图记录。调整内置图时只存取景参数。
    const blob=record instanceof Blob?record:record?.blob
    const src=blob?URL.createObjectURL(blob):defaults[id]?.src
    if(record?.sample!=null&&record.sample===companions.get(id)&&!blob){
      valley.portraits[id]={sample:record.sample,crop:record.crop,custom:true}
    }else if(record&&src){
      const crop=record.crop||cropDefaults({custom:true})
      valley.portraits[id]={src,blob,crop,custom:true}
    }else if(defaults[id])valley.portraits[id]=defaults[id]
    else delete valley.portraits[id]
  }
  const ready=new Promise(resolve=>{
    try{
      const request=indexedDB.open('山河人物志·立绘/'+port.scope,1)
      request.onupgradeneeded=()=>request.result.createObjectStore('portraits')
      request.onblocked=request.onerror=()=>resolve()
      request.onsuccess=()=>{
        db=request.result
        db.onversionchange=()=>{db.close();db=null}
        const tx=db.transaction('portraits'),cursor=tx.objectStore('portraits').openCursor()
        const ids=new Set([...valley.sample('walk',false,true).map(p=>p.id),...companions.keys()])
        cursor.onsuccess=()=>{
          const c=cursor.result
          if(!c)return
          const blob=c.value instanceof Blob?c.value:c.value?.blob
          if((ids.has(c.key)||/^guest\d+$/.test(c.key))&&(blob instanceof Blob?formats.includes(blob.type):!!c.value?.crop))show(c.key,c.value)
          c.continue()
        }
        tx.oncomplete=tx.onabort=()=>resolve()
      }
    }catch{resolve()}
  })
  function store(id,blob){
    if(!db)return Promise.resolve(false)
    return new Promise(resolve=>{
      try{
        const tx=db.transaction('portraits','readwrite'),s=tx.objectStore('portraits')
        tx.oncomplete=()=>resolve(true)
        tx.onabort=()=>resolve(false)
        if(blob)s.put(blob,id)
        else s.delete(id)
      }catch{resolve(false)}
    })
  }
  function release(){
    if(draft?.url)URL.revokeObjectURL(draft.url)
    draft=null
  }
  const fit=(n,a,b)=>Math.max(a,Math.min(n,b))
  function origin(face,ally){
    const ratio=panel.ownerDocument.querySelector('.likeness')
    return {src:face?.src,blob:face?.blob,sample:face?.sample,crop:structuredClone(face?.crop||cropDefaults(face,ally)),
      ratio:ally?1:ratio?.clientHeight?ratio.clientWidth*1.06/ratio.clientHeight:.94}
  }
  function form(p,fallback='',frame=''){
    release()
    const face=publicFace(p),ally=!!fallback
    draft={id:p.id,ally,frame,hiddenLook:p.hiddenLook,fallback:fallback||imageTag(valley.shadow(p),'默认剪影','shadowPreview'),
      url:'',pending:false,changed:false,reading:false,mode:'card',...origin(face,ally)}
    return '<div class="artPicker"><div class="artPreview">'+picker()+'</div>'+
      '<div class="artSource"><label for="localArt">'+(face?'更换':'上传')+'立绘</label>'+
      '<input id="localArt" name="portraitFile" autocomplete="off" type="file" accept="'+formats.join(',')+'">'+
      '<small id="artHelp" role="status">支持 PNG、JPG、WebP、AVIF。放大查看时保留原图。</small>'+
      '<div class="artActions">'+(ally&&Number.isInteger(companions.get(p.id))?button('sampleArt','试用示例画'):'')+
      (face?.custom?button('defaultArt',defaults[p.id]&&!p.hiddenLook?'恢复原图':'移除立绘'):'')+
      button('cancelArt','撤销调整','hidden')+'</div></div></div>'
  }
  function picker(){
    const a=draft
    if(!a.src&&a.sample==null)return a.fallback
    const pic=mode=>cropImage(a,mode)+(mode==='avatar'?a.frame:'')
    const mode=(id,name)=>'<button type="button" data-view="'+id+'" '+isOn(a.mode===id)+'><span class="miniCrop '+id+'">'+pic(id)+'</span>'+name+'</button>'
    return '<div class="composer" style="--frame-ratio:'+a.ratio+'">'+
      '<div class="framing '+a.mode+'" tabindex="0" role="group" aria-label="拖动图片或用方向键调整取景">'+pic(a.mode)+'</div>'+
      '<div class="adjust"><div class="cropSwitch" role="group" aria-label="选择取景位置">'+mode('card',a.ally?'随行立绘':'人物卡')+mode('avatar',a.ally?'方形头像':'圆形头像')+'</div>'+
      '<p>拖动图片调整位置，分别设置两处取景。</p>'+
      '<label for="cropZoom">缩放 <output for="cropZoom">'+num(Math.round(a.crop[a.mode].z*100))+'%</output></label>'+
      '<input type="range" id="cropZoom" name="cropZoom" autocomplete="off" min="100" max="500" step="1" value="'+Math.round(a.crop[a.mode].z*100)+'">'+
      '<button type="button" data-crop-reset>重置当前取景</button></div></div>'
  }
  function refresh(text,changed){
    panel.querySelector('.artPreview').innerHTML=picker()
    panel.querySelector('#artHelp').textContent=text
    panel.querySelector('[data-key="cancelArt"]').hidden=!changed
    panel.querySelector('[type="submit"]').disabled=draft.ally&&!changed
    draft.reading=false
    draft.changed=changed
  }
  function update(){
    const {crop,mode}=draft,pos=crop[mode]
    for(const im of panel.querySelectorAll('.framing > :first-child,.miniCrop.'+mode+' > :first-child'))im.style.cssText=cropStyle(pos)
    panel.querySelector('[type="submit"]').disabled=false
    panel.querySelector('#cropZoom').value=Math.round(pos.z*100)
    panel.querySelector('.adjust output').value=num(Math.round(pos.z*100))+'%'
    panel.querySelector('[data-key="cancelArt"]').hidden=false
    draft.changed=true
    draft.restore=false
  }
  // cover 后的图片可移动范围。缩放时固定取景框中心，拖动时不露底。
  function adjust(z,dx=0,dy=0){
    const area=panel.querySelector('.framing'),img=area?.querySelector('img:first-child')
    const iw=img?.naturalWidth??1,ih=img?.naturalHeight??1
    if(!area?.clientWidth||!iw||!ih||draft.pending||draft.reading)return
    const p=draft.crop[draft.mode],w=area.clientWidth,h=area.clientHeight
    const r=Math.max(w/iw,h/ih)
    z=fit(z,1,5)
    function axis(pos,size,span,drag){
      const full=size*r,space=full*z-span
      if(space<.001)return 50
      const center=(pos/100*(full*p.z-span)+span/2)/p.z
      return fit((center*z-span/2-drag)/space*100,0,100)
    }
    const x=axis(p.x,iw,w,dx),y=axis(p.y,ih,h,dy)
    if(x===p.x&&y===p.y&&z===p.z)return
    Object.assign(p,{x,y,z});update()
  }
  panel.addEventListener('click',e=>{
    const mode=e.target.closest('[data-view]')?.dataset.view
    if(!draft||draft.pending)return
    if(mode){
      draft.mode=mode
      panel.querySelector('.artPreview').innerHTML=picker()
      panel.querySelector('[data-view="'+mode+'"]').focus({preventScroll:true})
    }else if(e.target.closest('[data-crop-reset]')){
      draft.crop[draft.mode]=cropDefaults({custom:true},draft.ally)[draft.mode];update()
    }
  })
  panel.addEventListener('input',e=>{if(e.target.id==='cropZoom')adjust(+e.target.value/100)})
  panel.addEventListener('keydown',e=>{
    if(!e.target.matches('.framing'))return
    const step=e.shiftKey?16:4
    const delta={ArrowUp:[0,-step],ArrowDown:[0,step],ArrowLeft:[-step,0],ArrowRight:[step,0]}[e.key]
    if(delta){e.preventDefault();adjust(draft.crop[draft.mode].z,...delta)}
  })
  panel.addEventListener('pointerdown',e=>{
    if(!e.target.matches('.framing')||e.button!==0||!e.isPrimary)return
    e.target.setPointerCapture(e.pointerId)
    draft.drag={x:e.clientX,y:e.clientY}
  })
  // 阻止拖动取景后浏览器的惯性滚动吞掉紧接着的保存点击。
  panel.addEventListener('touchmove',e=>{
    if(e.cancelable&&e.target.matches('.framing'))e.preventDefault()
  },{passive:false})
  panel.addEventListener('pointermove',e=>{
    if(!draft?.drag||!e.target.hasPointerCapture(e.pointerId))return
    const d=draft.drag
    adjust(draft.crop[draft.mode].z,e.clientX-d.x,e.clientY-d.y)
    d.x=e.clientX;d.y=e.clientY
  })
  panel.addEventListener('lostpointercapture',()=>{if(draft)draft.drag=null})
  function reset(original=false,sample=false){
    if(historical()||!draft||draft.pending)return
    const id=draft.id
    if(sample&&(!draft.ally||!Number.isInteger(companions.get(id))))return
    if(draft.url)URL.revokeObjectURL(draft.url)
    const print=companions.get(id)
    const face=sample?{sample:print,crop:{...cropDefaults(null,true),avatar:sampleHeads[print]}}:
      original?(draft.hiddenLook?null:defaults[id]):publicFace(draft)
    Object.assign(draft,origin(face,draft.ally),{url:'',restore:original,drag:null,mode:'card'})
    panel.querySelector('#localArt').value=''
    refresh(sample?'已载入示例画，可分别调整立绘和头像。':original?
      (draft.ally?'保存后恢复剪影和名册图标。':'保存后恢复最初的立绘设置。'):'保留当前立绘及取景。',original||sample)
  }
  async function choose(file){
    if(historical()||!draft||draft.pending||!file)return
    const active=draft
    if(active.url)URL.revokeObjectURL(active.url)
    const candidate=active.url=URL.createObjectURL(file)
    active.blob=null;active.changed=false;active.reading=true
    panel.querySelector('[type="submit"]').disabled=true
    panel.querySelector('[data-key="cancelArt"]').hidden=false
    panel.querySelector('.artPreview').textContent='读取中…'
    const image=new Image()
    try{
      if(!formats.includes(file.type))throw Error()
      image.src=candidate
      await image.decode()
      if(active!==draft||candidate!==active.url)return
      Object.assign(active,origin({src:candidate,blob:file,custom:true},active.ally),{mode:'card',restore:false})
      refresh('图片尺寸 '+image.naturalWidth+' × '+image.naturalHeight+'。保存后更新本机立绘。',true)
    }catch{
      if(active!==draft||candidate!==active.url)return
      reset()
      panel.querySelector('#artHelp').textContent='图片无法读取，已保留原图。请重新选择 PNG、JPG、WebP 或 AVIF。'
    }
  }
  async function save(){
    if(historical()||!draft?.changed||draft.pending)return ''
    const active=draft
    active.pending=true
    panel.querySelector('#editHelp').textContent='正在保存立绘…'
    for(const c of panel.querySelectorAll('button,input,textarea'))c.disabled=true
    const record=active.restore?null:{blob:active.blob,sample:active.sample,crop:active.crop}
    const stored=await store(active.id,record)
    show(active.id,record)
    return stored?'立绘已更新。':'浏览器未开放图片存储，换图仅在本页生效。'
  }
  return {ready,form,choose,reset,save,pending:()=>draft?.pending,reading:()=>draft?.reading,release,changed:()=>draft?.changed}
})()
;
// 叙述状态与只读效果一起展示。角标表示层数，不能统一换算成剩余轮数。
function conditions(p){
  const hurt=p.status==='轻伤'
  const story=p.status?[{name:p.status,text:p.statusText,glyph:hurt?'injury':'note',type:hurt?'减益':'近况'}]:[]
  return [...story,...(p.conditions||[])]
}

const conditionArt={
  injury:'<path fill="currentColor" stroke="none" d="M6 30 19 9l4-1Zm5 5L28 6l5-2ZM20 35l12-20 3-1Z"/><path d="M7 17q3-3 4-8 6 8 1 11c-3 2-6 0-5-3Z" fill="currentColor"/>',
  frost:'<path d="M20 4v32M6 12l28 16M6 28l28-16M15 8l5 5 5-5M15 32l5-5 5 5M7 18l7-2-2-7M33 22l-7 2 2 7M33 18l-7-2 2-7M7 22l7 2-2 7"/><path fill="currentColor" d="M20 14l5 3v6l-5 3-5-3v-6Z"/>',
  lotus:'<path class="fill" d="M20 31Q9 19 20 6q11 13 0 25ZM18 31Q5 31 4 16q10 2 14 15ZM22 31Q35 31 36 16 26 18 22 31Z"/><path d="M11 20 10 11l6 4m13 5 1-9-6 4M6 28q14 13 28 0"/><path stroke="none" fill="currentColor" d="m20 13 3 8-3 7-3-7Z"/>',
  shield:'<path class="fill" d="M20 4q5 5 14 6-1 17-14 26Q7 27 6 10q9-1 14-6Z"/><path d="M20 9q5 4 9 4-1 10-9 17-8-7-9-17 4 0 9-4Z"/><path fill="currentColor" d="m20 14 3 5-3 5-3-5Z"/>',
  note:'<path d="M19 32C7 29 13 14 32 6c-3 17-5 22-13 26ZM9 35q6-10 15-17M14 29l1-6m3 2 6-2"/>',
  bleed:'<path class="fill" d="M20 4C17 14 9 17 9 25a11 11 0 1 0 22 0c0-8-8-11-11-21Z"/><path d="M14 24q0 6 6 7"/>',
  feather:'<path class="fill" d="M8 31Q9 11 34 5l-4 10-6 3 4 1q-6 8-11 8l2 2-11 2Z"/><path d="M6 35q10-15 22-23m-6 6-1-6m-4 11 6-1"/>',
  blade:'<path class="fill" d="M12 24 27 7l8-2-2 8-17 15Z"/><path d="M7 21l12 12m-6-6-8 8m14-15L31 9M7 14l2-5 2 5-2 4Z"/>'
}
// 角标最多保留到四位数字，万以上向下取位。详情、辅助文本和编辑页使用原始层数。
function stackLabel(n){
  if(n<10000)return String(n)
  const [unit,mark]=n>=1e12?[1e12,'万亿']:n>=1e8?[1e8,'亿']:[1e4,'万']
  const precision=n<unit*100?10:1
  return Math.floor(n/(unit/precision))/precision+mark
}
function conditionIcon(entry){
  const art=conditionArt[entry.glyph]||conditionArt.note
  const count=entry.layers>1?'<i class="'+(entry.layers>=1000?'many':'')+'">'+stackLabel(entry.layers)+'</i>':''
  const sign=entry.type==='增益'?'M4 12 9 7l5 5':entry.type==='减益'?'M4 7l5 5 5-5':''
  return '<span class="effectIcon" aria-hidden="true"><svg viewBox="0 0 40 40">'+art+'</svg>'+
    (sign?'<svg class="sign" viewBox="0 0 18 18"><path d="'+sign+'"/></svg>':'')+count+'</span>'
}
function statusLine(p){
  const list=conditions(p)
  if(!list.length)return ''
  const items=list.map((entry,i)=>{
    const hint=entry.type+' · '+entry.name+(entry.layers?' · '+num(entry.layers)+' 层':'')
    const note=list.length===1&&entry.text?'<span class="singleNote">'+entry.text+'</span>':''
    return button('condition:'+i,conditionIcon(entry)+'<span class="effectName">'+entry.name+'</span>'+note,
      'aria-label="'+hint+'"'+(entry.layers>=1000?' title="'+hint+'"':'')+' data-kind="'+entry.type+'" data-glyph="'+entry.glyph+'" aria-controls="effectReading"'+expanded(false),'effectButton')
  }).join('')
  return '<div class="conditionBar" role="group" aria-label="人物状态，共 '+list.length+' 项" style="--total:'+list.length+'">'+
    smallButton('slide:prev','prev','向左查看状态','disabled')+'<div class="effectTrack">'+items+'</div>'+
    smallButton('slide:next','right','向右查看状态')+
    '<section class="effectReading" id="effectReading" aria-live="polite" hidden></section></div>'
}
function conditionDetail(entry){
  const layer=entry.layers?' · '+num(entry.layers)+' 层':''
  const cause=entry.source?'<small>来源　'+entry.source+'</small>':''
  return '<div class="effectText" data-kind="'+entry.type+'"><header><h3>'+entry.name+'</h3><span>'+entry.type+layer+'</span>'+
    smallButton('hideEffect','close','收起状态详情')+'</header><p>'+entry.text+'</p>'+cause+'</div>'
}

// 状态在人物卡内切换。只有横向放不下时才留出两侧箭头。
const statusStrip=(()=>{
  let track,drag
  const reader=()=>document.getElementById('effectReading')
  const selected=()=>track?.querySelector('[aria-expanded=true]')
  const observer=new ResizeObserver(sync)
  function sync(){
    if(!track)return
    const end=track.scrollWidth-track.clientWidth
    track.previousElementSibling.disabled=track.scrollLeft<1
    track.nextElementSibling.disabled=track.scrollLeft>=end-1
  }
  function mount(){
    observer.disconnect()
    drag=null
    track=document.querySelector('.effectTrack')
    if(!track)return
    observer.observe(track)
    track.addEventListener('scroll',()=>{
      sync()
      const active=selected()
      if(!active)return
      const item=active.getBoundingClientRect(),bar=track.getBoundingClientRect()
      if(item.right<=bar.left||item.left>=bar.right)hide()
    })
    sync()
  }
  function hide(focus=false){
    const active=selected()
    if(!active)return false
    active.setAttribute('aria-expanded','false')
    reader().hidden=true
    if(focus)active.focus({preventScroll:true})
    return true
  }
  function toggle(i){
    const target=track?.children[i]
    if(!target)return
    const open=selected()===target
    hide()
    if(open)return
    const p=valley.cast(view.scene,view.local).find(x=>x.id===view.person)
    reader().innerHTML=conditionDetail(conditions(p)[i])
    reader().hidden=false
    target.setAttribute('aria-expanded','true')
    target.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  function slide(dir){
    hide()
    const step=track.firstElementChild.getBoundingClientRect().width
    track.scrollBy({left:(dir==='prev'?-1:1)*step,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'})
  }
  function navigate(event){
    if(!event.target.closest('.conditionBar')||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return false
    event.preventDefault()
    const buttons=[...track.children]
    const i=buttons.indexOf(event.target)
    const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:
      Math.min(buttons.length-1,Math.max(0,i+(event.key==='ArrowRight'?1:-1)))
    const reading=selected()
    buttons[next].focus({preventScroll:true})
    buttons[next].scrollIntoView({block:'nearest',inline:'nearest'})
    if(reading&&reading!==buttons[next])toggle(next)
    return true
  }
  // 触屏和触控板用原生滚动。鼠标拖动超过阈值才捕获指针，普通点击仍落到图标。
  function start(e){
    if(e.pointerType==='touch'||e.button!==0||!track||!track.contains(e.target))return
    drag={x:e.clientX,offset:track.scrollLeft,id:e.pointerId}
  }
  function move(e){
    if(drag?.id!==e.pointerId)return
    const dx=drag.x-e.clientX
    if(!drag.moved){
      if(Math.abs(dx)<6)return
      drag.moved=true
      track.setPointerCapture(e.pointerId)
      track.classList.add('dragging')
      hide()
    }
    track.scrollLeft=drag.offset+dx
  }
  function end(e){
    if(drag?.id!==e.pointerId)return
    const moved=drag.moved
    drag=null
    track.classList.remove('dragging')
    return moved
  }
  return {mount,hide,toggle,slide,navigate,start,move,end}
})()
function fixedConditions(p){
  if(!p.conditions?.length)return ''
  return '<div class="fixedEffect fixedConditions">'+icon('lock')+'<span>'+
    p.conditions.map(x=>x.name+' ×'+num(x.layers)).join('　')+'</span><small>程序状态 · 只读</small></div>'
}
;
// 仅管理人物志的临时选择。读取未转义的投影，不从按钮文字或列表顺序反推存档 ID。
const folioDelete=(()=>{
  const types={npc:'人物',item:'物品',equip:'装备',puppet:'傀儡',beast:'灵兽'}
  const escape=escapeText
  const title='批量删除人物与持有物'
  function entry(){
    if(!port.deletion||historical()||model.battle)return ''
    return '<button type="button" class="trashOpen" aria-label="'+title+'" title="'+title+'" aria-haspopup="dialog">'+
      icon('trash')+'<b>批量删除</b></button>'
  }
  function records(actor){
    const hero=model.people.find(p=>p.actor==='player')
    const list=[]
    function add(kind,id,name,sub,art='',count=1){
      if(typeof id!=='string'||!id||!Number.isSafeInteger(count)||count<1)return
      const target=kind==='npc'?{kind,id}:{kind,id,ownerId:'player'}
      list.push({target,name,sub:sub.filter(Boolean).join(' · '),art,count,index:list.length})
    }
    for(const p of model.people)if(p.id!=='su'&&p.actor!=='player'){
      add('npc',p.actor,p.name,[p.actor===actor?'当前查看':'',p.present?'在场':'',p.partner?'道侣':'',p.rank,p.title?.split('\n')[0]],icon('背景'))
    }
    for(const row of hero.bag){
      const [type,name,count,,,,x]=row
      if(x?.id)add('item',x.id,name,[type,row[4]],goodsArt(row),count)
    }
    const equipment=(x,slot)=>{
      if(x?.id)add('equip',x.id,x.名称,[slot?'已穿戴 · '+slot:'未穿戴',x.品质&&x.品质+'品','完整度 '+x.完整度+'%'],
        RemakeIcons.icon(x,{kind:'装备',type:x.位置}))
    }
    for(const row of hero.gear)equipment(row[5],row[0])
    for(const x of hero.spares)equipment(x)
    for(const u of hero.entourage){
      const cfg=hero.出战配置
      const field=cfg?.类别===u.类别&&cfg.名称===u.名称
      // 名称为持有表原始键。别名仅用于显示，集群按整条持有记录处理。
      add(u.类别==='灵兽'?'beast':'puppet',u.名称,u.别名,
        [field?'已出战':'',u.别名!==u.名称?u.名称:u.原型,u.rank,u.数量>1?'整组 × '+u.数量:''],
        RemakeIcons.icon(u,{kind:u.类别,name:u.名称,prototypeName:u.原型,element:u.五行,rank:u.品质}))
    }
    const groups=new Map()
    for(const r of list){
      const key=JSON.stringify([r.target.kind,r.name])
      if(!groups.has(key))groups.set(key,[])
      groups.get(key).push(r)
    }
    for(const set of groups.values())if(set.length>1)set.forEach((r,i)=>{r.suffix='（'+(i+1)+'）';r.name+=r.suffix})
    return list
  }

  // 在编辑弹窗上再开独立的原生模态框，不借用校录表单，不在删除时一并保存草稿。
  function bind(editor,person,preferred,dirty){
    const trigger=editor.querySelector('.trashOpen')
    if(!trigger)return
    const reason=()=>port.deletion.reason()||(pending?'请等当前修改保存完成。':'')
    const update=()=>{
      const problem=reason()
      trigger.disabled=!!problem
      trigger.title=problem||title
    }
    update()
    const timer=setInterval(()=>{
      if(!editor.open||!trigger.isConnected)return clearInterval(timer)
      if(!document.hidden&&!document.querySelector('#folioDelete'))update()
    },350)
    trigger.onclick=e=>{
      e.stopPropagation()
      const problem=reason()||(dirty()?'请先保存或撤销编辑，再批量删除。':'')
      if(problem)return notifyError(Error(problem))
      const section=editor.querySelector('.sections [aria-pressed=true]')?.textContent||preferred
      const tab=person.id!=='su'?'npc':section==='装备'?'equip':section==='随行'?'beast':'item'
      open(trigger,tab,reason,person.actor)
    }
  }
  function open(trigger,tab,reason,actor){
    const list=records(actor)
    const picked=new Map()
    if(tab==='beast'&&!list.some(r=>r.target.kind===tab))tab='puppet'
    const restore=port.expandAtlas()
    const dlg=document.createElement('dialog')
    dlg.id='folioDelete'
    dlg.setAttribute('aria-labelledby','deleteTitle')
    document.body.append(dlg)
    const find=s=>dlg.querySelector(s)
    const action=(key,text,style='')=>'<button type="button" class="'+style+'" data-delete="'+key+'">'+text+'</button>'
    dlg.innerHTML='<header><h2 id="deleteTitle">批量删除</h2><span role="status" class="picked"></span>'+
      '<button type="button" class="small" data-delete="close" title="关闭" aria-label="关闭批量删除">'+icon('close')+'</button></header>'+
      '<section class="choose"><nav aria-label="删除类别">'+Object.entries(types).map(([k,v])=>
        '<button type="button" data-type="'+k+'">'+v+'</button>').join('')+'</nav>'+
      '<div class="tools"><label>'+icon('search')+'<input type="search" name="findDeletion" placeholder="搜索名称…" aria-label="搜索本类名称" autocomplete="off"></label>'+
      action('select','全选本类')+action('clear','清空选择')+'</div></section>'+
      '<section class="deleteBody" aria-label="删除对象" tabindex="0"></section>'+
      '<p class="error" role="alert" hidden></p><footer></footer>'
    const body=find('.deleteBody'),search=find('[type=search]'),footer=find('footer'),warn=find('.error')
    let page='choose',shown=[],ticket=0,review,checking=false,committing=false,invalid='',lastScroll=0
    const button=k=>find('[data-delete="'+k+'"]')
    const message=text=>{warn.hidden=!text;warn.textContent=text||''}
    const total=(r,v)=>v.all?r.count:Number(v.amount)
    const valid=(r,v)=>v.all||(/^[1-9]\d*$/.test(v.amount)&&Number(v.amount)<=r.count)
    const resetPlan=()=>{review=null;ticket++}
    function sync(){
      const n=picked.size
      find('.picked').textContent='已选 '+n+' 项'
      const bad=[...picked].find(([r,v])=>!valid(r,v))
      const next=button('next'),commit=button('commit')
      if(next){
        next.disabled=!n||!!bad||!!invalid||checking||page!=='choose'
        next.textContent=checking?'等待核对…':'核对清单'
      }
      if(commit)commit.disabled=committing||!!invalid||!review?.allowed||find('.accept input')?.checked===false
      button('clear').disabled=!n
      const all=shown.length&&shown.every(r=>picked.has(r))
      button('select').textContent=(all?'取消':'全选')+(search.value.trim()?'匹配':'本类')
      button('select').disabled=!shown.length
      if(invalid){message(invalid);button('cancel').textContent='关闭'}
      else if(bad)message(bad[0].name+'的数量须为 1 到 '+bad[0].count+' 的整数。')
      else if(page==='choose')message('')
    }
    function toggle(r,on){
      if(on&&!picked.has(r))picked.set(r,{amount:'1',all:r.count===1})
      if(!on)picked.delete(r)
    }
    function amount(r){
      if(r.target.kind!=='item'||r.count===1)return ''
      const v=picked.get(r)
      return '<div class="amount" '+(v?'':'hidden')+'><label>删除数量<input type="number" name="quantity-'+r.index+'" aria-label="'+
        escape(r.name)+'的删除数量" min="1" max="'+r.count+'" step="1" inputmode="numeric" autocomplete="off" value="'+
        escape(v?.all?r.count:v?.amount??'1')+'" '+(v?.all?'disabled':'')+'></label><label><input type="checkbox" data-all aria-label="全部删除'+
        escape(r.name)+'" '+(v?.all?'checked':'')+'>全部</label></div>'
    }
    function paint(){
      find('#deleteTitle').textContent=tab==='npc'?'删除人物':'删除主角'+types[tab]
      for(const b of dlg.querySelectorAll('[data-type]'))b.setAttribute('aria-pressed',String(b.dataset.type===tab))
      const query=search.value.trim().toLowerCase()
      shown=list.filter(r=>r.target.kind===tab&&r.name.toLowerCase().includes(query))
      body.innerHTML=shown.map(r=>'<div class="deleteRow" data-row="'+r.index+'"><label class="pick">'+
        '<input type="checkbox" data-pick '+(picked.has(r)?'checked':'')+'><span class="stamp" aria-hidden="true">'+r.art+'</span>'+
        '<span class="deleteName"><b>'+escape(r.name)+'</b><small>'+escape(r.sub)+'</small></span>'+
        (tab==='item'?'<strong>× '+num(r.count)+'</strong>':'')+'</label>'+amount(r)+'</div>').join('')||
        '<p class="nothing">'+(query?'没有匹配的名称。':'暂无可删除的'+types[tab]+'。')+'</p>'
      sync()
    }
    function choose(){
      resetPlan()
      page='choose'
      find('.choose').hidden=false
      footer.innerHTML=action('cancel','取消')+action('next','核对清单','primary')
      paint()
      body.scrollTop=lastScroll
    }
    function leave(){
      if(committing||!dlg.isConnected)return
      resetPlan()
      clearInterval(timer)
      dlg.close()
      dlg.remove()
      restore()
      if(trigger.isConnected)trigger.focus({preventScroll:true})
    }
    const stop=()=>{
      const problem=reason()
      if(problem&&!invalid){
        invalid=problem
        resetPlan()
        sync()
      }
      return invalid
    }
    // 预览与提交本身会占用宿主回合锁，等待期由接口在返回后核对候选。
    const timer=setInterval(()=>{if(!committing&&!checking&&!invalid)stop()},300)
    const cancel=()=>{
      if(committing)return
      if(page==='choose'||invalid)return leave()
      choose()
      button(checking?'cancel':'next').focus()
    }
    function target(r,v){
      if(r.target.kind!=='item')return {...r.target}
      return {...r.target,...(total(r,v)===r.count?{all:true}:{quantity:total(r,v)})}
    }
    async function preview(){
      if(page!=='choose'||checking||stop()||!picked.size||[...picked].some(([r,v])=>!valid(r,v)))return
      const targets=[...picked].map(([r,v])=>target(r,v))
      const request=++ticket
      lastScroll=body.scrollTop
      page='preview'
      checking=true
      find('#deleteTitle').textContent='核对删除'
      find('.choose').hidden=true
      body.innerHTML='<p class="nothing" role="status">正在核对删除范围…</p>'
      footer.innerHTML=action('cancel','返回选择')
      button('cancel').focus()
      try{
        const plan=await port.deletion.preview(targets).finally(()=>{
          checking=false
          if(request!==ticket&&dlg.isConnected)sync()
        })
        if(request!==ticket||!dlg.isConnected||stop())return
        review=reviewPlan(plan,targets,[...picked].map(([r,v])=>({...r,quantity:total(r,v)})))
        page='confirm'
        body.innerHTML=review.html
        body.scrollTop=0
        footer.innerHTML=action('cancel','返回选择')+action('commit','确认删除','primary')
        sync()
        button('cancel').focus()
      }catch(e){
        if(request!==ticket||!dlg.isConnected)return
        choose()
        message(e.message||'无法核对删除范围。')
        button('next').focus()
      }
    }
    async function submit(){
      if(committing||page!=='confirm'||stop()||!review?.allowed||button('commit').disabled)return
      committing=true
      button('commit').textContent='保存中…'
      for(const b of dlg.querySelectorAll('button,input'))b.disabled=true
      try{
        await port.deletion.submit(review.targets,review.planHash)
        committing=false
        leave()
      }catch(e){
        committing=false
        for(const b of dlg.querySelectorAll('button,input'))b.disabled=false
        resetPlan()
        message(e.message||'删除未完成，请重新核对。')
        sync()
        button('cancel').focus()
      }
    }
    dlg.oncancel=e=>{e.preventDefault();cancel()}
    dlg.onkeydown=e=>e.stopPropagation()
    dlg.onclick=e=>{
      e.stopPropagation()
      const b=e.target.closest('button')
      if(!b||b.disabled||committing)return
      if(b.dataset.type&&page==='choose'){
        tab=b.dataset.type
        search.value=''
        paint()
        body.scrollTop=0
        return
      }
      switch(b.dataset.delete){
        case 'close':return leave()
        case 'cancel':return cancel()
        case 'clear':picked.clear();return paint()
        case 'select':{
          const on=shown.some(r=>!picked.has(r))
          for(const r of shown)toggle(r,on)
          return paint()
        }
        case 'next':return preview()
        case 'commit':return submit()
      }
    }
    dlg.oninput=e=>{
      if(page==='confirm')return sync()
      if(page!=='choose')return
      const input=e.target
      if(input===search){paint();body.scrollTop=0;return}
      const row=input.closest('[data-row]')
      if(!row)return
      const r=list[row.dataset.row]
      if(input.hasAttribute('data-pick')){
        toggle(r,input.checked)
        const options=row.querySelector('.amount')
        if(options){
          options.outerHTML=amount(r)
          if(input.checked)row.scrollIntoView({block:'nearest',container:'nearest'})
        }
      }else{
        const num=row.querySelector('[type=number]'),v=picked.get(r)
        if(!v)return
        if(input.hasAttribute('data-all')){
          v.all=input.checked
          num.disabled=v.all
          num.value=v.all?String(r.count):v.amount
        }else v.amount=num.value
        num.setAttribute('aria-invalid',String(!valid(r,v)))
      }
      sync()
    }
    choose()
    dlg.showModal()
    find('[data-type="'+tab+'"]').focus({preventScroll:true})
  }

  // 只在预览结果完整时开放一次确认。错误或失效后保留原选择供重新核对。
  function reviewPlan(plan,targets,rows){
    const messages=(heading,lines,css='')=>lines?.length?'<h3 class="'+css+'">'+heading+'</h3>'+
      lines.map(t=>'<p class="'+css+'">'+escape(t)+'</p>').join(''):''
    if(plan?.blockers?.length){
      const html=messages('本批无法删除',plan.blockers,'danger')+
        messages('本次选择',rows.map(r=>types[r.target.kind]+' · '+r.name+' × '+num(r.quantity)))+
        '<p>未删除任何内容。请返回调整选择，再核对整批清单。</p>'
      return {html,allowed:false}
    }
    const entries=plan?.entries??plan?.targets
    if(!plan?.ok||!plan.canDelete||!plan.planHash||!Array.isArray(entries)||entries.length!==rows.length)
      throw Error(plan?.error||plan?.message||'未收到完整的删除清单，请重新核对。')
    const key=t=>JSON.stringify([t.kind,t.id])
    const byTarget=new Map(entries.map(o=>[key(o),o]))
    const lines=rows.map(r=>{
      const x=byTarget.get(key(r.target))
      if(!x||x.quantity!==r.quantity||x.before!==r.count||x.after!==x.before-x.quantity||
          (x.kind!=='npc'&&x.ownerId!=='player'))throw Error('预览与所选对象或数量不一致，请重新打开人物志。')
      const name=x.label||x.name
      if(!name)throw Error('删除清单缺少对象名称，请重新核对。')
      const desc=[x.kind==='npc'?'人物':'主角'+types[x.kind],r.sub,x.kind==='item'?'余 '+num(x.after):''].filter(Boolean)
      return '<li><div class="deleteName"><b>'+escape(name+(r.suffix||''))+'</b><small>'+
        escape(desc.join(' · '))+'</small></div><strong>× '+num(x.quantity)+'</strong></li>'
    }).join('')
    const npc=rows.some(r=>r.target.kind==='npc')
    const note=npc?'<p>本局将彻底忘记所选人物的动态资料，包括生死记录。不留隐藏档，也不会按姓名屏蔽。旧正文和记忆会保留。世界书人物和曾经死亡的人物今后都可能重新生成。</p>':''
    const items=rows.some(r=>r.target.kind==='item'||r.target.kind==='equip')?
      '<p>只移除所选持有物，不会全局删除物品和装备定义，不影响其他持有人。</p>':''
    const risk=npc?'<label class="accept"><input type="checkbox">我接受今后剧情可能与旧记录不一致。</label>':''
    const html='<ul>'+lines+'</ul>'+messages('同时解除',plan.unbind)+messages('请留意',plan.risks,'danger')+note+items+
      '<p>不调用 AI，不消耗游戏时间，不发奖励，也不生成剧情。</p>'+risk
    return {html,targets,planHash:plan.planHash,allowed:true}
  }
  return {entry,bind}
})()
;
// 人物简介中的环读剩余比例，缺口是损失量。标签直接标出损失。
marks.pencil='M5 22 22 5l5 5-17 17-7 2zM19 8l5 5M5 22l5 5M22 5l2-2q2-2 5 1t0 4l-2 2M15 28h14'
marks.lock='M6 14h20v14H6zM10 14V9a6 6 0 0 1 12 0v5m-6 6v3'
marks.寿元='M6 3h20M6 29h20M8 4c0 9 4 9 8 12-4 3-8 4-8 12m16-24c0 9-4 9-8 12 4 3 8 4 8 12M11 9h10m-9 15 4-3 4 3'
marks.picture='M3 5h26v22H3zM3 22l8-8 6 6 4-4 8 8M20 11a2.5 2.5 0 1 0 .1 0Z'
// 金环始终表示修为。紫色液面与朱色雷纹分别取丹毒、天谴，互不覆盖彼此的进度。
function practiceMark({丹毒:poison,天谴:wrath}){
  if(!poison&&!wrath)return icon('修为')
  const y=39-poison*.25
  const wave=poison?`<g clip-path="url(#elixirPool)">
    <path d="M5 ${y} q8 -4 20 0t20 0V45H5Z" fill="var(--violet)" opacity="${.45+.005*poison}"/>
    <path d="M5 ${y} q8 -4 20 0t20 0" stroke="var(--violet)" fill="none" stroke-width="1.5"/>
    <g class="motes" fill="var(--paper)"><circle cx="15" cy="${y+4}" r="1.8"/><circle cx="19" cy="${y+8}" r="1.25"/></g>
  </g>`:''
  const bolt=wrath?`<g class="thunder" style="--charge:${wrath}%">
    <path d="M30 9 15 27h9l-4 14 15-20h-9Z" fill="currentColor" stroke="var(--paper)" stroke-linejoin="round" stroke-width="1.6"/>
    ${wrath>=50?'<path d="M15 13l2 5-5-2m24 15-4 3 5 1" stroke="currentColor" stroke-width="2" fill="none"/>':''}
  </g>`:'<path d="M25 12Q27 22 37 24Q27 26 25 36Q23 26 13 24Q23 22 25 12Z" stroke="var(--paper)" stroke-width="1.5" fill="currentColor"/>'
  return `<svg class="practiceMark${poison>=75?' steep':''}${wrath>=75?' charged':''}" aria-hidden="true" viewBox="0 0 50 50">
    <defs><clipPath id="elixirPool"><circle cx="25" cy="25" r="17.6"/></clipPath></defs>
    <circle cx="25" cy="25" r="17.6" fill="var(--red)" opacity="${wrath*.0025}"/>${wave}${bolt}</svg>`
}
function practiceTip(p){
  const poison=num(p.丹毒)+'%',wrath=num(p.天谴)+'%'
  return '<small class="burdens"><span>丹毒 '+poison+'</span><span>天谴 '+wrath+'</span></small>'+
    (p.丹毒===100?'<small>丹毒已满，暂停服丹</small>':'')+
    (p.天谴===100?'<small>天谴已满，须先降谴才能突破</small>':'')
}
function ring(label,v,max,practice,inline=false){
  const life=label==='寿元',xp=label==='修为'
  // 先乘再除，避免 58 / 100 * 100 向下取整变成 57。
  const pct=Math.max(0,Math.min(100,v*100/max)),loss=100-pct
  const percent=life?'余 '+num(Math.round(loss))+'%':xp?num(Math.floor(pct))+'%':v===max?'已满':loss<.1?'损 &lt;0.1%':'损 '+num(Math.round(loss*10)/10)+'%'
  const value=xp?num(v)+'%':num(v)+' / '+num(max)+(life?' 岁':'')
  const more=life?'尚余 '+num(max-v)+' 年':xp?'距修满 '+num(100-v)+'%':'已损 '+num(max-v)
  const extra=practice?practiceTip(practice):''
  const spoken=practice?'，丹毒 '+num(practice.丹毒)+'%，天谴 '+num(practice.天谴)+'%':''
  return button('measure:'+label,`<span class="ringFace"><span class="dial"><svg aria-hidden="true" viewBox="0 0 50 50">
    <circle r="21" cx="25" cy="25"/><circle r="21" cx="25" cy="25" pathLength="100" transform="rotate(-90 25 25)" stroke-dasharray="${life?loss:pct} 100"/>
    </svg>${practice?practiceMark(practice):icon(label==='结构'?'机':label)}</span><span class="ringName">${label}<small>${percent}</small>${inline?'<span class="ringValue">'+(xp&&v===max?'已修满':xp?more:value)+'</span>':''}</span></span>
    <span class="ringTip" role="tooltip"><b>${value}</b><small>${more}</small>${extra}</span>`,
    'data-ink="'+label+'"'+expanded(false)+' aria-label="'+label+' '+value+'，'+more+spoken+'"','ring')
}
function elementBadge(k){
  return '<i class="element" data-kind="'+k+'">'+k+'</i>'
}
function rootMarks(s){
  return '<span class="rootMarks">'+[...s].map(elementBadge).join('')+'</span>'
}
const radarLimit=stats=>Math.max(20,Math.ceil((Math.max(...stats)+2)/5)*5)
function radarPoint(i,r,cx,cy){
  return [cx+r*Math.sin(i*2*Math.PI/5),cy-r*Math.cos(i*2*Math.PI/5)]
}
// 人物、灵兽五维与部位精华共用相同方向的五轴网格。
function radarPlot(stats,top,cx,cy,radius,future,after=false){
  const pos=(i,r)=>radarPoint(i,r,cx,cy).join(' ')
  const polygon=scale=>stats.map((_,i)=>pos(i,scale(i))).join(' ')
  const shape=a=>polygon(i=>a[i]/top*radius)
  const mesh=[.25,.5,.75,1].map(t=>'<polygon points="'+polygon(()=>radius*t)+'"/>').join('')
  const rays=stats.map((_,i)=>'<path d="M'+cx+' '+cy+'L'+pos(i,radius)+'"/>').join('')
  const dots=(future||stats).map((n,i)=>{
    const [x,y]=radarPoint(i,n/top*radius,cx,cy)
    return '<circle r="2.8" cx="'+x+'" cy="'+y+'"/>'
  }).join('')
  return '<g class="mesh">'+mesh+rays+'</g><polygon class="actual" points="'+shape(stats)+'"/>'+
    (future?'<polygon class="projected" points="'+shape(future)+'"/>':'')+
    '<g class="'+(after?'after':'dots')+'">'+dots+'</g>'
}
function radar(stats,future,large=false){
  const label=stats.map((n,i)=>attributes[i]+' '+n).join('，')
  const titles=attributes.map((k,i)=>{
    if(!large){
      const [x,y]=[[100,17],[175,55],[145,140],[55,140],[25,55]][i]
      return '<text text-anchor="middle" x="'+x+'" y="'+y+'">'+k+
        '<tspan class="axisNum" '+(i===0?'dx="4"':'x="'+x+'" dy="18"')+'>'+stats[i]+'</tspan></text>'
    }
    const [x,y]=radarPoint(i,i===0?64:i===1||i===4?74:66,100,78)
    return `<text text-anchor="middle" x="${x}" y="${y+(i===0?4:6)}">${k}</text>`
  }).join('')
  return `<svg class="radar" viewBox="0 0 200 ${large?151:165}" role="img" aria-label="五维雷达图，${label}">
    ${radarPlot(stats,radarLimit(stats),100,78,50,future,large&&future)}${titles}</svg>`
}
function vitalPanel(p){
  const life=p.age?ring('寿元',...p.age):''
  if(!p.meters)return '<div class="brief">'+life+statusLine(p)+'</div>'
  return '<div class="rings">'+ring('气血',p.meters[0],p.meters[1])+ring('灵气',p.meters[2],p.meters[3])+
    ring('修为',p.meters[4],100,p.practice)+life+'</div>'
}
const trials=['','水','水土','木水火','金木水火','金木水火土']
function previewRoot(p){
  const s=p.elements&&trials[view.trial]
  return s?{...p,elements:s,root:s+' · '+rootLabel(s)}:p
}
function foundations(p){
  p=previewRoot(p)
  const label=p.elements?rootLabel(p.elements):p.rootGrade
  const root=label?'<div class="originLink"><span>灵根</span>'+(p.elements?rootMarks(p.elements):'')+
    '<b>'+esc((p.variant||'')+label)+'</b></div>':''
  const entries=Object.entries(p.effects||{})
  const wide=entries.some(([k,v])=>k.length>2||String(v).length>6)
  const effects=entries.length?'<span class="traits'+(wide?' wide':'')+'">'+entries.map(([k,v])=>
    '<span class="effect">'+traitIcon(k)+'<span>'+k+'</span><b>'+v+'</b></span>').join('')+'</span>':''
  const body=p.body?constitution(p,effects):''
  const action=p.id==='su'&&!canSpend(p)&&p.unspent?'<span class="spend">'+icon('plus')+'加点 '+p.unspent+'</span>':''
  const graph=p.stats?button('inspect:五维',radar(p.stats)+action,'aria-haspopup="dialog" title="查看五维'+(action?'与加点':'')+'"','graph'):''
  return '<div class="origins"><div class="lines">'+root+body+'</div>'+graph+'</div>'
}
function lockedTraits(p){
  return (p.effects?Object.entries(p.effects):[]).map(([name,v])=>
    '<div class="fixedEffect">'+icon('lock')+'<span>'+name+' <b>'+v+'</b></span><small>程序词条 · 只读</small></div>').join('')
}
// 编辑页继续显示锁定的程序词条。
function traitIcon(name){
  const symbol={'命中':'aim','闪避':'evade','伤害':'edge','受伤倍率':'body','修炼速度':'orbit'}[name]
  return icon(symbol||'修为')
}
marks.aim='M16 2v8m0 12v8M2 16h8m12 0h8M16 5a11 11 0 1 0 .1 0ZM16 13l3 3-3 3-3-3Z'
marks.evade='M4 28Q10 10 28 4l-2 10-7 3 4 2q-4 6-14 5M4 28l16-15M4 13l3-3m-4 8 3-3'
marks.edge='m11 18 12-14 6-1-1 6-14 12M7 14l11 11M4 28l8-8m-8 4 4 4M15 17 25 7'
function constitution(p,effects){
  const turned=view.bodyBack
  const grade=p.grade?'<small>'+p.grade+'</small>':''
  const front=button('bodyBack','<span class="originLink"><span>体质</span><b>'+p.body+'</b>'+grade+'</span>'+effects,
    'title="翻看体质描述" aria-description="翻看体质描述"','constitution')
  const prose=[p.bodyDesc,p.traitText].filter(Boolean).map(s=>'<p>'+s+'</p>').join('')||'<p>暂无体质描述。</p>'
  const back='<header><h3>'+button('bodyFront',p.body,'aria-label="翻回'+p.body+'的正面"')+'</h3></header>'+
    '<div class="backText" tabindex="0" role="region" aria-label="'+p.body+'的体质描述">'+prose+'</div>'
  return '<div class="bodyCard"><div class="turning'+(turned?' turned':'')+'">'+
    '<div class="faceFront" '+(turned?'inert':'')+'>'+front+'</div>'+
    '<section class="faceBack" '+(turned?'':'inert')+'>'+back+'</section></div></div>'
}
// 加点只预览本次增量。已分配点数、五维和资源以酒馆结算后的快照为准。
function projected(p,delta){
  const stats=p.stats.map((n,i)=>n+delta[i])

  return {stats,hp:p.meters[1]+Math.floor(p.scale*(10+stats[1])/10)-Math.floor(p.scale*(10+p.stats[1])/10),mana:p.meters[3]+Math.floor(p.scale*(10+stats[2])/10)-Math.floor(p.scale*(10+p.stats[2])/10)}
}
function canSpend(p){
  if(p.id!=='su')return '仅主角可分配突破点数。'
  if(historical())return '本楼为历史快照，只可查阅。'
  if(view.scene==='fight')return '交战中无法加点。'
  if(!p.meters[0]||p.age[0]>=p.age[1])return '气血耗尽或寿尽，无法加点。'
  return ''
}
function pointsView(p,delta){
  const reason=canSpend(p),used=register.sum(delta),left=(p.unspent??0)-used
  const next=reason?null:projected(p,delta)
  const bars=attributes.map((s,i)=>{
    const n=delta[i]
    const controls=reason?'':smallButton('subtract:'+i,'minus','撤回'+s,n?'':'disabled')+
      '<strong>+'+n+'</strong>'+smallButton('add:'+i,'plus','增加'+s,left&&n<p.limits[i]?'':'disabled')
    return `<div><span>${s}</span><b>${p.stats[i]}</b>${controls}${reason?'':'<b class="result">'+next.stats[i]+'</b>'}</div>`
  }).join('')
  const note=p.id!=='su'?'':'<p role="status">'+(reason||'待分配 '+p.unspent+' 点。可分次分配。')+'</p>'
  return '<div class="inset points">'+
    '<div class="allocate"><div>'+radar(p.stats,used?next.stats:null,true)+'<div class="legend">当前五维'+(used?'<span>分配后</span>':'')+'</div></div>'+
    '<div class="addList">'+(reason?'':heading('剩余 '+left+' 点','<span>本次 +'+used+'</span>'))+bars+'</div></div>'+
    note+
    (reason?'':'<p class="predict">气血上限 '+num(next.hp)+'　灵气上限 '+num(next.mana)+'</p>')+'</div>'+
    (reason?'':'<footer><small>仅填入指令，发送后结算。</small>'+button('clear','撤回本次',used?'':'disabled')+button('commit','确认加点',used?'':'disabled','apply')+'</footer>')
}

const inspector=(()=>{
  const dialog=document.querySelector('#inspect')
  let mode,person,delta,trigger,dirty=false,reset=false
  function current(){return valley.cast(view.scene,view.local).find(p=>p.id===person)}
  function paint(preferred,focus){
    const p=current(),edit=mode==='编辑'
    if(mode==='天地灵宝')return showRelic(dialog,p)
    const gear=mode==='随行'?escort.panel(p,preferred):mode==='装备'?outfit.panel(p,preferred):null
    if((mode==='随行'||mode==='装备')&&!gear)return
    const title=gear?gear.title:edit?'修改资料':mode==='五维'&&p.id==='su'?'五维加点':['战斗配置','人物重要性'].includes(mode)?mode:mode==='配方'?view.craft+' · 已学配方':mode+'详情'
    const body=gear?gear.body:edit?editForm(p,preferred):mode==='五维'?pointsView(p,delta):
      mode==='配方'?study.recipe(p,typeof preferred==='number'?preferred:0):
      mode==='功法'?study.detail(p):mode==='战斗配置'?study.plan(p):knownInfo(p,mode)
    if(!body)return
    dialog.dataset.mode=gear?.mode||mode
    dialog.innerHTML='<header><h2 id="panelTitle">'+title+'</h2><span>'+p.name+'</span>'+
      (edit?folioDelete.entry():'')+smallButton('dismiss','close','关闭')+'</header>'+body
    if(edit)folioDelete.bind(dialog,p,preferred,()=>dirty||illustrations.changed()||illustrations.reading()||illustrations.pending())
    if(gear?.mode==='随行名册')escort.search(dialog,p)
    else if(mode==='随行')escort.refresh(dialog,p)
    if(mode==='配方')study.batch(dialog,0)
    if(!dialog.open)dialog.showModal()
    if(focus){
      const target=dialog.querySelector('[data-key="'+focus+'"]:not(:disabled)')||
        dialog.querySelector('[data-key="commit"]:not(:disabled)')||dialog.querySelector('button')
      target.focus({preventScroll:true})
    }
  }
  function open(k,id,from,section){
    if(k==='编辑'&&historical())return
    person=id;mode=k;trigger=from;delta=attributes.map(()=>0);dirty=reset=false
    paint(section||(view.tab==='详情'?'人物':view.tab))
  }
  function close(msg=''){
    dirty=false
    illustrations.release()
    dialog.close()
    dialog.replaceChildren()
    const top=document.querySelector('.artRows')?.scrollTop
    draw(trigger,msg)
    if(top!=null&&document.querySelector('.artRows'))document.querySelector('.artRows').scrollTop=top
    if(msg)showFeedback()
  }
  function dismiss(){
    if(illustrations.pending())return
    if((dirty||illustrations.changed())&&!confirm('放弃本次未保存的修改？'))return
    close()
  }
  dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss()})
  dialog.addEventListener('change',e=>{
    if(mode==='随行'&&e.target.matches('select'))escort.refresh(dialog,current(),e.target.name)
    if(e.target.id==='localArt')illustrations.choose(e.target.files[0])
  })
  dialog.addEventListener('input',e=>{
    if(e.target.id==='allySearch')return escort.search(dialog,current())
    if(mode==='随行'&&e.target.matches('input'))escort.refresh(dialog,current())
    if(mode!=='编辑'||e.target.id==='localArt'||e.target.id==='cropZoom')return
    dirty=true
    e.target.removeAttribute('aria-invalid')
  })
  dialog.addEventListener('submit',async e=>{
    e.preventDefault()
    if(historical()||illustrations.pending()||illustrations.reading())return
    if(mode==='随行'&&e.target.id==='allyArtForm'){
      if(illustrations.changed())close(await illustrations.save())
      return
    }
    if(mode!=='编辑')return
    const previous=register.current(person).data.elements
    const msg=await saveChanges(e.target,person,reset)
    if(!msg)return
    if(reset||previous!==register.current(person).data.elements)view.trial=''
    const note=illustrations.changed()?await illustrations.save():''
    close(msg+note)
  })
  dialog.addEventListener('click',e=>{
    if(mode==='天地灵宝'&&e.target===dialog){
      const b=dialog.getBoundingClientRect()
      if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dismiss()
      return
    }
    const key=e.target.closest('button[data-key]')?.dataset.key
    if(!key)return
    e.stopPropagation()
    const [action,arg]=key.split(/:(.*)/s)
    const p=current()
    if(action==='dismiss')return dismiss()
    if(mode==='人物重要性'&&action==='grade'&&!historical()){
      const choices=npcSample.orders(p,valley.cast(view.scene,view.local))
      const command=choices[Number(arg)]?.[1]
      if(command){close();fillActionDraft(command)}
      return
    }
    if(action==='defaultArt'||action==='cancelArt'||action==='sampleArt')return illustrations.reset(action==='defaultArt',action==='sampleArt')
    if(mode==='随行'){
      if(action==='allyPick'){
        escort.select(Number(arg))
        trigger='ally:'+view.ally
        return close()
      }
      if(action==='allyFilter')return escort.search(dialog,p,arg)
      if(action==='allyReset'){
        const input=dialog.querySelector('#allySearch')
        input.value='';input.focus()
        return escort.search(dialog,p,'全部')
      }
      if(action==='ration')escort.refresh(dialog,p,arg)
      if(action==='allyConfirm'){
        const command=escort.refresh(dialog,p)
        if(command){close();fillActionDraft(command)}
      }
      return
    }
    if(mode==='装备'){
      if(action==='gear')paint(arg,key)
      if(action==='gearChange'){
        const result=outfit.change(p,arg)
        if(result){
          trigger=view.tab==='行囊'?pack.afterEquip(p.gear[view.slot][5]?.id):'equip:'+view.slot
          close(result)
        }
      }
      return
    }
    if(mode==='配方'){
      if(action==='makeRecipe'){
        const command=study.recipeCommand(p,+arg,dialog)
        if(command){
          close()
          fillActionDraft(command)
        }
        return
      }
      if(action==='selectRecipe')paint(+arg,key)
      if(action==='batchDown'||action==='batchUp')study.batch(dialog,action==='batchUp'?1:-1)
      return
    }
    if(mode==='功法'&&action==='toggleMove'&&Number(arg)===view.move){
      const message=study.change(view.move)
      if(message)close(message)
      return
    }
    if(action==='section'){switchSection(arg);return}
    if(action==='reset'&&!historical()&&mode==='编辑'){
      if(!confirm('撤销本次编辑和未保存的换图？'))return
      const seed=register.current(person).seed, form=dialog.querySelector('form')
      for(const f of register.fields(seed)){
        const val=register.read(seed,f.path)??''
        if(f.kind==='elements'){
          for(const c of form.querySelectorAll('[name="elements"]'))c.checked=val.includes(c.value)
        }else form.querySelector('[name="'+f.path+'"]').value=val
      }
      illustrations.reset()
      dirty=false;reset=true
      form.querySelector('#editHelp').textContent='已撤销本次编辑。'
      return
    }
    if(mode!=='五维'||canSpend(p))return
    const i=+arg
    if(action==='add'&&register.sum(delta)<p.unspent&&delta[i]<p.limits[i])delta[i]++
    if(action==='subtract'&&delta[i]>0)delta[i]--
    if(action==='clear')delta.fill(0)
    if(action==='commit'){
      const n=register.sum(delta)
      if(!n||n>p.unspent||delta.some((v,j)=>v<0||v>p.limits[j]))return
      const changes=attributes.flatMap((name,j)=>delta[j]?[name+' +'+delta[j]]:[])
      close()
      fillActionDraft('我分配五维点数，'+changes.join('、')+'。')
      return
    }
    const scroll=dialog.querySelector('.points').scrollTop
    paint('',key)
    dialog.querySelector('.points').scrollTop=scroll
  })
  window.addEventListener('beforeunload',e=>{
    if(dirty||illustrations.changed()){e.preventDefault();e.returnValue=''}
  })
  return {open,active:()=>dialog.open}
})()
;
const outfit=(()=>{
  const elements=[...'金木水火土']
  const slotType=slot=>slot.replace(/[一二]$/,'')
  const badge=x=>RemakeIcons.icon(x,{kind:'装备',type:slotType(x.slot),empty:!x.名称})
  const rule=(text,note='')=>'<h4 class="studyRule">'+text+'<i></i><small>'+note+'</small></h4>'
  const grade=x=>'<em data-quality="'+x.品质+'">'+x.品质+'品</em>'
  const mark=s=>esc(s).replace(/\d[\d,]*(?:\.\d+)?%?/g,v=>'<strong>'+v+'</strong>')
  function worn([slot,名称,描述,rank,完整度,图标]){
    const data=图标?.五行精华?图标:gearCatalog.worn.find(g=>g.名称===名称)
    return {...data,slot,名称,描述,完整度,品质:data?.品质||rank?.replace('品',''),五行:data?.五行||图标?.element}
  }

  function change(p,key){
    if(locked(p))return ''
    const [slot]=p.gear[view.slot],remove=key==='remove'
    persist(p.id,{type:'equipment',slot,remove,id:remove?model.people[0].gear[view.slot][5].id:key.slice(5)})
    return ''
  }
  function options(p,slot){
    return (p.spares||[]).filter(x=>x.位置===slotType(slot)).map(x=>({...x,slot}))
  }
  // 与 combat/equipment.mjs 的完整度状态、实际精华一致，五项分别取整。
  const condition=i=>i===100?'完好':i>=80?'轻损':i>=50?'破损':i>=20?'严重破损':i?'濒毁':'损坏'
  function values(x){
    const scale=10000-(100-x.完整度)**2
    return elements.map(k=>Math.round(x.五行精华[k]*scale/10000))
  }
  function locked(p){
    if(p.id!=='su')return '仅可查看'
    if(historical())return '本楼记录只读'
    if(view.scene==='fight')return '交锋中，战后可调整装备'
    return ''
  }
  function limit(p,x){
    if(!x.完整度)return '已损坏'
    const levels=['凡人','炼气','筑基','金丹','元婴','化神','炼虚','合体','大乘']
    const current=levels.findIndex(k=>p.rank?.startsWith(k))
    if(current<0)return '境界未明'
    return current<levels.indexOf(x.大境界)?'需'+x.大境界:''
  }
  // 对应 repair_items 的「全身和傀儡」，不含行囊内未穿戴的备用装备。
  const needsRepair=p=>p.gear.some(([,name,,,n])=>name&&n<100)||escort.hasDamagedPuppets(p)
  function intent(p,key){
    if(locked(p)||view.tab!=='装备')return ''
    if(key==='repairAll')return needsRepair(p)?'我维修全身穿戴的受损装备和所有受损傀儡。':''
    const x=worn(p.gear[view.slot])
    if(key==='repair'&&x.名称&&x.完整度<100)return '我维修「'+x.slot+'」的「'+x.名称+'」。'
    return ''
  }

  function portrait(p){
    const face=publicFace(p)||valley.shadow(p)
    return '<div class="gearPicture" style="'+(face.crop?cropStyle(face.crop.card):'')+'">'+
      imageTag(face,'','gearImage')+'</div><div class="gearOrbit" aria-hidden="true"></div>'
  }
  function figure(p,list){
    const cells=list.map((x,i)=>{
      const label=x.slot+' · '+(x.名称?x.名称+'，完整度 '+x.完整度+'%':'空位')
      const meta=x.名称?'<i class="slotHealth" style="--integrity:'+x.完整度+'%"></i>':''
      return button('equip:'+i,'<span class="slotMark">'+badge(x)+meta+'</span><span>'+x.slot+'</span>',
        isOn(view.slot===i)+' aria-label="'+esc(label)+'" title="'+esc(label)+'"','gearSlot '+(x.名称?'filled':'vacant')+(x.完整度<80?' injured':''))
    }).join('')
    const reason=locked(p)||(!needsRepair(p)?'全身装备与傀儡均完好':'')
    const label='全部维修，范围为已穿戴装备和持有的全部傀儡'
    const repair=p.id!=='su'?button('spares','<span class="slotMark">'+icon('囊')+'</span><span>备用</span>',
      'aria-label="查看'+p.name+'的备用装备"'+(p.spares?.length?'':' disabled'),'gearSlot gearAll'):button('gearOrder:repairAll','<span class="slotMark">'+icon('wrench')+'</span><span>全部维修</span>',
      'aria-label="'+label+'" title="'+(reason||label)+'"'+(reason?' disabled':''),'gearSlot gearAll')
    return '<section class="gearFigure" aria-label="穿戴部位">'+portrait(p)+cells+repair+'</section>'
  }
  function percent(n){
    return '<small class="gearPercent'+(n<80?' loss':'')+'" title="完整度 '+n+'%，'+condition(n)+'">'+
      '<span class="assist">完整度</span>'+n+'%</small>'
  }
  function heading(x,p){
    const name=esc(x.名称||x.slot)
    const title=p?button('history',name,'aria-label="翻看'+name+'的描述" title="翻看描述"'):name
    const n=x.完整度
    const repair=p&&!locked(p)&&n<100?smallButton('gearOrder:repair','wrench','维修'+x.slot+'的「'+name+'」'):''
    return '<div class="gearHeading">'+badge(x)+'<div><div class="gearName"><h3>'+
      title+'</h3>'+(p?percent(n):'')+repair+'</div><div class="gearMeta">'+
      (x.名称?grade(x)+'<i></i>'+x.大境界+' · '+x.子类:'尚未穿戴')+'</div></div></div>'
  }
  // 换装对照保留完整度刻度。
  function integrity(x){
    const n=x.完整度
    return '<div class="gearIntegrity '+(n<80?'injured':'')+'"><span>完整度 <b>'+n+'%</b></span>'+
      '<i aria-hidden="true"><b style="width:'+n+'%"></b></i><em>'+condition(n)+'</em></div>'
  }
  function essence(x,other){
    const amounts=values(x),before=other?.名称?values(other):null
    return '<div class="gearEssence" aria-label="五行精华">'+rule('五行精华',before?'与当前装备相比':'合计 '+num(amounts.reduce((a,b)=>a+b,0)))+
      '<div>'+elements.map((el,i)=>{
        const diff=before?amounts[i]-before[i]:0
        const change=before?'<small class="'+(diff>0?'gain':diff<0?'loss':'')+'">'+(diff>0?'+':'')+(diff?num(diff):'—')+'</small>':''
        return '<span>'+elementBadge(el)+'<b>'+num(amounts[i])+'</b>'+change+'</span>'
      }).join('')+'</div></div>'
  }
  function traits(x){
    return '<div class="gearTraits">'+x.词条.map(t=>'<p>'+icon('修为')+'<span>'+mark(t.描述)+'</span></p>').join('')+'</div>'
  }
  // 正面与换装对照取同一份折算值，五行方向与随行雷达图一致。
  function profile(x){
    const v=values(x),total=v.reduce((a,b)=>a+b,0)
    const loss=elements.reduce((a,k)=>a+x.五行精华[k],0)-total
    const labels=elements.map((k,i)=>'<span>'+elementBadge(k)+'<b>'+num(v[i])+'</b></span>').join('')
    const alt=elements.map((k,i)=>k+' '+num(v[i])).join('，')
    const peak=Math.max(1,...v)
    const chart='<div class="gearRadar'+(peak>=10000?' wideValues':'')+'" data-kind="'+(x.五行||elements[v.indexOf(peak)]||'')+'" role="img" aria-label="五行精华雷达图，'+alt+'">'+
      '<svg class="radar" viewBox="0 0 100 100" aria-hidden="true">'+radarPlot(v,peak,50,50,47)+'</svg>'+labels+'</div>'
    const totalLine='<div class="gearTotal">五行精华 <b>'+num(total)+'</b></div>'
    const note=loss?'<small class="gearNote">维修可恢复 '+num(loss)+' 点</small>':''
    const attacks=moves(x)
    return '<div class="gearProfile">'+chart+'<div class="gearEffects">'+totalLine+note+(attacks||traits(x))+'</div>'+
      (attacks?traits(x):'')+'</div>'
  }
  function moves(x){
    return x.攻击动作?'<div class="gearMoves">'+Object.entries(x.攻击动作).map(([key,move])=>'<span><b>'+key+'</b>'+esc(move)+'</span>').join('')+'</div>':''
  }
  function actions(p,x){
    if(p.id!=='su')return ''
    const lock=locked(p)
    const change=options(p,x.slot).length?button('gear:swap.0','更换','aria-haspopup="dialog"','wearButton'):''
    return '<div class="gearActions">'+
      (lock?'<small>'+lock+'</small>':button('gearChange:remove','卸下','','wearButton')+change)+'</div>'
  }
  function candidates(p,x,selected){
    return options(p,x.slot).map((y,i)=>{
      const reason=limit(p,y)
      return button('gear:swap.'+i,badge(y)+'<span><b>'+esc(y.名称)+'</b><small>'+grade(y)+' · '+
        (reason?'<em class="loss">'+reason+'</em>':y.大境界)+'</small></span>'+icon('right'),
        selected==null?'aria-haspopup="dialog"':isOn(selected===i),'gearChoice')
    }).join('')
  }
  function vacant(p,x){
    if(p.id!=='su')return heading(x)
    const choices=candidates(p,x)
    return heading(x)+(choices?rule('可选装备',options(p,x.slot).length+' 件')+'<div class="gearOptions">'+choices+'</div>':
      '<p class="emptyGear">行囊中没有适合此部位的装备。</p>')
  }
  function card(p,x){
    const turned=view.note==='history',blocked=limit(p,x),name=esc(x.名称)
    const story=x.描述||'暂无描述。'
    const front=heading(x,p)+(blocked?'<p class="loss">'+blocked+'，装备未生效</p>':'')+
      profile(x)+'<p class="gearStory">'+story+'</p>'
    const back='<header><h3>'+button('front',name,'aria-label="翻回'+name+'的属性" title="翻回属性"')+'</h3></header>'+
      '<div class="backText" tabindex="0" role="region" aria-label="'+name+'的描述"><p>'+story+'</p></div>'
    return '<div class="gearCard"><div class="turning'+(turned?' turned':'')+'">'+
      '<div class="faceFront gearStats" role="region" aria-label="'+name+'的属性" '+(turned?'inert':'')+'>'+front+'</div>'+
      '<section class="faceBack" '+(turned?'':'inert')+'>'+back+'</section></div></div>'
  }
  // 只在画幅变化时试排整段描述。卡片高度由外层分配，显隐描述不会改变被观察的尺寸。
  let observer
  function mount(){
    observer?.disconnect()
    const front=book.querySelector('.gearStats')
    if(!front)return
    const story=front.querySelector('.gearStory'),turn=front.querySelector('[data-key="history"]')
    const name=document.createTextNode(turn.textContent)
    observer=new ResizeObserver(()=>{
      story.hidden=false
      const fits=front.scrollHeight<=front.clientHeight
      story.hidden=!fits
      front.tabIndex=!fits&&front.scrollHeight>front.clientHeight?0:-1
      front.classList.toggle('canTurn',!fits)
      if(fits&&turn.isConnected){
        if(front.inert)flipCard(false)
        if(turn===document.activeElement)front.focus({preventScroll:true})
        turn.replaceWith(name)
      }else if(!fits&&name.isConnected)name.replaceWith(turn)
    })
    observer.observe(front.closest('.gearCard'))
  }
  function page(p){
    if(!p.gear){
      const known=p.item
      return '<div class="gearLayout otherGear"><div class="gearFigure">'+portrait(p)+'</div><div class="gearReading">'+
        rule('可见装备')+(known?itemInfo(badge({slot:known[0],名称:known[1]}),known[1],known[0],known[2]):
        '<p class="emptyGear">尚未辨认出随身装备。</p>')+'</div></div>'
    }
    const list=p.gear.map(worn),x=list[view.slot]
    const body=x.名称?card(p,x)+actions(p,x):vacant(p,x)
    return '<div class="gearLayout">'+figure(p,list)+'<section class="gearReading '+(x.名称?'':'isEmpty')+
      '" aria-live="polite" aria-label="'+x.slot+'">'+body+'</section></div>'
  }
  function panel(p,which){
    if(p.id!=='su'||!p.gear)return
    const [mode,raw]=which.split('.')
    if(mode!=='swap')return
    const x=worn(p.gear[view.slot])
    const choices=options(p,x.slot),i=Number(raw),y=choices[i]
    if(!y)return
    const reason=locked(p)||limit(p,y)
    const preview='<section class="gearPreview" aria-live="polite">'+heading(y)+integrity(y)+essence(y,x)+moves(y)+traits(y)+
      (x.名称?'<div class="gearPrevious">'+rule('当前 · '+esc(x.名称),x.完整度+'%')+traits(x)+'</div>':'')+
      '<p class="gearLore">'+esc(y.描述)+'</p></section>'
    const body=choices.length===1||view.tab==='行囊'?preview:'<div class="gearCompare">'+
      '<div class="gearOptions" aria-label="备用装备">'+candidates(p,x,i)+'</div>'+preview+'</div>'
    return {title:(x.名称?'更换':'穿戴')+' · '+x.slot,body:body+
      '<footer><div>'+(reason?'<span class="loss">'+reason+'</span>':'<small>'+(x.名称?'换下的装备将收入行囊':'穿戴至'+x.slot)+'</small>')+
      '</div>'+button('gearChange:wear.'+y.id,x.名称?'换上':'穿戴',reason?'disabled':'','apply')+'</footer>'}
  }
  return {page,mount,intent,panel,change,options,locked,limit,percent,traits,essence}
})()
;
// 行囊和装备页共用同一人物快照。只把未穿戴的装备实例放入物品格。
const pack=(()=>{
  const root=document.getElementById('scroll')
  const standard=['丹药','符箓','典籍','素材','装备','杂物']
  const unit={'丹药':'份','符箓':'张','典籍':'册'}
  const rarity=x=>x[5]?.grade||x[4]?.match(/([凡黄玄地天])品/)?.[1]||''
  const rank=x=>'凡黄玄地天'.indexOf(rarity(x))
  const grade=x=>rarity(x)?'<em data-quality="'+rarity(x)+'">'+rarity(x)+'品</em>':''
  // 左右分栏可放四排，上下排列给物品说明留出高度。
  function grid(){
    const width=root.clientWidth
    if(width<=620)return {cols:width<=355?4:width<560?5:6,lines:3}
    return {cols:width<=750?4:5,lines:4}
  }
  function size(){
    const {cols,lines}=grid()
    return cols*lines
  }
  function amountLabel(n){
    if(n<10000)return String(n)
    const scale=n>=1e8?1e8:1e4
    const precision=n/scale>=100?1:10
    return Math.floor(n*precision/scale)/precision+(scale===1e8?'亿':'万')
  }
  function inventory(p){
    const rows=p.bag.filter(x=>x[2]>0)
    for(const g of p.spares||[]){
      rows.push(['装备',g.名称,1,g.描述,g.大境界+' · '+g.品质+'品',null,g])
    }
    return rows
  }
  function results(p){
    const q=view.find.trim().toLocaleLowerCase()
    const rows=inventory(p).filter(x=>(view.filter==='全部'||view.filter===x[0])&&
      (!q||[x[1],x[0],x[4],x[5]?.skill,x[6]?.子类,x[6]?.位置,x[6]?.五行].some(s=>String(s??'').toLocaleLowerCase().includes(q))))
    if(view.order==='品阶')rows.sort((a,b)=>rank(b)-rank(a))
    if(view.order==='数量')rows.sort((a,b)=>b[2]-a[2])
    return rows
  }
  function bookSeal(state,short=false){
    const text=short?(state.learned?'已学':'已读'):state.label
    return '<span class="bookSeal'+(state.learned?' learned':'')+'">'+text+'</span>'
  }
  function tile(x,detail=false,state=null){
    const [kind,,n]=x
    let mark=''
    if(kind==='装备'){
      if(!detail&&x[6].完整度<80)mark='<i class="packWear">'+x[6].完整度+'%</i>'
    }else if(detail&&n>=10000){
      const full='持有 '+num(n)+' '+(unit[kind]||'件')
      mark='<button type="button" class="packQuantity" aria-label="'+full+'">'+amountLabel(n)+'<span>'+full+'</span></button>'
    }else if(detail||n>1){
      mark='<small>'+(detail?'<span class="assist">持有 </span>'+n+'<span class="assist"> '+(unit[kind]||'件')+'</span>':amountLabel(n))+'</small>'
    }
    return '<span class="itemTile">'+goodsArt(x)+mark+(state?bookSeal(state,true):'')+'</span>'
  }
  function cell(p,x,i){
    const [kind,name,n]=x
    const state=kind==='典籍'?study.bookState(p,x):null
    const label=state?'，'+state.label:''
    return button('goods:'+i,tile(x,false,state)+'<b'+(name.length===6?' class="six"':'')+'>'+esc(name)+'</b>',
      isOn(i===view.goods)+' aria-label="'+esc(name)+'，'+num(n)+' '+(unit[kind]||'件')+label+'" title="'+esc(name)+' · '+esc(x[4])+' × '+num(n)+label+'"','packCell')
  }
  function heading(x,hint,control){
    const [kind,name,,,info,meta,art]=x
    const type=kind==='装备'?art.子类:meta?.kind||kind
    return '<div class="packHeading">'+tile(x,true)+'<div class="packTitle"><div class="gearName"><h3 class="'+
      (name.length>=6?'longName':'')+'">'+esc(name)+'</h3>'+(kind==='装备'?outfit.percent(art.完整度):'')+'</div><div class="gearMeta">'+grade(x)+type+' · '+
      esc(info.split(' · ')[0])+(hint?'<span class="packHint">'+esc(hint)+'</span>':'')+'</div></div>'+control+'</div>'
  }
  function equipActions(p,g){
    return p.gear.map(([slot,name],i)=>{
      const index=outfit.options(p,slot).findIndex(y=>y.id===g.id)
      if(index<0)return ''
      return button('tryGear:'+i,slot+' · '+(name?'更换':'穿戴'),'aria-haspopup="dialog" title="'+slot+' · '+(name||'空位')+'"','packApply')
    }).join('')
  }
  function useButton(kind,reading){
    if(!['丹药','符箓','典籍'].includes(kind))return ''
    if(reading?.state)return bookSeal(reading.state)
    if(historical())return '<small>本楼记录只读</small>'
    if(reading&&(reading.lock||!reading.hours))return ''
    if(view.scene==='fight')return '<small>交锋中，战后可用</small>'
    const label=kind==='典籍'?'研读':kind==='丹药'?'服用':'使用'
    return button('bagAction',label,'','packApply')
  }
  function describe(p,x){
    const [kind,name,,description,,,art,effect]=x
    const lore=description?'<p class="packLore">'+description+'</p>':''
    const reading=kind==='典籍'?study.readBook(p,x):null
    const mine=p.id==='su'
    let content='',hint='',control=mine?useButton(kind,reading):reading?.state?bookSeal(reading.state):''
    if(kind==='装备'){
      const reason=outfit.locked(p)||outfit.limit(p,art)
      if(mine)control=reason?'<small class="packWarning">'+reason+'</small>':'<div class="packActions">'+equipActions(p,art)+'</div>'
      content=outfit.essence(art)+outfit.traits(art)+lore
    }else if(reading?.state){
      const {read,learned,recipe,move}=reading.state
      hint=reading.skill
      const note=learned?(read?'本册已研读':'本册未研读'):
        reading.配方ID&&reading.完整度<100?'残方 '+reading.完整度+'% · 仅感悟，未习得配方':''
      const link=recipe>=0?button('materialRecipe:'+recipe,icon('历练')+'查看配方'+icon('right'),'aria-haspopup="dialog"','toRecipe'):
        move>=0?button('move:'+move,icon('修行')+'查看功法'+icon('right'),'aria-haspopup="dialog"','toRecipe'):''
      content=lore+(note||link?'<div class="packRead"><span>'+note+'</span>'+link+'</div>':'')
    }else if(reading){
      const t=reading
      hint=t.skill
      content=lore+'<div class="packRead">'+
        (t.lock||!t.hours?'<span class="packWarning">'+esc(t.notice)+'</span>':'')+
        (t.hours?'<span>研读分 '+(t.points==null?'未知':num(t.points))+' · 门槛 '+num(t.gate)+'</span>'+
          '<span>需 '+t.hours+' 时辰</span>':'')+'</div>'
    }else{
      const recipes=kind==='素材'?(p.recipes||[]):[]
      const purpose=recipes.find(r=>r.materials.includes(x[6].id))
      if(purpose)hint=purpose.skill+' · '+(purpose.materials[0]===x[6].id?'主材':'辅材')
      const links=recipes.map((r,i)=>r.materials.includes(x[6].id)?
        button('materialRecipe:'+i,icon('历练')+esc(r.name)+icon('right'),'aria-haspopup="dialog"','toRecipe'):'').join('')
      const values=art?.五行精华
      const essence=values?'<div class="materialEssence">五行精华 '+Object.entries(values).map(([k,v])=>'<span>'+elementBadge(k)+num(v)+'</span>').join('')+'</div>':''
      content=(effect?'<p class="packEffect">'+icon('修为')+'<span>'+esc(effect).replace(/\d+(?:\.\d+)?%/g,'<b>$&</b>')+'</span></p>':'')+
        lore+(essence||links?'<div class="packMaterial">'+essence+links+'</div>':'')
    }
    const focus=kind==='装备'||kind==='典籍'?' tabindex="0" role="region" aria-label="'+esc(name)+'的属性与描述"':''
    return '<section class="packDetail" aria-live="polite"><div class="packScroll"'+focus+'>'+heading(x,hint,control)+content+'</div></section>'
  }
  function display(p){
    const rows=results(p),{cols,lines}=grid(),step=cols*lines
    if(view.goods>=rows.length)view.goods=Math.max(0,rows.length-1)
    const page=Math.floor(view.goods/step),start=page*step,pages=Math.ceil(rows.length/step)
    const pager='<div class="packPager" title="共 '+rows.length+' 项">'+(pages>1?
      smallButton('packPage:prev','prev','上一页物品',page?'':'disabled')+
      '<span>'+(page+1)+'/'+pages+'</span>'+smallButton('packPage:next','right','下一页物品',page+1<pages?'':'disabled'):
      '<small class="packTotal">'+rows.length+' 项</small>')+'</div>'
    const visible=rows.slice(start,start+step)
    const slots=Math.max(2,Math.ceil(visible.length/cols))*cols
    const tileList=visible.map((x,i)=>cell(p,x,start+i)).join('')+
      '<i class="packVacant" aria-hidden="true"></i>'.repeat(slots-visible.length)
    const noMatch=view.find?'没有找到相符的物品':'这里还没有物品'
    return {pager,count:rows.length,body:rows.length?
      '<div class="packTiles" style="--columns:'+cols+';--rows:'+lines+'" role="group" aria-label="物品">'+tileList+'</div>'+describe(p,rows[view.goods]):
      '<div class="packEmpty">'+icon('search')+'<p>'+noMatch+'</p>'+button('resetBag','查看全部物品')+'</div>'}
  }
  function page(p){
    if(!p.bag)return '<div class="noKit">'+icon('囊')+'<p>尚无'+p.name+'的行囊记录。</p></div>'
    const keys=[...new Set([...standard,...p.bag.map(x=>x[0])])].filter(k=>k==='装备'?p.id==='su'||p.spares?.length:p.bag.some(x=>x[0]===k))
    if(!keys.includes(view.filter))view.filter='全部'
    const tabs='<nav class="choices" aria-label="物品类别">'+['全部',...keys].map(k=>{
      const sign=k==='装备'?k:marks['分'+k]?'分'+k:'分杂物'
      return button('filter:'+k,icon(sign),isOn(view.filter===k)+' aria-label="'+esc(k)+'" title="'+esc(k)+'"')
    }).join('')+'</nav>'
    const wallet=p.purse==null?'':'<div class="packFunds" title="灵石 '+num(p.purse)+'">'+RemakeIcons.icon(null,{kind:'灵石',type:'灵石'})+
      '<span>灵石</span><b>'+num(p.purse)+'</b>'+
      (p.purse>=10000?'<button class="shortFunds" aria-label="灵石 '+num(p.purse)+'">'+amountLabel(p.purse)+
        '<span>灵石 '+num(p.purse)+'</span></button>':'<b class="shortFunds">'+num(p.purse)+'</b>')+'</div>'
    const {pager,body}=display(p)
    const order=['默认','品阶','数量'].map(k=>'<option '+(view.order===k?'selected':'')+'>'+k+'</option>').join('')
    const prompt=view.filter==='全部'?'搜索物品…':'搜索'+esc(view.filter)+'…'
    return '<div class="packPage"><div class="packTools">'+tabs+
      '<label>'+icon('search')+'<input id="packSearch" name="packSearch" type="search" aria-label="搜索行囊" maxlength="36" autocomplete="off" placeholder="'+prompt+'" value="'+esc(view.find)+'"></label>'+
      '<select id="packSort" name="packSort" aria-label="物品排序" title="默认顺序、品阶或数量从高到低">'+order+'</select>'+
      pager+wallet+'</div><div class="packResults">'+body+'</div></div>'
  }
  function update(announce=true){
    const resultsNode=book.querySelector('.packResults')
    if(!resultsNode)return
    const {pager,count,body}=display(valley.cast(view.scene,view.local).find(p=>p.id===view.person))
    book.querySelector('.packPager').outerHTML=pager
    resultsNode.innerHTML=body
    if(announce)$('#notice').textContent='找到 '+count+' 项'
    reflect()
  }
  function use(key,arg){
    const p=valley.cast(view.scene,view.local).find(x=>x.id===view.person)
    if(view.tab!=='行囊'||p?.id!=='su')return
    const x=results(p)[view.goods]
    if(!x)return
    const [kind,name]=x
    if(key==='tryGear'&&kind==='装备'){
      const slot=p.gear[+arg]?.[0]
      if(!slot)return
      const n=outfit.options(p,slot).findIndex(g=>g.id===x[6].id)
      if(n<0)return
      view.slot=+arg
      inspector.open('装备',p.id,key+':'+arg,'swap.'+n)
    }else if(key==='materialRecipe'){
      const r=p.recipes?.[+arg]
      if(!r||(kind==='典籍'?study.bookState(p,x)?.recipe!==+arg:!r.materials.includes(x[6].id)))return
      view.craft=r.skill
      inspector.open('配方',p.id,key+':'+arg,p.recipes.filter(t=>t.skill===r.skill).indexOf(r))
    }else if(key==='bagAction'&&!historical()&&view.scene!=='fight'){
      if(kind==='典籍'){
        const b=study.readBook(p,x)
        if(b.hours&&!b.lock)fillActionDraft('我研读《'+name+'》。')
      }
      if(kind==='丹药')fillActionDraft('我服用一份「'+name+'」。')
      if(kind==='符箓')fillActionDraft('我使用一张「'+name+'」。')
    }
  }
  // 按原装备实例定位。搜索条件不匹配或穿入空槽时，留在相邻格。
  function afterEquip(previous){
    const items=results(valley.cast(view.scene,view.local)[0])
    const index=items.findIndex(x=>x[0]==='装备'&&x[6].id===previous)
    view.goods=index>=0?index:Math.max(0,Math.min(view.goods,items.length-1))
    return items.length?'goods:'+view.goods:'resetBag'
  }
  root.addEventListener('change',e=>{
    if(e.target.id!=='packSort')return
    view.order=e.target.value
    view.goods=0
    update()
  })
  let limit=size()
  new ResizeObserver(()=>{
    const next=size()
    if(limit!==next){limit=next;update(false)}
  }).observe(root)
  return {page,update,use,size,afterEquip}
})()
;
// 灵兽与傀儡共用一个战外出战位。维修直接追加草稿，喂养和授技需先选定素材或功法。
const escort=(()=>{
  const beast=u=>u.类别==='灵兽'
  const section=(name,aside='')=>'<h3 class="studyRule">'+name+'<i></i><small>'+aside+'</small></h3>'
  const badge=(u,portraitFrame=false)=>RemakeIcons.icon(u,{kind:u.类别,name:rawName(u),prototypeName:u.原型,element:u.五行,rank:u.品质,portraitFrame})
  const art=a=>RemakeIcons.icon(a,{kind:'功法'})
  const rank=u=>'<em data-quality="'+u.品质+'">'+u.品质+'品</em>'
  const status=u=>!u.health?(beast(u)?'力竭':'停机'):u.出战?'出战':''
  const label=u=>u.name+(u.数量>1?' × '+u.数量:'')
  const rawName=u=>u.名称
  const numbers=u=>u.成员.reduce((sum,m)=>[sum[0]+m[0],sum[1]+m[1]],[0,0])
  function group(p){
    const cfg=p.出战配置
    return p.entourage.map((x,index)=>{
      const [health,mana]=numbers(x)
      return {...x,index,name:x.别名,text:x.描述,health,mana,出战:cfg?.类别===x.类别&&cfg.名称===x.名称}
    })
  }
  function current(p,list=group(p)){
    return list.find(x=>x.index===view.ally)||list.find(x=>x.出战)||list[0]
  }
  function select(index){
    if(view.ally!==index){view.unitPage=1;view.damaged=false}
    view.ally=index
    view.note=''
  }
  function lock(p){
    if(p.id!=='su')return '随行只读'
    if(historical())return '本楼为历史快照，只可查阅。'
    if(view.scene==='fight')return '交锋中，实际出战情况见战况。'
    if(!p.meters[0]||p.age[0]>=p.age[1])return '当前无法安排随行。'
    return ''
  }
  const types=['灵兽','傀儡']
  const byKind=list=>types.flatMap(k=>list.filter(t=>t.类别===k))
  const quantity=(list,k)=>num(list.reduce((n,t)=>n+t.数量,0))+(k==='灵兽'?' 只':' 具')
  function entry(t,u,full=false){
    const title=[t.类别,label(t),esc(t.原型),t.rank,status(t)].filter(Boolean).join('，')
    const meta=esc(t.原型)+(full?' · '+t.rank:'')
    return button((full?'allyPick:':'ally:')+t.index,thumbnail(t)+
      '<span class="allyName"><b>'+t.name+'</b><small>'+meta+'</small></span>'+
      (t.数量>1?'<span class="allyQty">×'+num(t.数量)+'</span>':'')+(status(t)?'<i>'+status(t)+'</i>':''),
      isOn(t.index===u.index)+' aria-label="'+title+'" title="'+title+'"','allyEntry')
  }
  // 两类伙伴共用一条名册。按当前画幅容纳的格数分页，不为数量较少的一类保留空位。
  function populate(nav,list,u){
    const horizontal=nav.clientWidth>nav.clientHeight
    const groups=types.filter(k=>list.some(t=>t.类别===k))
    const space=horizontal?nav.clientWidth:nav.clientHeight-6
    const cell=horizontal?49:54,heading=horizontal?22:30
    const starts=[0]
    if(list.length*cell+groups.length*heading>space){
      const limit=space-(horizontal?74:39)
      let used=0
      for(let i=0;i<list.length;i++){
        const size=cell+(list[i-1]?.类别===list[i].类别?0:heading)
        if(used&&used+size>limit){starts.push(i);used=heading+cell}
        else used+=size
      }
    }
    const selected=list.indexOf(u),pages=starts.length
    const page=starts.findLastIndex(start=>start<=selected)
    const key=starts.join(',')
    if(nav.dataset.pages===key)return
    const focused=nav.contains(document.activeElement)?document.activeElement.dataset.key:null
    const rows=list.slice(starts[page],starts[page+1])
    const turn=(direction,index)=>smallButton('allyPage:'+direction,direction==='prev'?'prev':'right',
      direction==='prev'?'上一页随行':'下一页随行',list[index]?'data-index="'+list[index].index+'"':'disabled')
    const browse=button('allyShow:directory',icon('search')+'名册','aria-label="查找随行伙伴，共 '+list.length+' 项" aria-haspopup="dialog"','allyBrowse')
    const tools=pages>1?'<div class="allyPager">'+browse+'<div>'+turn('prev',starts[page-1])+
      '<span aria-label="第 '+(page+1)+' 页，共 '+pages+' 页">'+(page+1)+'/'+pages+'</span>'+turn('next',starts[page+1])+'</div></div>':''
    nav.dataset.pages=key
    nav.innerHTML=tools+groups.map(k=>{
      const items=rows.filter(t=>t.类别===k)
      if(!items.length)return ''
      return section(k,quantity(list.filter(t=>t.类别===k),k))+items.map(t=>entry(t,u)).join('')
    }).join('')
    if(focused)([...nav.querySelectorAll('button:enabled')].find(b=>b.dataset.key===focused)||
      nav.querySelector('.allyEntry[aria-pressed=true]')).focus({preventScroll:true})
  }
  function directory(p){
    const list=group(p)
    const tabs=['全部',...types.filter(k=>list.some(t=>t.类别===k))]
    if(list.some(t=>t.出战))tabs.push('出战')
    const filters=tabs.map(k=>button('allyFilter:'+k,k,isOn(k==='全部'))).join('')
    return {title:'随行名册',mode:'随行名册',body:
      '<div class="allyFinder"><div class="allyFilters" role="group" aria-label="筛选随行">'+filters+'</div>'+
      '<label>'+icon('search')+'<input type="search" id="allySearch" name="allySearch" autocomplete="off" aria-label="搜索名字、原型或特长" placeholder="名字、原型或特长…" maxlength="48" autofocus></label></div>'+
      '<div class="allyCount" role="status"></div><div class="inset allyResults"></div>'}
  }
  function search(dialog,p,kind){
    const filters=dialog.querySelector('.allyFilters')
    if(kind)for(const b of filters.children)b.setAttribute('aria-pressed',b.dataset.key==='allyFilter:'+kind)
    const active=filters.querySelector('[aria-pressed=true]').dataset.key.split(/:(.*)/s)[1]
    const q=dialog.querySelector('#allySearch').value.trim().toLocaleLowerCase()
    const list=group(p),u=current(p,list)
    const matches=list.filter(t=>(active==='全部'||active===t.类别||active==='出战'&&t.出战)&&
      (!q||[rawName(t),t.原型,t.类别,t.五行,t.品质+'品',t.rank,t.生产特长,t.生产词条,...specialties(t),...t.技能.map(a=>a.名称)]
        .some(s=>String(s??'').toLocaleLowerCase().includes(q))))
    dialog.querySelector('.allyCount').textContent=matches.length?'共 '+num(matches.length)+' 项':'没有找到符合条件的伙伴'
    const results=dialog.querySelector('.allyResults')
    results.innerHTML=types.map(k=>{
      const rows=matches.filter(t=>t.类别===k)
      return rows.length?section(k,quantity(rows,k))+rows.map(t=>entry(t,u,true)).join(''):''
    }).join('')||button('allyReset','清除筛选')
    results.scrollTop=0
  }
  // 头像位缺图用剪影，图标位缺图仍按当次定义查图鉴。已取景的伙伴共用一个方头像。
  function silhouette(u){
    return '<span class="allyShadow" data-kind="'+u.类别+'" data-shape="'+esc(u.形)+'" aria-hidden="true"></span>'
  }
  function thumbnail(u,avatar=false){
    const face=valley.portraits[u.id]
    if(!face&&!avatar)return badge(u)
    return '<span class="allyThumb" aria-hidden="true">'+(face?cropImage(face,'avatar'):silhouette(u))+badge(u,true)+'</span>'
  }
  function emblem(u){
    return '<span class="allyMoon" aria-hidden="true"><span class="allyHills">'+silhouette(u)+'</span></span>'
  }
  function picture(u,reason){
    const face=valley.portraits[u.id],turned=view.note==='history'
    const art=face?'<span class="allyPrint">'+cropImage(face,'card')+'</span>':emblem(u)
    const edit=historical()||view.person!=='su'?'':smallButton('allyShow:art','pencil',(face?'调整':'上传')+u.name+'立绘和头像','aria-haspopup="dialog"')
    const zoom=smallButton('allyZoom','zoom','放大查看'+u.name+'立绘','aria-haspopup="dialog"')
    const order=view.person!=='su'?'':reason?'<small class="allyLocked" title="'+reason+'">'+
      (historical()?'历史快照':view.scene==='fight'?'交锋中':'无法出战')+'</small>':
      button('allyOrder',icon(u.出战?'rewind':'战况')+(u.出战?'收回':'出战'),
        u.出战||u.health?'':'disabled','dispatch'+(u.出战?' recall':''))
    const identity=[esc(u.原型),u.rank,esc(u.体型)]
    const title='<span class="allyCaption"><span class="allyTitle"><b>'+u.name+'</b>'+elementBadge(u.五行)+rank(u)+'</span>'+
      '<span class="allyRealm">'+identity.map(s=>'<span>'+s+'</span>').join('')+'</span></span>'
    const front=button('history','<span class="allyArt">'+art+'</span>'+title,
      'aria-label="翻看'+u.name+'的描述" aria-description="'+[u.五行+'属',u.品质+'品',...identity].join('，')+'" title="翻看描述"','allyFace')
    const effect=u.生产说明?'<p class="allyEffect">'+esc(u.生产词条)+'可'+esc(u.生产说明)+'。</p>':''
    const back='<header><h3>'+button('front',u.name,'aria-label="翻回'+u.name+'的正面"')+'</h3></header>'+
      '<div class="backText" tabindex="0" role="region" aria-label="'+u.name+'的描述"><p>'+(u.text||'暂无描述。')+'</p>'+effect+'</div>'
    return '<div class="allyPortrait"><div class="turning'+(turned?' turned':'')+'">'+
      '<div class="faceFront" '+(turned?'inert':'')+'>'+front+order+'<div class="artTools">'+zoom+edit+'</div></div>'+
      '<section class="faceBack" '+(turned?'':'inert')+'>'+back+'</section></div></div>'
  }
  function zoom(p){
    const u=current(p)
    if(!u)return
    const face=valley.portraits[u.id]
    const plate=face?.src?'':face?'<span class="artSample" data-print="'+face.sample+'"></span>':emblem(u)
    gallery.show({id:u.id,rawName:rawName(u)},plate)
  }
  const unitLimit=3
  const damage=u=>u.成员.filter(m=>m[0]<u.hp).length
  const hasDamagedPuppets=p=>group(p).some(u=>!beast(u)&&damage(u)>0)
  const specialties=u=>(beast(u)?u.特长:u.战斗倾向)||[]
  const canRaise=u=>beast(u)&&u.数量===1&&u.health&&u.寿元?.年龄<u.寿元?.寿命
  function meters(u,care){
    const meter=(k,n,max)=>ring(k,n,max,null,true)
    const vitality=meter(beast(u)?'气血':'结构',u.health,u.hp*u.数量)+meter('灵气',u.mana,u.mp*u.数量)
    const feed=care?smallButton('allyShow:feed','root','喂养'+u.name,'aria-haspopup="dialog"'):''
    const growth=beast(u)?'<div class="allyGrowth">'+meter('修为',u.修炼进度.修炼进度,100)+feed+'</div>'+
      meter('寿元',u.寿元.年龄,u.寿元.寿命):''
    return '<div class="allyRings">'+vitality+growth+'</div>'+traits(u)
  }
  function traits(u){
    const row=(label,items)=>'<div><dt>'+label+'</dt><dd>'+items+'</dd></div>'
    const entry=(key,value)=>'<span>'+esc(key)+' <b>'+value+'</b></span>'
    const combat=specialties(u).map(k=>{
      const n=u.战斗技艺?.[k]
      return entry(k,n==null?'':'<span class="fullScore">'+num(n)+'</span><span class="shortScore">'+chartNumber(n)+'</span>')
    }).join('')
    let other=''
    if(u.生产特长){
      const score=u.同境辅助==null?'':'同境辅助 +'+num(u.同境辅助)+' 分'
      other=row('生产',entry(u.生产特长,score))
      if(u.生产词条){
        const desc=u.生产说明||''
        const what=desc.replace(/^(提高|降低)/,'').replace('首次研发新配方的','首次研发')
        const sign=desc.startsWith('提高')?'+':desc.startsWith('降低')?'−':''
        const effect=u.词条值==null?'':sign+num(u.词条值*(u.词条单位==='%'?100:1))+u.词条单位
        other+=row('词条','<span title="'+esc(desc)+'">'+esc(u.生产词条)+' <b><span class="effectText">'+esc(what)+'</span> '+effect+'</b></span>')
      }
    }else if(beast(u)){
      const base=Object.entries(u.战斗技艺||{}).filter(([k])=>!specialties(u).includes(k))
      if(base.length)other=row('基础',entry('其余'+base.length+'项','各 '+num(base[0][1])))
    }
    if(!beast(u)){
      other+=row('机体',entry('完整度',num(100*u.health/(u.数量*u.hp))+'%')+
        entry('受损',damage(u)+(u.数量>unitLimit?'<span class="unitTotal">/'+u.数量+'</span>':'')+' 具'))
    }
    return '<dl class="allyFacts">'+(combat?row('战斗',combat):'')+other+'</dl>'
  }
  function skills(u,care){
    const moves=u.技能.map((a,i)=>{
      const detail=button('allyShow:skill.'+i,art(a)+'<span><b>'+esc(a.名称)+'</b><small><span class="allyCost">'+a.类型+' · </span>'+
        esc(a.消耗).replace(/: (\d+)/,(_,n)=>' '+num(+n))+'</small></span>','aria-haspopup="dialog"','allySkill')
      const teach=care?smallButton('allyShow:teach.'+i,'book','授技，替换第 '+(i+1)+' 槽的「'+esc(a.名称)+'」','aria-haspopup="dialog"'):''
      return '<div class="allyMove">'+detail+teach+'</div>'
    }).join('')
    return '<div class="allySkills"><span>技能</span>'+moves+'</div>'
  }
  const kinds=[...'金木水火土']
  const chartNumber=new Intl.NumberFormat('zh-CN',{notation:'compact',maximumFractionDigits:1,useGrouping:false}).format
  function equipment(u){
    const parts=beast(u)?[u.天然攻击,u.天然防御]:[{名称:'机体',五行精华:u.五行精华}]
    const max=Math.max(1,...parts.flatMap(x=>kinds.map(k=>x.五行精华[k]??0)))
    return {parts,max}
  }
  function chart(kind,name,axes,values,limit){
    const title=kind+(name?' · '+esc(name):'')
    const label=axes.map((k,i)=>k+' '+num(values[i])).join('，')
    const labels=axes.map((k,i)=>{
      const [x,y]=[[85,14],[143,41],[126,103],[44,103],[27,41]][i]
      const offset=i===1||i===4?'x="'+x+'" dy="1.15em"':'dx="4"'
      return '<text text-anchor="middle" x="'+x+'" y="'+y+'">'+k+'<tspan '+offset+'>'+chartNumber(values[i])+'</tspan></text>'
    }).join('')
    return '<span class="allyChart" data-part="'+kind+'"><b>'+title+'</b>'+
      '<svg class="radar" viewBox="0 0 170 110" role="img" aria-label="'+title+'雷达图，'+label+'">'+
      radarPlot(values,limit,85,54,36)+labels+'</svg></span>'
  }
  const machineState=(hp,max)=>hp===max?'完好':hp?'受损':'停机'
  function unitTools(pages,count){
    const page=view.unitPage
    const filter=button('damaged','只看受损',isOn(view.damaged)+(count?'':' disabled'),'unitFilter')
    const jump='<select id="unitJump" name="unitJump" data-key="unitJump" aria-label="跳转机体页码">'+
      Array.from({length:pages},(_,i)=>'<option value="'+(i+1)+'"'+(i+1===page?' selected':'')+'>'+(i+1)+'/'+pages+'</option>').join('')+'</select>'
    return '<div class="unitTools">'+filter+'<div>'+
      smallButton('unitStep:prev','prev','上一页机体',page===1?'disabled':'')+jump+
      smallButton('unitStep:next','right','下一页机体',page===pages?'disabled':'')+'</div></div>'
  }
  function unitTable(u,reason){
    const count=damage(u)
    const repair=n=>smallButton('allyRepair:'+n,'wrench','维修'+u.name+(n?'第 '+n+' 具':'全部受损机体'))
    const enabled=!reason&&count>0
    // 先保留原始成员序号，再筛选和分页。第 0 项始终代表该组全部受损机体。
    if(u.数量<=unitLimit||!count)view.damaged=false
    const indexes=u.成员.map((_,i)=>i).filter(i=>!view.damaged||u.成员[i][0]<u.hp)
    const pages=Math.ceil(indexes.length/unitLimit)
    view.unitPage=Math.max(1,Math.min(view.unitPage,pages))
    const start=(view.unitPage-1)*unitLimit
    const rows=indexes.slice(start,start+unitLimit).map(i=>{
      const [hp,mp]=u.成员[i]
      return '<tr><th scope="row">第'+(i+1)+'具</th><td>'+num(hp)+'</td><td>'+num(mp)+
        '</td><td class="'+(hp<u.hp?'cracked':'')+'">'+machineState(hp,u.hp)+'</td>'+
        (enabled?'<td class="allyRepair">'+(hp<u.hp?repair(i+1):'')+'</td>':'')+'</tr>'
    }).join('')
    const table='<div class="allyUnits"><table aria-label="机体明细"><thead><tr><th scope="col">机体</th>'+
      '<th scope="col">结构</th><th scope="col">灵气</th><th scope="col">状态</th>'+
      (enabled?'<th scope="col" class="allyRepair">'+repair(0)+'</th>':'')+'</tr></thead><tbody>'+rows+'</tbody></table></div>'
    return {table,tools:u.数量>unitLimit?unitTools(pages,count):''}
  }
  function overview(u,units){
    const {parts,max}=equipment(u)
    let graphs=''
    if(beast(u)){
      const stats=attributes.map(k=>u.属性[k])
      graphs=chart('五维','',attributes,stats,radarLimit(stats))
    }
    // 攻防两图按同一上限绘制。
    graphs+=parts.map((part,i)=>chart(beast(u)?(i?'防':'攻'):'机体五行',beast(u)?part.名称:'',
      kinds,kinds.map(k=>part.五行精华[k]??0),max)).join('')
    return '<div class="allyOverview"><div class="allyCharts">'+graphs+'</div>'+units+'</div>'
  }
  function page(p){
    const list=group(p),u=current(p,list)
    if(!u)return '<div class="noKit">'+icon('随行')+'<p>未见'+p.name+'携带灵兽或傀儡。</p></div>'
    const reason=lock(p),care=!reason&&canRaise(u)
    const {table,tools}=beast(u)?{table:'',tools:''}:unitTable(u,reason)
    return '<div class="allyBook"><nav class="entourage" aria-label="随行名册"></nav><section class="allyPage" aria-live="polite">'+
      '<div class="allyScene"><div class="allyVitals">'+meters(u,care)+tools+'</div>'+picture(u,reason)+'</div>'+
      overview(u,table)+skills(u,care)+'</section></div>'
  }
  let observer
  function mount(p){
    observer?.disconnect()
    const nav=document.querySelector('.entourage')
    if(!nav)return
    const list=byKind(group(p)),u=current(p,list)
    const update=()=>populate(nav,list,u)
    update()
    observer=new ResizeObserver(update)
    observer.observe(nav)
  }
  function dispatch(p){
    const u=current(p)
    if(!u||lock(p)||(!u.出战&&!u.health))return ''
    persist(p.id,{type:'partner',kind:u.出战?'收回':u.类别,beast:model.people[0].entourage[u.index].名称})
    return ''
  }
  function repair(p,n){
    const u=current(p)
    if(!u||beast(u)||lock(p)||!Number.isSafeInteger(n)||n<0)return
    if(n===0&&!damage(u))return
    if(n>0&&(n>u.数量||u.成员[n-1][0]>=u.hp))return
    const scope=n?'中的第 '+n+' 具':u.数量>1?'中所有受损的机体':''
    fillActionDraft('我维修傀儡「'+rawName(u)+'」'+scope+'。')
  }
  function artForm(u){
    return '<form id="allyArtForm"><div class="scrollFields">'+illustrations.form(u,emblem(u),badge(u,true))+
      '</div><p id="editHelp" role="status">同图分别取景，仅存本机。未设头像时，名册沿用图鉴图标。</p>'+
      '<footer>'+button('dismiss','取消')+'<button type="submit" disabled class="apply">保存立绘</button></footer></form>'
  }
  const options=items=>items.map((s,i)=>'<option value="'+i+'">'+s+'</option>').join('')
  const food=p=>p.bag.filter(x=>x[0]==='素材'&&x[2]>0)
  function lessons(p,u,slot){
    const occupied=u.技能.filter((_,i)=>i!==slot).map(a=>a.类型)
    return p.moves.map(row=>row[4]).filter(Boolean).map(a=>{
      const t=study.teaching(p,u,a)
      const conflict=([...study.slots,'阵法'].includes(a.类型)&&occupied.includes(a.类型))
      return {a,...t,lock:conflict?'请替换已有的'+a.类型+'技能':t.lock}
    }).sort((x,y)=>Number(!!x.lock)-Number(!!y.lock))
  }
  function field(name,key,choices){
    return '<label>'+name+'<select name="'+key+'">'+options(choices)+'</select></label>'
  }
  function actionBody(p,u,part,slot){
    if(part==='feed'){
      const items=food(p)
      return section('喂养素材',u.五行+'属 · 修为 '+num(u.修炼进度.修炼进度)+'%')+(items.length?
        field('选择素材','food',items.map(x=>esc(x[1])+' · '+x[4]+' × '+num(x[2])))+
        '<div class="ration">喂养数量'+smallButton('ration:less','minus','减少一份')+
        '<input type="number" name="quantity" autocomplete="off" min="1" value="1" step="1" aria-label="喂养数量">'+smallButton('ration:more','plus','增加一份')+'</div>':'<p>暂无可喂养的素材。</p>')
    }
    return section('传授功法','悟性 '+u.属性.悟性)+'<p>替换第 '+(slot+1)+' 槽的「'+esc(u.技能[slot].名称)+'」</p>'+
      field('选择功法','lesson',[])
  }
  function panel(p,which){
    if(which==='directory')return directory(p)
    const u=current(p),[part,i]=which.split('.')
    if(part==='skill'){
      return {title:u.name+' · 随行技能',mode:'功法',body:study.detail(p,u.技能[+i])}
    }
    if(part==='art'&&p.id==='su'&&!historical())return {title:u.name+' · 立绘',mode:'随行立绘',body:artForm(u)}
    const slot=Number(i)
    const allowed=canRaise(u)&&(part==='feed'||(part==='teach'&&u.技能[slot]))
    if(!allowed||lock(p))return null
    const label={feed:'喂养',teach:'授技'}[part]
    const body='<div class="inset allySetup" data-task="'+part+'"'+(part==='feed'?'':' data-slot="'+slot+'"')+'>'+actionBody(p,u,part,slot)+
      '<div class="allyPreview" role="status"></div></div><footer><small>仅填入指令，发送后结算。</small>'+
      button('allyConfirm','确认'+label,'disabled','apply')+'</footer>'
    return {title:thumbnail(u,true)+label+' · '+u.name,body}
  }
  function refresh(dialog,p,change){
    const el=dialog.querySelector('.allySetup')
    if(!el||lock(p))return ''
    const u=current(p),part=el.dataset.task
    const field=k=>el.querySelector('[name="'+k+'"]')
    const preview=el.querySelector('.allyPreview')
    let command='',message=''
    if(part==='feed'&&field('food')){
      const x=food(p)[Number(field('food').value)]
      const qty=el.querySelector('input')
      qty.max=Math.min(9999,x[2])
      if(change==='food')qty.value='1'
      if(change==='more')qty.stepUp()
      if(change==='less')qty.stepDown()
      const n=qty.valueAsNumber
      el.querySelector('[data-key="ration:less"]').disabled=n<=1
      el.querySelector('[data-key="ration:more"]').disabled=n>=Number(qty.max)
      const ready=qty.validity.valid&&Number.isInteger(n)
      message=goodsArt(x)+'<div>'+esc(x[1])+' · 持有 '+num(x[2])+' 份<small>'+
        (ready?'预计余下 '+num(x[2]-n)+' 份':'请输入 1 至 '+num(x[2])+' 的整数')+'</small></div>'
      if(ready)command='我用 '+n+' 份「'+x[1]+'」喂养灵兽「'+rawName(u)+'」。'
    }else if(part==='teach'){
      const slot=Number(el.dataset.slot),items=lessons(p,u,slot)
      const select=field('lesson')
      if(!select.options.length)select.innerHTML=options(items.map(({a,lock})=>esc(a.名称)+' · '+a.大境界+' · '+a.品质+'品'+(lock?'（'+lock+'）':'')))
      const item=items[Number(select.value)]
      if(item){
        const {a,lock,points,gate,hours}=item
        message=art(a)+'<div>'+esc(a.名称)+' · '+a.类型+'<small>研读分 '+num(points)+' / 门槛 '+gate+' · <span>'+(lock||'需 '+hours+' 时辰')+'</span></small></div>'
        if(!lock)command='我将《'+a.名称+'》传授给灵兽「'+rawName(u)+'」，替换第 '+(slot+1)+' 槽的「'+u.技能[slot].名称+'」。'
      }else message='尚无可传授的功法。'
    }
    preview.innerHTML=message
    dialog.querySelector('[data-key="allyConfirm"]').disabled=!command
    return command
  }
  return {page,mount,dispatch,panel,refresh,zoom,search,repair,select,hasDamagedPuppets,group,thumbnail}
})()
;
const base={
  unitPage:1,damaged:false,bodyBack:false,books:false,crowd:false,design:0,within:'',battle:'',archive:'',
  scene:'walk', demo:false, trial:'', local:false, fold:false, night:false, person:'su', group:'主角', roster:'',
  newsKind:'全部',newsId:'',newsQuery:'',
  page:1, q:'', world:'', tab:'详情', note:'', filter:'全部', find:'', order:'默认', ally:-1, slot:0, goods:0, move:0, kind:'', craft:'御物', portrait:false, secret:false
}
const valid=(key,choices,alt)=>choices.includes(key)?key:alt
const $=s=>document.querySelector(s)
const book=$('#scroll')
const battlePreview=document.body.hasAttribute('data-battle-preview')
let view={...base,...port.previous,scene:model.battle?'fight':'walk',local:port.local,night:RemakeTheme.dark}
if(!people.some(p=>p.id===view.person))Object.assign(view,{person:'su',group:'主角',tab:'详情'})
function reflect(){port.remember(view)}
function historical(){return port.readonly}
function landscape(list){
  const {scene,fold,night}=view
  const picker=port.old?'<span class="scope">'+button('live','最新',isOn(!view.local))+button('local','本楼',isOn(view.local))+'</span>':''
  const correct=historical()||model.battle||fold?'':smallButton('edit','pencil','修改资料','aria-haspopup="dialog"')
  const controls=picker+correct+smallButton('night',night?'day':'night',night?'切到日间':'切到夜间')+
    button('fold',(fold?'展开':'收起')+icon(fold?'down':'up'),expanded(!fold),'fold')
  const hero=list[0]
  if(fold)return '<div class="folded"><b>'+hero.name+'</b><span>'+hero.rank+'</span><div class="controls">'+controls+'</div></div>'
  const date=hero.time
  return `<header class="landscape">
    <div class="controls">${controls}</div>
    <div class="location">
      <span>${icon('hill')}${date.domain}　${date.sect}</span>
      <h2>${date.where}</h2>
      <div class="time"><span>${icon('date')}${date.year}年${date.month}月${date.day}日　${date.hour}</span><span>${date.weather?icon('snow'):''}${date.weather}</span></div>
    </div></header>`
}
function showFeedback(){
  const toast=$('#notice')
  toast.classList.add('showNotice')
  clearTimeout(showFeedback.delay)
  showFeedback.delay=setTimeout(()=>toast.classList.remove('showNotice'),2200)
}
function draw(focusKey='',notice=''){
  const list=valley.cast(view.scene,view.local)
  document.documentElement.dataset.theme=view.night?'night':'day'
  $('meta[name="theme-color"]').content=view.night?'#141f32':'#edf0f6'

  book.innerHTML=landscape(list)+(view.fold?'':worldMenu()+(view.world?region(list):character(list)))
  worldAtlas.mount(list[0])
  statusStrip.mount()
  study.mount()
  if(view.world==='制造')study.batch(book,0)
  if(view.roster===view.group&&!view.fold)book.querySelector('.personEntry[aria-pressed=true]')?.scrollIntoView({block:'nearest',container:'nearest'})
  outfit.mount()
  escort.mount(list.find(p=>p.id===view.person))
  if(focusKey){
    const el=[...document.querySelectorAll('[data-key]')].find(b=>b.dataset.key===focusKey&&!b.disabled)
    el?.focus({preventScroll:true})
  }
  $('#notice').classList.remove('showNotice')
  $('#notice').textContent=notice
  if(view.portrait&&!view.fold&&!view.world&&!view.roster&&['详情','背景'].includes(view.tab)&&!view.note&&publicFace(list.find(p=>p.id===view.person))){
    gallery.show(list.find(p=>p.id===view.person))
  }else{view.portrait=false;gallery.hide()}
  reflect()
}

function pickPerson(id,group){
  const p=valley.cast(view.scene,view.local).find(x=>x.id===id)
  remember(id)
  const within=group?(view.roster?view.q:view.within):''
  return {...view,trial:'',person:id,world:'',roster:'',q:'',within,page:1,unitPage:1,damaged:false,group:id==='su'?'主角':group||(p.present?'在场':'众生录'),
    tab:'详情',ally:-1,slot:0,move:0,kind:'',goods:0,craft:base.craft,filter:'全部',find:'',order:'默认',portrait:false,note:'',secret:false,bodyBack:false}
}
function closeRoster(){
  view.roster='';view.q='';view.page=1
}
const lastCraft={战斗类:'御物',生产类:'炼丹'}
function activate(key){
  const [action,arg]=key.split(/:(.*)/s)
  let target=key,notice='',direction=0
  switch(action){

    case 'night': RemakeTheme.toggle();return
    case 'fold':port.fold();return
    case 'live':case 'local':port.switchLocal(action==='local');return
    case 'world':
      view.world=view.world===arg?'':arg
      view.design=0
      view.note='';view.secret=false;view.bodyBack=false;closeRoster();break
    case 'battleUnit':case 'battleReply':case 'battleFill':battleView.activate(action,arg);return
    case 'newsKind':case 'newsPick':case 'newsPage':case 'newsAction':case 'newsClear':newsView.activate(action,arg);return
    case 'back':
      target='world:'+view.world
      view.world='';view.note='';break
    case 'group':
      if(arg==='主角'){view={...pickPerson('su'),tab:valid(view.tab,sheets,base.tab)};break}
      view.roster=view.roster===arg?'':arg
      view.q='';view.page=1
      if(view.roster===view.group){
        view.q=view.within
        const i=matches(valley.cast(view.scene,view.local)).findIndex(p=>p.id===view.person)
        if(i>=0)view.page=1+Math.floor(i/rosterSize)
      }
      break
    case 'closeRoster':
      target='group:'+view.roster;closeRoster();break
    case 'page':{
      const last=Math.ceil(matches(valley.cast(view.scene,view.local)).length/rosterSize)
      view.page=Math.max(1,Math.min(last,view.page+(arg==='prev'?-1:1)))
      if(view.page===last)target='page:prev'
      if(view.page===1)target='page:next'
      notice='第 '+view.page+' 页';break
    }
    case 'choose':case 'visit':
      view={...pickPerson(arg,view.roster),tab:action==='choose'?view.tab:'详情'}
      target='group:'+view.group
      notice='正在查看'+valley.cast(view.scene,view.local).find(p=>p.id===arg).name;break
    case 'watch':{
      if(historical()||view.person==='su')return
      const p=register.current(view.person)?.data
      if(!p)return
      const star=!p.star
      persist(p.id,{type:'follow',follow:star});return
    }
    case 'spares':
      view.tab='行囊';view.filter='装备';view.order='默认';view.find='';view.goods=0;view.note='';target='filter:装备';break
    case 'work':view.craft=arg;view.design=0;break
    case 'selectRecipe':view.design=Number(arg);break
    case 'batchUp':case 'batchDown':study.batch(book,action==='batchUp'?1:-1);return
    case 'makeRecipe':{
      if(view.world!=='制造')return
      const command=study.recipeCommand(valley.cast(view.scene,view.local)[0],view.design,book)
      if(command)fillActionDraft(command)
      return
    }
    case 'condition':statusStrip.toggle(Number(arg));return
    case 'hideEffect':statusStrip.hide(true);return
    case 'slide':statusStrip.slide(arg);return
    case 'measure':{
      const target=book.querySelector('.ring[data-ink="'+arg+'"]')
      if(target)target.setAttribute('aria-expanded',target.getAttribute('aria-expanded')!=='true')
      return
    }
    case 'editArt':inspector.open('编辑',view.person,key,'立绘');return
    case 'edit':inspector.open('编辑',view.world?'su':view.person,key);return
    case 'inspect':inspector.open(arg,view.world?'su':view.person,key);return
    case 'portrait':gallery.open();return
    case 'front':flipCard(false);return
    case 'history':flipCard(view.note!=='history');return
    case 'bodyBack':case 'bodyFront':flipBody(action==='bodyBack');return
    case 'allMoves':view.kind='';view.move=0;break
    case 'kind':{
      const p=register.current(view.person).data
      const idx=p.moves.findIndex(m=>m[0]===arg)
      if(idx<0)return
      view.kind=arg;view.move=idx
      break
    }
    case 'move':{
      view.move=Number(arg)
      reflect()
      inspector.open('功法',view.person,key)
      return
    }
    case 'toggleMove':{
      const list=book.querySelector('.artRows')
      const top=list.scrollTop
      const msg=study.change(+arg)
      if(msg){
        draw(key,msg)
        book.querySelector('.artRows').scrollTop=top
      }
      return
    }
    case 'discipline':{
      const old=Object.hasOwn(valley.start.技艺.战斗类,view.craft)?'战斗类':'生产类'
      lastCraft[old]=view.craft
      view.craft=lastCraft[arg]
      break
    }
    case 'craft':view.craft=arg;break
    case 'practice':{
      const idx=register.current(view.person).data.moves.findIndex(m=>m[0]===arg)
      if(idx<0)return
      view.tab='修行';view.kind=arg;view.move=idx;target='kind:'+arg;break
    }
    case 'skillBook':
      view.tab='行囊';view.filter='典籍';view.find='';view.order='默认';view.goods=+arg;target='goods:'+arg;break
    case 'ally':escort.select(+arg);break
    case 'allyPage':{
      const step=book.querySelector('.allyPager [data-key="'+key+'"]:enabled')
      if(!step)return
      escort.select(Number(step.dataset.index))
      target='ally:'+view.ally
      break
    }
    case 'allyZoom':escort.zoom(valley.cast(view.scene,view.local).find(p=>p.id===view.person));return
    case 'allyRepair':escort.repair(valley.cast(view.scene,view.local).find(p=>p.id===view.person),Number(arg));return
    case 'damaged':view.damaged=!view.damaged;view.unitPage=1;break
    case 'unitStep':{
      const count=$('#unitJump').options.length
      view.unitPage+=arg==='prev'?-1:1
      if(view.unitPage===count)target='unitStep:prev'
      if(view.unitPage===1)target='unitStep:next'
      break
    }
    case 'allyShow':inspector.open('随行',view.person,key,arg);return
    case 'allyOrder':notice=escort.dispatch(valley.cast(view.scene,view.local).find(p=>p.id===view.person));break
    case 'goods':view.goods=+arg;break
    case 'flip':case 'sheet':{
      const group=view.person!=='su'&&action==='flip'?readingGroup(valley.cast(view.scene,view.local)):[]
      if(group.length>1){
        direction=arg==='prev'?-1:1
        const i=group.findIndex(p=>p.id===view.person)
        const next=group[(i+direction+group.length)%group.length]
        view={...pickPerson(next.id,view.group),tab:view.tab}
        notice='正在查看'+next.name
        break
      }
      const tabs=sheetsFor(view.person)
      direction=action==='flip'?(arg==='prev'?-1:1):Math.sign(tabs.indexOf(arg)-tabs.indexOf(view.tab))
      view.tab=action==='flip'?adjacentSheet(arg):valid(arg,tabs,base.tab)
      view.note='';view.secret=false;view.bodyBack=false;closeRoster();notice='人物资料，'+view.tab;break
    }
    case 'secret':{
      const section=book.querySelector('.turned .secret')
      if(!section)return
      view.secret=!view.secret
      section.innerHTML=secretContent(valley.cast(view.scene,view.local).find(p=>p.id===view.person))
      section.querySelector('button').focus({preventScroll:true})
      section.lastElementChild.scrollIntoView({block:'nearest'})
      return
    }
    case 'filter':view.filter=arg;view.goods=0;view.find='';view.note='';break
    case 'resetBag':view.filter='全部';view.find='';view.goods=0;target='filter:全部';break
    case 'packPage':{
      const n=pack.size()
      view.goods=Math.max(0,(Math.floor(view.goods/n)+(arg==='next'?1:-1))*n)
      target='goods:'+view.goods
      break
    }
    case 'bagAction':case 'tryGear':case 'materialRecipe':pack.use(action,arg);return
    case 'gear':inspector.open('装备',view.person,key,arg);return
    case 'gearChange':{
      const msg=outfit.change(valley.cast(view.scene,view.local).find(p=>p.id===view.person),arg)
      if(msg){draw('equip:'+view.slot,msg);showFeedback()}
      return
    }
    case 'gearOrder':{
      const command=outfit.intent(valley.cast(view.scene,view.local).find(p=>p.id===view.person),arg)
      if(command)fillActionDraft(command)
      return
    }
    case 'equip':view.slot=+arg;view.note='';notice=valley.cast(view.scene,view.local).find(p=>p.id===view.person).gear[view.slot][1]||'空槽';break
    case 'note':view.note=view.note===arg?'':arg;break
    default:return
  }
  draw(target,notice)
  if(['skillBook','goods'].includes(action)){
    const selected=book.querySelector('.packCell[aria-pressed=true]')
    selected?.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  if(direction&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    const leaf=book.querySelector('.leaf')
    leaf?.animate([{transform:'translateX('+direction*32+'%)',opacity:.25},{transform:'translateX(0)',opacity:1}],
      {duration:235,easing:'cubic-bezier(.18,.68,.25,1)'})
  }
  if(['visit','choose','back','closeRoster'].includes(action)){
    document.activeElement.scrollIntoView({block:'nearest'})
  }
}
function dismissReadings(except){
  const opened=book.querySelector('.ring[aria-expanded=true]')
  if(opened&&!opened.contains(except))opened.setAttribute('aria-expanded','false')
  const closed=!except?.closest('.conditionBar')&&statusStrip.hide()
  return opened||closed
}
// 指针移开即收起精确值。键盘聚焦、触屏点按提供同一份说明。
document.addEventListener('focusin',e=>{
  dismissReadings(e.target)
  if(e.target.matches('.ring:focus-visible'))e.target.setAttribute('aria-expanded','true')
})
book.addEventListener('pointerover',e=>{
  if(e.pointerType==='touch'||!e.target.matches('.ring'))return
  dismissReadings(e.target)
  e.target.setAttribute('aria-expanded','true')
})
book.addEventListener('pointerout',e=>{
  if(e.pointerType!=='touch'&&e.target.matches('.ring'))e.target.setAttribute('aria-expanded','false')
})
document.addEventListener('click',event=>{
  dismissReadings(event.target)
  const key=event.target.closest('button[data-key]')?.dataset.key
  if(event.target.closest('.byline i'))flipCard(true,true)
  else if(key)activate(key)
  else if(event.target.matches('.wheelHit [data-craft]'))activate('craft:'+event.target.dataset.craft)
  else if(event.target.closest('.gearStats.canTurn')&&window.getSelection().isCollapsed)flipCard(true)
  else if(event.target.closest('.turned .faceBack')&&window.getSelection().isCollapsed){
    if(event.target.closest('.bodyCard'))flipBody(false)
    else flipCard(false)
  }
})
book.addEventListener('change',event=>{

  if(battleView.change(event.target))return
  if(event.target.id==='rosterJump'){
    view.page=Math.trunc(Number(event.target.value))||1
    draw()
    $('#rosterJump')?.focus({preventScroll:true})
    return
  }
  if(event.target.id!=='unitJump')return
  view.unitPage=Number(event.target.value)
  draw('unitJump')
})
book.addEventListener('input',event=>{
  if(event.target.id==='newsSearch'){newsView.search(event.target.value);return}
  if(event.target.id==='packSearch'){
    view.find=event.target.value;view.goods=0;pack.update();return
  }
  if(event.target.type!=='search'||!view.roster||!$('#results'))return
  view.q=event.target.value;view.page=1
  const list=valley.cast(view.scene,view.local)
  $('#results').innerHTML=rosterResults(list)
  $('#notice').textContent='找到 '+matches(list).length+' 人'
  reflect()
})
document.addEventListener('keydown',event=>{
  if(battlePreview||event.defaultPrevented||document.querySelector('dialog[open]'))return
  if(event.target.matches('textarea,select,#packSearch,#newsSearch')||gallery.active()||inspector.active()||event.isComposing||event.altKey||event.ctrlKey||event.metaKey)return
  if(event.target.id==='rosterJump'&&event.key==='Enter'){event.preventDefault();event.target.blur();return}
  if(view.roster&&!view.fold&&!view.world&&['PageUp','PageDown'].includes(event.key)){
    event.preventDefault()
    activate(event.key==='PageUp'?'page:prev':'page:next')
    return
  }
  if(statusStrip.navigate(event))return
  if(event.key==='Escape'){
    if(statusStrip.hide(true)||dismissReadings())return
    if(view.fold)return
    if(view.roster){
      if(event.target.type==='search'&&view.q)return
      activate('closeRoster')
    }else if(view.secret)activate('secret')
    else if(view.bodyBack&&(event.target.closest('.bodyCard')||view.note!=='history'))activate('bodyFront')
    else if(view.note==='history')activate('history')
    else if(view.note)activate('note:'+view.note)
    else if(view.world)activate('back')
    else if(view.tab!=='详情')activate('sheet:详情')
    else if(view.person!=='su')activate('group:'+view.group)
    else activate('fold')
  }
  const nav=event.target.closest('nav')
  if(nav?.classList.contains('entourage')&&['PageUp','PageDown'].includes(event.key)){
    event.preventDefault()
    activate(event.key==='PageUp'?'allyPage:prev':'allyPage:next')
    return
  }
  if(!view.world&&!view.roster&&!view.fold&&(!nav||nav.classList.contains('sheetNav'))&&
    ['ArrowLeft','ArrowRight'].includes(event.key)&&!event.target.matches('input')){
    event.preventDefault()
    const dir=event.key==='ArrowLeft'?'prev':'next'
    if(nav){
      activate('sheet:'+adjacentSheet(dir))
    }else activate('flip:'+dir)
    return
  }
  if(nav&&['ArrowLeft','ArrowRight','End','Home'].includes(event.key)){
    const buttons=[...nav.querySelectorAll('button:not(:disabled)')]
    const i=buttons.indexOf(event.target)+(event.key==='ArrowRight'?1:-1)
    buttons[event.key==='Home'?0:event.key==='End'?buttons.length-1:(i+buttons.length)%buttons.length].focus()
    event.preventDefault()
  }
})
// 横向划过人物区才翻页。列表竖滚、浏览器缩放和独立观画页各自处理。
let swipe=null, blockClick=false
book.addEventListener('pointerdown',e=>{
  blockClick=false
  if(e.target.closest('.packTools,.allyPager,.unitTools')){swipe=null;return}
  if(e.target.closest('.conditionBar')){swipe=null;statusStrip.start(e);return}
  swipe=e.isPrimary&&e.button===0&&e.target.closest('.leaf')?
    {x:e.clientX,y:e.clientY,id:e.pointerId,tiles:!!e.target.closest('.packTiles'),allies:!!e.target.closest('.entourage'),
      units:!!e.target.closest('.allyUnits')&&!!$('#unitJump')}:null
})
book.addEventListener('dragstart',e=>{if(swipe)e.preventDefault()})
// 明确的横划由人物页处理，避免浏览器惯性滚动接管紧接着的点按。
book.addEventListener('touchmove',e=>{
  if(!swipe||e.touches.length!==1||!e.cancelable)return
  const t=e.touches[0],dx=Math.abs(t.clientX-swipe.x)
  if(dx>12&&dx>Math.abs(t.clientY-swipe.y)*1.65)e.preventDefault()
},{passive:false})
window.addEventListener('pointermove',statusStrip.move)
window.addEventListener('pointercancel',e=>{swipe=null;statusStrip.end(e)})
window.addEventListener('pointerup',e=>{
  if(statusStrip.end(e)){blockClick=true;return}
  if(!swipe||swipe.id!==e.pointerId)return
  const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y,{tiles,allies,units}=swipe
  swipe=null
  if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.65){
    blockClick=true
    // 让浏览器在原节点派发完 touchend 再换页，避免吞掉下一次轻触。
    const turn=()=>{
      const dir=dx<0?'next':'prev'
      if(allies)activate('allyPage:'+dir)
      else if(units)book.querySelector('[data-key="unitStep:'+dir+'"]:enabled')?.click()
      else if(tiles)book.querySelector('[data-key="packPage:'+dir+'"]:not(:disabled)')?.click()
      else activate('flip:'+dir)
    }
    if(e.pointerType==='touch')requestAnimationFrame(turn)
    else turn()
  }
})
book.addEventListener('click',e=>{
  if(blockClick&&e.detail){blockClick=false;e.preventDefault();e.stopPropagation()}
},true)
;
window.syncTheme=dark=>{
  view.night=dark
  draw(document.activeElement?.dataset.key==='night'?'night':'')
}
for(const name of port.images){
  document.documentElement.style.setProperty('--art-'+name.split('.')[0],'url("'+port.media(name)+'")')
}
function resize(){
  port.resize(Math.max(440,Math.ceil(book.getBoundingClientRect().height)+4))
}
new ResizeObserver(resize).observe(book)
illustrations.ready.then(()=>{
  view.night=RemakeTheme.dark
  const notice=port.deletionNotice?.()||''
  draw(port.focus||'',notice)
  if(notice)showFeedback()
  resize()
}).catch(port.error)
