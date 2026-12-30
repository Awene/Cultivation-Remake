// 全部内容来自本次重修回执。只拆分明确格式，未识别的变化保留原文。
window.RetrainUI=(()=>{
  function parse(data){
    const rows=Array.isArray(data?.变化)?data.变化.map(String):[]
    if(!rows.length)return null
    const d={notes:[],skills:[],stats:[],swap:data.标题==='换灵根结算'}
    for(const row of rows){
      const realm=row.match(/^(.+?) · (.+?) ([\d.e+-]+%) → (.+?) ([\d.e+-]+%)$/)
      const root=row.match(/^灵根 · (.+) → (.+)$/)
      const life=row.match(/^年龄 (\d+) 岁 · 寿命 (\d+) → (\d+) 岁 · 剩余 (\d+) 年$/)
      const pool=row.match(/^气血 ([\d.]+\/[\d.]+) · 灵气 ([\d.]+\/[\d.]+)$/)
      const attrs=row.split(' · ').map(s=>s.match(/^(悟性|根骨|气感|机敏|神魂) (\d+) → (\d+)$/))
      if(realm)d.realm=realm.slice(1)
      else if(root){d.roots=root.slice(1);d.swap=true}
      else if(row.includes('被摘取灵根'))d.death=row
      else if(row.startsWith('首次引气入体'))d.first=row
      else if(life)d.life=life.slice(1)
      else if(pool)d.pool=pool.slice(1)
      else if(attrs.every(Boolean))d.stats.push(...attrs.map(a=>a.slice(1)))
      else if(row.startsWith('撤回化神奖励 · '))d.skills.push(row.slice('撤回化神奖励 · '.length))
      else d.notes.push(row)
    }
    return d
  }
  function el(tag,cls,text){
    const n=document.createElement(tag)
    n.className=cls
    if(text!=null)n.textContent=text
    return n
  }
  const box=cls=>el('div',cls)
  function vision(d){
    const [name,from,start,to,end]=d.realm
    const hero=box('vision')
    const art=box('painting')
    art.setAttribute('aria-hidden','true')
    const img=el('img','landscape')
    img.alt=''
    img.width=1536
    img.height=1024
    img.src=d.swap?'画稿/换根.png':'画稿/散功.png'
    art.append(img,box('flare'))
    for(let i=0;i<64;i++){
      const a=i*2.39996,r=50+(i*37%180)
      const spark=el('i','spark')
      spark.style.cssText='--x:'+Math.round(Math.cos(a)*r)+'px;--y:'+Math.round(Math.sin(a)*r*.72)+'px;--a:'+i*47+'deg;--delay:'+(i%13)*.036+'s;--t:'+(1+i%9*.16)+'s'
      art.append(spark)
    }
    const copy=box('inscription')
    const title=d.first?'换根入道':d.swap?'换根重修':'散功重修'
    copy.append(el('div','person',name),el('h2','headline',title))
    const path=box('journey')
    for(const [cls,tier,pct] of [['past',from,start],['present',to,end]]){
      const stop=box(cls)
      stop.append(el('span','tier',tier),el('span','pct',pct))
      if(cls==='present')path.append(el('span','turn','→'))
      path.append(stop)
    }
    copy.append(path)
    hero.append(art,copy)
    return hero
  }
  function roots(text){
    const node=el('span','rootName')
    const parts=text.match(/^(.+?)（(.+?)）(.*)$/)
    if(!parts){node.textContent=text;return node}
    node.append(el('span','grade',parts[1]))
    const elements=el('span','elements')
    for(const word of ('（'+parts[2]+'）'+parts[3]).split(/([金木水火土])/)){
      const piece=el('span','',word)
      if(/^[金木水火土]$/.test(word))piece.dataset.element=word
      elements.append(piece)
    }
    node.append(elements)
    return node
  }
  function render(data){
    const d=parse(data)
    if(!d)return null
    const page=el('section','retrain'+(d.swap?' exchange':'')+(d.first?' initiate':''))
    if(!d.realm){
      page.append(el('h2','legacy',data.标题||'重修'),el('p','oldText',data.变化.join('\n')))
      return page
    }
    page.append(vision(d))
    const body=box('record')
    if(d.roots){
      const pair=box('rootPair')
      pair.append(roots(d.roots[0]),el('span','turn','→'),roots(d.roots[1]))
      body.append(pair)
    }
    if(d.death)body.append(el('p','fatal',d.death))
    if(d.first)body.append(el('p','gift',d.first))
    const facts=box('facts')
    function fact(label,value,cls=''){
      const line=box('fact '+cls)
      line.append(el('span','label',label),el('span','figure',value))
      facts.append(line)
    }
    if(d.life){
      const [age,old,now,left]=d.life
      fact('寿命',old+' → '+now+' 岁',+old>+now?'loss':'')
      fact('余寿',left+' 年',+left<=10?'loss':'')
    }
    if(d.pool){fact('气血',d.pool[0]);fact('灵气',d.pool[1])}
    if(facts.childElementCount)body.append(facts)
    const details=el('details','ledger')
    const summary=el('summary','unfold')
    summary.append(el('span','',d.stats.length?'五维与重修明细':'重修明细'),el('span','toggle'))
    details.append(summary)
    if(d.stats.length){
      const grid=box('stats')
      for(const [key,a,b] of d.stats){
        const col=box('stat')
        col.append(el('span','label',key),el('span','old',a),el('span','arrow','→'),el('span',a===b?'':'loss',b))
        grid.append(col)
      }
      details.append(grid)
    }
    function row(k,v){
      const line=box('entry')
      line.append(el('span','label',k),el('span','value',v))
      details.append(line)
    }
    if(d.life)row('年龄',d.life[0]+' 岁')
    if(d.skills.length)row('撤回化神奖励',d.skills.join('　'))
    for(const note of d.notes){
      const parts=note.split(' · ')
      if(parts.length>1)row(parts.shift(),parts.join(' · '))
      else details.append(el('p','note',note))
    }
    const where=[data.时间,data.地点,data.天气].filter(Boolean)
    if(where.length)details.append(el('div','place',where.join('　')))
    if(details.childElementCount>1)body.append(details)
    page.append(body)
    return page
  }
  return {render,parse}
})()
