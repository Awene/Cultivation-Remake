(()=>{
  const $=id=>document.getElementById(id)
  const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
  const num=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2}).format
  const signed=n=>n>0?'+'+num(n):num(n)
  const compact=new Intl.NumberFormat('zh-CN',{notation:'compact',maximumFractionDigits:1,useGrouping:false}).format
  const paths={
    气血:'M16 2c-1 8-10 12-10 19a10 10 0 0 0 20 0C26 14 17 9 16 2ZM10 20q0 5 5 6',
    灵气:'M16 25C4 15 14 10 16 3c2 7 12 12 0 22ZM16 27Q4 27 3 12q6 1 9 8m4 7q12 0 13-15-6 1-9 8M4 23q1 5 12 6t12-6',
    修为:'M2 15Q14 14 16 1q2 13 14 14-12 2-14 15Q14 17 2 15Zm10 0 4-5 4 5-4 6zM4 8l5-5m14 0 5 5M4 23l5 5m14 0 5-5',
    寿元:'M6 3h20M6 29h20M8 4c0 9 4 9 8 12-4 3-8 4-8 12m16-24c0 9-4 9-8 12 4 3 8 4 8 12M11 9h10m-9 15 4-3 4 3',
    兽谱:'M16 8Q10 4 2 5v20q8-1 14 3 6-4 14-3V5q-8-1-14 3v20M6 11l6 1m-6 4 6 1m-6 4 6 1m8-10 6-1m-6 6 6-1m-6 6 6-1',
    比较:'M16 3v26m-8 0h16M4 9l12-3 12 3M7 9 1 20h12ZM25 9l-6 11h12ZM1 20q6 9 12 0m6 0q6 9 12 0',
    放大:'M4 11V5h7M21 5h7v6M28 21v6h-7M11 27H4v-6M10 16h12M16 10v12',
    右:'m12 6 10 10-10 10',下:'m6 12 10 10 10-10',
    夜:'M22 4a12 12 0 1 0 6 19Q12 22 22 4Zm3 5v7m-3-3.5h6',
    日:'M16 2v4m0 20v4M2 16h4m20 0h4M6 6l3 3m14 14 3 3M6 26l3-3M23 9l3-3M16 9a7 7 0 1 1-.01 0Z'
  }
  const icon=k=>`<svg class="ic" viewBox="0 0 32 32" aria-hidden="true"><path d="${paths[k]}"/></svg>`
  const badge=k=>`<i class="element" data-element="${esc(k)}">${esc(k)}</i>`
  const grade=k=>`<span data-quality="${esc(k)}">${esc(k)}品</span>`
  const arrow=icon('右')
  const samples=Object.keys(sightings)
  const sources=['known','seen','raw']
  let key,source,open,entry
  const drafts=new Map()
  // 先裁去本次不可见的数据，画像、图标、详情和对照都只接收裁过的对象。
  function visible(id){
    const {basic,story,receipt,player,seen,known}=sightings[id]
    const profile=source==='raw'?null:seen
    const record=source==='known'?known:null
    const ref=profile&&RemakeIcons.ref({名称:basic.name,品质:basic.quality,种族:profile.种族,原型:record?.原型,五行:record?.五行},{kind:'灵兽'})
    return {basic,story,receipt,player,profile,record,ref}
  }
  const portrait=(item,size)=>RemakeIcons.icon(item.ref,{size})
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
  function book(u){
    const moves=u.技能.map((a,i)=>{
      const effect=a.特殊效果.find(x=>x.施加状态)
      const hint=effect?`<small class="hit">${esc(effect.触发)} <b>${esc(effect.施加状态)} ${num(effect.层数)} 层</b></small>`:''
      return `<button data-skill="${i}" aria-haspopup="dialog">${skillIcon(a,38)}
        <span>${esc(a.名称)}<small><span class="type">${esc(a.类型)} · </span>${cost(a)}</small></span>${hint}${arrow}</button>`
    }).join('')
    return `<section id="book" aria-label="兽谱" ${open?'':'hidden'}>
      <div class="rings">${ring('气血',...u.气血)+ring('灵气',...u.灵气)+ring('修为',u.修为,100)+ring('寿元',u.寿元.年龄,u.寿元.寿命)}</div>
      <div class="graphs">${graphs(u).map((g,i)=>chart(...g,i)).join('')}</div>
      ${moves?`<div class="moves"><b>招式</b>${moves}</div>`:''}
    </section>`
  }
  const imagePlate=()=>`<span class="painting" data-animal="${key}">${key==='marten'?'<span class="moon"><i></i></span>':''}</span>`
  function encounter({basic:b,profile:p,record:u,player},label='初遇'){
    const compare=u?.对照
    const art=p?`<button id="zoom" aria-label="查看${esc(b.name)}画像与习性" aria-haspopup="dialog">${imagePlate()}${icon('放大')}</button>`:''
    const trait=u?Object.entries(u.特长).map(([k,v])=>`<span>${esc(k)} <b>${num(v)}</b></span>`).join(''):''
    const more=u?`<button id="fold" aria-expanded="${open}" aria-controls="book">${icon('兽谱')}兽谱${icon('下')}</button>`:''
    const judge=u?`<button id="compare" aria-haspopup="dialog">${icon('比较')}<span>驯服试算 <b>${num(compare.驯服)}</b></span>
      <span>抵抗 <b>${num(compare.抵抗)}</b></span><span class="delta" data-below="${compare.差值<0}">${compare.差值===0?'持平':(compare.差值>0?'高出 ':'相差 ')+num(Math.abs(compare.差值))+' 分'}</span>${arrow}</button>`:
      `<span class="me">你 · ${esc(player.境界)}</span><button data-act="辨识">辨识</button>`
    return `<header class="arrival">${art}
      <div class="caption">
        <h2 id="name"><span class="seal">${label}</span>${esc(b.name)} ${u?badge(u.五行):''}${grade(b.quality)}</h2>
        <div class="facts">${p?`<span>${esc(p.种族)}</span>`:''}<span>${esc(b.realm)}</span>${p?`<span>${esc(p.体型)}</span>`:''}</div>
        ${trait?`<div class="talents">${trait}</div>`:''}
        <div class="status">${esc(b.status)}${more}</div>
      </div></header>
      ${u?book(u):p?`<p class="observation">${esc(p.描述)}</p>`:''}
      <footer>${judge}<button class="primary" data-act="驯服">驯服</button></footer>`
  }

  function show(html,mode=''){
    $('details').className=mode
    $('content').innerHTML=html
    $('details').showModal()
    $('details').scrollTop=0
  }
  function artDetail({basic:b,profile:p}){
    show(`${imagePlate()}<h2 id="title">${portrait(entry,40)}${esc(b.name)}<small>${esc(p.种族)} · ${esc(p.体型)}</small></h2>
      <p>${esc(p.描述)}</p>`,'artView')
  }
  const rows=items=>`<dl>${items.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>`
  function chartDetail(i,u){
    const [title,keys,values,max]=graphs(u)[i]
    show(`<h2 id="title">${portrait(entry,38)}${esc(entry.basic.name)} · ${esc(title)}</h2>
      <div class="magnified" data-chart="${i}">${rows(keys.map((k,j)=>[k,`<i style="--amount:${values[j]/max*100}%"></i><b>${num(values[j])}</b>`]))}</div>
      <small>${i?'天然攻防按五行精华分布，攻防两图共用刻度。':'驯服时，灵兽以神魂抵抗。'}</small>`)
  }
  function skillDetail(a){
    const effects=a.特殊效果.map(x=>{
      const effect=x.施加状态?`施加 <b>${num(x.层数)}</b> 层「${esc(x.施加状态)}」`:`${esc(x.修正)} <b>${esc(x.数值)}</b>`
      return [x.触发,effect]
    })
    show(`<h2 id="title">${skillIcon(a,48)}${esc(a.名称)}${badge(a.五行)}${grade(a.品质)}</h2>
      <div class="facts"><span>${esc(a.大境界)}</span><span>${esc(a.类型)}</span><span>${cost(a)}</span></div>
      ${rows(effects)}<p>${esc(a.描述)}</p>`)
  }
  function comparison({player:p,record:u,basic:b}){
    const c=u.对照
    const left=[['境界与驯兽',num(c.技艺分)],['神魂 '+num(p.神魂),signed(c.自身修正)],['场景辅助',signed(c.辅助)]]
    const right=[['境界',num(c.境界分)],['神魂 '+num(u.属性.神魂),signed(c.灵兽修正)],['品质加难',signed(c.品质加难)]]
    const difference=c.差值===0?'双方持平':`你的驯服分${c.差值>0?'高出':'还差'} ${num(Math.abs(c.差值))} 分`
    show(`<h2 id="title">${icon('比较')}驯服对照</h2>
      <div class="versus">
        <section><h3>你</h3><small>${esc(p.境界)} · 驯兽 ${num(p.驯兽)}</small>${rows(left)}<strong>驯服 ${num(c.驯服)}</strong></section>
        <section><h3>${portrait(entry,28)}${esc(b.name)}</h3><small>${esc(b.realm)} · ${esc(b.quality)}品</small>${rows(right)}<strong>意志抵抗 ${num(c.抵抗)}</strong></section>
      </div>
      <p>${difference}。持平即可收服。</p>
      <small>按当时的情况估算。实际尝试时重新判定，收服后可在随行里安排出战。</small>`)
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
    const text=action==='辨识'?`我想仔细辨识「${b.name}」，看看它擅长什么招式。`:`我想尝试驯服「${b.name}」。`
    if(!d.value.endsWith(text)){
      d.last=d.value
      d.value+=(d.value&&!d.value.endsWith('\n')?'\n':'')+text
    }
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
    else document.querySelector('.primary').focus()
  }
  $('scene').onclick=e=>{
    const el=e.target.closest('button')
    if(!el)return
    if(el.id==='zoom')artDetail(entry)
    if(el.id==='compare')comparison(entry)
    if(el.id==='fold'){
      open=!open
      $('book').hidden=!open
      el.setAttribute('aria-expanded',open)
      sync()
    }
    if(el.dataset.chart)chartDetail(+el.dataset.chart,entry.record)
    if(el.dataset.skill)skillDetail(entry.record.技能[+el.dataset.skill])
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
    const query=new URLSearchParams({case:key,source})
    if(!open)query.set('book','0')
    history.replaceState(null,'','#'+query)
  }
  function render(){
    if($('details').open)$('details').close()
    entry=visible(key)
    const {story,receipt:r}=entry
    $('scene').dataset.source=source
    $('scene').innerHTML=encounter(entry)
    $('before').textContent=story[0]
    $('after').textContent=story[1]
    for(const el of $('cases').children){
      const item=visible(el.dataset.case)
      el.innerHTML=item.profile?portrait(item,27)+esc(item.profile.种族):esc(item.basic.name)
      el.setAttribute('aria-pressed',el.dataset.case===key)
    }
    for(const el of document.querySelectorAll('button[data-source]'))el.setAttribute('aria-pressed',el.dataset.source===source)
    $('receipt').textContent=r.地点+' · '+r.时间+'。'+r.变化.join('')
    $('note').textContent=source==='raw'?'当前登记只给出名称、境界、品质和收服状态。':
      '试阅假定本次另行公开了'+(source==='known'?'完整兽谱。驯服分取自同一时刻的离线试算。':'种族、体型和外形描述。')
    refreshDraft()
  }
  function load(){
    const q=new URLSearchParams(location.hash.slice(1))
    key=samples.includes(q.get('case'))?q.get('case'):samples[0]
    source=sources.includes(q.get('source'))?q.get('source'):sources[0]
    open=q.get('book')!=='0'
    render()
  }
  $('cases').innerHTML=samples.map(id=>`<button data-case="${id}"></button>`).join('')
  $('cases').onclick=e=>{
    const id=e.target.closest('button')?.dataset.case
    if(!id||id===key)return
    key=id
    render()
    sync()
  }
  $('trial').onclick=e=>{
    const mode=e.target.closest('button')?.dataset.source
    if(!mode||mode===source)return
    source=mode
    render()
    sync()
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
