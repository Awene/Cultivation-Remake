// 仅提取当次公开的文字，无法识别的行原样展读。
window.CheckUI=(()=>{
  function parse(data){
    const [first,...rows]=Array.isArray(data.变化)?data.变化.map(String):[]
    if(!first)return null
    const verdict=first.match(/^(.+?)进行(.+?)，(大成功|成功|大失败|失败)。(.*)$/s)
    const out={actor:verdict?.[1],action:verdict?.[2]||data.标题||'非战斗判定',
      grade:verdict?.[3]||'判定',effect:verdict?verdict[4]:first,parts:[],notes:[],
      where:[data.时间,data.地点,data.天气].filter(Boolean)}
    for(const row of rows){
      const score=row.match(/^(.+?) · (.+?) · (.+)，合计 (-?\d+(?:\.\d+)?)$/)
      const gate=row.match(/^(.+?) (\d+(?:\.\d+)?)，差值 (-?\d+(?:\.\d+)?)$/)
      const tame=row.match(/^(.+)，总门槛 (\d+(?:\.\d+)?)$/)
      const gain=row.match(/^(.+? \+\d+)（(.+? → .+?)）(.*)$/)
      if(score&&!out.score){
        ;[,out.owner,out.skill,,out.score]=score
        out.parts=score[3].split(/，(?![^「」]*」)/)
      }else if(gate&&!out.goal){
        ;[,out.level,out.goal,out.diff]=gate
      }else if(tame&&!out.goal){
        out.level=tame[1]
        out.goal=tame[2]
      }else if(gain&&!out.gain){
        out.gain=gain[1]
        out.change=gain[2]+gain[3]
      }else out.notes.push(row)
    }
    return out
  }
  function el(tag,cls,text){
    const n=document.createElement(tag)
    n.className=cls
    if(text!=null)n.textContent=text
    return n
  }
  function scale(d){
    const block=el('div','scale')
    const labels=el('div','measures')
    const value=(name,num)=>{
      const span=el('span','',name+' ')
      span.append(el('b','',num))
      return span
    }
    labels.append(value('合计',d.score))
    if(d.diff)labels.append(el('span','gap',+d.diff===0?'恰达门槛':+d.diff>0?'超出 '+d.diff:'相差 '+d.diff.slice(1)))
    labels.append(value('门槛',d.goal))
    const bar=el('div','ruler')
    bar.setAttribute('aria-hidden','true')
    const low=Math.min(0,+d.score),high=Math.max(1,+d.score,+d.goal)
    const pos=v=>(4+92*(v-low)/(high-low))+'%'
    bar.style.setProperty('--score',pos(+d.score))
    bar.style.setProperty('--goal',pos(+d.goal))
    bar.append(el('i','fill'),el('i','threshold'))
    block.append(labels,bar)
    return block
  }
  function render(data){
    const d=parse(data)
    if(!d)return null
    const card=el('details','judgment')
    card.dataset.grade=d.grade
    const head=el('summary','verdict')
    const stamp=el('span','imprint',d.grade)
    const title=el('span','action')
    title.append(el('small','',d.actor||'旧录'),el('strong','',d.action))
    const hint=el('span','hint')
    if(d.effect)hint.append(el('span','consequence',d.effect))
    else if(d.score&&d.goal)hint.append(el('span','comparison','合计 '+d.score+'　门槛 '+d.goal))
    else if(d.score)hint.append(el('span','comparison',d.owner+' · '+d.skill+' '+d.score))
    if(d.level)hint.append(el('span','level',d.level))
    if(d.gain)hint.append(el('span','gain',d.gain))
    head.append(stamp,title,hint,el('span','chevron'))
    const body=el('div','calculation')
    const caption=el('div','calcHead')
    if(d.owner&&(d.skill!==d.action||!d.actor?.startsWith(d.owner)))caption.append(el('span','',d.owner+' · '+d.skill))
    if(d.effect&&d.level)caption.append(el('span','',d.level))
    if(caption.childElementCount)body.append(caption)
    if(d.score&&d.goal)body.append(scale(d))
    if(d.parts.length){
      const formula=el('div','formula')
      for(const [i,part] of d.parts.entries()){
        const m=part.match(/^(.*?)([+-]?\d+(?:\.\d+)?)$/)
        const term=el('div','term')
        term.append(el('span','',m?m[1].trim():part))
        if(m)term.append(el('b','',(i&&!/^[+-]/.test(m[2])?'+':'')+m[2]))
        formula.append(term)
      }
      const sum=el('div','term sum')
      sum.append(el('span','','合计'),el('b','',d.score))
      if(!d.goal)formula.append(sum)
      body.append(formula)
    }
    for(const line of d.notes)body.append(el('p','annotation',line))
    if(d.gain){
      const growth=el('div','growth')
      growth.append(el('span','',d.gain.split(' +')[0]+'熟练度'),el('span','',d.change))
      body.append(growth)
    }
    if(d.where.length)body.append(el('div','where',d.where.join('　')))
    if(!body.childElementCount)body.append(el('p','annotation',data.变化[0]))
    card.append(head,body)
    return card
  }
  return {render,parse}
})()
