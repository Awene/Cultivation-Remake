(()=>{
  const $=id=>document.getElementById(id)
  const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
  const num=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2}).format
  const compact=new Intl.NumberFormat('zh-CN',{notation:'compact',maximumFractionDigits:1,useGrouping:false}).format
  const paths={
    气血:'M16 2c-1 8-10 12-10 19a10 10 0 0 0 20 0C26 14 17 9 16 2ZM10 20q0 5 5 6',
    灵气:'M16 25C4 15 14 10 16 3c2 7 12 12 0 22ZM16 27Q4 27 3 12q6 1 9 8m4 7q12 0 13-15-6 1-9 8M4 23q1 5 12 6t12-6',
    修为:'M2 15Q14 14 16 1q2 13 14 14-12 2-14 15Q14 17 2 15Zm10 0 4-5 4 5-4 6zM4 8l5-5m14 0 5 5M4 23l5 5m14 0 5-5',
    寿元:'M6 3h20M6 29h20M8 4c0 9 4 9 8 12-4 3-8 4-8 12m16-24c0 9-4 9-8 12 4 3 8 4 8 12M11 9h10m-9 15 4-3 4 3',
    放大:'M4 11V5h7M21 5h7v6M28 21v6h-7M11 27H4v-6M10 16h12M16 10v12',
    右:'m12 6 10 10-10 10',下:'m6 12 10 10 10-10',
    夜:'M22 4a12 12 0 1 0 6 19Q12 22 22 4Zm3 5v7m-3-3.5h6',
    日:'M16 2v4m0 20v4M2 16h4m20 0h4M6 6l3 3m14 14 3 3M6 26l3-3M23 9l3-3M16 9a7 7 0 1 1-.01 0Z'
  }
  const icon=k=>`<svg class="ic" viewBox="0 0 32 32" aria-hidden="true"><path d="${paths[k]}"/></svg>`
  const badge=k=>`<i class="element" data-element="${esc(k)}">${esc(k)}</i>`
  const grade=k=>`<span data-quality="${esc(k)}">${esc(k)}品</span>`
  const arrow=icon('右')
  const samples=Object.keys(sightings).filter(k=>k!=='legacy')
  const drafts=new Map()
  let key,groups,group,index,entry
  const portrait=({unit,basic},size)=>RemakeIcons.icon(unit,{kind:'灵兽',name:basic.name,size})
  // 画稿按物种取，未配画沿用随行剪影。五行图标另由共享图鉴读取本只的实际档案。
  const artwork=new Map([['青丘狐','fox'],['火鸦','crow'],['白额虎','tiger']])
  function imagePlate({unit}){
    const art=artwork.get(unit?.种族)??'shadow'
    return `<span class="painting" data-animal="${art}" aria-hidden="true">${art==='shadow'?'<span class="moon"><i></i></span>':''}</span>`
  }
  function overview(total){
    if(groups.length===1){
      const {members,label}=groups[0]
      const counts=new Map()
      for(const {basic,unit} of members)counts.set(basic.realm,(counts.get(basic.realm)??0)+(unit?.数量??1))
      const breakdown=[...counts].map(([realm,n])=>`<span>${esc(realm)} ×${num(n)}</span>`).join('')
      return `<section class="flock one">
        <h2 id="name"><span class="seal">初遇</span>${esc(label)}群</h2>
        <button class="species" data-group="0" aria-label="查看${esc(label)}，${num(total)} 只">
          <span class="face">${imagePlate(members[0])}<b>×${num(total)}</b></span>
          <span class="speciesInfo">${breakdown}</span>${arrow}
        </button></section>`
    }
    const list=groups.map(({label,count,members},i)=>{
      const realms=[...new Set(members.map(x=>x.basic.realm))]
      return `<button class="species" data-group="${i}" aria-label="查看${esc(label)}，${num(count)} 只">
        <span class="face">${imagePlate(members[0])}<b>×${num(count)}</b></span>
        <span class="speciesInfo"><strong>${esc(label)}</strong><small>${esc(realms.join('、'))}</small></span>
        </button>`
    }).join('')
    return `<section class="flock">
      <h2 id="name"><span class="seal">初遇</span>群兽<small>${groups.length} 种 · ${num(total)} 只</small></h2>
      <div class="portraits">${list}</div></section>`
  }
  function memberBar(){
    const options=group.members.map(({basic:b},i)=>{
      const label=(i+1)+' / '+group.members.length+'　'+esc(b.name)
      const info=i===index?'':' · '+esc(b.realm)+' · '+esc(b.quality)+'品'
      return `<option value="${i}" ${i===index?'selected':''}>${label}${info}</option>`
    }).join('')
    return `<nav class="switcher" aria-label="选择个体">
      <button id="back">${arrow}返回总览</button>
      ${group.members.length===1?'':`<button data-step="-1" aria-label="上一只">${arrow}</button>
        <label><select id="member" aria-label="选择${esc(group.label)}">${options}</select>${icon('下')}</label>
        <button data-step="1" aria-label="下一只">${arrow}</button>`}
    </nav>`
  }
  const skillIcon=(skill,size)=>RemakeIcons.icon(skill,{kind:'功法',size})
  const cost=a=>esc(a.消耗).replace(/: (\d+)/,(_,n)=>' '+num(+n))
  function ring(label,v,max){
    const life=label==='寿元',xp=label==='修为'
    const percent=Math.min(100,Math.max(0,(life?max-v:v)*100/max))
    const hint=life?'余 '+Math.round(percent)+'%':xp?num(v)+'%':v===max?'已满':'损 '+num(100-percent)+'%'
    const value=xp?(v===max?'已修满':'距修满 '+num(max-v)+'%'):num(v)+' / '+num(max)+(life?' 岁':'')
    return `<div class="meterRing" data-ink="${label}"><span class="dial">
      <svg aria-hidden="true" viewBox="0 0 50 50"><circle r="21" cx="25" cy="25"/>
      <circle r="21" cx="25" cy="25" pathLength="100" transform="rotate(-90 25 25)" stroke-dasharray="${percent} 100"/></svg>${icon(label)}
      </span><span>${label}<small>${hint}</small><span class="value">${value}</span></span></div>`
  }
  // 与随行同向同刻度。攻防共用峰值，五维留两点余量后向上取整。
  const axes=['悟性','根骨','气感','机敏','神魂'],elements=[...'金木水火土']
  function chart(label,keys,values,max,i){
    const point=(j,r)=>[85+Math.sin(j*2*Math.PI/5)*36*r,54-Math.cos(j*2*Math.PI/5)*36*r]
    const polygon=f=>values.map((v,j)=>point(j,f(v)).join(',')).join(' ')
    const grid=[.25,.5,.75,1].map(r=>`<polygon points="${polygon(()=>r)}"/>`).join('')
    const rays=keys.map((_,j)=>`<path d="M85 54L${point(j,1)}"/>`).join('')
    const dots=values.map((v,j)=>{
      const [x,y]=point(j,v/max)
      return `<circle r="2.5" cx="${x}" cy="${y}"/>`
    }).join('')
    const labels=keys.map((k,j)=>{
      const [x,y]=[[85,14],[143,41],[126,103],[44,103],[27,41]][j]
      const offset=j===1||j===4?`x="${x}" dy="1.12em"`:'dx="4"'
      return `<text x="${x}" y="${y}" text-anchor="middle">${k}<tspan ${offset}>${compact(values[j])}</tspan></text>`
    }).join('')
    const title=esc(label)
    const summary=keys.map((k,j)=>k+' '+num(values[j])).join('，')
    return `<button class="graph" data-chart="${i}" aria-label="${title}，${summary}，查看明细" aria-haspopup="dialog">
      <b>${title}</b><svg class="radar" viewBox="0 0 170 110" aria-hidden="true"><g class="mesh">${grid}${rays}</g>
      <polygon class="actual" points="${polygon(v=>v/max)}"/>${dots}${labels}</svg></button>`
  }
  function graphs(u){
    const stats=axes.map(k=>u.属性[k])
    const parts=[u.天然攻击,u.天然防御]
    const scores=parts.map(p=>elements.map(k=>p.五行精华[k]??0))
    const limit=Math.max(1,...scores.flat())
    return [['五维',axes,stats,Math.max(20,Math.ceil((Math.max(...stats)+2)/5)*5)],
      ...parts.map((p,i)=>[(i?'防':'攻')+' · '+p.名称,elements,scores[i],limit])]
  }
  function book({unit:u,skills,hp,mp}){
    const moves=skills.map((a,i)=>{
      const effect=a.特殊效果.find(x=>x.施加状态)
      const hint=effect?`<small class="hit">${esc(effect.触发)} <b>${esc(effect.施加状态)} ${num(effect.层数)} 层</b></small>`:''
      return `<button data-skill="${i}" aria-haspopup="dialog">${skillIcon(a,38)}
        <span>${esc(a.名称)}<small><span class="type">${esc(a.类型)} · </span>${cost(a)}</small></span>${hint}${arrow}</button>`
    }).join('')
    return `<section id="book" aria-label="兽谱">
      <p class="observation">${esc(u.描述)}</p>
      <div class="rings">${ring('气血',...hp)+ring('灵气',...mp)+ring('修为',u.修炼进度.修炼进度,100)+ring('寿元',u.寿元.年龄,u.寿元.寿命)}</div>
      <div class="graphs">${graphs(u).map((g,i)=>chart(...g,i)).join('')}</div>
      ${moves?`<div class="moves"><b>招式</b>${moves}</div>`:''}
    </section>`
  }
  function encounter(item){
    const {basic:b,unit:u,combat}=item
    const art=u?`<button id="zoom" aria-label="查看${esc(b.name)}画像与习性" aria-haspopup="dialog">${imagePlate(item)}${icon('放大')}</button>`:''
    const trait=u?u.特长.map(k=>`<span>${esc(k)} <b>${num(combat[k])}</b></span>`).join(''):''
    return `<header class="arrival${u?'':' brief'}">${art}
      <div class="caption">
        <h2 id="name"><span class="seal">初遇</span>${esc(b.name)} ${u?badge(u.成长.五行):''}${grade(b.quality)}</h2>
        <div class="facts">${u?`<span>${esc(u.种族)}</span>`:''}<span>${esc(b.realm)}</span>${u?`<span>${esc(u.体型)}</span>`:''}</div>
        ${trait?`<div class="talents">${trait}</div>`:''}
        <div class="status">${esc(b.status)}</div>
      </div></header>
      ${u?book(item):''}
      <footer><button class="tame" data-act="驯服">驯服</button><button class="primary" data-act="战斗">战斗</button></footer>`
  }
  function show(html,mode=''){
    $('details').className=mode
    $('content').innerHTML=html
    $('details').showModal()
    $('details').scrollTop=0
  }
  function artDetail({basic:b,unit:p}){
    show(`${imagePlate(entry)}<h2 id="title">${portrait(entry,40)}${esc(b.name)}<small>${esc(p.种族)} · ${esc(p.体型)}</small></h2>
      <p>${esc(p.描述)}</p>`,'artView')
  }
  const rows=items=>`<dl>${items.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>`
  function chartDetail(i,u){
    const [title,keys,values,max]=graphs(u)[i]
    show(`<h2 id="title">${portrait(entry,38)}${esc(entry.basic.name)} · ${esc(title)}</h2>
      <div class="magnified" data-chart="${i}">${rows(keys.map((k,j)=>[k,`<i style="--amount:${values[j]/max*100}%"></i><b>${num(values[j])}</b>`]))}</div>
      ${i?'<small>天然攻防按五行精华分布，攻防共用刻度。</small>':rows(axes.map(k=>['先天'+k,num(u.成长.先天属性[k])]))}`)
  }
  function skillDetail(a){
    const effects=a.特殊效果.map(x=>{
      const effect=x.施加状态?`施加 <b>${num(x.层数)}</b> 层「${esc(x.施加状态)}」`:`${esc(x.修正)} <b>${esc(x.数值)}</b>`
      return [x.触发,effect]
    })
    show(`<h2 id="title">${skillIcon(a,48)}${esc(a.名称)}${badge(a.五行)}${grade(a.品质)}</h2>
      <div class="facts"><span>${esc(a.大境界)}</span><span>${esc(a.类型)}</span><span>${cost(a)}</span></div>
      ${rows([...Object.entries(a.基础数值??{}).map(([k,v])=>[k,esc(v)]),...effects])}<p>${esc(a.描述)}</p>`)
  }
  // 每个情境保留自己的输入。只允许撤回最后一次追加且其后未编辑的文字。
  function draft(){
    if(!drafts.has(key))drafts.set(key,{value:'',last:null})
    return drafts.get(key)
  }
  function refreshDraft(){
    const d=draft()
    $('composer').hidden=!d.value
    $('draft').value=d.value
    $('undo').disabled=d.last===null
  }
  function intend(action){
    const d=draft(),b=entry.basic
    writeIntention(d,action,b.name)
    refreshDraft()
    $('draft').focus({preventScroll:true})
    $('draft').setSelectionRange(d.value.length,d.value.length)
    $('draft').scrollIntoView({block:'nearest'})
  }
  $('draft').oninput=()=>{
    Object.assign(draft(),{value:$('draft').value,last:null})
    $('undo').disabled=true
  }
  $('undo').onclick=()=>{
    const d=draft()
    if(d.last===null)return
    d.value=d.last
    d.last=null
    refreshDraft()
    if(d.value)$('draft').focus()
    else ($('scene').querySelector('[data-act], [data-group]')??$('scene')).focus()
  }
  $('scene').onclick=e=>{
    const el=e.target.closest('button')
    if(!el)return
    if(el.id==='zoom')artDetail(entry)
    if(el.dataset.group)choose(groups[Number(el.dataset.group)],0)
    if(el.id==='back')choose(null,0,`[data-group="${groups.indexOf(group)}"]`)
    if(el.dataset.step){
      const n=group.members.length
      choose(group,(index+n+Number(el.dataset.step))%n,`[data-step="${el.dataset.step}"]`)
    }
    if(el.dataset.chart)chartDetail(+el.dataset.chart,entry.unit)
    if(el.dataset.skill)skillDetail(entry.skills[+el.dataset.skill])
    if(el.dataset.act)intend(el.dataset.act)
  }
  $('details').onclick=e=>{
    const r=$('details').getBoundingClientRect()
    if(e.target.closest('.close')||e.target===$('details')&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))$('details').close()
  }
  $('details').onclose=()=>{
    if(!$('details').open)$('content').replaceChildren()
  }
  function sync(){
    const query=new URLSearchParams({case:key})
    if(group&&sightings[key].animals.length>1)query.set('beast',entry.basic.name)
    history.replaceState(null,'','#'+query)
  }
  function render(){
    if($('details').open)$('details').close()
    const scene=sightings[key]
    const multi=scene.animals.length>1
    entry=group?.members[index]
    const total=groups.reduce((n,g)=>n+g.count,0)
    $('scene').innerHTML=entry?(multi?memberBar():'')+encounter(entry):overview(total)
    $('before').textContent=scene.story[0]
    $('after').textContent=scene.story[1]
    for(const el of $('cases').children)el.setAttribute('aria-pressed',el.dataset.case===key)
    const legacy=key==='legacy'
    $('legacy').textContent=legacy?'查看完整试样':'旧档示例'
    $('legacy').href=legacy?'#case=fox':'#case=legacy'
    $('note').textContent=legacy?'这份旧记录只有遭遇摘要。':multi?
      '本组逐只离线登记，合并试阅。详情取自各自登记时的档案。':'本次离线登记的回执和档案。'
    const animals=entry?[entry]:scene.animals
    $('receipt').textContent=animals[0].receipt.地点+' · '+animals[0].receipt.时间+'\n'+animals.flatMap(x=>x.receipt.变化).join('\n')
    $('snapshot').hidden=!entry?.unit
    $('snapshot').textContent=entry?.unit?JSON.stringify({[entry.basic.name]:entry.unit,招式:entry.skills},null,2):''
    refreshDraft()
  }
  function load(){
    const q=new URLSearchParams(location.hash.slice(1))
    key=Object.hasOwn(sightings,q.get('case'))?q.get('case'):samples[0]
    const animals=sightings[key].animals
    groups=encounterGroups(animals)
    const target=animals.length===1?animals[0]:animals.find(x=>x.basic.name===q.get('beast'))
    group=groups.find(g=>g.members.includes(target))
    index=group?group.members.indexOf(target):0
    $('records').open=false
    render()
  }
  function choose(next,pos,focus){
    group=next
    index=pos
    render()
    sync()
    const el=focus?$('scene').querySelector(focus):$('scene')
    el.focus({preventScroll:true})
    const box=el.getBoundingClientRect()
    if(box.top<0||box.top>innerHeight-55)el.scrollIntoView({block:'start'})
  }
  $('cases').innerHTML=samples.map(id=>{
    const s=sightings[id]
    const lead=s.animals.length===1?portrait(s.animals[0],27):''
    return `<button data-case="${id}">${lead}${esc(s.label)}</button>`
  }).join('')
  $('cases').onclick=e=>{
    const id=e.target.closest('button')?.dataset.case
    if(id)location.hash=new URLSearchParams({case:id})
  }
  $('scene').onchange=e=>{
    if(e.target.id==='member')choose(group,Number(e.target.value),'#member')
  }
  RemakeTheme.subscribe(dark=>{
    document.documentElement.dataset.theme=dark?'night':'day'
    $('theme').innerHTML=dark?icon('日')+'日读':icon('夜')+'夜读'
    $('color').content=dark?'#141f32':'#edf0f6'
  })
  $('theme').onclick=()=>RemakeTheme.toggle()
  window.addEventListener('hashchange',load)
  load()
})()
