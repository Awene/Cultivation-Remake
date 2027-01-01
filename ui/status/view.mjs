import '../item-icons.mjs'
import { brush,icon,coin } from '../opening/icons.mjs'
const icons=Object.fromEntries('day night 人族 book 囊 飞羽 珮 scroll hill stars 沙漏 next gold'.split(' ').map(k=>[k, icon(k)]))
const fmt=new Intl.NumberFormat('zh-CN').format
const text=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const names={人物:'人族',修行:'book',行囊:'囊',随行:'飞羽',人物志:'珮',行迹:'scroll'}
const rank=x=>text(x.大境界)+(x.小境界==='凡人'?'':text(x.小境界))
const when=t=>text(`${t.年}年${t.月}月${t.日}日 · ${t.时辰}${t.秒>=6000?'末':''}`)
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
        <div>${p.灵根.五行.length===1 && ['水','火','木','金','土','混沌'].includes(p.灵根.五行[0])?coin(p.灵根.五行[0]):''}${text(p.灵根.变异名||p.灵根.五行.filter(x=>!['未知','无'].includes(x)).join(''))}${/[金木水火土]/.test(p.灵根.五行[0])&&!p.灵根.变异名?'系':''}${text(p.灵根.品阶)}</div>
        <div>${icons.stars}${text(p.体质.名称)}</div>
        <div>${icons.沙漏}寿元 ${text(p.寿元.年龄)} / ${text(p.寿元.寿命)}</div>
      </div>
      <div class="attributes">${Object.entries(p.属性).map(([k,v])=>`<span>${text(k)} <b>${text(v)}</b></span>`).join('')}</div>`+
      group('身世与根基',(p.身世?note(p.身世):'')+(p.寿元.外观年龄?row('外观年龄',p.寿元.外观年龄+' 岁'):'')+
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
      return `<h4>在场人物</h4>`+(p.在场.map(([a,b])=>row(a,b)).join('')||note('暂无已知在场人物'))
    case '行迹':
      return row('时间',when(p.时间))+row('所在',where(p.地点))+
        row('地域',p.地点.世界+' · '+(p.地点.地域||'').replace(/^\d+\s*·\s*/,''))+
        (Object.entries(p.历练).map(([k,q])=>row(k,q.状态)).join('')||note('尚未接取委托'))
  }
}
function bar(label,val,max,tone){
  const value=max===100 && tone==='xp'?val+'%':fmt(val)+' / '+fmt(max)
  return `<div class="gauge ${tone}"><span>${label}</span><b>${value}</b>
    <i aria-hidden="true"><em style="width:${Math.max(0,Math.min(100,val/max*100))}%"></em></i></div>`
}
const themeLabel=dark=>'切换到'+(dark?'日间':'夜间')
const themeIcon=dark=>dark?icons.day:icons.night
export function updateThemeButton(box,dark){
  const button=box.querySelector('[data-action="theme"]')
  if(!button)return
  button.setAttribute('aria-label',themeLabel(dark))
  button.innerHTML=themeIcon(dark)
}

export function panelHtml(p,{page,collapsed,local},i,last,mode,dark) {
  const r=p.修炼进度
  const picker=i!==last?
    `<span class="scope"><button data-action="live" aria-pressed="${!local}">最新</button><button data-action="local" aria-pressed="${local}">本楼</button></span>`:
    `<span class="scope">本楼 · 最新</span>`
  const top=`<div class="panelTop"><span class="point">${collapsed?text(p.姓名)+' · '+rank(r):icons.hill+where(p.地点)}</span>
    ${picker}<span class="ctrl"><button class="style" data-action="layout" title="切换侧绘或横卷" aria-label="切换排版，当前${mode==='wide'?'横卷':'侧绘'}">${mode==='wide'?'乙 · 横卷':'甲 · 侧绘'}</button>
    <button class="theme" data-action="theme" aria-label="${themeLabel(dark)}">${themeIcon(dark)}</button>
    <button data-action="fold" aria-expanded="${!collapsed}" aria-controls="body-${i}">${collapsed?'展开':'收起'}${icons.next}</button></span></div>`
  if(collapsed)return top
  return top+`<div id="body-${i}">
    <div class="overview">
      <div class="figure" role="img" aria-label="人物立绘"></div>
      <div class="who"><div class="headline"><strong>${text(p.姓名)}</strong><span class="stamp">${text(p.种族)}</span>
        <span class="rank">${rank(r)}</span></div>
        <div class="identity">${text(p.身份.join(' · '))}</div>
        <time>${when(p.时间)}</time>
      </div>
      <div class="resources">
        ${bar('气血',p.气血,p.气血上限,'hp')}
        ${bar('灵气',p.灵气,p.灵气上限,'mp')}
        ${bar('修为',Math.floor(r.修炼进度*100)/100,100,'xp')}
        <div class="money">${icons.gold}灵石 <b>${fmt(p.灵石)}</b></div>
      </div>
    </div>
    ${p.状态.length?note(p.状态.join(' · ')):''}
    <nav aria-label="第 ${i} 楼资料">${Object.entries(names).map(([k,v])=>
      `<button data-action="${k}" aria-pressed="${k===page}" aria-controls="page-${i}">${brush}${icons[v]}${k}</button>`).join('')}</nav>
    <section id="page-${i}" aria-label="${page}" class="sheet">${content(page,p)}</section></div>`
}
