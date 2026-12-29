// 40 遭遇妖兽、42 传授灵兽与 44 伙伴进化共用。详情只读当次传入的技能，不查询最新状态。
const RemakeSkillPair=(()=>{
  const $=id=>document.getElementById(id)
  const fmt=value=>typeof value==='number'?value.toLocaleString('zh-CN'):value
  const xmlns='http://www.w3.org/2000/svg'
  document.body.insertAdjacentHTML('beforeend',`<dialog id="skill-detail" aria-labelledby="skill-name">
  <div class="treasure">
    <header class="treasure-sky">
      <div class="grand-seal" aria-hidden="true">
        <svg viewBox="0 0 170 148" class="tracks" fill="none" stroke="currentColor">
          <circle cx="85" cy="74" r="68" stroke-dasharray="1 5"/>
          <circle cx="85" cy="74" r="65" stroke-width=".65"/>
          <ellipse cx="85" cy="74" rx="89" ry="32" transform="rotate(-32 85 74)" stroke-width=".8"/>
          <path fill="currentColor" stroke="none" d="M18 92Q19 100 27 101 19 102 18 110 17 102 9 101 17 100 18 92M142 20Q143 29 152 30 143 31 142 40 141 31 132 30 141 29 142 20M128 122l3 4-3 4-3-4Z"/>
        </svg>
        <span class="skill-emblem"></span>
      </div>
      <div class="skill-heading" aria-live="polite" aria-atomic="true">
        <div><b id="skill-rank"></b><span id="skill-realm"></span><span id="skill-stage"></span></div>
        <h2 id="skill-name"></h2>
        <div><span id="skill-type"></span><span id="element"></span><span id="companion"></span></div>
      </div>
    </header>
    <div class="skill-body">
      <dl id="skill-stats"></dl>
      <h3 id="effect-heading">施展效果</h3>
      <ul id="skill-effects"></ul>
      <p id="flavor"></p>
    </div>
    <footer id="skill-switch" role="group" aria-label="对照技能">
      <button type="button" data-version="before"></button>
      <button type="button" data-version="after"></button>
    </footer>
  </div>
  <button type="button" id="dismiss" autofocus aria-label="关闭技能详情">
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M5 5L19 19M5 19L19 5"/></svg>
  </button>
</dialog>`)

  function add(parent,tag,cls='',text='') {
    const node = document.createElement(tag)
    if (cls) node.className = cls
    node.textContent = text
    parent.append(node)
    return node
  }
  function vector(parent,tag,attrs) {
    const node=document.createElementNS(xmlns,tag)
    for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value)
    parent.append(node)
    return node
  }
  function art(parent,id,cls) {
    const node=vector(parent,'svg',{class:cls,'aria-hidden':true})
    vector(node,'use',{href:'#'+id})
    return node
  }

  function skillCard(parent,pair,side) {
    const old=side==='former'
    const skill=old?pair.before:pair.after
    const stage=old?pair.from:pair.to
    const box=add(parent,'div','skill '+side)
    box.dataset.q=skill.品质
    const frame=add(box,'div','frame')
    frame.innerHTML=RemakeIcons.icon(skill,{kind:'功法',size:80})
    const info=add(box,'div','skill-info')
    const title=add(info,'div','skill-title')
    add(title,'h4','',skill.名称)
    add(title,'span','type',skill.类型)
    add(box,'span','ribbon',skill.品质+'品')
    const stat=add(info,'div','stats')
    for (const [key,value] of Object.entries(skill.基础数值||{})) {
      if (value===0) continue
      const field=add(stat,'span','',key+' ')
      add(field,'b','',fmt(value))
    }
    // 幻术和辅助类可能只有消耗、没有基础数值。
    if (!stat.childElementCount&&skill.消耗) {
      const [label,value]=skillCost(skill.消耗)
      const field=add(stat,'span','',label+' ')
      add(field,'b','',fmt(value))
    }
    const effects=add(info,'div','effects')
    for (const e of skill.特殊效果||[]) {
      let description
      if (e.驱散) description=e.驱散.等级+'驱散 '+e.驱散.层数+' 层'
      else if (e.施加状态) description=e.施加状态+' '+fmt(e.层数)+' 层'
      else if(e.修正) description=e.修正+' '+e.数值+effectUnit(e)
      else if(e.恢复气血!=null) description='恢复气血 '+fmt(e.恢复气血)+' 点'
      else continue
      const text=add(effects,'span')
      if(pair.teaching&&skill.特殊效果.length===1)add(text,'span','timing',e.触发)
      text.append(description)
    }
    const button=add(box,'button','skill-open')
    button.type='button'
    button.setAttribute('aria-haspopup','dialog')
    button.setAttribute('aria-controls','skill-detail')
    box.setAttribute('aria-label',stage)
    button.setAttribute('aria-label','查看'+stage+'的'+skill.品质+'品'+skill.名称+'详情')
    const loupe=vector(button,'svg',{viewBox:'0 0 24 24','aria-hidden':true})
    vector(loupe,'circle',{cx:10,cy:10,r:7})
    vector(loupe,'path',{d:'M15 15L21 21M7 10H13M10 7V13'})
    button.onclick=()=>{
      active=pair
      showSkill(old?'before':'after')
      detail.showModal()
    }
    return box
  }
  const detail=$('skill-detail')
  const versions=[...detail.querySelectorAll('[data-version]')]
  let active
  function skillCost(value) {
    const cost=value.match(/^(.+?)[:：]\s*(\d+)$/)
    return cost?[cost[1]+'消耗',Number(cost[2])]:['消耗',value]
  }

  function effectUnit(effect) {
    return effect.触发==='阵法光环'&&['控制抵抗','灵防'].includes(effect.修正)?' 个百分点':''
  }
  function effectRow(effect) {
    const row=add($('skill-effects'),'li')
    add(row,'span','trigger',effect.触发)
    const text=add(row,'span','action')
    if (effect.目标) add(text,'span','target',effect.目标)
    if (effect.驱散) {
      const {等级,状态,层数}=effect.驱散
      if (等级==='弱'&&状态==='全部') text.append('每种普通负面状态各减少 ')
      else text.append(等级+'驱散'+状态+'状态 ')
      add(text,'b','',fmt(层数)+' 层')
    } else if (effect.施加状态) {
      text.append('施加 ')
      add(text,'b','',fmt(effect.层数)+' 层')
      text.append(' '+effect.施加状态)
    } else if (effect.恢复气血!=null) {
      text.append('恢复气血 ')
      add(text,'b','',fmt(effect.恢复气血)+' 点')
    } else if (effect.修正) {
      text.append(effect.修正+' ')
      add(text,'b','',fmt(effect.数值))
      text.append(effectUnit(effect))
    }
  }
  function showSkill(version) {
    const {name,before,after,from,to,teaching}=active
    const skill=version==='before'?before:after
    detail.querySelector('.treasure').dataset.rank=skill.品质
    detail.querySelector('.skill-emblem').innerHTML=RemakeIcons.icon(skill,{kind:'功法',size:120})
    $('skill-stage').textContent=version==='before'?from:to
    $('skill-rank').textContent=skill.品质+'品'
    $('skill-realm').textContent=skill.大境界
    $('skill-name').textContent=skill.名称
    $('skill-type').textContent=skill.类型
    $('element').textContent=skill.五行+'行'
    $('companion').textContent=name
    const stats=$('skill-stats')
    stats.replaceChildren()
    const stat=(key,value)=>{
      const group=add(stats,'div')
      add(group,'dt','',key)
      add(group,'dd',String(value).length>6?'many-digits':'',fmt(value))
    }
    for (const [key,value] of Object.entries(skill.基础数值||{})) {
      if (value!==0) stat(key,value)
    }
    if (skill.消耗) stat(...skillCost(skill.消耗))
    $('skill-effects').replaceChildren()
    for (const effect of skill.特殊效果||[]) effectRow(effect)
    $('effect-heading').hidden=!$('skill-effects').childElementCount
    $('flavor').textContent=skill.描述
    $('skill-switch').hidden=!before
    $('skill-switch').setAttribute('aria-label','对照'+(teaching?'传授':'进化')+'前后的技能')
    for (const b of versions) {
      if (!before) {
        b.textContent=''
        b.removeAttribute('aria-pressed')
        continue
      }
      const old=b.dataset.version==='before'
      const move=old?before:after
      b.textContent=old?from:to
      if(teaching)add(b,'span','switch-name',move.名称)
      else b.append(' · '+move.品质+'品')
      b.setAttribute('aria-pressed',String(version===b.dataset.version))
    }
    detail.scrollTop=0
  }
  for (const b of versions) b.onclick=()=>showSkill(b.dataset.version)
  $('dismiss').onclick=()=>detail.close()
  detail.onclick=e=>{if(e.target===detail) detail.close()}
  detail.onclose=()=>{if(!detail.open)active=null}

  // 两侧直接接收当次技能快照。同名招式可能重算，新增技能没有原槽位。
  function draw(root,{name,slot,before,after,teaching=false}) {
    const from=teaching?'传授前':'进化前'
    const to=teaching?'传授后':before?'进化后':'新增技能'
    const pair={name,before,after,from,to,teaching}
    const row=add(root,'div',before?'duel':'learned')
    if (before) {
      row.setAttribute('aria-label','第'+slot+'槽'+(teaching?'传授':'进化')+'前后')
      skillCard(row,pair,'former')
      const link=add(row,'div','transition')
      art(link,'sweep','gold-arrow')
      add(link,'span','',teaching?'替换':before.名称===after.名称?'强化':'进化')
    } else {
      const label=add(row,'div','gain')
      add(label,'span','','新增技能')
    }
    skillCard(row,pair,'latter')
  }
  // 初遇时公开的技能没有前后对照，不能标为新增技能。
  function drawKnown(root,{name,skill}){
    return skillCard(root,{name,after:skill,to:'已知招式'},'known')
  }
  return {draw,drawKnown,close(){if(detail.open)detail.close()}}
})()
