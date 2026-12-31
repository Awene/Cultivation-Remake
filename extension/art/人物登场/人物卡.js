// 只接收本楼人物卡和该位置另行获准使用的画稿。回执 id 不是人物 id。
function arrivalView({panel,picture}){
  if(panel?.type!=='character'||!panel.data?.称呼?.trim())return null
  const {grade,continued,kind,data,history}=panel
  const event=kind==='promotion'?'补录':kind==='return'?'重逢':continued?'结识':'初见'
  const rows=record=>Object.entries(record??{}).filter(([k,v])=>k!=='称呼'&&typeof v==='string'&&v.trim())
  const old=kind==='promotion'?rows(history):[]
  const entries=rows(data)
  const title=entries.find(([k])=>k==='可见身份')?.[1]||''
  const looks=([k])=>k==='外貌'||k==='着装'
  const notes=entries.filter(pair=>pair[0]!=='可见身份'&&!looks(pair))
  const dress=entries.filter(looks).sort(([a],[b])=>Number(a==='着装')-Number(b==='着装'))
  const sparse=!entries.length
  const face=!sparse&&kind!=='promotion'&&picture&&Object.hasOwn(valley.portraits,picture)?picture:null
  // 无画稿时依旧按等级排版。只剩称呼或身份时不强撑出一页空白。
  let layout='brief'
  if(kind==='promotion'&&(entries.length||old.length))layout='update'
  else if(sparse)layout='line'
  else if((grade==='重要人物'||grade==='核心人物')&&dress.length){
    layout=face?'inset':'column'
  }
  return {name:data.称呼,grade,event,title,notes,dress,old,face,layout,returning:kind==='return'&&!sparse}
}
function renderArrival(entry){
  const v=arrivalView(entry)
  if(!v)return ''
  const {name,grade,event,title,notes,dress,old,face,layout,returning}=v
  const who=esc(name), titleText=title?`<span class="identity">${esc(title)}</span>`:''
  const label=`<span class="seal">${event}</span>`
  const identity=`<span class="personLabel"><b>${who}</b>${label}</span>`
  const badge=grade?`<span class="importance" data-level="${esc(grade)}">${esc(grade)}</span>`:''
  const angle=icon('down')
  // 槽位与装备名尽量同行，普通叙述保持原文。
  const lookText=(k,val)=>k==='着装'&&/^[^、:：]{1,4}[:：]/.test(val)
    ?val.split('、').map((s,i,a)=>'<span class="garment">'+esc(s)+(i<a.length-1?'、':'')+'</span>').join('')
    :esc(val)
  const rows=list=>list.length?`<div class="npcNotes"><dl>${list.map(([k,val])=>
    `<div><dt>${esc(k)}</dt><dd>${lookText(k,val)}</dd></div>`).join('')}</dl></div>`:''
  const more=(text,list)=>list.length?`<details class="more"><summary>${text}${angle}</summary>${rows(list)}</details>`:''
  // 登场先看形貌衣着。独立补录仍直接展示本次新增内容，旧档另折。
  const front=layout==='update'?[...dress,...notes]:dress
  const extra=layout==='update'?[]:notes
  const extraLabel=extra.some(([k])=>k==='性格'||k==='行事习惯')?'性格与近况':'更多资料'
  const art=face?valley.portraits[face]:null
  const zoom=`data-key="zoom" aria-label="放大${who}的画像"`
  const round=face?avatar({id:face}):''
  const head=`<div class="intro">${identity}${titleText}</div>${badge}`
  let body
  if(layout==='inset'||layout==='column'){
    const painting=layout==='inset'
    const side=painting?`<div class="vignette"><button class="likeness" type="button" ${zoom}>
      ${imageTag(art,'','painting')}<span class="lens">${icon('zoom')}</span></button></div>`:
      `<header>${identity}${titleText}${badge}</header>`
    body=side+`<div class="excerpt">${painting?'<header>'+head+'</header>':''}${rows(front)}</div>`
  }else{
    const portrait=round?`<button type="button" class="medallion" ${zoom}>${round}</button>`:''
    body=`<header>${portrait}${head}</header>${rows(front)}`
  }
  const panel=`<div class="sheetBody ${layout}">${body}</div>${more(extraLabel,extra)}${more('此前已知',old)}`
  const inner=returning?`<details class="again"><summary>${round}${identity}${badge}<span class="hideRecall">收起重逢</span>${angle}</summary>
    <div class="recalled">${panel}</div></details>`:panel
  return `<article class="arrival" aria-label="${who} · ${event}"${face?` data-picture="${esc(face)}"`:''}>${inner}</article>`
}
