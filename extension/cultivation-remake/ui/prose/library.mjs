// 由 extension/build-prose.mjs 从 extension/art 生成。改动组件后重新提取。

import {art as drawingURL} from './media.mjs'

// 仅提取当次公开的文字，无法识别的行原样展读。
export const CheckUI=(()=>{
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

// 仅读当楼 field_use 文字。def 为试阅取样时一同保存的公开外观字段。
export const FieldUI=(()=>{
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

// 全部内容来自本次重修回执。只拆分明确格式，未识别的变化保留原文。
export const RetrainUI=(()=>{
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
    img.src=d.swap?drawingURL('root'):drawingURL('retrain')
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

// 只使用当楼体质说明，不能从人物当前状态补写旧词条。
export const PhysiqueUI=(()=>{
  function parse(data){
    const rows=Array.isArray(data?.变化)?data.变化.map(String).filter(Boolean):[]
    if(!rows.length)return null
    const [head,...effects]=rows[0].split(' · ')
    const who=rows[0].indexOf(' · ')
    if(who<1)return {plain:rows}
    const shift=effects.shift().match(/^(.+?) → (.+)$/)
    if(!shift)return {plain:rows}
    const [,before,desc]=shift
    const rank=desc.match(/（(凡体|灵体|道体|仙体)）$/)
    const name=rank?desc.slice(0,-rank[0].length):desc
    const grade=rank?.[1]||name.match(/(凡体|灵体|道体|仙体)$/)?.[1]
    const stats=[],notes=[]
    for(const effect of effects){
      const m=effect.match(/^(.+?)([+−-]\d+(?:\.\d+)?%?)$/)
      if(m)stats.push([m[1],m[2]])
      else notes.push(effect)
    }
    return {actor:head,before,name,grade,stats,notes:notes.concat(rows.slice(1))}
  }
  function el(tag,cls,text){
    const node=document.createElement(tag)
    node.className=cls
    if(text!=null)node.textContent=text
    return node
  }
  const box=cls=>el('div',cls)
  function painting(){
    const art=box('painting')
    art.setAttribute('aria-hidden','true')
    const img=el('img','landscape')
    img.alt=''
    img.src=drawingURL('lotus')
    img.width=1536
    img.height=1024
    art.append(img,box('aura'))
    for(let i=0;i<32;i++){
      const lotusDust=el('i','lotusDust')
      lotusDust.style.cssText='--left:'+(14+i*47%70)+'%;--end:'+(i*53%120-60)+'px;--delay:'+(i%11)*.1+'s;--duration:'+(1.8+i%6*.3)+'s;--angle:'+(i*97%360)+'deg'
      art.append(lotusDust)
    }
    return art
  }
  function render(data){
    const d=parse(data)
    if(!d)return null
    const page=el('section','physique')
    if(d.plain){
      page.append(el('h2','legacy',data.标题||'体质变更'),el('p','oldText',d.plain.join('\n')))
      return page
    }
    page.dataset.grade=d.grade||''
    const hero=box('vision')
    const copy=box('inscription')
    copy.append(el('div','person',d.actor))
    const title=el('h2','newBody',d.name)
    if(d.name.length>6)title.classList.add('longName')
    copy.append(title)
    const origin=box('origin')
    origin.append(el('span','former','原体质'),el('span','previous',d.before))
    copy.append(origin)
    const ribbon=box('ribbon')
    ribbon.append(el('span','', '体质变更'))
    hero.append(painting(),ribbon,copy)
    page.append(hero)
    const strip=box('traits')
    if(d.grade)strip.append(el('span','grade',d.grade))
    if(d.stats.length){
      const list=el('dl','bonuses')
      list.style.setProperty('--count',d.stats.length)
      for(const [key,value] of d.stats){
        const pair=box('bonus')
        pair.append(el('dt','',key),el('dd','',value))
        list.append(pair)
      }
      strip.append(list)
    }else if(d.grade==='凡体'&&!d.notes.length)strip.append(el('span','empty','无常驻加成'))
    if(strip.childElementCount)page.append(strip)
    for(const text of d.notes)page.append(el('p','extra',text))
    return page
  }
  return {parse,render}
})()

// 现场与书册共用 study；只认当楼明确写出的掌握结果。
export const StudyUI=(()=>{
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
    img.src=drawingURL('book')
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

// learning 也用于抄录，先看标题。师生身份据当次回执确定。
export const TrainingUI=(()=>{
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

// learning 同时承载研习，按标题区分。旧楼不读取当前库存或余额。
export const ScribeUI=(()=>{
  function parse(data){
    const title=data?.标题?.match(/^(抄录|默写|拓印) · (.+)$/)
    if(!title||!Array.isArray(data.变化)||!data.变化.length)return null
    const d={mode:title[1],name:title[2],time:data.经过时间,notes:[]}
    for(const text of data.变化.map(String)){
      const count=text.match(/^完成 (\d+) \/ (\d+) 册，现有 (\d+) 册$/)
      const fee=text.match(/^完整度 (\d+)%，灵石 [−-](\d+)，余额 (\d+)$/)
      if(count){
        const [,done,plan,owned]=count
        Object.assign(d,{done,plan,owned,stopped:+done<+plan})
      }else if(fee){
        const [,integrity,spent,balance]=fee
        Object.assign(d,{integrity,spent,balance})
      }else d.notes.push(text)
    }
    return d
  }
  const el=(tag,cls,text)=>{
    const n=document.createElement(tag)
    n.className=cls
    if(text!=null)n.textContent=text
    return n
  }
  function render({panel,book}){
    const d=parse(panel.data)
    if(!d)return null
    const card=el('section','study slip play scribe')
    card.dataset.mode=d.mode
    const head=el('div','slipHead')
    const icon=el('span','illustration')
    icon.innerHTML=RemakeIcons.icon(book??{名称:d.name},{kind:'典籍',name:d.name,size:50})
    const title=el('div','bookName')
    title.append(el('h2','',d.name))
    const meta=el('div','metadata')
    if(d.time)meta.append(el('span','','耗时 '+d.time))
    if(d.integrity)meta.append(el('span',+d.integrity<100?'warning':'','完整度 '+d.integrity+'%'))
    if(meta.childElementCount)title.append(meta)
    head.append(icon,title,el('span','stamp',d.mode))
    card.append(head)
    if(d.done!=null){
      const line=el('div','tally')
      const copies=el('span','copies','成书 ')
      copies.append(el('b',d.stopped?'warning':'',d.done),el('span','',' / '+d.plan+' 册'))
      line.append(copies,el('span','','现有 '+d.owned+' 册'))
      head.append(line)
    }
    if(d.stopped||d.notes.length){
      const notes=el('div','marginNote')
      if(d.stopped)notes.append(el('span','warning',d.mode+'中断'))
      for(const note of d.notes)notes.append(el('span','',note))
      card.append(notes)
    }
    if(d.spent!=null){
      const cost=el('div','cost')
      const payment=el('span','payment')
      payment.innerHTML=RemakeIcons.icon({名称:'灵石'},{kind:'灵石',size:21})
      payment.append(d.spent==='0'?'未扣灵石':'灵石 −'+d.spent)
      cost.append(payment,el('span','balance','余额 '+d.balance))
      card.append(cost)
    }
    return card
  }
  return {parse,render}
})()

export const RepairUI=(()=>{
  function add(parent,tag,cls,text){
    const el=document.createElement(tag)
    el.className=cls
    if(text!=null)el.textContent=text
    parent.append(el)
    return el
  }
  function mark(el){
    const hammer='<path d="M-2 -11h4v32l-2 2-2-2zM-13-16h5l2 1h12l2-1h5v10H8L6-7H-6l-2 1h-5z" fill="currentColor" stroke="#1c2526" stroke-width="1.2"/><path d="M-8-15v8m16-8v8M-2 12l4 2m-4 1 4 2" stroke="#6b4832"/>'
    el.innerHTML='<svg aria-hidden="true" viewBox="-29 -29 58 58" fill="none"><path stroke="currentColor" d="M-10-26H10L26-10V10L10 26H-10L-26 10V-10Z"/><circle r="23" stroke="currentColor" opacity=".45"/><g transform="rotate(44)">'+hammer+'</g><g transform="rotate(-44)">'+hammer+'</g><path fill="#fff0ae" d="M0-21l1 5 3 1-3 1-1 5-1-5-3-1 3-1z"/></svg>'
  }
  function row(parent,line,meta){
    const eq=/^「(.+)」完整度 (\d{1,2}) → 100$/.exec(line)
    const unit=/^「(.+)」(第?\d+具)结构已修复$/.exec(line)
    if(!eq&&!unit)return add(parent,'div','repairText',line)
    const name=(eq||unit)[1],r=add(parent,'div','repairRow')
    const icon=add(r,'span','toolPic')
    icon.innerHTML=RemakeIcons.icon(meta?.def??{名称:name},{kind:eq?'装备':'傀儡',name,size:46})
    const title=add(r,'div','toolName',name)
    if(meta?.slot||unit)add(title,'small','',unit?unit[2]:meta.slot)
    if(unit){
      add(r,'span','mended','结构已修复')
      return
    }
    const bar=add(r,'span','seam')
    bar.setAttribute('aria-hidden','true')
    bar.style.setProperty('--start',eq[2]+'%')
    add(add(bar,'span','alloy'),'i','spark')
    const value=add(r,'span','condition')
    add(value,'span','sr','完整度 ')
    add(value,'span','',eq[2]+'%')
    add(value,'span','arrow',' → ')
    add(value,'strong','','100%')
  }
  function render({panel,details}){
    const [summary,...lines]=panel.data.变化
    const card=document.createElement('section')
    card.className='forge'
    card.setAttribute('aria-label','快捷维修')
    const m=/^修复(.+)，扣除 (\d+) 灵石，余 (\d+)$/.exec(summary)
    if(!m){
      card.classList.add('intact')
      mark(add(card,'span','cross'))
      add(card,'div','',[summary,...lines].join('　'))
      return card
    }
    const compact=lines.length===1
    if(compact)card.classList.add('compact')
    const head=add(card,'div','forgeHead')
    mark(add(head,'span','cross'))
    add(head,'h2','','修缮完成')
    if(!compact)add(head,'span','count',m[1])
    let list=card
    lines.forEach((line,i)=>{
      if(i===4){
        list=add(card,'details','extra')
        add(list,'summary','','其余 '+(lines.length-i)+' 项')
      }
      const meta=details?.[i]
      row(list,line,meta?.line===line?meta:null)
    })
    const fee=add(card,'div','fee')
    add(fee,'span','coin').innerHTML=RemakeIcons.icon({名称:'灵石'},{kind:'灵石',size:21})
    add(fee,'span','','灵石 −'+m[2])
    add(fee,'span','balance','结余 '+m[3])
    return card
  }
  return {render}
})()

export const MarrowUI=(()=>{
  function parse(lines){
    const pill=/^(.+) × 1，剩余 (\d+) 枚$/.exec(lines[0])
    const stat=/^(根骨|悟性|气感|机敏|神魂) (\d+) → (\d+)（\+(\d+)）$/.exec(lines[1])
    const dose=/^药力 (\d+) · 洗髓上限 (\d+) · 本境机会已用$/.exec(lines[2])
    if(!pill||!stat||!dose)return null
    const [before,after,gain,power,cap]=[...stat.slice(2),...dose.slice(1)].map(Number)
    if(!(before+gain===after&&gain>0&&gain===Math.min(power,cap-before)&&cap<=100))return null
    return {name:pill[1],stock:pill[2],dim:stat[1],before,after,gain,power,cap}
  }
  function add(node,tag,cls,text){
    const el=document.createElement(tag)
    el.className=cls
    if(text!=null)el.textContent=text
    node.append(el)
    return el
  }
  function jade(parent,dim){
    const disc=add(parent,'div','jadeDisk')
    const repeat=(n,path)=>Array.from({length:n},(_,i)=>'<g transform="rotate('+360*i/n+')">'+path+'</g>').join('')
    disc.innerHTML='<svg viewBox="-105 -105 210 210" aria-hidden="true" fill="none" stroke="currentColor" stroke-width=".8">'+
      '<circle r="92" opacity=".48"/><circle r="87" stroke-dasharray="1 4"/>'+
      repeat(5,'<path fill="#61d7bd28" d="M0-99C-5-76-51-67 0-30C51-67 5-76 0-99Z"/><path d="M0-86Q-23-56 0-40Q23-56 0-86ZM0-80V-54" opacity=".68"/><circle cy="-75" r="2" fill="#fff6ca"/><path transform="rotate(36)" d="M0-88C-5-65-28-61 0-39C28-61 5-65 0-88ZM0-80V-57" fill="#183e3c66"/>')+
      repeat(10,'<path d="M0-49L3-44L0-39L-3-44Z" fill="currentColor"/><path d="M0-98V-87M-4-92H4"/>')+
      '<circle r="41" fill="#103f3e"/><circle r="37" opacity=".6"/><circle r="33" stroke-dasharray="1 3" opacity=".4"/></svg>'
    add(disc,'span','dimension',dim)
  }
  function render({panel,pill}){
    const card=document.createElement('section')
    card.className='marrow'
    const {标题,变化=[]}=panel.data
    card.setAttribute('aria-label',标题)
    const x=parse(变化)
    if(!x){
      card.classList.add('fragment')
      add(card,'h2','',标题)
      for(const line of 变化)add(card,'p','',line)
      return card
    }
    const head=add(card,'div','dose')
    add(head,'span','bottle').innerHTML=RemakeIcons.icon(pill?.名称===x.name?pill:{类型:'消耗品',形式:'丹药',名称:x.name},{size:42})
    add(head,'h2','',x.name)
    add(head,'span','stock','服用 1 枚　余 '+x.stock+' 枚')
    const art=add(card,'div','medallion')
    jade(art,x.dim)
    const body=add(card,'div','efficacy')
    const numbers=add(body,'div','values')
    add(numbers,'span','prior',x.before)
    add(numbers,'span','direction','→')
    add(numbers,'strong','current',x.after)
    add(numbers,'span','gain','+'+x.gain)
    const scale=add(body,'div','beads')
    scale.setAttribute('aria-hidden','true')
    for(let i=0;i<x.cap;i++){
      const dot=add(scale,'i',i<x.before?'filled':i<x.after?'lit':'')
      if(i>=x.before&&i<x.after)dot.style.setProperty('--delay',(.16+(i-x.before)*.13)+'s')
    }
    const note=add(body,'div','potency')
    add(note,'span','','药力 '+x.power)
    add(note,'span','', (x.after===x.cap?'已达':'')+'洗髓上限 '+x.cap)
    if(x.power>x.gain)add(body,'div','reason','触及上限，实得 '+x.gain+' 点')
    const foot=add(card,'div','spent')
    add(foot,'span','','本境洗髓机会已用')
    add(foot,'small','','五维共用一次')
    if(变化.length>3){
      const toggle=add(card,'button','context','服后状态')
      const more=add(card,'div','state')
      more.hidden=true
      toggle.setAttribute('aria-expanded','false')
      toggle.onclick=()=>{
        more.hidden=!more.hidden
        toggle.setAttribute('aria-expanded',String(!more.hidden))
      }
      for(const line of 变化.slice(3))add(more,'p','',line)
    }
    return card
  }
  return {parse,render}
})()

export const CheckCSS=String.raw`main,.mast{max-width:960px}
main{margin-top:clamp(12px,3vh,32px)}
nav{gap:0 1.2em}
article{padding:clamp(16px,3vw,32px) 0}
article>p{padding:0 5%;line-height:2;text-indent:2em;text-wrap:pretty}
footer{display:flex;justify-content:space-between;color:var(--soft);margin-top:10px;font-size:16px}
#raw{margin-left:auto;color:var(--gold)}
#receipt{white-space:pre-wrap;overflow-wrap:anywhere;font:16px/1.75 var(--kai);background:var(--veil);padding:1em}
.judgment{
  --mark:var(--seal);--jade:#16675e;--sheet:#fcf8ee;--wash:#d9bc801f;
  color:var(--ink);margin:24px 0;overflow-wrap:anywhere;line-height:1.5;
  background:linear-gradient(110deg,var(--wash),transparent 33% 78%,var(--wash)),var(--sheet);
  border-block:1px solid var(--line);position:relative;
  box-shadow:0 7px 16px #6345260b,inset 0 3px var(--sheet),inset 0 4px var(--line),inset 0 -3px var(--sheet),inset 0 -4px var(--line)
}
.judgment[data-grade=大成功]{--mark:#925c0b;--wash:#eeb43f26}
.judgment[data-grade=失败],.judgment[data-grade=判定]{--mark:#506579}
.judgment[data-grade=大失败]{--mark:#684062;--wash:#7a57741a}
[data-theme=night] .judgment{--sheet:#1c2b40;--jade:#8cdeca;--wash:#dfb37e10}
[data-theme=night] [data-grade=大成功]{--mark:#ffcf77;--wash:#efbb551e}
[data-theme=night] :is([data-grade=失败],[data-grade=判定]){--mark:#afc3d7}
[data-theme=night] [data-grade=大失败]{--mark:#ebb6e0}
.verdict{display:grid;align-items:center;grid-template-columns:auto 1fr auto auto;gap:18px;padding:22px 5%;cursor:pointer;list-style:none;background:radial-gradient(ellipse 135px 75% at 8% 50%,color-mix(in srgb,var(--mark) 9%,transparent),transparent)}
.verdict::-webkit-details-marker{display:none}
.verdict:hover .action strong,.verdict:hover .chevron{color:var(--mark)}
.verdict:focus-visible{outline-offset:-6px}
.imprint{
  width:74px;height:60px;display:grid;place-items:center;position:relative;
  font:26px/1 var(--flow);letter-spacing:.06em;color:var(--mark);
  transform:rotate(-8deg);filter:url(#print);animation:land .5s ease-out both
}
.imprint::before,.imprint::after{content:"";position:absolute;inset:0;border:3px solid;border-radius:7px 4px 6px 5px/4px 6px 4px 7px}
.imprint::after{inset:5px;border-width:1px;border-radius:2px}
[data-grade^=大] .imprint{font-size:20px;width:84px}
[data-grade=大成功] .imprint{background:linear-gradient(117deg,#8e5514,#c28b30 45%,#8d5518);color:#fff8de;border-radius:6px;outline:1px solid var(--mark);outline-offset:2px}
[data-grade=大成功] .imprint::before{border-width:2px}
[data-grade=大失败] .imprint::before{clip-path:polygon(0 0,74% 0,67% 20%,78% 16%,70% 42%,82% 11%,72% 14%,80% 0,100% 0,100% 100%,25% 100%,32% 78%,18% 100%,0 100%)}
[data-grade=失败] .imprint::after{border-style:dashed;opacity:.7}
.action{display:grid;gap:3px}
.action small{font-size:16px;color:var(--soft)}
.action strong{font:clamp(26px,3.8cqw,36px)/1.25 var(--flow);letter-spacing:.055em}
.hint{display:flex;gap:6px 20px;align-items:center;justify-content:flex-end;flex-wrap:wrap;max-width:43cqw}
.gain,.growth{color:var(--jade)}
.gain{border-left:1px solid var(--line);padding-left:16px}
.consequence{color:var(--mark)}
.chevron{width:10px;height:10px;border:solid var(--gold);border-width:0 1.5px 1.5px 0;transform:rotate(45deg);margin:-4px 4px 0}
[open] .chevron{transform:rotate(225deg);margin-top:5px}
.calculation{margin:0 5%;border-top:1px solid var(--line);padding:14px 0 18px;font-size:16px}
.calcHead,.measures,.growth{display:flex;justify-content:space-between;gap:4px 16px;align-items:baseline;flex-wrap:wrap}
.calcHead{color:var(--gold)}
.level,.judgment[open] .comparison{display:none}
.judgment[open] .level{display:inline;color:var(--gold)}
.hint:has(.consequence) .level{font-size:15px}
.judgment[open] .hint:has(.consequence) .level{display:none}
.calcHead+.scale{margin-top:9px}
.calcHead:empty{display:none}
.measures b,.term b{font:24px/1.3 Georgia,var(--kai);font-variant-numeric:tabular-nums}
.measures span:first-child,.gap{color:var(--mark)}
.ruler{height:24px;margin:5px 0 17px;position:relative;background:repeating-linear-gradient(90deg,var(--gold) 0 1px,transparent 1px 10%) left bottom/100% 11px no-repeat,repeating-linear-gradient(90deg,var(--line) 0 1px,transparent 1px 2%) left bottom/100% 6px no-repeat;border-bottom:1px solid var(--line)}
.ruler::before,.fill{content:"";position:absolute;inset:3px 0 auto;height:5px;background:var(--line)}
.fill{width:var(--score);background:linear-gradient(90deg,color-mix(in srgb,var(--mark) 40%,transparent),var(--mark));transform-origin:left;animation:trace .6s ease-out}
.fill::after{content:"";position:absolute;right:-5px;top:-3px;width:11px;height:11px;transform:rotate(45deg);background:var(--mark);outline:2px solid var(--sheet)}
.threshold{position:absolute;left:var(--goal);width:2px;background:var(--gold);top:-2px;bottom:0}
.threshold::after{content:"";position:absolute;bottom:0;left:-4px;border:5px solid transparent;border-bottom-color:var(--gold)}
.formula{display:flex;flex-wrap:wrap;margin-top:12px;background:linear-gradient(90deg,transparent,var(--wash),transparent);border-block:1px solid var(--line);padding:12px 0;row-gap:12px}
.term{flex:1 1 auto;display:grid;text-align:center;gap:4px;padding-inline:10px;color:var(--soft)}
.term+.term{border-left:1px solid var(--line)}
.term b{font-size:21px;color:var(--ink)}
.term.sum,.sum b{color:var(--mark)}
.growth,.annotation,.where{margin-top:12px}
.where{font-size:14px;color:var(--soft)}
@keyframes land{0%{transform:rotate(-17deg) scale(1.6);opacity:0}58%{transform:rotate(-8deg) scale(.92);opacity:1}78%{transform:rotate(-8deg) scale(1.04)}}
@keyframes trace{from{transform:scaleX(0)}}
.quiet :is(.imprint,.fill){animation:none}
@media(prefers-reduced-motion:reduce){.imprint,.fill{animation:none}}
@container (max-width:760px){nav{gap:0 4px}article>p{font-size:17px}}
@container(max-width:720px){
  .verdict{grid-template-columns:auto 1fr auto;gap:9px 15px;padding:18px 5%}
  .hint{grid-column:1/-1;max-width:none;justify-content:space-between;font-size:16px}
  .judgment[open] .hint:not(:has(.gain,.consequence,.level)){display:none}
  .chevron{grid-column:3;grid-row:1}
  .imprint{height:52px;width:65px;font-size:23px}
  [data-grade^=大] .imprint{width:76px;font-size:18px}
  .term{padding-inline:5px;font-size:15px}
}
@container(max-width:570px){
  .formula{display:block;padding:6px 0}
  .term+.term{border:0}
  .term{display:flex;justify-content:space-between;align-items:baseline;text-align:left;padding:4px 0;font-size:16px}
  .term b,.measures b{font-size:18px}
  .term.sum{border-top:1px dashed var(--line);margin-top:4px;padding-top:7px}
  .hint,.measures{gap:6px;font-size:15px}
  .gain{padding:0;border:0}
  .judgment{margin:16px 0}
  .action small{font-size:14px}
}`

export const FieldCSS=String.raw`nav{gap:0 8px}
.slip{
  --accent:#287563;--blood:#ad382c;--mana:#286797;--sheet:#fcf8ed;--bronze:#a67836;
  padding:18px 5% 15px;margin:22px 0;position:relative;isolation:isolate;
  color:var(--ink);overflow-wrap:anywhere;white-space:pre-line;
  background:linear-gradient(97deg,#b38c4021,transparent 40%,#c0924910),var(--sheet);
  border-block:1px solid var(--line);box-shadow:inset 0 4px var(--sheet),inset 0 5px var(--line),inset 0 -4px var(--sheet),inset 0 -5px var(--line),0 6px 18px #553b2812
}
[data-theme=night] .slip{--sheet:#1a2c3d;--accent:#8adbc6;--bronze:#d9ad6f;--blood:#ffa092;--mana:#90cefb}
.slip[data-tone=气血],.slip [data-key=气血]{--accent:var(--blood)}
.slip[data-tone=灵气],.slip [data-key=灵气]{--accent:var(--mana)}
.slip[data-tone=boost]{--accent:var(--gold)}
.slip[data-tone=poison]{--accent:#764183}
[data-theme=night] .slip[data-tone=poison]{--accent:#e5b1f3}
.slip::before,.slip::after{content:"";position:absolute;top:50%;width:8px;height:8px;border:1px solid var(--bronze);transform:translateY(-50%) rotate(45deg);background:var(--sheet);box-shadow:inset 0 0 0 2px var(--sheet),inset 0 0 0 5px var(--bronze)}
.slip::before{left:1.4%}
.slip::after{right:1.4%}
.leaf{display:grid;grid-template-columns:clamp(96px,15cqw,136px) 1fr auto;grid-template-areas:"art name effect" "art bars bars";align-items:center;gap:0 clamp(12px,2.6cqw,28px)}
.talisman{grid-area:art;position:relative;aspect-ratio:1;display:grid;place-items:center;color:var(--bronze)}
.talisman svg,.talisman::before{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.talisman::before{content:"";z-index:-1;inset:-28%;width:156%;height:156%;background:radial-gradient(ellipse, color-mix(in srgb,var(--accent) 19%,transparent),transparent 70%);animation:bloom 1.1s ease-out}
.talisman svg{animation:turn 1s ease-out}
.talisman img.rm-item-art{width:59%;height:auto;filter:drop-shadow(0 4px 3px #49290f36);animation:arrive .6s ease-out}
.identity{grid-area:name;display:grid;gap:3px}
.rank{font-size:15px;color:var(--gold);letter-spacing:.09em}
.source{font:clamp(26px,4.2cqw,38px)/1.25 var(--flow);letter-spacing:.06em}
.who{font-size:17px;color:var(--soft)}
.effects{grid-area:effect;display:flex;flex-wrap:wrap;justify-content:flex-end;align-items:baseline;gap:4px 22px;max-width:41cqw;color:var(--accent);text-align:right}
.gainLine{font-size:19px;color:var(--accent);white-space:nowrap}
.gainLine b{font:clamp(28px,4.1cqw,40px)/1.2 Georgia,serif}
.outcome{font:clamp(20px,3cqw,26px)/1.55 var(--kai);text-wrap:pretty}
.gauges{grid-area:bars;display:grid;gap:5px;margin-top:8px}
.resource{display:flex;align-items:center;gap:12px;font-size:16px;color:var(--accent);font-variant-numeric:tabular-nums}
.track{flex:1;min-width:32px;height:7px;background:color-mix(in srgb,var(--soft) 15%,transparent);outline:1px solid var(--line);outline-offset:2px;transform:skew(-18deg)}
.amount,.added{height:100%;display:block;position:relative}
.amount{background:linear-gradient(90deg,color-mix(in srgb,var(--accent) 70%,var(--sheet)),var(--accent))}
.added{position:absolute;right:0;top:0;transform-origin:left;background:color-mix(in srgb,var(--accent) 77%,#ffd481);border-left:1px solid var(--sheet);animation:restore .95s ease-out both}
.amount:has(.added){background:transparent}
.amount:has(.added)::before{content:"";position:absolute;inset:0;background:var(--accent);clip-path:inset(0 var(--new) 0 0)}
.payment,.warning,.remark{font-size:16px;margin-top:9px}
.payment{display:flex;justify-content:flex-end;gap:4px 24px;flex-wrap:wrap;align-items:center;color:var(--gold)}
.payment::before{content:"";height:1px;flex:1;background:linear-gradient(90deg,transparent,var(--line) 25%)}
.warning{color:var(--seal);border-left:3px solid currentColor;padding:4px 10px;background:linear-gradient(90deg,color-mix(in srgb,var(--seal) 8%,transparent),transparent)}
.remark{color:var(--soft)}
.slip .judgment{background:none;border:0;border-top:1px solid var(--line);box-shadow:none;margin:10px 0 0;white-space:normal}
.slip .verdict{padding:14px 6px 6px;background:none}
.slip .verdict:focus-visible{outline-offset:3px}
.slip[data-tone=clean] .talisman::before{animation-name:clearInk;animation-fill-mode:both}
.slip[data-tone=boost] .talisman::after{content:"";position:absolute;inset:0;border-radius:50%;background:linear-gradient(110deg,transparent 38%,#ffe697b0 49%,transparent 60%) center/300% 100%;animation:glint 1s ease-out both;pointer-events:none}
@keyframes clearInk{from{transform:scale(.55);opacity:1}to{transform:scale(1.25);opacity:.12}}
@keyframes glint{from{transform:translateX(-45%);opacity:0}50%{opacity:.9}to{transform:translateX(45%);opacity:0}}
.quiet .slip .talisman::after{display:none}
@media(prefers-reduced-motion:reduce){.slip .talisman::after{display:none}}
.slip .calculation{margin:12px 0 0;padding-bottom:4px}
.slip .action strong{font-size:25px}
.slip .judgment[data-grade] .imprint{height:49px;width:74px;font-size:18px}
@keyframes turn{from{transform:rotate(-32deg);opacity:0}}
@keyframes arrive{from{transform:translateY(-6px);opacity:0}}
@keyframes bloom{from{transform:scale(.5);opacity:0}50%{transform:scale(1.3)}}
@keyframes restore{from{transform:scaleX(0)}}
.quiet .slip *,.quiet .talisman::before{animation:none!important}
@media(prefers-reduced-motion:reduce){.slip *,.talisman::before{animation:none!important}}
@container (max-width:760px){nav{gap:0 3px}}
@container(max-width:620px){
  .leaf{grid-template-areas:"art name effect" "bars bars bars";grid-template-columns:84px 1fr auto}
  .effects{max-width:32cqw;gap:2px 10px}
  .rank{font-size:14px;letter-spacing:0}
  .who,.payment,.warning{font-size:15px}
  .gauges{margin-top:14px}
  .slip{margin:16px 0}
}
@container(max-width:460px){
  .leaf{grid-template-columns:78px 1fr;grid-template-areas:"art name" "effect effect" "bars bars"}
  .effects{max-width:none;justify-content:flex-start;text-align:left;margin-top:10px;gap:4px 16px}
  .gainLine{font-size:17px}
  .gainLine b{font-size:24px}
  .outcome{font-size:18px}
  .resource{font-size:15px;gap:9px;flex-wrap:wrap}
  .slip::before,.slip::after{display:none}
  .slip .hint{grid-column:1/-1}
  .slip .payment{gap:4px 12px}
}`

export const RetrainCSS=String.raw`main,.mast{max-width:980px}
main{margin-top:clamp(12px,3vh,30px)}
article{padding:24px 0}
article>p{padding:0 5%;text-indent:2em;line-height:1.95;text-wrap:pretty}
footer{display:flex;justify-content:space-between;margin-top:10px;color:var(--soft);font-size:16px}
#raw{margin-left:auto;color:var(--gold)}
#receipt{white-space:pre-wrap;overflow-wrap:anywhere;font:16px/1.75 var(--kai);background:var(--veil);padding:1em}
.retrain{
  --foil:#eac78a;--fire:#ffb05f;--sheet:#faf4e7;--red:#a13426;--jade:#186559;
  --metal:#81581f;--wood:#39713a;--water:#285a96;--earth:#805438;
  margin:22px 0;position:relative;overflow-wrap:anywhere;
  background:linear-gradient(105deg,#be8e3a14,transparent 40%,#9562210d),var(--sheet);
  box-shadow:0 10px 26px #14150f1c;border-block:1px solid var(--gold)
}
[data-theme=night] .retrain{
  --sheet:#192738;--red:#ffac94;--jade:#86e2c6;--metal:#ffe69b;--wood:#a6de84;--water:#9cc9ff;--earth:#e2b895
}
.exchange{--fire:#a2ffed}
.vision{isolation:isolate;position:relative;display:flex;align-items:center;justify-content:flex-end;min-height:clamp(232px,33cqw,342px);overflow:hidden;color:#ffefd4;background:radial-gradient(ellipse at 63% 56%,#331810,#0c1011 72%);border-bottom:2px solid #b98b48}
.exchange .vision{background:radial-gradient(ellipse at 65% 55%,#153530,#091112 72%)}
.vision::after{content:"";position:absolute;inset:6px;pointer-events:none;border:1px solid #dbad6659;background:linear-gradient(var(--foil) 0 0) left top/22px 1px,linear-gradient(var(--foil) 0 0) left top/1px 22px,linear-gradient(var(--foil) 0 0) right bottom/22px 1px,linear-gradient(var(--foil) 0 0) right bottom/1px 22px;background-repeat:no-repeat}
.painting{position:absolute;inset:0 auto 0 0;width:61%;mask-image:linear-gradient(90deg,#000 0 65%,transparent 100%);z-index:-1}
.landscape{display:block;width:100%;height:100%;object-fit:cover}
.inscription{width:46%;text-align:center;padding:22px 4% 22px 0;text-shadow:0 2px 6px #080505}
.person{display:flex;align-items:center;justify-content:center;gap:.8em;font-size:clamp(17px,2.3cqw,23px);color:var(--foil);letter-spacing:.16em}
.person::before,.person::after{content:"";height:6px;width:16%;background:linear-gradient(90deg,transparent,var(--foil)) center/100% 1px no-repeat,linear-gradient(45deg,transparent 24%,var(--foil) 25% 75%,transparent 76%) right/6px 6px no-repeat}
.person::after{transform:rotate(180deg)}
.headline{margin:.24em auto .46em;font:clamp(38px,6.35cqw,64px)/1.25 var(--flow);letter-spacing:.09em;padding-left:.09em;color:#ffdf9e;text-shadow:0 0 25px #ffa63468,0 2px 3px #130501}
.exchange .headline{color:#fff2c9;text-shadow:0 0 25px #9bd9b899}
.journey{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:7px}
.past,.present{display:grid;gap:2px;line-height:1.35}
.past{color:#dac8b8}
.present{color:var(--fire)}
.tier{font-size:clamp(18px,3cqw,30px)}
.pct{font:clamp(16px,2.1cqw,21px)/1.4 Georgia,serif;letter-spacing:.04em}
.turn{color:var(--foil);font-size:24px}
.record{padding:0 5%}
.facts,.stats{display:grid;grid-template-columns:1.5fr 1fr 1fr 1fr;text-align:center;align-items:center;padding:16px 0}
.fact,.stat{display:flex;justify-content:center;align-items:baseline;gap:.5em}
.fact+.fact,.stat+.stat{border-left:1px solid var(--line)}
.label{font-size:16px;color:var(--gold)}
.figure{font-size:19px}
.loss,.fatal{color:var(--red)}
.rootPair{display:flex;align-items:center;justify-content:center;gap:14px;font-size:clamp(18px,2.45cqw,24px);padding-top:14px;text-align:center}
.rootPair .turn{color:var(--gold)}
.rootName:last-child{font-weight:600}
[data-element=水]{color:var(--water)}
[data-element=木]{color:var(--wood)}
[data-element=金]{color:var(--metal)}
[data-element=火]{color:var(--red)}
[data-element=土]{color:var(--earth)}
.fatal,.gift{text-align:center;line-height:1.55;font-size:17px}
.fatal{margin-top:5px;padding:4px 0;background:linear-gradient(90deg,transparent,#a3342010,transparent)}
.gift{color:var(--jade);padding-top:6px}
.ledger{border-top:1px solid var(--line)}
.unfold{display:flex;align-items:center;justify-content:center;gap:10px;min-height:46px;cursor:pointer;list-style:none;color:var(--gold);font-size:16px;letter-spacing:.07em}
.unfold::-webkit-details-marker{display:none}
.unfold:hover{color:var(--red)}
.unfold:focus-visible{outline-offset:-2px}
.toggle{width:9px;height:9px;border:solid currentColor;border-width:0 1px 1px 0;transform:translateY(-2px) rotate(45deg)}
[open] .toggle{transform:translateY(2px) rotate(225deg)}
.stats{grid-template-columns:repeat(5,1fr);padding:12px 0;background:linear-gradient(90deg,transparent,#b3905215,transparent);border-block:1px solid var(--line);margin-bottom:8px}
.stat{gap:5px}
.arrow{color:var(--soft)}
.entry{display:grid;grid-template-columns:7em 1fr;gap:8px;font-size:17px;padding:5px 0}
.place{font-size:14px;color:var(--soft);margin-top:10px;border-top:1px solid var(--line);padding:12px 0}
.ledger[open]{padding-bottom:6px}
.legacy,.oldText{margin:15px 5%;white-space:pre-line}
.flare,.spark{position:absolute;opacity:0;pointer-events:none}
.flare{inset:0;background:radial-gradient(ellipse at 49% 46%,#fffde5 0%,var(--fire) 7%,transparent 56%);mix-blend-mode:screen}
.spark{left:49%;top:46%;width:3px;height:9px;clip-path:polygon(45% 0,100% 70%,0 100%);background:#ffebac}
.spark:nth-child(3n){width:6px;height:14px;background:var(--fire)}
.spark:nth-child(4n){width:2px;height:3px}
.play .flare{animation:rupture 1.35s ease-out}
.play .spark{animation:scatter var(--t) cubic-bezier(.13,.66,.2,1) calc(.18s + var(--delay)) both}
.play.exchange .spark{animation-direction:reverse}
.play .present{animation:descent .85s .3s both}
.play.initiate .present{animation-name:rise}
.play .headline{animation:reveal .85s ease-out both}
@keyframes rupture{0%{opacity:0;transform:scale(.25)}20%{opacity:.9}100%{opacity:0;transform:scale(1.5)}}
@keyframes scatter{0%{opacity:0;transform:translate(0,0)}16%{opacity:1}100%{opacity:0;transform:translate(var(--x),var(--y)) rotate(var(--a))}}
@keyframes descent{from{opacity:.15;transform:translateY(-20px)}70%{transform:translateY(4px)}to{opacity:1;transform:none}}
@keyframes rise{from{opacity:.15;transform:translateY(20px)}to{opacity:1;transform:none}}
@keyframes reveal{from{opacity:.2;transform:translateY(5px)}}
.quiet .retrain *{animation:none!important}
@media(prefers-reduced-motion:reduce){.retrain *{animation:none!important}}
@container (max-width:760px){article{padding:16px 0}article>p{font-size:17px}nav{gap:0 7px}}
@container(max-width:850px){
  .fact{flex-direction:column;align-items:center;gap:2px}
  .stat{display:grid;grid-template-columns:auto auto auto;gap:3px}
  .stat .label{grid-column:1/-1}
  .figure{font-size:17px}
  .inscription{width:48%;padding-right:3%}
}
@container(max-width:560px){
  .retrain{margin:15px 0}
  .vision{flex-direction:column;min-height:0}
  .painting{position:relative;width:100%;height:clamp(185px,62cqw,275px);mask-image:linear-gradient(#000 65%,transparent)}
  .inscription{width:100%;padding:0 7% 19px;margin-top:-20px}
  .person{font-size:16px}
  .headline{font-size:35px;margin:4px auto 9px}
  .journey{max-width:300px;margin:auto}
  .tier{font-size:21px}
  .rootPair{gap:6px;font-size:17px}
  .rootName{flex:1}
  .elements{display:block;font-size:15px;text-wrap:balance}
  .fatal,.gift{font-size:16px}
  .facts{grid-template-columns:1fr 1fr;gap:10px 0;padding:12px 0}
  .fact:nth-child(3){border:0}
  .stat{display:flex;flex-direction:column;align-items:center;gap:0;font-size:16px}
  .stat .arrow{transform:rotate(90deg);line-height:1}
  .entry{grid-template-columns:5em 1fr;font-size:16px}
  .label{font-size:15px}
  .place{line-height:1.7}
}`

export const PhysiqueCSS=String.raw`.physique{
  --foil:#f4cf8b;--sheet:#fff9ec;--jade:#11675e;
  position:relative;overflow-wrap:anywhere;margin:22px 0;
  background:linear-gradient(100deg,#b3843530,transparent 25%,#b3843514),var(--sheet);
  border-block:1px solid var(--gold);box-shadow:0 10px 26px #14150f1c
}
[data-theme=night] .physique{--sheet:#192839;--jade:#92ead4}
.physique .vision{min-height:clamp(220px,32cqw,324px);background:radial-gradient(ellipse at 62% 55%,#173633,#071515 68%,#090f13)}
.physique .painting{width:58%;mask-image:linear-gradient(90deg,black 0 60%,transparent 99%)}
.physique .inscription{width:48%;padding:24px 4% 24px 1%}
.physique .person{color:#e9d3a8}
.ribbon{
  position:absolute;top:6px;left:3%;padding:10px 4px 22px;writing-mode:vertical-rl;
  background:linear-gradient(90deg,#71221d,#a03427,#74231b);
  clip-path:polygon(0 0,100% 0,100% 100%,50% 91%,0 100%);
  color:#ffe9b7;font:clamp(17px,2.4cqw,24px)/1.4 var(--flow);letter-spacing:.14em
}
.ribbon span{border-block:1px solid #e3bf75b8;padding:3px 1px}
.newBody{font:clamp(32px,6.2cqw,63px)/1.25 var(--flow);letter-spacing:.05em;color:#fff0ba;margin:.3em auto .45em;text-shadow:0 0 22px #efc45663,0 2px 6px #000;text-wrap:balance}
.newBody.longName{font-size:clamp(24px,4.1cqw,42px);line-height:1.36}
.origin{display:flex;align-items:baseline;justify-content:center;gap:4px 12px;flex-wrap:wrap;font-size:clamp(17px,2.3cqw,23px);color:#d1eee5}
.former{color:#c1b697;font-size:16px}
.traits,.bonus{display:flex;align-items:center;justify-content:center}
.traits{padding:17px 5%;gap:5%;position:relative}
.grade{border:1px solid currentColor;outline:1px solid;outline-offset:2px;padding:2px 8px;color:var(--seal);font:22px/1.2 var(--flow);letter-spacing:.09em;flex:none;transform:rotate(-5deg)}
.bonuses{margin:0;display:grid;grid-template-columns:repeat(var(--count),minmax(0,1fr));flex:1}
.bonus{gap:3px 14px;flex-wrap:wrap;text-align:center}
.bonus+.bonus{border-left:1px solid var(--line)}
.bonus dt{color:var(--gold);font-size:18px}
.bonus dd{margin:0;color:var(--jade);font:24px/1.35 Georgia,var(--kai);font-variant-numeric:tabular-nums}
.empty{color:var(--soft)}
.extra{margin:0 5%;padding:12px 0;border-top:1px solid var(--line)}
.oldText{white-space:pre-line}
.physique[data-grade=凡体] .painting{filter:saturate(.22) brightness(.72)}
.physique[data-grade=凡体] .grade{color:var(--soft)}
.physique[data-grade=凡体] .newBody{color:#ede7d6;text-shadow:none}
.aura{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 42%,#fffbd9,#ffcf8088 16%,transparent 56%);opacity:0;mix-blend-mode:screen}
.physique .lotusDust{position:absolute;left:var(--left);top:75%;width:3px;height:3px;border-radius:60%;background:#fff2bd;box-shadow:0 0 5px #ffbf5f;opacity:0;pointer-events:none}
.physique .lotusDust:nth-child(5n){width:8px;height:15px;border-radius:95% 5%;background:linear-gradient(45deg,#f6c174,#fff9db);box-shadow:none}
.physique.play .aura{animation:awaken 2s ease-out}
.physique.play .lotusDust{animation:ascend var(--duration) ease-out var(--delay) both}
.physique.play[data-grade=凡体] .lotusDust{animation-direction:reverse}
.physique.play[data-grade=凡体] .aura{animation:none}
.physique.play .newBody{animation:lotusTitle 1.1s ease-out}
.physique.play .bonus{animation:lotusTrait .7s .25s ease-out both}
.physique.play .bonus:nth-child(2){animation-delay:.4s}
.physique.play .bonus:nth-child(3){animation-delay:.55s}
@keyframes awaken{0%,100%{opacity:0;transform:scale(.45)}45%{opacity:.85;transform:scale(1.28)}}
@keyframes ascend{0%{opacity:0;transform:translateY(0) rotate(var(--angle))}28%{opacity:1}100%{opacity:0;transform:translate(var(--end),-195px) rotate(calc(var(--angle) + 145deg))}}
@keyframes lotusTitle{from{opacity:.2;transform:translateY(9px)}}
@keyframes lotusTrait{from{opacity:.3;transform:translateY(4px)}}
.quiet .physique *{animation:none!important}
@media(prefers-reduced-motion:reduce){.physique *{animation:none!important}}
@container(max-width:820px){
  .bonus{flex-direction:column;gap:1px}
  .bonus dt{font-size:16px}
  .bonus dd{font-size:21px}
}
@container(max-width:560px){
  .physique{margin:15px 0}
  .physique .painting{width:100%;height:clamp(178px,61cqw,265px);mask-image:linear-gradient(black 63%,transparent)}
  .physique .inscription{width:100%;padding:0 6% 18px;margin-top:-12px}
  .newBody{margin:.17em auto .25em;font-size:clamp(30px,9cqw,38px)}
  .newBody.longName{font-size:24px}
  .traits{padding:14px 4%;gap:12px}
  .grade{font-size:17px;padding:2px 4px}
  .bonus dt{font-size:15px}
  .bonus dd{font-size:18px}
  .traits:has(.bonus:nth-child(3)) .grade{writing-mode:vertical-rl;padding:3px 0}
  .bonus{padding-inline:3px}
}
@container(max-width:560px){
  .bonuses:has(.bonus:nth-child(3)) .bonus{justify-content:flex-end}
  .bonus dt{text-wrap:balance}
}`

export const StudyCSS=String.raw`nav{gap:0 12px}
.study{
  --foil:#edcb8b;--jade:#17695b;--sheet:#fffaf0;
  position:relative;margin:20px 0;isolation:isolate;overflow-wrap:anywhere;
  background:linear-gradient(105deg,#b28b4021,transparent 35%,#ad793912),var(--sheet);
  border-block:1px solid var(--line);box-shadow:0 8px 22px #151b2817
}
[data-theme=night] .study{--sheet:#1b2a3d;--jade:#8fe6d1}
.study .vision{background:radial-gradient(ellipse at 60% 65%,#223445,#080f1c 78%);min-height:clamp(244px,34cqw,355px)}
.study .painting{width:59%;mask-image:linear-gradient(90deg,black 0 65%,transparent 100%)}
.study .inscription{width:47%;padding:26px 4% 26px 0}
.resultName{color:#ffdf9e;letter-spacing:.06em;font:clamp(33px,5.9cqw,62px)/1.22 var(--flow);margin:.28em 0;text-wrap:balance;text-shadow:0 0 26px #edb7515e,0 3px 6px #050911}
.resultName.long{font-size:clamp(26px,4cqw,42px)}
.illustration,.illustration img{display:block;flex:none}
.award{display:flex;align-items:center;justify-content:center;gap:12px;font-size:clamp(18px,2.5cqw,24px);letter-spacing:.1em;color:#fff5d5}
.award img{filter:drop-shadow(0 0 9px #ffbf5966)}
.origin{font-size:17px;color:#fff5d5;margin-top:7px}
.edition{font-size:16px;margin-top:9px;color:#e1c99e}
.glowInk,.goldDust{position:absolute;pointer-events:none;opacity:0}
.glowInk{inset:0;background:radial-gradient(ellipse at 48% 61%,#fffddb,#ffc24e99 18%,transparent 56%);mix-blend-mode:screen}
.goldDust{left:48%;top:64%;width:3px;height:3px;background:#ffefaa;box-shadow:0 0 6px 2px #ffb62f;border-radius:50%}
.goldDust:nth-child(3n){width:1px;height:11px}
.play .glowInk{animation:lightUp 1.8s ease-out}
.play .goldDust{animation:floatUp var(--t) ease-out var(--delay) both}
.play .resultName{animation:appear .9s ease-out}
.play .award{animation:appear .7s .2s both}
.practice,.partial,.slipHead,.interruption{display:flex;align-items:center}
.practice{justify-content:space-between;gap:4px 18px;flex-wrap:wrap;padding:11px 0;color:var(--jade)}
.practice::after{content:"";order:1;flex:1;min-width:16px;height:5px;background:linear-gradient(90deg,transparent,var(--line) 22% 78%,transparent) center/100% 1px no-repeat,linear-gradient(45deg,transparent 20%,var(--gold) 20% 80%,transparent 80%) center/5px 5px no-repeat}
.change{order:2;font:18px/1.5 Georgia,var(--kai)}
.skill{font-size:20px;letter-spacing:.04em}
.skill b{font:24px/1.4 Georgia,var(--kai);letter-spacing:0}
.play .skill b,.play .change{display:inline-block;animation:appear .8s .25s both}
.play .practice::after{animation:sweep 1s ease-out both;transform-origin:left}
.slip{border-left:8px solid #30465b;box-shadow:inset 3px 0 var(--sheet),inset 4px 0 var(--gold),0 6px 18px #18222e14}
.slip::before{content:"";position:absolute;left:-8px;top:16px;bottom:16px;width:12px;background:repeating-linear-gradient(0deg,#cba565 0 2px,transparent 2px 29px)}
.slipHead{gap:15px;padding:16px 5% 8px}
.bookName{flex:1;min-width:0}
.bookName h2{font-size:clamp(24px,3.8cqw,35px);letter-spacing:.035em;text-wrap:pretty}
.metadata{color:var(--gold);font-size:16px}
.stamp{color:var(--seal);font:22px/1.2 var(--flow);padding:4px 8px;outline:1px solid;outline-offset:2px;border:1px solid;transform:rotate(-6deg);flex:none}
.play .stamp{animation:mark .45s ease-out}
.stopped .stamp{color:var(--soft)}
.partial,.interruption{background:linear-gradient(90deg,#a87d3715,transparent);border-left:2px solid var(--gold);padding:6px 12px;gap:4px 1.3em;flex-wrap:wrap;font-size:16px;margin-top:5px}
.interruption{margin-bottom:14px}
.warning{color:var(--seal)}
.study .unfold{min-height:42px}
.study .entry{font-variant-numeric:tabular-nums}
.oldText{white-space:pre-line}
@keyframes mark{from{opacity:0;transform:rotate(-12deg) scale(1.4)}70%{transform:rotate(-6deg) scale(.94)}}
@keyframes appear{from{opacity:.2;transform:translateY(7px)}}
@keyframes sweep{from{transform:scaleX(0)}}
@keyframes lightUp{0%{transform:scale(.5)}36%{opacity:.9}100%{transform:scale(1.4);opacity:0}}
@keyframes floatUp{0%{opacity:0;transform:translate(0,0)}22%{opacity:1}100%{opacity:0;transform:translate(var(--x),-180px) rotate(125deg)}}
.quiet .study *,.quiet .practice::after{animation:none!important}
@media(prefers-reduced-motion:reduce){.study *,.practice::after{animation:none!important}}
@container (max-width:760px){nav{gap:0 3px}}
@container(max-width:560px){
  .study{margin:15px 0}
  .study .painting{width:100%;height:clamp(175px,62cqw,265px);mask-image:linear-gradient(black 69%,transparent)}
  .study .inscription{width:100%;padding:0 6% 17px;margin-top:-14px}
  .resultName{font-size:34px;margin:.15em 0}
  .award img{width:42px;height:42px}
  .edition,.origin{font-size:15px;margin-top:4px}
  .slipHead{gap:10px}
  .slipHead img{width:44px;height:44px}
  .stamp{font-size:17px;padding:4px 5px}
  .skill,.skill b{font-size:18px}
  .practice{gap:4px 6px;padding:9px 0}
  .change,.metadata{font-size:15px}
  .partial,.interruption{font-size:15px;padding:5px 8px;gap:3px 12px}
}
@container(max-width:380px){
  .stamp{writing-mode:vertical-rl;padding:4px 1px}
  .practice::after{display:none}
  .bookName h2{font-size:22px}
}`

export const TrainingCSS=String.raw`main{margin-top:12px}
nav{margin-bottom:8px}
#skills{display:grid;grid-template-columns:repeat(12,1fr);gap:4px;margin:0 auto 18px}
#skills button{display:grid;justify-items:center;gap:3px;padding:7px 0 3px;font-size:16px;color:var(--soft);border-bottom:2px solid transparent}
#skills button[aria-pressed=true]{color:var(--seal);border-color:currentColor;background:linear-gradient(transparent,var(--hover))}
#skills button:hover{color:var(--seal)}
#skills img,.emblem img{display:block}
footer{flex-wrap:wrap;justify-content:flex-start;align-items:center;gap:2px 16px}
footer a{color:var(--soft);text-underline-offset:4px}
.practice{
  --jade:#12685f;--sheet:#fcf7ea;--metal:#ad7d38;
  margin:18px 0;position:relative;overflow-wrap:anywhere;background:var(--sheet);
  border-block:1px solid var(--line);box-shadow:0 6px 18px #3a270c12
}
[data-theme=night] .practice{--jade:#94e3d1;--sheet:#1c2a40;--metal:#dcb577}
.instruction,.solitary{
  position:relative;isolation:isolate;display:grid;align-items:center;
  padding:18px 6%;border-bottom:1px solid var(--line);background:linear-gradient(100deg,#97621e13,transparent,#97621e13)
}
.instruction::before,.solitary::before{content:"";position:absolute;inset:0;background:center 61%/cover var(--art-cloud);opacity:.29;z-index:-1}
[data-theme=night] :is(.instruction,.solitary)::before{opacity:.13;filter:grayscale(.6)}
.instruction::after,.solitary::after{content:"";position:absolute;inset:5px;border:1px solid var(--line);pointer-events:none}
.instruction{grid-template-columns:24% minmax(0,1fr) 24%;text-align:center}
.participant,.lesson{display:grid;justify-items:center;position:relative;gap:2px}
.face{position:relative;overflow:hidden;width:clamp(76px,12cqw,112px);aspect-ratio:1;background:#263744;color:#ffebb8;border-radius:50%;box-shadow:0 0 0 2px var(--sheet),0 0 0 3px var(--metal),0 4px 12px #1a273856;display:grid;place-items:center}
.monogram{font:32px var(--flow)}
.face img{position:absolute;max-width:none;height:auto}
.name{font:clamp(20px,2.8cqw,26px)/1.2 var(--flow);margin-top:7px}
.role,.who,.time{color:var(--soft);font-size:16px}
.subject h2{font:clamp(26px,4.2cqw,40px)/1.3 var(--flow);letter-spacing:.08em}
.emblem{position:relative;z-index:1;margin:4px 0;animation:ink .6s ease-out}
.emblem img{width:clamp(60px,9cqw,82px);height:auto;box-shadow:0 0 0 4px var(--sheet),0 0 0 5px var(--line),0 0 26px #b8893859;border-radius:10px}
.flow{position:absolute;left:0;right:0;top:calc(clamp(60px,9cqw,82px) / 2 + 4px);height:1px;background:linear-gradient(90deg,var(--line),var(--metal) 12% 93%,var(--metal));color:var(--metal)}
.flow::before,.flow::after{content:"";position:absolute;top:-4px;width:9px;height:9px;transform:rotate(45deg)}
.flow::before{left:0;background:currentColor}
.flow::after{right:0;border:solid currentColor;border-width:2px 2px 0 0}
.stream{position:absolute;inset:-2px 0;height:5px;overflow:hidden}
.stream::before{content:"";position:absolute;inset:0 auto 0 0;width:25%;background:linear-gradient(90deg,transparent,#dc9e2f,#fff4ad);border-radius:100%;animation:transmit 1.6s ease-in-out 2 both}
.solitary{grid-template-columns:auto 1fr auto;gap:24px;padding-block:24px}
.solitary .time,.instruction .time{color:var(--gold)}
.record{padding-block:12px}
.gain{display:flex;align-items:baseline;flex-wrap:wrap;gap:3px 12px;color:var(--jade);justify-content:space-between}
.gain::after{content:"";height:5px;background:linear-gradient(90deg,transparent,var(--line),transparent) center/100% 1px no-repeat,linear-gradient(45deg,transparent 20%,var(--gold) 20% 80%,transparent 80%) center/5px 5px no-repeat;flex:1;align-self:center;order:1;animation:spread .9s ease-out;transform-origin:left}
.skill{font-size:19px}
.increase,.values{display:inline-block;animation:ink .7s .15s both;font:22px/1.4 Georgia,var(--kai)}
.increase{margin-left:.35em}
.values{order:2;font-size:19px}
.factors,.fraction,.interruption{display:flex;flex-wrap:wrap;justify-content:center;gap:4px 2em;font-size:16px;color:var(--gold);margin-top:7px}
.interruption{color:var(--seal);margin:0 0 9px;padding:5px;background:linear-gradient(90deg,transparent,#ae37211a,transparent)}
.ledger{margin-top:10px}
.oldText{white-space:pre-line}
@keyframes transmit{0%{transform:translateX(-100%);opacity:0}20%,75%{opacity:1}100%{transform:translateX(400%);opacity:0}}
@keyframes spread{from{transform:scaleX(0)}}
@keyframes ink{from{opacity:.2;transform:translateY(7px)}}
.quiet .practice *,.quiet .practice *::before,.quiet .practice *::after{animation:none!important}
.quiet .stream{display:none}
@media(prefers-reduced-motion:reduce){.practice *,.practice *::before,.practice *::after{animation:none!important}.stream{display:none}}
@container (max-width:760px){#skills{grid-template-columns:repeat(6,1fr);gap:0}#skills img{width:32px;height:32px}#skills button{font-size:15px}nav{gap:0 3px}footer{font-size:15px;gap:4px}}
@container(max-width:540px){
  .instruction{padding:16px 4%;grid-template-columns:28% 44% 28%}
  .face{width:clamp(52px,18cqw,74px)}
  .emblem img{width:49px}
  .flow{top:28px;left:4%;right:4%}
  .subject h2{font-size:clamp(20px,5.7cqw,26px);letter-spacing:.02em}
  .name{font-size:18px}
  .role,.time,.who{font-size:15px}
  .solitary{padding:18px 7%;gap:14px}
  .skill,.values,.increase{font-size:16px}
  .gain{gap:3px 7px}
  .gain::after{display:none}
  .factors,.fraction{font-size:15px}
}`

export const ScribeCSS=String.raw`.scribe{--accent:var(--seal);padding:14px 4.5% 11px}
.scribe[data-mode=默写]{--accent:var(--jade);border-left-color:#285c55}
.scribe[data-mode=拓印]{--accent:var(--ink);border-left-color:#46464a;background:linear-gradient(112deg,#53505220,transparent 68%),var(--sheet)}
.scribe .slipHead{display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;grid-template-areas:"art title count stamp";gap:14px;align-items:center;padding:0}
.scribe .illustration{grid-area:art}
.scribe .bookName{grid-area:title}
.scribe h2{font-size:clamp(22px,3.6cqw,32px);text-wrap:balance}
.scribe .metadata{display:flex;flex-wrap:wrap;gap:0 12px;font-size:15px}
.scribe .stamp{grid-area:stamp;writing-mode:vertical-rl;padding:5px 2px;font-size:19px;letter-spacing:.09em;color:var(--accent);justify-self:end;margin-right:3px}
.scribe .tally{grid-area:count;text-align:right;display:grid;gap:1px;color:var(--soft);font-size:15px;padding-right:10px}
.scribe .copies{color:var(--ink);font-size:17px}
.scribe b{font:23px/1.3 Georgia,serif}
.scribe b:not(.warning){color:var(--jade)}
.scribe .marginNote,.scribe .cost{display:flex;align-items:center;gap:2px 18px;flex-wrap:wrap;margin-top:8px;font-size:16px}
.scribe .marginNote{background:linear-gradient(90deg,var(--hover),transparent);padding:3px 8px;border-left:2px solid var(--line)}
.scribe .cost{color:var(--gold);justify-content:flex-end;gap:3px 15px}
.scribe .cost::before{content:"";flex:1;height:1px;background:linear-gradient(90deg,transparent,var(--line) 18%);transform-origin:left;animation:writeLine .65s ease-out}
.scribe .payment{display:inline-flex;gap:6px;align-items:center}
.scribe .balance{color:var(--soft)}
.scribe[data-mode=默写] h2{animation:writeName .65s ease-out}
@keyframes writeName{from{opacity:.25;transform:translateY(3px)}}
@keyframes writeLine{from{transform:scaleX(0)}}
.quiet .scribe .cost::before{animation:none}
@media(prefers-reduced-motion:reduce){.scribe .cost::before{animation:none}}
@container(max-width:520px){
  .scribe .slipHead{grid-template-columns:auto 1fr auto;grid-template-areas:"art title stamp" "count count count";gap:8px 10px}
  .scribe .tally{display:flex;justify-content:space-between;align-items:baseline;gap:6px;flex-wrap:wrap;padding:0}
  .scribe .cost{margin-top:5px;font-size:15px;justify-content:space-between}
  .scribe .cost::before{display:none}
  .scribe .metadata{font-size:14px;gap:0 8px}
  .scribe .stamp{font-size:17px}
  .scribe .copies{font-size:16px}
  .scribe .copies b{font-size:19px}
}`

export const RepairCSS=String.raw`main,.mast{max-width:850px}
nav{justify-content:space-evenly;gap:0}
#panel{margin:19px auto}
.forge{
  --brass:#edc686;--dim:#b5c9c9;--wire:#d8ac6747;--steel:#22363c;
  position:relative;isolation:isolate;color:#faf1dd;font:18px/1.45 var(--kai);
  margin:auto;width:min(100%,780px);padding:10px clamp(17px,4cqi,34px);
  background:radial-gradient(ellipse at top left,#5979784d,transparent 58%),
    repeating-linear-gradient(118deg,#ffffff03 0 1px,transparent 1px 4px),
    linear-gradient(115deg,var(--steel),#14242c 67%,#203337);
  border:2px solid #374040;box-shadow:inset 0 0 0 1px #ac8458,inset 0 0 18px #030809aa,0 6px 16px #101d2936;
  overflow-wrap:anywhere;font-variant-numeric:tabular-nums
}
[data-theme=night] .forge{--steel:#16262b;--brass:#f2cc91;box-shadow:inset 0 0 0 1px #af895c,inset 0 0 18px #0009,0 6px 18px #050b1666}
.forge::before,.forge::after{content:"";position:absolute;pointer-events:none;z-index:-1}
.forge::before{
  inset:6px;border:1px solid #bc945564;
  background:var(--stud) left top,var(--stud) right top,var(--stud) left bottom,var(--stud) right bottom;
  --stud:radial-gradient(circle at 43% 37%,#ffde93,#9d6839 38%,#3d2c20 52%,#0a1921 64%,transparent 70%);
  background-size:9px 9px;background-repeat:no-repeat
}
.forge::after{inset:4px 9px auto auto;width:55%;height:57px;opacity:.19;background:radial-gradient(circle at 50% 100%,transparent 0 6px,#e3bb75 6px 7px,transparent 7px 11px,#e3bb75 11px 12px,transparent 12px 16px,#e3bb75 16px 17px,transparent 17px) 0 0/36px 18px;transform:rotate(180deg);mask-image:linear-gradient(90deg,#000,transparent)}
.forgeHead,.fee,.intact,.toolName,.condition{display:flex;align-items:center}
.forgeHead{gap:12px;padding:5px 0 10px;border-bottom:1px solid var(--wire)}
.cross{position:relative;display:block;color:var(--brass);width:42px;flex:none;filter:drop-shadow(0 2px 2px #0008)}
.cross svg,.forge img{display:block;width:100%;height:auto}
.forge h2{font:normal 26px/1.3 var(--flow);letter-spacing:.08em;color:#ffda97;text-shadow:0 2px 4px #000}
.count{margin-left:auto;color:#f6ddb5;font-size:16px;text-align:right}
.repairRow{display:grid;grid-template-columns:46px minmax(0,1fr) minmax(70px,32%) auto;align-items:center;gap:14px;padding:11px 0}
.repairRow+.repairRow,.extra,.fee{border-top:1px solid #a5babc30}
.toolName{flex-wrap:wrap;gap:2px 10px;font-size:20px}
.toolName small,.balance,.condition{font-size:16px;color:var(--dim)}
.toolPic{filter:drop-shadow(0 2px 2px #0006)}
.seam{position:relative;height:9px;border:1px solid #071620;background:linear-gradient(transparent,#11212788),linear-gradient(to right,#8eb3bb var(--start),#0c181f var(--start));box-shadow:0 1px #84979a62}
.alloy{position:absolute;inset:0 0 0 var(--start);background:linear-gradient(#f8dc93,#dda151 55%,#af6e2c);box-shadow:0 0 7px #eea53052;transform-origin:left}
.alloy::before{content:"";position:absolute;left:0;top:50%;width:7px;height:7px;transform:translate(-50%,-50%) rotate(45deg);background:#ffebbd;border:1px solid #855125}
.condition{min-width:114px;justify-content:flex-end;white-space:nowrap}
.arrow{margin:0 7px;color:#d7b07b}
.condition strong,.mended,.fee{font-weight:400;color:var(--brass);font-size:18px}
.mended{grid-column:3/-1;display:flex;align-items:center;gap:15px;justify-content:flex-end}
.mended::before{content:"";flex:1;height:7px;opacity:.7;background:linear-gradient(90deg,transparent,#d5ac6b) left center/calc(100% - 6px) 1px no-repeat,linear-gradient(45deg,transparent 26%,#d5ac6b 27% 73%,transparent 74%) right center/7px 7px no-repeat}
.extra .repairRow{content-visibility:auto;contain-intrinsic-size:auto 69px}
.extra summary{touch-action:manipulation;cursor:pointer;color:var(--brass);text-align:center;padding:9px;font-size:16px}
.extra summary:hover{color:white;background:#f6cc8210}
.extra summary:focus-visible{outline:2px solid var(--brass);outline-offset:-2px}
.fee{justify-content:flex-end;gap:7px;padding:9px 0 4px;border-color:var(--wire)}
.balance{margin-left:12px}
.coin{width:21px}
.compact{display:grid;grid-template-columns:1fr auto;align-items:center}
.compact .fee,.compact .forgeHead{border:0;padding:4px 0}
.compact .repairRow{grid-area:2/1/3/-1;border-top:1px solid var(--wire);padding-bottom:6px}
.compact .cross,.intact .cross{width:32px}
.compact h2{font-size:22px}
.intact{padding-block:16px;gap:14px;justify-content:center}
.sr{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
@container(max-width:550px){
  .repairRow{grid-template-columns:42px 1fr auto;gap:7px 10px}
  .toolName{font-size:18px;gap:1px 5px}
  .toolPic{grid-row:1/3}
  .condition{grid-area:1/3}
  .seam{grid-area:2/2/3/4}
  .mended{grid-area:1/3/3/4;font-size:16px}
  .mended::before{display:none}
  .forgeHead{gap:6px}
  .cross{width:32px}
  .forge h2{font-size:21px;letter-spacing:0}
  .count,.balance,.toolName small{font-size:14px}
  .compact{display:block}
  .compact .fee{border-top:1px solid var(--wire)}
  .fee{font-size:16px}
}
@container(max-width:370px){
  .forgeHead{flex-wrap:wrap}
  .count{font-size:14px}
  .repairRow{grid-template-columns:42px 1fr}
  .condition,.mended{grid-area:2/2;justify-content:flex-start}
  .seam{grid-area:3/1/4/3}
  .toolName small{margin-left:auto}
}
@media(prefers-reduced-motion:no-preference){
  body:not(.quiet) .alloy{animation:joinMetal 1.05s cubic-bezier(.25,.6,.35,1) .12s both}
  body:not(.quiet) .spark{position:absolute;right:0;top:-3px;width:3px;height:13px;background:#fff9db;box-shadow:0 0 11px 4px #ffa639,5px -8px 2px -1px #ffe599,-8px -6px 1px -1px #ffce66,9px 5px 1px -1px #ffe08c;animation:quench 1.2s both}
  body:not(.quiet) .forge:not(.intact) .cross::after{content:"";position:absolute;inset:0;background:radial-gradient(#ffeba9a6,transparent 72%);opacity:0;animation:temper .55s .94s}
}
@keyframes joinMetal{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes quench{0%,100%{opacity:0}25%,76%{opacity:1}}
@keyframes temper{50%{opacity:1;transform:scale(1.35)}}`

export const MarrowCSS=String.raw`main,.mast{max-width:840px}
nav{justify-content:space-evenly;gap:0}
#panel{margin:20px auto}
.marrow{
  --silk:#eef6ef;--pine:#115d55;--ochre:#8b5017;--faint:#3f6460;--edge:#678b795c;
  display:grid;grid-template-columns:32% 1fr auto;align-items:center;position:relative;
  background:linear-gradient(110deg,#70ac992e,transparent 58%,#ddbf7d1a),var(--silk);
  border-block:1px solid #ac905c;box-shadow:0 6px 22px #10281c20;
  font:17px/1.5 var(--kai);color:var(--pine);overflow-wrap:anywhere;font-variant-numeric:tabular-nums
}
[data-theme=night] .marrow{--pine:#b4f2d9;--ochre:#ffda93;--silk:#14292f;--faint:#bfd3ce;--edge:#95c8bb55}
.dose,.values,.spent,.potency{display:flex;align-items:center}
.dose,.efficacy{grid-column:2/4;margin-inline:clamp(18px,4cqi,38px)}
.dose{gap:10px;padding:13px 0 10px;border-bottom:1px solid var(--edge)}
.dose h2{font:normal 21px/1.36 var(--kai);color:var(--ink);text-wrap:pretty}
.bottle{width:42px;flex:none}
.bottle img{display:block;width:100%;height:auto}
.stock{margin-left:auto;color:var(--faint);font-size:16px;flex:none}
.medallion{
  grid-column:1;grid-row:1/4;position:relative;isolation:isolate;display:grid;place-items:center;align-self:stretch;
  background:radial-gradient(ellipse,#32776a 0%,#0b4846 54%,#092d33 100%);overflow:hidden;border-right:2px solid #bd9959
}
.medallion::before,.medallion::after{content:"";position:absolute;pointer-events:none;z-index:-1}
.medallion::before{inset:0;background:var(--art-cloud) center bottom/cover;mix-blend-mode:luminosity;opacity:.26}
.medallion::after{inset:6px;border:1px solid #ebcf8669;background:radial-gradient(ellipse,#13363477 18%,transparent 64%),linear-gradient(132deg,transparent 28%,#b1efc61c 42%,transparent 55%)}
.jadeDisk{width:min(100%,245px);position:relative;display:grid;place-items:center;color:#f5d994;filter:drop-shadow(0 2px 3px #06191785)}
.jadeDisk svg{width:100%;display:block}
.dimension{position:absolute;color:#fff4c9;font:normal clamp(20px,3.7cqi,31px)/1.1 var(--flow);text-shadow:0 0 10px #ffd77377}
.efficacy{padding:10px 0 12px}
.values{gap:clamp(12px,3cqi,24px);font:normal 34px/1.15 Georgia,serif}
.prior{color:var(--faint)}
.direction{font:24px var(--kai);color:var(--ochre)}
.current{font-size:46px;font-weight:400}
.gain{color:var(--ochre);font-size:28px;margin-left:auto}
.beads{display:flex;align-items:center;justify-content:space-between;position:relative;margin:14px 6px 11px;isolation:isolate}
.beads::before{content:"";position:absolute;width:100%;height:1px;background:var(--edge);z-index:-1}
.beads i{width:clamp(6px,1.36cqi,11px);aspect-ratio:1;transform:rotate(45deg);background:var(--silk);border:1px solid var(--faint)}
.beads .filled{background:linear-gradient(140deg,#8fc9b6,#236b63 68%);border-color:#437970}
.beads .lit{background:linear-gradient(140deg,#fffabb,#dc912d);border-color:#aa6a1a;box-shadow:0 0 6px 1px #efa52c8c;transform:rotate(45deg) scale(1.28)}
.potency{justify-content:space-between;color:var(--faint);font-size:16px}
.reason{font-size:16px;color:var(--ochre);margin-top:5px}
.spent{grid-column:2;gap:6px 14px;flex-wrap:wrap;margin-left:clamp(18px,4cqi,38px);padding-block:11px;align-self:stretch;border-top:1px solid var(--edge)}
.spent small{color:var(--faint);font-size:15px}
.context{align-self:stretch;grid-column:3;margin-right:clamp(18px,4cqi,38px);border-top:1px solid var(--edge);color:var(--ochre);font-size:16px;padding:10px 0 10px 5px;text-align:right}
.context::after{content:"﹀";display:inline-block;margin-left:4px;vertical-align:middle}
.context[aria-expanded=true]::after{transform:rotate(180deg)}
.context:focus-visible{outline-offset:-3px}
.state{grid-column:1/-1;padding:10px 14px;border-top:1px solid var(--edge);color:var(--faint);text-align:center;text-wrap:balance}
.fragment{display:block;padding:16px 24px}
.fragment h2{font-size:21px;margin-bottom:6px}
@container(max-width:560px){
  .marrow{grid-template-columns:32% 1fr auto}
  .dose{grid-column:1/-1;margin:0 14px;padding:10px 0}
  .dose h2{font-size:19px}
  .medallion{grid-row:2;border:0;background:transparent;overflow:visible}
  .medallion::before,.medallion::after{display:none}
  .jadeDisk{width:min(92%,144px);border-radius:50%;background:#18504b;box-shadow:inset 0 0 0 2px #cba769;transform:translateX(6px)}
  .dimension{font-size:min(4.4cqi,21px)}
  .efficacy{margin:0 14px 0 20px}
  .values{font-size:26px;gap:10px}
  .current{font-size:36px}
  .gain{font-size:23px}
  .spent{grid-column:1/3;margin-left:14px}
  .context{margin-right:14px}
  .stock,.potency,.reason,.state{font-size:15px}
}
@container(max-width:420px){
  .dose{display:grid;grid-template-columns:38px 1fr;gap:0 10px}
  .bottle{grid-row:1/3;width:38px}
  .stock{margin:0}
  .reason,.potency{font-size:14px}
  .values{font-size:22px;gap:7px}
  .current{font-size:30px}
  .direction,.gain{font-size:19px}
  .dimension{font-size:max(14px,4.4cqi)}
  .spent{display:block;font-size:16px}
  .spent small{display:block;font-size:14px}
  .context{font-size:15px}
  .beads{margin:11px 3px}
  .beads i{width:5px}
}
@media(prefers-reduced-motion:no-preference){
  body:not(.quiet) .jadeDisk svg{animation:marrowBloom 1.1s ease-out}
  body:not(.quiet) .beads .lit{animation:pulseBead .6s var(--delay) both}
  body:not(.quiet) .gain{animation:gainPoint .6s .38s both}
}
@keyframes marrowBloom{from{transform:rotate(-18deg) scale(.87);opacity:.38}}
@keyframes pulseBead{0%{transform:rotate(45deg) scale(.5);opacity:.3}55%{transform:rotate(45deg) scale(1.75)}}
@keyframes gainPoint{from{opacity:0;transform:translateY(6px)}}`

export const TransformCSS=String.raw`.paper{--mist:#f9f6ee;--mount:#edf1f3;--thread:#be8e4f;--rock:#5b7181;--blush:#a53527;--red:#9d3629}
.paper[data-theme=night]{--mist:#242c39;--mount:#19283b;--thread:#d8ad6d;--rock:#93a4b3;--blush:#f4ae89}
.mast{max-width:1120px}
.mast small{font:17px var(--kai);color:var(--soft);border-left:1px solid var(--line);padding-left:16px;margin-left:20px}
main{max-width:940px;margin-top:clamp(16px,4vh,38px)}
article{padding:1px 0}
p.story{font:19px/1.9 var(--song);margin:25px 6%;text-indent:2em}
.scroll{position:relative;display:grid;align-items:center;grid-template-columns:1fr 1fr 1fr 1fr 1fr;isolation:isolate;background:linear-gradient(97deg,var(--mist),var(--mount));border-block:1px solid var(--line);padding:9px 3%;min-height:142px}
.scroll:before{content:"";position:absolute;inset:0;z-index:-1;background:center 93% / 100% auto no-repeat var(--art-cloud);opacity:.58;mask-image:linear-gradient(90deg,black,transparent 35% 65%,black)}
[data-theme=night] .scroll:before{opacity:.24;mix-blend-mode:luminosity}
.scroll svg{display:block;width:100%;overflow:visible}
.scroll .origin{display:block;width:min(100%,132px);justify-self:center}
.scroll .origin img{display:block;width:80%;height:auto;margin:auto}
.scroll .left,.scroll .right{position:relative;text-align:center;min-width:0}
.scroll h2{font-size:clamp(30px,4.45cqi,44px);letter-spacing:.06em;overflow-wrap:anywhere}
.scroll .long h2{font-size:clamp(21px,4cqi,38px);letter-spacing:.02em}

.scroll .left h2{color:var(--soft)}
.scroll .right h2{color:var(--ink)}
.scroll .under{font:17px/1.5 var(--kai);color:var(--soft);margin-top:5px}
.scroll .right .under{color:var(--blush)}

.lace{position:relative;display:flex;align-items:center;justify-content:center}
.lace .wave{position:absolute;left:-7%;width:114%;z-index:-1;pointer-events:none;top:50%;transform:translateY(-50%)}
.seal{display:inline-block;white-space:nowrap;color:#fff4d8;background:var(--red);font:17px/1.1 var(--kai);letter-spacing:.13em;outline:1px solid #f4d5ac;outline-offset:-3px;padding:7px 5px 4px;writing-mode:vertical-rl;transform:rotate(-3deg);border:1px solid #922d23;border-radius:2px}
.caption{text-align:center;letter-spacing:.08em;font:16px/1.45 var(--kai);color:var(--gold);position:absolute;left:0;right:0;bottom:12px}
.caption:before,.caption:after{content:"";display:inline-block;height:1px;background:var(--line);vertical-align:middle;width:26px;margin-inline:10px}
.meet{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px 13px;padding:13px 4%}
.meet:before,.meet:after{content:"";flex:1;height:1px;background:linear-gradient(to right,transparent,var(--line))}
.meet:after{transform:scaleX(-1)}
.meet strong{font:26px/1.3 var(--flow);letter-spacing:.04em;overflow-wrap:anywhere}
.meet span{font:17px var(--kai);color:var(--gold)}
.meet small{font:16px var(--kai);color:var(--soft)}
.scroll .spark{background:var(--thread);width:4px;height:4px;position:absolute;opacity:0;left:0;top:50%;transform:rotate(45deg);box-shadow:0 0 5px #fec870}
@media(prefers-reduced-motion:no-preference){
 .play .spark{animation:sparks 1.38s var(--t) cubic-bezier(.35,0,.32,1) both}
 .play .origin{animation:flight 2.5s ease-out both;transform-origin:56% 50%}
 .play .person,.play .right{animation:appear 1.2s .83s both}
 .play .seal{animation:imprint .6s .56s both}
}
@keyframes flight{0%{opacity:.4;transform:translate(-5px,5px)}27%{opacity:1;transform:translate(3px,-5px)}100%{opacity:1;transform:none}}
@keyframes sparks{0%{opacity:0;left:-122%;top:var(--high)}16%,75%{opacity:1}45%{top:calc(50% + var(--bend))}100%{opacity:0;left:220%;top:var(--low)}}
@keyframes appear{0%{opacity:.12;transform:translateY(4px);filter:blur(6px)}100%{opacity:1;transform:none;filter:none}}
@keyframes imprint{0%{opacity:0;transform:rotate(-12deg) scale(1.3)}72%{opacity:1;transform:rotate(-3deg) scale(.97)}100%{opacity:1;transform:rotate(-3deg)}}
.tools45{border-top:1px solid var(--line);display:flex;gap:10px 20px;align-items:center;flex-wrap:wrap;margin:24px auto 0;padding-top:12px;font:16px/1.6 var(--kai);color:var(--soft)}
#replay{margin-left:auto;color:var(--gold)}
button:disabled{opacity:.52}
#source{color:var(--soft);font:16px/1.7 var(--kai);margin:14px auto 0;overflow-wrap:anywhere}
#source{margin-top:6px}#source summary{cursor:pointer;color:var(--gold);padding-block:8px}
#source p{padding-left:1em}
#source summary:focus-visible{outline:2px solid var(--seal)}
@container(max-width:850px){
 .scroll{padding:12px 2% 35px;min-height:142px;grid-template-columns:1.1fr 1fr .72fr 1fr 1.1fr}
 .scroll .under{font-size:16px}.caption{bottom:10px}
}
@container(max-width:575px){
 p.story{font-size:17px;margin-block:18px}
 .scroll{grid-template-columns:1fr .45fr 1fr;padding:7px 4% 38px;gap:0}
 .scroll .origin,.scroll svg.person{width:min(100%,104px);justify-self:center}
 .scroll .right,.scroll .person{grid-column:3}.scroll .person{grid-row:1}
 .scroll .left{grid-row:2;grid-column:1}.lace{grid-column:2;grid-row:1/3}
 .scroll .right{grid-row:2}.scroll h2{font-size:26px}

 .scroll .long h2{font-size:clamp(20px,7.15cqi,26px)}
 .scroll .under{white-space:nowrap;font-size:14px;margin-top:1px}
 .scroll .left,.scroll .right{align-self:start}
 .caption{font-size:14px;letter-spacing:.04em}
 .meet{gap:7px;font-size:16px}.meet strong{font-size:22px}
 .caption:before,.caption:after{width:14px;margin-inline:4px}
 .scroll:before{background-size:auto 100%;opacity:.33}
}
@container (max-width:660px){
 .mast small{display:none}.prefs button{padding-inline:5px}h1{font-size:27px}
 nav{font-size:clamp(15px,4.2vw,16px);gap:2px;justify-content:space-evenly}nav button{padding-inline:3px}
 .tools45{gap:4px 12px}
 #replay{margin-left:0}
 .tools45 p{flex:1 1 180px}
}`

export const ProgressCSS=String.raw`.cv-results {
  --cv-jade:#116d5b;--cv-red:#aa392d;--cv-ochre:#885b22;
  --cv-old:linear-gradient(#3d5269,#647d93 64%,#51677d);
  --cv-new:linear-gradient(#267e6c,#53b69b 62%,#1c8069);
  --cv-line:#98744173;--cv-track:#5365791a;--cv-cap:#fff9da;
  container-type:inline-size;font:18px/1.4 var(--kai);font-variant-numeric:tabular-nums;
  color:var(--ink);overflow-wrap:anywhere
}
[data-theme=night] .cv-results{
  --cv-jade:#8de3c7;--cv-red:#ffad99;--cv-ochre:#f6cd88;
  --cv-line:#e9c88873;--cv-track:#060f1f80;
  --cv-old:linear-gradient(#6583a0,#9cb2cc 62%,#607c97);
  --cv-new:linear-gradient(#3ead9a,#8bdcbe 62%,#33a98c)
}
.cv-row{--cv-color:var(--cv-jade);--cv-fill:var(--cv-new);padding:0 0 3px}
.cv-row+.cv-row{margin-top:19px}
.cv-down{--cv-color:var(--cv-red);--cv-fill:repeating-linear-gradient(120deg,#cb6f54 0 5px,#de8e71 5px 8px)}
.cv-zero,.cv-plain{--cv-color:var(--soft)}
.cv-rise{--cv-color:var(--cv-ochre);--cv-fill:linear-gradient(#ac7323,#e3b75e 62%,#c18d34)}
.cv-line,.cv-route,.cv-person,.cv-stage,.cv-diff{display:flex;align-items:baseline;flex-wrap:wrap}
.cv-line{gap:5px 20px}
.cv-route{gap:3px .55em;flex:1 1 auto}
.cv-person{gap:0 .48em}
.cv-person strong{font:25px/1.1 var(--flow);letter-spacing:.04em}
.cv-role{color:var(--soft);font-size:.9em}
.cv-stage{gap:.45em;color:var(--soft)}
.cv-stage .cv-percent{font:500 18px/1.2 "Times New Roman",serif}
.cv-realm{font-size:20px;letter-spacing:.035em}
.cv-arrow{font:20px/1 var(--kai);color:var(--gold)}
.cv-same{margin-right:.32em}
.cv-last{color:var(--ink)}
.cv-last .cv-percent{font-size:26px;font-weight:600;line-height:1.1}
.cv-rise .cv-last{color:var(--cv-color)}
.cv-diff{gap:4px 16px;color:var(--cv-color);margin-left:auto;justify-content:flex-end}
.cv-sign{white-space:nowrap}
.cv-sign strong{font:600 23px/1 "Times New Roman",serif}
.cv-unit{font-size:16px}
.cv-break{color:var(--cv-ochre);letter-spacing:.06em;font:23px/1.15 var(--flow)}
.cv-break::before,.cv-break::after{content:"";display:inline-block;vertical-align:middle;background:currentColor;width:5px;height:5px;transform:rotate(45deg);margin:0 9px 4px}
.cv-break::after{margin-right:1px}
.cv-note{font-size:16px;color:var(--soft);margin-top:9px}
.cv-track{
  background-color:var(--cv-track);box-shadow:0 0 0 2px var(--veil),0 0 0 3px var(--cv-line);
  position:relative;height:9px;margin:12px 5px 3px;border-radius:1px
}
.cv-track::after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 calc(10% - 1px),var(--veil) calc(10% - 1px) 10%);opacity:.85}
.cv-base,.cv-change{position:absolute;top:0;bottom:0;left:0;background:var(--cv-old)}
.cv-change{background:var(--cv-fill)}
.cv-tip{
  position:absolute;top:50%;height:10px;width:10px;transform:translate(-50%,-50%) rotate(45deg);
  z-index:1;background:var(--cv-cap);border:2px solid var(--cv-color);
  box-shadow:0 0 0 1.5px var(--cv-cap),0 0 0 2.5px var(--cv-line)
}
.cv-playing .cv-tip::before{content:"";position:absolute;inset:-4px;border-radius:50%;box-shadow:0 0 7px 3px var(--cv-color);animation:cv-halo .86s ease-out infinite}
.cv-lit{color:var(--cv-ochre);text-shadow:0 0 9px #deac5888}
.cv-lit .cv-realm{box-shadow:0 1px var(--cv-ochre)}
@keyframes cv-halo{from{opacity:1;transform:scale(.55)}to{opacity:0;transform:scale(1.8)}}
@media(prefers-reduced-motion:reduce){.cv-playing .cv-tip::before{animation:none}}
@container (max-width:620px){
  .cv-line{gap:6px 12px}
  .cv-person strong{font-size:22px}
  .cv-realm{font-size:17px}
  .cv-stage .cv-percent{font-size:16px}
  .cv-last .cv-percent{font-size:22px}
  .cv-sign strong{font-size:19px}
  .cv-unit,.cv-role,.cv-note{font-size:14px}
  .cv-break{font-size:20px}
  .cv-route{gap:2px .35em}
  .cv-route .cv-realm{white-space:nowrap}
  .cv-route .cv-percent{white-space:nowrap}
  .cv-track{margin-top:11px;height:7px}
}
@container (max-width:490px){
  .cv-person{align-self:center}
  .cv-route{flex-basis:100%;order:2}
  .cv-line:not(:has(.cv-person)) .cv-route{order:0;flex-basis:auto}
  .cv-stage{gap:0 .25em}
  .cv-diff{gap:4px 9px}
  .cv-arrow{font-size:16px}
  .cv-row+.cv-row{margin-top:16px}
}`

export const BannerCSS=String.raw`.paper {
  --paper:#f4f5f8;--veil:#fafbfcef;--ink:#242d40;--soft:#52607a;--seal:#a9302b;--gold:#886333;
  --line:#80603552;--edge:#54658232;--hover:#a8723111;--field:#fff9;
  --kai:KaiTi,"楷体","Kaiti SC",STKaiti,FangSong,serif;
  --flow:STXingkai,"华文行楷",var(--kai);
  --song:"Songti SC",SimSun,"宋体",serif;
  color-scheme:light
}
.paper[data-theme=night] {
  --paper:#151f32;--veil:#1b293ef5;--ink:#f0ede8;--soft:#bdc9dc;--seal:#ffab92;--gold:#e4c697;
  --line:#ceae785c;--edge:#a7badc44;--hover:#ead39916;--field:#24334bd9;color-scheme:dark
}
*{box-sizing:border-box}
[hidden]{display:none!important}
body,h1,h2,h3,p{margin:0}
body{background:var(--paper);color:var(--ink);font:18px/1.6 var(--kai);min-height:100vh;padding:0 max(16px,env(safe-area-inset-right)) max(32px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left))}
body::before{content:"";position:fixed;inset:0;z-index:-1;background:center bottom/cover no-repeat var(--art-cloud);opacity:.19}
[data-theme=night] body::before{filter:grayscale(.4);opacity:.09}
button,select,input{font:inherit;color:inherit;max-width:100%;min-width:0;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
button,select{cursor:pointer}
button{background:none;border:none;padding:.25em .55em;min-height:42px}
button:disabled{cursor:default}
button:hover:not(:disabled),select:hover{background-color:var(--hover);color:var(--seal)}
button:active{opacity:.75}
button[aria-pressed=true]{color:var(--seal)}
:focus-visible{outline:2px solid var(--seal);outline-offset:3px}
.skip{position:fixed;top:10px;clip-path:inset(100%);background:var(--paper);padding:8px;color:var(--ink);z-index:10}
.skip:focus{clip-path:none}
.skip:not(:focus){pointer-events:none}
.mast,.prefs,nav,.heading,.when,.choices,.tools{display:flex;align-items:center}
.mast{max-width:1150px;margin:auto;justify-content:space-between;padding:calc(18px + env(safe-area-inset-top)) 0 16px;gap:.25em;flex-wrap:wrap;border-bottom:1px solid var(--line)}
h1,h2,h3{font-weight:400;line-height:1.25;text-wrap:balance;font-family:var(--flow)}
h1{font-size:34px}
h1 span{display:inline-block;font:15px/1 var(--kai);padding:4px 3px;margin-left:.55em;color:var(--seal);border:1px solid currentColor;vertical-align:middle;transform:rotate(-4deg)}
.prefs{font-size:16px;gap:.6em}
.prefs button+button{border-left:1px solid var(--line);padding-left:1em}
main{max-width:960px;margin:clamp(16px,5vh,54px) auto 0}
nav{justify-content:center;gap:clamp(.15em,2vw,1.6em);flex-wrap:wrap;margin-bottom:18px}
nav button{border-bottom:2px solid transparent}
nav button[aria-pressed=true]{border-color:var(--seal)}
article{background:var(--veil);box-shadow:0 16px 52px #20304b12;container-type:inline-size}
#banner{--page-start:clamp(52px,6cqw,60px);position:relative;isolation:isolate;display:flex;align-items:center;min-height:clamp(172px,23cqw,218px);border-block:1px solid var(--line);background:var(--paper);overflow:hidden}
#land,#banner::before,#banner::after,#air{position:absolute;inset:0;pointer-events:none;width:100%;height:100%}
#banner::before{content:"";z-index:-4;background:linear-gradient(118deg,var(--paper) 24%,var(--season) 75%,var(--tint))}
#land{left:auto;width:73%;z-index:-3;overflow:clip;mask-image:linear-gradient(90deg,transparent,black 58%);filter:var(--lighting)}
/* 边缘以同幅画铺底，近景按原画宽度收束。 */
#land::before,#land::after{content:"";position:absolute;right:0;top:0;height:100%;background:var(--landscape,none) 50% 46%/cover no-repeat}
#land::before{inset:-12px;height:auto;filter:blur(8px)}
#land::after{width:min(100%,max(62%,var(--art-width,100%)));mask-image:linear-gradient(90deg,transparent,#0004 12%,#000e 34%,black 46%)}
#banner::after{content:"";z-index:-2;background:linear-gradient(95deg,var(--paper) 7%,color-mix(in srgb,var(--paper) 95%,transparent) 30%,color-mix(in srgb,var(--paper) 75%,transparent) var(--wash-end,44%),transparent 68%),linear-gradient(171deg,var(--tint),transparent 65%,var(--season));opacity:.96}
#air{z-index:-1;mask-image:linear-gradient(90deg,transparent 26%,black 71%)}
.heading{gap:clamp(12px,2.1cqw,24px);margin:24px 4%;width:58%}
.dial{width:clamp(68px,10.4cqw,104px);flex:none;position:relative}
.dial::after{content:attr(data-season);position:absolute;bottom:-4px;left:50%;transform:translateX(-50%) rotate(-3deg);font:16px/1 var(--kai);padding:3px;color:#fff6db;background:#a63124;border:1px solid #fff5dc;border-radius:2px 3px 1px;box-shadow:inset 0 0 0 1px #8f2e20,inset 0 0 0 1.7px #e9b799,0 1px 2px #47201633}
.compact .dial::after{display:none}
.dial svg{display:block;width:100%}
/* 画册四格共用一个圆形裁口。季节只换画，时辰只动日月。 */
.almanac{transform:translate(5.5px,5.5px)}
.dial[data-season="夏"] .almanac{transform:translate(-83.5px,5.5px)}
.dial[data-season="秋"] .almanac{transform:translate(5.5px,-83.5px)}
.dial[data-season="冬"] .almanac{transform:translate(-83.5px,-83.5px)}
.sky-wash{opacity:.38}
.dial[data-night] .almanac{filter:brightness(.62) saturate(.8)}
.dial[data-night] .sky-wash{opacity:1}
#orb{transform:translate(var(--x),var(--y));transition:transform 850ms cubic-bezier(.22,.78,.23,1)}
#sun{fill:#c54929;stroke:#fff1be;stroke-width:.65}#moon{fill:#fff7d5}
.glow{animation:light 5s ease-in-out infinite alternate}
.wisps{animation:mist 12s ease-in-out infinite alternate}
.mote{--dx:32px;--dy:55px;--spin:220deg;animation:drift 7s linear infinite;opacity:0}
.mote:nth-child(1){--a:24px;--b:29px;animation-delay:-3.6s}
.mote:nth-child(2){--a:40px;--b:36px;animation-delay:-6.7s;animation-duration:9s}
.mote:nth-child(3){--a:17px;--b:34px;animation-delay:-1.5s;animation-duration:10s}
.mote:nth-child(4){--a:47px;--b:28px;animation-delay:-5.5s;animation-duration:8s}
.mote:nth-child(5){--a:31px;--b:26px;animation-delay:-2.3s;animation-duration:6s}
.dial[data-season="夏"] .mote{--dy:-24px;--b:81px;--dx:19px}
.dial[data-season="冬"] .mote{--dy:70px;--dx:18px;--b:13px}
@keyframes light{from{opacity:.56}to{opacity:1}}
@keyframes mist{from{opacity:.26;transform:translateX(-9px)}to{opacity:.78;transform:translateX(8px)}}
@keyframes drift{
  0%{opacity:0;transform:translate(var(--a),var(--b)) rotate(0)}
  18%,74%{opacity:.94}
  50%{transform:translate(calc(var(--a) + var(--dx)*.67),calc(var(--b) + var(--dy)*.5)) rotate(115deg)}
  100%{opacity:0;transform:translate(calc(var(--a) + var(--dx)),calc(var(--b) + var(--dy))) rotate(var(--spin))}
}
.still #orb{transition:none}
.still :is(.glow,.mote,.wisps){animation-play-state:paused}
.place{min-width:0;overflow-wrap:anywhere;text-shadow:0 0 8px var(--paper),0 0 4px var(--paper)}
#region{color:var(--soft);font-size:16px}
#where{font-size:clamp(28px,4.4cqw,44px);margin:7px 0 10px;letter-spacing:.045em}
.when{font-size:17px;gap:1px .6em;flex-wrap:wrap}
#hour{color:var(--seal);font-weight:500;font-size:1.1em}
#weather{color:var(--ink)}
/* 两签共用左侧卷面。签面随选中态伸出，点击区域保持不动。 */
#pages:not([hidden]) + .heading{margin-left:var(--page-start)}
#pages{position:absolute;left:0;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;gap:6px;font:17px/1 var(--kai);color:var(--gold)}
#pages button{--fold:6px;position:relative;isolation:isolate;display:grid;place-items:center;writing-mode:vertical-rl;letter-spacing:.12em;text-indent:.12em;min-width:42px;min-height:63px;padding:0 var(--fold) 0 0;background:none;transition:padding .2s,color .2s}
#pages button::before,#pages button::after{content:"";position:absolute;inset:0 var(--fold) 0 0;z-index:-1;border:1px solid var(--line);border-left:none;border-radius:0 5px 5px 0;transition:right .2s}
#pages button::before{background:linear-gradient(100deg,color-mix(in srgb,var(--gold) 10%,var(--paper)),var(--paper));border-color:color-mix(in srgb,var(--gold) 70%,var(--paper));box-shadow:0 2px 5px #30211912}
#pages button::after{inset:3px calc(var(--fold) + 3px) 3px 0;border-radius:0 3px 3px 0}
#pages button[aria-selected=true]{--fold:2px;color:#fff2ce}
#pages button[aria-selected=true]::before{background:linear-gradient(105deg,#8e281f,#b63a2e);border-color:#822219;box-shadow:0 2px 6px #52120930}
#pages button[aria-selected=true]::after{border-color:#edd1a4d9}
#pages button:focus-visible{outline-offset:-1px}
#banner.compact{min-height:0;flex-wrap:wrap;gap:8px;padding:10px 3%;justify-content:space-between}
.compact .heading{margin:0;flex:1;min-width:0;width:auto;gap:12px}
.compact .place{display:flex;flex-wrap:wrap;align-items:center;gap:2px 18px}
.compact #where{font-size:24px;margin:0}
.compact .dial{width:44px}
.compact #region,.compact #land{display:none}
.compact #air{opacity:.56}
/* 时地栏继续撑住原高，地志只占用卷内的左侧空间。 */
#banner.reading{--wash-end:59%}
.reading .heading{visibility:hidden}
#gazetteer{--title-space:36px;position:absolute;inset:12px auto 12px var(--page-start);width:55%;display:flex;flex-direction:column;justify-content:center;text-shadow:0 0 8px var(--paper),0 0 4px var(--paper)}
#nodeName{flex:0 0 var(--title-space);font-size:24px;color:var(--gold)}
#intro{max-height:round(down,100% - var(--title-space),1lh);overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--gold) transparent;padding-right:10px;font-size:16px;line-height:1.58;text-align:justify;overflow-wrap:anywhere}
#story{font:19px/2 var(--song);padding:26px 5% 32px;text-indent:2em;overflow-wrap:anywhere}
.controls{margin:clamp(24px,5vh,50px) auto 0;max-width:852px}
#lab{display:flex;align-items:center;gap:16px;font:21px/1.4 var(--kai);color:var(--gold)}
#lab::after{content:"";flex:1;border-top:1px solid var(--line)}
.tools{margin:18px 0 15px;display:grid;grid-template-columns:1fr 1fr 1.6fr;gap:16px}
label,.choices>span{font-size:16px;color:var(--soft)}
label{display:flex;align-items:center;gap:10px;white-space:nowrap}
select,input{border:none;border-bottom:1px solid var(--line);color:var(--ink);padding:5px 8px;min-height:42px;border-radius:0;background:var(--field);width:100%;font-size:17px}
select,option{background:var(--paper);color:var(--ink)}
input::placeholder{color:var(--soft)}
.choices{gap:10px}.choices>span{flex:none}
.choices>div{display:flex;flex-wrap:wrap;flex:1}
.choices button{font-size:17px;flex:1 0 auto}
.choices button[aria-pressed=true]{background:var(--hover);box-shadow:inset 0 -1px var(--seal)}
#explain{font-size:15px;color:var(--soft);margin-top:16px;line-height:1.7;overflow-wrap:anywhere}
@container (max-width:735px){
  .heading{width:72%;margin:20px 4% 38px;gap:12px}
  #pages:not([hidden]) + .heading{width:calc(78% - var(--page-start))}
  #banner::after{background:linear-gradient(90deg,var(--paper) 5%,color-mix(in srgb,var(--paper) 80%,transparent) var(--wash-end,52%),transparent)}
  #banner.reading{--wash-end:72%}
  .when{font-size:16px}
  #gazetteer{width:66%}
  .compact .place{display:block}
}
@container (max-width:505px){
  #banner:not(.compact){align-items:flex-end;min-height:255px}
  #banner:not(.compact)::after{background:linear-gradient(0deg,var(--paper) 25%,color-mix(in srgb,var(--paper) 86%,transparent) 45%,transparent 75%)}
  #land{width:100%;height:158px;mask-image:linear-gradient(180deg,black 56%,transparent)}
  #land::after{width:100%;mask-image:none}
  #air{mask-image:linear-gradient(black 30%,transparent 73%)}
  .heading{width:92%;margin:110px 4% 18px;gap:10px;align-items:flex-start}
  #banner{--page-start:4%}
  #pages{left:4%;top:56px;transform:none;flex-direction:row}
  #pages button{writing-mode:horizontal-tb;min-height:42px;min-width:64px;padding:0}
  #pages button::before{inset:2px 0;border-left:1px solid color-mix(in srgb,var(--gold) 70%,var(--paper));border-radius:3px}
  #pages button::after{inset:5px 3px;border-left:1px solid var(--line);border-radius:2px}
  #pages:not([hidden]) + .heading{width:92%}
  #gazetteer{--title-space:31px;inset:108px 4% 12px;width:auto}
  #nodeName{font-size:21px}
  #region{font-size:14px}
  .dial{width:52px}
  #where{margin:3px 0}
  .compact .heading{flex-basis:75%;gap:6px}
  .compact #where{font-size:21px}
  .compact .dial{width:36px}
  .compact .when{font-size:14px}
  #story{font-size:17px;padding:19px 6%}
}
@container (max-width:760px){
  .tools{grid-template-columns:1fr 1fr;gap:10px}
  label:last-child{grid-column:1/-1}
  #hours{display:grid;grid-template-columns:repeat(6,1fr)}
  #hours button{white-space:nowrap;padding-inline:1px}
  #phrases{display:grid;grid-template-columns:repeat(4,1fr) minmax(3.5em,1fr)}
  #phrases button{white-space:nowrap;padding-inline:2px}
  .choices{align-items:baseline}
  nav{gap:0;justify-content:space-evenly;margin-bottom:12px}
  nav button{font-size:16px;padding-inline:6px}
  .mast{padding-block:12px}
  h1{font-size:27px}
  .prefs{font-size:15px;gap:0}
  .prefs button+button{padding-left:8px}
}
@container (max-width:430px){
  .tools{grid-template-columns:1fr}
  .tools label{display:grid;grid-template-columns:4.5em minmax(0,1fr)}
  .choices button{padding-inline:6px}
  #hours button{font-size:15px}
  .dial::after{font-size:13px;padding:2px}
}
@media (pointer:fine){html{overscroll-behavior:none}}
@media (prefers-reduced-motion:reduce){#orb,#pages button,#pages button::before,#pages button::after{transition:none}.glow,.mote,.wisps{animation:none}}`

export const QuestCSS=String.raw`/* 试阅控件在纸外，正文与标记在纸内。 */
.paper{
  --silk:#fcf7eb;--shade:#f3e6c8;--bright:#fffefa;--accent:#986024;--shadow:#6139081a;
  --grain:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='145' height='145'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.56 .85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.12'/%3E%3C/svg%3E");
  --gain:#1a6f61;--loss:#ab3623
}
[data-theme=night]{
  --silk:#1b2b3d;--shade:#273e51;--bright:#2b3a50;--accent:#e9be80;--shadow:#08112240;
  --gain:#8be0cf;--loss:#ffab92
}
article{container-name:reading}
.engraving{position:absolute;pointer-events:none}
.glyph{width:1.15em;height:1.15em;fill:none;stroke:currentColor;stroke-width:1.55;stroke-linecap:round;stroke-linejoin:round;flex:none}
main{max-width:1060px;margin-top:clamp(14px,3vh,28px)}
#situations{display:flex;gap:0 7px;justify-content:space-evenly;margin-bottom:6px}
#situations button{padding-inline:.4em;white-space:nowrap;font-size:clamp(15px,1.75vw,18px)}
.stagebar,.previewTools,#steps,#steps button,#again,.caption{display:flex;align-items:center}
.stagebar{justify-content:space-between;min-height:46px;margin:6px 0 12px;gap:.3em 1em;flex-wrap:wrap;color:var(--soft);font-size:16px}
.previewTools{gap:8px;margin-left:auto}
.previewTools button{color:var(--gold);font-size:15px}
#again{gap:6px}
#sequence{display:inline-flex;align-items:center;gap:.5em}
#sequence::before{content:"";border-left:9px solid;border-block:6px solid transparent}
#sequence[aria-pressed=true]{color:var(--seal)}
#sequence[aria-pressed=true]::before{width:9px;height:10px;box-sizing:border-box;border:none;border-inline:3px solid}
#sequence[aria-pressed=true]::after{content:"";position:absolute;inset:auto 0 1px;border-bottom:1px solid var(--line)}
#sequence{position:relative}
#steps button{gap:.55em;padding-inline:5px}
#steps button::before{content:"";box-sizing:border-box;width:9px;height:9px;transform:rotate(45deg);border:1px solid var(--gold)}
#steps button.done::before{background:var(--gold)}
#steps button[aria-pressed=true]::before{border-color:var(--seal);background:var(--seal);outline:1px solid var(--seal);outline-offset:2px}
#steps button:not(:last-child)::after{content:"";width:clamp(20px,4.3vw,46px);height:1px;background:var(--line);margin-left:.5em}
#steps button.done::after{background:var(--gold)}
.stagebar:has(#steps:empty):has(#again[hidden]){display:none}
#prose>p{font:18px/1.95 var(--song);padding:20px 5%;text-indent:2em;text-wrap:pretty;overflow-wrap:anywhere}
#prose>p+p{padding-top:0}
.caption{gap:15px;justify-content:space-between;color:var(--soft);font-size:15px;margin:18px auto 0;width:96%}
#raw{color:var(--gold);flex:none}
:is(#raw,.readMore,.detailsLink,.allGoods)::after{content:"";display:inline-block;width:6px;height:6px;border:solid currentColor;border-width:1px 1px 0 0;transform:rotate(45deg);margin:0 3px .09em .45em}
#book .gain{color:var(--gain)}
#book .loss{color:var(--loss)}
#book #effects[hidden]{display:none}
#book #ending #notices{list-style:none}
#notices .stamp{animation:strike .48s .15s both}
#report{animation:pageIn .35s both}

/* 装裱。木轴与契书同宽，纸面在轴后展开。 */
.deed{
  position:relative;isolation:isolate;--roller:12px;--fine:#be9356;--hue:var(--seal);--axis:37%;
  margin-block:5px;overflow-wrap:anywhere;font:17px/1.6 var(--kai);font-variant-numeric:tabular-nums
}
.scrollPaper{
  position:relative;isolation:isolate;display:grid;grid-template-columns:var(--axis) minmax(0,1fr);
  border-block:1px solid var(--fine);background:var(--grain),linear-gradient(105deg,var(--shade),transparent 41%,transparent 84%,var(--shade)),var(--silk);
  box-shadow:0 9px 18px -12px #51361980,inset 0 7px 15px -8px var(--shadow),inset 0 -7px 15px -8px var(--shadow)
}
.scrollPaper::after{
  content:"";position:absolute;inset:5px 14px;pointer-events:none;border:1px solid #bc8e466b;z-index:1;
  background:
   linear-gradient(var(--fine) 0 0) left top/26px 2px,linear-gradient(var(--fine) 0 0) left top/2px 26px,
   linear-gradient(var(--fine) 0 0) right top/26px 2px,linear-gradient(var(--fine) 0 0) right top/2px 26px,
   linear-gradient(var(--fine) 0 0) right bottom/26px 2px,linear-gradient(var(--fine) 0 0) right bottom/2px 26px,
   linear-gradient(var(--fine) 0 0) left bottom/26px 2px,linear-gradient(var(--fine) 0 0) left bottom/2px 26px;
  background-repeat:no-repeat
}
.deed:not(.brief)::before,.deed:not(.brief)::after{
  content:"";position:absolute;top:-5px;bottom:-5px;z-index:2;width:var(--roller);border-radius:3px;
  box-shadow:1px 3px 4px #32200e36,inset .5px 0 0 #572c1e,inset -.5px 0 0 #733b1a;
  background:linear-gradient(90deg,#220f0459,transparent 18%,#ffd28877 34%,transparent 65%,#230f0b69),
   linear-gradient(#51281b 1%,#c29043 1.5%,#f9db83 2%,#a96930 3%,#502a1d 3.3% 5.8%,#bd793b 6%,#ffdd91 6.7%,#794019 7%,transparent 7% 93%,#794019 93%,#ffdd91 93.3%,#bd793b 94%,#502a1d 94.2% 96.7%,#a96930 97%,#f9db83 98%,#c29043 98.5%,#51281b 99%),
   repeating-linear-gradient(0deg,#edce8f11 0 2px,transparent 2px 4px),#995a31;pointer-events:none
}
.deed:not(.brief)::before{left:0}
.deed:not(.brief)::after{right:0}
.illust{container-type:size;position:relative;min-height:100%;margin-right:-19%;overflow:hidden;isolation:isolate;mask-image:linear-gradient(90deg,#000 58%,#000d 68%,#0006 78%,transparent 96%)}
.painting,.breeze,.illust::after,.breeze::before{position:absolute;inset:0;pointer-events:none}
.painting{background:center/cover no-repeat var(--art-contract)}
.illust::after{content:"";background:linear-gradient(0deg,#36312229,transparent 12%,transparent 89%,#35321618)}
[data-theme=night] .painting{filter:brightness(.68) saturate(.9)}
.tag{position:absolute;top:0;left:4%;width:37px;padding:0 3px 6px;z-index:2;text-align:center;filter:drop-shadow(1px 2px 2px #14080060);background:linear-gradient(90deg,#672119,#ac3b27 45%,#84251c);clip-path:polygon(0 0,100% 0,100% 90%,50% 100%,0 90%);transform-origin:top center}
.tag span{display:block;color:#fff3cc;font:23px/1.18 var(--flow);border-inline:1px solid #ebbb72;letter-spacing:.08em;padding:14px 3px 7px}
.pendant{display:block;width:9px;height:9px;margin:0 auto 9px;border:1px solid #eabe73;transform:rotate(45deg);box-shadow:inset 0 0 0 2px #872515;background:#f5d691}
.writing{margin-left:6px;padding:24px clamp(34px,4.7cqw,51px) 24px 0;align-self:center;min-width:0;z-index:1}
.deedTitle,.issuer,.record,.record .label,.subject,.bountyTitle,.prizes,.object,.readMore,.footerLine,.bundle,.single{display:flex;align-items:center}
.deedTitle{justify-content:space-between;gap:12px;position:relative}
.subject{flex:1;flex-direction:column;align-items:flex-start;gap:4px;min-width:0}
.issuer{color:var(--accent);gap:8px;font-size:17px;letter-spacing:.09em}
.issuer .peak{width:30px;height:30px;stroke-width:1}
.issuer img{width:40px;height:40px;border-radius:50%;object-fit:cover;box-shadow:0 0 0 1px var(--silk),0 0 0 2px var(--fine)}
.subject h2{font:clamp(31px,4.2cqw,45px)/1.27 var(--flow);letter-spacing:.07em;overflow-wrap:anywhere}
.subject h2.longTitle{font-size:clamp(21px,2.75cqw,29px);letter-spacing:.025em}
.questSeal{
  position:relative;display:grid;place-items:center;flex:none;isolation:isolate;margin:5px 4px 0 0;
  width:clamp(79px,9.1cqw,96px);aspect-ratio:1.35;transform:rotate(-10deg);color:var(--hue);filter:url(#carved);
  border:3px solid;border-radius:8% 12% 6% 10%;opacity:.94;box-shadow:inset 0 0 0 2px var(--silk),inset 0 0 0 3.5px currentColor
}
.questSeal span{position:relative;font:clamp(21px,2.55cqw,28px)/1 var(--flow);transform:scale(.94,1.18);white-space:nowrap}
.questSeal::before,.questSeal::after{content:"";height:4px;width:40%;position:absolute;background:linear-gradient(currentColor,currentColor) center/100% 1px no-repeat,linear-gradient(45deg,transparent 25%,currentColor 25% 75%,transparent 75%) center/5px 5px no-repeat}
.questSeal::before{top:15%}
.questSeal::after{bottom:15%}
.clauses{position:relative;margin-top:12px}
.clauses::before{content:"";display:block;height:7px;margin-bottom:9px;background:linear-gradient(90deg,var(--fine),var(--line) 74%,transparent) left center/100% 1px no-repeat,linear-gradient(45deg,transparent 22%,var(--fine) 23% 77%,transparent 78%) left center/7px 7px no-repeat}
.record{gap:15px;align-items:baseline;margin-block:5px}
.record .label{display:inline-flex;gap:7px;color:var(--accent);min-width:4em;flex:none;letter-spacing:.12em;white-space:nowrap}
.record .glyph{width:18px;height:18px;align-self:center}
.record .copy{min-width:0;text-wrap:pretty}
.record.limit .copy{color:var(--seal)}
.record.next .copy{font-size:1.12em;color:var(--accent);font-weight:600}
.record:has(.required){align-items:center}
.bundle,.single{padding:1px 4px 1px 0;min-height:32px}
.bundle img+img{margin-left:-5px}
.bundle>span{margin-left:8px;font-size:16px;color:var(--gold)}
.single .amount{color:var(--soft);margin-left:5px}
.bounty{margin-top:13px}
.bountyTitle{color:var(--accent);font:20px/1.4 var(--flow);gap:8px;letter-spacing:.1em}
.bountyTitle::before,.bountyTitle::after{content:"";flex:1;background:linear-gradient(90deg,transparent,var(--line));height:1px}
.bountyTitle::after{transform:rotate(180deg)}
.bountyTitle .swirl{width:clamp(48px,8.1cqw,86px);height:16px}
.bountyTitle .swirl:last-child{transform:scaleX(-1)}
.prizes{margin:8px auto 0;gap:6px 1.1em;justify-content:space-evenly;flex-wrap:wrap}
.prize{padding:3px 4px}
.object{text-align:left;gap:9px;min-width:0;color:var(--ink)}
.object img,.inspect img{flex:none;filter:drop-shadow(0 2px 2px #47280930)}
.object .ident{display:grid;justify-items:start;font-size:18px;line-height:1.42}
.ident small,.object .amount{font-size:14px;color:var(--soft)}
.object .amount{margin-left:4px}
.ident strong{color:var(--accent);font-weight:500}
.favor{font:17px/1.8 var(--kai);margin-top:8px;text-align:center;white-space:pre-line}
.footerLine{gap:.6em;justify-content:space-between;margin-top:14px;padding-top:6px;border-top:1px dashed var(--line);color:var(--soft);font-size:16px}
.readMore,.detailsLink,.allGoods{color:var(--accent);font-size:16px;white-space:nowrap;min-height:36px}
.readMore{padding:3px;gap:6px;margin-left:auto;justify-content:flex-end}
.readMore::after{margin-left:0}
.lengthy .copy,.lengthy .favor{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;text-align:left}
[data-op=达成]{--hue:var(--accent)}
[data-op=达成] .noPay{color:var(--accent)}
[data-op=交付] .stonesIcon strong{color:var(--gain)}
[data-op=交付] .questSeal{color:var(--seal)}
/* 日常行记只占一条横笺。 */
.brief{--axis:16%;font-size:16px;margin:0}
.brief .scrollPaper{border-color:var(--line)}
.brief .scrollPaper::after{display:none}
.brief .illust{margin-right:-38%;mask-image:linear-gradient(90deg,#000 25%,#000b 53%,transparent 93%)}
.brief .writing{padding:15px 4% 16px 0}
.brief .subject{flex-direction:row;align-items:center;gap:12px}
.brief .deedTitle{justify-content:flex-start}
.brief .subject h2{font-size:25px;letter-spacing:.02em}
.brief .subject h2.longTitle{font-size:21px}
.brief .clauses{margin:5px 0 0}
.brief .clauses::before{display:none}
.entry{font-size:17px;white-space:pre-line}
.shortMark{display:inline-block;flex:none;padding:1px 6px;color:var(--accent);border:1px solid;border-radius:2px;line-height:1.5}
[data-op=推进] .shortMark{color:var(--gain)}
.void{--hue:var(--seal)}
.void[data-op=放弃]{--hue:var(--soft)}
.void .painting{filter:grayscale(.82) sepia(.15) opacity(.78)}
.void .questSeal{width:72px;aspect-ratio:1.75;margin:0 4px 0 0}
.void .questSeal span{font-size:20px}
.void .questSeal::after,.void .questSeal::before{display:none}
.void .entry{color:var(--soft);display:inline}
.void .noPay{margin-left:.6em;color:var(--hue);white-space:nowrap}
.void .subject{flex:none;max-width:55%}
.brief .record{display:inline-flex;margin:5px 1.5em 0 0}
.brief .noPay{font-size:15px}

/* 原约和交物清单沿用同一张可退回的笺页。 */
html:has(dialog[open]){overflow:hidden}
#viewer{
  padding:0;border:1px solid var(--fine,#af854c);background:var(--grain),linear-gradient(100deg,var(--shade),transparent 20%,transparent 78%,var(--shade)),var(--silk);
  color:var(--ink);width:min(824px,94vw);max-width:94vw;max-height:88dvh;box-shadow:0 22px 68px #10182452,inset 0 0 0 5px var(--silk),inset 0 0 0 6px var(--line)
}
#viewer[open]{display:flex;flex-direction:column;animation:pageIn .26s both}
#viewer::backdrop{background:#101b2d69;backdrop-filter:blur(3px)}
#viewer header{display:flex;gap:1em;align-items:center;justify-content:space-between;margin:5px 4% 0;min-height:68px;flex:none;border-bottom:3px double var(--line)}
#viewer h2{font-size:26px;overflow-wrap:anywhere;padding-block:.4em}
#viewer #close{color:var(--seal);font-size:17px;flex:none}
#sheet{padding:12px 4% 24px;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--gold) transparent;overflow-wrap:anywhere}
#sheet pre{white-space:pre-wrap;margin:0;line-height:1.7;font-size:15px}
#viewer:has(.charter){--fine:#be9356;width:min(708px,94vw)}
#viewer:has(.charter) header{gap:14px;border-color:var(--fine)}
#viewer:has(.charter) header::before{
  content:"原约";writing-mode:vertical-rl;flex:none;align-self:flex-start;
  color:#fff2cf;background:linear-gradient(90deg,#79251b,#ad402c,#79251b);
  font:19px/32px var(--flow);letter-spacing:.12em;padding:9px 0 14px;
  clip-path:polygon(0 0,100% 0,100% 100%,50% 90%,0 100%)
}
#viewer:has(.charter) h2{flex:1;font:clamp(23px,4.6vw,32px)/1.28 var(--flow);letter-spacing:.06em}
#viewer #close{min-height:40px}
#viewer:has(.charter) #sheet{margin-bottom:10px;padding-block:4px 6px}
.charter{font:17px/1.65 var(--kai)}
.contractHead,.signedAt{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 12px}
.contractHead{padding:6px 0 10px;border-bottom:1px solid var(--line);margin-bottom:6px}
.contractHead .record{margin:0;gap:6px;font-size:15px}
.contractHead .label{min-width:0}
.clause{display:grid;grid-template-columns:4.6em 1fr;gap:12px;padding:8px 12px;white-space:pre-line}
.clause h3{margin:0;font:inherit;color:var(--accent);letter-spacing:.1em}
.current{background:linear-gradient(95deg,color-mix(in srgb,var(--gain) 11%,transparent),transparent);box-shadow:inset 3px 0 var(--gain)}
.current h3{color:var(--gain)}
.charter .detailsLink{margin-top:0;padding:3px 10px;border-bottom:1px solid var(--fine)}
.signedAt{margin-top:12px;padding-top:9px;border-top:3px double var(--line);font-size:14px;color:var(--soft)}
@container (max-width:520px){
  .charter{font-size:16px}
  .clause{padding:7px 6px;gap:6px;grid-template-columns:2.5em 1fr}
  .clause h3{letter-spacing:.04em}
  .clause.reward{grid-template-columns:1fr;gap:2px}

  .contractHead{align-items:flex-start;flex-direction:column}
}
.detailsLink{display:block;margin-left:auto}
.switch{display:flex;gap:1em;font-size:17px;border-bottom:1px solid var(--line)}
.switch button{border-bottom:2px solid transparent}
.switch button[aria-pressed=true]{border-color:var(--seal)}
.itemGrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:14px 0}
.slot{padding:10px 7px;border:1px solid var(--line);background:color-mix(in srgb,var(--bright) 50%,transparent)}
.slot .ident{font-size:16px}
.slot .object{gap:7px}
.slot .object img{width:36px;height:36px}
.slot[aria-pressed=true]{outline:1px solid var(--accent);outline-offset:-3px;background:var(--shade)}
.slot[aria-pressed=true] .name,.prize:hover .name,.single:hover .name{color:var(--seal)}
.inspect{display:flex;align-items:flex-start;gap:1em;padding:16px 2px 0;border-top:3px double var(--line);min-height:149px}
.inspect h3{color:var(--seal);font-size:24px}
.inspect .tags{font-size:15px;color:var(--gold);margin:4px 0}
.inspect .description{font-size:16px;line-height:1.7;max-height:5.1em;overflow:auto;scrollbar-width:thin}
:is(#viewer,.deed) button:focus-visible{outline-offset:1px}
#position,#again,.readMore,.detailsLink,.allGoods,#raw{transition:color .2s,background-color .2s}
:is(#position,#again,.readMore,.detailsLink,.allGoods,#raw):hover:not(:disabled){color:var(--seal)}
.slot:focus-visible{outline:2px solid var(--seal)}

/* 一次展卷，继而题字、落印。微雪、炉火与落叶各有自己的轨迹。 */
@keyframes unfurl{from{clip-path:inset(-12px 97% -12px -12px)}to{clip-path:inset(-12px -12px)}}
@keyframes roller{from{transform:translateX(calc(25px - 100cqw))}to{transform:translateX(0)}}
@keyframes pen{from{clip-path:polygon(-20% -20%,0 -20%,-8% 120%,-20% 120%)}to{clip-path:polygon(-20% -20%,120% -20%,110% 120%,-20% 120%)}}
@keyframes strike{
  0%{opacity:0;transform:translate(6px,-10px) scale(1.65) rotate(-16deg)}
  42%{opacity:1;transform:scale(.93) rotate(-10deg)}
  72%{transform:scale(1.04) rotate(-10deg)}
  100%{opacity:.94;transform:rotate(-10deg)}
}
@keyframes spread{
  0%{opacity:.72;transform:scale(.35)}
  100%{opacity:0;transform:scale(1.3)}
}
@keyframes pageIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
@keyframes riseGold{
  0%{opacity:0;transform:translate(0,69cqh) scale(.65)}
  24%,49%{opacity:.95}
  55%{transform:translate(var(--wind),43cqh) scale(1)}
  86%,100%{opacity:0;transform:translate(0,8cqh) scale(.2)}
}
@keyframes fog{from{opacity:.1;transform:translate(-12%,3%)}to{opacity:.68;transform:translate(8%,-2%)}}
@keyframes settle{0%{transform:rotate(-6deg)}48%{transform:rotate(3deg)}77%{transform:rotate(-1.8deg)}100%{transform:rotate(0)}}
@keyframes goldTrace{from{background-position:120% 0}to{background-position:-60% 0}}
@keyframes paleInk{from{filter:grayscale(0) sepia(0) opacity(1)}to{filter:grayscale(.82) sepia(.15) opacity(.78)}}
.deed:not(.brief) .scrollPaper{animation:unfurl .79s cubic-bezier(.22,.63,.16,1) backwards}
.deed:not(.brief)::after{animation:roller .79s cubic-bezier(.22,.63,.16,1) backwards}
.deed:not(.brief) .tag{animation:settle 1.14s ease-out both}
.deed:not(.brief) .subject h2{animation:pen .61s .23s ease-out both}
.deed:not(.brief) .clauses{animation:pageIn .45s .46s both}
.questSeal{animation:strike .42s .84s cubic-bezier(.35,.2,.65,1) both}
.questSeal span::before{position:absolute;content:"";inset:-44% -4%;border:1px solid currentColor;opacity:0;animation:spread .4s 1.03s backwards}
.brief .questSeal{animation-delay:.3s}
.brief .questSeal span::before{display:none}
.brief .scrollPaper{animation:pageIn .35s both}
.brief .entry{animation:pen .55s ease-out both}
.void .painting{animation:paleInk 1.2s both}
[data-op=达成] .next{background:linear-gradient(100deg,transparent 35%,#dca33338 50%,transparent 65%) 0 0/300% 100% no-repeat;animation:goldTrace 1.5s .75s both}
.breeze{overflow:hidden}
.breeze::before{content:"";background:radial-gradient(ellipse 64% 15% at 68% 84%,#faf9eb9a,transparent),radial-gradient(ellipse 30% 10% at 19% 76%,#fcffee7a,transparent);animation:fog 6s ease-in-out infinite alternate}
.breeze i{display:block;position:absolute;top:0;width:3px;height:3px;border-radius:50%;background:#ffe6a3;box-shadow:0 0 4px #fa4;animation:riseGold var(--duration) linear var(--delay) infinite}
.breeze i:nth-child(3n){width:1.8px;height:1.8px;filter:blur(.3px)}
.breeze i:nth-child(7n){width:5px;height:5px;filter:blur(1px)}
.void .breeze{display:none}
.quiet :is(.deed,.deed *,#report,#notices .stamp),.quiet .deed::after,.quiet .deed *::before{animation:none!important}
.quiet .breeze{display:none}
@keyframes earn{
  from{opacity:0;transform:translateY(7px) scale(.92)}
  to{opacity:1;transform:translateY(0) scale(1)}
}
@keyframes flash{0%,100%{opacity:0;transform:scale(.2) rotate(0deg)}40%{opacity:1;transform:scale(1) rotate(70deg)}}
[data-op=交付] .prizes>*{animation:earn .42s calc(.66s + var(--i,0)*.1s) both}
[data-op=交付] .prizes>:nth-child(2){--i:1}
[data-op=交付] .prizes>:nth-child(3){--i:2}
[data-op=交付] .prizes>:nth-child(4){--i:3}
.prizes .object{position:relative}
[data-op=交付] .object::after{content:"";position:absolute;top:-5px;left:22px;pointer-events:none;width:21px;height:21px;background:#ffdb80;clip-path:polygon(50% 0,60% 39%,100% 50%,60% 60%,50% 100%,40% 60%,0 50%,40% 40%);animation:flash .72s calc(.91s + var(--i,0)*.1s) both}
[data-op=交付] .required .object::after,.quiet [data-op=交付] .object::after{display:none}
@media(prefers-reduced-motion:reduce){[data-op=交付] .object::after{display:none}}
@media (prefers-reduced-motion:reduce){
  *,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}
  .breeze{display:none}
}


@container (max-width:995px){
  #situations{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:0 5px}
  #situations button{font-size:16px;padding-inline:2px}
  #steps button:not(:last-child)::after{width:20px}
  .slot .object .ident{font-size:15px}
}
@container (max-width:750px){
  .previewTools{gap:0}
  .previewTools button{padding-inline:6px}
  .itemGrid{grid-template-columns:repeat(3,minmax(0,1fr))}
  .caption{font-size:14px;align-items:baseline}
  .stagebar{font-size:15px;gap:0;justify-content:center}
  #steps{justify-content:center}
  .previewTools button{min-height:38px}
  #steps button:not(:last-child)::after{width:18px;margin-left:.1em}
}
@container (max-width:580px){
  body{padding-inline:max(10px,env(safe-area-inset-left)) max(10px,env(safe-area-inset-right))}
  .stagebar{margin:0 0 7px}
  #situations{grid-template-columns:repeat(3,minmax(0,1fr));margin-bottom:0;gap:0}
  #situations button{font-size:15px;min-height:37px}
  #steps:has(:nth-child(3)){width:100%;justify-content:space-evenly}
  #steps button{gap:5px}
  .stagebar:has(#steps :nth-child(3)) .previewTools{margin:auto}
  .previewTools:has(#position:not([hidden])){margin:auto;justify-content:center;flex-wrap:wrap}
  .previewTools:has(#position:not([hidden])) button{font-size:14px;padding-inline:4px}
  #steps button:not(:last-child)::after{width:12px}
  .caption{display:block}
  #raw{display:block;margin-left:auto}
  .itemGrid{grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}
  .slot{padding:6px}
  .slot .object img{width:30px;height:30px}
  .slot .ident small,.slot .amount{font-size:13px}
  .inspect{gap:8px;min-height:133px;padding:10px 0}
  .inspect>img{width:44px;height:44px}
  .inspect h3{font-size:21px}
  .inspect .tags,.inspect .description{font-size:14px}
  .inspect .description{max-height:7em}
  #viewer h2{font-size:21px}
  #viewer header{min-height:56px}

  .switch{font-size:16px;gap:0}
  .switch button{padding-inline:.45em}
}
@container (max-width:885px){
  .deed{--axis:33%;font-size:16px}
  .brief{--axis:17%}
  .writing{padding:20px 32px 20px 0}
  .prizes{gap:6px .45em}
  .prizes img{width:35px;height:35px}
  .prizes .ident{font-size:16px}
  .object{gap:6px}
  .record{gap:9px}
  .tag{left:4.5%;width:32px}
  .tag span{font-size:18px}
  #prose>p{font-size:17px;padding-block:16px}
  .subject h2.longTitle{font-size:22px}
}
@container reading (max-width:715px){
  .deed{--roller:8px}
  .deed:not(.brief) .scrollPaper{display:block}
  .deed:not(.brief) .illust{height:clamp(142px,38cqw,202px);min-height:0;margin:0;mask-image:linear-gradient(black 67%,#0009 83%,transparent)}
  .deed:not(.brief) .painting{background-position:50% 57%}


  .deed:not(.brief) .writing{padding:6px 6.5% 18px;margin:0}
  .scrollPaper::after{inset:5px 11px}
  .issuer{font-size:15px}
  .issuer .peak{width:24px;height:24px}
  .issuer img{width:30px;height:30px}
  .deed:not(.brief) .subject{gap:3px}
  .deed:not(.brief) .subject h2:not(.longTitle){font-size:33px}
  .brief{--axis:15%}
  .brief .entry{font-size:16px}
  .brief .subject h2{font-size:22px}
  .brief .subject{gap:6px}
  .brief .deedTitle{gap:7px;flex-wrap:wrap}
  .readMore{font-size:15px}
  .brief .readMore .glyph{display:none}
  .clauses{margin-top:8px}
  .tag{left:7%}
}
@container (max-width:500px){
  .brief{--axis:0px}
  .brief .illust{position:absolute;left:0;top:0;bottom:0;width:52%;margin:0;opacity:.21}
  .brief .writing{grid-column:2;padding:12px 5.5%;margin:0}
  .brief .entry{font-size:16px}
  .brief .subject h2{font-size:20px}
  .brief .subject h2.longTitle{font-size:18px}
  .brief .subject:has(.longTitle){flex-basis:100%}
  .brief:has(.longTitle) .readMore{min-height:30px}
  .brief:has(.longTitle) .deedTitle{gap:0}
  .void .questSeal{width:62px}
  .void .subject{flex:1}
  .void .questSeal span{font-size:16px}
  .deed:not(.brief) .writing{padding-inline:max(7%,23px)}
  .deed:not(.brief) .illust{height:44cqw}
  .record{gap:.3em}
  .record .label{gap:4px;font-size:15px;min-width:3.8em}
  .record .glyph{width:16px;height:16px}
  .prizes{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:2px;align-items:start}
  .prizes:has(.allGoods){grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-flow:row}
  .prizes .allGoods{grid-column:1/-1}
  .prizes .object{flex-direction:column;text-align:center;align-items:center;padding:0;gap:3px}
  .prizes .object img{width:36px;height:36px}
  .prizes .prize{padding:0}
  .prizes .ident{justify-items:center;font-size:15px}
  .prizes .ident small,.prizes .amount{font-size:13px}
  .bountyTitle{font-size:18px;gap:3px}
  .footerLine{flex-wrap:wrap}
  .lengthy .copy,.lengthy .favor{-webkit-line-clamp:3}
  .lengthy .subject h2.longTitle{font-size:20px}
  .lengthy .deedTitle{align-items:flex-start}
  .lengthy .questSeal{width:65px}
  .lengthy .questSeal span{font-size:17px}
  #prose>p{font-size:16px}
  .entry{line-height:1.75}
}
@container (max-width:345px){
  .questSeal{width:66px}
  .questSeal span{font-size:18px}
  .deed:not(.brief) .subject h2:not(.longTitle){font-size:27px}
  .deed:not(.brief) .writing{padding-inline:19px}
  .lengthy .subject h2.longTitle{font-size:19px}
  .record{font-size:15px}
  .record .label{font-size:14px;letter-spacing:0}
  .record .glyph{display:none}
  .record .label{min-width:2.35em}
  .brief .readMore{font-size:14px}
}`

export const SpiritCSS=String.raw`.paper{--jade:#226561;--pale:#eef6f4;--gilt:#b48a49;--pearl:#f8f8f5}
.paper[data-theme=night]{--jade:#8dd9d1;--pale:#182e3c;--gilt:#d9b17a;--pearl:#1e2a3c}
.mast{max-width:1120px}
.mast small{letter-spacing:.04em;color:var(--soft);border-left:1px solid var(--line);padding-left:16px;margin-left:20px;font:17px var(--kai)}
main{max-width:940px;margin-top:clamp(18px,4vh,38px)}
article{padding:12px 0}
button:disabled{opacity:.59}
#motion:disabled{color:var(--soft)}
p.line{font:19px/1.95 var(--song);padding:16px 6%;text-indent:2em}
section{position:relative;margin:12px 0}
.wide{isolation:isolate;background:linear-gradient(98deg,var(--pale),var(--pearl) 59%,var(--pale));border-block:1px solid var(--line);display:flex;align-items:center;gap:2.5%;padding:12px 6%}
.wide:before,.wide:after{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none}
.wide:before{left:44%;background:var(--art-cloud) right 85% / cover no-repeat;mask-image:linear-gradient(90deg,transparent,black 77%);opacity:.85;filter:hue-rotate(-24deg) saturate(.78)}
[data-theme=night] .wide:before{filter:grayscale(.8);opacity:.4;mix-blend-mode:luminosity}
.wide:after{background:radial-gradient(ellipse 6% 50% at 11% 50%,#7ebaae42,transparent),linear-gradient(100deg,transparent 30%,var(--pearl) 41%,transparent 79%)}
.mark{width:clamp(80px,10.7cqi,102px);flex:none;display:block;overflow:visible}
.fine .mark{width:46px}
.fine .halo{display:none}
.details{min-width:0;max-width:65%;overflow-wrap:anywhere}
.headline,.bodyline,.fine,.fine .words{display:flex;align-items:center;flex-wrap:wrap}
.headline{gap:9px 16px}
h2{font-size:clamp(31px,4cqi,38px);letter-spacing:.07em}
.tag{font:15px var(--kai);letter-spacing:.1em;background:#a53a31;color:#fffae9;border:1px solid #a53a31;outline:1px solid #f4d6b7;outline-offset:-3px;padding:6px 5px 5px 6px;line-height:1;transform:rotate(-3deg);border-radius:2px}
.state{color:var(--jade);font:21px var(--kai);letter-spacing:.07em}
.bodyline{gap:2px 22px;font:18px/1.55 var(--kai);margin-top:7px}
.bodyline em{color:var(--soft);font:16px var(--kai);margin-right:9px}
.fine{gap:4px 10px;padding:3px 5%;justify-content:center;flex-wrap:nowrap}
.fine:before,.fine:after{content:"";height:1px;flex:1;background:linear-gradient(90deg,transparent,var(--line))}
.fine:after{transform:scaleX(-1)}
.fine .words{justify-content:center;gap:5px 12px;max-width:100%;min-width:0;overflow-wrap:anywhere}
.fine .who{font:26px var(--flow);letter-spacing:.05em}
.fine .state{font-size:19px}
.fine .item{font-size:18px;color:var(--soft)}
.fine .item:before{content:'·';margin-right:10px;color:var(--gold)}
.tuning{margin-top:28px;display:flex;align-items:center;flex-wrap:wrap;gap:6px 19px;border-top:1px solid var(--line);padding:14px 0;color:var(--soft);font-size:17px}
.tuning label{display:flex;gap:10px;align-items:center}
select{width:auto;border:none;background:var(--paper);padding:6px 15px;min-height:42px;border-bottom:1px solid var(--line);color:var(--ink)}
.tuning button{margin-left:auto;color:var(--gold)}
#note{color:var(--soft);font:16px/1.8 var(--kai);margin:14px 0}
/* 所有图层共用时间轴。静止态也能区分附器和离体。 */
.object{transform-origin:50px 50px}
.fine .object{transform:scale(1.14)}
.sweep,.pulse,.flight,.motes{opacity:0}
.flight{transform:translate(20px,25px)}
.body-art{transform-origin:50px 50px}
[data-op="离体"] .body-art{transform:translate(7px,6px) scale(.88)}
[data-op="离体"] .charged{opacity:0}
[data-op="离体"] :is(.flight,.motes){opacity:1}
@media(prefers-reduced-motion:no-preference){
  .play .mark :is(.body-art,.halo,.flight,.tongue,.motes,.sweep,.pulse,.charged){
    animation-duration:2.6s;
    animation-timing-function:linear;
    animation-delay:var(--wait,0s);
    animation-fill-mode:both;
    animation-direction:var(--direction,normal);
  }
  .play[data-op="离体"]{--direction:reverse}
  .play .halo,.play .pulse,.play .motes{transform-origin:50px 50px}
  .play .body-art{animation-name:separate}
  .play .halo{animation-name:seal-turn}
  .play .flight{animation-name:enter}
  .play .tongue{animation-name:flicker}
  .play .motes{animation-name:gather}
  .play .sweep{animation-name:edge-light;stroke-dasharray:.38 1.1}
  .play .pulse{animation-name:contact}
  .play .charged{animation-name:infuse}
}
@keyframes separate{
  0%,28%{transform:translate(7px,6px) scale(.88)}
  67%,100%{transform:none}
}
@keyframes seal-turn{
  0%,20%{transform:rotate(0)}
  78%,100%{transform:rotate(90deg)}
}
@keyframes enter{
  0%{transform:translate(20px,25px);opacity:1}
  14%{transform:translate(22px,21px) scale(1.04)}
  24%{transform:translate(21px,25px) rotate(-8deg) scale(1.06)}
  34%{transform:translate(17px,32px) rotate(-20deg)}
  44%{transform:translate(18px,42px) rotate(-35deg)}
  54%{transform:translate(26px,50px) rotate(-55deg) scale(.92)}
  61%{transform:translate(37px,53px) rotate(-84deg) scale(.74);opacity:1}
  68%{transform:translate(48px,51px) rotate(-101deg) scale(.32);opacity:1}
  71%,100%{transform:translate(50px,50px) scale(.06);opacity:0}
}
@keyframes flicker{
  0%,24%,44%,64%,100%{transform:none}
  11%,37%,53%{transform:skewX(-9deg) scale(.92,1.09)}
  19%,31%,60%{transform:skewX(8deg) scale(1,.95)}
}
@keyframes gather{
  0%,18%{opacity:1;transform:none}
  50%{opacity:1;transform:rotate(-40deg) scale(.8)}
  70%,100%{opacity:0;transform:rotate(-80deg) scale(.1)}
}
@keyframes contact{
  0%,62%{opacity:0;transform:scale(.16)}
  71%{opacity:1;transform:scale(.88)}
  86%,100%{opacity:0;transform:scale(1.3)}
}
@keyframes edge-light{
  0%,67%{stroke-dashoffset:.38;opacity:0}
  72%{opacity:1}
  91%,100%{stroke-dashoffset:-1;opacity:0}
}
@keyframes infuse{
  0%,66%{opacity:0}
  78%,100%{opacity:1}
}
@container(max-width:600px){
.wide{padding:14px 4%;gap:3%}.wide:before{opacity:.38}.mark{width:67px}
.headline{gap:6px 9px}.headline h2{font-size:28px}.tag{font-size:13px}.state{font-size:17px}
.details{max-width:100%}.bodyline{font-size:16px;gap:0 14px}.bodyline em{font-size:14px}
.fine{padding-inline:2%;gap:5px}.fine .mark{width:38px}.fine .words{gap:3px 6px}
.fine .who{font-size:23px}.fine .item,.fine .state{font-size:16px}.fine .item:before{margin-right:5px}
p.line{font-size:17px;padding:10px 5%}
}
@container (max-width:660px){
.mast small{display:none}h1{font-size:28px}.prefs button{padding-inline:4px}
.tuning{gap:6px 10px;font-size:16px}.tuning label{flex:1;min-width:0}.tuning button{padding-inline:3px}select{flex:1;padding-inline:4px}
nav{font-size:16px;justify-content:space-evenly;gap:0}
nav button{padding-inline:4px}
}
@container(max-width:320px){
.fine{padding-inline:0;gap:3px}
.fine .mark{width:32px}
.fine .words{gap:4px}
.fine .item,.fine .state{font-size:15px;letter-spacing:0}
.fine .item:before{margin-right:4px}
.fine .who{font-size:21px}
.wide .mark{width:55px}
}
@container (max-width:355px){
nav{font-size:15px}nav button{padding-inline:1px}
}`

export const PackCSS=String.raw`/* 试阅的正文沿用人物志雪谷窗与开局云山。 */
[hidden]{display:none!important}
body{max-width:940px}
@media(pointer:fine){html{scrollbar-gutter:stable}}
body:has(dialog[open]){overflow:hidden}
.mast{padding-inline:3px}
.mast h1,.mast nav,#theme{text-shadow:0 0 5px var(--paper),0 2px 6px var(--paper)}
#cases{gap:0;flex:1;justify-content:center}
#cases a{display:grid;place-items:center;min-height:44px;position:relative;padding:0 clamp(5px,1.14vw,14px);text-decoration:none;color:inherit}
#cases a:hover,#cases [aria-current]{color:var(--red)}
#cases [aria-current]:after{content:"";position:absolute;bottom:1px;width:6px;height:6px;background:currentColor;transform:rotate(45deg)}
#cases a+a:before{content:"";position:absolute;left:0;width:1px;height:14px;background:var(--thin)}
#theme{min-height:44px;flex:none;color:var(--gold);font:17px var(--kai)}
#theme:hover{color:var(--red)}
.landscape{min-height:clamp(120px,18cqi,162px);display:flex;align-items:center;padding-block:20px 16px}
.landscape:before{background-size:86% auto;background-position:100% 40%;mask-image:linear-gradient(90deg,transparent 14%,#000 58%),linear-gradient(#000 50%,transparent);mask-composite:intersect}
.landscape .location{gap:6px;text-shadow:0 0 8px var(--paper)}
#place{font-size:clamp(29px,4.6cqi,38px)}
article{padding:clamp(11px,2cqi,19px) var(--pad) clamp(40px,8cqi,78px)}
article>p{font:clamp(18px,2.5cqi,21px)/2 var(--kai);letter-spacing:.035em;text-indent:2em;text-wrap:pretty}
aside{display:grid;padding:6px 5px;color:var(--soft);font-size:16px}
#check{min-width:58px;min-height:44px;justify-self:end;text-shadow:0 0 6px var(--paper),0 1px 3px var(--paper)}
#check:after,.turn:after{content:"";width:7px;height:7px;border:solid currentColor;border-width:0 1px 1px 0;transform:translateY(-2px) rotate(45deg)}
#check[aria-expanded=true]:after,.turn[aria-expanded=true]:after{transform:translateY(2px) rotate(225deg)}
#source{margin:0;background:var(--glow);font:17px/1.85 var(--kai);list-style:decimal-leading-zero;padding:14px 18px 14px 3.45em;color:var(--ink)}
#source li::marker{color:var(--gold);font:15px var(--number)}
#dialog .origin{display:flex;align-items:center;color:var(--sign);margin:8px 0 13px;border-top:1px solid var(--rim);padding-top:12px}
#dialog .treasureBody{padding-bottom:12px}
#dialog .dismiss{width:40px;min-height:40px}
#dialog[open]{grid-template-rows:0 minmax(0,1fr)}
@container (max-width:805px){
  .mast{flex-wrap:wrap;gap:0;padding:2px 4px 8px}
  #cases{flex:1 0 100%;order:3;display:grid;grid-template-columns:repeat(8,minmax(0,1fr));font-size:16px}
  #cases a{padding:0}
  .mast h1{font-size:28px}
}
@container (max-width:369px){
  #cases{grid-template-columns:repeat(4,minmax(0,1fr))}
  #cases a:nth-child(5):before{display:none}
  #cases a{min-height:38px}
}
@container(max-width:680px){
  .landscape .location{gap:4px}
  .landscape .location span{font-size:14px}
  .landscape:before{background-size:cover;mask-image:linear-gradient(90deg,transparent 20%,#0003 49%,#000 73%),linear-gradient(#000 50%,transparent)}
}
@container(max-width:410px){
  #place{font-size:26px}
  .landscape{min-height:109px}
  .landscape .location span{font-size:13px}
  article>p{line-height:1.85;letter-spacing:.02em}
}`

export const BillCSS=String.raw`/* 收、付和余额各只写一次。右侧算盘沿用楼末交割的图签。 */
#bill{
  --art:clamp(70px,11cqi,98px);--gap:clamp(12px,2.3cqi,22px);
  position:relative;isolation:isolate;margin:clamp(20px,3.9cqi,32px) 0;
  padding:18px calc(var(--art) + var(--gap)) 18px var(--gap);
  border-block:1px solid var(--thin);border-image:linear-gradient(90deg,transparent,var(--thin) 5%,var(--thin) 95%,transparent) 1;
  background:linear-gradient(90deg,transparent,color-mix(in srgb,var(--tint) 74%,transparent) 14% 86%,transparent),var(--paper)
}
#bill:before{
  content:"";position:absolute;z-index:-1;pointer-events:none;right:0;top:50%;width:var(--art);
  aspect-ratio:512/468;transform:translateY(-50%);mix-blend-mode:multiply;opacity:.86;
  background:var(--art-atlas) 100% 0/300% auto no-repeat
}
[data-theme=night] #bill:before{mix-blend-mode:screen;filter:invert(1) hue-rotate(180deg) brightness(1.1) saturate(.8);opacity:.68}
#bill.one{display:flex;align-items:center;flex-wrap:wrap;gap:var(--gap)}
.one .flow{flex:1 1 230px}
.flow,.portion,.goods,.name,.money,.money span{display:flex;align-items:center}
.flow{gap:var(--gap)}
.portion{flex:1;gap:var(--gap)}
.in,.gain{--sign:var(--jade)}
.out,.loss{--sign:var(--red)}
.direction{
  flex:none;writing-mode:vertical-rl;letter-spacing:.15em;padding:6px 3px 4px;border:1px solid currentColor;
  font:17px/1 var(--kai);color:var(--sign);border-radius:3px 1px 3px 1px;
  box-shadow:inset 0 0 0 2px var(--paper),inset 0 0 0 3px color-mix(in srgb,var(--sign) 24%,transparent)
}
.inventory{display:grid;flex:1;gap:9px var(--gap)}
.partner,.turn{grid-column:1/-1}
.partner{font:16px/1.4 var(--kai);color:var(--soft)}
.batch .inventory{grid-template-columns:repeat(2,minmax(0,1fr))}
.batch .direction{align-self:start;margin-top:5px}
.goods{position:relative;justify-content:start;gap:clamp(9px,1.8cqi,16px);text-align:left;padding:5px 3px}
.goods .rm-item-art{width:clamp(42px,6.7cqi,56px);height:auto}
.one .goods .rm-item-art{width:clamp(52px,8.4cqi,73px)}
.titles{display:grid;gap:1px}
.name{font:clamp(18px,2.5cqi,22px)/1.42 var(--kai);flex-wrap:wrap;column-gap:.38em}
.one .name{font:clamp(24px,3.7cqi,32px)/1.3 var(--flow);letter-spacing:.04em}
.amount{font:19px/1.4 var(--number);white-space:nowrap;color:var(--sign);letter-spacing:0}
.grade{font:15px/1.45 var(--kai);word-break:keep-all}
button.goods:after{content:"";width:7px;height:7px;border-right:1px solid currentColor;border-top:1px solid currentColor;transform:rotate(45deg);color:var(--gold);margin-left:3px;flex:none}
button.goods:is(:hover,:focus-visible){color:var(--red);background:linear-gradient(90deg,transparent,var(--tint),transparent)}
button.goods:is(:hover,:focus-visible) .rm-item-art{outline:1px solid var(--gold);outline-offset:2px}
.turn{color:var(--red);font-size:16px;min-height:44px;justify-self:start;padding-inline:5px}
.turn:hover{background:var(--tint)}
.money{flex-wrap:wrap;gap:6px clamp(20px,5cqi,46px);font:19px/1.4 var(--kai)}
.money span{gap:.48em;flex-wrap:wrap}
.money b{font:clamp(21px,3cqi,26px)/1.2 var(--number);color:var(--sign);font-variant-numeric:lining-nums tabular-nums}
.money .balance{color:var(--soft);font-size:17px}
.balance b{color:var(--ink);font-size:20px}
.party{font-size:17px;color:var(--soft)}
.one .money{border-left:1px solid var(--thin);padding-left:clamp(22px,4cqi,48px);display:grid;flex:0 1 30cqi}
.one .balance{margin-left:39px}
#bill:is(.batch,.exchange) .money{border-top:1px solid var(--thin);margin-top:13px;padding-top:13px;gap:8px var(--gap)}
#bill:is(.batch,.exchange) .balance,.coins .balance{margin-left:auto}
#bill.coins{--art:69px;padding-block:16px}
.note{width:100%;color:var(--soft);font:17px/1.75 var(--kai)}
.note:not(:first-child){margin-top:10px}
@media(prefers-reduced-motion:no-preference){
  #bill{animation:enterBill .26s ease-out}
  #bill:before{animation:bookMark .4s ease-out}
  @keyframes enterBill{from{opacity:.3;transform:translateY(4px)}}
  @keyframes bookMark{from{opacity:0;transform:translateY(-46%)}}
}
@container(max-width:800px){
  #bill.exchange,#bill.batch{padding-right:var(--gap);--art:68px}
  #bill:is(.exchange,.batch):before{top:auto;bottom:0;transform:none;animation:none}
  #bill:is(.exchange,.batch) .money{padding-right:var(--art)}
  #bill:is(.exchange,.batch):not(:has(.money)):before{display:none}
  .grade{font-size:15px}
}
@container(max-width:680px){
  #bill{--gap:11px;padding:13px var(--gap)}
  #bill.one{display:block}
  .one .money{padding:13px 0 0 0;margin-top:10px;display:flex;border-left:none;border-top:1px solid var(--thin)}
  .one .balance{margin-left:auto}
  .one .flow{padding-right:var(--art)}
  #bill.one:before{top:9px;transform:none;animation:none}
  .money,.money .balance{font-size:16px}
  .money span{gap:6px}
  #bill:is(.exchange,.batch,.coins) .money{padding-right:0}
  #bill:is(.exchange,.batch,.coins):before{display:none}
  .grade{font-size:14px}
  .money b{font-size:20px}
  .balance b{font-size:18px}
  .goods{gap:10px}
  .inventory{gap:3px}
  .money{gap:7px 12px}
  .money .rm-item-art{width:24px;height:auto}
}
@container(max-width:592px){
  .batch .inventory{grid-template-columns:minmax(0,1fr)}
  .exchange .flow{display:grid;gap:6px}
  .party{flex-basis:100%}
}
@container(max-width:410px){
  #bill{padding-inline:3px;--art:61px}
  #bill.one:before{top:16px}
  .money span{gap:4px}
  .money .balance{font-size:15px}
  .one .flow{padding-right:0}
  #bill.one:before{display:none}
  .one .goods .rm-item-art{width:50px}
  .one .name{font-size:23px}
  .direction{font-size:15px}
  .amount{font-size:17px}
}
@container(max-width:340px){
  .money .rm-item-art{width:21px}
  .money b{font-size:18px}
  .balance b{font-size:17px}
  .grade{font-size:13px}
}`

export const ChangesCSS=String.raw`/* 正文中的行囊记录。图鉴与 28 共用，纸面和朱印沿用 29 的交割短笺。 */
#changes{
  --gap:clamp(12px,2.15cqi,22px);--edge:clamp(10px,3cqi,28px);
  --size:clamp(42px,6.3cqi,56px);--large:clamp(51px,8.3cqi,72px);
  margin:clamp(19px,3.6cqi,32px) 0;padding:13px var(--edge);
  border-block:1px solid var(--thin);border-image:linear-gradient(90deg,transparent,var(--thin) 5% 95%,transparent) 1;
  background:linear-gradient(90deg,transparent,color-mix(in srgb,var(--tint) 72%,transparent) 15% 85%,transparent),var(--paper)
}
.in{--sign:var(--jade)}
.out{--sign:var(--red)}
.neutral{--sign:var(--gold)}
#changes ol{list-style:none;margin:0;padding:0}
.summary,.object,.action,.count,.amount,.side,.empty,.route,.route li{display:flex;align-items:center}
.summary{justify-content:space-between;gap:var(--gap);flex-wrap:wrap;padding-block:2px 5px}
.object{gap:clamp(9px,1.75cqi,16px);padding:4px 2px;justify-content:start;text-align:left}
.object .rm-item-art,.empty .rm-item-art{width:var(--size);height:auto}
.summary .rm-item-art,.single .movement .rm-item-art{width:var(--large)}
.words{display:grid;justify-items:start;gap:2px}
.itemName{font:clamp(19px,2.55cqi,23px)/1.32 var(--kai);text-wrap:balance}
.summary .itemName,.single .movement .itemName{font:clamp(24px,3.75cqi,32px)/1.32 var(--flow);letter-spacing:.04em}
.feature,.words>span:not(.itemName){font:15px/1.38 var(--kai);color:var(--soft);word-break:keep-all}
.words>span.damaged:not(.itemName){color:var(--red)}
button.object:after{
  content:"";width:7px;height:7px;border-top:1px solid currentColor;border-right:1px solid currentColor;
  transform:rotate(45deg);color:var(--gold);flex:none;margin:0 4px
}
button.object:is(:hover,:focus-visible){color:var(--red);background:linear-gradient(90deg,transparent,var(--tint),transparent)}
button.object:is(:hover,:focus-visible) .rm-item-art{outline:1px solid var(--gold);outline-offset:2px}
.count{gap:.55em;color:var(--soft);font:17px/1.45 var(--kai);flex-wrap:wrap}
.count b,.delta,.yield{font:21px/1.36 var(--number);font-variant-numeric:lining-nums tabular-nums;color:var(--sign,inherit)}
.count .to{color:var(--gold)}
.count b:last-child{font-size:25px}
.summary .count{margin-left:auto;gap:.76em}
.summary .count b{font-size:25px}
.summary .count b:last-child{font-size:31px}
.delta{font-size:24px}
.yield{margin-left:.5em;white-space:nowrap}
/* 顺序保留在一条细金线上，小屏将动作和数量上下对齐。 */
#changes.chain{padding-inline:clamp(10px,5cqi,50px);padding-block:17px 20px}
#changes .route{margin-top:15px;gap:clamp(11px,1.9cqi,18px)}
.route li{gap:.57em;position:relative;font:clamp(17px,2.4cqi,21px)/1.45 var(--kai)}
.route li+li{flex:1}
.route li+li:before{
  content:"";flex:1;min-width:15px;height:9px;margin-right:4px;
  background:linear-gradient(90deg,var(--thin),var(--earth));
  clip-path:polygon(0 4px,calc(100% - 7px) 4px,calc(100% - 7px) 0,100% 50%,calc(100% - 7px) 100%,calc(100% - 7px) 5px,0 5px)
}
.route .delta{font-size:clamp(20px,2.9cqi,26px)}
/* 不同物品逐条核对。动作与库存分列，批内不跨行合并同名记录。 */
.operation+.operation{border-top:1px solid var(--thin)}
.operation{padding-block:7px}
.operation:first-child{padding-top:0}
.operation:last-child{padding-bottom:0}
.movement{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:var(--gap);align-items:center}
.multiple:has(.party) .movement{grid-template-columns:100px minmax(0,1fr) auto}
.action,.side{gap:var(--gap)}
.party{font:17px var(--kai)}
.mark{
  flex:none;writing-mode:vertical-rl;letter-spacing:.14em;padding:6px 3px 4px;
  font:17px/1 var(--kai);color:var(--sign);border:1px solid currentColor;border-radius:3px 1px 3px 1px;
  box-shadow:inset 0 0 0 2px var(--paper),inset 0 0 0 3px color-mix(in srgb,var(--sign) 24%,transparent)
}
.object{justify-self:start}
.amount{gap:3.5cqi;justify-content:flex-end;flex-wrap:wrap}
.amount .count{min-width:148px;border-left:1px solid var(--thin);padding-left:3.5cqi}
.original{font-size:17px;white-space:pre-wrap}
.turn{display:flex;margin:9px auto -5px;padding-inline:14px;min-height:44px;color:var(--red);font-size:16px}
.turn:hover{background:var(--tint)}
/* 配装换位与拆解都用两件实物对照，空槽仍使用五行图鉴。 */
.pair{display:grid;grid-template-columns:minmax(0,1fr) 13% minmax(0,1fr);align-items:center;gap:var(--gap)}
.pair.plain{grid-template-columns:minmax(0,1fr) auto}
.pair .side:last-child,.empty{justify-self:center}
.bridge,.slot{display:grid;font-size:16px;color:var(--gold);gap:4px;text-align:center}
.shaft{height:12px;position:relative;display:block;background:linear-gradient(90deg,var(--thin),var(--gold)) left center/100% 1px no-repeat}
.shaft:after{content:"";position:absolute;right:1px;top:2px;width:7px;height:7px;transform:rotate(45deg);border-right:1px solid;border-top:1px solid}
.empty{gap:var(--gap);color:var(--soft)}
@media(prefers-reduced-motion:no-preference){
  .summary,.operations,.route{animation:openPack .22s ease-out}
  .route li+li:before,.shaft{animation:traceChange .34s ease-out;transform-origin:left}
  @keyframes openPack{from{opacity:.28;transform:translateY(4px)}}
  @keyframes traceChange{from{transform:scaleX(0)}}
}
@container(max-width:800px){
  #changes{--edge:12px;--gap:13px}
  .side{gap:9px}
  .pair .object{gap:9px}
  .pair .itemName{font-size:19px}
  .pair{grid-template-columns:minmax(0,1fr) 11% minmax(0,1fr)}
  button.object:after{margin:0}
  .feature,.words>span:not(.itemName){font-size:14px}
}
@container(max-width:675px){
  #changes{--gap:11px;--size:45px}
  #changes.chain{padding-inline:14px}
  .route li{font-size:17px;gap:.38em}
  .summary .count{gap:.49em;font-size:16px}
  .summary .count b{font-size:20px}
  .summary .count b:last-child{font-size:24px}
  .object{gap:10px}
  .party{font-size:16px}
  .mark{font-size:15px}
  .amount .count{font-size:15px;min-width:114px;padding-left:2cqi;gap:.38em}
  .count b,.count b:last-child{font-size:18px}
  .delta{font-size:21px}
  .multiple:has(.party) .movement{grid-template-columns:92px minmax(0,1fr) auto}
  .pair{grid-template-columns:1fr;gap:4px}
  .bridge{display:flex;align-items:center;justify-content:center;gap:1em;font-size:15px}
  .bridge:before,.bridge:after{content:"";flex:1;height:1px;background:var(--thin)}
  .shaft{width:23px;transform:rotate(90deg);animation:none}
  .pair .side:last-child,.empty{justify-self:start}
  .empty{padding:5px 0 5px 34px}
}
@container(max-width:540px){
  #changes{--gap:9px;--edge:6px;--size:43px}
  .amount{display:grid;justify-items:end;gap:1px}
  .amount .count{min-width:0;border:0;padding:0;gap:4px}
  .count b,.count b:last-child{font-size:16px}
  .amount .count{font-size:14px}
  .movement:has(.party) .action{gap:6px}
  .multiple:has(.party) .movement{grid-template-columns:82px minmax(0,1fr) auto}
  .summary .count{gap:.4em}
  .summary .count b{font-size:18px}
  .summary .count b:last-child{font-size:22px}
  #changes .route{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:0}
  .route li{display:grid;justify-items:center;text-align:center;gap:2px;font-size:16px}
  .route li+li:before{position:absolute;left:0;height:56%;width:1px;min-width:0;background:var(--thin);clip-path:none}
  .route .delta{font-size:21px}
  .itemName{font-size:19px}
  .pair.plain{grid-template-columns:1fr}
  .slot{text-align:left;padding-left:33px}
}
@container(max-width:428px){
  #changes.chain{padding-inline:5px;padding-block:12px}
  .summary{gap:5px}
  .summary .count{gap:.32em;font-size:15px}
  .feature,.words>span:not(.itemName){font-size:13px}
  button.object:after{margin:0 2px;width:6px;height:6px}
  .object{gap:8px}
  .movement:has(.party) .action{display:grid;justify-items:start;gap:4px}
  .action:has(.party) .mark{writing-mode:horizontal-tb;font-size:14px;padding:3px 5px;letter-spacing:.04em}
  .party{font-size:15px}
  .multiple:has(.party) .movement{grid-template-columns:51px minmax(0,1fr) auto}
  .single .movement .itemName{font-size:21px}
  .route li{font-size:15px}
}
@container(max-width:350px){
  #changes{--edge:0px;--gap:7px;--size:38px;--large:43px}
  .summary .count{font-size:14px}
  .summary .count b{font-size:16px}
  .summary .count b:last-child{font-size:19px}
  .summary .itemName{font-size:22px}
  .movement .amount .count{font-size:13px;gap:2px}
  .amount .count b{font-size:15px}
  .summary .category,.movement .category{display:none}
  .movement:has(.count) .feature{font-size:13px}
  .summary .object{gap:6px}
  .summary .object:after{margin:0}
  .itemName{font-size:17px}
  .route li{font-size:14px}
  .movement .object{gap:6px}
  .movement .delta{font-size:19px}
  .movement .object:after{margin:0}
}`

export const TreasureCSS=String.raw`.rm-item-art{display:block;pointer-events:none;flex:none;aspect-ratio:1;border-radius:9%;box-shadow:0 2px 4px #14172e24}
:is(.artSeal,.relic,.relicChoice i)>.rm-item-art{width:100%;height:100%}
#book .relicChoice i:has(.rm-item-art){border:0;background:none;box-shadow:none}
[data-theme=dark] .rm-item-art[data-empty]{filter:brightness(.74) saturate(.88)}
#book .kitTabs .rm-item-art{width:clamp(17px,4.8cqw,26px);height:auto}
.inkOptions .rm-item-art{width:24px;height:24px}
#book .kitTabs button{background:transparent;box-shadow:none;min-height:44px}
#book .kitTabs{border:none;position:relative;gap:2px}
#book .kitTabs:before,.kitForm .qualityRail:before{
  position:absolute;content:"";height:1px;bottom:0;left:0;right:0;background:linear-gradient(90deg,transparent,var(--goldline) 14% 86%,transparent)
}
#book .kitTabs button[aria-pressed=true]:before{
  content:"";position:absolute;inset:3% 0 0;background:linear-gradient(0deg,var(--inkwash),transparent);
  mask-image:linear-gradient(90deg,transparent,#000 35% 65%,transparent);border-bottom:2px solid var(--mark)
}
/* 题签只承载可变选项，品阶以五色连珠直接选，题名写在独立的笔线上。 */
#book .kitForm{display:flex;flex-wrap:wrap;gap:5px 1%;margin:clamp(9px,1.8vh,18px) 0 0}
#book .studyPage .kitForm{margin:0}
#book .kitForm .kitField{
  flex:1 1 29%;height:clamp(40px,5.4vh,52px);gap:clamp(5px,1.65cqw,13px);
  border:none;padding-inline:clamp(4px,1cqw,10px) 21px;font:clamp(16px,3.6cqw,21px)/1.2 var(--kai);
  background:linear-gradient(100deg,transparent,color-mix(in srgb,var(--light) 45%,transparent) 40%,transparent)
}
#book .studyPage .kitForm .kitField{flex-basis:43%}
#book .kitForm .kitField:is(:hover,:focus-within,[aria-expanded=true]){
  color:var(--red);background:linear-gradient(100deg,transparent,var(--inkwash) 45%,transparent)
}
#book .kitForm .kitField+.kitField:not(.long):before{content:"";position:absolute;left:0;top:26%;bottom:26%;border-left:1px solid var(--goldline)}
#book .kitForm .kitField span,#book .qualityRail>span{
  color:var(--soft);font:clamp(13px,3cqw,16px)/1.3 var(--kai);letter-spacing:.1em;flex:none
}
#book .kitForm .pickControl b{padding:0;letter-spacing:.02em}
#book .kitForm .kitField.long{
  flex-basis:100%;padding-right:0;background:none;
  border-image:linear-gradient(90deg,transparent,var(--goldline) 9% 89%,transparent) 1;border-bottom:1px solid
}
#book .kitForm .kitField:focus-within{outline:2px solid var(--mark);outline-offset:-2px}
#book .kitForm .kitField.long:focus-within{outline:none;border-image:none;border-color:var(--red)}
#book .kitForm .kitField.long input{font-family:var(--kai);padding-left:.3em}
.qualityRail{
  flex:1 0 100%;display:flex;position:relative;justify-content:space-between;align-items:center;
  padding:1px 1%;min-height:48px;isolation:isolate
}
.kitForm .qualityRail:before{bottom:50%;left:11%;right:2%;z-index:-1}
.qualityRail label{
  position:relative;display:flex;flex:1;align-items:center;justify-content:center;min-height:44px;cursor:pointer;
  font:clamp(15px,3.3cqw,19px)/1.4 var(--kai)
}
#book .qualityRail input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;margin:0}
.qualityRail b{
  pointer-events:none;font-weight:400;padding:4px clamp(3px,1.35cqw,10px);color:var(--quality,var(--soft));position:relative;white-space:nowrap;
  background:radial-gradient(ellipse,var(--paper) 32%,transparent 75%)
}
.qualityRail label[data-rank="黄"]{--quality:#945d1a}
.qualityRail label[data-rank="玄"]{--quality:#256884}
.qualityRail label[data-rank="地"]{--quality:#79548a}
.qualityRail label[data-rank="天"]{--quality:#a6382a}
[data-theme=dark] label[data-rank="黄"]{--quality:#efc27f}
[data-theme=dark] label[data-rank="玄"]{--quality:#87d3ec}
[data-theme=dark] label[data-rank="地"]{--quality:#e0b5ff}
[data-theme=dark] label[data-rank="天"]{--quality:#ffa18a}
.qualityRail b:before{content:"";height:.36em;width:.36em;display:inline-block;margin:0 .45em .12em 0;background:currentColor;transform:rotate(45deg)}
.qualityRail label:hover b{box-shadow:0 1px currentColor}
.qualityRail input:focus-visible+b{outline:2px solid var(--red);outline-offset:2px}
.qualityRail :checked+b:after{
  position:absolute;content:"";z-index:-1;inset:0 -5%;background:var(--quality,#51647b);
  clip-path:polygon(0 20%,9% 12%,6% 8%,93% 3%,100% 9%,94% 16%,100% 19%,96% 72%,100% 84%,88% 94%,16% 97%,1% 94%,5% 84%,0 80%,4% 47%)
}
.qualityRail :checked+b{color:#fffbec;background:none;isolation:isolate}
[data-theme=dark] .qualityRail :checked+b{color:#152037}
[data-theme=dark] .qualityRail :checked+b:after{background:var(--quality,#c3d1df)}
.kitRight .drawBar{margin-top:5px}
#book .kitRight .pickRow{
  border:0;padding:clamp(7px,1.2vh,14px) 2px;
  background:linear-gradient(90deg,transparent,var(--goldline) 12%,var(--goldline) 78%,transparent) top/100% 1px no-repeat
}
#book .kitRight .pickRow:has(.offer:is(:hover,:focus-visible)){background-color:color-mix(in srgb,var(--etch) 6%,transparent)}
#book .offer .kitEffect{
  font:clamp(14px,3cqw,17px)/1.4 var(--kai);color:var(--soft);-webkit-line-clamp:1
}
#book .offer .kitPrice b{font:clamp(16px,3.6cqw,21px)/1.4 var(--kai);white-space:nowrap}
#book .offer .relic{width:clamp(43px,12cqw,75px)}
@container (max-width:530px){
  #book .kitForm .kitField{flex-basis:40%}
  #book .kitForm .kitField:nth-child(odd):before{display:none}
  #book .kitForm .kitField:not(.long):not(.pickControl){padding-right:0}
  #book .kitTabs button{font-size:clamp(14px,3.75cqw,18px);gap:2px}
  #book .kitTabs button .rm-item-art{width:clamp(17px,4.5cqw,22px)}
  #book .qualityRail b:before{display:none}
  #book .qualityRail b{padding:4px 5px}
  #book .kitForm .qualityRail:before{opacity:0}
}
@container (max-width:355px){
  #book .qualityRail b{padding:4px 3px;font-size:14px}
  #book .kitTabs button .rm-item-art{width:16px}
  #book .kitForm .kitField{gap:4px;padding-inline:3px 15px}
  #book .kitForm .kitField .ic{width:12px;right:1px}
}

/* 图鉴。星轨沿用开卷画，品阶印只改变嵌金和环色。 */
#dialog:has(.treasure){width:min(520px,94vw);max-height:min(91dvh,850px);grid-template-rows:0 minmax(0,1fr);background:var(--paper)}
#dialog:has(.treasure) .glassHead{height:0;min-height:0;z-index:2}
#dialog:has(.treasure) .modalHead{height:0;padding:0}
#dialog:has(.treasure) :is(.horizon,.echo,.modalHead:after){display:none}
#dialog:has(.treasure) h3{position:absolute;width:1px;height:1px;clip-path:inset(50%);overflow:hidden}
#dialog:has(.treasure) .dismiss{position:absolute;right:15px;top:15px;color:#fff3d5;background:#17273690;box-shadow:0 0 0 1px #ffdf975e}
#dialog:has(.treasure) .dismiss:hover{background:#98382b}
#dialog:has(.treasure) .glassBody{padding:0;display:block}
#dialog:has(.treasure):after{border-color:#cfac69aa}
.treasure{--foil:#f1cf8c;--sea:#294e60;--jade:#16695f;isolation:isolate;overflow-wrap:anywhere;line-height:1.55}
[data-theme=dark] .treasure{--jade:#83d9c8}
.treasure[data-rank="黄"]{--foil:#ffdc89;--sea:#715031}
.treasure[data-rank="玄"]{--foil:#aee8f9;--sea:#175876}
.treasure[data-rank="地"]{--foil:#edd1ff;--sea:#5b3d70}
.treasure[data-rank="天"]{--foil:#ffdf89;--sea:#822e29}
.treasureSky{
  position:relative;display:flex;align-items:center;gap:clamp(8px,4vw,24px);isolation:isolate;padding:24px 40px 21px 22px;
  background:radial-gradient(ellipse at 40% 100%,var(--sea),#122235 94%);color:#fff9e9;
  border-bottom:2px solid var(--foil)
}
.treasureSky:before,.treasureSky:after{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none}
.treasureSky:before{background:var(--ridge) right 18%/cover;mix-blend-mode:luminosity;opacity:.26}
.treasureSky:after{background:linear-gradient(105deg,transparent 10%,#08172470 44%,#09152480 78%,transparent),linear-gradient(transparent 72%,#16253070)}
.grandSeal{position:relative;display:grid;place-items:center;width:34%;aspect-ratio:1;flex:none;color:var(--foil)}
.grandSeal .starTracks{position:absolute;inset:50% auto auto 50%;width:120%;transform:translate(-50%,-50%);opacity:.8}
#dialog .grandSeal .relic{width:78%;box-shadow:0 0 24px color-mix(in srgb,var(--foil) 30%,transparent)}
.treasureTitle{font:17px/1.4 var(--kai);letter-spacing:.07em;text-shadow:0 1px 3px #101525;min-width:0;flex:1}
.treasureTitle>div,.treasureTitle>span{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.treasureTitle>div{color:#fff2cf;font-size:16px}
.treasureTitle b{color:var(--foil);font-weight:400;border:1px solid currentColor;line-height:1.2;padding:3px 6px 2px;border-radius:2px}
.treasureTitle i{background:var(--foil);width:4px;height:4px;transform:rotate(45deg)}
#dialog .treasureTitle h4{margin:10px 0;text-align:left;font:clamp(26px,6.5vw,37px)/1.15 var(--flow);letter-spacing:.045em;text-wrap:balance;color:#fffaf0}
.elementSign{display:inline-flex;align-items:center;justify-content:center;padding:0 .2em;min-width:1.52em;height:1.52em;white-space:nowrap;line-height:1;border-radius:1em;border:1px solid color-mix(in srgb,var(--ess),white 40%);background:color-mix(in srgb,var(--ess) 65%,#132942);color:#fff}
.treasureBody{padding:20px var(--gap) 4px;font:18px/1.65 var(--kai)}
.treasureStats{display:flex;gap:12px 24px;flex-wrap:wrap;justify-content:flex-start;margin:0 0 13px}
.treasureStats div{display:flex;align-items:baseline;gap:.55em;flex-wrap:wrap}
.treasureStats dt{font:15px var(--song);color:var(--soft)}
.treasureStats dd{margin:0;font:20px var(--kai);color:var(--jade)}
.treasureBody h5{
  margin:0;display:flex;gap:10px;align-items:center;color:var(--ruby);font:19px/1.5 var(--kai);letter-spacing:.12em
}
.treasureBody h5:after{content:"";flex:1;height:1px;background:linear-gradient(90deg,var(--rim),transparent)}
.treasureBody ul{list-style:none;margin:5px 0 12px;padding:0}
.treasureBody li{position:relative;padding-left:17px;margin:4px 0}
.treasureBody li:before{content:"";width:6px;height:6px;position:absolute;left:1px;top:.61em;background:var(--etch);transform:rotate(45deg)}
.treasureBody strong{color:var(--jade);font:600 1em Georgia,var(--song)}
.treasureBody p{margin:6px 0 10px}
.treasureBody .flavour{font:17px/1.8 var(--fang);color:var(--ink);padding:6px 0 6px 15px;border-left:2px solid var(--rim);margin:16px 0 12px}
.treasureBody .treasureNote{color:var(--soft);font:15px/1.65 var(--kai);text-wrap:pretty}
.essenceLine{font:14px/1.4 var(--song);display:flex;align-items:center;flex-wrap:wrap;gap:6px 17px;color:var(--soft);margin:10px 0}
.essenceLine>div{flex:1 1 200px}
.essenceBand{height:4px;display:flex;gap:2px;margin-bottom:6px}
.essenceKeys{display:flex;justify-content:space-between;gap:3px;flex-wrap:wrap}
.essenceKeys i{width:5px;height:5px;display:inline-block;transform:rotate(45deg);margin:0 6px 3px 2px}
.treasureFoot{
  display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;
  padding:14px var(--gap) 21px;margin-top:6px;border-top:1px solid var(--rim);
  background:linear-gradient(var(--ice),transparent)
}
.treasurePrice{display:grid;gap:4px;font:17px var(--kai)}
.treasurePrice b{font:23px Georgia,var(--kai);color:var(--ruby)}
.treasurePrice span+span{display:flex;align-items:center;font:14px var(--song);color:var(--soft);gap:5px}
#dialog .treasurePrice .ic{width:15px;height:15px;color:var(--etch)}
#dialog .takeTreasure{
  padding:9px 22px;min-height:45px;letter-spacing:.09em;
  border:0;color:#fff5dd;background:linear-gradient(128deg,#b94736,#982c24);
  font:18px var(--kai);border-radius:4px;outline:1px solid #f1be798c;outline-offset:-4px
}
#dialog .takeTreasure:enabled:hover{background:#86241e}
#dialog .takeTreasure:disabled{filter:grayscale(.8);opacity:.67}
#dialog .takeTreasure:focus-visible{outline:2px solid var(--ruby);outline-offset:2px}
#dialog .treasureFoot>.kitActions{width:100%;gap:6px}
#dialog .treasureFoot>.kitActions .kitSummary{font-size:15px}
@container (max-width:490px){
  .treasureSky{padding:24px 32px 18px 13px;gap:10px}
  .treasureTitle{font-size:15px}
  .treasureTitle>div,.treasureTitle>span{gap:6px;font-size:14px}
  .treasureTitle>div{margin-right:15px}
  #dialog .treasureTitle h4{margin:8px 0;font-size:clamp(21px,6.4vw,29px);letter-spacing:0}
  .treasureBody{font-size:16px;padding-top:14px}
  .treasureBody .flavour{font-size:16px}
  .treasureBody,.treasureFoot{padding-inline:20px}
  #dialog .takeTreasure{padding-inline:13px;font-size:16px}
  #dialog:has(.treasure) .dismiss{right:10px;top:10px}
}
@media(prefers-reduced-motion:no-preference){
  #book[data-motion=on]+#dialog[open] .starTracks{animation:chartReveal .55s ease-out}
}
@keyframes chartReveal{from{opacity:0;transform:translate(-50%,-50%) rotate(-20deg)}}`

export const GoodsCSS=String.raw`/* 原开局图鉴由 #dialog 和祖先 data-theme 控制。仅收口交易栏和长内容。 */
#glass{--etch:#9d8056}
#glass[data-theme=dark]{--etch:#dbc093}
/* 让开局窗上的相对画稿地址按试阅目录解析，兼容 file: 直接打开。 */
#dialog:before{background:var(--shore) bottom center/100% auto no-repeat}
#dialog .treasureSky:before{background:var(--snow) right 18%/cover}
#dialog[open]{display:grid;grid-template-rows:0 minmax(0,1fr) auto}
#dialog .glassBody:focus-visible{outline:2px solid var(--blue);outline-offset:-2px}
#dialog .grandSeal .relic{position:relative;aspect-ratio:1;display:block;border-radius:10%}
#dialog .dismiss{font-size:17px}
#dialog .dismiss:focus-visible{outline-color:#ffe4aa}
#dialog .treasureBody .loss strong{color:inherit}
#dialog .treasureBody .loss:before{background:var(--ruby)}
#dialog .essenceKeys{font-family:var(--number)}
#dialog .origin{font:16px/1.5 var(--kai);min-height:36px;border:0}
#dialog .contrast{color:var(--ruby);font-size:16px}
#dialog .treasureFoot{flex-wrap:wrap;gap:12px 8px}
#dialog .treasureFoot:not(:has(.quantity)) .treasurePrice{flex:1 1 134px}
#dialog .treasurePrice{max-width:100%}
#dialog .treasurePrice span+span{font:15px var(--kai)}
#dialog .takeTreasure{min-width:4.8em;white-space:nowrap;font-size:17px;padding-inline:18px;margin-left:auto}
#dialog .takeTreasure.remove{background:var(--tint);color:var(--ruby);outline-color:var(--rim)}
#dialog .quantity{display:grid;justify-items:center;gap:4px}
#dialog .subtotal{font:14px var(--kai);color:var(--soft)}
@container (max-width:510px){
  #dialog .essenceLine{display:grid;gap:6px}
  #dialog .essenceKeys{gap:2px}
  #dialog .essenceKeys i{margin-right:4px}
  #dialog .treasureTitle>div{margin-right:23px}
  #dialog .treasureFoot:has(.quantity) .treasurePrice{flex-basis:100%;display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:6px}
  #dialog .treasureFoot{padding:12px 17px 17px}
  #dialog .takeTreasure{padding-inline:12px;font-size:16px}
  #dialog .treasureStats{gap:6px 16px}
  #dialog .treasureStats dd{font-size:17px}
  #dialog .treasureStats dt,#dialog .treasurePrice span+span{font-size:14px}
  #dialog .origin,#dialog .contrast{font-size:15px}
}
@container (max-width:365px){
  #dialog .treasureSky{padding-block:18px 12px}
  #dialog .treasureBody{padding:10px 16px 0;line-height:1.5}
  #dialog .treasureBody .flavour{margin:8px 0;padding-block:3px}
  #dialog .treasurePrice span+span{font-size:13px}
  #dialog .takeTreasure{font-size:15px;padding-inline:10px}
  #dialog .treasureFoot{padding:9px 15px 14px;gap:6px}
}
@media(max-height:440px){
  #dialog[open]{overflow:auto;overscroll-behavior:contain;grid-template-rows:0 auto auto}
  #dialog .glassHead{position:sticky;top:0}
  #dialog .glassBody{overflow:visible}
}
@media(prefers-reduced-motion:no-preference){
  #dialog[open] .starTracks{animation:chartReveal .55s ease-out}
  #dialog[open] .treasureBody{animation:ink-on .32s ease-out backwards}
}
@media(prefers-reduced-motion:reduce){
  #dialog button{transition:none}
  #dialog .dismiss:hover{transform:none}
}`

export const ResultCSS=String.raw`.paper{--thread:#b48a4a;--wash:#fbfaf6;--leaf:#186b60}
.paper[data-theme=night]{--thread:#e0b977;--wash:#1e2e42;--leaf:#9ad5c5}
h1 small{display:inline-block;font:20px var(--kai);margin-left:1em;color:var(--soft)}
main{margin-top:12px}
nav{margin-bottom:7px}
#controls,.modes,#controls label,#replay,#choices,.caption button,.result-top,.result-top h2,.context,.notes{display:flex;align-items:center}
#controls{justify-content:space-between;border-block:1px solid var(--line);font-size:16px;gap:6px;padding:2px 8px;color:var(--soft)}
#controls label,#replay{gap:7px;cursor:pointer;min-height:42px}
#raw{width:17px;height:17px;accent-color:var(--seal);margin:0;cursor:pointer}
#replay{color:var(--gold);padding-right:0}
#replay:disabled,.prefs button:disabled{opacity:.55;cursor:default}
.modes button{padding:3px 18px;min-height:34px}
.modes button[aria-pressed=true]{background:var(--hover);box-shadow:inset 0 0 0 1px var(--line)}
#choices{justify-content:center;margin:9px 0;gap:1rem}
#choices button[aria-pressed=true]{box-shadow:inset 0 -2px var(--seal)}
.caption{margin:5px 0 2px}
.caption button{gap:17px;color:var(--gold);font-size:20px;min-height:39px;padding:0 3px}
.jump{font-size:15px;color:var(--soft)}
.caption button:hover .jump{color:var(--seal)}
.result{padding:6px 4% 18px;position:relative;isolation:isolate;background:linear-gradient(115deg,var(--wash),var(--veil));border-block:1px solid var(--line);overflow-wrap:anywhere}
.result::before{content:"";position:absolute;inset:0;z-index:-1;background:var(--art-cloud) center 94%/100% auto no-repeat;opacity:.42;mask-image:linear-gradient(90deg,#0004,transparent 34%,#0003 52%,#000 100%)}
[data-theme=night] .result::before{opacity:.19;mix-blend-mode:luminosity}
.result-top{gap:14px;margin-bottom:2px;flex-wrap:wrap}
.result-top h2{font-size:31px;gap:14px;line-height:1.16;letter-spacing:.055em}
.art{width:70px;margin-left:-3px;flex:none}
.art img{display:block;width:80%;height:auto;margin:auto}
.art svg{display:block;width:100%;overflow:visible}
[data-theme=night] .art svg{filter:drop-shadow(0 0 4px #ffdfa450) brightness(1.2)}
.red-stamp{color:#fff6e2;background:#a43428;outline:1px solid #f1d2a6;outline-offset:-3px;border:1px solid #802b26;letter-spacing:.06em;font:16px/1 var(--kai);border-radius:2px;padding:6px 6px 5px 7px;transform:rotate(-3deg);flex:none}
.ruling{flex:1;height:1px;margin-left:6px;background:linear-gradient(to right,var(--line),transparent)}
.ruling::before{content:"";display:block;width:6px;height:6px;background:var(--thread);transform:translateY(-2.5px) rotate(45deg)}
.context{color:var(--soft);gap:9px;text-shadow:0 0 5px var(--wash),0 0 9px var(--wash);line-height:1.35}
.context img{display:block;flex:none;border:1px solid var(--thread);border-radius:5px}
.notes{gap:6px 0;font:16px/1.4 var(--kai);color:var(--soft);flex-wrap:wrap;margin-top:14px}
.notes span:not(:last-child){padding-right:15px;margin-right:14px;position:relative}
.notes span:not(:last-child)::after{content:"";position:absolute;right:0;top:15%;height:70%;border-right:1px solid var(--line)}
.notes .good{color:var(--leaf)}
.notes .cost{color:var(--seal)}
.story{font:19px/2 var(--song);padding:24px 5%;text-indent:2em;overflow-wrap:anywhere}
.sources{padding:20px 3px;color:var(--soft);font:16px/1.6 var(--kai)}
#receipts{margin-top:14px;border-top:1px solid var(--line)}
#receipts summary{width:fit-content;padding:10px 0;cursor:pointer;color:var(--gold)}
#lines section{margin:6px 0 20px;overflow-wrap:anywhere}
#lines h3{font:19px/1.5 var(--kai);margin-bottom:5px;color:var(--ink)}
@container (max-width:630px){
  .result{padding:9px 5% 18px}
  .result-top{gap:6px 10px;margin-bottom:10px}
  .result-top h2{font-size:25px;gap:9px}
  .art{width:54px}
  .red-stamp{font-size:14px}
  .context{font-size:16px;gap:6px}
  .context img{width:28px;height:28px}
  .notes{font-size:15px;gap:5px 0}
  .notes span:not(:last-child){padding-right:9px;margin-right:8px}
  .story{font-size:17px;padding:19px 6%}
  .result::before{background-size:auto 175%;background-position:right 95%;opacity:.26}
}
@container (max-width:460px){
  .result-top{column-gap:8px}
  .result-top h2{font-size:23px}
  .context{font-size:15px}
  .ruling{margin-left:1px}
  .art{width:46px}
  .context:not(:has(img)){flex-basis:100%}
  .result-top:has(.context img) .ruling{visibility:hidden}
}
@container (max-width:620px){
  main{margin-top:10px}
  .mast{gap:0}
  h1 small{font-size:16px;margin-left:.6em}
  nav{margin-bottom:8px;justify-content:space-between;gap:0}
  nav button{padding-inline:3px}
  #controls{font-size:15px;padding-inline:0;gap:2px}
  #controls label,#replay{gap:4px}
  #replay{padding-left:0}
  .modes button{padding-inline:7px}
  #choices{gap:0;font-size:16px}
  .caption{margin-top:6px}
  .caption button{font-size:18px}
  .sources{font-size:15px}
}
@container (max-width:445px){
  h1 small{display:none}
  body{padding-inline:max(10px,env(safe-area-inset-left)) max(10px,env(safe-area-inset-right))}
  .prefs button{padding-inline:5px}
  #controls{font-size:14px}
  #choices button{padding-inline:6px}
}
@container (max-width:370px){
  #controls{flex-wrap:wrap}
  .modes{order:-1;width:100%;justify-content:center}
  #choices{font-size:15px}
  nav button{font-size:15px}
  .prefs{font-size:14px}
  h1{font-size:24px}
}`

export const EndingCSS=String.raw`/* 沿用楼首与转场的字阶，只在卷尾落一笔时辰。 */
.paper{--ridge:#657886}
.paper[data-theme=night]{--ridge:#99adb9}
#story{text-wrap:pretty}
#story:has(+ #ending:not([hidden])){padding-bottom:15px}
#ending{padding:0 5% 20px;font:17px/1.55 var(--kai);font-variant-numeric:tabular-nums;text-align:center;overflow-wrap:anywhere}
#closingTime,.timestamp,#effects{display:flex;align-items:center;justify-content:center}
#closingTime{gap:clamp(9px,2cqw,20px)}
#closingTime::before,#closingTime::after{
  content:"";flex:1;height:8px;
  background:linear-gradient(90deg,transparent,var(--line) 78%,var(--gold)) left center/calc(100% - 4px) 1px no-repeat,
    radial-gradient(closest-side,var(--gold) 60%,transparent 72%) right center/8px 8px no-repeat
}
#closingTime::after{transform:scaleX(-1)}
.timestamp{gap:.5em;color:var(--soft)}
.timestamp svg{width:44px;flex:none}
[data-sky=night] .dayMark,[data-sky=day] .nightMark{display:none}
#closingHour{font:26px/1.4 var(--flow);letter-spacing:.04em;color:var(--ink)}
#elapsed::before{content:"";display:inline-block;width:4px;height:4px;background:var(--gold);transform:rotate(45deg);margin:0 .8em .19em .15em}
#effects{flex-wrap:wrap;gap:3px 1.5em;margin-top:4px}
#effects span{min-width:0}
#effects b{font-weight:500}
#notices{padding:0;margin:0;list-style:none}
#notices li{display:grid;grid-template-columns:max-content minmax(0,auto) max-content;align-items:center;justify-content:center;gap:.7em;color:var(--ink);padding:8px 12px;background:linear-gradient(90deg,transparent,color-mix(in srgb,var(--seal) 5%,transparent),transparent)}
#notices li+li{border-top:1px solid var(--edge)}
#notices li>span{min-width:0}
#closingTime:not([hidden])~#notices,#effects:not([hidden])+#notices{margin-top:12px}
.stamp{font:16px/1.3 var(--kai);letter-spacing:.09em;padding:2px 5px;color:#fff3d8;background:#a63124;box-shadow:inset 0 0 0 2px #a63124,inset 0 0 0 2.7px #efc69d;transform:rotate(-3deg);border-radius:2px}
.outcome{color:var(--seal);font-size:16px}
.outcome::before{content:"·";margin-right:.7em;color:var(--gold)}
#lab{margin-bottom:12px}
#outcomes{flex:0 1 auto;gap:4px}
#outcomes button{padding-inline:1em}
@container (max-width:505px){
  #ending{font-size:16px;padding:0 4% 15px}
  .timestamp{gap:6px}
  .timestamp svg{width:34px}
  #closingDay{font-size:14px}
  #closingHour{font-size:22px}
  #elapsed::before{margin-inline:2px 7px}
  #notices li{padding:7px 0;gap:5px 6px}
  .outcome::before{margin-right:6px}
}
@container (max-width:320px){
  #notices li,.outcome,.stamp{font-size:15px}
  .stamp{padding-inline:3px}
  .outcome::before{content:none}
}
@container (max-width:570px){
  #outcomes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));flex:1}
  #outcomes button{padding-inline:3px;font-size:16px}
}
@container (max-width:360px){
  #situations button{padding-inline:4px;font-size:15px}
  #hours button{font-size:14px}
}`

export const NewsCSS=String.raw`/* 书页里的短笺。引文与全文从同一列起笔，右边留给题材小景。 */
#story{text-wrap:pretty}
article:has(#rumor:not([hidden])){padding-bottom:clamp(18px,3.6cqw,34px)}
#story:has(+ #rumor:not([hidden])){padding-bottom:18px}
#rumor{
  --sheet:#fcf9f0;--wash:#ebdfc9;--rule:#bc985c7a;
  --gutter:clamp(14px,2.4cqw,26px);--mark:30px;--gap:clamp(10px,1.6cqw,16px);
  --art:clamp(138px,21cqw,205px);
  position:relative;isolation:isolate;margin:0 5%;color:var(--ink);
  font:18px/1.75 var(--kai);overflow-wrap:anywhere
}
/* 纸面从上缘向下舒展。字和画不参与缩放。 */
#rumor::before{
  content:"";position:absolute;inset:0;pointer-events:none;z-index:-1;transform-origin:top;
  background:url('data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="180" height="180"%3E%3Cfilter id="n"%3E%3CfeTurbulence baseFrequency=".45 .79" numOctaves="3" stitchTiles="stitch"/%3E%3C/filter%3E%3Cpath filter="url(%23n)" opacity=".05" d="M0 0h180v180H0z"/%3E%3C/svg%3E'),
    linear-gradient(114deg,color-mix(in srgb,var(--wash) 35%,var(--sheet)),transparent 17%,transparent 65%,color-mix(in srgb,var(--wash) 45%,var(--sheet))),var(--sheet);
  border-block:1px solid var(--rule);box-shadow:0 5px 12px #4b35100a,0 1px 3px #40351f12
}
#rumor::after{
  content:"";position:absolute;inset:4px 0;border-block:1px solid var(--rule);
  pointer-events:none;opacity:.6;transform-origin:top;mask-image:linear-gradient(90deg,#000,transparent 55%,#000)
}
#unroll{
  position:relative;display:grid;width:100%;align-items:center;text-align:left;
  gap:3px var(--gap);padding:17px var(--gutter) 19px;min-height:calc(var(--art)/2 + 12px);
  grid-template-columns:var(--mark) fit-content(32%) minmax(0,1fr) auto var(--art) 42px;
  grid-template-areas:"seal title thread info art fold" "seal quote quote quote art fold";
}
#unroll>*{min-width:0}
button#unroll:hover{background:transparent;color:var(--ink)}
button#unroll:is(:hover,:focus-visible) :is(#headline,.fold){color:var(--seal)}
button#unroll:active{opacity:.9}
.imprint{
  grid-area:seal;justify-self:center;writing-mode:vertical-rl;transform:rotate(-4deg);
  font:21px/1.1 var(--flow);letter-spacing:.1em;padding:6px 4px 4px;
  background:linear-gradient(166deg,#b52c21,#a02b1b 55%,#bd3529);color:#fff9e7;
  border-radius:3px 1px 2px 1px;box-shadow:inset 0 0 0 2px #a72e20,inset 0 0 0 3px #ffebc7,0 1px 1px #701c1433
}
#headline{grid-area:title;font:clamp(25px,3.2cqw,32px)/1.3 var(--flow);letter-spacing:.05em;text-wrap:balance}
.thread{grid-area:thread;background:linear-gradient(90deg,transparent,var(--rule));height:1px}
.thread::after{content:"";float:right;width:5px;height:5px;background:var(--gold);transform:translateY(-2px) rotate(45deg);opacity:.7}
.source{grid-area:info;display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;font-size:16px;line-height:1.5}
#origin{color:var(--gold);font-size:1.09em}
#topic{color:var(--soft)}
#topic:not(:empty)::before{content:"";border-left:1px solid var(--line);margin-inline:.65em}
#origin:empty+#topic::before{content:none}
#excerpt{grid-area:quote;align-self:start;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.vignette{
  grid-area:art;width:var(--art);aspect-ratio:2;justify-self:center;pointer-events:none;
  position:absolute;background:var(--art-news) var(--ink-x) var(--ink-y)/300% 400% no-repeat;
  mix-blend-mode:multiply;opacity:.92;
  mask-image:linear-gradient(0deg,transparent,#000 12%,#000 92%,transparent);
  transition:transform .35s ease-out
}
.paper:not(.still) #unroll[aria-expanded=false]:hover .vignette{transform:translateY(-2px)}
.fold{grid-area:fold;display:grid;justify-items:center;gap:4px;color:var(--gold);font:16px/1.25 var(--kai)}
.fold svg{width:17px;height:14px;transition:transform .28s}
[aria-expanded=true] .fold svg{transform:rotate(180deg)}
#unroll:is([aria-expanded=true],.fullText){grid-template-areas:"seal title thread info art fold";padding-block:16px 5px;min-height:0}
#unroll:is([aria-expanded=true],.fullText) .vignette{transform:translateY(10px)}
#letter{padding:2px var(--gutter) 17px calc(var(--gutter) + var(--mark) + var(--gap))}
#account{margin-right:calc(var(--art) + 42px + var(--gap)*2);white-space:pre-line;text-align:justify;text-wrap:pretty}
#letter footer{
  display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;
  gap:3px 1em;font-size:15px;color:var(--soft);margin-top:14px;padding-top:9px;
  border-top:1px solid var(--line);font-variant-numeric:tabular-nums
}
.unheard{color:var(--gold);margin-left:auto}
.paper[data-theme=night] #rumor{--sheet:#253449;--wash:#384960;--rule:#d3b57f66}
[data-theme=night] .vignette{mix-blend-mode:screen;filter:invert(1) hue-rotate(180deg) saturate(.72);opacity:.86}
#lab{margin-bottom:12px}
#samples{flex:0 1 auto;gap:4px}
#samples button{padding-inline:1em}
@media (prefers-reduced-motion:no-preference){
  .paper:not(.still) #rumor:has(#unroll:is([aria-expanded=true],.fullText))::before,
  .paper:not(.still) #rumor:has(#unroll:is([aria-expanded=true],.fullText))::after{animation:unfurl .31s cubic-bezier(.2,.7,.25,1)}
  .paper:not(.still) #letter:not([hidden]){animation:ink-in .26s .07s ease-out both}
  .paper:not(.still) #letter:not([hidden]) footer{animation:ink-in .2s .16s ease-out both}
}
@keyframes unfurl{from{transform:scaleY(.53)}}
@keyframes ink-in{from{opacity:0;transform:translateY(-6px)}}
.still :is(.vignette,.fold svg,.glow,.wisps,.mote,#orb){transition:none;animation:none}
@container (max-width:830px){
  #rumor{--gap:10px;--gutter:15px;--mark:26px;--art:20cqw;font-size:17px}
  .source{font-size:15px}
  .imprint{font-size:19px}
}
@container (max-width:735px){
  #rumor{--art:clamp(104px,24cqw,150px);margin:0 4%}
  #unroll,#unroll:is([aria-expanded=true],.fullText){
    grid-template-columns:var(--mark) minmax(0,1fr) var(--art) 38px;
    grid-template-areas:"seal title art fold" "seal info art fold" "quote quote quote quote";
    gap:4px var(--gap);padding-block:16px
  }
  #unroll:is([aria-expanded=true],.fullText){grid-template-areas:"seal title art fold" "seal info art fold";padding-bottom:4px}
  .vignette{position:static}
  #unroll:is([aria-expanded=true],.fullText) .vignette{transform:none}
  .source{justify-content:start}
  .thread{display:none}
  #letter{padding-left:var(--gutter)}
  #account{margin-right:0}
  #excerpt{margin-top:6px}
}
@container (max-width:505px){
  #rumor{--mark:23px;--gap:8px;--gutter:12px;--art:clamp(88px,28cqw,124px);font-size:16px}
  #unroll,#unroll:is([aria-expanded=true],.fullText){
    grid-template-columns:var(--mark) minmax(0,1fr) calc(var(--art) - 58px) 50px;
    grid-template-areas:"seal title art art" "info info info fold" "quote quote quote quote";
    gap:6px var(--gap);padding-block:13px
  }
  #unroll:is([aria-expanded=true],.fullText){grid-template-areas:"seal title art art" "info info info fold";padding-bottom:4px}
  #headline{font-size:23px}
  .imprint{font-size:17px}
  .source,#letter footer{font-size:14px}
  .fold{display:flex;justify-content:flex-end;gap:4px;font-size:15px;align-self:center}
  .fold svg{width:14px}
  #excerpt{margin-top:0}
  #letter footer{margin-top:9px;padding-top:7px}
}
@container (max-width:350px){
  #rumor{--gap:6px;--gutter:9px}
  #topic:not(:empty)::before{margin-inline:.35em}
  #headline{font-size:21px}
}
@container (max-width:735px){
  #samples{flex:1;display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}
  #samples button{padding-inline:2px;font-size:16px}
}
@container (max-width:440px){
  #samples{grid-template-columns:repeat(2,minmax(0,1fr))}
  #situations button{padding-inline:3px;font-size:15px}
}
@container (max-width:345px){
  #situations button{font-size:14px}
}`

export const BookCSS=String.raw`/* 纵向滚动条出现前就留出槽位，翻卷时书页中线不动。 */
html{scrollbar-gutter:stable}
@supports not (scrollbar-gutter:stable){html{overflow-y:scroll}}

#book{
  --pad:clamp(15px,3.5cqw,35px);--sheet-bg:#fcfaf4;--sizing:#ede4cd;--gilt:#b88a48;
  --brocade:#e9d9b985;--fiber:url('data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="148" height="148"%3E%3Cfilter id="n"%3E%3CfeTurbulence baseFrequency=".47 .78" numOctaves="3" stitchTiles="stitch"/%3E%3C/filter%3E%3Cpath filter="url(%23n)" opacity=".065" d="M0 0h148v148H0z"/%3E%3C/svg%3E');
  --atlas:var(--art-atlas);overflow-wrap:anywhere
}
[data-theme=night] #book{--sheet-bg:#202f43;--sizing:#283d52;--brocade:#b9cbe512;--gilt:#d8b982}
article:has(#rumor:not([hidden])){padding-bottom:0}
#story{padding-bottom:26px}
#situations{gap:clamp(4px,1vw,16px)}
/* 题签居中。若有时辰与结算，题签向右收拢。 */
#rail,#entries,#entries button,.person,.perspective,#span{display:flex;align-items:center}
#rail{
  position:relative;isolation:isolate;flex-wrap:wrap;gap:0 clamp(10px,1.8cqw,18px);padding-inline:var(--pad);
  background:var(--fiber),linear-gradient(100deg,var(--sizing),transparent 24%,transparent 76%,var(--sizing)),var(--sheet-bg);
  border-block:1px solid var(--line);box-shadow:inset 0 3px var(--sheet-bg),inset 0 4px var(--brocade),inset 0 -3px var(--sheet-bg),inset 0 -4px var(--brocade)
}
#entries{flex:1;justify-content:flex-end;min-width:0;gap:clamp(6px,1.4cqw,16px)}
#entries::before,#rail:has(#ending[hidden]) #entries::after{
  content:"";flex:1;height:12px;
  background:linear-gradient(90deg,transparent,var(--line) 60%,var(--gilt)) left center/calc(100% - 11px) 1px no-repeat,
  radial-gradient(circle,var(--gilt) 1.6px,transparent 2px) right 9px center/5px 5px no-repeat,
  url('data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 12"%3E%3Cpath fill="%23ba9157" d="M5 0q0 5 5 6-5 1-5 6Q5 7 0 6 5 5 5 0"/%3E%3C/svg%3E') right center/10px 12px no-repeat
}
#rail:has(#ending[hidden]) #entries::after{transform:scaleX(-1)}
#entries button{
  position:relative;justify-content:center;flex:none;gap:.36em;padding:7px clamp(8px,1.6cqw,18px);min-height:66px;
  font:22px/1.35 var(--flow);letter-spacing:.045em;color:var(--ink);white-space:nowrap
}
#entries button:focus-visible{outline-offset:-4px}
#entries button:is([aria-expanded=true],:hover){color:var(--seal);background:linear-gradient(0deg,var(--hover),transparent 82%)}
#entries button[aria-expanded=true]::after{
  content:"";position:absolute;bottom:0;left:4%;right:4%;height:8px;
  background:linear-gradient(90deg,transparent,var(--seal) 30% 70%,transparent) center/100% 1.5px no-repeat,
    linear-gradient(45deg,transparent 24%,var(--seal) 26% 74%,transparent 76%) center /8px 8px no-repeat;
  clip-path:polygon(0 35%,47% 35%,50% 0,53% 35%,100% 35%,100% 65%,53% 65%,50% 100%,47% 65%,0 65%)
}
#entries small{
  color:#fff4da;background:#a93221;min-width:20px;font:16px/20px var(--kai);text-align:center;
  border-radius:1px 3px 1px 2px;box-shadow:inset 0 0 0 1px #a13926,inset 0 0 0 2px #e5b190;
  transform:rotate(-5deg);letter-spacing:0
}
.emblem{
  width:49px;aspect-ratio:512/468;flex:none;mix-blend-mode:multiply;
  background:var(--atlas) 0 0/300% auto no-repeat
}
[data-page=report] .emblem{background-position-x:100%}
[data-page=news] .emblem{background-position-x:50%}
[data-theme=night] .emblem{mix-blend-mode:screen;filter:invert(1) hue-rotate(180deg) brightness(1.4) saturate(.8)}
#book #ending{display:contents}
#book #closingTime{min-height:60px}
#book #closingTime::before,#book #closingTime::after{display:none}
#book #effects{gap:2px 1em;margin:0}
#book #effects:not([hidden])::before{content:"";width:1px;height:1em;background:var(--line)}
#book #ending #notices:not([hidden]){order:2;flex:1 0 100%;margin:0;border-top:1px solid var(--edge)}
#book #notices li{padding-block:7px}
#book #rail:has(#entries[hidden]){justify-content:center}
#book #rail:has(#entries[hidden]) #notices{flex:0 1 auto;border-top:0;padding-block:4px}
#book #rail:has(#entries[hidden]) #notices li{background:none}
#news #rumor{margin:0}
#book #rumor::before{border-top:none}
#book #news #unroll{padding-inline:var(--pad)}
#book #news #letter{padding-right:var(--pad);padding-left:calc(var(--pad) + var(--mark) + var(--gap))}
/* 人物签与切镜只占一页。底图截取图册中两条横幅，文字避开右侧浓墨。 */
.inset{
  position:relative;isolation:isolate;background:var(--fiber),var(--sheet-bg);
  border-bottom:1px solid var(--line);box-shadow:inset 0 -4px var(--sheet-bg),inset 0 -5px var(--brocade)
}
#passage{display:grid;grid-template-columns:clamp(190px,25%,244px) minmax(0,1fr);min-height:180px}
#passage::before{
  content:"";position:absolute;right:0;bottom:4px;width:82%;aspect-ratio:1536/276;z-index:-1;pointer-events:none;
  background:var(--atlas) right 62.55% /100% auto no-repeat;mix-blend-mode:multiply;
  mask-image:linear-gradient(90deg,transparent 43%,#0001 66%,#000 82%),linear-gradient(0deg,#000 80%,transparent);
  mask-composite:intersect
}
#passage[data-view=pine]::before{background-position:right bottom}
#passage[data-view=plain]::before{opacity:.4}
[data-theme=night] #passage::before{filter:invert(1) hue-rotate(180deg) saturate(.7);mix-blend-mode:screen;opacity:.84}
#people{
  position:relative;align-self:stretch;display:flex;flex-direction:column;align-items:stretch;justify-content:center;gap:4px;
  padding:14px 0 16px;background:linear-gradient(90deg,var(--brocade),transparent)
}
#people::after{
  content:"";position:absolute;right:9px;top:5%;height:90%;width:1px;
  background:linear-gradient(transparent,var(--gilt) 23% 77%,transparent)
}
.person{
  position:relative;min-width:0;padding:8px 16px 8px clamp(13px,2.5cqw,25px);text-align:left;
  gap:clamp(10px,1.45cqw,14px);font:15px/1.4 var(--kai);color:var(--soft)
}
.person strong{display:block;font:24px/1.45 var(--flow);color:var(--ink);letter-spacing:.04em}
.person:is(:hover,[aria-pressed=true]) strong{color:var(--seal)}
#people .person[aria-pressed=true]{
  color:var(--soft);background:linear-gradient(90deg,transparent,color-mix(in srgb,var(--seal) 6%,transparent)) left/ calc(100% - 9px) 100% no-repeat
}
#people .person[aria-pressed=true]::after{
  content:"";width:8px;height:8px;position:absolute;right:5px;top:calc(50% - 4px);
  background:var(--seal);border:2px solid var(--sheet-bg);box-sizing:border-box;
  box-shadow:0 0 0 1px var(--gilt);transform:rotate(45deg);z-index:1
}
.person:focus-visible{outline-offset:-3px}
.face{
  position:relative;isolation:isolate;flex:none;display:grid;place-items:center;
  width:clamp(49px,6.5cqw,66px);aspect-ratio:1;border-radius:50%;background:var(--sizing);
  box-shadow:0 0 0 1px var(--gilt),0 0 0 3px var(--sheet-bg),0 0 0 4px var(--line),0 3px 9px #45331924
}
.face img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:50%}
/* 与山河人物志的小头像取景一致，保留发髻与肩线。 */
.face.silhouette{overflow:hidden;background:radial-gradient(#fff7e6,#c2d0e2)}
[data-theme=night] .face.silhouette{background:radial-gradient(#ccd6e6,#6e7f9c)}
.face.silhouette img{inset:45% auto auto 50%;width:144%;height:auto;border-radius:0;transform:translate(-50%,-26%)}
.person[aria-pressed=false] img{filter:saturate(.67)}
.person[aria-pressed=true] .face{box-shadow:0 0 0 1px var(--gilt),0 0 0 3px var(--sheet-bg),0 0 0 4px var(--seal),0 4px 9px #57311723}
.chapter{align-self:center;min-width:0;padding:21px 38% 21px var(--pad)}
#span,.perspective{font:15px/1.55 var(--kai);flex-wrap:wrap;row-gap:2px}
#span{color:var(--gold);font-variant-numeric:tabular-nums}
#span span:nth-child(2){margin-inline:.6em}
#privateStory{margin:14px 0 16px;min-height:2lh;font:19px/1.85 var(--kai);white-space:pre-line;text-wrap:balance}
.perspective{color:var(--soft)}
.perspective svg{height:15px;width:23px;margin-right:7px;color:var(--gold)}
.perspective span::before{content:"";display:inline-block;vertical-align:middle;width:4px;height:4px;transform:rotate(45deg);margin:0 .75em;background:var(--gilt)}
/* 账页沿用合卷的宣纸与朱印。右上翻页，汇总和原始明细占同一个位置。 */
#report{
  background:var(--fiber),linear-gradient(102deg,var(--brocade),transparent 21%,transparent 85%,var(--brocade)),var(--sheet-bg);
  padding:0 var(--pad) 14px;font:17px/1.55 var(--kai);font-variant-numeric:tabular-nums
}
.ledgerHead{display:flex;align-items:center;gap:14px;min-height:67px;border-bottom:3px double var(--line)}
.ledgerSeal{
  display:grid;place-items:center;flex:none;transform:rotate(-5deg);width:32px;height:34px;
  color:#fff6e3;background:#a73521;box-shadow:inset 0 0 0 2px #a73521,inset 0 0 0 3px #f4d5a8;
  border-radius:4px 2px 3px 1px;font:23px/1 var(--flow)
}
#ledgerTitle{font:26px/1.35 var(--flow);letter-spacing:.08em}
#ledgerDate{font-size:15px;color:var(--soft)}
#ledgerDate:empty{display:none}
.ledgerRule{flex:1;height:1px;background:linear-gradient(90deg,transparent,var(--gilt));margin-right:6px;opacity:.8}
.ledgerRule::after{content:"";float:right;width:6px;height:6px;transform:translateY(-2.5px) rotate(45deg);background:var(--gold)}
#turnLedger{display:flex;align-items:center;gap:10px;color:var(--gold);padding-inline:6px;font-size:17px;min-height:44px}
#turnLedger::after{content:"";width:8px;height:8px;border:solid currentColor;border-width:1.5px 1.5px 0 0;transform:rotate(45deg)}
#report:has(#ledgerTotals[hidden]) #turnLedger{flex-direction:row-reverse}
#report:has(#ledgerTotals[hidden]) #turnLedger::after{transform:rotate(-135deg)}
#turnLedger:hover{color:var(--seal)}
#receipts{max-height:clamp(220px,42vh,326px)}
.stones{
  display:grid;grid-template-columns:repeat(4,minmax(0,1fr));margin:0;
  background:linear-gradient(90deg,transparent,var(--brocade),transparent);padding-block:15px
}
.stones>div{position:relative;display:grid;align-content:center;gap:2px;text-align:center;padding-inline:5px}
.stones>div+div::before{
  content:"";position:absolute;left:0;inset-block:0;width:1px;
  background:linear-gradient(transparent,var(--line) 20% 80%,transparent)
}
.stones dt{font-size:16px;color:var(--soft);letter-spacing:.1em}
.stones dd{margin:0;line-height:1.3;font-size:clamp(23px,3cqw,29px);font-weight:500}
.stones>div:last-child dt{color:var(--gold)}
.stones>div:last-child dd{font-weight:600}
.goods{display:flex;align-items:baseline;gap:clamp(14px,3cqw,32px);padding:12px 2%;min-height:50px}
.stones+.goods{border-top:1px solid var(--line)}
.goods+.goods{border-top:1px dashed var(--line)}
.goods>span{
  flex:none;position:relative;border:1px solid currentColor;line-height:1.25;letter-spacing:.12em;
  padding:2px 5px 2px 7px;font-size:16px;border-radius:3px 1px 3px 1px
}
.goods ul{display:flex;flex-wrap:wrap;list-style:none;gap:6px 0;margin:0;padding:0;min-width:0}
.goods li{position:relative;min-width:0;color:var(--ink);font-size:19px}
.goods li .rm-item-art{vertical-align:middle;margin-right:.32em}
.goods li:not(:last-child){margin-right:clamp(24px,5cqw,52px)}
.goods li:not(:last-child)::after{
  content:"";position:absolute;right:clamp(-28px,-2.65cqw,-14px);top:.7em;
  background:var(--gilt);width:4px;height:4px;transform:rotate(45deg)
}
.goods b{white-space:nowrap;margin-left:6px;color:var(--soft);font-size:17px;font-weight:400}
#ledgerRows{width:100%;border-spacing:0;text-align:right;font-size:16px;table-layout:fixed}
#ledgerRows th,#ledgerRows td{padding:5px 12px;vertical-align:top}
#ledgerRows th{font-weight:400;color:var(--gold);background:var(--sheet-bg);border-bottom:1px solid var(--line);position:sticky;top:0;z-index:1}
#ledgerRows tr+tr td{border-top:1px dashed var(--line)}
#ledgerRows tr:nth-child(even) td{background:var(--hover)}
#ledgerRows :is(td,th):first-child{text-align:center;width:62px;color:var(--soft)}
#ledgerRows :is(td,th):nth-child(2):is(:last-child,:nth-last-child(3)){text-align:left;width:52%}
.ledgerText strong{font:20px/1.4 var(--flow);color:var(--gold)}
.ledgerText p+p{margin-top:3px}
.ledgerText details{color:var(--soft);font-size:.95em}
.ledgerText summary{color:var(--gold);width:fit-content;cursor:pointer;touch-action:manipulation;padding-block:7px}
.ledgerText summary:hover{color:var(--seal)}
.ledgerText details[open]{padding-bottom:8px}
@container (max-width:655px){
  .ledgerHead{gap:10px;min-height:58px}
  #ledgerTitle{font-size:23px}
  #ledgerDate{font-size:14px}
  .ledgerSeal{width:28px;height:30px;font-size:21px}
  #turnLedger{font-size:16px}
  #ledgerRows :is(td,th){padding:8px 5px}
  #ledgerRows :is(td,th):first-child{width:36px}
  #ledgerRows :is(td,th):nth-child(2):nth-last-child(3){width:45%}
  .stones dt{font-size:15px;letter-spacing:0}
  .goods li{font-size:17px}
  .goods{padding-inline:4px}
}
@container (max-width:510px){
  #report{padding-bottom:10px}
  .ledgerHead{display:grid;grid-template-columns:auto auto 1fr auto;gap:0 9px;padding-block:9px}
  .ledgerSeal{grid-row:1/3}
  #ledgerTitle{font-size:21px;letter-spacing:.05em}
  #ledgerDate{grid-area:2/2/3/4;font-size:13px}
  .ledgerRule{grid-area:1/3;align-self:center}
  #turnLedger{grid-area:1/4/3/5;padding-inline:2px 4px;gap:6px;font-size:15px}
  .stones{grid-template-columns:1fr 1fr;padding:10px 0;row-gap:12px}
  .stones>div{gap:0}
  .stones>div:nth-child(3)::before{display:none}
  .stones dd{font-size:21px}
  .goods{padding-block:10px;min-height:auto}
  .goods>span,.goods b{font-size:15px}
  .goods li{font-size:16px}
  .goods ul{gap:4px 14px}
  .goods li:not(:last-child){margin:0}
  .goods li:not(:last-child)::after{display:none}
  #ledgerRows{font-size:14px}
  #ledgerRows :is(td,th){padding:8px 3px}
  #ledgerRows :is(td,th):first-child{width:24px}
  #ledgerRows :is(td,th):nth-child(2):nth-last-child(3){width:41%}
  .ledgerText strong{font-size:17px}
}
@container (max-width:350px){
  #ledgerDate{font-size:12px;grid-column:2/-1}
  #turnLedger{grid-row:1;min-height:34px}
  .ledgerHead{column-gap:6px}
  #ledgerTitle{font-size:20px}
  #turnLedger{font-size:14px}
  #ledgerRows :is(td,th):nth-child(2):nth-last-child(3){width:38%}
}
/* 沿用 47 的鹤影与印章，终局不需要玩家点开。 */
#finish{--vellum:#fffaf2}
[data-theme=night] #finish{--vellum:#192638}
.lastPage{
  position:relative;isolation:isolate;overflow:hidden;padding:32px 38% 32px 6%;
  background:var(--vellum);border-block:1px solid var(--line)
}
.lastPage::before{
  content:"";position:absolute;inset:0 0 0 33%;z-index:-1;
  background:var(--art-crane) center/cover no-repeat;
  mask-image:linear-gradient(90deg,transparent 2%,#000 60%)
}
[data-theme=night] .lastPage::before{filter:grayscale(.24) brightness(.8);opacity:.84;mix-blend-mode:luminosity}
.legend{display:flex;gap:18px;align-items:center}
.legend h2{font-size:clamp(38px,6cqw,52px)}
.signet{writing-mode:vertical-rl;font:16px var(--kai);letter-spacing:.08em;padding:5px 4px;color:#fff3d8;background:#a63124;box-shadow:inset 0 0 0 2px #a63124,inset 0 0 0 3px #efc69d;transform:rotate(-3deg)}
#life{margin:12px 0;color:var(--seal)}
#place,#dateOfDeath,#finish>p{color:var(--soft);font-size:16px}
#finish>p{text-align:center;letter-spacing:.15em;padding-block:14px}
@media (prefers-reduced-motion:no-preference){
  .paper:not(.still) .inset:not([hidden]){animation:ink-in .24s ease-out}
  .paper:not(.still) :is(.emblem,.face){transition:transform .26s ease-out}
  .paper:not(.still) #entries button:hover .emblem{transform:translateY(-2px) rotate(-4deg)}
  .paper:not(.still) button.person:hover .face{transform:translateY(-2px)}
}
.still :is(.sweep,.rise){animation-play-state:paused}
@container (max-width:900px){
  #entries button{font-size:20px;padding-inline:9px;min-height:62px}
  .emblem{width:44px}
  #rail{column-gap:10px}
  #book #effects{font-size:16px;gap:3px 10px}
  .person strong{font-size:22px}
}
@container (max-width:800px){
  #rail{justify-content:center}
  #book #closingTime{min-height:46px}
  #entries{gap:6px}
  #book #rail:has(#effects:not([hidden])) #entries{flex:1 0 100%;justify-content:center;border-top:1px solid var(--edge)}
  #rail:has(#effects:not([hidden])) #entries::before{display:none}
  #entries button{min-height:54px;padding-block:4px}
  #privateStory{font-size:18px;margin-block:10px}
  .chapter{padding-right:30%}
  #passage::before{opacity:.7;mask-image:linear-gradient(90deg,transparent 65%,#0002 79%,#000 90%),linear-gradient(0deg,#000 78%,transparent);mask-composite:intersect}
  #span,.perspective{font-size:14px}
}
@container (max-width:735px){
  #book #news #letter{padding-left:var(--pad)}
  #passage{display:block}
  #people{flex-flow:row wrap;align-items:stretch;padding:8px 0 5px;margin-inline:var(--pad);gap:0;background:none}
  #people::after{width:100%;height:1px;top:auto;right:0;bottom:0;background:linear-gradient(90deg,transparent,var(--gilt),transparent)}
  .person{padding:8px 12px 11px;justify-content:center;flex:1 1 175px;max-width:50%}
  .person:only-child{justify-content:start;max-width:none;padding-left:5px}
  #people .person[aria-pressed=true]{background:linear-gradient(0deg,var(--hover),transparent)}
  #people .person[aria-pressed=true]::after{inset:auto auto 1px calc(50% - 4px)}
  .chapter{padding:14px 27% 18px var(--pad)}
  #passage::before{width:100%;max-width:700px}
}
@container (max-width:610px){
  .lastPage{padding:36cqw 4% 20px;text-align:center}
  .legend{justify-content:center}
  .lastPage::before{inset:0 0 auto;height:45cqw;mask-image:linear-gradient(0deg,transparent,#000 45%);background-size:100% auto;background-position:center 12%}
  #rail{column-gap:8px}
  .chapter{padding:14px var(--pad) 18px}
  #privateStory{font-size:17px;margin-block:8px 12px}
  .perspective{font-size:14px}
  #passage::before{width:100%;height:clamp(52px,16cqw,64px);background-size:auto 375%;opacity:.77;mask-image:linear-gradient(90deg,transparent 63%,#000 83%),linear-gradient(0deg,#000 60%,transparent);mask-composite:intersect}
  #passage{overflow:clip}
}
@container (max-width:460px){
  #entries{gap:6px}
  #entries button{font-size:18px;padding-inline:5px;gap:5px}
  #entries .emblem{width:36px}
  #entries .long{display:none}
  #book #effects:not([hidden])::before,#entries::before,#rail:has(#ending[hidden]) #entries::after{display:none}
  #rail:has(#ending[hidden]) #entries{justify-content:center}
  #book #effects{font-size:15px;gap:6px;padding-block:3px}
  #rail{padding-inline:9px;column-gap:6px}
  #book #closingTime{min-height:42px}
  #notices li{font-size:15px}
  #people{margin-inline:6px}
  .person{flex-basis:50%;font-size:14px;padding-inline:4px;gap:8px}
  .person strong{font-size:20px}
  .face{width:43px}
}
@container (max-width:355px){
  #book .timestamp{font-size:14px;gap:3px}
  #book #closingHour{font-size:20px}
  #book .timestamp svg{width:28px}
  #book #effects{font-size:14px;gap:5px}
  #book #elapsed::before{margin-inline:2px 4px}
  #entries{gap:0}
  #entries small{font-size:14px;min-width:17px;line-height:18px}
  #entries button{font-size:17px;gap:4px}
  #entries .emblem{width:30px}
  #passage::before{mask-image:linear-gradient(90deg,transparent 72%,#000 86%),linear-gradient(0deg,#000 60%,transparent)}
  .perspective{font-size:13px}
  .face{width:36px}
  .person{font-size:13px}
  .person strong{font-size:19px}
  #span{font-size:13px}
  #span span:nth-child(2){margin-inline:4px}
}
@container (max-width:310px){
  #book .durationLabel{display:none}
  #book #effects span{word-spacing:-.25em}
}
/* 长信、多人和成批回执只在各自的阅读区内翻看。 */
.roster{display:contents}
.many #people,#privateStory,#receipts,#expired{
  overflow-y:auto;scrollbar-width:thin;scrollbar-color:var(--gilt) transparent;
  outline-offset:-2px
}
#privateStory{max-height:7lh;outline-offset:3px}
#passage[data-long] #privateStory{text-wrap:pretty;padding-right:.75em}
#expired{max-height:clamp(220px,40vh,320px)}
#expired{padding:6px var(--pad) 10px;font-size:17px}
#expired #notices li{grid-template-columns:max-content minmax(0,1fr) max-content;background:none;padding-block:10px}
.bell{width:44px;color:var(--gold);flex:none}
#entries [data-page=expired]:not(:hover)[aria-expanded=false]{color:var(--gold)}
#entries.crowded{gap:0}
#entries.crowded button{padding-inline:clamp(6px,1cqw,14px)}
#passage.many .chapter{padding-right:27%}
#passage.many::before{width:70%}
.many #people{
  justify-content:flex-start;max-height:254px;padding-block:6px;scroll-padding-block:6px;
  background:none
}
.many .roster{display:grid;grid-template-rows:1fr auto;min-width:0;background:linear-gradient(90deg,var(--brocade),transparent)}
.many #people::after{display:none}
#turn{display:flex;gap:10px;justify-content:center;align-items:center;border-top:1px solid var(--line);margin-inline:12px}
#turn button{display:grid;place-items:center;min-width:44px;color:var(--gold)}
#turn button::before{content:"";width:9px;height:9px;transform:rotate(45deg);border:solid currentColor;border-width:0 0 1.5px 1.5px}
#turn #next::before{transform:rotate(225deg)}
#position{color:var(--soft);font:16px/1.5 var(--kai);font-variant-numeric:tabular-nums}
@container (min-width:736px){
  .many #people .person{flex-shrink:0;min-height:78px}
  .many #people .face{width:60px}
  #passage[data-long] .chapter{padding-right:16%}
  #passage[data-long]::before{opacity:.33;width:64%}
}
@container (max-width:825px){
  #entries.crowded button{font-size:18px;padding-inline:5px;gap:4px}
  #entries.crowded :is(.emblem,.bell){width:36px}
}
@container (max-width:735px){
  #passage.many .chapter{padding-right:var(--pad)}
  #passage.many::before{width:100%;opacity:.36}
  .many .roster{display:flex;align-items:center;background:none;border-bottom:1px solid var(--line);margin-inline:6px}
  #turn{display:contents}
  #turn #prev{order:-1}
  #turn button{min-width:34px;padding:0}
  #position{display:none}
  .many #people{flex-flow:row nowrap;align-items:stretch;overflow-x:auto;margin:0;gap:4px;min-width:0;flex:1;padding:4px}
  .many #people .person{flex:0 0 auto;min-width:132px;max-width:100%;padding-inline:8px}
  #passage[data-long] #privateStory{padding-right:.5em}
}
@container (max-width:680px){
  #entries.crowded{display:grid;grid-template-columns:1fr 1fr}
  #rail #entries.crowded::before,
  #rail:has(#ending[hidden]) #entries.crowded::after{display:none}
  #entries.crowded button{min-height:47px}
}
@container (max-width:355px){
  #entries.crowded :is(.emblem,.bell){width:26px}
  #entries.crowded button{font-size:16px;padding-inline:0;gap:3px}
  #expired #notices li{grid-template-columns:max-content 1fr}
  #expired .outcome{grid-column:2}
}
@container (max-width:920px){
  #situations{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:0}
  #situations button{padding-inline:1px}
}
@container (max-width:365px){
  #situations button{font-size:13px}
}`

export const transformHTML=String.raw`<svg width="0" height="0" style="position:absolute" aria-hidden="true">
<defs>
 <linearGradient id="inkstone" x2=".1" y2="1">
   <stop stop-color="#182433"/><stop offset=".54" stop-color="#304257"/><stop offset="1" stop-color="#7393a1"/>
 </linearGradient>
 <radialGradient id="moonlight"><stop stop-color="#fffbee"/><stop offset=".82" stop-color="#fff8df"/><stop offset="1" stop-color="#f5d497"/></radialGradient>
 <symbol id="figure" viewBox="0 0 180 150">
   <circle cx="89" cy="67" r="50" fill="url(#moonlight)" opacity=".91"/>
   <circle cx="89" cy="67" r="54" fill="none" stroke="var(--thread)" stroke-width=".8" stroke-dasharray="129 9 178 24"/>
   <g fill="none" stroke="var(--thread)" stroke-width=".9">
    <path d="M27 48H55M14 52H47M135 81H174M116 87H153M10 118H174M22 123H74M65 127H129M92 132H112M77 136H98"/>
   </g>
   <path d="M88 47Q86 59 78 62Q69 69 67 82L53 101Q65 108 74 102L68 116Q91 126 116 116L109 104Q121 111 133 99Q117 92 110 71Q106 62 99 61L96 46Z" fill="url(#inkstone)"/>
   <path d="M85 67Q83 86 75 96L60 101Q74 91 79 71M101 71Q103 96 126 101Q106 101 100 92L112 116 98 117Z" fill="#202e42"/>
   <path d="M79 63Q75 89 60 98M98 62Q107 84 118 95M87 85Q82 108 79 116M93 89Q97 108 104 117" fill="none" stroke="#dbb475" stroke-width="1.05"/>
   <path d="M86 54Q80 48 85 40Q85 37 94 36Q103 35 100 49Q102 66 117 68Q139 69 149 55Q137 77 110 72Q128 80 148 72Q133 86 110 78Q103 76 98 69Q92 85 67 83Q85 78 87 61Z" fill="#1e2939"/>
   <path d="M91 39Q83 28 92 28Q100 28 97 38Z" fill="#1d2739"/>
   <path d="M85 36L106 34" stroke="#bc8643" stroke-width="1.7"/>
   <path d="M98 46Q121 64 158 51Q135 66 115 57Q138 68 162 56Q145 78 98 46M79 84Q99 81 112 87Q85 85 79 84Z" fill="#b54530"/>
   <path d="M31 111Q11 106 6 95L22 98Q18 90 4 81Q33 86 40 100L51 113M140 115Q145 101 166 91L158 101 176 98 160 112" fill="var(--rock)" opacity=".5"/>
 </symbol>
 <symbol id="thread" viewBox="0 0 200 70" fill="none">
   <path d="M1 34Q35 47 68 30T136 34T199 31M0 33Q37 37 60 32T134 31T199 32M26 45Q52 51 94 35T178 40" stroke="var(--thread)" stroke-width=".85"/>
   <path d="M0 34l7-3 7 3-7 3zM199 31l-7 3-7-3 7-3z" fill="var(--thread)"/>
 </symbol>
</defs>
</svg>
<section class="scroll" aria-label="灵兽化形">
    <span class="origin" aria-hidden="true"></span>
    <div class="left"><h2></h2><p class="under">灵兽</p></div>
    <div class="lace">
      <svg class="wave" viewBox="0 0 200 70" aria-hidden="true"><use href="#thread"/></svg>
      <span class="seal">化形</span>
    </div>
    <div class="right"><h2></h2><p class="under">独立人物</p></div>
    <svg class="person" viewBox="0 0 180 150" aria-hidden="true"><use href="#figure"/></svg>
    <p class="caption">永久化形，自此独立行动</p>
  </section>`

export function animateScroll(panel) {
  const lace = panel.querySelector('.lace')
  for (let i=0; i<17; i++) {
    const dot = document.createElement('span')
    dot.className = 'spark'
    dot.setAttribute('aria-hidden','true')
    dot.style.setProperty('--high',(20+i*17%64)+'%')
    dot.style.setProperty('--low',(10+i*37%83)+'%')
    dot.style.setProperty('--bend',(i*17%54-28)+'px')
    dot.style.setProperty('--t',(i*.052+.09)+'s')
    dot.style.width = (2+i%3)+'px'
    lace.append(dot)
  }
  panel.classList.add('play')
}

export const checkArt=String.raw`<svg width="0" height="0" aria-hidden="true" style="position:absolute">
    <filter id="print"><feTurbulence type="fractalNoise" baseFrequency=".49" numOctaves="3" result="noise"/>
      <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.75" xChannelSelector="R" yChannelSelector="G"/></filter>
    <symbol id="halo" viewBox="0 0 140 140" fill="none" stroke="currentColor">
      <circle cx="70" cy="70" r="58" stroke-dasharray="82 9.1"/>
      <circle cx="70" cy="70" r="54" stroke-width=".6"/>
      <circle cx="70" cy="70" r="49" stroke-dasharray="1 5.414" stroke-width="3"/>
      <path d="M70 3l5 9-5 9-5-9zM70 119l5 9-5 9-5-9zM3 70l9-5 9 5-9 5zM119 70l9-5 9 5-9 5z" fill="currentColor"/>
      <path d="M27 33Q70 62 113 33Q78 70 113 107Q70 78 27 107Q62 70 27 33Z" opacity=".5"/>
    </symbol>
  </svg>`

export const progressArt=String.raw`<svg aria-hidden="true" width="0" height="0" style="position:absolute;overflow:hidden">
<defs>
 <linearGradient id="feather" x1=".2" y1="0" x2=".65" y2="1">
   <stop stop-color="#ae3d2a"/><stop offset=".24" stop-color="#814137"/><stop offset=".58" stop-color="#2f2c38"/><stop offset="1" stop-color="#14243a"/>
 </linearGradient>
 <linearGradient id="sunset" x2=".33" y2="1"><stop stop-color="#b73a27"/><stop offset=".7" stop-color="#d86e4b"/><stop offset="1" stop-color="#f4c179"/></linearGradient>
 <linearGradient id="jade" x1="0" y1="0" x2=".2" y2="1">
  <stop stop-color="#93cabc"/><stop offset=".55" stop-color="#277c76"/><stop offset="1" stop-color="#18354a"/>
 </linearGradient>
 <linearGradient id="gilt"><stop stop-color="#99552c"/><stop offset=".44" stop-color="#fff1b8"/><stop offset="1" stop-color="#a55727"/></linearGradient>
 <symbol id="halo" viewBox="0 0 180 150">
  <g stroke="var(--thread)" fill="none"><circle cx="90" cy="75" r="60" stroke-dasharray="81 4 85 13 67 14 95 18"/><circle cx="90" cy="75" r="54" stroke-width="1.5" stroke-dasharray="65 146 58 71"/>
  <path d="M9 75h43m77 0h43M90 6v15m0 107v16"/></g>
  <path fill="var(--thread)" d="m90 5 5 10-5 8-5-8Zm0 122 4 8-4 8-4-8ZM23 75l7-4 7 4-7 4zm120 0 7-4 7 4-7 4z"/>
 </symbol>
 <symbol id="lotus" viewBox="0 0 180 150">
  <use href="#halo"/><circle cx="90" cy="48" r="19" fill="url(#sunset)"/>
  <g fill="url(#jade)" stroke="#f7e8ba" stroke-width="1.8">
   <path d="M90 114Q48 122 21 73Q73 73 90 114M90 114Q132 122 159 73Q107 73 90 114"/>
   <path d="M90 114Q46 105 50 44Q89 65 90 114M90 114Q134 105 130 44Q91 65 90 114"/>
   <path d="M90 115Q53 85 90 40Q127 85 90 115Z"/>
  </g>
  <path d="M90 57v47M42 119h96m-79 5h62" fill="none" stroke="var(--thread)" stroke-width="2"/>
 </symbol>
 <symbol id="pill" viewBox="0 0 180 150">
  <use href="#halo"/><path d="M51 70Q21 54 34 81L60 93M129 70Q159 54 146 81L120 93" stroke="url(#gilt)" stroke-width="7" fill="none"/>
  <path d="M69 61H111C162 93 119 117 90 115C61 117 18 93 69 61M66 105l-6 19 17-14M114 105l6 19-17-14" fill="url(#feather)" stroke="url(#gilt)" stroke-width="3"/>
  <path d="M82 34Q70 23 91 14Q84 24 95 29Q100 34 96 43M102 37Q116 30 109 18Q126 30 102 37" fill="url(#sunset)"/>
  <path d="M43 59Q76 57 90 36Q104 57 137 59L114 66H66Z" stroke="url(#gilt)" stroke-width="3" fill="url(#jade)"/>
  <circle cx="90" cy="89" r="14" fill="url(#sunset)" stroke="#edc482" stroke-width="3"/>
  <circle cx="85" cy="84" r="4" fill="#fff6db"/>
 </symbol>
 <symbol id="dual" viewBox="0 0 180 150">
  <use href="#halo"/><circle cx="90" cy="75" r="47" fill="url(#sunset)"/>
  <path d="M90 28a47 47 0 0 0 0 94a23.5 23.5 0 1 0 0-47a23.5 23.5 0 1 1 0-47" fill="url(#jade)"/>
  <circle cx="90" cy="51" r="7" fill="#f9e6b8"/><circle cx="90" cy="99" r="7" fill="#f9e6b8"/>
  <path d="M53 66Q61 53 72 52M127 84Q119 97 108 98" stroke="#f8e7b2" stroke-width="2" fill="none"/>
 </symbol>
 <symbol id="stream" viewBox="0 0 180 150">
  <use href="#halo"/><path d="M13 86C54 21 89 129 149 51C128 112 66 54 13 86" fill="url(#sunset)"/>
  <path d="M161 62C121 137 79 42 28 104C53 51 126 110 161 62" fill="url(#jade)"/>
  <circle cx="57" cy="54" r="14" fill="url(#sunset)"/><circle cx="119" cy="101" r="14" fill="url(#jade)"/>
  <path d="M75 50Q107 55 136 45l-14 10M102 108Q66 98 42 114l12-12" fill="none" stroke="var(--thread)" stroke-width="2"/>
 </symbol>
 <symbol id="gate" viewBox="0 0 180 150">
  <use href="#halo"/><circle cx="90" cy="67" r="40" fill="url(#sunset)"/>
  <path fill="url(#jade)" d="M8 109L51 64 63 72 96 20 126 82 140 65 175 109Z"/>
  <path d="M58 108L95 22 84 68 98 61 70 108M101 108l39-42-11 26 9-1-7 17" fill="#fff0cb"/>
  <path d="M14 111h144m-119 6h91m-72 6h47" stroke="var(--thread)" stroke-width="2"/>
 </symbol>
</defs>
</svg>`

// 只读本次结算。progress 为 0–100 的百分数，delta 是回执明列的百分点。
// previous 可省略，steps 只传本次已确认的连续突破序列（含终点）。
export const Progress=(() => {
'use strict'
const append=(parent,tag,cls,text)=>{
  const el=document.createElement(tag)
  el.className=cls
  if(text!=null)el.textContent=text
  parent.append(el)
  return el
}
const pct=v=>Number.isFinite(v)&&v>=0&&v<=100
const plus=v=>v>0?'+'+v:v<0?'−'+Math.abs(v):'0'
const running=new WeakMap()

function build(host,entry){
  const {name,role,previous,current,steps=[],note}=entry
  const old=previous?.realm
  const final=current.realm
  const from=previous?.progress, to=current.progress
  const across=Boolean(entry.breakthrough||steps.length||(old&&old!==final))
  const compare=!across&&old===final&&pct(from)&&pct(to)
  // 仅在两个读数同境且没有独立实得值时做显示差。不同境界的百分比不可相减。
  const delta=Number.isFinite(entry.delta)?entry.delta:
    compare&&to!==from?Number((to-from).toPrecision(12)):null
  const loss=delta<0
  const color=loss?'down':delta===0?'zero':across?'rise':delta>0?'up':'plain'
  const row=append(host,'div','cv-row cv-'+color)
  const head=append(row,'div','cv-line')
  if(name){
    const person=append(head,'span','cv-person')
    if(role)append(person,'span','cv-role',role)
    append(person,'strong','',name)
  }
  const route=append(head,'div','cv-route')
  const stops=[]
  const arrow=()=>append(route,'span','cv-arrow','→')
  const stage=(realm,progress,last)=>{
    const stage=append(route,'span','cv-stage'+(last?' cv-last':''))
    if(realm)append(stage,'span','cv-realm',realm)
    if(pct(progress))append(stage,'span','cv-percent',progress+'%')
    stops.push(stage)
  }
  const recorded=steps.length>0&&steps[steps.length-1]===final
  if(across){
    if(old){stage(old,from,false);arrow()}
    else append(route,'span','cv-leading','突破至')
    if(recorded){
      for(const step of steps.slice(0,-1)){stage(step,null,false);arrow()}
    }
    stage(final,to,true)
  }else{
    append(route,'span','cv-realm cv-same',final)
    if(compare&&from!==to){stage('',from,false);arrow()}
    stage('',to,true)
  }

  const value=append(head,'div','cv-diff')
  if(across&&old){
    const count=steps.length
    const times=count<10?'零一二三四五六七八九'[count]:count
    append(value,'span','cv-break',recorded&&count>1?'连破'+times+'境':'突破')
  }
  if(delta!==null){
    const data=append(value,'span','cv-sign')
    if(delta===0)append(data,'span','cv-unit','实得 ')
    append(data,'strong','',plus(delta))
    append(data,'span','cv-unit',' 个百分点')
  }
  if(!value.childElementCount)value.remove()
  if(!pct(to)){
    if(note)append(row,'div','cv-note',note)
    return null
  }
  const gauge=append(row,'div','cv-track')
  gauge.setAttribute('aria-hidden','true')
  const base=append(gauge,'span','cv-base')
  const change=append(gauge,'span','cv-change')
  const tip=append(gauge,'span','cv-tip')
  if(note)append(row,'div','cv-note',note)

  // 保留确切读数，即使新增区间小于一像素。菱形光点只标记位置。
  function paint(a,b){
    const left=Math.min(a,b)
    base.style.width=left+'%'
    change.style.left=left+'%'
    change.style.width=Math.abs(b-a)+'%'
    tip.style.left=b+'%'
    tip.hidden=b===0
  }
  const mark=i=>stops.forEach((el,j)=>el.classList.toggle('cv-lit',j===i))
  const settled=()=>{
    paint(compare?from:across?0:to,to)
    mark(-1)
    row.classList.remove('cv-playing')
  }
  settled()
  // 缺少旧读数的回执仅呈现落点，不重建经过。
  if(!old||!pct(from)||(!across&&(!compare||from===to)))return null
  const segments=[]
  if(across){
    segments.push([from,100])
    if(recorded)for(let i=1;i<steps.length;i++)segments.push([0,100])
    segments.push([0,to])
  }else segments.push([from,to])
  const period=segments.length>1?860:1250
  let prev=-1
  return t=>{
    const i=Math.floor(t/period)
    if(i>=segments.length){settled();return false}
    if(i!==prev){
      row.classList.add('cv-playing')
      if(across)mark(i)
      prev=i
    }
    const [a,b]=segments[i]
    const x=Math.min(1,(t%period)/period*1.3)
    paint(a,a+(b-a)*x*x*(3-2*x))
    return true
  }
}

function stop(host){
  const finish=running.get(host)
  if(finish)finish()
}
function draw(host,entries,{motion=true}={}){
  stop(host)
  host.replaceChildren()
  host.classList.add('cv-results')
  let tracks=entries.map(e=>build(host,e)).filter(Boolean)
  if(!motion||!tracks.length||matchMedia('(prefers-reduced-motion: reduce)').matches)return
  let id,start
  const finish=()=>{
    cancelAnimationFrame(id)
    for(const update of tracks)update(Infinity)
    running.delete(host)
  }
  function tick(now){
    if(!host.isConnected){finish();return}
    start??=now
    tracks=tracks.filter(update=>update(now-start))
    if(tracks.length)id=requestAnimationFrame(tick)
    else running.delete(host)
  }
  running.set(host,finish)
  id=requestAnimationFrame(tick)
}
return Object.freeze({draw,stop})
})()

function splitTime(value){
  const stamp=value.match(/^(.*?)([子丑寅卯辰巳午未申酉戌亥])时$/)
  return stamp?{date:stamp[1],hour:stamp[2]+'时'}:{date:value,hour:''}
}

function changeRow(line){
  const row=document.createElement('span')
  const m=line.match(/^(气血|灵气) ([+-][\d.]+)$/)
  if(m){
    const value=document.createElement('b')
    value.className=m[2].startsWith('-')?'loss':'gain'
    value.textContent=m[2]
    row.append(m[1]+' ',value)
  }else row.textContent=line
  return row
}

export const bannerHTML=String.raw`<div class="heading" id="timePane">
      <div class="dial" aria-hidden="true">
        <svg viewBox="0 0 100 100">
          <defs>
            <clipPath id="lens"><circle cx="50" cy="50" r="43.4"/></clipPath>
            <linearGradient id="gilt" x2=".9" y2=".65">
              <stop stop-color="#82572e"/><stop offset=".28" stop-color="#d5af6d"/>
              <stop offset=".6" stop-color="#937043"/><stop offset="1" stop-color="#c39d62"/>
            </linearGradient>
            <linearGradient id="skyWash" x2="0" y2="1">
              <stop stop-color="var(--sky)"/><stop offset="1" stop-color="var(--sky)" stop-opacity="0"/>
            </linearGradient>
            <radialGradient id="aureole">
              <stop stop-color="#fff7cc"/><stop offset="1" stop-color="#fff3be" stop-opacity="0"/>
            </radialGradient>
            <path id="petal" fill="#ed6575" d="M0 0Q-3 -1 -1 -5L0 -4L1 -5Q3 -2 0 0Z"/>
            <path id="leaf" fill="#bb3e1d" d="M0 0L-3 -2L-1.5 -2L-2 -4L-.6 -3L0 -6L1 -3L2.5 -4L1.7 -2L3 -2Z"/>
            <g id="firefly">
              <circle r="5" fill="url(#aureole)"/>
              <circle r="1.25" fill="#fffbc4" stroke="#edb94b" stroke-width=".45"/>
            </g>
            <circle id="flake" r="1.23" fill="#fff" stroke="#b9cbe3" stroke-width=".28"/>
            <path id="finial" d="M45 3.6L47 3.6L50 1L53 3.6L55 3.6L53 4L50 6L47 4Z"/>
          </defs>
          <g clip-path="url(#lens)">
            <image class="almanac" width="178" height="178"/>
            <rect class="sky-wash" width="100" height="82" fill="url(#skyWash)"/>
            <g id="orb">
              <circle class="glow" r="17" fill="url(#aureole)"/>
              <circle id="sun" r="7.2"/>
              <path id="moon" d="M3 -8A8.6 8.6 0 1 0 8 4A8.7 8.7 0 0 1 3 -8"/>
            </g>
            <g class="wisps" fill="none" stroke="#fffaf0" stroke-linecap="round">
              <path d="M20 39H46M30 36.5H54M56 34H64M61 39H81" stroke-width=".7"/>
              <path d="M36 72Q51 69 72 71T100 71M45 75H63" stroke-width="1.3"/>
            </g>
            <g class="drift">
              <g class="mote"><use/></g>
              <g class="mote"><use/></g>
              <g class="mote"><use/></g>
              <g class="mote"><use/></g>
              <g class="mote"><use/></g>
            </g>
          </g>
          <g fill="none" stroke="url(#gilt)">
            <circle cx="50" cy="50" r="43.6" stroke-width="1.3"/>
            <circle cx="50" cy="50" r="47.6" stroke-width=".85"/>
            <circle cx="50" cy="50" r="45.7" stroke-width="2.6" stroke-dasharray=".8 23.13"/>
          </g>
          <g fill="url(#gilt)">
            <use href="#finial"/><use href="#finial" transform="rotate(90 50 50)"/>
            <use href="#finial" transform="rotate(270 50 50)"/>
          </g>
        </svg>
      </div>
      <div class="place">
        <div id="region"></div>
        <h2 id="where"></h2>
        <div class="when"><span id="date"></span><strong id="hour"></strong><span id="weather"></span></div>
      </div>
    </div>`

// 单独读取当时的天气短语。解析结果只影响画面，原文原样显示。
// 先排除未发生、已结束的现象，再按单字识别，避免“雷雨已停”还剩一个“雷”。
const weatherTerm='(?:雷阵雨|雷雨|雨夹雪|雪夹雨|雨雪|风雪|风雨|风沙|沙尘暴?|沙暴|风暴|冰雹|雷声|雷电|闪电|雾霾|[大小暴骤阵微轻强狂细浓薄]?[晴阴雨雪雹雾霜雷风云沙霰霭岚霾])'
const pendingWeather=new RegExp('(?:无|没有|未见|不再|尚未|未|将有|将|欲|可能有|似要)(?:下|起|刮|降|有)?'+weatherTerm,'g')
const inactiveWeather=new RegExp(weatherTerm+'(?:已经|已|刚|渐渐|渐|初|暂|骤|尽)?(?:将至|欲来|将临|未至|未落|停歇|停了|停|歇|止|散去|散|霁|过|后|消|退)','g')
function readWeather(phrase) {
  const s=phrase.trim().split(/转为|转|渐变为|继而|随后|→/).at(-1)
    .replace(/无云|风和日丽|云开日出/g,'晴')
    .replace(/山雨欲来|[雨雪]势(?:已止|已停)|雾凇|积雪|残雪|雪山|雪地|冰雪消融|雨水节气|雨季|雪季|风平浪静|云开|沙[漠丘滩岸洲地沙]/g,'')
    .replace(pendingWeather,'').replace(inactiveWeather,'')
  const effects=[
    [/[雨霖]|淅沥/.test(s),'雨'],
    [/雪/.test(s),'雪'],
    [/[雹霰]|冰粒/.test(s),'雹'],
    [/雷|闪电|电闪/.test(s),'雷电'],
    [/[雾霭岚霾]/.test(s),'雾'],
    [/沙|扬尘|浮尘|尘暴/.test(s),'沙尘'],
    [/风/.test(s),'风'],
    [/[阴云]/.test(s),'云']
  ].filter(([on])=>on).map(([,name])=>name)
  const strength=/暴|狂|骤|倾盆|大雨|大雪|大风|强风|浓雾|大雾|瓢泼/.test(s)?1.65:
    /小雨|细雨|小雪|薄雾|微风|零星|轻风/.test(s) ? .66 : 1
  const clear=/晴|碧空|月朗|星空|星光|天清|朗月|明月/.test(s)
  return {effects,strength,clear,covered:/阴|浓云|乌云|雷雨|暴雨|暴雪|浓雾|沙尘?暴/.test(s)}
}

function linkSky(month,hour,weather,banner) {
  // 以修仙历月份试排季节。日月沿十二时辰移位，暂停阅读不会推进游戏时间。
  const season=Math.floor((month-1)/3)
  const night=hour<3||hour>=10
  const phase=night?(hour+2)%12/4:(hour-3)/6
  const x=28+44*phase, y=35-(13+[1,3,0,-3][season])*Math.sin(phase*Math.PI)
  const low=!night&&(hour===3||hour===9)
  const style=banner.style
  const set=(k,v)=>style.setProperty('--'+k,v)
  set('season',['#9bcba24d','#5599ac38','#d9a14250','#90bce05c'][season])
  set('x',x+'px')
  set('y',y+'px')
  set('sky',night?'#293856':low?'#ebba87':['#c5dccf','#afd9ea','#f1d3a1','#cedee9'][season])
  set('lighting','brightness('+(night ? .56 : low ? .9 : 1)+') saturate('+(weather.covered ? .65 : 1)+')')
  set('tint',night?'#101b42cb':low?'#fa955875':weather.covered?'#3a4d6a8c':'#fbf2cd33')
  banner.querySelector('#moon').style.display=night?'':'none'
  banner.querySelector('#sun').style.display=night?'none':''
  banner.querySelector('#orb').style.opacity=weather.covered?'.23':'1'
  banner.querySelector('.dial').toggleAttribute('data-night',night)
  const motif=['#petal','#firefly','#leaf','#flake'][season]
  for(const mark of banner.querySelectorAll('.mote use')){
    if(mark.getAttribute('href')!==motif)mark.setAttribute('href',motif)
  }
  return {season:'春夏秋冬'[season],night}
}

// 每个在视口中的横卷只占一个画布。由经过的秒数取样，停帧不补播。

export {splitTime,readWeather,linkSky}

export function parseReceipt(receipt) {
  for(const line of receipt.变化) {
    const found=/^(.+?)第([12])槽以「([^「」]+)」替换「([^「」]+)」，用时([0-9]+)时辰$/u.exec(line)
    if(found)return {name:found[1],slot:Number(found[2]),after:found[3],before:found[4],hours:found[5]}
  }
}

export const spiritArt=String.raw`<svg width="0" height="0" aria-hidden="true" style="position:absolute">
  <defs>
    <linearGradient id="brass" x1="0" y1="0" x2=".8" y2="1">
      <stop stop-color="#87522b"/><stop offset=".28" stop-color="#ffdf94"/><stop offset=".53" stop-color="#be803d"/>
      <stop offset=".77" stop-color="#ffdc94"/><stop offset="1" stop-color="#8e592a"/>
    </linearGradient>
    <linearGradient id="enamel" x1=".2" y1=".12" x2=".8" y2=".94">
      <stop stop-color="#74c2b4"/><stop offset=".44" stop-color="#286972"/><stop offset="1" stop-color="#122a44"/>
    </linearGradient>
    <linearGradient id="flame" x1=".3" y1="0" x2=".7" y2="1">
      <stop stop-color="#92f7cf"/><stop offset=".4" stop-color="#16cbb6"/><stop offset="1" stop-color="#007281"/>
    </linearGradient>
    <radialGradient id="haze"><stop stop-color="#5ee2c9" stop-opacity=".82"/><stop offset="1" stop-color="#32b8a7" stop-opacity="0"/></radialGradient>
    <radialGradient id="glint"><stop stop-color="white"/><stop offset=".19" stop-color="#cffff2"/><stop offset=".5" stop-color="#59e4d7" stop-opacity=".62"/><stop offset="1" stop-color="#59e4d7" stop-opacity="0"/></radialGradient>
    <path id="star" d="M0-8Q.9-.8 5 0Q.8.9 0 8Q-.9.7-5 0Q-.8-.8 0-8" fill="currentColor"/>
    <!-- 只有编号或没有对应图形时用抽象的菱形灵纹。 -->
    <g id="sigil" stroke-linejoin="round">
      <path d="M50 14Q54 39 84 50Q54 61 50 86Q46 61 16 50Q46 39 50 14Z" fill="url(#enamel)" stroke="url(#brass)" stroke-width="2.4"/>
      <path d="M50 25L69 50 50 75 31 50Z" stroke="#fce4ae" stroke-width="1.7"/>
      <circle cx="50" cy="50" r="9" fill="#194651" stroke="url(#brass)" stroke-width="3"/>
    </g>
  </defs>
</svg>`

export const spiritMark=String.raw`<svg class="mark" viewBox="0 0 100 100" fill="none" aria-hidden="true">
    <circle cx="50" cy="50" r="49" fill="url(#haze)" opacity=".35"/>
    <g class="halo" stroke="url(#brass)">
      <circle cx="50" cy="50" r="44" stroke-width="1"/>
      <circle cx="50" cy="50" r="40" stroke-width=".68" stroke-dasharray="27 7 21 7.83"/>
      <circle cx="50" cy="50" r="46" stroke-dasharray="1 5.02" opacity=".55"/>
      <path d="M50 1l3 5-3 5-3-5z M50 89l3 5-3 5-3-5z M1 50l5-3 5 3-5 3z M89 50l5-3 5 3-5 3z" fill="var(--gilt)" stroke="none"/>
    </g>
    <g class="object">
      <use class="body-art" href="#sigil"/>
      <g class="charged">
        <circle cx="50" cy="50" r="21" fill="url(#haze)"/>
        <use href="#star" x="50" y="50" color="#f6ffed"/>
        <use href="#star" x="70" y="65" color="var(--gilt)"/>
        <circle cx="65" cy="73" r="1.6" fill="var(--gilt)"/>
        <circle cx="35" cy="25" r="1.9" fill="var(--gilt)"/>
      </g>
      <g class="pulse">
        <circle cx="50" cy="50" r="29" fill="url(#glint)"/>
        <path d="M50 16Q51 48 78 50Q51 51 50 84Q49 51 22 50Q49 49 50 16Z" fill="#ffffeb"/>
      </g>
      <path class="sweep" pathLength="1" stroke="#ecfff1" stroke-linecap="round" stroke-width="2.6"/>
      <g class="flight">
        <circle r="24" fill="url(#glint)" opacity=".74"/>
        <g class="tongue">
          <path d="M1 15C-12 14-16 3-9-6Q-9 0-6 0C-8-9 3-11 2-20C12-10 4-6 9-3Q12-6 11-8C19 6 10 14 1 15Z" fill="url(#flame)" stroke="#197a79" stroke-width="1.1"/>
          <path d="M0 13C-8 11-8 4-3 0Q2-3 2-9C8-2 0 3 8 1Q9 10 0 13" fill="#f7ffef"/>
          <path d="M0 14Q-5 8 2 3Q5 10 0 14" fill="#f4b854"/>
          <path d="M-2 16Q-20 10-13-5M4 14Q19 7 15-3" stroke="#d39c42" stroke-width="1.3"/>
        </g>
      </g>
      <g class="motes" fill="#dcab53">
        <circle cx="6" cy="39" r="2"/><circle cx="28" cy="7" r="1.7"/>
        <circle cx="32" cy="44" r="1.55"/><circle cx="42" cy="23" r="1.2"/>
      </g>
    </g>
  </svg>`

// 每份展示用自己的清单。按 ref 取数，绝不按物名合并。
const 展示清单=(()=>{
  function goods(sample){
    return sample.panels.flatMap(panel=>panel.data.条目).map((row,i)=>{
      const def=row.定义,info=sample.details[i],stock=sample.stock[i]
      const kind=info.装备?'装备':def.形式||def.类型
      const lock=stock.剩余?'':stock.已取>=row.数量?'已取完':'已过期'
      return {row,def,info,stock,kind,lock,max:row.意图==='询问'?Math.min(1,stock.剩余):stock.剩余}
    })
  }
  // 一叠按一个 ref 计。只有试阅显式组合的批次才能共同筛选。
  function layout(items){
    const intents=new Set(items.map(t=>t.row.意图))
    const mode=intents.size===1?items[0].row.意图:'混合'
    const solo=items.length===1,large=items.length>12
    return {mode,solo,large,direct:solo||mode==='询问'}
  }
  function pageSize(view,narrow){
    if(!view.large)return 12
    if(view.mode==='询问')return narrow?12:20
    return narrow?6:12
  }
  function filter(items,{kind='全部',rank='',element='',search='',sort='',budget=null}){
    const terms=search.trim().split(/\s+/).filter(Boolean)
    const matches=items.filter(t=>
      (!rank||t.def.品质===rank)&&(!element||t.element===element)&&
      (budget==null||!t.lock&&t.row.报价!=null&&t.row.报价<=budget)&&
      terms.every(word=>t.keywords.includes(word)))
    const list=matches.filter(t=>kind==='全部'||t.kind===kind)
    const levels='凡黄玄地天'
    if(sort==='rank')list.sort((a,b)=>levels.indexOf(b.def.品质)-levels.indexOf(a.def.品质))
    if(sort==='asc'||sort==='desc'){
      const key=sort==='asc'?1:-1
      list.sort((a,b)=>{
        const x=a.row.报价,y=b.row.报价
        return x==null||y==null?Number(x==null)-Number(y==null):key*(x-y)
      })
    }
    return {list,matches}
  }
  function order(items,cart){
    let total=0,priced=0,pending=0
    const lines=[]
    for(const item of items){
      const {row,max}=item
      const n=cart.get(row.ref)
      if(!n)continue
      if(!Number.isInteger(n)||n<1||n>max)throw Error('请核对可选数量')
      const buy=row.意图==='购买'
      const price=buy&&row.报价!=null?row.报价*n:null
      if(price!=null){total+=price;priced++}
      else if(buy)pending++
      const suffix=row.意图==='询问'?'的详情':row.数量>1?n+' 份':''
      const marker='【展示 '+row.ref+'】'
      const text='我想'+row.意图+'「'+row.定义.名称+'」'+suffix+marker+'。'
      lines.push({item,n,price,text,marker})
    }
    return {lines,total,priced,pending}
  }

  // 只撤回自己先前写入且仍完整的句子。玩家改写过的意向留在原处，由本人核对。
  function revise(value,previous,lines){
    for(const sentence of previous){
      const pos=value.indexOf(sentence)
      if(pos===-1)continue
      const start=pos>0&&value[pos-1]==='\n'?pos-1:pos
      value=value.slice(0,start)+value.slice(pos+sentence.length)
    }
    const written=[]
    for(const {text,marker} of lines){
      if(value.includes(marker))continue
      value+=(value?'\n':'')+text
      written.push(text)
    }
    return {value,written,skipped:lines.length-written.length}
  }
  return {goods,layout,pageSize,filter,order,revise}
})()

// 沿用自定义开局的星轨窗。展示和交割共用同一份画面，由调用方另配操作和注记。
const 物品图鉴=(()=>{
  const fmt=n=>n.toLocaleString('zh-CN')
  const esc=s=>String(s??'').replace(/[<>&"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const text=v=>Array.isArray(v)?v.map(text).join('、'):typeof v==='object'&&v?
    Object.entries(v).map(([key,x])=>key+' '+text(x)).join('　'):String(v)
  const number=s=>esc(s).replace(/[+-]?\d[\d,.]*%?/g,'<strong>$&</strong>')
  const icon=(x,size)=>RemakeIcons.icon(x,{size})
  const elements=['金','木','水','火','土']
  const sum=x=>Object.values(x).reduce((n,v)=>n+v,0)
  // 图鉴沿用开局的星轨、品阶和五行比例。受损装备只按实有效值绘制色带。
  const tones={金:'#b58946',木:'#43967b',水:'#488bc4',火:'#cc5841',土:'#a57254',混沌:'#936da5'}
  function essence(x,info){
    const values=info.实际精华||x.五行精华
    if(!values)return ''
    const parts=elements.filter(k=>values[k]>0)
    const full=sum(x.五行精华),actual=sum(values)
    const title=actual===full?'五行精华':'实有精华 '+fmt(actual)+' / '+fmt(full)
    return '<div class="essenceLine"><span>'+title+'</span><div><div class="essenceBand" aria-hidden="true">'+
      parts.map(k=>'<i style="flex:'+Number(values[k])+';background:'+tones[k]+'"></i>').join('')+
      '</div><div class="essenceKeys">'+parts.map(k=>'<span><i style="background:'+tones[k]+'"></i>'+k+' '+fmt(values[k])+'</span>').join('')+'</div></div></div>'
  }
  function effects(x,info){
    const list=[]
    if(info.词条?.length)for(const [,s] of info.词条)list.push([s,''])
    else for(const k of ['效果','触发效果'])if(x[k])list.push([text(x[k]),''])
    if(info.代价说明)list.push([info.代价说明,'loss'])
    else for(const k of ['代价','副作用'])if(x[k])list.push([k+'　'+text(x[k]),'loss'])
    for(const k of ['生产特长','生产词条','内容'])if(x[k])list.push([k+'　'+text(x[k]),''])
    return list
  }
  function create(solo=false){
    const root=document.createElement(solo?'article':'dialog')
    root.id='dialog'
    root.setAttribute('aria-labelledby','itemName')
    root.innerHTML=`
      <div class="glassHead">
        <button class="dismiss close" aria-label="关闭物品详情" autofocus>
          <svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
        </button>
      </div>
      <div class="glassBody" tabindex="0">
        <section class="treasure">
          <div class="treasureSky">
            <div class="grandSeal" aria-hidden="true">
              <svg viewBox="0 0 170 148" class="starTracks" fill="none" stroke="currentColor">
                <circle cx="85" cy="74" r="68" stroke-dasharray="1 5"/><circle cx="85" cy="74" r="65" stroke-width=".55"/>
                <ellipse cx="85" cy="74" rx="89" ry="32" transform="rotate(-32 85 74)" stroke-width=".7"/>
                <path fill="currentColor" stroke="none" d="M18 92Q19 100 27 101 19 102 18 110 17 102 9 101 17 100 18 92M142 20Q143 29 152 30 143 31 142 40 141 31 132 30 141 29 142 20M128 122l3 4-3 4-3-4Z"/>
              </svg>
              <i class="relic" id="seal"></i>
            </div>
            <div class="treasureTitle"><div id="rank"></div><h4 id="itemName"></h4><span id="form"></span></div>
          </div>
          <div class="treasureBody" id="facts"></div>
        </section>
      </div>
      <div class="treasureFoot" id="purchase"></div>`
    return root
  }
  function draw(dialog,{def:x,info,row},note){
    const $=id=>dialog.querySelector("#"+id)
    const element=RemakeIcons.ref(x).element
    const category=info.装备?'装备':x.类型
    const type=[info.装备&&x.类型,x.子类||x.形式].filter(Boolean).join(' · ')
    dialog.querySelector('.treasure').dataset.rank=x.品质||''
    $('seal').innerHTML=icon(x,120)
    $('itemName').textContent=x.名称
    $('rank').innerHTML=(x.品质?'<b>'+esc(x.品质)+'品</b>':'')+(x.大境界?esc(x.大境界)+'<i></i>':'')+esc(category)
    $('form').innerHTML=esc(type)+(tones[element]?(type?'<i></i>':'')+'<span class="elementSign" style="--ess:'+tones[element]+'">'+element+'</span>':'')
    const stats=Object.entries(x.攻击动作??{})
    if(x.消耗!=null)stats.push(['消耗',text(x.消耗)])
    const condition=row.完整度??x.完整度
    if(condition!=null)stats.push(['完整度',condition+'% '+(info.状态||'')])
    const lines=effects(x,info)
    const heading=info.装备?'装备效果':x.类型==='工具'?'生产加成':x.类型==='典籍'?'典籍内容':'使用效果'
    $('facts').innerHTML=(stats.length?'<dl class="treasureStats">'+stats.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>':'')+
      (lines.length?'<h5>'+heading+'</h5><ul>'+lines.map(([s,cls])=>'<li class="'+cls+'">'+number(s)+'</li>').join('')+'</ul>':'')+
      essence(x,info)+(x.描述?'<p class="flavour">'+esc(x.描述)+'</p>':'')+
      '<div class="origin"><span>'+esc(note)+'</span></div>'
    return $("facts").querySelector(".origin")
  }
  return {create,draw,fmt,esc,text,number,icon,elements,sum,effects}
})()

export {展示清单,物品图鉴}

// 一份 scene 对应一次净结算。逐笔保留原序和出处，不把同名物品合并。
const 读取交割=({panel,details=[]})=>{
  const goods=[],notes=[]
  let money=null
  const lines=panel?.data?.变化
  if(panel?.type==='scene'&&panel.data?.标题==='资产变动'&&Array.isArray(lines)){
    lines.forEach((text,index)=>{
      if(typeof text!=='string'||!text.trim())return
      const pay=text.match(/^(?:与(.+?)结算，)?灵石 ([+-]\d+)，余额 (\d+)$/)
      if(pay&&!money){
        money={who:pay[1],delta:BigInt(pay[2]),balance:BigInt(pay[3])}
        return
      }
      const match=text.match(/^(交割获得|移出|从([^「」]+)收取|交给([^「」]+))「([^「」]+)」(?:×([1-9]\d*))?$/)
      if(!match){
        notes.push(text)
        return
      }
      const [,action,from,to,name,count]=match
      const detail=details?.[index]
      const attached=detail?.line===text&&detail.def?.名称===name&&detail.info
      goods.push({index,name,count:BigInt(count??1),incoming:action==='交割获得'||!!from,who:from||to,
        detail:attached?detail:null})
    })
  }
  return {goods,money,notes}
}

// 只认 manage_inventory 的已知摘要。收转方向从玩家视角读，未识别的变化原样保留。
const 行囊变动=(()=>{
  function parse(text){
    const gain=text.match(/^(采集|探索|任务奖励|战利品|剧情发放)获得「([^「」]+)」(?:×([1-9]\d*))?$/)
    const move=text.match(/^(丢弃|从([^「」]+)收取|交给([^「」]+))「([^「」]+)」(?:×([1-9]\d*))?$/)
    if(gain||move){
      const op=gain?'获得':move[2]?'收取':move[3]?'交给':'丢弃'
      const incoming=op==='获得'||op==='收取'
      const count=BigInt((gain?gain[3]:move[5])??1)
      return {op,source:gain?.[1],who:move?.[2]||move?.[3],name:gain?gain[2]:move[4],
        delta:incoming?count:-count}
    }
    const wear=text.match(/^([^「」]+)穿戴「([^「」]+)」(，原装备留在背包)?$/)
    if(wear)return {op:'穿戴',slot:wear[1],name:wear[2],replaced:!!wear[3]}
    const off=text.match(/^从([^「」]+)卸下「([^「」]+)」$/)
    if(off)return {op:'卸下',slot:off[1],name:off[2]}
    const salvage=text.match(/^拆解「([^「」]+)」，回收([^，。]+)品回炉精粹一份$/)
    if(salvage)return {op:'拆解',name:salvage[1],grade:salvage[2]+'品',result:'回炉精粹'}
    return {op:'原文'}
  }
  const valid=n=>Number.isSafeInteger(n)&&n>=0
  function rows({panel,details}){
    const data=panel?.data
    if(panel?.type!=='scene'||data?.标题!=='物品变动'||!Array.isArray(data.变化))return []
    const result=[]
    data.变化.forEach((text,index)=>{
      if(typeof text!=='string'||!text.trim())return
      const row={text,index,...parse(text)}
      result.push(row)
      const d=details?.[index]
      if(!row.name||d?.line!==text||d.item?.def?.名称!==row.name||!d.item.info)return
      row.item=d.item
      if(row.replaced&&d.previous?.def?.名称&&d.previous.info)row.previous=d.previous
      if(row.op==='拆解'&&d.product?.def?.名称===row.result&&d.product.info&&
        d.product.def.大境界+d.product.def.品质+'品'===row.grade)row.product=d.product
      if(valid(d.before)&&valid(d.after)&&BigInt(d.after)-BigInt(d.before)===row.delta){
        row.before=d.before
        row.after=d.after
        if(valid(d.stack))row.stack=d.stack
      }
    })
    return result
  }
  // 只有逐项读数首尾相接、且同属一次结算中的同一堆叠，才合写一条行迹。
  function continuous(list){
    const first=list[0]
    return list.length>1&&list.length<=4&&first.stack!=null&&list.every((r,i)=>
      r.stack===first.stack&&r.name===first.name&&(i===0||list[i-1].after===r.before))
  }
  return {rows,continuous}
})()

export function drawBill(target,panel,el){
  const paint=(sample,q,{el,link,inspect:show})=>{
  const fmt=n=>n.toLocaleString('zh-CN')
  const record=读取交割(sample)
  function inspect(item){
    const verb=item.incoming?'收到':'交出'
    const actor=item.who?(item.incoming?'从'+item.who+'收取':'交给'+item.who):verb
    show(item.detail,actor+' × '+fmt(item.count),item.incoming?'in':'out',item.index+1)
  }
  function goodsLine(item){
    const {name,detail,count}=item
    const row=el(detail?'button':'div','goods')
    const def=detail?.def
    row.innerHTML=RemakeIcons.icon(def||{名称:name},{size:48})
    const titles=el('span','titles')
    const title=el('span','name',name)
    title.append(el('b','amount','×'+fmt(count)))
    titles.append(title)
    if(def){
      const meta=[def.品质&&def.品质+'品',def.大境界,def.子类||def.形式||def.类型].filter(Boolean)
      if(meta.length)titles.append(el('small','grade',meta.join(' · ')))
      row.setAttribute('aria-haspopup','dialog')
      row.dataset.item=String(item.index+1)
      row.onclick=()=>inspect(item)
    }
    row.append(titles)
    return row
  }
  function moneyLine(money){
    const {delta,balance,who}=money
    const row=el('div','money')
    if(who)row.append(el('span','party','与'+who+'结算'))
    const change=el('span','stones')
    change.innerHTML=RemakeIcons.icon(null,{kind:'灵石',type:'灵石',size:29})
    change.append('灵石',el('b',delta>0?'gain':delta<0?'loss':'',(delta>0?'+':'')+fmt(delta)))
    const rest=el('span','balance','结余')
    rest.append(el('b','',fmt(balance)))
    row.append(change,rest)
    return row
  }
  function drawBill(expanded){
    const {goods,money,notes}=record
    const bill=target
    bill.replaceChildren()
    bill.hidden=!goods.length&&!money&&!notes.length
    if(bill.hidden)return
    const one=goods.length===1
    const groups=[]
    for(const item of goods){
      let group=groups.find(g=>g.incoming===item.incoming&&g.who===item.who)
      if(!group){
        group={incoming:item.incoming,who:item.who,rows:[]}
        groups.push(group)
      }
      group.rows.push(item)
    }
    bill.className=one?'one':!goods.length?'coins':groups.length>1?'exchange':'batch'
    const flow=el('div','flow')
    if(goods.length)bill.append(flow)
    for(const {rows,incoming,who} of groups){
      const group=el('div','portion '+(incoming?'in':'out'))
      const label=el('span','direction',incoming?'收到':'交出')
      const list=el('div','inventory')
      if(who&&who!==money?.who)list.append(el('span','partner',(incoming?'来自':'交给')+who))
      const items=rows.map(goodsLine)
      list.append(...items)
      if(rows.length>4){
        const toggle=el('button','turn')
        const spread=open=>{
          for(const item of items.slice(4))item.hidden=!open
          toggle.textContent=open?'收起':'展开 '+(rows.length-4)+' 项'
          toggle.setAttribute('aria-expanded',String(open))
        }
        toggle.onclick=e=>{
          const open=toggle.getAttribute('aria-expanded')!=='true'
          spread(open)
          link('more',open?'1':null)
          if(open&&e.detail===0)items.slice(4).find(row=>row.matches('button'))?.focus()
          if(!open)toggle.scrollIntoView({block:'nearest'})
        }
        spread(expanded)
        list.append(toggle)
      }
      group.append(label,list)
      flow.append(group)
    }
    if(money)bill.append(moneyLine(money))
    for(const text of notes)bill.append(el('p','note',text))
  }
  const item=record.goods.find(g=>String(g.index+1)===q.get('item')&&g.detail)
  drawBill(q.get('more')==='1'||item?.index>=4)
  if(item)inspect(item)
}
  paint({panel},new URLSearchParams(),{el,link:()=>{}})
}

export function drawChanges(target,panel,el){
  const paint=(sample,q,{el,link,inspect})=>{
  const root=target
  const rows=行囊变动.rows(sample)
  root.replaceChildren()
  root.hidden=!rows.length
  if(!rows.length)return

  const fmt=n=>n.toLocaleString('zh-CN')
  const tone=n=>n>0?'in':n<0?'out':'neutral'
  const signed=n=>(n>0?'+':'−')+fmt(n>0?n:-n)
  const delta=n=>el('b','delta '+tone(n),signed(n))
  const stamp=(word,color)=>el('span','mark '+color,word)
  const requested=q.get('item')
  let reveal
  function titleFor(row){
    if(row.source)return row.source
    if(row.op==='收取')return '从'+row.who+'收取'
    if(row.op==='交给')return '交给'+row.who
    return row.op
  }
  function goods(name,detail,key,note,color,fallback=''){
    const tag=el(detail?'button':'div','object')
    tag.innerHTML=RemakeIcons.icon(detail?.def||{名称:name},{size:60})
    const words=el('span','words')
    words.append(el('span','itemName',name))
    if(detail){
      const {def,info}=detail
      const grade=[def.品质&&def.品质+'品',def.大境界].filter(Boolean).join(' · ')
      const kind=def.子类||def.形式||def.类型
      const infoLine=el('small','feature',grade)
      if(kind)infoLine.append(el('span',grade?'category':'',(grade?' · ':'')+kind))
      if(info.完整度!=null){
        const pct=el('span',info.完整度<80?'damaged':'','完整度 '+fmt(info.完整度)+'%')
        words.append(infoLine,pct)
      }else if(infoLine.textContent)words.append(infoLine)
      tag.dataset.item=String(key)
      tag.setAttribute('aria-haspopup','dialog')
      tag.onclick=()=>inspect(detail,note,color,key)
      if(String(key)===requested)reveal=tag.onclick
    }else if(fallback)words.append(el('small','feature',fallback))
    tag.append(words)
    return tag
  }
  function stock(before,after){
    const box=el('span','count')
    box.append(el('span','','行囊'),el('b','',fmt(before)),el('span','to','→'),el('b',tone(after-before),fmt(after)))
    return box
  }

  // 同一叠只画一次图鉴。动作数和物品数量分开，留出精确的起止库存。
  function sequence(){
    const first=rows[0],last=rows.at(-1)
    const head=el('div','summary')
    const label='行囊 '+fmt(first.before)+' → '+fmt(last.after)
    head.append(goods(first.name,first.item,first.index+1,label,tone(last.after-first.before)),stock(first.before,last.after))
    const steps=el('ol','route')
    for(const row of rows){
      const part=el('li',tone(row.delta))
      part.append(el('span','',titleFor(row)),delta(row.delta))
      steps.append(part)
    }
    root.append(head,steps)
  }
  function move(row){
    const entry=el('div','movement')
    const {name,item,index,op,who}=row
    const dir=tone(row.delta)
    const action=el('div','action')
    if(who){
      action.append(stamp(op,dir),el('span','party',who))
    }else action.append(stamp(titleFor(row),dir))
    const label=titleFor(row)+' '+signed(row.delta)
    const amount=el('div','amount')
    amount.append(delta(row.delta))
    if(row.after!=null)amount.append(stock(row.before,row.after))
    entry.append(action,goods(name,item,index+1,label,dir),amount)
    return entry
  }
  function pair(row){
    const {name,index,slot,item,op}=row
    const pair=el('div','pair')
    function side(word,color,object){
      const side=el('div','side')
      side.append(stamp(word,color),object)
      return side
    }
    if(op==='穿戴'&&!row.previous){
      pair.classList.add('plain')
      pair.append(side('穿戴','in',goods(name,item,index+1,slot+'穿戴','in')),
        el('span','slot',slot+(row.replaced?' · 原装备留在背包':'')))
      return pair
    }
    const bridge=el('div','bridge',slot||'')
    bridge.append(el('i','shaft'))
    if(op==='穿戴'){
      const old=row.previous
      pair.append(side('入囊','neutral',goods(old.def.名称,old,(index+1)+'-old','从'+slot+'换下，已收入行囊','neutral')),
        bridge,side('穿戴','in',goods(name,item,index+1,slot+'穿戴','in')))
    }else if(op==='卸下'){
      const empty=el('div','empty')
      empty.innerHTML=RemakeIcons.icon(null,{empty:true,type:slot,size:52})
      empty.append(el('span','','空置'))
      pair.append(side('卸下','neutral',goods(name,item,index+1,'从'+slot+'卸下，已收入行囊','neutral')),bridge,empty)
    }else{
      const result=goods(row.result,row.product,(index+1)+'-new','拆解「'+name+'」回收 ×1','in',row.grade)
      result.querySelector('.itemName').append(el('b','yield in','×1'))
      pair.append(side('拆解','out',goods(name,item,index+1,'已拆解','out')),bridge,side('回收','in',result))
    }
    return pair
  }
  if(行囊变动.continuous(rows)){
    root.className='chain'
    sequence()
  }else{
    root.className=rows.length===1?'single':'multiple'
    const list=el('ol','operations')
    const parts=rows.map(row=>{
      const part=el('li','operation')
      if(row.op==='原文')part.append(el('span','original',row.text))
      else part.append(row.delta!=null?move(row):pair(row))
      return part
    })
    list.append(...parts)
    root.append(list)
    const limit=4
    if(parts.length>limit){
      const rest=parts.slice(limit)
      const toggle=el('button','turn')
      function expand(open){
        for(const part of rest)part.hidden=!open
        toggle.textContent=open?'收起':'展开 '+fmt(rest.length)+' 项'
        toggle.setAttribute('aria-expanded',String(open))
      }
      toggle.onclick=e=>{
        const open=toggle.getAttribute('aria-expanded')!=='true'
        expand(open)
        link('more',open?'1':null)
        if(open&&e.detail===0)rest[0].querySelector('button')?.focus()
        if(!open)toggle.scrollIntoView({block:'nearest'})
      }
      expand(q.get('more')==='1'||rest.some(part=>[...part.querySelectorAll('[data-item]')].some(b=>b.dataset.item===requested)))
      root.append(toggle)
    }
  }
  reveal?.()
}
  paint({panel},new URLSearchParams(),{el,link:()=>{}})
}

// 只读当前候选的公开回执。编号行动的耗时与收益由正文原位显示。
export function drawEnding(panels,root){
  const $=id=>root.getElementById(id)
  const data=panels.end?.data
  const effects=[],notices=[]
  for(const line of data?.变化??[]){
    if(typeof line!=='string'||!line.trim())continue
    const expired=line.match(/^委托「(.+)」逾期，未发奖。$/)
    if(!expired){
      effects.push(changeRow(line))
      continue
    }
    const row=document.createElement('li')
    const stamp=document.createElement('span')
    stamp.className='stamp'
    stamp.textContent='逾期'
    const title=document.createElement('span')
    title.textContent='委托「'+expired[1]+'」'
    const outcome=document.createElement('span')
    outcome.className='outcome'
    outcome.textContent='未发放奖励'
    row.append(stamp,title,outcome)
    notices.push(row)
  }
  $('effects').replaceChildren(...effects)
  $('effects').hidden=!effects.length
  $('notices').replaceChildren(...notices)
  $('notices').hidden=!notices.length

  // 普通跨时辰有经过时间。单独追加的逾期回执也有时地，但没有经过时间。
  const elapsed=data?.经过时间
  $('closingTime').hidden=!elapsed
  if(elapsed){
    const {date,hour}=splitTime(data.时间??'')
    const start=splitTime(panels.start?.data?.时间??'')
    const changedDay=Boolean(start.date&&date&&date!==start.date)
    $('closingDay').hidden=!changedDay
    $('closingDay').textContent=changedDay?date.replace(/^修仙历\d+年/,''):''
    $('closingHour').textContent=hour
    $('closingTime').dataset.sky=/^[戌亥子丑寅]时$/.test(hour)?'night':'day'
    $('elapsed').textContent='历时 '+elapsed
  }
  $('ending').hidden=!elapsed&&!effects.length&&!notices.length
}

// 图册按题材选画。未知题材用末格飞燕，保留候选原有的题材名。
const illustrations=[
  '灵气潮汐','航路异闻','妖兽异动',
  '素材奇遇','民间悬赏','坊市集会',
  '秘境传闻','通缉逃犯','宝物现世',
  '古迹奇谭','市井见闻'
]
function rumorDate(stamp){
  if(!stamp?.年 || !stamp.月 || !stamp.日)return ''
  return '修仙历'+stamp.年+'年'+stamp.月+'月'+stamp.日+'日'
}
function rumorText({text,title,origin}){
  const raw=typeof text==='string'?text.trim():''
  const prefix=origin+'·'+title+'。'
  return origin && title && raw.startsWith(prefix)?raw.slice(prefix.length).trim():raw
}
function firstLine(text){
  // 先在自然停顿处收笔，窄屏再由容器做单行截断。
  const chars=Array.from(text)
  const end=chars.findIndex((ch,i)=>i>=10 && '。，！？；\n'.includes(ch))
  if(chars.length<=24 && (end<0 || end===chars.length-1))return text
  const count=end<0?24:Math.min(end,24)
  return chars.slice(0,count).join('')+'……'
}
// 合卷用上方图签开合。只有独立短笺需要题内的摘句与展读按钮。
function paintRumor(root,card){
  const get=id=>root.querySelector('#'+id)
  const body=card?rumorText(card):''
  root.hidden=!body
  if(!body)return ''
  const {title,origin,kind,scope,published}=card
  const index=illustrations.indexOf(kind)
  const slot=index<0?11:index
  root.style.setProperty('--ink-x',(slot%3)*50+'%')
  root.style.setProperty('--ink-y',Math.floor(slot/3)*100/3+'%')
  get('headline').textContent=title||'坊间传闻'
  get('origin').textContent=origin||''
  get('topic').textContent=[kind,scope].filter(Boolean).join(' · ')
  get('account').textContent=body
  get('published').textContent=rumorDate(published)
  return body
}

export {rumorDate,paintRumor}

export const bookHTML=String.raw`<div id="book" aria-label="楼末合卷" role="group" hidden>
        <div id="rail">
          <div id="ending" aria-label="楼末落点" hidden>
            <div id="closingTime" hidden>
              <div class="timestamp">
                <svg viewBox="0 0 52 36" fill="none" stroke-linecap="round" aria-hidden="true">
                  <g class="dayMark">
                    <circle cx="24" cy="13" r="8" fill="#c34b31"/>
                    <path d="M4 12q3-1 5 1 1-3 4-3M36 6q2-1 4 1 1-2 3-2" stroke="var(--gold)" stroke-width="1.3"/>
                  </g>
                  <g class="nightMark">
                    <path d="M27 3a9 9 0 1 0 7 13A10 10 0 0 1 27 3Z" fill="var(--moonlight)"/>
                    <path d="m34 3 1 3 3 1-3 1-1 3-1-3-3-1 3-1ZM13 9l.7 1.8 1.8.7-1.8.7L13 14l-.7-1.8-1.8-.7 1.8-.7Z" fill="var(--moonlight)"/>
                  </g>
                  <path d="m4 25 9-7 5 3 5-4 9 6 7-4 10 6Z" fill="var(--ridge)" opacity=".58"/>
                  <path d="m3 26 7-4 5 2 6-3 4 2 11-9 3 4 2-1 8 9Z" fill="var(--ridge)"/>
                  <path d="M2 26h48M7 30h13m4 0h15m-21 4h11" stroke="var(--gold)" stroke-width="1.1"/>
                </svg>
                <span id="closingDay" hidden></span>
                <strong id="closingHour"></strong>
                <span id="elapsed"></span>
              </div>
            </div>
            <div id="effects" hidden></div>
            <ul id="notices" aria-label="委托逾期" hidden></ul>
          </div>
          <div id="entries" role="group" aria-label="本楼可查阅内容">
            <button type="button" data-page="expired" aria-controls="expired">
              <svg class="bell" viewBox="0 0 48 46" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
                <path d="M22 7C12 3 19 0 24 6c5-6 12-3 2 1m-2-1v5M9 32q4-3 4-12c0-13 22-13 22 0q0 9 4 12" stroke-width="1.8"/>
                <path d="M8 34q16-7 32 0c-3 6-29 6-32 0Z" fill="var(--sizing)" stroke-width="1.6"/>
                <path d="M14 18q10-5 20 0M13 26q11-5 22 0M19 11l-2 13m12-13 2 13M24 24v10"/>
                <path d="M19 35q5-5 10 0-5 6-10 0Zm5 3v5l-4-2m4 2 4-2" fill="var(--seal)" stroke="var(--seal)"/>
              </svg>
              委托逾期<small id="countExpired"></small>
            </button>
            <button type="button" data-page="report" aria-controls="report">
              <span class="emblem" aria-hidden="true"></span><span><span class="long">交割</span>回执</span><small id="countReport"></small>
            </button>
            <button type="button" data-page="away" aria-controls="away">
              <span class="emblem" aria-hidden="true"></span>别处近况<small id="countAway"></small>
            </button>
            <button type="button" data-page="news" aria-controls="news">
              <span class="emblem" aria-hidden="true"></span>坊间传闻
            </button>
          </div>
        </div>
        <section id="expired" class="leaf inset" aria-label="逾期委托明细" hidden></section>
        <section id="report" class="leaf inset" aria-label="交割账单" hidden>
          <header class="ledgerHead">
            <span class="ledgerSeal" aria-hidden="true">账</span>
            <h2 id="ledgerTitle">本楼收支</h2>
            <span id="ledgerDate"></span>
            <span class="ledgerRule" aria-hidden="true"></span>
            <button type="button" id="turnLedger" aria-controls="receipts">逐笔明细</button>
          </header>
          <div id="receipts" role="region" aria-labelledby="ledgerTitle">
            <div id="ledgerTotals"></div>
            <table id="ledgerRows" aria-label="按交割顺序排列的明细" hidden></table>
          </div>
        </section>
        <section id="away" class="leaf" aria-label="别处近况" hidden>
          <div id="passage" class="inset">
            <div class="roster">
              <div id="people" role="group" aria-label="近况人物"></div>
              <div id="turn" hidden>
                <button type="button" id="prev" aria-label="上一位人物" aria-controls="people privateStory"></button>
                <span id="position"></span>
                <button type="button" id="next" aria-label="下一位人物" aria-controls="people privateStory"></button>
              </div>
            </div>
            <div class="chapter" aria-live="polite" aria-atomic="true">
              <div id="span"></div>
              <div id="privateStory" role="region"></div>
              <p class="perspective">
                <svg aria-hidden="true" viewBox="0 0 28 18" fill="none" stroke="currentColor" stroke-width="1.4">
                  <path d="M1 9Q14-6 27 9Q14 24 1 9ZM5 3l3 2M23 3l-3 2"/>
                  <circle cx="14" cy="9" r="4.5"/><circle cx="14" cy="9" r="1.4" fill="currentColor"/>
                </svg>
                读者所见<span>主角未必知情</span>
              </p>
            </div>
          </div>
        </section>
        <div id="news" class="leaf" hidden>
          <section id="rumor" aria-label="坊间传闻" hidden>
            <div id="unroll" class="fullText">
              <span class="imprint">传闻</span>
              <span id="headline"></span>
              <span class="thread" aria-hidden="true"></span>
              <span class="source"><span id="origin"></span><span id="topic"></span></span>
              <span class="vignette" aria-hidden="true"></span>
            </div>
            <div id="letter">
              <p id="account"></p>
              <footer>
                <span id="published"></span>
                <span class="unheard">真伪未明 · 主角尚未听闻</span>
              </footer>
            </div>
          </section>
        </div>
        <section id="finish" aria-label="此世结局" hidden>
          <div class="lastPage">
            <div class="legend"><h2 id="name"></h2><span class="signet">此世已终</span></div>
            <p id="life"></p><p id="place"></p><p id="dateOfDeath"></p>
          </div>
          <p>轮回尚未开放</p>
        </section>
      </div>`

function line(tag,text){
  const element=document.createElement(tag)
  element.textContent=text
  return element
}

// 只用当楼回执。约定报酬、交付要求和报价留在原文，不能当成已经收付的钱物。
export function renderLedger(root,panels){
  const get=id=>root.querySelector('#'+id)
  const totals=get('ledgerTotals'),table=get('ledgerRows'),turn=get('turnLedger')
  const money=[],received=new Map(),given=new Map()
  const rows=panels.map(({data,type})=>{
    const title=data.标题==='资产变动'||data.标题==='物品变动'?'':data.标题
    const row={title,lines:[],terms:[]}
    for(const text of data.变化??[]){
      if(type==='quest' && /^(委托方|目标|进展|交付|期限|交物|约定报酬) · /.test(text)){
        row.terms.push(text)
        continue
      }
      const payment=text.match(/^(?:(与.+结算)，)?灵石 ([+-]\d+)，余额 (\d+)$/)
      if(payment && !row.payment){
        row.payment={amount:BigInt(payment[2]),balance:BigInt(payment[3])}
        money.push(row.payment)
        if(payment[1])row.lines.push(payment[1])
        continue
      }
      row.lines.push(text)
      const item=text.match(/^(交割获得|委托奖励获得|获得|从.+收取|移出|上交|交给.+|丢弃)「([^「」]+)」(?:×(\d+))?$/)
      if(!item)continue
      const [,verb,name,count]=item
      const list=/获得$|收取$/.test(verb)?received:given
      list.set(name,(list.get(name)??0)+Number(count??1))
    }
    return row
  })
  const number=n=>n.toLocaleString('zh-CN')
  function amount(tag,n){
    const el=line(tag,(n>0?'+' : '')+number(n))
    el.className=n>0?'gain':n<0?'loss':''
    return el
  }
  function stones(){
    let income=0n,outgo=0n
    for(const {amount} of money){
      if(amount>0)income+=amount
      else outgo+=amount
    }
    const list=document.createElement('dl')
    list.className='stones'
    for(const [caption,figure] of [
      ['灵石收入',amount('dd',income)],['灵石支出',amount('dd',outgo)],
      ['收支净额',amount('dd',income+outgo)],['灵石结余',line('dd',number(money.at(-1).balance))]
    ]){
      const col=document.createElement('div')
      col.append(line('dt',caption),figure)
      list.append(col)
    }
    return list
  }
  function goods(caption,items,color){
    const group=document.createElement('div')
    group.className='goods '+color
    const list=document.createElement('ul')
    for(const [name,count] of items){
      const item=line('li',name)
      item.insertAdjacentHTML('afterbegin',RemakeIcons.icon({名称:name},{size:25}))
      item.append(line('b','×'+number(count)))
      list.append(item)
    }
    group.append(line('span',caption),list)
    return group
  }
  totals.replaceChildren()
  if(money.length)totals.append(stones())
  if(received.size)totals.append(goods('收到',received,'gain'))
  if(given.size)totals.append(goods('交出',given,'loss'))

  // 未识别的变化原样保留在明细中。没有具体事由时省略泛称，纯灵石账不留整列空白。
  const withText=rows.some(row=>row.title||row.lines.length||row.terms.length)
  table.replaceChildren()
  const head=table.createTHead().insertRow()
  const columns=['序']
  if(withText)columns.push('交割内容')
  if(money.length)columns.push('灵石','余额')
  for(const name of columns){
    const th=line('th',name)
    th.scope='col'
    head.append(th)
  }
  const body=table.createTBody()
  rows.forEach(({title,lines,terms,payment},i)=>{
    const tr=body.insertRow()
    tr.insertCell().textContent=String(i+1).padStart(2,'0')
    if(withText){
      const cell=tr.insertCell()
      cell.className='ledgerText'
      if(title)cell.append(line('strong',title))
      for(const text of lines)cell.append(line('p',text))
      if(terms.length){
        const info=document.createElement('details')
        info.append(line('summary','委托约定'),...terms.map(text=>line('p',text)))
        cell.append(info)
      }
      if(!cell.hasChildNodes())cell.textContent='—'
    }
    if(money.length){
      if(payment){
        tr.insertCell().append(amount('span',payment.amount))
        tr.insertCell().textContent=number(payment.balance)
      }else{
        tr.insertCell().textContent='—'
        tr.insertCell().textContent='—'
      }
    }
  })
  const times=new Set(panels.map(p=>p.data.时间))
  get('ledgerDate').textContent=times.size===1?panels[0].data.时间??'':''
  function showDetails(detail){
    totals.hidden=detail
    table.hidden=!detail
    turn.textContent=detail?'返回汇总':'逐笔明细'
    get('ledgerTitle').textContent=detail?'逐笔明细':'本楼收支'
    get('receipts').scrollTop=0
  }
  turn.hidden=!totals.childElementCount
  turn.onclick=()=>showDetails(table.hidden)
  showDetails(turn.hidden)
}
