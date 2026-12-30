// 仅读当楼 field_use 文字。def 为试阅取样时一同保存的公开外观字段。
window.FieldUI=(()=>{
  function parse(data){
    const [summary,...rows]=Array.isArray(data?.变化)?data.变化.map(String):[]
    if(!summary)return null
    const match=summary.match(/^(.+?)对(.+?)(使用|施展)「(.+)」，(.+?)。?$/s)
    if(!match)return {plain:[summary,...rows]}
    const [,actor,target,verb,name,result]=match
    const check=result.match(/^(下毒|下蛊)(大成功|成功|大失败|失败)，(.+)$/s)
    const out={actor,target,verb,name,effect:check?.[3]||result,resources:[],costs:[],warnings:[],notes:[],gains:[]}
    if(check)out.check={变化:[actor+'对'+target+'进行'+check[1]+'，'+check[2]+'。']}
    for(const row of rows){
      const current=row.match(/^当前(气血|灵气) (\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/)
      const gain=row.match(/^(气血|灵气) \+(\d+(?:\.\d+)?)$/)
      const spent=row.match(/^消耗(气血|灵气|寿命) (\d+(?:\.\d+)?)$/)
      const stock=row.match(/^(.+) [−-](\d+)，剩余 (\d+)$/)
      if(current&&+current[3]>0)out.resources.push({key:current[1],value:+current[2],max:+current[3]})
      else if(gain)out.gains.push({key:gain[1],value:+gain[2]})
      else if(stock&&stock[1]===name)out.stock='消耗 '+stock[2]+'　剩余 '+stock[3]
      else if(spent&&spent[1]!=='寿命')out.costs.push(row)
      else if(/^(自身|消耗寿命)/.test(row))out.warnings.push(row)
      else if(check&&/^(叙述效果难度 |.+ · .+ · .+，合计 |.+ \+\d+（)/.test(row))out.check.变化.push(row)
      else out.notes.push(row)
    }
    return out
  }
  const el=(tag,cls,text)=>{
    const n=document.createElement(tag)
    n.className=cls
    if(text!=null)n.textContent=text
    return n
  }
  function meter(d,r){
    const line=el('div','resource')
    line.dataset.key=r.key
    const own=d.target==='自己'?'':d.actor+' · '
    const bar=el('span','track')
    bar.setAttribute('aria-hidden','true')
    const amount=el('i','amount')
    amount.style.width=Math.min(100,100*r.value/r.max)+'%'
    const gain=d.gains.find(x=>x.key===r.key)
    if(gain&&r.value>=gain.value&&r.value>0&&!d.costs.some(x=>x.startsWith('消耗'+r.key))){
      const tail=el('i','added')
      tail.style.width=100*gain.value/r.value+'%'
      amount.style.setProperty('--new',tail.style.width)
      amount.append(tail)
    }
    bar.append(amount)
    line.append(el('span','poolName',own+r.key),bar,el('span','count',r.value+' / '+r.max))
    return line
  }
  function render({data,def}){
    const d=parse(data)
    if(!d)return null
    const page=el('section','slip')
    if(d.plain){
      page.textContent=d.plain.join('\n')
      return page
    }
    const spell=d.verb==='施展'
    const kind=spell?'功法':'物品'
    const theme=d.check?'poison':d.gains[0]?.key||(/驱散/.test(d.effect)?'clean':/施加/.test(d.effect)?'boost':'clean')
    page.dataset.tone=theme
    const main=el('div','leaf')
    const seal=el('div','talisman')
    seal.setAttribute('aria-hidden','true')
    seal.innerHTML='<svg viewBox="0 0 140 140"><use href="#halo"/></svg>'+RemakeIcons.icon(def||{名称:d.name},{kind,name:d.name,size:76})
    const head=el('div','identity')
    const label=[def?.大境界,def?.品质&&def.品质+'品',spell?'辅助功法':def?.形式||'物品'].filter(Boolean).join(' · ')
    head.append(el('small','rank',label),el('h2','source',d.name),el('span','who',d.actor+(d.target==='自己'?' · 自用':' → '+d.target)))
    const effects=el('div','effects')
    const rest=d.effect.split('、').filter(x=>!d.gains.some(g=>x===g.key+'恢复')).join('、')
    if(rest)effects.append(el('span','outcome',rest))
    for(const g of d.gains){
      const line=el('span','gainLine',g.key+' ')
      line.dataset.key=g.key
      line.append(el('b','','+'+g.value))
      effects.append(line)
    }
    main.append(seal,head,effects)
    const gauges=el('div','gauges')
    for(const r of d.resources)gauges.append(meter(d,r))
    if(gauges.childElementCount)main.append(gauges)
    page.append(main)
    for(const note of d.notes)page.append(el('p','remark',note))
    for(const warning of d.warnings)page.append(el('p','warning',warning))
    const payment=el('div','payment')
    for(const text of d.costs)payment.append(el('span','',text))
    if(d.stock)payment.append(el('span','stock',d.stock))
    if(payment.childElementCount)page.append(payment)
    if(d.check){
      // 保留 13 的原生展开控件、印章与计分，仅替换重复的行动人。
      const detail=CheckUI.render(d.check)
      detail.querySelector('.action small').textContent='判定明细'
      page.append(detail)
    }
    return page
  }
  return {parse,render}
})()
