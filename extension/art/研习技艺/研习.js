// learning 也用于抄录，先看标题。师生身份据当次回执确定。
window.TrainingUI=(()=>{
  function parse(data){
    if(!['自主研习','师徒研习'].includes(data?.标题)||!Array.isArray(data.变化)||!data.变化.length)return null
    const d={time:data.经过时间,notes:[],where:[data.时间,data.地点].filter(Boolean)}
    for(const raw of data.变化){
      const line=String(raw)
      const gain=line.match(/^(.+) · (\S+) (\d+) → (\d+)（\+(\d+)）$/)
      const guide=line.match(/^指导 · (.+)，效率 ×([\d.]+) → ×([\d.]+)$/)
      if(gain){
        const [,student,skill,from,to,amount]=gain
        Object.assign(d,{student,skill,from,to,amount})
      }else if(guide){
        const [,teacher,start,end]=guide
        Object.assign(d,{teacher,start,end})
      }else if(line.startsWith('研习效率 ×'))d.bonus=line
      // 灵兽事件在行动结果之后追加，不覆盖人物的中断原因。
      else if(/寿尽，收得尸体 ×[0-9]+$/.test(line))d.notes.push(line)
      else if(/寿尽|气血耗尽|中断/.test(line))d.stop=line
      else d.notes.push(line.replace(/(^| · )年龄 \+?(\d+)$/,'$1年龄 +$2 岁'))
    }
    if(!d.student||(!d.teacher&&data.标题==='师徒研习'))return {plain:data.变化}
    return d
  }
  const el=(tag,cls,text)=>{
    const n=document.createElement(tag)
    n.className=cls
    if(text!=null)n.textContent=text
    return n
  }
  const box=cls=>el('div',cls)
  function portrait(name,role,faces){
    const person=box('participant')
    const frame=box('face')
    const face=faces?.[name]
    frame.append(el('span','monogram',Array.from(name)[0]))
    if(face?.src){
      const img=el('img','')
      img.alt=''
      img.src=face.src
      img.onerror=()=>img.remove()
      img.style.width=face.zoom*100+'%'
      img.style.left=(50-face.x*face.zoom)+'%'
      img.style.top=(45-face.y*1.25*face.zoom)+'%'
      frame.append(img)
    }
    person.append(frame,el('span','name',name),el('small','role',role))
    return person
  }
  function render(data,faces){
    const d=parse(data)
    if(!d)return null
    const page=el('section','practice')
    if(d.plain){
      page.append(el('h2','legacy',data.标题),el('p','oldText',d.plain.join('\n')))
      return page
    }
    const head=box(d.teacher?'instruction':'solitary')
    const badge=box('emblem')
    badge.innerHTML=RemakeIcons.icon({名称:d.skill},{kind:'技艺',size:70})
    const title=box('subject')
    title.append(el('h2','',d.skill+(d.teacher?'传习':'研习')))
    const time=el('span','time',d.time)
    if(d.teacher){
      const core=box('lesson')
      const flow=box('flow')
      flow.setAttribute('aria-hidden','true')
      flow.append(el('i','stream'))
      core.append(flow,badge,title,time)
      head.append(portrait(d.teacher,'指导者',faces),core,portrait(d.student,'研习者',faces))
    }else{
      title.append(el('span','who',d.student+' · 自主研习'))
      head.append(badge,title,time)
    }
    const body=box('record')
    if(d.stop)body.append(el('p','interruption','研习中断 · '+d.stop))
    const gain=box('gain')
    const label=el('span','skill',d.student+' · '+d.skill)
    if(d.amount!=='0')label.append(el('b','increase',' +'+d.amount))
    gain.append(label,el('span','values',d.from+' → '+d.to))
    body.append(gain)
    if(d.amount==='0')body.append(el('p','fraction','不足一点，进益已累计'))
    const factors=box('factors')
    if(d.teacher)factors.append(el('span','','指导效率 ×'+d.start+(d.start===d.end?'':' → ×'+d.end)))
    if(d.bonus)factors.append(el('span','',d.bonus))
    if(factors.childElementCount)body.append(factors)
    if(d.notes.length){
      const fold=el('details','ledger')
      const summary=el('summary','unfold','同期变化')
      summary.append(el('span','toggle'))
      fold.append(summary)
      for(const note of d.notes)fold.append(el('p','note',note))
      fold.append(el('div','place',d.where.join('　')))
      body.append(fold)
    }
    page.append(head,body)
    return page
  }
  return {parse,render}
})()
