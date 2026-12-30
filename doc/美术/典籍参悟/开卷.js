// 现场与书册共用 study；只认当楼明确写出的掌握结果。
window.StudyUI=(()=>{
  function parse(data){
    const rows=Array.isArray(data?.变化)?data.变化.map(String).filter(Boolean):[]
    if(!rows.length)return null
    const title=data.标题||'研读'
    const d={title,site:title.startsWith('现场参悟'),stop:title.includes('中断'),time:data.经过时间,
      where:[data.时间,data.地点,data.天气].filter(Boolean),notes:[]}
    for(const text of rows){
      const source=text.match(/^(.+) · (.+[凡黄玄地天]品)$/)
      const unlock=text.match(/^掌握(功法|配方)「(.+)」$/)
      const gain=text.match(/^(.+?) \+(\d+)（(\d+) → (\d+)）$/)
      const partial=text.match(/^完整度 ([\d.]+%)，技艺收益保留 ([\d.]+%)(，残方未解锁)?$/)
      const score=text.match(/^技艺分 (.+?)，悟性修正 (.+?)，研读分 (.+?) ≥ 门槛 (.+)$/)
      if(source){d.name=source[1];d.grade=source[2]}
      else if(score)d.score=score.slice(1)
      else if(partial){d.integrity=partial[1];d.kept=partial[2];d.locked=!!partial[3]}
      else if(unlock)d.unlock={kind:unlock[1],name:unlock[2]}
      else if(gain)d.gain={skill:gain[1],amount:gain[2],from:gain[3],to:gain[4]}
      else if(text.startsWith('熟练度递减后保留 '))d.rate=text
      else d.notes.push(text)
    }
    if(!d.name)return {plain:rows,title}
    d.grand=!!d.unlock&&!d.stop&&!d.locked
    return d
  }
  function el(tag,cls,text){
    const n=document.createElement(tag)
    n.className=cls
    if(text!=null)n.textContent=text
    return n
  }
  const box=cls=>el('div',cls)
  function icon(def,kind,name,size){
    const slot=el('span','illustration')
    slot.innerHTML=RemakeIcons.icon(def||{名称:name},{kind,name,size})
    return slot
  }
  function large(d,reward){
    const hero=box('vision')
    const art=box('painting')
    art.setAttribute('aria-hidden','true')
    const img=el('img','landscape')
    img.alt=''
    img.src='画稿/开卷.png'
    img.width=1536
    img.height=1024
    art.append(img,box('glowInk'))
    for(let i=0;i<30;i++){
      const dot=el('i','goldDust')
      dot.style.cssText='--x:'+(i*43%150-75)+'px;--delay:'+(i%11*.09)+'s;--t:'+(1.5+i%8*.23)+'s'
      art.append(dot)
    }
    const text=box('inscription')
    text.append(el('div','person',d.site?'现场参悟':'开卷悟道'))
    const {name,kind}=d.unlock
    const award=box('award')
    award.append(icon(reward,kind,name,56),el('span','','已掌握'+kind))
    text.append(el('h2',name.length>6?'resultName long':'resultName',name),award)
    if(d.name!==name||d.site)text.append(el('div','origin',(d.site?'参悟于 ':'研读 ')+d.name))
    text.append(el('div','edition',[d.grade,d.time].filter(Boolean).join('　·　')))
    hero.append(art,text)
    return hero
  }
  function small(d,book){
    const head=box('slipHead')
    if(!d.site)head.append(icon(book,'典籍',d.name,58))
    const title=box('bookName')
    title.append(el('h2','',d.name),el('span','metadata',[d.grade,d.time].filter(Boolean).join(' · ')))
    const seal=d.stop?'中断':d.locked?'仅感悟':d.site?'参悟':d.title.includes('读完')?'读完':'研读'
    head.append(title,el('span','stamp',seal))
    return head
  }
  function growth(g){
    const row=box('practice')
    const name=el('span','skill',g.skill)
    name.append(el('b','',' +'+g.amount))
    const values=el('span','change',g.from+' → '+g.to)
    row.append(name,values)
    return row
  }
  function details(d){
    const fold=el('details','ledger')
    const summary=el('summary','unfold')
    summary.append(el('span','','参悟明细'),el('span','toggle'))
    fold.append(summary)
    function pair(label,value){
      const line=box('entry')
      line.append(el('span','label',label),el('span','',value))
      fold.append(line)
    }
    if(d.score){
      const [base,mod,total,gate]=d.score
      pair('研读判定',total+' ≥ 门槛 '+gate)
      pair('分数来源','技艺分 '+base+'，悟性修正 '+mod)
    }
    if(d.rate)pair('技艺收益',d.rate)
    if(!d.stop)for(const text of d.notes)fold.append(el('p','note',text))
    if(d.where.length)fold.append(el('div','place',d.where.join('　')))
    return fold.childElementCount>1?fold:null
  }
  function render({panel,book,reward}){
    const d=parse(panel.data)
    if(!d)return null
    const page=el('section','study')
    if(d.plain){
      page.append(el('h2','legacy',d.title),el('p','oldText',d.plain.join('\n')))
      return page
    }
    page.classList.add('chapter',d.grand?'grand':'slip')
    if(d.stop)page.classList.add('stopped')
    page.append(d.grand?large(d,reward):small(d,book))
    const body=box('record')
    if(d.integrity){
      const line=box('partial')
      line.append(el('span','','典籍完整度 '+d.integrity),el('span','','技艺收益保留 '+d.kept))
      if(d.locked)line.append(el('span','warning','残方未解锁'))
      body.append(line)
    }
    if(d.stop){
      const info=box('interruption')
      info.append(el('span','warning',d.site?'参悟中断':'研读中断'))
      for(const note of d.notes)info.append(el('span','',note))
      body.append(info)
    }else if(d.gain)body.append(growth(d.gain))
    const fold=details(d)
    if(fold)body.append(fold)
    page.append(body)
    return page
  }
  return {parse,render}
})()
