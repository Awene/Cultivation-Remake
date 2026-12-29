// 离线聊天样例。只消费生成样本.mjs 白名单导出的只读数据，切页不会改消息。
const {messages,art}=folio
const {icons,brush}=art
const $=q=>document.querySelector(q)
const fmt=new Intl.NumberFormat('zh-CN').format
const text=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const names={人物:'人族',修行:'book',行囊:'囊',随行:'飞羽',人物志:'珮',行迹:'scroll'}
const last=messages.findLastIndex(m=>!m.is_user && m.variables?.length)
const pages=messages.map(()=>({page:'人物',local:false,collapsed:false,swipe:0}))
const url=new URLSearchParams(location.hash.slice(1))
let mode=url.get('style')==='wide'?'wide':'side'
let dark=RemakeTheme.dark;
const rank=x=>text(x.大境界)+(x.小境界==='凡人'?'':text(x.小境界))
const when=t=>`${t.年}年${t.月}月${t.日}日 · ${t.时辰}${t.秒>=6000?'末':''}`
const where=d=>[...new Set([d.节点名,d.具体地点].filter(Boolean))].map(text).join(' · ')
const row=(a,b)=>`<div class="record"><span>${text(a)}</span><b>${text(b)}</b></div>`
const note=x=>`<p class="note">${text(x)}</p>`
function group(title,body,open=false,art) {
  const label=art?'<span class="itemLine">'+RemakeIcons.icon(art,{size:34})+text(title)+'</span>':text(title)
  return `<details${open?' open':''}><summary>${label}${icons.next}</summary><div class="inner">${body}</div></details>`
}
function goods(x) {
  const rank=[x.大境界,x.品质&&x.品质+'品',x.图标?.element!=='无'&&x.图标?.element].filter(Boolean).join(' · ')
  const extra=x.研读 || (x.完整度!=null ? '完整度\u00a0'+x.完整度+'%' : '')
  const status=x.运转?'运转中':x.数量?'×\u00a0'+x.数量:extra||'已学'
  return group([x.槽位||x.类型,x.名称,status].filter(Boolean).join('　'),
    note(rank+(x.研读?'　'+x.研读:''))+note(x.描述),false,x.图标)
}
function companion(b){
  const skills=b.技能.map(x=>'<span class="itemLine">'+RemakeIcons.icon(x.图标,{size:26})+text(x.名称)+'</span>').join('')
  const line='<div class="record"><span>技能</span><div class="skillSet">'+(skills||'暂无')+'</div></div>'
  return group(b.名称+' · '+b.种族+(b.数量>1?' × '+b.数量:''),row('境界与品质',b.境界+' · '+b.品质+'品')+line,true,b.图标)
}
function content(page,p) {
  const r=p.修炼进度
  switch(page) {
    case '人物':
      return `<div class="foundation">
        <div>${art.water}${text(p.灵根.五行.join(''))}系${text(p.灵根.品阶)}</div>
        <div>${icons.stars}${text(p.体质.名称)}</div>
        <div>${icons.沙漏}寿元 ${p.寿元.年龄} / ${p.寿元.寿命}</div>
      </div>
      <div class="attributes">${Object.entries(p.属性).map(([k,v])=>`<span>${text(k)} <b>${v}</b></span>`).join('')}</div>`+
      group('身世与根基',note(p.身世)+row('外观年龄',p.寿元.外观年龄+' 岁')+
        row(p.体质.品阶,Object.entries(p.体质.效果??{}).map(([k,v])=>k+' '+v).join(' · '))+
        row('先天五维',Object.entries(p.先天属性).map(([k,v])=>k+' '+v).join('　')))
    case '修行':
      return row('修炼进度',rank(r)+' · '+r.修炼进度+'%')+row('丹毒 / 天谴',r.丹毒+'% / '+r.天谴+'%')+
        group('所学功法 · '+p.功法.length,p.功法.map(goods).join('')||note('尚未学习功法'),true)+
        Object.entries(p.技艺).map(([k,table])=>group(k+'技艺',Object.entries(table).map(([a,b])=>row(a,fmt(b))).join(''))).join('')+
        group('典籍',p.物品.filter(x=>x.类型==='典籍').map(goods).join('')||note('未携带典籍'))
    case '行囊':
      return row('灵石',fmt(p.灵石)+' 枚')+group('随身物品 · '+p.物品.length,p.物品.map(goods).join('')||note('行囊空空'),true)+
        group('装备 · '+p.装备.length,p.装备.map(goods).join('')||note('暂无装备'),true)
    case '随行':
      return row('指定出战',p.出战配置?.名称||'未指定')+
        ([...p.灵兽,...p.傀儡].map(companion).join('')||note('暂无随行灵兽或傀儡'))
    case '人物志':
      return `<h4>在场人物</h4>`+p.在场.map(([a,b])=>row(a,b)).join('')
    case '行迹':
      return row('时间',when(p.时间))+row('所在',where(p.地点))+
        row('地域',p.地点.世界+' · '+p.地点.地域.replace(/^\d+\s*·\s*/,''))+
        (Object.entries(p.历练).map(([k,q])=>row(k,q.状态)).join('')||note('尚未接取委托'))
  }
}
function bar(label,val,max,tone){
  const value=max===100 && tone==='xp'?val+'%':fmt(val)+' / '+fmt(max)
  return `<div class="gauge ${tone}"><span>${label}</span><b>${value}</b>
    <i aria-hidden="true"><em style="width:${Math.max(0,Math.min(100,val/max*100))}%"></em></i></div>`
}
function panelHtml(i) {
  const {page,local,collapsed}=pages[i]
  const source=local?i:last
  const p=messages[source].variables[pages[source].swipe]
  const r=p.修炼进度
  const picker=i!==last?
    `<span class="scope"><button data-action="live" aria-pressed="${!local}">最新</button><button data-action="local" aria-pressed="${local}">本楼</button></span>`:
    `<span class="scope">本楼 · 最新</span>`
  const top=`<div class="panelTop"><span class="point">${collapsed?text(p.姓名)+' · '+rank(r):icons.hill+where(p.地点)}</span>
    ${picker}<button data-action="fold" aria-expanded="${!collapsed}" aria-controls="body-${i}">${collapsed?'展开':'收起'}${icons.next}</button></div>`
  return top+`<div id="body-${i}" ${collapsed?'hidden':''}>
    <div class="overview">
      <div class="figure" role="img" aria-label="苏照月立绘"></div>
      <div class="who"><div class="headline"><strong>${text(p.姓名)}</strong><span class="stamp">${text(p.种族)}</span>
        <span class="rank">${rank(r)}</span></div>
        <div class="identity">${text(p.身份.join(' · '))}</div>
        <time>${when(p.时间)}</time>
      </div>
      <div class="resources">
        ${bar('气血',p.气血,p.气血上限,'hp')}
        ${bar('灵气',p.灵气,p.灵气上限,'mp')}
        ${bar('修为',r.修炼进度,100,'xp')}
        <div class="money">${icons.gold}灵石 <b>${fmt(p.灵石)}</b></div>
      </div>
    </div>
    <nav aria-label="第 ${i} 楼资料">${Object.entries(names).map(([k,v])=>
      `<button data-action="${k}" aria-pressed="${k===page}" aria-controls="page-${i}">${brush}${icons[v]}${k}</button>`).join('')}</nav>
    <section id="page-${i}" aria-label="${page}" class="sheet">${content(page,p)}</section></div>`
}
function renderPanel(i) {
  const root=$('[mesid="'+i+'"] .mes_text')
  let panel=root.querySelector('.mvu')
  if(!panel) {
    panel=document.createElement('section')
    panel.className='mvu'
    panel.setAttribute('aria-label','第 '+i+' 楼状态栏')
    root.append(panel)
    panel.addEventListener('click',e=>{
      const btn=e.target.closest('button[data-action]')
      if(!btn)return
      const a=btn.dataset.action
      if(a==='fold') pages[i].collapsed=!pages[i].collapsed
      else if(a==='local'||a==='live') pages[i].local=a==='local'
      else pages[i].page=a
      renderPanel(i)
      panel.querySelector('[data-action="'+a+'"]').focus({preventScroll:true})
      $('.sr').textContent='第 '+i+' 楼 · '+(pages[i].local?'本楼':'最新')+' · '+pages[i].page
    })
  }
  panel.innerHTML=panelHtml(i)
}
function renderMessage(i) {
  const msg=messages[i]
  const root=$('[mesid="'+i+'"]')
  const body=root.querySelector('.mes_text')
  const prose=msg.is_user?msg.mes:msg.swipes[pages[i].swipe]
  body.innerHTML=prose.split('\n').map(line=>`<p>${text(line)}</p>`).join('')
  if(msg.is_user)return
  if(msg.swipes.length>1) root.querySelector('output').textContent='候选 '+(pages[i].swipe+1)+' / '+msg.swipes.length
  renderPanel(i)
}
function createChat() {
  messages.forEach((msg,i)=>{
    const el=document.createElement('article')
    el.className=msg.is_user?'mes user':'mes'
    el.setAttribute('mesid',i)
    const controls=msg.swipes?.length>1?`<span class="swipes"><button aria-label="上一条候选" data-jump="-1">${icons.prev}</button><output></output><button aria-label="下一条候选" data-jump="1">${icons.next}</button></span>`:''
    el.innerHTML=`<div class="byline"><span class="avatar"></span><h2>${text(msg.name)}</h2><small>#${i}</small>${controls}</div><div class="mes_text"></div>`
    $('#chat').append(el)
    renderMessage(i)
    el.querySelectorAll('[data-jump]').forEach(button=>button.onclick=()=>{
      pages[i].swipe=(pages[i].swipe+Number(button.dataset.jump)+msg.swipes.length)%msg.swipes.length
      renderMessage(i)
      pages.forEach((v,n)=>{if(n!==i&&!v.local&&!messages[n].is_user)renderPanel(n)})
    })
  })
}
function design(){
  document.body.dataset.mode=mode
  document.documentElement.dataset.theme=dark?'dark':'light'
  $('meta[name="theme-color"]').content=dark?'#141b28':'#eef0f4'
  $('#theme').innerHTML=dark?icons.day+'日间':icons.night+'夜间'
  document.querySelectorAll('header [data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode))
  const state='style='+mode+'&night='+Number(dark)
  if(location.hash.slice(1)!==state)location.replace('#'+state)
}
document.querySelectorAll('header [data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;design()})
$('#theme').onclick=RemakeTheme.toggle
RemakeTheme.onChange(value=>{dark=value;design()})
createChat()
design()
