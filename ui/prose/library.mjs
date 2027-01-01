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
      const ref=RemakeIcons.ref(meta?.def,{kind:'傀儡',name})
      RemakeCompanionArt.mount(icon,ref,'100%')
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
  // 同一张回执只有一个维度。画景完全独立于药名、五行和品阶。
  const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
  function spark(x,y,r=4){
    return `<g transform="translate(${x} ${y}) scale(${r/10})"><path class="marrow-spark" fill="#fff2b3" d="M0-12Q1-1 9 0Q1 1 0 12Q-1 1-9 0Q-1-1 0-12"/></g>`
  }
  const stars=points=>points.map(p=>spark(...p)).join('')
  const haze='<path d="M-80 223Q14 197 72 207T191 205T360 185V380H-80Z" fill="url(#mm-fog)"/>'
  const gold='fill="none" stroke="#ffdf95" stroke-linejoin="round" stroke-linecap="round"'
  const disc=(cx,cy,r)=>`<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#mm-lamp)"/>`
  function mountain(){
    // 三层山石依次立起，金脉从山脚沿折面上行。
    const peak=`<path fill="url(#mm-stone)" d="M-30 216L9 188 19 164 41 146 64 96 78 89 87 62 101 48 110 56 113 77 124 83 134 112 145 116 153 108 166 135 177 137 198 180 221 187 270 218Z"/>
      <path fill="#ffcf78" opacity=".76" d="M101 48L93 86 98 92 79 119 72 165 64 128 50 160 43 169 45 145 64 96 78 89 87 62Z"/>
      <path fill="#442226" opacity=".75" d="M100 57L105 84 113 84 119 111 133 122 128 137 140 163 101 139 112 136 95 109 102 91Z"/>
      <path fill="#d18c49" opacity=".74" d="M123 83L134 112 146 117 153 108 147 141 153 145 151 163 134 148 128 133 137 127 122 112Z"/>
      <g ${gold} stroke-width=".9" opacity=".76"><path d="M4 196L36 166 47 135 58 136 73 90M70 121L79 102 87 98 95 63 103 49M116 92L110 104 120 137 119 146M64 157L70 128 78 114M47 186L57 155 69 147M141 132L137 145 155 174 165 177"/>
      <path class="vein" pathLength="1" stroke-width="1.8" d="M14 194L34 171 42 144 55 137 63 98 79 89 89 61 101 48 105 24"/></g>`
    return `<defs><linearGradient id="mm-stone" x2=".3" y2="1"><stop stop-color="#502419"/><stop offset=".63" stop-color="#975031"/><stop offset="1" stop-color="#f6b260"/></linearGradient></defs>
      ${disc(161,87,104)}
      <circle fill="#ffdc86" cx="162" cy="86" r="48"/>
      <g ${gold}><circle cx="162" cy="86" r="55"/><circle cx="162" cy="86" r="63" stroke-dasharray="1 4" opacity=".7"/>
      <path d="M162 11V36M157 25H167M-20 109H111M193 55H295M201 60H243" opacity=".75"/></g>
      <g fill="#a35831"><path d="M110 162L154 103 161 106 173 96 186 102 216 78 243 128 259 113 306 145V294H118Z"/>
      <path fill="#e89b4e" d="M161 106L172 95 186 101 216 78 209 98 192 104 183 117 177 106Z"/></g>
      <g transform="translate(112 50) scale(.82)" opacity=".83"><g class="farPeak">${peak}</g></g>
      <g class="highPeak">${peak}</g>
      <path fill="url(#mm-fog)" d="M-70 161Q-11 153 48 170T164 168Q232 144 306 161V270H-70Z"/>
      <g class="stoneCloud" ${gold} opacity=".75"><path d="M-40 158C-5 158 19 161 24 150S51 152 36 156Q24 157 31 151M25 158H121M126 158H148M125 174H280M162 170H212Q229 169 220 164Q212 161 212 168"/></g>
      <path fill="#472528" d="M-80 117L-7 101 13 121 22 142 31 149 37 171 60 182 72 198 84 193 109 208 119 206 166 225 198 211 225 213 242 199 276 187 336 137V350H-80Z"/>
      <path fill="#291f25" d="M-40 178L36 212 50 211 94 239 157 244 191 232 202 235 267 201 330 215V336H-40Z"/>
      <g ${gold}><path d="M-8 102L13 121 22 142 31 149 37 171 60 182 72 198 84 193 109 208 119 206 166 225M-15 187L36 212 50 211 94 239M162 244L192 232 202 235 267 201" opacity=".75"/>
      <path d="M46 24V41M46 133V164M46 144l-3 4 3 4 3-4Z"/></g>
      ${stars([[105,28],[46,37,3],[156,25,2]])}`
  }
  function book(){
    const leaf=`<path fill="url(#mm-page)" stroke="#ffe2a4" stroke-width=".9" d="M130 201Q92 176 34 193L23 166Q90 152 130 191Z"/>
      <g stroke="#926137" fill="none" opacity=".6"><path d="M44 169Q83 160 117 185M46 173Q82 164 111 184M48 177Q78 170 103 182M50 181Q73 175 94 181"/></g>`
    const pages=`<path d="M130 197Q113 183 35 200L22 181 14 187 32 215Q99 197 130 209" fill="#16243d" stroke="#d7a85f" stroke-width="2"/>
      <path fill="#db9d57" stroke="#ffe7a9" d="M130 206Q96 191 35 209L23 178Q77 159 130 198Z"/>
      <path fill="none" stroke="#9c603b" d="M32 202Q91 185 130 203M33 206Q79 190 112 198"/>
      ${repeat(4,i=>`<g transform="rotate(${i*6-6} 130 201)"><g class="leafPage" style="--n:${i}">${leaf}</g></g>`)}`
    return `<defs><linearGradient id="mm-page" x2=".92" y2=".15"><stop stop-color="#ffc576"/><stop offset=".57" stop-color="#fff4c9"/><stop offset="1" stop-color="#b77f47"/></linearGradient></defs>
      <g ${gold} opacity=".42">
      <path d="M-18 138L32 101 29 59 71 31 87 48M173 50L204 27 224 42 233 96 285 120M19 230H89M171 230H241"/>
      <path d="M31 105Q130 12 229 105M33 116Q130 29 227 116" stroke-dasharray="1 4"/>
      <path d="M48 34H84M176 34H212"/></g>
      ${stars([[29,59],[71,31],[205,27],[224,42,3],[232,96,3],[32,101,3],[56,75,2],[180,98],[85,103,3],[130,230,6],[71,122],[197,119,3]])}
      ${disc(130,147,118)}
      <g class="mindRays" ${gold}>
      ${repeat(17,i=>`<path d="M130 189V${[113,94,65,80][i%4]}" transform="rotate(${(i-8)*6} 130 189)" stroke-width="${i%2 ? .5 : 1}" opacity="${i%3 ? .35 : .8}"/>`)}
      </g>
      <g class="mindOpen">${pages}<g transform="translate(260 0) scale(-1 1)">${pages}</g></g>
      <g class="mindStar">
        ${disc(130,108,65)}
        <g ${gold} stroke-width=".8"><path d="M130 61L163 108 130 155 97 108Z"/><circle cx="130" cy="108" r="27" stroke-dasharray="1 3"/>
        <path d="M130 63V154M84 108H176M110 88L150 128M110 128L150 88"/></g>
        ${spark(130,108,24)}
      </g>
      ${stars([[87,144],[104,136,2],[161,150],[185,134,3],[70,215,2],[228,65,2]])}`
  }
  function breath(){
    const stream=`<path d="M19 154C-3 74 75 12 161 35S263 151 221 203C256 120 208 59 144 53S34 99 19 154Z" fill="url(#mm-silk)"/>
      <g ${gold}>
        <path d="M19 154C-3 74 75 12 161 35S263 151 221 203"/>
        <path d="M23 137C27 80 83 34 153 48S247 138 224 192" stroke-width=".65"/>
        <path d="M31 86C66 26 150 9 204 56" stroke-dasharray="1 5"/>
        <path d="M19 154C36 59 157 10 214 102" opacity=".65"/>
      </g>
      <circle cx="91" cy="38" r="5" fill="#fff4c4"/>${spark(188,47,6)}`
    return `<defs><linearGradient id="mm-silk" x2="1" y2=".4"><stop stop-color="#c0ffdd" stop-opacity=".1"/><stop offset=".54" stop-color="#b7feda"/><stop offset="1" stop-color="#a9ffed" stop-opacity=".04"/></linearGradient>
      <radialGradient id="mm-pearl" cx=".35" cy=".26" r=".8"><stop stop-color="#5cc9ad"/><stop offset=".7" stop-color="#0d5e55"/><stop offset="1" stop-color="#58b89a"/></radialGradient></defs>
      ${disc(130,130,149)}
      <g ${gold} opacity=".65"><circle cx="130" cy="130" r="109" stroke-dasharray="2 6"/>
        <path d="M-33 57Q27 9 77 25M194 230Q243 245 324 171" stroke-width="2"/>
        <path d="M-30 50Q23 0 86 21M189 235Q252 248 304 200"/>
      </g>
      <g class="currents">${stream}<g transform="rotate(180 130 130)">${stream}</g></g>
      <g class="vortex" ${gold} stroke-width="1.4">
        ${repeat(3,i=>`<g transform="rotate(${i*120} 130 130)"><path d="M38 113C58 33 147 34 180 85C131 40 68 70 50 139" fill="url(#mm-silk)"/><circle cx="38" cy="113" r="3" fill="#beffdc"/></g>`)}
      </g>
      <g class="pearl"><circle cx="130" cy="130" r="60" fill="url(#mm-pearl)" stroke="#b6fbd5"/>
        <circle cx="130" cy="130" r="53" ${gold} stroke-dasharray="1 3"/>
        <path d="M88 101Q111 66 153 82" fill="none" stroke="#e2ffd9" stroke-width="3" stroke-linecap="round" opacity=".6"/>
      </g>
      ${stars([[51,33],[207,201],[220,182,2],[166,180,3],[79,119,3],[130,166,5],[19,175],[240,60]])}`
  }
  function bamboo(){
    const blade='<path d="M0 0Q16-13 55-4Q22-3 0 0Z" fill="currentColor"/>'
    const spray=`<path d="M0 0Q42-24 93-15" fill="none" stroke="currentColor" stroke-width="1.6"/>`+
      repeat(8,i=>`<g transform="translate(${i*10} ${-i*(5-i*.38)}) rotate(${[59,36,-52,74,-28,31,-15,18][i]}) scale(${1-i*.056})">${blade}</g>`)
    const stalk=`<path stroke="currentColor" stroke-width="10" d="M0-60V0M0 3V75M0 78V141M0 144V211M0 214V320"/>
      ${repeat(4,i=>`<path d="M-6 ${[1,76,142,212][i]}l12 -1" stroke="#c9c678" opacity=".8"/>`)}`
    return `<g color="#b1c782" opacity=".33"><g transform="translate(58) rotate(-5)">${stalk}</g><g transform="translate(76) rotate(-14)">${stalk}</g><g transform="translate(150) rotate(9)">${stalk}</g></g>
      ${disc(142,110,124)}
      <circle cx="149" cy="105" r="67" fill="#e7d993" opacity=".8"/>
      <circle cx="149" cy="105" r="74" ${gold} stroke-dasharray="47 6 1 5"/>
      <g color="#0c382f"><g transform="translate(29) rotate(7)">${stalk}</g><g transform="translate(250) rotate(14)">${stalk}</g>
        <g transform="translate(236 77) scale(-.85 .9)">${spray}</g><g transform="translate(12 142) rotate(-66)">${spray}</g>
        <g transform="translate(33 42) rotate(-9) scale(.9)">${spray}</g><g transform="translate(-18 199) rotate(31)">${spray}</g>
      </g>
      <g class="wind" ${gold}>
        <path pathLength="1" d="M-50 214Q57 219 146 110M-14 236Q93 202 154 120M42 246Q106 194 123 161M-9 187Q58 182 112 135"/>
      </g>
      <g class="swallow">
        <path fill="#12292b" stroke="#fee4a2" stroke-width="1.1" d="M79 172L122 123Q126 111 110 96L96 85L111 87L87 73Q133 77 151 101Q159 89 173 96L185 92L175 102Q174 113 162 118Q164 147 143 176L146 156L136 169Q147 130 129 132L72 158L115 132Z"/>
        <path fill="#fff4c7" d="M127 123Q154 120 169 102Q161 123 127 123Z"/>
        <path fill="#e59048" d="M164 107Q169 108 174 102L166 112Z"/>
        <circle cx="170" cy="99" r="1.4" fill="#ffedb8"/>
        <path d="M100 77Q131 86 144 104M151 124Q156 136 147 156" ${gold} opacity=".6"/>
      </g>
      ${repeat(4,i=>`<g transform="translate(${[120,49,152,193][i]} ${[203,135,22,65][i]})"><g class="drift" style="--n:${i}"><g transform="rotate(${[-42,28,16,-38][i]}) scale(.7)" color="#fff2a5">${blade}</g></g></g>`)}
      <g transform="translate(253 239) scale(-.93 .86)" color="#132f26">${spray}</g>
      ${stars([[169,68],[109,111,2],[65,155,4],[89,202],[205,137,3]])}`
  }
  function lotus(){
    const petals=(n,step,h,fill)=>repeat(n,i=>{
      const order=Math.abs(i-(n-1)/2)
      const a=(i-(n-1)/2)*step
      return `<g transform="translate(130 187)"><g class="petal" style="--turn:${a}deg;--n:${order}" transform="rotate(${a})">
        <g transform="scale(${h})"><path d="M0 0Q-39-34 0-84Q39-34 0 0Z" fill="url(#mm-${fill})" stroke="#ffde9a" stroke-width="1.35"/>
        <path d="M0 0Q-13-32 0-75Q12-32 0 0Z" ${gold} opacity=".72"/></g></g></g>`
    })
    return `<defs><linearGradient id="mm-blush" x2=".08" y2="1"><stop stop-color="#ffc6b5"/><stop offset=".42" stop-color="#b16590"/><stop offset="1" stop-color="#462549"/></linearGradient>
      <linearGradient id="mm-plum" x2="0" y2="1"><stop stop-color="#ffdca7"/><stop offset=".5" stop-color="#965077"/><stop offset="1" stop-color="#412142"/></linearGradient></defs>
      ${disc(130,88,122)}
      <g class="moonSoul"><circle cx="130" cy="86" r="62" stroke="#fce4a6" fill="#ecc9df" fill-opacity=".18"/>
      <g ${gold}><circle cx="130" cy="86" r="55" stroke-dasharray="1 4"/><path d="M130 3V30M127 18l3-5 3 5-3 6ZM61 86H85M175 86H199"/></g></g>
      ${haze}
      <g ${gold} stroke-width="1.3">${repeat(4,i=>`<ellipse class="ripple" style="--n:${i}" cx="130" cy="192" rx="${49+i*29}" ry="${9+i*10}" opacity="${.96-i*.16}"/>`)}</g>
      ${petals(7,22,1,'blush')}${petals(6,34,.79,'plum')}${petals(5,41,.52,'blush')}
      ${disc(130,185,37)}
      <g ${gold}><path d="M130 194V234M117 201H143M121 208H139M110 214H150" opacity=".76"/></g>
      ${stars([[130,193,8],[130,223,4],[54,64],[208,87],[98,35,3],[227,138],[39,114,3],[130,44,5]])}`
  }
  const scenes={
    根骨:['bone',mountain,46,74,true],
    悟性:['mind',book,130,44],
    气感:['breath',breath,130,142],
    机敏:['speed',bamboo,205,167,true],
    神魂:['soul',lotus,130,85]
  }
  let serial=0
  function landscape(parent,dim){
    const [,art,x,y,vertical]=scenes[dim]
    const caption=vertical?dim.split('').map((word,i)=>`<tspan x="${x}" y="${y+37*i}">${word}</tspan>`).join(''):dim
    // 内联画稿只含固定路径与解析器确认的五维名。并排查看时每幅独立引用渐变。
    const id='marrow'+(++serial)+'-'
    parent.innerHTML=(`<svg class="marrow-scene" viewBox="0 0 260 260" aria-hidden="true">
      <defs>
        <radialGradient id="mm-lamp"><stop stop-color="#fff5b4" stop-opacity=".84"/><stop offset=".53" stop-color="#ffcf68" stop-opacity=".27"/><stop offset="1" stop-color="#e6b85e" stop-opacity="0"/></radialGradient>
        <linearGradient id="mm-fog" x2="0" y2="1"><stop stop-color="#fff2d3" stop-opacity=".46"/><stop offset=".36" stop-color="#90524b" stop-opacity=".07"/></linearGradient>
      </defs>
      ${art()}
      <text class="dimension" x="${x}" y="${y}" text-anchor="middle">${caption}</text>
    </svg>`).replaceAll('mm-',id)
    parent.setAttribute('role','img')
    parent.setAttribute('aria-label',dim)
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
    card.dataset.aspect=scenes[x.dim][0]
    landscape(art,x.dim)
    const body=add(card,'div','efficacy')
    const numbers=add(body,'div','values')
    add(numbers,'span','prior',x.before)
    add(numbers,'span','direction','→')
    add(numbers,'strong','current',x.after)
    add(numbers,'span','gain','+'+x.gain)
    const scale=add(body,'div','beads')
    scale.setAttribute('aria-hidden','true')
    scale.style.setProperty('--cap',x.cap)
    for(let i=0;i<x.cap;i++){
      const dot=add(scale,'i',i<x.before?'filled':i<x.after?'lit':'')
      if(i>=x.before&&i<x.after)dot.style.setProperty('--delay',(.38+(i-x.before)*Math.min(.14,1.1/x.gain))+'s')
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

// 单次生产结算。输入、产出与熟练度均由调用方传入；不查现有背包或重新结算。
// receipt 可独立使用。缺少同次完整定义就仅呈现原回执。
export const Production=(() => {
'use strict'
const fmt=v=>typeof v==='number'?v.toLocaleString('zh-CN',{maximumFractionDigits:6}):v
const elements=['金','木','水','火','土']
function make(parent,tag,cls,text){
  const e=document.createElement(tag)
  e.className=cls
  if(text!=null)e.textContent=text
  parent.append(e)
  return e
}
function button(parent,cls,label,fn){
  const b=make(parent,'button',cls)
  b.type='button'
  b.setAttribute('aria-label',label)
  b.onclick=fn
  return b
}
function icon(parent,item,size){
  parent.insertAdjacentHTML('beforeend',RemakeIcons.icon(item,{size}))
}
const grade=item=>[item.大境界,item.品质&&item.品质+'品'].filter(Boolean).join(' · ')
const types={process_material:'加工',craft_item:'试制',craft_batch:'复刻',evolve_equipment:'改铸'}
const labelOf=e=>e.名称||e.状态||''
function effects(item,full=false){
  if(!full&&item.效果简述)return [item.效果简述]
  if(Array.isArray(item.效果说明)&&item.效果说明.length)return item.效果说明
  const lines=[]
  for(const t of item.触发效果||[]){
    if(t.吸血)lines.push((full?t.触发+'，':'')+'吸血 '+t.吸血)
  }
  const e=item.效果
  if(e?.恢复气血!=null)lines.push('恢复气血 '+fmt(e.恢复气血))
  if(e?.施加状态)lines.push(labelOf(e.施加状态)+' '+e.施加状态.层数+' 层')
  for(const s of e?.附加状态||[])lines.push(labelOf(s)+' '+s.层数+' 层')
  if(e?.突破门槛)lines.push(e.突破门槛+'必需丹药')
  return lines
}
function essence(item){
  const v=item.五行精华
  if(!v)return ''
  const parts=elements.filter(k=>v[k]>0)
  return parts.length<=2?parts.map(k=>k+' '+fmt(v[k])).join('　'):'精华合计 '+fmt(parts.reduce((sum,k)=>sum+v[k],0))
}
function integrity(parent,value){
  if(value==null)return
  const group=make(parent,'span','pr-integrity')
  make(group,'span','','完整度 '+value)
  const track=make(group,'span','pr-meter')
  make(track,'span','').style.width=Math.min(100,Math.max(0,value))+'%'
}
function details(entries,start,origin){
  const container=origin.getRootNode().host?origin.closest('.production'):document.body
  const dialog=make(container,'dialog','pr-dialog')
  dialog.setAttribute('aria-label','本次生产的物品详情')
  const body=make(dialog,'div','pr-sheet')
  const close=button(dialog,'pr-close','关闭物品详情',()=>dialog.close())
  close.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5 19 19M5 19 19 5"/></svg>'
  close.autofocus=true
  const content=make(body,'div','pr-content')
  const switches=make(body,'div','pr-switches')
  switches.setAttribute('role','group')
  switches.setAttribute('aria-label','本次物品')
  for(const entry of entries){
    const b=button(switches,'pr-switch','查看'+entry.label+entry.item.名称,()=>select(entry))
    icon(b,entry.item,25)
    make(b,'span','',entry.label+' · '+entry.item.名称)
  }
  switches.hidden=entries.length<2
  function select(entry){
    const {item,label,quantity}=entry
    const v=item.五行精华
    for(const [i,b] of [...switches.children].entries())b.setAttribute('aria-pressed',String(entries[i]===entry))
    content.replaceChildren()
    content.dataset.rank=item.品质
    if(entry.renderDetail){
      content.scrollTop=dialog.scrollTop=0
      entry.renderDetail(content,entry)
      return
    }
    const top=make(content,'header','pr-sheet-head')
    icon(top,item,96)
    const title=make(top,'div','pr-sheet-title')
    make(title,'div','pr-kind',[label,item.器型名,item.形式||item.子类||item.类型,grade(item)].filter(Boolean).join('　'))
    const name=make(title,'h2','',item.名称)
    if(quantity!=null)make(name,'small','',' × '+fmt(quantity))
    integrity(title,item.完整度)
    const inner=make(content,'div','pr-sheet-body')
    const info=effects(item,true)
    if(item.消耗)info.push('施用消耗　'+item.消耗.replace(/[:：]\s*/,' '))
    if(item.制造加成!=null)info.push('制造加成 '+(item.制造加成>0?'+':'')+item.制造加成+'%')
    if(info.length){
      const effectsLine=make(inner,'div','pr-spec')
      for(const text of info)make(effectsLine,'span','',text)
    }
    if(v){
      const total=elements.reduce((n,k)=>n+(v[k]||0),0)
      const head=make(inner,'div','pr-ess-head')
      make(head,'h3','','五行精华')
      make(head,'span','','合计 '+fmt(total))
      const bar=make(inner,'div','pr-spectrum')
      bar.setAttribute('aria-hidden','true')
      const list=make(inner,'dl','pr-five')
      for(const k of elements){
        const segment=make(bar,'span','')
        segment.dataset.elem=k
        segment.style.flexGrow=v[k]||0
        elementValue(list,k,fmt(v[k]||0))
      }
    }
    if(item.攻击动作)for(const [k,v] of Object.entries(item.攻击动作))make(inner,'div','pr-action',k+'　'+v)
    if(item.描述)make(inner,'p','pr-desc',item.描述)
    dialog.scrollTop=0
  }
  content.setAttribute('aria-live','polite')
  select(start)
  dialog.addEventListener('close',()=>dialog.remove(),{once:true})
  dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
  dialog.showModal()
}
function elementValue(row,k,text){
  const entry=make(row,'div','')
  entry.dataset.elem=k
  make(entry,'dt','',k)
  make(entry,'dd','',text)
}
function link(parent,entry,list,cls){
  const b=button(parent,cls,'查看'+entry.label+entry.item.名称+'详情',()=>details(list,entry,b))
  b.setAttribute('aria-haspopup','dialog')
  b.dataset.rank=entry.item.品质
  return b
}
function inspect(b){
  b.insertAdjacentHTML('beforeend','<svg class="pr-lens" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.8"/><path d="m15 15 6 6M7 10h6m-3-3v6"/></svg>')
}
function itemCard(parent,entry,list){
  const {item,quantity}=entry
  const b=link(parent,entry,list,'pr-item')
  icon(b,item,84)
  const body=make(b,'span','pr-info')
  const name=make(body,'span','pr-name',item.名称)
  if(quantity!=null)make(name,'b','pr-qty','×'+fmt(quantity))
  make(body,'span','pr-grade',grade(item))
  const hint=effects(item)[0]||essence(item)
  if(hint)make(body,'span','pr-effect',hint)
  integrity(body,item.完整度)
  inspect(b)
}
function ingredients(parent,mats,list){
  const grid=make(parent,'div','pr-mats')
  if(mats.length>3)grid.classList.add('pr-many')
  for(const [i,entry] of mats.entries()){
    const b=link(grid,entry,list,'pr-material')
    if(!i)make(b,'span','pr-primary','主')
    icon(b,entry.item,48)
    make(b,'span','pr-mat-name',entry.item.名称)
    make(b,'span','pr-mat-qty','×'+fmt(entry.quantity))
  }
}
function flowArrow(parent,text){
  const part=make(parent,'div','pr-arrow')
  make(part,'span','',text)
  part.insertAdjacentHTML('beforeend','<svg viewBox="0 0 112 24" aria-hidden="true"><path fill="currentColor" d="M1 12Q61 9 88 11L79 5Q96 11 110 12Q91 14 79 20L88 13Q45 14 1 12Z"/><path d="M12 7H56M26 17H62" stroke="currentColor" stroke-width=".8"/><path fill="currentColor" d="m64 7 5-2 5 2-5 2z"/></svg><i></i>')
}
function verdict(d){
  if(d.reason)return ['中断','danger']
  if(d.tool==='process_material'){
    if(d.success)return [d.element&&d.result.名称===d.mats[0].名称?'提纯成功':'加工成功','good']
    const original=d.mats[0]
    return [d.result.大境界!==original.大境界?'加工失败 · 降境':d.result.品质!==original.品质?'加工失败 · 降品':'加工失败','danger']
  }
  if(!d.count)return ['未制成','danger']
  if(d.tool==='evolve_equipment')return [d.operations.join('、')==='修复'?'修复完成':'改铸完成','good']
  if(d.count<d.planned)return ['部分制成','warn']
  return [d.newRecipe?'新方入册':'制成','good']
}
function header(root,d,rich){
  const header=make(root,'header','pr-heading')
  if(rich&&d.skill)make(header,'span','pr-stamp',d.skill)
  make(header,'h2','',d.receipt.标题)
  if(rich){
    const [result,cls]=verdict(d)
    make(header,'span','pr-verdict '+cls,result)
  }
  const meta=make(header,'span','pr-time')
  meta.insertAdjacentHTML('beforeend','<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 2h16M4 22h16M6 2c0 9 5 8 5 10s-5 1-5 10m12-20c0 9-5 8-5 10s5 1 5 10M8 7h8M8 19l4-3 4 3"/></svg>')
  make(meta,'span','',d.receipt.经过时间)
  if(rich&&d.rounds!=null)make(meta,'span','','完炉 '+fmt(d.rounds)+' 次')
}
function compare(box,d){
  const a=d.mats[0], b=d.result
  if(!a?.五行精华||!b?.五行精华)return
  if(!elements.some(k=>a.五行精华[k]!==b.五行精华[k]))return
  const dl=make(box,'dl','pr-five pr-changes')
  dl.setAttribute('aria-label','五行精华变化')
  for(const k of elements){
    const old=a.五行精华[k]||0,now=b.五行精华[k]||0
    if(old||now)elementValue(dl,k,old===now?fmt(now):fmt(old)+' → '+fmt(now))
  }
}
function summary(box,d,list,mats){
  if(d.operations){
    const lines=make(box,'div','pr-steps')
    make(lines,'span','pr-key',d.result?'工序':'原定工序')
    make(lines,'span','',d.operations.join('、'))
    if(mats.length&&d.paid){
      const cost=make(lines,'div','pr-cost')
      make(cost,'span','pr-key','耗材')
      for(const m of mats){
        const b=link(cost,m,list,'pr-inline')
        icon(b,m.item,24)
        make(b,'span','',m.item.名称+' ×'+m.quantity)
      }
    }
  }
  if(d.recipe){
    const ledger=make(box,'div','pr-recipe')
    const title=make(ledger,'span','')
    icon(title,{类型:'配方',名称:d.recipe},23)
    make(title,'span','',(d.newRecipe?'掌握':'依方')+'《'+d.recipe+'》')
    for(const a of d.aids||[])make(ledger,'span','pr-aid',a.类型+' · '+a.名称+' +'+(Math.round(a.分数*1e4)/1e4)+' 分')
  }
  if(d.furnace){
    const f=d.furnace
    make(box,'div','pr-recipe',f.来源+' · 完炉必成'+(f.倍数===2?' · 产量翻倍':'')+(f.专用?' · 灵炉专方':''))
  }
  if(d.tool==='process_material'&&d.result)compare(box,d)
  if(d.reason||(d.count<d.planned&&!d.operations)){
    const warning=make(box,'div','pr-loss')
    if(d.reason)make(warning,'strong','',d.reason+'中断')
    if(d.operations)make(warning,'span','',d.paid?'已投材料无法收回，原装备保留':'原装备保留')
    else if(d.tool==='process_material')make(warning,'span','','原料保留')
    else{
      make(warning,'span','','计划 '+d.planned+' 件，制成 '+d.count+' 件')
      make(warning,'span','','每种素材已用 '+d.paid+' 份')
      const inputs=d.plannedInputs??d.planned
      if(inputs>d.paid)make(warning,'span','','各有 '+(inputs-d.paid)+' 份未投')
      if(d.count>0&&!d.reason&&d.receipt.变化.some(t=>t.includes('未达稳定复刻门槛')))make(warning,'span','','未达稳定复刻门槛')
    }
  }
  for(const line of d.extras||[])if(line!==d.reason)make(box.querySelector('.pr-loss')||box,'span','pr-other',line)
  if(!d.growth&&d.gain!=null)make(box,'div','pr-growth',d.skill+'熟练度 +'+fmt(d.gain))
  if(d.growth){
    const g=d.growth
    const row=make(box,'div','pr-growth')
    make(row,'span','pr-key',d.skill+'熟练度')
    make(row,'span','pr-values',fmt(g.原值)+' → '+fmt(g.新值))
    make(row,'strong',d.gain?'good':'','+'+fmt(d.gain))
    const breakDown=make(row,'span','pr-breakdown')
    if(g.研发所得){
      make(breakDown,'span','','实践 +'+fmt(g.实践所得))
      make(breakDown,'span','','首次研发 +'+fmt(g.研发所得))
    }else{
      if(g.首件效率!=null)make(breakDown,'span','','首件效率 '+Math.round(g.首件效率*10000)/100+'%')
      if(g.余量)make(breakDown,'span','','结转余量 '+fmt(g.余量))
    }
  }
}
function draw(host,d,options={}){
  host.replaceChildren()
  const root=make(host,'section','pr-panel')
  root.setAttribute('aria-label',d.receipt.标题)
  const rich=!!(types[d.tool]&&d.mats?.length&&d.mats.every(m=>m?.名称)&&
    Number.isFinite(d.paid)&&Number.isFinite(d.count)&&(!d.count||d.result?.名称)&&
    (d.tool!=='evolve_equipment'||(d.asset?.名称&&d.operations?.length))&&
    (d.tool!=='process_material'||d.result||d.reason))
  if(!rich){
    root.classList.add('pr-brief')
    header(root,d,false)
    for(const line of d.receipt.变化)make(root,'p','pr-line',line)
    return
  }
  root.dataset.shop=d.skill==='炼器'?'forge':'studio'
  root.dataset.status=verdict(d)[1]
  header(root,d,true)
  const mats=d.mats.map((item,i)=>({item,label:i?'辅材':'主材',quantity:d.paid}))
  const original=d.asset&&{item:d.asset,label:'原装备'}
  const target=d.result&&{item:d.result,label:d.asset?'改铸后':'产物',quantity:d.asset?null:d.count}
  const list=[original,...mats,target].filter(Boolean)
  // 嵌入页可提供自己的只读内容，切换、关闭和焦点仍由同一个弹窗管理。
  if(options.renderDetail)for(const entry of list)entry.renderDetail=options.renderDetail
  if(options.replay){
    const items={mats,original,target,inspect:entry=>details(list,entry,host),effects,essence}
    const player=options.replay.mount(host,d,options.trace,options,items)
    if(player)return player
  }
  const body=make(root,'div','pr-body')
  const flow=make(body,'div','pr-flow')
  if(original)itemCard(flow,original,list)
  else if(mats.length===1)itemCard(flow,mats[0],list)
  else ingredients(flow,mats,list)
  flowArrow(flow,d.reason?'中断':d.operations?.length===1?d.operations[0]:d.element&&d.mats[0].名称===d.result?.名称?'提纯':types[d.tool])
  if(target)itemCard(flow,target,list)
  else{
    const empty=make(flow,'div','pr-empty')
    make(empty,'strong','',d.asset?'原装备保留':'未制成物品')
    make(empty,'span','',d.asset?'完整度 '+d.asset.完整度+'，未改变':d.reason||(d.tool==='craft_item'?'未获得新配方':'本次未获得成品'))
  }
  summary(body,d,list,mats)
}
function animate(root,enabled){
  const panels=root.querySelectorAll('.pr-panel:not(.pr-brief,[data-mode])')
  for(const panel of panels)panel.classList.remove('pr-play')
  if(!enabled||matchMedia('(prefers-reduced-motion: reduce)').matches)return
  void root.offsetWidth
  for(const panel of panels)panel.classList.add('pr-play')
}
return Object.freeze({draw,animate})
})()

// 生产演出的单帧绘制。入参为 CSS 像素、累计秒数 t 和当前段进度 p。
// 不持有时钟，也不改动结算。按同一进度重画可用于暂停、拖动进度和逐炉回看。
const RemakeCraftFX=(() => {
  'use strict'
  const {sin,cos,PI}=Math
  const TAU=2*PI, gold='#ffcb70', hot='#ff7e2d', ivory='#fff5cb', jade='#98ede4'
  const fract=x=>x-Math.floor(x)
  const clamp=x=>Math.max(0,Math.min(1,x))
  const ease=x=>1-(1-clamp(x))**3
  const fade=(x,a,b)=>clamp((x-a)/(b-a))
  const wave=(x,attack=.15,release=.62)=>fade(x,0,attack)*fade(x,1,release)
  // 每颗粒子的方向、初速、寿命与色相固定，反向拖动时仍走同一条轨迹。
  const seeds=Array.from({length:84},(_,i)=>[1,2,3,4].map(n=>fract(sin((i+1)*n*32.624+n*17.841)*7357.714)))

  function ink(c,color,opacity,width=0){
    c.globalAlpha=clamp(opacity)
    if(width){
      c.strokeStyle=color
      c.lineWidth=width
      c.stroke()
    }else{
      c.fillStyle=color
      c.fill()
    }
  }
  function glow(c,x,y,r,col,a){
    if(a<=0||r<=0)return
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,col)
    g.addColorStop(.27,col+'9c')
    g.addColorStop(1,col+'00')
    c.fillStyle=g
    c.globalAlpha=clamp(a)
    c.fillRect(x-r,y-r,2*r,2*r)
  }
  function dot(c,x,y,r,col,a){
    if(r<=0||a<=0)return
    c.beginPath()
    c.arc(x,y,r,0,TAU)
    ink(c,col,a)
  }
  function shard(c,x,y,dx,dy,width,color,a){
    const k=width/(Math.hypot(dx,dy)||1),u=k*dy,v=k*dx
    c.beginPath()
    c.moveTo(x+dx,y+dy)
    c.lineTo(x+u,y-v)
    c.lineTo(x-dx*.68,y-dy*.68)
    c.lineTo(x-u,y+v)
    c.closePath()
    ink(c,color,a)
  }
  function star(c,x,y,r,col,a){
    glow(c,x,y,r*1.9,col,a*.51)
    shard(c,x,y,r,.08*r,r*.13,ivory,a)
    shard(c,x,y,-r*.1,r*1.42,r*.14,ivory,a)
    dot(c,x,y,r*.22,ivory,a)
  }
  function silk(c,col,a,w=1){
    ink(c,col,a*.09,w*8)
    ink(c,col,a*.28,w*3)
    ink(c,col,a,w)
  }
  function dust(c,t,span,opacity){
    for(const [u,v,f,k] of seeds){
      const q=fract(t*(.05+k*.095)+u)
      const x=(2*v-1)*span+5*sin(q*8+k*TAU),y=125-q*250
      const a=opacity*wave(q)*(.69+.31*cos(t*3+f*21))
      if(f>.93)star(c,x,y,2.7,gold,a)
      else dot(c,x,y,.46+f*.94,k<.36?hot:ivory,a)
    }
  }

  // 两侧的五行气脉先绕开炉腹，再一齐落入炉心。
  function feed(c,p,t,span,palette){
    for(const side of [-1,1]){
      for(let i=0;i<3;i++){
        const color=palette[(i*2+Number(side>0))%palette.length]
        const head=clamp((p-i*.074)*1.22),alpha=fade(p,0,.14)*fade(p,1,.75)
        const point=q=>{
          const a=TAU*q-.53+i*.46+side*.3
          return [side*(span*(1-q)+16*sin(PI*q)),(1-q)*(-31+27*i)+sin(PI*q)*(51*sin(a)+8*side)]
        }
        if(head<=0)continue
        c.beginPath()
        for(let j=0;j<=28;j++)c.lineTo(...point(head*(.08+.92*j/28)))
        silk(c,color,alpha*.79,i===1?1.7:.84)
        const [x,y]=point(head)
        glow(c,x,y,19,color,.53*alpha)
        star(c,x,y,4.2,ivory,alpha)
        for(let j=0;j<13;j++){
          const [u,v,f,k]=seeds[i*13+j]
          const q=fract(u+t*.56)
          const [px,py]=point(q*head)
          dot(c,px+(f-.5)*8,py+(v-.5)*13,.55+k*1.2,k>.48?color:ivory,alpha*wave(q))
        }
      }
    }
    glow(c,0,0,46,gold,.56*wave(p,.85,.89))
  }

  // 半透明焰舌由两条不同曲率的弧线组成，根部贴合炉膛，顶部随热流偏转。
  function furnace(c,p,t,a){
    const pulse=.93+.07*sin(12*t)
    glow(c,0,41,74,hot,.5*a*pulse)
    c.save()
    c.scale(1,.33)
    glow(c,0,146,65,hot,.59*a*pulse)
    c.restore()
    for(let i=0;i<17;i++){
      const [u,v,f,k]=seeds[i]
      const q=fract(t*(.48+u*.54)+v)
      const x=(i-8)*5.3,y=56-11*(x/43)**2-q*13+sin(t*3+u*4)*4
      const height=(23+f*54)*(1-Math.abs(x)*.008)*(.54+.8*q)
      const tip=x*1.2+12*sin(t*4.1+u*TAU)+5*sin(17*q)
      const r=(1-q*.68)*(4+k*7)
      const light=wave(q,.26,.55)*a
      c.beginPath()
      c.moveTo(x-r,y)
      c.bezierCurveTo(x-r*1.64,y-height*.52,tip+13,y-height*.64,tip,y-height)
      c.bezierCurveTo(tip+18,y-height*.67,x+r*.71,y-height*.42,x+r,y)
      c.quadraticCurveTo(x,y+r,x-r,y)
      ink(c,i%3?hot:gold,light*.31)
      ink(c,gold,light*.46,.69)
      glow(c,x,y-6,13,hot,.28*light)
    }
    for(const [u,v,f,k] of seeds){
      const q=fract(t*(.34+.73*f)+u)
      const x=(v-.5)*(98+31*q)+sin(q*7+u*4)*10
      const y=54-q*(68+k*98)
      shard(c,x,y,1.3*sin(q*9),1+2*q,.5+f*.48,f>.57?ivory:hot,a*wave(q))
    }
    // 斜切炉身的旋流，朝前一面更亮，入炉末段收束。
    for(let i=0;i<4;i++){
      const r=(76+i*9)*(1-.29*p),tilt=i%2?.22:-.21
      const end=t*2.75+i*PI*.96
      c.save()
      c.rotate(tilt)
      c.beginPath()
      c.ellipse(0,0,r,r*.25,0,end-2.72,end)
      silk(c,i%2?hot:gold,a*.72,i%2?.68:1.12)
      star(c,r*cos(end),.25*r*sin(end),4,gold,a)
      c.restore()
    }
  }

  // 朱砂符纹。每点记录笔锋宽度，沿弧长推进，折笔处压粗、收笔处抽细。
  const strokes=[
    [[-30,-48,.24],[-19,-62,2],[-5,-52,1.5],[1,-68,3],[9,-54,1.2],[21,-63,2],[30,-47,.25]],
    [[-35,-34,.32],[-20,-40,2.3],[19,-44,2.6],[35,-42,.08]],
    [[-17,-36,.65],[-10,-33,2.3],[-13,-19,2.5],[-29,-6,.21]],
    [[17,-40,.58],[11,-33,2.7],[14,-22,2.1],[30,-11,.19]],
    [[0,-51,.4],[3,-38,1.6],[-2,-12,2.5],[3,8,2.4],[1,27,.26]],
    [[-24,1,.35],[23,-5,2.8],[11,7,1.7],[-11,16,1.3],[-20,23,2.4],[19,16,.5]],
    [[-30,32,.14],[-13,29,2.4],[26,25,2.8],[18,38,1.5],[-11,54,2.3],[-20,65,.1]],
    [[-12,34,.25],[-7,43,2.1],[13,58,1.7],[23,60,2.4],[31,53,.15]]
  ]
  const marks=[]
  let length=0
  for(const path of strokes){
    for(let i=1;i<path.length;i++){
      const [x,y,r]=path[i-1],[u,v,s]=path[i]
      const d=Math.hypot(u-x,v-y)
      marks.push({x,y,r,dx:u-x,dy:v-y,dr:s-r,start:length,d})
      length+=d
    }
    length+=14
  }
  function script(c,p,t,a){
    const written=length*clamp(p*1.15)
    let tip
    c.save()
    c.globalCompositeOperation='source-over'
    for(const {x,y,r,dx,dy,dr,start,d} of marks){
      if(written<start)break
      const k=clamp((written-start)/d)
      const tx=x+dx*k,ty=y+dy*k,pressure=r+dr*k
      const nx=dy/d,ny=-dx/d
      c.beginPath()
      c.moveTo(x+nx*r,y+ny*r)
      c.lineTo(tx+nx*pressure,ty+ny*pressure)
      c.lineTo(tx-nx*pressure,ty-ny*pressure)
      c.lineTo(x-nx*r,y-ny*r)
      c.closePath()
      ink(c,'#ca2414',a)
      ink(c,'#ff763d',.82*a,.72)
      c.beginPath()
      c.moveTo(x,y)
      c.lineTo(tx,ty)
      ink(c,'#ffe292',a*(.34+.48*fade(written-start,120,0)),.7)
      tip=[tx,ty]
    }
    c.restore()
    const active=wave(p,.04,.85)*a
    if(tip){
      const [x,y]=tip
      glow(c,x,y,25,hot,active*.64)
      star(c,x,y,5.4,gold,active)
      for(let i=0;i<18;i++){
        const [u,v,f,k]=seeds[i]
        const q=fract(u+2*t)
        dot(c,x+(v-.5)*q*26,y-(10+20*k)*q,.5+f*.8,gold,active*wave(q))
      }
    }
    for(const side of [-1,1]){
      c.beginPath()
      c.moveTo(45*side,-73)
      c.lineTo(45*side,-73+146*ease(p))
      ink(c,gold,a*.62,.8)
      shard(c,45*side,-73+146*ease(p),0,5,2,gold,.85*a)
    }
  }

  // 锻打的落点沿刃口偏移。每一锤都有独立的飞屑初速和抛物线。
  // 锤面落在剑脊上，从柄端起落，锤头和飞屑共用三个接触时刻。
  const strikes=[.12,.43,.74]
  function hammer(c,p,a){
    const i=p<.275?0:p<.585?1:2
    const u=p-strikes[i]
    const start=[-31,20,-3][i],end=[20,-3,-3][i]
    const x=start+(end-start)*ease((u-.044)/.11)
    const alpha=fade(p,0,.08)*fade(p,.97,.84)*a
    const lift=u<0?1-clamp(1+u/.12)**2:ease(u/.15)
    c.save()
    c.translate(x,-16)
    c.translate(115,-14)
    c.rotate(lift*.50)
    c.translate(-115,14)
    c.globalCompositeOperation='source-over'
    function poly(points,color,outline){
      c.beginPath()
      for(const [x,y] of points)c.lineTo(x,y)
      c.closePath()
      ink(c,color,alpha)
      if(outline)ink(c,outline,alpha,.85)
    }
    const steel=c.createLinearGradient(0,-50,0,-4)
    ;['#766047','#302f30','#141a21','#292324','#834a27'].forEach((v,j)=>steel.addColorStop(j/4,v))
    const grip=c.createLinearGradient(0,-31,0,-21)
    ;['#b88452','#73422e','#281314','#553122'].forEach((v,j)=>grip.addColorStop(j/3,v))
    const brass=c.createLinearGradient(-25,0,25,0)
    ;['#a95d19','#fff3b6','#8a421d','#d6a353','#ffdf87'].forEach((v,j)=>brass.addColorStop(j/4,v))
    poly([[8,-30],[134,-31],[134,-22],[7,-22]],'#4b2821','#cb9356')
    for(let k=27;k<134;k+=7)poly([[k,-30],[k+3,-22],[k+6,-22],[k+3,-30]],k>120?'#c89947':grip)
    poly([[122,-34],[137,-34],[142,-27],[137,-19],[122,-19]],grip,'#fcc368')
    poly([[-24,-49],[-15,-52],[23,-50],[21,-5],[14,-1],[-22,-1]],steel,'#cb9356')
    poly([[-22,-47],[-13,-49],[-13,-6],[-22,-5]],'#536370','#efd499')
    poly([[-12,-44],[15,-44],[14,-8],[-12,-8]],steel,'#9b6b30')
    for(const y of [-46,-11])poly([[-24,y-3],[23,y-3],[23,y+1],[-24,y+2]],brass)
    for(const x of [-19,19])for(const y of [-17,-27,-37])dot(c,x,y,1.3,brass,alpha*.8)
    poly([[1,-40],[12,-27],[1,-14],[-10,-27]],brass)
    poly([[1,-36],[9,-27],[1,-18],[-7,-27]],'#642a19')
    poly([[1,-32],[5,-27],[1,-23],[-3,-27]],'#ffc968')
    poly([[-23,-7],[22,-8],[21,-2],[-23,-1]],'#72321e','#fbb14d')
    glow(c,1,-26,12,gold,.21*alpha)
    glow(c,0,-1,36,hot,.34*alpha*(1-lift))
    c.restore()
  }
  function forge(c,p,a){
    hammer(c,p,a)
    const heat=wave(p,.09,.76)*a
    shard(c,0,-16,89,-1,4,hot,heat*.32)
    shard(c,0,-16,73,1,1.2,gold,heat*.62)
    glow(c,0,-16,34,hot,heat*.31)
    for(let i=0;i<3;i++){
      const age=(p-strikes[i])*2.47
      if(age<0||age>=1)continue
      const x0=[-31,20,-3][i],y0=-16
      const pulse=wave(age,.055,.065)*(1-age)**3*a
      glow(c,x0,y0,60,hot,pulse*.77)
      shard(c,x0,y0,105,-1,4.7,hot,.58*pulse)
      shard(c,x0,y0,65,-1,1.7,ivory,pulse)
      star(c,x0,y0,18,gold,pulse)
      for(const [u,v,k,f] of seeds){
        const q=(age-u*.055)/(.41+.6*v)
        if(q<=0||q>=1)continue
        const dx=Math.sign(k-.5)*(37+147*Math.abs(k-.5)*2)
        const dy=-(17+194*f*f)
        const x=x0+dx*q*(1-.18*q),y=y0+dy*q+129*q*q
        const tail=.051*(1-.72*q)*(.33+v)
        const light=a*wave(q,.05,.49)
        shard(c,x,y,dx*(1-.36*q)*tail,(dy+258*q)*tail,.62+v*.62,hot,light)
        dot(c,x,y,.63+k*.79,q<.5?ivory:gold,light)
      }
    }
  }

  // 五行精华绕轴分离。升起的晶屑先分色，随后随旋涡聚成一束。
  function distill(c,p,t,a,palette){
    const taper=1-.58*ease(p)
    const point=(q,i)=>{
      const r=(26+72*(1-q)**2)*taper
      const angle=TAU*q*1.47+t*2.68+i*TAU/3
      return [cos(angle)*r,63-q*131+sin(angle)*r*.24]
    }
    for(let i=0;i<3;i++){
      const col=palette[i%palette.length]
      c.beginPath()
      for(let k=0;k<=52;k++)c.lineTo(...point(k/52,i))
      silk(c,col,a*.67,1.35)
      for(let k=0;k<20;k++){
        const [u,v,f,l]=seeds[k+20*i]
        const q=fract(t*(.27+.25*v)+u),[x,y]=point(q,i)
        const alpha=a*wave(q)
        if(k%7===0)star(c,x,y,4.6,col,alpha)
        else shard(c,x+16*(f-.5),y+16*(l-.5),0,1.5+3*l,1.3,col,alpha)
      }
    }
    glow(c,0,-61,24,jade,a*.42)
  }

  // 成品出现后，金箔与回纹只绕外缘游走，中央留给共用图鉴。
  function coronet(c,t,a,down,scale){
    const col=down?'#ee9e60':gold
    c.save()
    c.scale(scale,scale)
    c.rotate(t*.31)
    const count=down?6:8
    for(let j=0;j<count;j++){
      c.rotate(TAU/count)
      if(down&&(j===1||j===4))continue
      const arc=PI/count
      for(let i=0;i<2;i++){
        c.beginPath()
        c.arc(0,0,65+4*i,-arc+.036,arc-.036)
        ink(c,col,a*(i?.74:.47),i?.85:.58)
      }
      c.beginPath()
      c.moveTo(68,-13)
      c.quadraticCurveTo(69,-4,76,0)
      c.quadraticCurveTo(69,4,68,13)
      ink(c,col,a*.82,.86)
      shard(c,70,0,3.2,0,1.45,ivory,a)
      for(const side of [-1,1])dot(c,68,side*8,1,col,a*.82)
      if(j%2===0)star(c,77,0,4+sin(5*t+j),col,a)
    }
    c.restore()
  }
  function release(c,p,t,kind,outcome,a){
    const lost=outcome==='fail'||outcome==='stop',down=outcome==='down'
    const col=lost?'#f17447':down?'#efaa62':kind==='material'?jade:gold
    const burst=wave(p,.21,.24)*fade(p,.55,.23)
    glow(c,0,0,69,col,(lost?.32:.72)*burst*a)
    if(!lost){
      const k=ease((p-.12)/.69)
      c.beginPath()
      c.arc(0,0,12+100*k,0,TAU)
      silk(c,col,a*.8*wave(k,.3,.39),1.4-k)
      coronet(c,t,a*fade(p,.18,.56),down,.67+.33*ease((p-.15)/.4))
    }
    for(const [u,v,f,k] of seeds){
      const age=(p-.12-.16*u)/(.55+.17*k)
      if(age<0||age>=1)continue
      const q=ease(age),angle=TAU*v
      const d=lost?12+64*q:20+q*(48+f*77)
      const x=cos(angle)*d
      const y=sin(angle)*d*(lost?.52:.88)+(lost?age*age*94:0)
      const alpha=a*wave(age,.09,.43)
      if(lost){
        if(k>.75)glow(c,x,y,14,col,.21*alpha)
        shard(c,x,y,2*cos(angle),1+5*age,1.1,col,alpha)
      }else if(k>.79)star(c,x,y,2+f*4,col,alpha)
      else shard(c,x,y,cos(angle)*(2+8*(1-q)),sin(angle)*(2+8*(1-q)),.9,col,alpha)
    }
  }
  function paint(c,{w,h,t=0,phase,p=0,kind='pill',colors=[],outcome='ok',cx=w/2,cy=h/2,scale=1}){
    const unit=Math.min(h/260,w/340)*scale
    if(!(unit>0))return
    const span=Math.min(296,w*.46/unit)
    const palette=colors.length?colors.map(col=>/^#[\da-f]{3}$/i.test(col)
      ?'#'+col.slice(1).split('').map(n=>n+n).join(''):col):[gold,jade,hot]
    p=clamp(p)
    const lost=outcome==='fail'||outcome==='stop'
    c.save()
    c.translate(cx,cy)
    c.scale(unit,unit)
    c.globalCompositeOperation='lighter'
    c.lineCap='round'
    c.lineJoin='round'
    const tail=phase==='gain'?fade(p,1,.68):1
    dust(c,t,span,.45*tail)
    if(phase==='feed')feed(c,p,t,span,palette)
    if(phase==='work'||phase==='finish'){
      const work=phase==='work'
      const intensity=work?fade(p,0,.13):fade(p,.35,0)
      if(intensity>0){
        const q=work?p:1
        if(kind==='seal'){
        c.save();c.scale(.8,.94);c.translate(0,-5);script(c,q,t,intensity);c.restore()
      }
        else if(kind==='forge')forge(c,q,intensity)
        else if(kind==='material')distill(c,q,t,intensity,palette)
        else furnace(c,q,t,intensity)
      }
    }
    if(phase==='finish')release(c,p,t,kind,outcome,1)
    if(phase==='gain'&&!lost)coronet(c,t,tail,outcome==='down',1)
    c.restore()
  }
  return Object.freeze({paint})
})()

// 生产回放读取同一次行动的公开快照。每帧从炉次表恢复累计值，倒放、拖动或重播都不会再次结算。
export const CraftReplay=(()=>{
'use strict'
const assetRoot=globalThis.document?.currentScript?.src||globalThis.document?.baseURI
const fmt=n=>n.toLocaleString('zh-CN',{maximumFractionDigits:4})
const plus=n=>(n>0?'+':'')+fmt(n)
const clamp=n=>Math.max(0,Math.min(1,n))
const duration=s=>[Math.floor(s/3600)+'小时',Math.floor(s%3600/60)+'分',s%60+'秒'].filter(x=>!x.startsWith('0')).join('')||'0秒'
const palette={金:'#ffdb78',水:'#78c9ff',木:'#7deab7',火:'#ff874d',土:'#e8ad78',混沌:'#e1a1ff'}
const glyphs={
  start:'M7 4 20 12 7 20Z', pause:'M8 5v14M16 5v14', back:'M5 5v14M19 5 9 12l10 7z', forward:'M19 5v14M5 5l10 7-10 7z',
  again:'M3 5v6h6M3.5 10a8.5 8.5 0 1 1 1 7',
  book:'M3 4h18M3 20h18M5 2v20M19 2v20M9 9h6M9 14h6',
  lens:'M15 15l6 6M4 10a6 6 0 1 1 12 0 6 6 0 1 1-12 0M7 10h6M10 7v6'
}
function symbol(name){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('aria-hidden','true')
  svg.setAttribute('class','cr-glyph cr-'+name)
  const path=document.createElementNS(svg.namespaceURI,'path')
  path.setAttribute('d',glyphs[name])
  svg.append(path)
  return svg
}
function el(parent,tag,cls,text){
  const node=document.createElement(tag)
  node.className=cls
  if(text!=null)node.textContent=text
  parent.append(node)
  return node
}
function btn(parent,cls,label,click,sym,iconOnly=false){
  const b=el(parent,'button',cls)
  b.type='button'
  if(sym)b.append(symbol(sym))
  if(iconOnly){b.setAttribute('aria-label',label);b.title=label}
  else b.append(label)
  b.onclick=click
  return b
}
const pressed=(b,on)=>b.setAttribute('aria-pressed',String(on))
const art=(parent,item,size)=>parent.insertAdjacentHTML('beforeend',RemakeIcons.icon(item,{size}))
const kindOf=d=>d.tool==='process_material'?'material':d.skill==='炼器'?'forge':d.skill==='制符'?'seal':'pill'
const grade=m=>m.大境界+' · '+m.品质+'品'
const unitOf=d=>d.result?.形式==='丹药'?'枚':d.result?.形式==='符箓'?'张':d.result?.类型==='武器'?'柄':d.tool==='process_material'?'份':'件'
const status=(d,b)=>b.interrupted?'stop':!b.count?'fail':d.tool==='process_material'&&!d.success?'down':'ok'
function conclusion(d){
  if(d.reason)return d.reason+'中断'
  if(!d.count)return '试制未成'
  if(d.asset)return d.operations.join('')==='修复'?'修复完成':'改铸完成'
  if(d.tool==='process_material'){
    if(!d.success)return d.result.大境界!==d.mats[0].大境界?'降境得材':
      d.result.品质!==d.mats[0].品质?'降品得材':'加工失败 · 已至最低档'
    return d.result.名称===d.mats[0].名称?'提纯成功':'加工成功'
  }
  if(d.count<d.planned)return '部分制成'
  return d.newRecipe?'新方入册':'炼制完成'
}
function valid(d,trace){
  const bs=trace?.batches
  if(!bs?.length||!trace.check||!d.mats?.length||!d.skill||!d.planned||d.count&&!d.result)return false
  if(d.tool==='process_material'&&(!d.result?.五行精华||!d.mats[0]?.五行精华||!d.element))return false
  const sum=k=>bs.reduce((v,b)=>v+(b[k]||0),0)
  return sum('count')===d.count&&sum('paid')===d.paid&&sum('seconds')===trace.seconds&&sum('gain')===(d.gain||0)
}
const inputs=d=>d.plannedInputs??d.planned
function schedule(d,trace){
  const frames=[]
  const kind=kindOf(d),steps=trace.batches,unit=unitOf(d)
  let paid=0,count=0,gain=0,seconds=0,time=0
  for(const [i,b] of steps.entries()){
    const outcome=status(d,b)
    const add=(phase,label,span,note)=>{
      const frame={start:time,end:Math.round((time+span)*100)/100,phase,label,i,outcome,b,paid,count,gain,seconds,note}
      frames.push(frame)
      time=frame.end
    }
    const first=i===0
    const op=({pill:'凝丹',forge:d.asset?'改铸':'锻打',seal:'运笔',material:d.mats[0].名称===d.result?.名称?'提纯':'研磨'})[kind]
    const c=trace.check
    const intro=first&&d.asset?d.asset.名称+' · '+d.operations.join('、'):d.mats.length===1?d.mats[0].名称+' ×'+b.paid:d.mats.length+' 味材料，各投 '+b.paid+' 份'
    add('feed',first?'投料':'添料',first?1.85:1.35,intro)
    paid+=b.paid
    const boost=d.aids?.length
    const check=b.kind==='复刻'&&i?'单炉可制 '+trace.capacity+' '+unit+'，本炉投 '+b.paid+' 份':
      d.furnace?d.furnace.来源+'　表现 '+plus(c.score)+' → '+plus(d.furnace.终表现)+'　完炉必成':
      '能力 '+fmt(c.ability)+'　门槛 '+fmt(c.threshold)+'　表现 '+plus(c.score)
    add('work',op,first?(boost?3.6:2.85):2.1,check)
    const settle=b.interrupted?d.reason+'，本次投料未收回'+(d.asset?'，原装备保留':''):
      !b.count?'试制失败，余下 '+(inputs(d)-paid)+' 份未投':
      d.asset?d.asset.名称+' → '+d.result.名称+'　完整度 '+d.asset.完整度+' → '+d.result.完整度:
      kind==='material'?grade(d.mats[0])+' → '+grade(d.result):
      d.result.名称+' ×'+b.count+(b.gain!=null?'　'+d.skill+'熟练度 +'+b.gain:'')
    add('finish',b.interrupted?'中断':!b.count?'未成':({pill:'开炉',forge:'淬火',seal:'成符',material:'取材'})[kind],2.1,settle)
    seconds+=b.seconds
    count+=b.count
    gain+=b.gain||0
    if(i===steps.length-1){
      add('gain','结算',1.8,conclusion(d))
    }
  }
  return frames
}
function snapshot(frame,p){
  const {phase,b}=frame
  const fed=phase==='feed'&&p>=.58
  const hit=phase==='finish'&&p>=.33
  return {paid:frame.paid+(fed?b.paid:0),count:frame.count+(hit?b.count:0),gain:frame.gain+(hit?b.gain||0:0),seconds:frame.seconds+(hit?b.seconds:0),hit}
}
const exact=n=>n.toLocaleString('zh-CN',{maximumFractionDigits:6})
const carryText=n=>exact(Math.floor(n*1e6)/1e6)
const elements=['金','木','水','火','土']
const total=m=>elements.reduce((s,k)=>s+(m.五行精华[k]||0),0)
function changes(d){
  const a=d.mats[0].五行精华,b=d.result.五行精华
  return elements.filter(k=>a[k]!==b[k]).map(k=>[k,fmt(a[k]||0)+' → '+fmt(b[k]||0)])
}
function balance(d,trace){
  const parts=[]
  const part=(text,cls='',element)=>parts.push({text,cls,element})
  if(d.tool==='process_material'){
    const delta=changes(d)
    if(!delta.length)part('五行精华未变')
    for(const [k,label] of delta)part(k+' '+label,'element',k)
  }
  if(d.recipe){
    part((d.newRecipe?'掌握':'依方')+'《'+d.recipe+'》','recipe')
    for(const a of d.aids||[])part(a.类型+' · '+a.名称+' '+plus(a.分数)+' 分')
  }
  if(d.furnace)part(d.furnace.来源+(d.furnace.倍数===2?' · 产量翻倍':'')+(d.furnace.专用?' · 灵炉专方':''),'process')
  if(d.operations)part((d.reason?'原定工序　':'工序　')+d.operations.join('、'),'process')
  if(d.reason||d.count<d.planned){
    if(d.asset)part(d.paid?'原装备保留，已投材料消耗':'原装备保留','loss')
    else if(d.tool!=='process_material'){
      if(d.reason)part('中断这炉已耗每种 '+trace.batches.at(-1).paid+' 份','loss')
      else if(!d.count)part('未获得新配方','loss')
      if(inputs(d)>d.paid)part('每种剩 '+(inputs(d)-d.paid)+' 份未投','loss')
      if(d.receipt.变化.some(s=>s.includes('未达稳定复刻门槛')))part('未达稳定复刻门槛','loss')
    }
  }
  for(const line of d.extras||[])if(line!==d.reason)part(line,'loss')
  const g=d.growth
  if(g){
    if(g.研发所得)part('实践 +'+fmt(g.实践所得)+'　首次研发 +'+fmt(g.研发所得),'practice')
    else if(g.首件效率!=null)part('首件效率 '+fmt(g.首件效率*100)+'%','practice')
    if(g.余量&&!g.研发所得)part('结转余量 '+carryText(g.余量))
  }
  return parts
}
function buildLedger(body,d,trace,select){
  const c=trace.check,m=trace.math
  const row=(k,v,cls='')=>{
    const r=el(body,'div','cr-detail '+cls)
    el(r,'span','',k)
    el(r,'span','',v)
  }
  const group=title=>el(body,'h3','',title)
  const note=text=>el(body,'p','cr-note',text)
  const add=n=>n===0?'':(n>0?' + ':' − ')+exact(Math.abs(n))
  const op=d.tool==='craft_batch'?'复刻':d.asset?'改铸':d.tool==='process_material'?'加工':'试制'
  const summary=el(body,'div','cr-equation')
  for(const [label,n] of [['能力',c.ability],['门槛',c.threshold],['表现',c.score]]){
    const cell=el(summary,'span','')
    el(cell,'small','',label)
    el(cell,'b',label==='表现'?c.score<0?'cr-negative':'cr-positive':'',label==='表现'?plus(n):exact(n))
  }
  group('能力')
  if(m){
    row(d.skill+'判定分','5 × log₁₀('+fmt(m.base)+' + 20 × '+fmt(m.skill)+' ÷ '+m.divisor+')，四舍五入得 '+m.skillScore)
    note('境界基数 '+fmt(m.base)+'，开工前'+d.skill+'熟练度 '+fmt(m.skill)+'。')
  }else row('基础能力',fmt(c.ability-c.aid))
  if(c.tool)row('器具辅助',plus(c.tool))
  for(const a of d.aids||[])row(a.类型+' · '+a.名称,'+'+exact(a.分数))
  if(c.aid)row('合计',exact(c.ability-c.aid)+' + '+exact(c.aid)+' = '+exact(c.ability))
  group(op+'判定')
  if(m){
    row('主材境界',d.mats[0].大境界+'　5 × '+m.realm+' = '+5*m.realm)
    row('品质难度',m.grade+'品　+'+m.gradeCost)
    if(m.impurity)row('杂质难度','+'+exact(m.impurity))
    if(c.resonance)row('材料共鸣','共鸣系数 '+exact(m.ring)+'，门槛'+add(-c.resonance))
    if(c.extra)row('多项改铸','附加难度 +'+fmt(c.extra))
    if(m.discount)row(op+'减难','−'+fmt(m.discount))
    row('门槛',5*m.realm+add(m.gradeCost)+add(m.impurity)+add(-c.resonance)+add(c.extra)+add(-m.discount)+' = '+exact(c.threshold))
  }
  row('表现',exact(c.ability)+' − '+exact(c.threshold)+' = '+exact(c.ability-c.threshold)+'，向下取整得 '+plus(c.score),c.score<0?'cr-negative':'cr-positive')
  if(d.tool==='process_material'){
    const old=d.mats[0],now=d.result
    row('处理结果',(d.success?'成功':'失败')+'　'+grade(old)+' → '+grade(now),d.success?'cr-positive':'cr-negative')
    if(m?.transfer){
      const contributions=Object.entries(m.transfer)
      if(contributions.length){
        row('转入'+d.element+'精华',contributions.map(([k,v])=>k+' '+fmt(v)).join(' + ')+' = '+fmt(contributions.reduce((s,[,v])=>s+v,0)))
        note('其余每行按原量的 40% 四舍五入，非零时最少转移 1 点。')
      }else row('五行转移','原料已是纯'+d.element+'，无需转移')
      if(!d.success)note('失败先降一品，已经是凡品时改降一境。按新上限等比收缩，取整后的差额按小数余数补齐。')
      row('精华总量',fmt(total(old))+' → '+fmt(total(now))+'　'+grade(now)+'上限 '+fmt(m.cap))
    }
    for(const [k,v] of changes(d))row(k+'精华',v)
  }else if(m?.repeat!=null){
    row('复刻判定','门槛 '+exact(c.threshold+m.discount-m.repeatDiscount)+'，表现 '+plus(m.repeat)+(m.repeat>=0?'，可以复刻':'，无法稳定复刻'))
  }
  if(d.furnace){
    const f=d.furnace
    row(f.来源,'完炉必成，表现 '+plus(c.score)+' → '+plus(f.终表现)+(f.倍数===2?'，每份成品 ×2':''))
    if(d.result)row('炉炼成品',f.原品+'品 → '+d.result.品质+'品，词条预算再加 '+f.预算加成+'%')
  }
  if(trace.quality){
    const q=trace.quality
    row('制造加成','工艺 '+q.craft+' 档、材料 '+q.material+' 档，取较低档 × 10% = '+plus(q.bonus)+'%')
  }
  if(trace.capacity&&trace.batches.some(b=>b.kind==='复刻'))row('复刻炉量',trace.baseCapacity+' → '+trace.capacity+' '+unitOf(d))
  if(d.operations)row(d.reason?'计划工序':'合并工序',d.operations.join('、')+'，只投一次料')
  note('数值最多显示六位小数，判定取自本次试算。')
  group('投料与产出')
  const table=el(body,'table','cr-table')
  const th=el(el(table,'thead',''),'tr','')
  for(const label of ['工序','用时','每种耗料','产出','熟练度'])el(th,'th','',label).scope='col'
  const rows=el(table,'tbody','')
  trace.batches.forEach((batch,i)=>{
    const tr=el(rows,'tr','')
    btn(el(tr,'td',''),'cr-to-batch',(i+1)+' · '+batch.kind,()=>select(i))
    el(tr,'td','',duration(batch.seconds))
    el(tr,'td','',batch.paid)
    el(tr,'td',batch.interrupted?'cr-negative':'',batch.interrupted?'中断':batch.count)
    el(tr,'td','',batch.gain!=null?'+'+batch.gain:'—')
  })
  if(trace.batches.length>1)row('累计','每种消耗 '+d.paid+' 份，制成 '+d.count+' '+unitOf(d))
  if(d.reason)row('中断',d.reason+'，原定 '+duration(trace.plannedSeconds)+'，实际 '+duration(trace.seconds),'cr-negative')
  if(inputs(d)>d.paid)row('未投材料','每种 '+(inputs(d)-d.paid)+' 份')
  if(d.growth){
    const g=d.growth
    group(d.skill+'熟练度')
    if(m?.basis){
      row('首件效率',fmt(m.basis)+' ÷ ('+fmt(m.basis)+' + '+fmt(g.原值)+') ≈ '+exact(g.首件效率*100)+'%')
      row('首件实践',exact(m.practice)+' × '+exact(g.首件效率)+' ≈ '+exact(m.practice*g.首件效率))
      if(m.invention)row('首创奖励',exact(m.invention)+' × '+exact(g.首件效率)+' ≈ '+exact(m.invention*g.首件效率))
      if(m.carry)row('上次余量',carryText(m.carry))
      note('每件按当时熟练度计算效率，实践所得的小数累积到下一件。'+(g.研发所得?'首次研发沿用开工前的效率。':'')+'余量按回执截取六位小数。')
    }
    row('实践所得','+'+g.实践所得)
    if(g.研发所得)row('首次研发','+'+g.研发所得)
    row('结算',fmt(g.原值)+' → '+fmt(g.新值)+'　+'+d.gain,'cr-positive')
    if(g.余量)row('结转余量',carryText(g.余量))
    if(trace.batches.length>1)el(body,'p','cr-note','逐炉显示本次熟练度的构成，整次行动只入账一次。')
  }
  group('原始回执')
  for(const line of d.receipt.变化)el(body,'p','pr-line',line)
  if(m)note('演算使用当次离线试算记录。原始回执只保留正文接口返回的变化。')
}

function mount(host,d,trace,options,items){
  const root=host.querySelector('.pr-panel:not(.pr-brief)')
  if(!root||!valid(d,trace))return
  const kind=kindOf(d),frames=schedule(d,trace),unit=unitOf(d)
  const full=frames.at(-1).end
  const multi=trace.batches.length>1
  const material=kind==='material'
  const heading=root.querySelector('.pr-heading')
  const tabs=el(heading,'div','cr-tabs')
  const controls=[
    ['replay','回放','start'],['receipt','演算','book']
  ]
  tabs.setAttribute('role','group')
  tabs.setAttribute('aria-label','生产记录')
  const views=controls.map(([v,label,sym])=>btn(tabs,'cr-tab',label,()=>{if(v!==active)view(v,true)},sym))
  const receipt=el(root,'div','cr-ledger')
  buildLedger(receipt,d,trace,i=>{
    view('replay',true)
    seekBatch(i)
    run.focus({preventScroll:true})
    root.scrollIntoView({block:'nearest'})
  })
  const screen=el(root,'div','cr-screen')
  screen.dataset.kind=kind
  const stage=el(screen,'div','cr-stage')
  const scenery=el(stage,'div','cr-scenery')
  const painting=el(scenery,'img','cr-painting')
  painting.alt=''
  painting.width=1659
  painting.height=948
  painting.src=options.painting?.(kind)??new URL('../生产加工/画稿/'+({pill:'金炉',seal:'书符',forge:'锻台',material:'玉臼'})[kind]+'.webp',assetRoot).href
  screen.style.setProperty('--painting','url("'+painting.src+'")')
  scenery.setAttribute('aria-hidden','true')
  const canvas=el(stage,'canvas','cr-effects')
  canvas.setAttribute('aria-hidden','true')
  const ctx=canvas.getContext('2d')
  const left=el(stage,'div','cr-left')
  el(left,'div','cr-side-title',d.asset?'原器与耗材':kind==='pill'?'入炉材料':'所用材料')
  const list=el(left,'div','cr-list')
  const {original,target:product,mats:ingredients,inspect,effects,essence}=items
  const invoke=entry=>()=>{
    pause()
    inspect(entry)
  }
  const itemButtons=[]
  function makeEntry(item,key,base){
    const b=btn(list,'cr-mat','',invoke(base))
    b.setAttribute('aria-label','查看'+item.名称+'本次结算详情')
    b.setAttribute('aria-haspopup','dialog')
    art(b,item,42)
    const info=el(b,'span','cr-mat-info')
    el(info,'span','cr-mat-name',item.名称)
    const amount=el(info,'span','cr-mat-count')
    if(key<0||material){
      el(info,'span','cr-rank',grade(item))
      if(key<0)el(info,'span','cr-trait',effects(item)[0])
    }
    if(key<0)amount.textContent='原装备'
    else itemButtons.push({b,amount})
    return b
  }
  if(d.asset)makeEntry(d.asset,-1,original)
  d.mats.forEach((m,i)=>makeEntry(m,i,ingredients[i]||original))
  const bottom=el(left,'div','cr-base')
  const source=el(bottom,'span','cr-base-text')
  const leftBar=el(el(bottom,'span','cr-bar'),'i','')
  const right=el(stage,'div','cr-right')
  el(right,'div','cr-side-title',d.asset?'改铸结果':'本次所得')
  const empty=el(right,'div','cr-wait')
  el(empty,'span','cr-orbit')
  const emptyText=el(empty,'span','cr-waiting')
  const target=product||d.asset&&original
  const result=target?btn(right,'cr-item','',invoke(target)):null
  let qty
  if(result){
    const item=d.result||d.asset
    result.setAttribute('aria-label','查看'+item.名称+'本次结算详情')
    result.setAttribute('aria-haspopup','dialog')
    art(result,item,58)
    const text=el(result,'span','cr-yield')
    el(text,'strong','',item.名称)
    qty=el(text,'span','cr-quantity')
    const trait=effects(item)[0]
    if(trait)el(text,'span','cr-trait',trait)
  }
  const gauges=el(right,'div','cr-base')
  const made=el(gauges,'span','cr-base-text')
  const rightBar=el(el(gauges,'span','cr-bar'),'i','')
  const gain=el(gauges,'span','cr-skill')
  const stageTop=el(stage,'div','cr-topline')
  const beat=el(stage,'span','cr-word')
  const subtitle=el(stage,'span','cr-subword')
  const transit=el(stage,'div','cr-transit')
  transit.setAttribute('aria-hidden','true')
  const floating=d.mats.map(m=>{
    const wrap=el(transit,'div','cr-flight')
    art(wrap,m,40)
    return wrap
  })
  const loot=el(transit,'div','cr-loot')
  if(d.result)art(loot,d.result,68)
  const seal=el(transit,'span','cr-fail')
  const costJump=el(transit,'span','cr-change cr-change-cost')
  const gainJump=el(transit,'span','cr-change cr-change-gain')
  const action=el(screen,'div','cr-strip')
  const settled=el(action,'div','cr-settled')
  for(const {text,cls,element} of balance(d,trace)){
    const item=el(settled,'span','cr-fact '+cls)
    if(cls==='recipe')art(item,{类型:'配方',名称:d.recipe},22)
    if(element){
      const k=el(item,'b','',element)
      k.style.color=palette[element]
      item.append(text.slice(1))
    }else item.append(text)
  }
  const note=el(action,'div','cr-note-line')
  const headline=el(note,'strong','')
  const description=el(note,'span','')
  btn(action,'cr-detail-btn','细看',()=>{
    view('receipt',true)
    views[1].focus({preventScroll:true})
    heading.scrollIntoView({block:'nearest'})
  },'lens')
  const player=el(screen,'div','cr-player')
  const transport=el(player,'div','cr-transport')
  const before=btn(transport,'cr-prev','上一段',()=>seek(index-1),'back',true)
  const run=btn(transport,'cr-play','播放',()=>playing?pause():start(),'start',true)
  const after=btn(transport,'cr-next','下一段',()=>seek(index+1),'forward',true)
  const timeline=el(player,'div','cr-track')
  const scale=el(timeline,'div','cr-track-line')
  const fill=el(scale,'div','cr-progress')
  for(const f of frames){
    const tick=el(scale,'span',f.phase==='feed'?'cr-break':'')
    tick.style.left=(100*f.start/full)+'%'
  }
  const slider=el(timeline,'input','cr-seek')
  Object.assign(slider,{type:'range',min:0,max:full,step:.01,value:0})
  slider.setAttribute('aria-label','定位制作过程')
  slider.oninput=()=>{pause();jump(Number(slider.value))}
  const timer=el(player,'span','cr-timer')
  const rates=el(player,'div','cr-speeds')
  rates.setAttribute('role','group')
  rates.setAttribute('aria-label','回放速度')
  const speeds=[.5,1,2]
  const speedButtons=speeds.map(rate=>btn(rates,'',rate+'×',()=>setRate(rate)))
  const rail=el(screen,'div','cr-steps')
  rail.setAttribute('role','group')
  rail.setAttribute('aria-label','定位工序')
  const steps=frames.map((f,j)=>{
    const b=btn(rail,'cr-step','',()=>seek(j))
    const text=multi&&f.phase==='feed'?'第'+(f.i+1)+'炉':f.label
    el(b,'span','',text)
    const info=f.phase==='gain'?(d.gain!=null?'熟练 +'+d.gain:conclusion(d)):
      f.phase==='feed'?'各耗 '+f.b.paid:f.phase==='work'?f.b.kind:
      f.b.interrupted?d.reason:f.b.count?'得 '+f.b.count+' '+unit:'无产出'
    el(b,'small','',info)
    b.setAttribute('aria-label',(multi?'第'+(f.i+1)+'炉，':'')+f.label+'，'+info)
    return b
  })
  const announce=el(screen,'span','cr-sr')
  announce.setAttribute('role','status')
  const colors=material?Object.entries(d.mats[0].五行精华).filter(([,n])=>n).map(([k])=>palette[k]):
    d.mats.map(m=>palette[RemakeIcons.ref(m).element]||'#ffce68')
  let active,playing=false,enabled=options.enabled!==false,rate=1,time=0,index=0,raf=0,prev=0,lastKey='',w=0,h=0,cy=0,artHeight=0,lastMode
  const coord=[]
  function measure(){
    if(active!=='replay'||!host.isConnected)return
    const bounds=stage.getBoundingClientRect()
    if(!bounds.width||!bounds.height)return
    const small=bounds.width<=630
    const bg=scenery.getBoundingClientRect()
    w=bounds.width;h=bounds.height
    cy=bg.top-bounds.top+bg.height/2
    artHeight=bg.height
    coord.length=0
    for(const obj of itemButtons){
      const r=obj.b.firstElementChild.getBoundingClientRect()
      coord.push([r.left-bounds.left+r.width/2,r.top-bounds.top+r.height/2])
    }
    const dpr=Math.min(2,window.devicePixelRatio||1)
    canvas.width=Math.round(w*dpr)
    canvas.height=Math.round(h*dpr)
    ctx.setTransform(dpr,0,0,dpr,0,0)
    if(small!==lastMode){lastMode=small;lastKey=''}
    jump(time)
  }
  function animate(f,p){
    if(!w||!h)return
    ctx.clearRect(0,0,w,h)
    const {phase,outcome}=f
    const dim=artHeight/Math.min(h,260*w/340)
    RemakeCraftFX.paint(ctx,{w,h,t:time,p:phase==='gain'?p*.82:p,kind,phase,outcome,colors,cy,scale:dim})
    for(const [i,wrap] of floating.entries()){
      const q=clamp((p-i*.09)/.59)
      const on=phase==='feed'&&q>0&&q<1
      wrap.hidden=!on
      if(!on||!coord[i])continue
      const [x,y]=coord[i]
      const a=q*q*(3-2*q)
      const rise=Math.sin(q*Math.PI)
      const dx=x+(w/2-x)*a+rise*(lastMode?i*18-24:0)
      const dy=y+(cy-y)*a-rise*(lastMode?28:48+16*i)
      wrap.style.transform='translate('+dx+'px,'+dy+'px) translate(-50%,-50%) scale('+(1.03+.24*rise-.77*a)+') rotate('+(q*32-12)+'deg)'
      wrap.style.opacity=clamp((1-q)*5)*clamp(q*8)
    }
    const reveal=phase==='finish'?clamp((p-.26)/.32):phase==='gain'?1:0
    const success=outcome==='ok'||outcome==='down'
    loot.hidden=!success||!reveal
    seal.hidden=success||!reveal
    const shown=success?loot:seal
    if(reveal){
      const s=(.4+.6*reveal+.2*Math.sin(reveal*Math.PI))*Math.min(1.25,artHeight/260)
      shown.style.transform='translate(-50%,-50%) scale('+s+')'
      shown.style.opacity=reveal
    }
    const float=(item,q)=>{
      item.hidden=q<0||q>=1
      if(!item.hidden){
        item.style.opacity=Math.min(clamp(q*7),clamp(3.8*(1-q)))
        item.style.transform='translate(-50%,'+(-24*q)+'px) scale('+(.92+.14*Math.sin(q*Math.PI))+')'
      }
    }
    float(costJump,phase==='feed'?(p-.58)/.42:-1)
    float(gainJump,phase==='finish'?(p-.33)/.67:-1)
    const flash=phase==='finish'?clamp(1-Math.abs(p-.36)*6):0
    scenery.style.setProperty('--shade',reveal*.42)
    scenery.style.setProperty('--glow',flash*.42)
    fill.style.transform='scaleX('+time/full+')'
    slider.value=time
    steps[index].style.setProperty('--elapsed',p*100+'%')
  }
  function update(f,p){
    const {phase,b,i,outcome}=f
    const {paid,count,gain:earned,hit}=snapshot(f,p)
    const done=phase==='gain'
    const passed=done||hit
    const lost=outcome==='fail'||outcome==='stop'
    const work=phase==='work'
    const early=work&&p<.49&&!i
    const stamp=phase==='gain'?conclusion(d):phase==='feed'?b.kind+'投料':
      work?({pill:'炉火凝丹',seal:'落笔成纹',material:'淬炼精华',forge:d.asset?'锤炼旧器':'百炼成锋'})[kind]:
      !hit?'收势':lost||outcome==='down'?conclusion(d):({pill:'丹成',seal:'符成',material:'得材',forge:d.asset?'改铸完成':'剑成'})[kind]
    const key=[index,paid,hit,early,time>=full].join('/')
    if(key===lastKey)return
    lastKey=key
    const received=count>0||!!(d.asset&&lost&&passed)
    stage.dataset.phase=phase
    stage.dataset.tone=passed?outcome:'ok'
    stageTop.textContent=done&&d.rounds!=null?'完炉 '+d.rounds+' 次':multi?'第 '+(i+1)+' 炉 · '+b.kind:d.operations?d.operations.length+' 道工序':d.tool==='craft_batch'?'按方复刻':d.receipt.标题
    beat.textContent=stamp
    seal.textContent=outcome==='fail'?'未成':'中断'
    costJump.textContent='各 −'+b.paid
    gainJump.textContent=lost?'损耗 '+b.paid:material&&d.element?
      d.element+' '+plus(d.result.五行精华[d.element]-d.mats[0].五行精华[d.element]):
      b.gain?d.skill+' +'+b.gain:'熟练度 +0'
    const q=trace.quality,c=trace.check
    const aids=(d.aids||[]).map(a=>a.名称+' '+plus(a.分数)).join('　')
    const facts=early?(aids||[c.tool?'器具辅助 '+plus(c.tool):'',c.extra?'工序难度 '+plus(c.extra):'',c.resonance?'共鸣减难 '+fmt(c.resonance):''].filter(Boolean).join('　')):''
    const extra=work?(early&&facts?'辅助已计入能力':q&&!i?'工艺 '+q.craft+' 档 · 材料 '+q.material+' 档 · 加成 '+plus(q.bonus)+'%':
      d.operations?d.operations.join('、'):material?'炼器表现 '+plus(c.score):'本炉投料 '+b.paid+' 份'):
      phase==='feed'?'每种 −'+b.paid:
      !passed?'':done?'历时 '+d.receipt.经过时间:
      lost?(d.asset?'原装备保留':'本炉无产出'):d.asset?d.result.名称:d.result.名称+' ×'+b.count
    subtitle.textContent=extra
    if(hit&&d.asset&&d.result){
      const old=effects(d.asset)[0],now=effects(d.result)[0]
      if(old&&now&&old!==now)subtitle.textContent=old+' → '+now
    }
    if(hit&&d.newRecipe&&!i&&d.growth?.研发所得)subtitle.textContent='首次研发 +'+d.growth.研发所得+' · 实践 +'+(b.gain-d.growth.研发所得)
    itemButtons.forEach(({amount},j)=>{
      amount.textContent=material?essence(d.mats[0]):(j?'辅':'主')+'材 '+(paid?'−'+paid:'未投')
    })
    source.textContent=material?'消耗 '+paid+' 份':'每种已耗 '+paid+' / '+inputs(d)
    leftBar.style.transform='scaleX('+paid/inputs(d)+')'
    if(result){
      result.hidden=!received
      qty.textContent=d.asset?grade(d.result||d.asset):'×'+count+'　'+grade(d.result)
    }
    empty.hidden=!!received
    emptyText.textContent=passed&&lost?'未得成品':work?'炼制中':'待出炉'
    made.textContent=d.asset?'完整度 '+d.asset.完整度+(received?' → '+(d.result||d.asset).完整度:''):
      material?(received?'精华合计 '+fmt(total(d.result)):'原料精华 '+fmt(total(d.mats[0]))):
      '已制 '+count+' / '+d.planned+' '+unit
    rightBar.style.transform='scaleX('+(d.asset?(received&&d.result?d.result.完整度:d.asset.完整度)/100:material&&received?total(d.result)/total(d.mats[0]):count/d.planned)+')'
    if(material){
      const parts=elements.filter(k=>d.result.五行精华[k]>0)
      if(received&&parts.length===1)made.textContent=parts[0]+'精华 '+fmt(total(d.result))
      gain.textContent=received?essence(d.result):'目标 · '+d.element
      gain.hidden=received&&parts.length!==2
    }else{
      gain.replaceChildren(d.skill+'熟练度')
      el(gain,'b','', ' +'+fmt(earned))
      if(done&&d.growth)el(gain,'span','cr-values',fmt(d.growth.原值)+' → '+fmt(d.growth.新值))
    }
    settled.hidden=!done
    note.hidden=done
    headline.textContent=done?'结算':phase==='feed'?'投料':work?facts?'助力':'判定':hit?(lost?'损耗':'所得'):'收势'
    description.textContent=facts||(phase==='finish'&&!hit?'本炉历时 '+duration(b.seconds):f.note)
    before.disabled=index===0
    after.disabled=index===frames.length-1
    const pos=(index+1)+' / '+frames.length
    timer.textContent=pos
    slider.setAttribute('aria-valuetext',pos+'　'+stamp)
    steps.forEach((e,k)=>pressed(e,k===index))
    if(!playing||time>=full)announce.textContent=stamp+'，'+(done?settled.innerText:description.textContent)
  }

  function sync(){
    const ended=time>=full
    const name=playing?'暂停':ended?'重新播放':'播放'
    run.setAttribute('aria-label',name)
    run.title=name
    run.replaceChildren(symbol(playing?'pause':ended?'again':'start'))
    run.disabled=!enabled
    for(const b of speedButtons)b.disabled=!enabled
  }
  function setRate(value){
    rate=speeds.includes(value)?value:1
    speedButtons.forEach((b,i)=>pressed(b,speeds[i]===rate))
    if(active)options.onRate?.(rate)
  }
  function jump(value){
    time=Math.min(full,Math.max(0,value))
    const j=frames.findIndex(f=>f.end>time)
    const next=j<0?frames.length-1:j
    if(next!==index||!lastKey){
      const b=steps[next]
      if(b.offsetLeft<rail.scrollLeft||b.offsetLeft+b.offsetWidth>rail.scrollLeft+rail.clientWidth)
        rail.scrollLeft=b.offsetLeft-(rail.clientWidth-b.offsetWidth)/2
      index=next
    }
    const f=frames[index],p=clamp((time-f.start)/(f.end-f.start))
    update(f,p)
    animate(f,p)
    if(!playing)sync()
  }
  function tick(now){
    if(!playing)return
    if(!host.isConnected||active!=='replay'){pause();return}
    const dt=Math.min(.12,Math.max(0,now-prev)/1000)
    prev=now
    jump(time+dt*rate)
    if(time>=full)pause()
    else raf=requestAnimationFrame(tick)
  }
  function pause(){
    playing=false
    document.removeEventListener('visibilitychange',visibility)
    cancelAnimationFrame(raf)
    sync()
  }
  function start(){
    if(!enabled||active!=='replay')return
    pause()
    if(time>=full)jump(0)
    playing=true
    document.addEventListener('visibilitychange',visibility)
    sync()
    prev=performance.now()
    raf=requestAnimationFrame(tick)
  }
  function seek(k){
    const f=frames[k]
    if(!f)return
    pause()
    jump(f.phase==='gain'?full:f.start+(f.end-f.start)*(f.phase==='feed'?.86:f.phase==='finish'?.64:.79))
  }
  function seekBatch(i){
    seek(frames.findIndex(f=>f.i===i&&f.phase==='finish'))
  }
  function view(v,user=false){
    pause()
    const initial=!active
    active=v==='receipt'?'receipt':'replay'
    root.dataset.mode=active
    views.forEach((b,i)=>pressed(b,controls[i][0]===active))
    screen.hidden=active!=='replay'
    receipt.hidden=active!=='receipt'
    if(active==='replay'){
      measure()
      if((!enabled&&!time)||(initial&&options.atEnd))jump(full)
      else if(initial||user&&time===0)start()
    }else{
      receipt.querySelectorAll('tbody tr').forEach((r,i)=>r.classList.toggle('cr-current',i===frames[index].i))
    }
    if(user)options.onView?.(active)
  }
  function motion(on){
    enabled=on
    if(!enabled)pause()
    else if(active==='replay'&&!options.atEnd)start()
    sync()
  }
  function restart(){
    pause()
    jump(0)
    view('replay',true)
  }
  const resize=new ResizeObserver(measure)
  resize.observe(stage)
  const visibility=()=>{if(document.hidden)pause()}
  setRate(options.rate)
  view(options.view)
  return {restart,motion,pause,destroy(){
    pause()
    resize.disconnect()
  }}
}
return Object.freeze({mount,schedule,snapshot,balance})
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
  --mark:var(--seal);--jade:#16675e;--sheet:var(--day-sheet);--wash:var(--day-wash);
  color:var(--ink);margin:24px 0;overflow-wrap:anywhere;line-height:1.5;
  background:var(--day-clouds,linear-gradient(110deg,var(--wash),transparent 33% 78%,var(--wash)),var(--sheet));
  border-block:1px solid var(--line);position:relative;
  box-shadow:0 7px 16px #6345260b,inset 0 3px var(--sheet),inset 0 4px var(--line),inset 0 -3px var(--sheet),inset 0 -4px var(--line)
}
.judgment[data-grade=大成功]{--mark:#925c0b}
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
  --accent:#287563;--blood:#ad382c;--mana:#286797;--sheet:var(--day-sheet);--bronze:#a67836;
  padding:18px 5% 15px;margin:22px 0;position:relative;isolation:isolate;
  color:var(--ink);overflow-wrap:anywhere;white-space:pre-line;
  background:var(--day-clouds,linear-gradient(97deg,#b38c4021,transparent 40%,#c0924910),var(--sheet));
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
  --foil:#eac78a;--fire:#ffb05f;--sheet:var(--day-sheet);--red:#a13426;--jade:#186559;
  --metal:#81581f;--wood:#39713a;--water:#285a96;--earth:#805438;
  margin:22px 0;position:relative;overflow-wrap:anywhere;
  background:var(--day-clouds,linear-gradient(105deg,#be8e3a14,transparent 40%,#9562210d),var(--sheet));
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
  --foil:#f4cf8b;--sheet:var(--day-sheet);--jade:#11675e;
  position:relative;overflow-wrap:anywhere;margin:22px 0;
  background:var(--day-clouds,linear-gradient(100deg,#b3843530,transparent 25%,#b3843514),var(--sheet));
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
/* 26 抄录拓印沿用原书签纸色。 */
[data-theme=day] .study:not(.scribe){--sheet:var(--day-sheet);background:var(--day-clouds)}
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
  --jade:#12685f;--sheet:var(--day-sheet);--metal:#ad7d38;
  margin:18px 0;position:relative;overflow-wrap:anywhere;background:var(--sheet);
  border-block:1px solid var(--line);box-shadow:0 6px 18px #3a270c12
}
[data-theme=night] .practice{--jade:#94e3d1;--sheet:#1c2a40;--metal:#dcb577}
.instruction,.solitary{
  position:relative;isolation:isolate;display:grid;align-items:center;
  padding:18px 6%;border-bottom:1px solid var(--line);background:linear-gradient(100deg,var(--day-wash,#97621e13),transparent,var(--day-wash,#97621e13))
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
  --silk:#edf6f1;--pine:#135c56;--ochre:#925115;--faint:#3d615c;--edge:#42696145;
  --wash-rgb:62 155 137;--depth:#145c5f;--shade:#092e37;--glow:#37a296;--tile:#21796d;--gleam:#b1e9d3;
  --paper-wash:.15;--thread:#b58f50;--ink-gold:#e9c880;
  display:grid;grid-template-columns:33% minmax(0,1fr) auto;align-items:center;position:relative;
  background:linear-gradient(120deg,rgb(var(--wash-rgb) / var(--paper-wash)) 24%,transparent 67%,#d3ad6221),var(--silk);
  border-block:1px solid var(--thread);box-shadow:0 6px 22px #10281c20;
  font:17px/1.5 var(--kai);color:var(--pine);overflow-wrap:anywhere;font-variant-numeric:tabular-nums
}
.marrow[data-aspect=bone]{
  --silk:#fbf3e4;--pine:#7b341e;--faint:#705038;--edge:#82572e50;
  --wash-rgb:200 119 47;--depth:#8f412b;--shade:#50212a;--glow:#cd7641;--tile:#954427;--gleam:#eab277
}
[data-theme=day] .marrow[data-aspect=bone]{--silk:var(--day-sheet);background:linear-gradient(115deg,var(--silk) 65%,var(--day-mist))}
.marrow[data-aspect=mind]{
  --silk:#f0f3fc;--pine:#344e84;--faint:#455674;--edge:#35548047;
  --wash-rgb:80 119 185;--depth:#263d74;--shade:#101c3f;--glow:#557bb0;--tile:#344f84;--gleam:#accdf0
}
.marrow[data-aspect=speed]{
  --silk:#f1f6e6;--pine:#315c39;--faint:#496145;--edge:#375f3447;
  --wash-rgb:126 161 73;--depth:#356449;--shade:#112e2e;--glow:#90ad59;--tile:#386745;--gleam:#bed783
}
.marrow[data-aspect=soul]{
  --silk:#faf0f6;--pine:#783d64;--faint:#6c4c63;--edge:#803c6745;
  --wash-rgb:165 82 140;--depth:#5b335e;--shade:#231f46;--glow:#b26984;--tile:#793c69;--gleam:#dda6c9
}
[data-theme=night] .marrow{
  --pine:#b4f2d9;--ochre:#ffda93;--silk:#14292f;--faint:#bfd3ce;--edge:#95c8bb55;
  --paper-wash:.12;--tile:#59a899;--thread:#a58650
}
[data-theme=night] .marrow[data-aspect=bone]{--pine:#ffd098;--faint:#eed4ba;--edge:#e6b48655;--silk:#312426;--tile:#c57750}
[data-theme=night] .marrow[data-aspect=mind]{--pine:#c6ddff;--faint:#c4d0eb;--edge:#b4c9ef55;--silk:#17243f;--tile:#668adb}
[data-theme=night] .marrow[data-aspect=speed]{--pine:#d8edab;--faint:#ccdac2;--edge:#bace9155;--silk:#1b3027;--tile:#74ab68}
[data-theme=night] .marrow[data-aspect=soul]{--pine:#ffcade;--faint:#e2c7dd;--edge:#e0abcf55;--silk:#2e2038;--tile:#c27fac}
.dose,.values,.spent,.potency{display:flex;align-items:center}
.dose,.efficacy{grid-column:2/4;margin-inline:clamp(18px,4cqi,38px)}
.dose{gap:10px;padding:13px 0 10px;border-bottom:1px solid var(--edge)}
.dose h2{font:normal 21px/1.36 var(--kai);color:var(--ink);text-wrap:pretty}
.bottle{width:42px;flex:none}
.bottle img{display:block;width:100%;height:auto}
.stock{margin-left:auto;color:var(--faint);font-size:16px;flex:none}
.medallion{
  grid-column:1;grid-row:1/4;position:relative;isolation:isolate;align-self:stretch;
  min-height:clamp(220px,30cqi,272px);overflow:hidden;border-right:2px solid var(--thread);
  background:radial-gradient(ellipse at 55% 46%,var(--glow),var(--depth) 57%,var(--shade))
}
.medallion::before,.medallion::after{content:"";position:absolute;pointer-events:none}
.medallion::before{inset:0;background:var(--art-cloud) center bottom/cover;mix-blend-mode:luminosity;opacity:.24}
.medallion::after{
  inset:6px;border:1px solid #ffe19d70;
  background:linear-gradient(var(--ink-gold) 0 0) top left/15px 1px,linear-gradient(var(--ink-gold) 0 0) top left/1px 15px,
    linear-gradient(var(--ink-gold) 0 0) bottom right/15px 1px,linear-gradient(var(--ink-gold) 0 0) bottom right/1px 15px;
  background-repeat:no-repeat
}
.marrow-scene{display:block;position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.dimension{fill:#fff7d4;font:normal 34px/1 var(--flow);stroke:#21132c55;stroke-width:1.7;paint-order:stroke;text-shadow:0 2px 5px #1e162a,0 0 12px #42162c99}
.marrow[data-aspect=mind] .medallion::before{opacity:.13}
.marrow[data-aspect=soul] .medallion::before{opacity:.18}
.marrow[data-aspect=soul] .dimension{fill:#fff8df;stroke:#6e3047}
.mindStar,.vein,.pearl{filter:drop-shadow(0 0 4px #ffe39d88)}
.efficacy{padding:10px 0 12px}
.values{gap:clamp(12px,3cqi,24px);font:normal 34px/1.15 Georgia,serif}
.prior{color:var(--faint)}
.direction{font:24px var(--kai);color:var(--ochre)}
.current{font-size:46px;font-weight:400}
.gain{color:var(--ochre);font-size:28px;margin-left:auto}
.beads{
  --shape:polygon(15% 0,85% 0,100% 18%,100% 82%,85% 100%,15% 100%,0 82%,0 18%);
  display:flex;align-items:center;justify-content:space-between;position:relative;isolation:isolate;
  margin:13px 0 10px;min-height:20px
}
.beads::before{content:"";position:absolute;inset-inline:1px;height:1px;background:var(--edge);z-index:-1}
.beads i{
  display:block;position:relative;width:min(calc(83% / var(--cap)),clamp(8px,1.8cqi,16px));
  aspect-ratio:1;clip-path:var(--shape);background:var(--faint)
}
.beads i::before{content:"";position:absolute;inset:1px;clip-path:inherit;border-radius:inherit;background:var(--silk)}
.beads .filled{background:var(--tile)}
.beads .filled::before{background:linear-gradient(145deg,var(--gleam),var(--tile) 64%)}
.beads .lit{background:#b47721;transform:scale(1.12)}
.beads .lit::before{background:linear-gradient(135deg,#fffece 8%,#ffca5b 48%,#c3731c 85%)}
.marrow[data-aspect=bone] .beads{--shape:polygon(50% 0,100% 30%,100% 75%,50% 100%,0 75%,0 30%)}
.marrow[data-aspect=bone] .beads i{aspect-ratio:.83}
.marrow[data-aspect=mind] .beads::before{box-shadow:0 7px var(--edge);transform:translateY(-3px)}
.marrow[data-aspect=mind] .beads i{aspect-ratio:.55;max-width:12px}
.marrow[data-aspect=breath] .beads i{clip-path:none;border-radius:50%}
.marrow[data-aspect=breath] .beads .filled::before{background:radial-gradient(circle at 32% 25%,#f3fff0,var(--gleam) 13%,var(--tile) 70%)}
.marrow[data-aspect=speed] .beads i{clip-path:none;border-radius:100% 0 100% 0;aspect-ratio:1.12}
.marrow[data-aspect=soul] .beads{--shape:polygon(50% 0,67% 33%,100% 50%,67% 67%,50% 100%,33% 67%,0 50%,33% 33%)}
.marrow[data-aspect=soul] .beads i{aspect-ratio:.84}
.marrow[data-aspect=soul] .beads i::before{inset:2px}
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
  .medallion{grid-row:2;min-height:clamp(112px,33cqi,156px);margin-block:9px;border:1px solid var(--thread)}
  .medallion::after{inset:3px}
  .dimension{font-size:39px;stroke-width:2.5px}
  .marrow[data-aspect=breath] .dimension{font-size:37px}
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
  .spent{display:block;font-size:16px}
  .spent small{display:block;font-size:14px}
  .context{font-size:15px}
  .beads{margin:11px 3px}
  .beads i{max-width:8px}
}
/* 同一组动效在独立页和正文 ShadowRoot 内生效。图形本身是完成态。 */
@media(prefers-reduced-motion:no-preference){
  .marrow .marrow-spark{animation:marrowGlint 1.35s .35s backwards}
  .marrow .farPeak{animation:marrowRise 1s ease-out backwards}
  .marrow .highPeak{animation:marrowRise 1.25s .12s cubic-bezier(.2,.72,.2,1) backwards}
  .marrow .vein{stroke-dasharray:1;animation:marrowTrace 1s .55s ease-out backwards}
  .marrow .stoneCloud{animation:marrowCloud 2.1s ease-out backwards}
  .marrow .leafPage{transform-origin:130px 201px;animation:marrowPages 1s calc(.09s * var(--n)) cubic-bezier(.2,.7,.26,1) backwards}
  .marrow .mindRays{transform-origin:130px 189px;animation:marrowGlow 1.15s .32s backwards}
  .marrow .mindStar{transform-origin:130px 108px;animation:marrowInsight 1.25s .52s backwards}
  .marrow .currents,.marrow .vortex,.marrow .pearl{transform-origin:130px 130px;animation:marrowGather 2.35s cubic-bezier(.28,.09,.14,1) backwards}
  .marrow .vortex{animation-name:marrowInhale}
  .marrow .pearl{animation-name:marrowBreath}
  .marrow .swallow{transform-origin:135px 116px;animation:marrowWing 1.38s cubic-bezier(.12,.72,.21,1) backwards}
  .marrow .wind path{stroke-dasharray:1;animation:marrowTrace .72s ease-out backwards}
  .marrow .drift{animation:marrowLeaf 1.38s calc(var(--n)*.12s) ease-out backwards}
  .marrow .petal{transform-origin:0 0;animation:marrowFlower 1.45s calc(.09s * var(--n)) cubic-bezier(.2,.65,.29,1) backwards}
  .marrow .ripple{transform-origin:130px 192px;animation:marrowRipple 1.44s calc(.21s * var(--n) + .22s) ease-out backwards}
  .marrow .moonSoul{animation:marrowMoon 1.8s ease-out backwards}
  .marrow .beads .lit{animation:marrowLight .65s var(--delay) backwards}
  .marrow[data-aspect=speed] .beads .lit{animation-name:marrowSweep}
  .marrow[data-aspect=mind] .beads .lit{animation-name:marrowSlip}
  .marrow .gain{animation:marrowGain .6s .4s backwards}
}
.quiet .marrow *{animation:none!important}
@keyframes marrowGlint{0%{opacity:0}55%{opacity:1;transform:scale(1.5)}}
@keyframes marrowRise{from{transform:translateY(75px);opacity:.2}}
@keyframes marrowCloud{from{transform:translateX(-54px);opacity:0}}
@keyframes marrowTrace{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes marrowPages{from{transform:rotate(55deg) scaleX(.14);opacity:.12}74%{transform:rotate(-4deg)}}
@keyframes marrowGlow{from{opacity:0;transform:scaleY(.05)}70%{opacity:1;transform:scaleY(1.08)}}
@keyframes marrowInsight{from{opacity:0;transform:translateY(74px) scale(.16)}68%{transform:translateY(-5px) scale(1.08)}}
@keyframes marrowGather{from{transform:rotate(-168deg) scale(1.42);opacity:0}68%{transform:rotate(-12deg) scale(.92)}}
@keyframes marrowInhale{from{transform:rotate(142deg) scale(1.47);opacity:.25}62%{transform:rotate(12deg) scale(.8)}}
@keyframes marrowBreath{from{opacity:.1;transform:scale(.42)}60%{transform:scale(1.1)}}
@keyframes marrowWing{from{transform:translate(-182px,127px) scale(.52) rotate(24deg)}52%{transform:translate(-22px,6px) scale(.94) rotate(-8deg)}79%{transform:translate(3px,-2px) rotate(3deg)}}
@keyframes marrowLeaf{from{transform:translate(-96px,-41px) rotate(-70deg);opacity:0}70%{transform:translate(-13px,-3px) rotate(14deg)}}
@keyframes marrowFlower{from{transform:rotate(0) scale(.43,.18);opacity:.05}to{transform:rotate(var(--turn))}}
@keyframes marrowRipple{from{transform:scale(.1);opacity:0}40%{opacity:1}to{transform:scale(1)}}
@keyframes marrowMoon{from{transform:translateY(32px);opacity:.15}}
@keyframes marrowLight{0%{transform:scale(.45);opacity:.32}55%{transform:scale(1.44)}}
@keyframes marrowSlip{0%{transform:translateY(-7px) scaleX(.3);opacity:.2}66%{transform:translateY(2px)}}
@keyframes marrowSweep{0%{transform:translate(-16px,5px) scale(.4) rotate(-32deg);opacity:0}}
@keyframes marrowGain{from{opacity:0;transform:translateY(6px)}}`

export const TransformCSS=String.raw`.paper{--mist:var(--day-sheet);--mount:var(--day-mist);--thread:#be8e4f;--rock:#5b7181;--blush:#a53527;--red:#9d3629}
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
.cv-avatar{
  display:inline-grid;place-items:center;flex:none;position:relative;overflow:hidden;
  width:var(--cv-size,46px);aspect-ratio:1;border-radius:50%;isolation:isolate;
  background:linear-gradient(150deg,#fdf9ee,#ebdfc7);color:#776039;
  border:1px solid var(--gold);outline:1px solid var(--line);outline-offset:2px
}
[data-theme=night] .cv-avatar{background:linear-gradient(145deg,#36445c,#1c293d);color:#f1d4a0}
.cv-avatar:not(:has(img))::before{content:attr(data-seal);font:23px/1 var(--flow)}
.cv-avatar img{display:block;position:absolute;inset:0;width:100%;height:100%;max-width:none;object-fit:cover}
.cv-row:has(>.cv-avatar){
  --cv-size:clamp(40px,8cqi,52px);position:relative;
  min-height:var(--cv-size);padding-inline-start:calc(var(--cv-size) + clamp(12px,2.4cqi,19px));
  display:flex;flex-direction:column;justify-content:center
}
.cv-row>.cv-avatar{position:absolute;left:0;top:50%;transform:translateY(-50%)}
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

export const DayPaperCSS=String.raw`.paper[data-theme=day]{
  --day-sheet:#fbfbfc;--day-mist:#eff2f7;--day-wash:#8097b417;
  --day-clouds:linear-gradient(105deg,#fbfaf8e6,#fdfdfd 34%,#fafbfdea 57%,#f9fbffa8),
    var(--art-cloud) center 94%/100% auto no-repeat,var(--day-sheet)
}`

export const BannerCSS=String.raw`.paper {
  --paper:#f4f5f8;--veil:#fafbfcef;--ink:#242d40;--soft:#52607a;--seal:#a9302b;--gold:#886333;
  --line:#80603552;--edge:#54658232;--hover:#a8723111;--field:#fff9;
  --kai:KaiTi,"楷体","Kaiti SC",STKaiti,FangSong,serif;
  --flow:STXingkai,"华文行楷",var(--kai);
  --song:"Songti SC",SimSun,"宋体",serif;
  color-scheme:light
}
/* 正文日间纸面由 build-prose 提取，独立试阅与楼层共用。插画、印章和各自的夜色另定。 */
.paper[data-theme=day]{
  --day-sheet:#fbfbfc;--day-mist:#eff2f7;--day-wash:#8097b417;
  --day-clouds:linear-gradient(105deg,#fbfaf8e6,#fdfdfd 34%,#fafbfdea 57%,#f9fbffa8),
    var(--art-cloud) center 94%/100% auto no-repeat,var(--day-sheet)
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

export const ProductionCSS=String.raw`.pr-panel,.pr-dialog{
  --pr-bg:var(--day-sheet,#fcfaf5);--pr-mist:var(--day-mist,#f3f0e8);--pr-leaf:#166e62;--pr-brass:#b88b49;--pr-blue:#385e84;
  --pr-neutral:#6b7783;--pr-orange:#995b27;--pr-violet:#765697;
  color:var(--ink);font:17px/1.5 var(--kai);font-variant-numeric:tabular-nums;overflow-wrap:anywhere
}
[data-theme=night] :is(.pr-panel,.pr-dialog){
  --pr-bg:#1d2a3d;--pr-mist:#243244;--pr-leaf:#92dbbe;--pr-brass:#d8b16c;--pr-blue:#98c7fa;
  --pr-neutral:#c8cfd6;--pr-orange:#f4b578;--pr-violet:#dab3fc
}
.pr-panel{container:production / inline-size;background:var(--pr-bg);border-block:1px solid var(--line)}
.pr-panel .good{color:var(--pr-leaf)}
.pr-panel .danger,.pr-other{color:var(--seal)}
.pr-panel .warn,.pr-key{color:var(--gold)}
.pr-panel img,.pr-dialog img{display:block;flex:none;border-radius:5px;max-width:100%;height:auto}
.pr-panel :is(h2,p),.pr-dialog :is(h2,h3,p){margin:0}
.pr-heading,.pr-time,.pr-info,.pr-integrity,.pr-item,.pr-material,.pr-mats,.pr-steps,.pr-cost,.pr-inline,.pr-recipe,.pr-recipe>span,.pr-loss,.pr-growth,.pr-breakdown,.pr-five,.pr-five div,.pr-sheet-head,.pr-ess-head,.pr-switches,.pr-switch,.pr-spec{display:flex;align-items:center}
.pr-heading{
  isolation:isolate;position:relative;background:linear-gradient(110deg,var(--pr-mist),var(--pr-bg));border-bottom:1px solid var(--line);
  gap:7px 16px;min-height:78px;flex-wrap:wrap;padding:13px 4%
}
.pr-heading::before{content:"";position:absolute;z-index:-1;inset:0 0 0 auto;width:40%;background:var(--pr-art) right 56% / cover no-repeat;mask-image:linear-gradient(to right,transparent,#000 48%)}
.pr-panel[data-shop=studio]{--pr-art:var(--art-studio)}
.pr-panel[data-shop=forge]{--pr-art:var(--art-forge)}
[data-theme=night] .pr-heading::before{filter:brightness(.73) saturate(.87)}
.pr-heading h2{font:32px/1.15 var(--flow);letter-spacing:.045em}
.pr-stamp{color:#fff6de;background:#a83429;outline:1px solid #f8d6a4;outline-offset:-3px;border:1px solid #82271b;border-radius:2px;letter-spacing:.05em;font:17px/1 var(--kai);padding:6px 6px 5px 7px;transform:rotate(-4deg)}
.pr-verdict{font-size:19px}
.pr-time{gap:8px;font-size:16px;color:var(--soft);text-shadow:0 0 5px var(--pr-bg),0 0 12px var(--pr-bg)}
.pr-time svg,.pr-close svg,.pr-lens{fill:none;stroke:currentColor;stroke-width:1.55;stroke-linecap:round;stroke-linejoin:round;width:18px;height:18px}
.pr-time span+span{border-left:1px solid var(--line);padding-left:10px;line-height:1}
.pr-body{padding:17px 4% 15px}
.pr-flow{display:grid;align-items:stretch;grid-template-columns:minmax(0,1fr) clamp(64px,11cqi,108px) minmax(0,1fr);gap:1.8%}
.pr-panel [data-rank],.pr-dialog [data-rank]{--rank:var(--pr-neutral)}
:is(.pr-panel,.pr-dialog) [data-rank=黄]{--rank:var(--pr-orange)}
:is(.pr-panel,.pr-dialog) [data-rank=玄]{--rank:var(--pr-blue)}
:is(.pr-panel,.pr-dialog) [data-rank=地]{--rank:var(--pr-violet)}
:is(.pr-panel,.pr-dialog) [data-rank=天]{--rank:var(--seal)}
.pr-flow :is(.pr-material,.pr-item),.pr-sheet-head{
  border:1px solid color-mix(in srgb,var(--rank) 33%,transparent);border-radius:5px;
  background:linear-gradient(116deg,color-mix(in srgb,var(--rank) 10%,var(--pr-bg)),transparent 90%);
  position:relative;gap:clamp(9px,1.7cqi,19px);padding:12px clamp(9px,2cqi,20px);text-align:left
}
.pr-flow .pr-item:last-child{
  border-color:color-mix(in srgb,var(--rank) 57%,transparent);
  background:linear-gradient(115deg,color-mix(in srgb,var(--rank) 15%,var(--pr-bg)),color-mix(in srgb,var(--rank) 3%,var(--pr-bg)));
  box-shadow:inset 0 0 0 3px var(--pr-bg),inset 0 0 0 4px color-mix(in srgb,var(--rank) 19%,transparent)
}
.pr-panel .pr-flow button:hover:not(:disabled),.pr-dialog .pr-switch[aria-pressed=true]{border-color:var(--pr-brass);background-color:var(--hover)}
.pr-lens{position:absolute;top:10px;right:11px;color:var(--gold);width:16px;height:16px}
.pr-info{align-items:flex-start;flex-direction:column;min-width:0;line-height:1.35;gap:3px;flex:1}
.pr-name{display:flex;gap:0 8px;align-items:baseline;flex-wrap:wrap;font:25px/1.28 var(--flow);color:var(--ink);padding-right:10px}
.pr-qty{font:19px var(--kai);color:var(--gold)}
.pr-grade,.pr-kind{color:var(--rank);font-size:15px}
.pr-effect{color:var(--ink);font-size:16px}
.pr-integrity{color:var(--soft);align-self:stretch;gap:8px;font-size:15px}
.pr-meter{flex:auto;max-width:104px;height:5px;border-radius:2px;background:var(--edge)}
.pr-meter span{display:block;height:100%;background:var(--pr-leaf);border-radius:inherit}
.pr-flow .pr-item img,.pr-sheet-head img{border-radius:7px;box-shadow:0 2px 7px #28313e20;outline:1px solid color-mix(in srgb,var(--rank) 38%,transparent);outline-offset:2px}
.pr-flow .pr-item img{width:min(10cqi,84px)}
.pr-mats{gap:6px;align-items:stretch;justify-content:center}
@container production (min-width:671px){
  .pr-mats.pr-many{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}
}
.pr-flow .pr-material{flex:1;flex-direction:column;justify-content:center;text-align:center;gap:2px;line-height:1.25;padding:9px 2px 6px}
.pr-mat-name{font-size:16px}
.pr-mat-qty{font-size:15px;color:var(--gold)}
.pr-primary{position:absolute;top:3px;left:4px;color:var(--seal);font:13px/1.15 var(--kai);border:1px solid currentColor;border-radius:2px;padding:1px;background:var(--pr-bg)}
.pr-arrow{position:relative;align-self:center;color:var(--gold);text-align:center;line-height:1.2}
.pr-arrow svg{display:block;width:100%;margin-top:3px;color:var(--pr-brass)}
.pr-arrow i{position:absolute;bottom:calc(10.71% + 4px);left:0;opacity:0;width:6px;height:6px;background:#fff4d2;box-shadow:0 0 3px 1px #da8a32,0 0 9px 3px #ffc65e;border-radius:50%}
.pr-panel[data-status=danger] .pr-arrow{color:var(--seal)}
.pr-empty{display:grid;place-content:center;padding:14px 7px;text-align:center;color:var(--soft);font-size:16px;border:1px dashed var(--line);border-radius:5px;background:linear-gradient(120deg,transparent,color-mix(in srgb,var(--seal) 6%,transparent))}
.pr-empty strong{font:25px/1.5 var(--flow);color:var(--seal)}
.pr-steps,.pr-recipe,.pr-loss,.pr-growth,.pr-five{gap:5px 14px;flex-wrap:wrap;margin:12px 0 0}
.pr-steps,.pr-recipe,.pr-growth{justify-content:flex-start}
.pr-cost,.pr-inline,.pr-recipe>span{gap:7px;flex-wrap:wrap}
.pr-cost{margin-inline-start:auto}
.pr-panel .pr-inline{padding:1px 3px;min-height:32px;font-size:16px}
.pr-recipe>span:first-child{color:var(--gold)}
.pr-aid,.pr-breakdown{font-size:15px;color:var(--soft)}
.pr-aid{padding-left:12px;border-left:1px solid var(--line);line-height:1.25}
.pr-growth{border-top:1px solid var(--line);padding-top:10px;font-size:17px}
.pr-growth strong{font-size:19px;font-weight:400}
.pr-breakdown{margin-inline-start:auto;gap:5px 14px;flex-wrap:wrap}
.pr-loss{background:color-mix(in srgb,var(--seal) 5%,transparent);border-left:2px solid var(--seal);padding:7px 10px;font-size:16px;color:var(--seal)}
.pr-other{margin-inline-start:auto}
.pr-five{justify-content:space-evenly;font-size:16px;padding:0}
.pr-five div{gap:6px}
.pr-five dt{color:var(--elem);background:color-mix(in srgb,var(--elem) 10%,transparent);border-radius:50%;border:1px solid color-mix(in srgb,var(--elem) 50%,transparent);width:25px;text-align:center;line-height:23px}
.pr-five dd{margin:0}
:is(.pr-panel,.pr-dialog) [data-elem=金]{--elem:var(--gold)}
:is(.pr-panel,.pr-dialog) [data-elem=木]{--elem:var(--pr-leaf)}
:is(.pr-panel,.pr-dialog) [data-elem=水]{--elem:var(--pr-blue)}
:is(.pr-panel,.pr-dialog) [data-elem=火]{--elem:var(--seal)}
:is(.pr-panel,.pr-dialog) [data-elem=土]{--elem:var(--pr-orange)}
.pr-brief{padding-bottom:12px}
.pr-brief .pr-heading{min-height:54px;margin-bottom:10px}
.pr-brief h2{font-size:25px}
.pr-brief .pr-line{padding:3px 4%}
.pr-dialog{width:min(520px,94vw);max-height:88dvh;overscroll-behavior:contain;padding:0;background:var(--pr-bg);border:1px solid var(--pr-brass);box-shadow:0 16px 66px #080e1d4d;border-radius:6px}
.pr-dialog::backdrop{background:#0c192b70;backdrop-filter:blur(3px)}
.pr-sheet-head{padding:23px 44px 22px 24px;border:0;border-bottom:1px solid var(--line);border-radius:0;gap:20px}
.pr-sheet-title{flex:1}
.pr-sheet-title h2{font:30px/1.6 var(--flow)}
.pr-sheet-title small{font:19px var(--kai);color:var(--gold)}
.pr-dialog .pr-close{position:absolute;right:4px;top:4px;display:grid;place-items:center;padding:0;width:42px;color:var(--soft)}
.pr-close svg{width:22px;height:22px}
.pr-sheet-body{padding:0 5% 20px}
.pr-spec{flex-wrap:wrap;gap:4px 1em;color:var(--pr-leaf);margin-top:15px}
.pr-action{font-size:16px;margin-top:8px}
.pr-five+.pr-action{margin-top:16px}
.pr-ess-head{justify-content:space-between;margin:18px 0 6px;color:var(--soft);font-size:16px}
.pr-ess-head h3{font:21px var(--flow);color:var(--gold)}
.pr-spectrum{display:flex;height:7px;overflow:hidden;border-radius:4px;background:var(--edge)}
.pr-spectrum span{background:var(--elem)}
.pr-dialog .pr-five{justify-content:space-between;gap:6px}
.pr-dialog .pr-desc{font:16px/1.8 var(--song);margin-top:16px;padding-top:14px;border-top:1px solid var(--line)}
.pr-switches{gap:5px;flex-wrap:wrap;background:var(--pr-mist);border-top:1px solid var(--line);padding:12px 4%}
.pr-dialog .pr-switch{gap:5px;color:var(--soft);border:1px solid transparent;padding:4px 7px;border-radius:4px;font-size:15px}
.pr-dialog .pr-switch[aria-pressed=true]{color:var(--ink)}
@media (prefers-reduced-motion:no-preference){
  .pr-play .pr-arrow i{animation:pr-travel .88s ease-in-out .1s}
  .pr-play .pr-flow .pr-item:last-child img{animation:pr-cast .84s ease-out .73s}
  .pr-play .pr-growth strong{animation:pr-lift .52s ease-out 1.1s}
  @keyframes pr-travel{0%{opacity:0}20%,78%{opacity:1}100%{opacity:0;left:96%}}
  @keyframes pr-cast{0%,100%{filter:none}25%{filter:brightness(1.16) drop-shadow(0 0 6px #ffcc70)}}
  @keyframes pr-lift{0%,100%{transform:none}40%{transform:translateY(-3px)}}
}
@container production (max-width:805px){
  .pr-heading{gap:5px 11px;padding:12px 3%;min-height:72px}
  .pr-heading::before{width:32%}
  .pr-heading h2{font-size:28px}
  .pr-body{padding:14px 3%}
  .pr-name{font-size:22px}
  .pr-verdict{font-size:17px}
  .pr-item .pr-lens{width:14px;height:14px;right:7px;top:7px}
  .pr-mat-name{font-size:15px}
  .pr-mats{gap:4px}
  .pr-primary{left:2px;top:2px}
  .pr-flow .pr-item img{width:9cqi}
  .pr-cost{margin-inline-start:0}
}
@container production (max-width:670px){
  .pr-heading{justify-content:flex-start;padding-right:24%;gap:4px 10px}
  .pr-heading::before{width:37%}
  .pr-time{flex-basis:100%;font-size:15px}
  .pr-flow{grid-template-columns:minmax(0,1fr) 48px minmax(0,1fr);gap:1%}
  .pr-flow .pr-item{flex-direction:column;text-align:center;gap:7px;padding:11px 4px 9px}
  .pr-item .pr-info{align-items:center;gap:3px;width:100%;flex:none}
  .pr-name{justify-content:center;padding:0;gap:1px 4px}
  .pr-flow .pr-item img{width:60px}
  .pr-integrity{justify-content:center;flex-direction:column;gap:3px}
  .pr-meter{width:80%;flex:none}
  .pr-mats{flex-direction:column}
  .pr-flow .pr-material{flex-direction:row;justify-content:flex-start;gap:5px;padding:6px}
  .pr-primary{font-size:11px}
  .pr-material img{width:36px}
  .pr-mat-qty{margin-inline-start:auto}
  .pr-growth,.pr-steps,.pr-recipe,.pr-loss{font-size:16px;column-gap:9px;margin-top:9px}
  .pr-aid{padding:0;border:0}
  .pr-breakdown{margin-inline-start:0}
  .pr-five{font-size:15px}
  .pr-panel .pr-inline{min-height:40px}
}
@container production (max-width:435px){
  .pr-heading{padding-right:12%;gap:6px;min-height:75px}
  .pr-heading h2{font-size:23px}
  .pr-heading::before{width:30%;background-position:88% 56%}
  .pr-stamp{font-size:14px}
  .pr-verdict{font-size:15px}
  .pr-body{padding:12px 3%}
  .pr-flow{grid-template-columns:minmax(0,1fr) 39px minmax(0,1fr)}
  .pr-flow .pr-material{display:grid;grid-template-columns:auto 1fr;gap:0 3px;padding:4px}
  .pr-material img{grid-row:span 2;width:35px}
  .pr-mat-qty{margin:0;font-size:14px}
  .pr-flow .pr-name{font-size:20px}
  .pr-effect,.pr-grade,.pr-integrity,.pr-arrow,.pr-steps,.pr-growth,.pr-loss,.pr-empty{font-size:15px}
  .pr-qty{font-size:16px}
  .pr-steps,.pr-growth{column-gap:6px}
  .pr-breakdown{flex-basis:100%}
  .pr-steps>span:nth-child(2){flex:1;min-width:60%}
  .pr-growth strong{font-size:17px}
  .pr-empty strong{font-size:21px}
  .pr-five div{flex-direction:column;gap:3px}
  .pr-five{justify-content:space-evenly;gap:6px}
  .pr-other{margin-inline-start:0}
}
@container production (max-width:340px){
  .pr-heading::before{opacity:.35}
  .pr-heading{padding-right:3%}
  .pr-material img{width:29px}
  .pr-flow .pr-material{padding:4px 2px}
  .pr-mat-name{font-size:14px}
  .pr-item .pr-lens{display:none}
}
@container (max-width:480px){
  .pr-dialog .pr-sheet-head{padding:16px 34px 14px 13px;gap:12px}
  .pr-sheet-head img{width:65px}
  .pr-sheet-title h2{font-size:25px}
  .pr-kind{font-size:14px}
  .pr-dialog .pr-five div{flex-direction:column;gap:3px}
  .pr-dialog .pr-switch{font-size:14px;padding:4px}
  .pr-dialog .pr-spec{font-size:16px}
}`

export const ReplayCSS=String.raw`.pr-panel[data-mode]{--cr-brass:#ffda92;--cr-ivory:#fff3d9;--cr-faint:#c5d6dc;--cr-mint:#87ead3;--cr-line:#d2ab6663;--cr-ember:#ffa383}
.pr-panel[data-mode] .pr-heading{padding:0 3%;min-height:54px;gap:6px 12px}
.pr-panel[data-mode] .pr-heading::before{display:none}
.pr-panel[data-mode] .pr-heading h2{font-size:26px}
.pr-panel[data-mode] .pr-stamp{font-size:15px}
.pr-panel[data-mode] .pr-verdict{font-size:16px}
.pr-panel[data-mode] .pr-time{font-size:15px;flex-basis:auto}
.pr-panel[data-mode=replay] .pr-heading :is(.pr-verdict,.pr-time){display:none}
.cr-tabs,.cr-tab,.cr-strip,.cr-detail-btn,.cr-player,.cr-transport,.cr-speeds,.cr-stage .cr-mat,.cr-yield,.cr-topline,.cr-base,.cr-side-title,.cr-steps,.cr-note-line{display:flex;align-items:center}
.cr-tabs{margin-inline-start:auto;gap:4px}
.cr-tabs .cr-tab{position:relative;gap:6px;padding:2px 13px;min-height:53px;font-size:17px;border-bottom:2px solid transparent}
.cr-tabs .cr-tab[aria-pressed=true]{background:linear-gradient(transparent,var(--hover));border-color:var(--seal)}
.cr-tabs .cr-tab[aria-pressed=true]::after{content:"";position:absolute;bottom:-4px;left:calc(50% - 3px);width:6px;height:6px;transform:rotate(45deg);background:currentColor;z-index:2}
.cr-glyph{display:block;flex:none;width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}
.cr-glyph.cr-start{fill:currentColor;stroke-width:1}
.cr-glyph.cr-pause{stroke-width:4}
.cr-tab .cr-glyph{color:var(--gold)}
.cr-tab[aria-pressed=true] .cr-glyph{color:inherit}
.cr-screen{background:linear-gradient(120deg,#132632,#101a29 68%,#1d2733);color:var(--cr-ivory);overflow:hidden;isolation:isolate;position:relative}
.cr-screen button{color:inherit}
.cr-screen button:hover:not(:disabled){color:#ffe5ae;background-color:#ffca7117}
.cr-screen button:disabled{opacity:.45}
.cr-screen :focus-visible{outline:2px solid #ffeeb9;outline-offset:-2px}
.cr-scenery img.cr-painting{width:100%;height:100%;border-radius:0;object-fit:cover}
.cr-stage{
  --height:clamp(296px,34cqi,342px);--focus:calc(var(--height) / 2);
  position:relative;min-height:var(--height);display:grid;grid-template-columns:23% 1fr 23%;padding:0 2%;
  overflow:hidden;isolation:isolate;text-shadow:0 1px 4px #040811,0 1px 10px #000c
}
.cr-stage::before{content:"";position:absolute;inset:-12px;background:var(--painting) center/cover no-repeat;filter:blur(8px);opacity:.19;z-index:-2}
.cr-scenery{position:absolute;top:0;left:50%;transform:translateX(-50%);height:var(--height);aspect-ratio:1.75;mask-image:linear-gradient(90deg,transparent,#000 16%,#000 84%,transparent);z-index:-1}
.cr-scenery::before,.cr-scenery::after{content:"";position:absolute;inset:0}
.cr-scenery::before{background:linear-gradient(180deg,#060e1ec2,transparent 22%,transparent 60%,#08132099 75%,#0c1624 100%),linear-gradient(90deg,#0c1624ab,transparent 20%,transparent 80%,#0c1624ab),rgba(4,15,27,var(--shade,0))}
.cr-scenery::after{background:radial-gradient(ellipse at center,#ffe69b 0%,#ffa23c6b 28%,transparent 64%);opacity:var(--glow,0)}
.cr-effects,.cr-transit{position:absolute;inset:0;pointer-events:none;width:100%;height:100%;z-index:1}
.cr-change{position:absolute;top:calc(var(--focus) - 38px);font:24px/1.3 var(--flow);color:var(--cr-mint);text-shadow:0 2px 4px #00191a,0 0 12px #0e182b,0 0 18px #173445;white-space:nowrap}
.cr-change-cost{left:30%;color:var(--cr-ember)}
.cr-change-gain{left:69%}
.cr-stage:is([data-tone=fail],[data-tone=stop],[data-tone=down]) .cr-change-gain{color:var(--cr-ember)}
.cr-flight,.cr-loot,.cr-fail{position:absolute;will-change:transform,opacity}
.cr-loot,.cr-fail{top:var(--focus);left:50%}
.cr-flight{top:0;left:0}
.cr-transit img{border:1px solid #ffdc90;box-shadow:0 1px 12px #ffc46485}
.cr-loot img{border-radius:8px;outline:1px solid #ffc868;outline-offset:3px;box-shadow:0 2px 17px 9px #101622df}
.cr-fail{font:34px var(--flow);letter-spacing:.12em;padding:8px 8px 7px 11px;rotate:-6deg;background:#651914d6;border:2px solid #ffad85;box-shadow:inset 0 0 0 2px #862b21,inset 0 0 0 3px #ffc597;transform-origin:0 0;color:#ffd2b7}
.cr-topline,.cr-word,.cr-subword{position:absolute;left:50%;transform:translateX(-50%);z-index:2;text-align:center;pointer-events:none;color:var(--cr-brass)}
.cr-topline{top:10px;gap:10px;font-size:16px;justify-content:center;white-space:nowrap}
.cr-topline::before,.cr-topline::after,.cr-side-title::after,.cr-side-title::before{content:"";display:block;width:42px;height:1px;background:linear-gradient(90deg,transparent,#dfb56f)}
.cr-topline::after,.cr-side-title::after{transform:scaleX(-1)}
.cr-word{top:calc(var(--height) - 75px);color:var(--cr-ivory);font:clamp(27px,3.6cqi,36px)/1.22 var(--flow);letter-spacing:.08em;text-shadow:0 2px 4px #090e14,0 0 14px #382207,0 0 22px #fdba4866}
.cr-subword{top:calc(var(--height) - 32px);font-size:16px;white-space:nowrap;font-weight:500}
.cr-stage:is([data-tone=fail],[data-tone=stop],[data-tone=down]) :is(.cr-word,.cr-subword){color:var(--cr-ember)}
.cr-left,.cr-right{display:flex;flex-direction:column;position:relative;justify-content:center;gap:9px;padding:15px 7%;z-index:2;align-self:stretch;min-width:0}
.cr-left{grid-column:1}
.cr-right{grid-column:3}
.cr-side-title{font:21px var(--flow);color:var(--cr-brass);letter-spacing:.06em;gap:9px;justify-content:center;white-space:nowrap}
.cr-side-title::before,.cr-side-title::after{flex:1}
.cr-list{display:grid;gap:1px;margin-block:auto}
.cr-stage .cr-mat{width:100%;text-align:left;gap:10px;padding:6px 2px;line-height:1.3;font-size:17px}
.cr-mat+.cr-mat{border-top:1px solid #ecc7792e}
.cr-mat img,.cr-item img{outline:1px solid #efcd854d;outline-offset:1px}
.cr-mat-info,.cr-base-text{display:flex;flex-direction:column}
.cr-mat-count{font-size:14px;color:var(--cr-faint)}
.cr-base{flex-direction:column;gap:7px;font-size:16px;line-height:1.25;margin-top:auto}
.cr-base-text{font-variant-numeric:tabular-nums}
.cr-bar{height:6px;position:relative;background:#070e18b8;width:calc(100% - 8px);border:1px solid #ac92759c;box-shadow:0 0 0 1px #05111d}
.cr-bar:before,.cr-bar:after{content:"";position:absolute;top:-1px;width:6px;height:6px;background:#d8ad63;box-shadow:0 0 0 1px #ffdd9c;transform:rotate(45deg)}
.cr-bar:before{left:-2px;z-index:1}
.cr-bar:after{right:-2px}
.cr-bar i{display:block;transform-origin:left;height:100%;background:linear-gradient(90deg,#d66e35,#ffda80)}
.cr-right .cr-bar i{background:linear-gradient(90deg,#2e978e,#b5fdec)}
.cr-skill{color:var(--cr-mint);font-size:16px}
.cr-stage .cr-item,.cr-wait{display:flex;flex-direction:column;align-items:center;justify-content:center;margin-block:auto;gap:12px;padding:5px 0}
.cr-yield{flex-direction:column;gap:6px}
.cr-yield strong{font:24px/1.18 var(--flow);color:var(--cr-ivory)}
.cr-quantity,.cr-waiting{font-size:15px;color:var(--cr-brass)}
.cr-orbit{width:54px;height:54px;display:block;position:relative;border:1px dashed #dfbd7c8a;border-radius:50%;outline:1px solid #dfbd7c6b;outline-offset:4px;background:radial-gradient(circle,#d8a15025,transparent 72%)}
.cr-orbit:before,.cr-orbit:after{content:"";position:absolute;inset:12px;border:1px solid #d5b0758f;transform:rotate(45deg)}
.cr-orbit:after{inset:20px;background:#ffd88fba}
.cr-strip{position:relative;gap:8px;padding:2px 2.5%;border-block:1px solid var(--cr-line);background:linear-gradient(90deg,#0c192580,#4050534f,#0c192580)}
.cr-note-line{flex:1;justify-content:center;flex-wrap:wrap;gap:0 14px;line-height:1.45;text-align:center;margin-left:67px}
.cr-note-line strong{font:21px/1.4 var(--flow);color:var(--cr-brass)}
.cr-strip .cr-detail-btn{color:var(--cr-brass);font-size:16px;gap:5px;padding-inline:6px}
.cr-player{padding:4px 2.5%;gap:14px;min-height:54px}
.cr-transport,.cr-speeds{justify-content:center}
.cr-player button{min-height:38px;min-width:35px;padding:0;display:grid;place-items:center}
.cr-player .cr-play{height:39px;width:39px;min-height:0;color:var(--cr-ivory);border:1px solid #ffdb8e;outline:1px solid #e7ad70;outline-offset:2px;border-radius:50%;background:linear-gradient(#b5412d,#8d2c1c);margin:0 4px}
.cr-player .cr-play:hover:not(:disabled){background:#ce5636;color:#fff}
.cr-player .cr-play:focus-visible{outline:2px solid white}
.cr-player .cr-start{transform:translateX(1px)}
.cr-track{position:relative;flex:1;height:34px;display:grid;align-items:center}
.cr-track-line{height:4px;position:relative;background:#5d6263}
.cr-progress{transform-origin:left;height:100%;background:linear-gradient(90deg,#b68343,#ffe7a8)}
.cr-track-line>span{position:absolute;top:0;background:#e0ba81;width:1px;height:8px;transform:translateY(-2px)}
.cr-track-line>.cr-break{width:7px;height:7px;transform:translateY(-1.5px) rotate(45deg)}
.cr-seek{appearance:none;position:absolute;inset:0;margin:0;width:100%;cursor:pointer;background:transparent;outline-offset:1px;touch-action:pan-y}
.cr-seek::-webkit-slider-thumb{appearance:none;width:13px;height:13px;background:#ecb361;transform:rotate(45deg);border:2px solid #202737;box-shadow:0 0 0 1px #ffd695}
.cr-seek::-moz-range-thumb{width:11px;height:11px;transform:rotate(45deg);background:#eab467;border:1px solid #ffe7aa}
.cr-timer{font-size:15px;color:var(--cr-faint);min-width:3em;text-align:center}
.cr-speeds button{white-space:nowrap;width:41px;font-size:16px;color:var(--cr-faint)}
.cr-speeds button[aria-pressed=true],.cr-steps .cr-step[aria-pressed=true]{background:linear-gradient(transparent,#ffc4571f);color:var(--cr-brass)}
.cr-speeds button[aria-pressed=true]{box-shadow:inset 0 -2px #dcab60}
.cr-steps{position:relative;margin:0 2.5%;overflow-x:auto;scrollbar-width:thin;scrollbar-color:#9e885b #172434;border-top:1px solid var(--cr-line)}
.cr-steps .cr-step{flex:1 0 77px;text-align:center;position:relative;display:grid;justify-items:center;gap:2px;font-size:16px;line-height:1.2;padding:8px 2px;min-height:54px}
.cr-step small{color:var(--cr-faint);font-size:14px}
.cr-step+.cr-step{border-left:1px solid #e7d5a226}
.cr-step[aria-pressed=true]::before{content:"";position:absolute;left:0;bottom:0;width:var(--elapsed);height:2px;background:#edc077}
.cr-sr{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
.cr-settled{flex:1;display:flex;flex-wrap:wrap;gap:5px 18px;align-items:center;justify-content:center;margin-left:65px;padding-block:6px;font-size:16px}
.cr-fact{display:inline-flex;align-items:center;gap:6px}
.cr-fact.recipe,.cr-fact.process{color:var(--cr-brass)}
.cr-fact.loss{color:var(--cr-ember)}
.cr-fact.element b{font-weight:400;font-size:17px}
.cr-fact.element{white-space:nowrap}
.cr-skill{text-align:center}
.cr-skill b{white-space:nowrap;font-weight:400}
.cr-values{display:block;margin-top:2px;font-size:14px;line-height:1.35;color:var(--cr-faint);text-wrap:balance}
.cr-fact.process{text-wrap:balance}
.cr-stage .cr-item{gap:6px}
.cr-stage .cr-yield{gap:3px}
.cr-yield .cr-trait{line-height:1.3}
.cr-rank{color:var(--cr-brass);font-size:15px}
.cr-trait{color:#c5f4ed;font-size:16px}
.cr-ledger{padding:14px 5% 20px;background:linear-gradient(110deg,var(--pr-mist),var(--pr-bg) 28%)}
.cr-ledger h3{display:flex;align-items:center;gap:14px;font:21px var(--flow);color:var(--gold);margin:15px 0 7px}
.cr-ledger h3::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,var(--line),transparent)}
.cr-equation{display:flex;justify-content:center;gap:clamp(12px,4cqi,36px);padding:6px 0}
.cr-equation span{display:flex;gap:3px 14px;align-items:center;color:var(--soft)}
.cr-equation small{font-size:16px}
.cr-equation b{font:26px var(--kai);color:var(--ink)}
.cr-equation b.cr-negative{color:var(--seal)}
.cr-equation b.cr-positive{color:var(--pr-leaf)}
.cr-equation span+span::before{content:"";width:1px;height:1em;background:var(--line);margin-right:clamp(6px,2cqi,18px)}
.cr-ledger .pr-line{margin:4px 0}
.cr-detail{display:flex;justify-content:space-between;gap:8px;padding:3px 0}
.cr-detail span:first-child{color:var(--soft);flex:none}
.cr-detail span+span{text-align:right}
.cr-negative{color:var(--seal)}
.cr-positive{color:#187263}
[data-theme=night] .cr-positive{color:#91e7d5}
.cr-note{color:var(--soft);font-size:15px;margin:4px 0 8px}
.cr-table{border-collapse:collapse;width:100%;text-align:center;font-size:16px}
.cr-table th{font-weight:400;color:var(--soft);padding:4px 0}
.cr-table th,.cr-table td{border-block:1px solid var(--line)}
.cr-current{background:var(--hover)}
.cr-table .cr-to-batch{color:var(--seal);text-decoration:underline;text-underline-offset:3px;padding:0}
@container production (max-width:815px){
  .pr-panel[data-mode] .pr-heading{padding:0 2%;gap:4px 8px}
  .pr-panel[data-mode] .pr-heading .pr-time{order:5;width:100%;padding-bottom:7px}
  .cr-tabs .cr-tab{padding-inline:9px}
  .cr-stage{grid-template-columns:24% 1fr 24%;padding:0 1%}
  .cr-left,.cr-right{padding-inline:4%}
  .cr-stage .cr-mat{font-size:16px;gap:7px}
  .cr-scenery{mask-image:linear-gradient(90deg,transparent 6%,#000 29%,#000 71%,transparent 94%)}
  .cr-note-line{font-size:16px}
  .cr-yield strong{font-size:22px}
  .cr-step small{font-size:13px}
  .cr-steps .cr-step{flex-basis:72px}
  .cr-subword{font-size:14px}
  .cr-skill{font-size:14px}
  .cr-settled{margin-left:0}
  .cr-values{font-size:13px}
}
@container production (max-width:630px){
  .cr-stage{--height:clamp(229px,59cqi,288px);padding:var(--height) 0 0;grid-template-columns:55% 45%;grid-template-rows:auto}
  .cr-scenery{mask-image:none}
  .cr-stage .cr-list{align-items:flex-start}
  .cr-stage .cr-item,.cr-wait{min-height:86px}
  .cr-left,.cr-right{border-block-start:1px solid var(--cr-line);gap:6px;padding:9px 12px 12px;align-items:stretch;justify-content:space-between;background:#0c192499}
  .cr-left{grid-column:1;border-right:1px solid #efc97835}
  .cr-right{grid-column:2}
  .cr-side-title{font-size:17px}
  .cr-list{display:flex;justify-content:space-evenly;gap:3px;flex-wrap:wrap}
  .cr-stage .cr-mat{padding:2px 0;flex-direction:column;gap:3px;width:30%;text-align:center;font-size:14px;flex:1;min-width:40px;border:0}
  .cr-mat-info{line-height:1.3}
  .cr-mat img{width:33px}
  .cr-mat-count{font-size:13px}
  .cr-base{gap:5px;font-size:14px;margin-top:0}
  .cr-skill{font-size:14px}
  .cr-stage .cr-item,.cr-wait{gap:6px;padding:0}
  .cr-item img,.cr-orbit{width:37px;height:37px}
  .cr-orbit::before{inset:9px}
  .cr-orbit::after{inset:15px}
  .cr-waiting,.cr-quantity{font-size:14px}
  .cr-yield{gap:0}
  .cr-yield strong{font-size:18px}
  .cr-note-line{margin:0;font-size:15px;gap:0 7px}
  .cr-note-line strong{font-size:18px}
  .cr-strip{min-height:67px}
  .cr-strip .cr-detail-btn{padding:0 3px;font-size:14px;gap:3px;flex:none}
  .cr-player{gap:8px}
  .cr-transport button{min-width:29px}
  .cr-transport .cr-play{width:33px;height:33px}
  .cr-speeds button{font-size:14px;min-width:31px;width:32px}
  .cr-speeds button:first-child{width:38px}
  .cr-word{font-size:26px;top:calc(var(--height) - 59px)}
  .cr-subword{top:calc(var(--height) - 26px)}
  .cr-topline{top:6px;font-size:15px}
  .cr-settled{margin:0;gap:3px 11px;font-size:14px}
  .cr-fact.element{gap:3px}
  .cr-fact.process{font-size:13px}
  .cr-rank{white-space:nowrap}
  .cr-rank,.cr-trait{font-size:14px}
  .cr-ledger{padding:10px 4% 14px;font-size:15px}
  .cr-equation{display:grid;grid-template-columns:1fr 1fr 1fr;gap:0}
  .cr-equation span{flex-direction:column}
  .cr-equation span+span{border-left:1px solid var(--line)}
  .cr-equation span+span::before{display:none}
  .cr-equation b{font-size:clamp(16px,4cqi,22px)}
  .cr-equation small{font-size:14px}
  .cr-stage .cr-glyph{flex:none}
  .pr-panel[data-mode] .pr-heading h2{font-size:22px}
  .pr-panel[data-mode] .pr-stamp{font-size:14px}
  .pr-panel[data-mode] .pr-heading{gap:4px;min-height:46px;padding:0 2.5%}
  .cr-tabs{gap:0}
  .cr-tabs .cr-tab{font-size:15px;padding-inline:6px;min-height:45px}
  .cr-glyph{width:16px;height:16px}
  .pr-panel[data-mode] .pr-verdict{order:4}
  .pr-panel[data-mode] .pr-time{font-size:14px;width:auto;padding:0}
  .pr-panel[data-mode]:not([data-mode=replay]) .pr-heading{padding-bottom:7px}
}
@container production (max-width:450px){
  .cr-tab .cr-glyph{display:none}
  .cr-timer{display:none}
  .cr-change{font-size:19px}
  .cr-change-cost{left:18%}
  .cr-change-gain{left:81%}
  .cr-stage .cr-left,.cr-stage .cr-right{padding-inline:8px}
  .cr-stage .cr-mat{font-size:13px}
  .cr-mat-count{font-size:12px}
  .cr-stage .cr-rank,.cr-stage .cr-trait{font-size:12px}
  .cr-stage .cr-list:has(.cr-rank) .cr-mat-name{min-height:0}
  .cr-mat-name{display:grid;place-items:center;min-height:33px}
  .cr-stage .cr-item,.cr-wait{min-height:86px}
  .cr-strip{min-height:72px}
  .cr-player{gap:6px}
  .cr-mat-name{white-space:normal}
  .cr-steps .cr-step{font-size:15px;flex-basis:68px}
  .cr-subword{font-size:13px}
  .pr-panel[data-mode] .pr-verdict{flex-basis:100%}
}
@container (max-width:520px){
  .cr-table,.cr-note{font-size:14px}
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
  --pad:clamp(15px,3.5cqw,35px);--sheet-bg:var(--day-sheet);--sizing:#ede4cd;--gilt:#b88a48;
  --brocade:#e9d9b985;--margin-wash:var(--day-wash,var(--brocade));--fiber:url('data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="148" height="148"%3E%3Cfilter id="n"%3E%3CfeTurbulence baseFrequency=".47 .78" numOctaves="3" stitchTiles="stitch"/%3E%3C/filter%3E%3Cpath filter="url(%23n)" opacity=".065" d="M0 0h148v148H0z"/%3E%3C/svg%3E');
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
  background:var(--fiber),linear-gradient(100deg,var(--day-mist,var(--sizing)),transparent 24%,transparent 76%,var(--day-mist,var(--sizing))),var(--sheet-bg);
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
  padding:14px 0 16px;background:linear-gradient(90deg,var(--margin-wash),transparent)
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
  background:var(--fiber),linear-gradient(102deg,var(--margin-wash),transparent 21%,transparent 85%,var(--margin-wash)),var(--sheet-bg);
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
  background:linear-gradient(90deg,transparent,var(--margin-wash),transparent);padding-block:15px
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
#ledgerRows tr:nth-child(even) td{background:var(--day-wash,var(--hover))}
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
.many .roster{display:grid;grid-template-rows:1fr auto;min-width:0;background:linear-gradient(90deg,var(--margin-wash),transparent)}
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

export const riseHTML=String.raw`<div id="card">
  <span class="companion-art" aria-hidden="true"></span>
  <div class="who"><h2><span id="kind"></span><span id="name"></span><small id="sample-mark" hidden></small></h2><p id="owner"></p></div>
  <div class="compare">
   <span class="value old"></span>
   <div class="arrow"><span>进化</span><svg aria-hidden="true" viewBox="0 0 104 42"><use href="#sweep"/></svg><i class="ray"></i></div>
   <span class="value new"></span>
  </div>
 </div>`

export const riseChanges=String.raw`<div id="changes">
   <div id="limits" aria-label="上限变化"></div>
   <div class="subheading"><h3>技能变化</h3></div>
   <div id="moves"></div>
   <div class="subheading charts-title">
     <h3 id="graph-title">五维与先天装备</h3>
     <div class="legend"><span>进化前</span><span>进化后</span></div>
   </div>
   <div class="scale-tools">
     <div role="group" aria-label="雷达图刻度">
       <button type="button" data-scale="gain">看增量</button>
       <button type="button" data-scale="raw">看原值</button>
     </div>
     <span id="scale-note" role="status"></span>
   </div>
   <div id="graphs"></div>
 </div>`

export const riseArt=String.raw`<svg width="0" height="0" style="position:absolute" aria-hidden="true">
<defs>
 <symbol id="sweep" viewBox="0 0 104 42" fill="none" stroke="currentColor" stroke-linecap="round">
   <path d="M2 22C32 22 41 15 60 22S88 24 100 19M28 27Q45 16 60 18L99 20" stroke-width="1.1"/>
   <path d="M76 12L102 20 73 31 88 20Z" stroke="none" fill="currentColor"/>
   <path d="M20 17l3 4-3 4-3-4Z" fill="currentColor"/>
 </symbol>
</defs></svg>
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
<defs>
  <symbol id="pointer" viewBox="0 0 60 18" fill="currentColor">
    <path d="M0 9L42 7 35 2 60 9 35 16 42 11Z"/>
    <path d="M7 9L13 5 19 9 13 13Z"/>
  </symbol>
  <symbol id="health" viewBox="0 0 32 32">
    <path d="M16 1C14 10 5 14 5 20a11 11 0 0 0 22 0C27 14 18 10 16 1Z" fill="currentColor"/>
    <path d="M10 19q-2 6 6 8M16 7l1 6 4 3-5 1-3-3 2-2" fill="none" stroke="#ffe1be" stroke-width="1.5" stroke-linecap="round"/>
  </symbol>
  <symbol id="spirit" viewBox="0 0 32 32" fill="currentColor">
    <path d="M16 2C2 14 24 19 15 29Q23 25 23 18C24 12 16 10 16 2ZM7 10Q2 22 14 28C9 20 18 22 7 10ZM3 16Q0 26 14 30Q6 25 3 16ZM25 10Q33 24 17 29Q27 22 25 10Z"/>
  </symbol>
  <symbol id="life" viewBox="0 0 32 32" fill="currentColor">
    <path d="M3 24C8 5 17 10 29 3C29 16 22 28 10 25Q15 16 23 10Q12 14 7 26L5 30 2 29Z"/>
    <path d="M19 19Q21 24 27 24Q20 26 19 31Q18 26 12 24Q18 24 19 19Z"/>
  </symbol>
  <symbol id="structure" viewBox="0 0 32 32" fill="currentColor">
    <path d="M16 1L29 6 27 21 16 31 5 21 3 6Z"/>
    <path d="M16 5L24 9 23 19 16 25Z" fill="#ffe9ae"/>
  </symbol>
</defs></svg>`

export const RiseCSS=String.raw`.paper{--thread:#b38a4b;--ivory:#faf6ed;--wash:#edf2f4;--rule:#b8905366;--foil:#977044}
.paper[data-theme=night]{--thread:#deb775;--ivory:#2a2c37;--wash:#19293b;--rule:#d1a46770;--foil:#f4d6a0}
.mast{max-width:1120px}
.mast small{font:17px var(--kai);color:var(--soft);border-left:1px solid var(--line);padding-left:16px;margin-left:20px}
main{max-width:940px;margin-top:clamp(16px,4vh,38px)}
article{padding:1px 0}
.story{font:19px/1.95 var(--song);margin:24px 6%;text-indent:2em}
[data-q="凡"]{--tone:var(--soft)}
[data-q="黄"]{--tone:#925b25}
[data-q="玄"]{--tone:#38678a}
[data-q="地"]{--tone:#815381}
[data-q="天"]{--tone:var(--seal)}
[data-theme=night] [data-q="黄"]{--tone:#e8b664}
[data-theme=night] [data-q="玄"]{--tone:#90c8f1}
[data-theme=night] [data-q="地"]{--tone:#e1a6e5}
#card{position:relative;isolation:isolate;display:flex;align-items:center;gap:1.5%;padding:8px 4% 8px 3%;border-block:1px solid var(--rule);background:linear-gradient(90deg,var(--ivory),var(--wash));min-height:116px}
#card:before{content:"";position:absolute;z-index:-1;inset:0;background:bottom center/100% auto no-repeat var(--art-cloud);opacity:.56;mask-image:linear-gradient(90deg,#0008,transparent 39%,transparent 56%,black)}
[data-theme=night] #card:before{mix-blend-mode:luminosity;opacity:.34}
.companion-art img{display:block;width:80%;height:auto;margin:auto}
.companion-art{display:block;width:clamp(98px,14cqi,134px);flex:none;overflow:visible}
.who{min-width:0;flex:1}
h2{display:flex;align-items:center;gap:14px;letter-spacing:.045em;font-size:clamp(30px,4cqi,40px);overflow-wrap:anywhere}
#kind{font:15px var(--kai);display:inline-block;letter-spacing:.065em;flex:none;color:#ffefce;background:#9e3026;border:1px solid #8c2a23;outline:1px solid #f4d3a6;outline-offset:-3px;padding:6px 6px 5px 7px;border-radius:2px;transform:rotate(-3deg)}
#owner{font:17px/1.5 var(--kai);color:var(--soft);margin-top:9px;overflow-wrap:anywhere}
#owner:before{content:"";display:inline-block;width:22px;height:1px;background:var(--thread);margin-right:10px;vertical-align:middle}
.compare{display:flex;align-items:center;justify-content:center;gap:clamp(10px,2cqi,20px);width:48%}
.value,.tone{color:var(--tone);white-space:nowrap}
.value{font:clamp(24px,3.5cqi,34px) var(--flow);line-height:1.2;letter-spacing:.03em}
.new{position:relative;font-size:clamp(32px,4.6cqi,44px)}
.new:before{content:"";position:absolute;inset:-20px -24px;z-index:-1;background:radial-gradient(ellipse,color-mix(in srgb,var(--tone) 14%, transparent),transparent 69%)}
.grade{display:inline-block;font:19px var(--kai);margin-left:.14em}
.arrow{display:grid;justify-items:center;align-items:center;align-self:center;position:relative;flex:none;width:clamp(74px,11cqi,108px);color:var(--gold)}
.arrow svg{color:var(--thread);width:100%;display:block}
.arrow span{font:17px var(--kai);letter-spacing:.2em;padding-left:.2em;position:absolute;bottom:74%}
.ray{position:absolute;left:0;top:26%;width:17%;height:45%;opacity:0;background:radial-gradient(ellipse,#fffcec,#f4ba5e 28%,transparent 63%);transform:rotate(45deg);pointer-events:none}
@media(prefers-reduced-motion:no-preference){
 .play .companion-art{animation:lift 1.55s ease-out both}
 .play .ray{animation:light 1.12s ease both}
 .play .new{animation:rise .92s .63s both}
}
@keyframes lift{0%{opacity:.5;transform:translateY(4px)}43%{opacity:1;transform:translateY(-4px)}100%{transform:none}}
@keyframes light{0%{opacity:0;left:0}50%{opacity:1}100%{opacity:0;left:85%}}
@keyframes rise{0%{opacity:.22;transform:translateY(4px)}60%{opacity:1;transform:translateY(-2px) scale(1.06)}100%{transform:none}}

.paper{
  --old:#506986;--now:#a83924;--detail:#f9f8f4;--card:#fffcf4;--oldcard:#eff2f3;
  --grid:#8796a762;--border:#a6814a68;--bronze:#ad8344;
  --numeric:"Segoe UI","Microsoft YaHei",system-ui,sans-serif;
}
.paper[data-theme=night]{
  --old:#a4cce8;--now:#ffad7c;--detail:#1a283b;--card:#2b2c39;--oldcard:#20334a;
  --grid:#a1b9d657;--border:#d3ac6866;--bronze:#eabf77;
}
#evolution{background:var(--detail)}
#changes{padding:0 3.8% 12px;background:linear-gradient(132deg,transparent,var(--hover));border-bottom:1px solid var(--line)}
/* 42 的独立试阅用 #lesson，正文用 .result。保留 44 画头和妖兽档案的原色。 */
[data-theme=day] :is(#evolution #changes,#lesson,.result #moves){
  --ivory:var(--day-sheet);--detail:var(--day-sheet);--card:#fff;--oldcard:var(--day-mist)
}
[data-theme=day] #evolution #changes{background:linear-gradient(132deg,transparent,var(--day-wash)),var(--detail)}
#limits{display:flex;align-items:center;padding:18px 0 6px}
.limit{flex:1;text-align:center;min-width:0}
.limit+.limit{border-left:1px solid var(--line)}
.limit-label,.numbers{display:flex;justify-content:center;align-items:center}
.limit-label{color:var(--soft);font:17px/1.4 var(--kai);gap:5px}
.numbers{font:500 clamp(18px,2.28cqi,22px)/1.35 var(--numeric);font-variant-numeric:tabular-nums;color:var(--soft);gap:10px;margin-top:3px;white-space:nowrap}
.numbers b{font-weight:600;color:var(--ink)}
.resource{width:23px;height:23px}
.health{color:#b4453c}.life{color:#317667}.spirit{color:#367dae}.structure{color:#aa7128}
[data-theme=night] .health{color:#fe8876}
[data-theme=night] .life{color:#85c4a8}
[data-theme=night] .spirit{color:#7cc6ef}
[data-theme=night] .structure{color:#e7bd7c}
.pointer{width:clamp(26px,4cqi,38px);height:18px;color:var(--bronze)}
.subheading{display:flex;gap:13px;align-items:center;margin:18px auto 13px}
.subheading:after,.subheading:before{content:"";height:1px;background:linear-gradient(to right,transparent,var(--border));flex:1}
.subheading:after{transform:scaleX(-1)}
.subheading h3{display:inline-flex;gap:12px;align-items:center;color:var(--gold);font:21px/1.2 var(--kai);letter-spacing:.09em}
.subheading h3:before,.subheading h3:after{content:"";width:5px;height:5px;background:var(--bronze);transform:rotate(45deg)}
#moves{display:grid;gap:12px}
.duel{display:grid;grid-template-columns:1fr clamp(60px,9cqi,86px) 1fr;align-items:stretch}
.skill{
  --edge-color:color-mix(in srgb,var(--tone) 48%,var(--border));
  --base:var(--card);
  position:relative;display:flex;align-items:center;min-width:0;
  gap:clamp(10px,1.58cqi,15px);padding:12px 14px;
  border:1px solid var(--edge-color);
  border-radius:3px;
  background:linear-gradient(115deg,color-mix(in srgb,var(--tone) 7%,transparent),transparent 45%),var(--base);
  box-shadow:inset 0 0 0 3px var(--base),inset 0 0 0 4px color-mix(in srgb,var(--edge-color) 38%,transparent)
}
.former{--base:var(--oldcard)}
.skill:before,.skill:after{position:absolute;content:"";width:9px;height:9px;border:solid var(--tone);border-width:1px 0 0 1px;inset:4px auto auto 4px}
.skill:after{inset:auto 4px 4px auto;transform:rotate(180deg)}
.frame{width:clamp(60px,8.3cqi,80px);aspect-ratio:1;flex:none;border-radius:7px}
.frame .rm-item-art,.skill-emblem .rm-item-art{display:block;width:100%;height:auto}
.skill-info{min-width:0;overflow-wrap:anywhere}
.skill-title{display:flex;align-items:center;gap:9px;margin:0 24px 4px 0;flex-wrap:wrap}
.skill-title h4{margin:0;letter-spacing:.02em;font:normal clamp(21px,2.54cqi,25px)/1.22 var(--flow);color:var(--ink)}
.type{font:15px var(--kai);color:var(--gold);border-left:1px solid var(--line);padding-left:8px}
.ribbon{position:absolute;top:-1px;right:13px;writing-mode:vertical-rl;font:15px/1 var(--kai);color:#fffbef;background:var(--tone);padding:6px 4px 13px;letter-spacing:.07em;clip-path:polygon(0 0,100% 0,100% 100%,50% calc(100% - 6px),0 100%)}
[data-theme=night] .ribbon{color:#142336}
.stats,.effects{display:flex;flex-wrap:wrap;align-items:center;gap:1px 13px;font:16px/1.5 var(--kai)}
.stats{padding-right:15px}
.stats b{font:600 15px/1.5 var(--numeric);color:var(--tone)}
.effects{font-size:15px;color:var(--soft);gap:0 10px}
.effects span+span:before{content:"·";margin-right:6px}
.transition{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0;color:var(--gold);font:16px/1 var(--kai);letter-spacing:.12em}
.gold-arrow{color:var(--bronze);width:78%;height:28px;order:2}
.learned{display:grid;grid-template-columns:23% 1fr;align-items:center;position:relative;border-block:1px solid var(--border);background:linear-gradient(110deg,var(--ivory),var(--card))}
.learned .skill{background:none;box-shadow:none;border:0;padding:13px 20px}
.learned .skill:before,.learned .skill:after{display:none}
.gain{position:relative;text-align:center;color:var(--gold);font:23px/1 var(--flow);letter-spacing:.06em;border-right:1px solid var(--border);padding:14px 0}
.gain:before,.gain:after{content:"✦";font:13px var(--kai);padding:0 6px;color:var(--bronze)}
.charts-title{margin-top:24px}
.legend{display:inline-flex;align-items:center;justify-content:center;gap:16px;font:15px var(--kai)}
.legend span{display:flex;align-items:center;gap:7px;position:relative}
.legend span:first-child,.from{color:var(--old)}
.legend span:last-child,.to{color:var(--now)}
.legend span:before{content:"";display:block;width:26px;height:0;border-top:2px solid}
.legend span:first-child:before{border-top-style:dashed}
.legend span:after{content:"";width:6px;height:6px;transform:rotate(45deg);background:currentColor;position:absolute;left:10px}
.legend span:first-child:after{border:1.6px solid currentColor;box-sizing:border-box;border-radius:100%;background:var(--detail)}
#graphs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));margin:0 -1.75%}
.radar{margin:0;text-align:center;min-width:0}
.radar:only-child{grid-column:1/-1}
.radar:only-child figcaption{display:none}
.radar+.radar{border-left:1px solid var(--line)}
figcaption{display:flex;justify-content:center;gap:8px;align-items:center;line-height:1.5}
figcaption strong{font:normal 21px/1.4 var(--kai)}
figcaption span{font:16px/1.2 var(--kai);color:var(--soft)}
figcaption span:before{content:"·";color:var(--thread);margin-right:7px}
.plot{position:relative;margin:3px auto 0;width:100%;max-width:300px;height:224px}
.web{display:block;width:166px;height:166px;position:absolute;left:50%;top:33px;transform:translateX(-50%);overflow:visible}
.ring{fill:var(--hover);stroke:var(--grid);stroke-width:1}
.spoke{stroke:var(--grid);stroke-width:1}
.after{color:var(--now)}.before{color:var(--old)}
.web g polygon{stroke:currentColor;fill:currentColor;stroke-width:2.6;fill-opacity:.16;stroke-linejoin:round}
.web .before polygon{stroke-dasharray:5 4;fill-opacity:.14;stroke-width:2.35}
.web path{fill:currentColor;stroke:var(--detail);stroke-width:.75}
.web circle{fill:var(--detail);stroke:currentColor;stroke-width:2}
.axis{position:absolute;min-width:33%;display:grid;justify-items:center;line-height:1.3}
.axis0{top:0;left:50%;transform:translateX(-50%)}
.axis1{top:42px;right:3%}
.axis4{top:42px;left:3%}
.axis2{bottom:5px;right:8%}
.axis3{bottom:5px;left:8%}
.key{font:16px var(--kai)}
.reading{display:flex;align-items:center;gap:4px;white-space:nowrap;font:500 13px/1.35 var(--numeric);font-variant-numeric:tabular-nums}
.to{font-weight:650}.to:before{content:"→";color:var(--gold);font-weight:400;margin-right:4px}
.trial{display:flex;align-items:center;justify-content:space-between;gap:15px;margin:25px auto 0;border-top:1px solid var(--line);padding:10px 0;font:17px var(--kai)}
.trial button{color:var(--gold)}
label{display:inline-flex;align-items:center;gap:8px;min-height:42px;cursor:pointer}
#summary{accent-color:var(--seal);width:17px;height:17px;padding:0;min-height:0;margin:0}
#hint{color:var(--soft);font:16px/1.7 var(--kai)}
button:disabled{opacity:.6}
@media(prefers-reduced-motion:no-preference){
 .play .latter .frame{animation:kindle 1.15s .68s ease-in-out}
 .play .after{animation:infuse .52s ease-out both;transform-origin:center;transform-box:view-box}
}
@keyframes kindle{0%,100%{transform:none}50%{transform:translateY(-2px);box-shadow:0 0 13px var(--tone),0 0 0 1px var(--bronze)}}
@keyframes infuse{0%{opacity:.3;transform:scale(.9)}100%{opacity:1;transform:none}}

@container(max-width:845px){
 .reading{font-size:12.5px;gap:2px}
 .to:before{margin-right:2px}
 #changes{padding-inline:2.8%}
 .skill{padding:12px 10px;gap:10px}
 .skill-title{gap:5px}
 .skill-title h4{font-size:21px}
 .ribbon{font-size:14px;right:9px}
 .stats,.effects{font-size:14px;column-gap:8px}
 .stats b{font-size:14px}
 .numbers{gap:6px}
 .gain{font-size:20px}
 .gain:before,.gain:after{padding:0 2px}
}
@container(max-width:790px){
 #graphs{grid-template-columns:repeat(2,minmax(0,1fr))}
 .radar:first-child:not(:only-child){grid-column:1/-1;border-bottom:1px solid var(--line);margin-bottom:12px}
 .radar:nth-child(2){border-left:0}
 .skill-title{margin-right:18px}
 .frame{width:55px}
}
@container(max-width:715px){
 #card{padding-inline:3%}
 .companion-art{width:92px}
 #owner{font-size:16px}
 h2{gap:9px}
 .arrow{width:65px}
 .arrow span{font-size:15px}
 .duel{grid-template-columns:1fr 44px 1fr}
 .numbers{font-size:17px}
 .skill{gap:8px}
 .skill-title h4{font-size:19px}
 .type{font-size:13px;padding-left:5px}
 .gain:before,.gain:after{display:none}
 .transition{font-size:15px}
 .learned{grid-template-columns:21% 1fr}
}
@container(max-width:635px){
 .story{font-size:17px;margin-block:18px}
 #card{padding:9px 3%;gap:6px;min-height:98px}
 .companion-art{width:74px}
 #owner{font-size:15px;margin-top:4px}
 #owner:before{display:none}
 .compare{gap:6px}
 .numbers{font-size:16px;gap:4px}
 .pointer{width:22px}
 .limit-label{font-size:15px}
 .resource{width:19px;height:19px}
 .duel .skill{flex-direction:column;padding:12px 6px 10px;gap:9px;text-align:center}
 .duel .skill-title,.duel .stats,.duel .effects{justify-content:center;margin-right:0;padding-right:0}
 .duel .skill-title{gap:5px;margin-bottom:3px}
 .frame{width:61px}
 .duel .effects{line-height:1.35}
 .subheading h3{font-size:19px}
 .subheading{gap:7px}
 .charts-title{flex-wrap:wrap}
 .legend{gap:9px;font-size:14px}
 .ribbon{right:6px}
 .learned{grid-template-columns:1fr;padding:0 7px}
 .gain{padding:9px 0 0;border:0}
 .gain:before,.gain:after{display:inline;padding:0 7px}
 .learned .skill{padding:8px;justify-content:center;gap:14px}
}
@container(max-width:568px){
 #limits{display:grid;gap:0;padding-top:9px}
 .limit{display:flex;align-items:center;justify-content:space-between;padding:5px 6%}
 .limit+.limit{border:0;border-top:1px dotted var(--line)}
 .limit-label{font-size:16px}
 .numbers{width:61%;display:grid;grid-template-columns:1fr 37px 1fr;align-items:center;text-align:center;gap:0;font-size:17px;margin:0}
 .pointer{width:100%}
 #graphs{display:block}
 .radar:first-child:not(:only-child){display:block;margin-bottom:0;border-bottom:0}
 .radar:first-child:not(:only-child) .plot{margin:4px auto 0}
 .radar+.radar{border-left:0;border-top:1px solid var(--line);padding-top:14px;margin-top:6px}
 .charts-title{display:grid;grid-template-columns:1fr auto 1fr;justify-items:center}
 .charts-title:before,.charts-title:after{width:100%;grid-row:1}
 .charts-title:after{grid-column:3}
 .legend{grid-column:1/-1;gap:22px}
 .compare{width:45%}
 .arrow{width:48px}
 .value{font-size:22px}.grade{font-size:16px}.new{font-size:28px}
}
@container(max-width:460px){
 #card{display:grid;grid-template-columns:auto 1fr;column-gap:13px;padding:6px 7% 12px}
 .companion-art{width:82px}
 .compare{grid-column:1/-1;width:100%;gap:22px;padding-top:7px}
 .arrow{width:75px}
 .limit{padding-inline:3px}
 .duel{grid-template-columns:1fr 35px 1fr}
 .transition{font-size:13px;letter-spacing:0}
 .transition svg{width:90%}
 .frame{width:54px}
 .ribbon{padding:5px 3px 12px;font-size:13px}
 .duel .stats{display:grid;gap:0}
 .duel .skill-title{flex-direction:column;gap:1px}
 .type{border:none;padding:0}
 .skill-title h4{font-size:19px}
 .learned .skill{padding-inline:4px;gap:10px}
 .effects span+span:before{display:none}
 .duel .effects{column-gap:7px}
}
@container(max-width:350px){
 .numbers{font-size:15px;grid-template-columns:1fr 24px 1fr;width:62%}
 .limit-label{font-size:15px;gap:3px}
 .ribbon{font-size:12px;padding:5px 3px 12px}
 .duel .skill-title h4{font-size:18px}
 .learned .skill{gap:7px}
}
@container (max-width:660px){
 .mast small{display:none}h1{font-size:27px}.prefs button{padding-inline:4px}
 nav{gap:4px;justify-content:space-around;font-size:16px}nav button{padding-inline:3px}
 .trial{gap:6px;font-size:15px}#hint{font-size:15px}
}
@container (max-width:380px){
 .mast h1{font-size:25px}.prefs{gap:4px}.prefs button+button{padding-left:8px}
}

/* 按本次变化读增量，也可以切回共用零点的原值图。 */
.scale-tools,.scale-tools [role=group],.axis-title{display:flex;justify-content:center;align-items:center}
.scale-tools{gap:6px 18px;flex-wrap:wrap;margin:-2px 0 14px}
.scale-tools [role=group]{border:1px solid var(--border);border-radius:3px;background:var(--card)}
.scale-tools button{font:16px var(--kai);padding:7px 15px;min-height:36px}
.scale-tools button+button{border-left:1px solid var(--border)}
.scale-tools button[aria-pressed=true]{background:var(--hover);box-shadow:inset 0 -2px var(--seal)}
#scale-note,.tick-label{color:var(--soft);font:15px/1.5 var(--kai);text-align:center;text-wrap:balance}
.axis-title{gap:5px;line-height:1}
.delta{color:var(--now);font:600 13px/1.2 var(--numeric);font-variant-numeric:tabular-nums}
.tick-label{margin:1px 0 8px}
@container(max-width:635px){
 .scale-tools{flex-direction:column}
 .scale-tools button{min-height:42px;padding-inline:20px}
 #scale-note{font-size:14px}
}

/* 按整张技能卡可读对应品阶的招式，属性与技能摘要始终留在正文。 */
.skill .skill-open{position:absolute;inset:0;z-index:2;width:100%;height:100%;padding:0;color:var(--tone);border-radius:2px}
.skill-open svg{display:block;position:absolute;right:11px;bottom:10px;width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round}
.skill .skill-open:is(:hover,:focus-visible):not(:disabled){color:var(--tone);background:color-mix(in srgb,var(--tone) 4%,transparent);box-shadow:0 0 0 1px var(--tone),0 2px 12px var(--hover)}
.skill .effects{padding-right:16px}
@container(max-width:635px){
 .duel .skill-open svg{inset:10px auto auto 9px;width:16px;height:16px}
 .duel .effects{padding-right:0}
 .learned .skill-open svg{bottom:8px;right:4px}
}

html:has(#skill-detail[open]){overflow:hidden}
#skill-detail{
  --jade:#16695f;
  width:min(520px,100vw - 26px);max-width:none;padding:0;margin:auto;
  max-height:92vh;max-height:92dvh;overflow:auto;overscroll-behavior:contain;
  border:1px solid var(--thread);border-radius:5px;
  background:var(--detail);color:var(--ink);box-shadow:0 16px 60px #0c12257d
}
[data-theme=night] #skill-detail{--jade:#83d9c8}
#skill-detail::backdrop{background:#101c3199;backdrop-filter:blur(4px)}
.treasure{--foil:#f1cf8c;--sea:#294e60;box-shadow:inset 0 0 0 4px var(--detail),inset 0 0 0 5px var(--border)}
.treasure[data-rank="玄"]{--foil:#aee8f9;--sea:#175876}
.treasure[data-rank="地"]{--foil:#edd1ff;--sea:#5b3d70}
.treasure[data-rank="天"]{--foil:#ffdf89;--sea:#822e29}
.treasure-sky{
  position:relative;isolation:isolate;overflow:hidden;display:flex;align-items:center;gap:7%;padding:16px 6% 16px 5%;
  background:radial-gradient(ellipse at 40% 100%,var(--sea),#122235 94%);
  color:#fff9e9;border-bottom:2px solid var(--foil)
}
.treasure-sky:before,.treasure-sky:after{content:"";position:absolute;inset:0;z-index:-1}
.treasure-sky:before{background:var(--art-cloud) right 75%/cover;mix-blend-mode:luminosity;opacity:.3}
.treasure-sky:after{background:linear-gradient(115deg,transparent 24%,#0d122837 50%,#0d12287d)}
.grand-seal{position:relative;display:grid;place-items:center;width:32%;aspect-ratio:1;flex:none;color:var(--foil)}
.tracks{position:absolute;width:118%;opacity:.94}
.skill-emblem{position:relative;width:74%;filter:drop-shadow(0 0 9px color-mix(in srgb,var(--foil) 46%,transparent))}
.skill-heading{flex:1;min-width:0}
.skill-heading>div{display:flex;align-items:center;flex-wrap:wrap;gap:0 10px;font:17px/1.4 var(--kai)}
.skill-heading>div:first-child{color:var(--foil);padding-right:16px}
.skill-heading span+span:before{display:inline-block;content:"";border-left:1px solid var(--foil);height:.8em;margin-right:10px;vertical-align:-.02em;opacity:.7}
#skill-rank{border:1px solid currentColor;line-height:1.4;font-weight:400;padding:0 5px;border-radius:2px;background:#12192c59}
#skill-name{display:block;font:normal clamp(26px,7vw,36px)/1.25 var(--flow);color:inherit;text-shadow:0 2px 6px #0a132b;margin:10px 0}
#dismiss{display:grid;place-items:center;width:42px;height:42px;padding:0;position:absolute;right:2px;top:2px;color:#fff5d7}
#dismiss:hover,#dismiss:focus-visible{color:white;background:#ffffff1f;outline-offset:-5px;outline-color:currentColor}
.skill-body{padding:18px 6% 22px}
#skill-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(73px,1fr));margin:0}
#skill-stats div{text-align:center}
#skill-stats div+div{border-left:1px solid var(--line)}
#skill-stats dt{font:17px/1.45 var(--kai);color:var(--soft)}
#skill-stats dd{font:600 23px/1.4 var(--numeric);margin:0;color:var(--ink);font-variant-numeric:tabular-nums}
#effect-heading{display:flex;align-items:center;gap:10px;margin:18px 0 11px;color:var(--gold);font:20px/1.3 var(--kai);letter-spacing:.08em}
#effect-heading:before{content:"";width:6px;height:6px;transform:rotate(45deg);background:var(--bronze);margin-left:2px}
#effect-heading:after{content:"";height:1px;background:linear-gradient(90deg,var(--border),transparent);flex:1}
#skill-effects{padding:0;margin:0;list-style:none;display:grid;gap:9px}
#skill-effects li{display:flex;align-items:baseline;gap:12px;font:18px/1.55 var(--kai)}
.trigger{font-size:16px;color:var(--gold);background:var(--hover);text-align:center;border:1px solid var(--border);border-radius:2px;min-width:5em;flex:none}
.target{color:var(--soft);margin-right:.5em}
.action{text-wrap:pretty}
.action b{white-space:nowrap;color:var(--jade);font:600 17px/1.5 var(--numeric)}
#flavor{font:16px/1.8 var(--song);color:var(--soft);border-top:1px solid var(--border);padding-top:14px;margin-top:18px}
#skill-switch{display:flex;justify-content:center;gap:5%;padding:6px 4% 11px;background:var(--hover);border-top:1px solid var(--border)}
#skill-switch button{white-space:nowrap;font:18px var(--kai);padding:7px 15px;border-bottom:2px solid transparent}
#skill-switch button[aria-pressed=true]{border-color:currentColor}
@container (max-width:490px){
 .skill-heading>div{font-size:15px;column-gap:6px}
 .skill-heading span+span:before{margin-right:6px}
 .treasure-sky{padding:22px 4% 20px;gap:6%}
 #skill-name{margin:7px 0}
 #dismiss{top:0;right:0;width:36px;min-height:36px;height:36px}
 .skill-body{padding:16px 5% 20px}
 #skill-stats dt,#flavor,.trigger{font-size:15px}
 #skill-stats dd{font-size:20px}
 #skill-effects li{gap:8px;font-size:16px}
 .action b{font-size:16px}
 #skill-switch button{font-size:16px;padding-inline:8px}
}
@container (max-width:360px){
 .skill-heading>div{font-size:14px}
 #skill-rank{padding-inline:3px}
 #skill-name{font-size:24px}
 #skill-switch{gap:4%;padding-inline:2%}
 #skill-switch button{font-size:15px;padding-inline:5px}
 #skill-stats dt{font-size:14px}
 #skill-stats dd{font-size:18px}
}
@media(prefers-reduced-motion:no-preference){
 #skill-detail[open]{animation:read-move .18s ease-out}
}
@keyframes read-move{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}

/* 正文下方的试调区不随进化面板接入。 */
#sample-mark{color:var(--gold);font:15px/1.5 var(--kai);letter-spacing:0;padding-inline:5px;border:1px solid var(--border);white-space:nowrap}
#value-lab{margin:28px auto 0;padding:0 0 4px}
.lab-head,.edit-head,.edit-head label{display:flex;align-items:center;gap:12px}
.lab-head h3{color:var(--gold);font:22px var(--kai);letter-spacing:.09em}
.lab-head:after{content:"";height:1px;background:var(--line);flex:1}
#edit-values{order:1;font:17px var(--kai);color:var(--gold)}
#edit-values:after{content:"";display:inline-block;width:7px;height:7px;vertical-align:.22em;transform:rotate(45deg);border:solid currentColor;border-width:0 1px 1px 0;margin-left:12px}
#edit-values[aria-expanded=true]:after{transform:rotate(225deg);vertical-align:0}
#patterns{display:flex;flex-wrap:wrap;gap:4px;margin:8px 0 12px}
#patterns button{flex:1 0 auto;font:17px var(--kai);padding-inline:10px;border-bottom:1px solid transparent}
#patterns button[aria-pressed=true]{background:var(--hover);border-color:currentColor}
#lab-note,#edit-tip{font:16px/1.6 var(--kai);color:var(--soft)}
#editor{padding:14px 18px 18px;margin:12px auto;background:var(--veil);border-block:1px solid var(--line)}
.edit-head{justify-content:space-between;flex-wrap:wrap}
.edit-head label{white-space:nowrap;color:var(--gold);font-size:17px}
#edit-group{width:200px;max-width:56vw}
#entry{display:grid;grid-template-columns:repeat(var(--count),minmax(0,1fr));column-gap:12px;margin:12px 0 0 64px;max-width:820px}
.edit-row{display:grid;gap:6px;min-width:0;justify-items:stretch;text-align:center;font-size:16px}
.edit-row label{grid-column:auto;position:relative;justify-content:center;min-width:0;color:var(--old)}
.edit-row label+label{color:var(--now)}
.edit-row label>span:first-child{position:absolute;right:calc(100% + 12px);white-space:nowrap}
.edit-row:not(:first-child) label>span:first-child{display:none}
.edit-row input{text-align:center;font:16px/1.35 var(--numeric);padding:5px 3px;border:1px solid var(--edge);border-bottom-color:var(--border);background:var(--hover)}
.edit-row input[aria-invalid=true]{border-color:var(--seal)}
#editor:has([aria-invalid=true]) #edit-tip{color:var(--seal)}
.missing{color:var(--soft)}
.trial{margin-top:15px}
@container (max-width:710px){
 #value-lab{margin-top:18px}
 #patterns{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:2px}
 #patterns button{font-size:16px;padding-inline:0}
 #editor{padding:10px 6px 14px}
 .edit-head{gap:6px}
 .edit-head label{justify-content:space-between;width:100%}
 #lab-note,#edit-tip{font-size:15px}
 #entry{display:block;margin:32px 0 0}
 .edit-row{grid-template-columns:4.2em 1fr 1fr;align-items:center;margin-top:6px;gap:5px;font-size:15px}
 .edit-row label>span:first-child{top:-25px;right:0;left:0}
 .edit-row input{font-size:15px}
}
@container (max-width:380px){
 #patterns button{font-size:15px}
 .edit-row input{font-size:14px}
 .edit-row{gap:3px}
 #edit-group{font-size:15px}
}

/* 多位读数分两行，保留原值的个位数。 */
.large-data .plot{height:267px}
.large-data .web{top:54px}
.large-data .reading{display:grid;gap:0}
.large-data .axis1,.large-data .axis4{top:44px}
.large-data .delta{font-size:12px}
.large-data .axis2{right:4%}
.large-data .axis3{left:4%}
.extra-space .plot{height:310px}
.extra-space .web{top:95px}
.extra-space .axis1,.extra-space .axis4{top:57px}
#limits.large-data .numbers{display:flex;flex-direction:column;gap:1px;font-size:17px}
#limits.large-data .pointer{width:24px;transform:rotate(90deg) scale(.8)}
.stats span{overflow-wrap:anywhere}
#skill-stats dd{overflow-wrap:anywhere}
#skill-stats:has(.many-digits){grid-template-columns:1fr}
#skill-stats:has(.many-digits) div{border:0;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding:4px}
#skill-stats .many-digits{font-size:19px}
@container(max-width:635px){
 .duel .skill-info{max-width:100%}
}
@container(max-width:350px){
 .who h2{flex-wrap:wrap}
 .who h2:has(#sample-mark:not([hidden])){gap:4px;font-size:25px}
 #sample-mark{font-size:13px;padding-inline:3px}
}`

export function skillCards(root){

const $=id=>root.querySelector('#'+id)
  const fmt=value=>typeof value==='number'?value.toLocaleString('zh-CN'):value
  const xmlns='http://www.w3.org/2000/svg'
  root.insertAdjacentHTML('beforeend',`<dialog id="skill-detail" aria-labelledby="skill-name">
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

return {draw}
}

export function drawRise(root,record){
const $=id=>root.querySelector('#'+id),current=()=>record

const RemakeSkillPair=skillCards(root)

const fmt = value => typeof value==='number' ? value.toLocaleString('zh-CN') : value
const xmlns = 'http://www.w3.org/2000/svg'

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

const limits = {气血上限:'health',灵气上限:'spirit',寿命上限:'life',结构上限:'structure',灵气容量:'spirit'}
function paintLimits(before,after) {
  const root=$('limits')
  root.replaceChildren()
  root.classList.toggle('large-data',Object.keys(limits).some(key=>
    [before[key],after[key]].some(x=>Number.isFinite(x)&&x>=1000000)))
  for (const [key,id] of Object.entries(limits)) {
    if (!Number.isFinite(before[key]) || !Number.isFinite(after[key])) continue
    const row=add(root,'div','limit')
    const label=add(row,'div','limit-label')
    art(label,id,'resource '+id)
    add(label,'span','',key)
    const group=add(row,'div','numbers')
    const suffix=key==='寿命上限'?' 年':''
    add(group,'span','',fmt(before[key])+suffix)
    art(group,'pointer','pointer')
    add(group,'b','',fmt(after[key])+suffix)
    row.setAttribute('aria-label',key+'从'+before[key]+suffix+'到'+after[key]+suffix)
  }
}

function paintSkills(before,after) {
  const root=$('moves')
  root.replaceChildren()
  const name=current().名称
  after.forEach((skill,i)=>RemakeSkillPair.draw(root,{name,slot:i+1,before:before[i],after:skill}))
}

const scaleButtons=[...root.querySelectorAll('[data-scale]')]
let scaleMode='gain'
for (const b of scaleButtons) b.onclick=()=>{
  if (scaleMode===b.dataset.scale) return
  scaleMode=b.dataset.scale
  paintRadars(current().进化前,current().进化后)

}

// 原值模式从零起算。增量模式把每一维的旧值平移到同一个基准环。
// 攻防共用步长，五维另算。步长取便于阅读的整数，跨品或数值减少时也能容纳所有顶点。
const attributes=['悟性','根骨','气感','机敏','神魂']
const elements=['金','木','水','火','土']
function radarScale(groups) {
  const gain = scaleMode==='gain'
  const values=groups.flatMap(({keys,prev,next})=>keys.flatMap(key=>
    gain ? [next[key]-prev[key]] : [prev[key],next[key]]
  ))
  const high=Math.max(0,...values)
  const low=Math.min(0,...values)
  const need=Math.max(1,(high-low)/4)
  const order=10**Math.floor(Math.log10(need))
  const step=Math.ceil(order*[1,1.25,1.5,2,2.5,3,4,5,6,8,10].find(m=>m*order>=need))
  const down=Math.ceil(-low/step)
  const up=Math.max(2-down,Math.ceil(high/step))
  const inner=gain?30:0
  const pitch=(96-inner)/(up+down)
  const zero=inner+down*pitch
  const rings=Array.from({length:1+up+down},(_,i)=>inner+i*pitch).filter(r=>r>0).reverse()
  return {gain,step,rings,zero,radius:(value,base)=>zero+(gain?value-base:value)*pitch/step}
}
function radar({title,part,keys,prev,next},scale) {
  const figure=add($('graphs'),'figure','radar')
  const caption=add(figure,'figcaption')
  add(caption,'strong','',title)
  if (part) add(caption,'span','',part)
  const plot=add(figure,'div','plot')
  const svg=vector(plot,'svg',{viewBox:'-100 -100 200 200',class:'web','aria-hidden':'true'})
  const point=(n,r)=>{
    const angle=2*Math.PI*n/5-Math.PI/2
    return [Math.cos(angle)*r,Math.sin(angle)*r].map(x=>Number(x.toFixed(2)))
  }
  const coords=fn=>keys.map((key,i)=>point(i,fn(key)).join(',')).join(' ')
  for (const r of scale.rings) vector(svg,'polygon',{points:coords(()=>r),class:'ring'})
  keys.forEach((_,i)=>{
    const [x2,y2]=point(i,96)
    vector(svg,'line',{x1:0,y1:0,x2,y2,class:'spoke'})
  })
  for (const [record,cls] of [[next,'after'],[prev,'before']]) {
    const layer=vector(svg,'g',{class:cls})
    const radius=key=>scale.radius(record[key],prev[key])
    vector(layer,'polygon',{points:coords(radius)})
    keys.forEach((key,i)=>{
      const [x,y]=point(i,radius(key))
      if (cls==='after') vector(layer,'path',{d:'M'+x+' '+(y-5)+'l5 5-5 5-5-5Z'})
      else vector(layer,'circle',{cx:x,cy:y,r:3.1})
    })
  }
  keys.forEach((key,i)=>{
    const axis=add(plot,'div','axis axis'+i)
    const label=add(axis,'div','axis-title')
    add(label,'span','key',key)
    if (scale.gain) {
      const diff=next[key]-prev[key]
      add(label,'b','delta',(diff>0?'+':'')+fmt(diff))
    }
    const values=add(axis,'div','reading')
    add(values,'span','from',fmt(prev[key]))
    add(values,'span','to',fmt(next[key]))
    axis.setAttribute('aria-label',key+'，进化前'+prev[key]+'，进化后'+next[key])
  })
  const flat=keys.every(k=>prev[k]===next[k])
  add(figure,'p','tick-label','每格 '+fmt(scale.step)+(scale.gain?'':'　·　中心为 0')+(flat?'　·　无变化':''))
}
function paintRadars(before,after) {
  $('graphs').replaceChildren()
  const beast=attributes.every(key=>Number.isFinite(before.数值[key])&&Number.isFinite(after.数值[key]))
  $('graph-title').textContent=beast?'五维与先天装备':'机体五行精华'
  for(const b of scaleButtons) b.setAttribute('aria-pressed',String(b.dataset.scale===scaleMode))
  $('scale-note').textContent=scaleMode==='gain'
    ? '蓝色虚线为各项原值，向外为增加，向内为减少。'
    : '各项从零起算，按实际数值绘制。'
  if (beast) {
    const dims={title:'五维',keys:attributes,prev:before.数值,next:after.数值}
    radar(dims,radarScale([dims]))
  }
  const equipment=[]
  for(const key of beast?['天然攻击','天然防御']:['机体']) {
    const oldName=before.部件?.[key]??key
    const newName=after.部件?.[key]??key
    const prev=before.精华[oldName],next=after.精华[newName]
    if (!prev||!next) continue
    const part=oldName===newName?newName:oldName+' → '+newName
    equipment.push({title:key,part:beast?part:'',keys:elements,prev,next})
  }
  const shared=radarScale(equipment)
  for(const group of equipment) radar(group,shared)
  const numbers=[...$('graphs').querySelectorAll('.reading')]
  const veryLong=numbers.some(x=>[...x.children].some(v=>v.textContent.length>8))
  $('graphs').classList.toggle('large-data',veryLong||numbers.some(x=>x.textContent.length>11))
  $('graphs').classList.toggle('extra-space',veryLong)
}

const {进化前:a,进化后:b}=record
paintLimits(a.数值,b.数值)
paintSkills(a.技能,b.技能)
paintRadars(a,b)
}

export const SightingCSS=String.raw`.paper {
  --bg:#edf0f6;--paper:#f9fafc;--ink:#242d40;--soft:#54617a;--red:#a9302b;
  --gold:#896330;--blue:#306d93;--jade:#286b6e;--mark:#b74439;--earth:#b08645;
  --rule:#8494ab45;--wash:#98adc720;--tint:#b17f3914;--thin:#97764357;
  --surface:#ffffffc2;--glow:#f9fafee6;--shadow:#31446730;
  --song:"Songti SC","Noto Serif CJK SC",SimSun,"宋体",serif;
  --kai:KaiTi,"楷体","Kaiti SC",STKaiti,FangSong,var(--song);
  --flow:STXingkai,"华文行楷",var(--kai);
  --fang:FangSong,"仿宋",STFangsong,var(--song);
  --number:Georgia,"Times New Roman",var(--song);
  --shore:var(--art-cloud);
  --snow:var(--art-battle);
  color-scheme:light
}
.paper[data-theme=night] {
  --bg:#141f32;--paper:#1d283e;--ink:#f4f1eb;--soft:#b8c8df;--red:#ffa894;
  --gold:#e6c085;--blue:#89c1ec;--jade:#8dd3c3;--mark:#f29a88;--earth:#e2b572;
  --rule:#b9cde439;--wash:#95b0da15;--tint:#deb67f14;--thin:#dab87568;
  --surface:#202d42b8;--glow:#172439ed;--shadow:#080e1c77;
  color-scheme:dark
}
*{box-sizing:border-box;min-width:0}
body,h1,h2,h3,h4,p,figure,dl,dd{margin:0}
h1,h2,h3,h4,b,strong{font-weight:400;text-wrap:balance}
button,input{font:inherit;line-height:1.35;border:0;color:inherit;background:none;padding:0}
button,a{touch-action:manipulation;-webkit-tap-highlight-color:#ac774626}
button{display:inline-flex;align-items:center;justify-content:center;gap:.45em;cursor:pointer;min-height:38px}
button:disabled{opacity:.4;cursor:default}
button:hover:not(:disabled),a:hover{color:var(--red)}
button:active:not(:disabled){color:var(--gold)}
button:focus-visible,input:focus-visible,a:focus-visible,main:focus-visible{outline:2px solid var(--blue);outline-offset:-2px}
.ic{width:1.22em;height:1.22em;fill:none;stroke:currentColor;stroke-width:1.65;stroke-linecap:round;stroke-linejoin:round;flex:none}
[hidden]{display:none!important}
button{min-height:42px}
.mast button{padding-inline:.55em}
.mast button#theme{font-size:16px;gap:5px}
#cases button:after{display:none}
#cases button[aria-pressed=true]{background:linear-gradient(currentColor,currentColor) center bottom 2px/72% 1px no-repeat}
.rm-item-art{display:block;flex:none;border-radius:5px}
.story{padding:20px var(--pad);font:clamp(17px,2.4cqi,20px)/1.65 var(--kai);text-wrap:pretty}
article{border-block:1px solid var(--thin);background:linear-gradient(var(--paper),transparent)}
.arrival{min-height:clamp(176px,25cqi,230px);position:relative;isolation:isolate;display:flex;align-items:center;background:linear-gradient(111deg,var(--paper),var(--wash))}
.arrival:before{content:"";position:absolute;inset:0;background:var(--shore) left 87%/100% auto no-repeat;opacity:.18;z-index:-1}
[data-theme=night] .arrival:before{mix-blend-mode:luminosity;opacity:.11}
#zoom{position:absolute;inset:0 0 0 auto;width:63%;cursor:zoom-in;color:var(--ink);overflow:hidden}
.painting{display:block;background:center/cover no-repeat}
#zoom .painting{position:absolute;inset:0;mask-image:linear-gradient(90deg,transparent,#0004 12%,black 38%)}
.painting[data-animal=fox]{background-image:var(--art-fox);background-position:72% 35%}
.painting[data-animal=crow]{background-image:var(--art-crow);background-position:66% 31%}
.painting[data-animal=tiger]{background-image:var(--art-tiger);background-position:65% 27%}
[data-theme=night] #zoom .painting{filter:brightness(.8) saturate(.88)}
#zoom .ic,.close{position:absolute;top:12px;right:14px;padding:6px;background:var(--glow);box-shadow:0 1px 7px var(--shadow);border-radius:50%;width:33px;height:33px}
#zoom:hover .ic{color:var(--red);background:var(--paper)}
.painting[data-animal=marten]{background:linear-gradient(90deg,var(--paper),transparent),var(--snow) center/cover}
[data-theme=night] .painting[data-animal=marten]{background:linear-gradient(#1d283e96,#1d283e96),var(--snow) center/cover}
.moon{position:absolute;left:63%;top:50%;transform:translate(-50%,-50%);border-radius:50%;height:82%;aspect-ratio:1;
  background:radial-gradient(circle at 55% 38%,#fff9e9 0 36%,#dec79599 36.5%,transparent 37%),linear-gradient(#ffffffc9,#f5f8ff77);
  box-shadow:0 0 0 1px #b3935d,0 0 0 6px #f6f7fb64,0 0 0 7px #ae8a5399}
.moon i{position:absolute;inset:0;border-radius:50%;background:var(--art-companion) 100% 0/200% 200% no-repeat;mask-image:linear-gradient(transparent,#000 5% 78%,transparent)}
.caption{padding:16px 0 12px var(--pad);position:relative;width:52%;text-shadow:0 1px 5px var(--paper),0 0 12px var(--paper);pointer-events:none}
.caption button{pointer-events:auto}
h2,.facts,.status,.talents,footer,.moves,.versus h3,#composer>div{display:flex;align-items:center}
h2{gap:10px;font:30px/1.25 var(--kai);flex-wrap:wrap}
#name{font:clamp(40px,5.8cqi,54px)/1.2 var(--flow);gap:12px}
#name .seal{background:#a33428;color:#fff6df;border-color:#963123;outline:1px solid #e7c889;outline-offset:-3px;text-shadow:none;font-size:15px;padding:6px 5px 4px}
.element{display:inline-grid;place-items:center;width:1.35em;height:1.35em;border:1px solid;border-radius:50%;font:17px/1 var(--kai);color:var(--gold)}
.element[data-element=木]{color:var(--jade)}
.element[data-element=火]{color:var(--red)}
.element[data-element=水]{color:var(--blue)}
[data-quality]{font:16px/1.35 var(--kai);border:1px solid var(--thin);padding:0 4px;color:var(--soft);background:var(--surface)}
[data-quality=黄]{color:var(--gold)}
[data-quality=玄]{color:var(--blue)}
[data-quality=地]{color:var(--red)}
.facts{color:var(--gold);font-size:clamp(17px,2.4cqi,21px);margin:9px 0 6px;flex-wrap:wrap}
.facts span+span:before{display:inline-block;content:"";height:.78em;border-left:1px solid var(--thin);margin:0 .65em}
.talents{gap:1.2em;font-size:clamp(16px,2.2cqi,19px);flex-wrap:wrap}
.talents b,dd b{color:var(--jade);font-family:var(--number)}
.status{gap:1.6em;color:var(--soft);font-size:17px;margin-top:3px}
#fold{gap:6px;color:var(--red)}
#fold .ic:last-child{width:.86em}
#fold[aria-expanded=true] .ic:last-child{transform:rotate(180deg)}
#fold:hover{text-decoration:underline;text-underline-offset:4px}
#scene[data-source=raw] .arrival{min-height:0}
#scene[data-source=raw] .caption{width:100%;padding-block:16px;display:flex;align-items:center;gap:1.4em;flex-wrap:wrap}
#scene[data-source=raw] .status{margin:0}
.observation{padding:13px var(--pad);font:17px/1.65 var(--fang);border-top:1px solid var(--rule)}
#book,footer{margin-inline:var(--pad)}
.rings,.graphs{display:grid;grid-template-columns:repeat(4,1fr);padding:12px 0;border-top:1px solid var(--rule)}
.meterRing{display:flex;align-items:center;gap:9px;justify-content:center;--tone:var(--red);line-height:1.35}
[data-ink=灵气]{--tone:var(--blue)}
[data-ink=修为]{--tone:var(--gold)}
[data-ink=寿元]{--tone:var(--jade)}
.dial{position:relative;width:39px;flex:none;color:var(--tone)}
.dial svg:first-child{display:block;width:100%;stroke:var(--rule);stroke-width:4;fill:none}
.dial circle+circle{stroke:currentColor;stroke-linecap:round}
.dial .ic{position:absolute;inset:24%;width:52%;height:52%}
.meterRing small{color:var(--tone);margin-left:.5em;font:15px var(--kai)}
.value{display:block;color:var(--soft);font:15px/1.35 var(--number)}
[data-ink=修为] .value{font-family:var(--kai)}
.graphs{grid-template-columns:repeat(3,1fr);padding:10px 0}
[data-chart="0"]{--tone:var(--blue)}
[data-chart="1"]{--tone:var(--red)}
[data-chart="2"]{--tone:var(--jade)}
.graph{flex-direction:column;gap:1px}
.graph+.graph,.moves button+button{border-left:1px solid var(--thin)}
.graph b{color:var(--tone);letter-spacing:.07em}
.graph:hover,.moves button:hover,#compare:hover{background:linear-gradient(90deg,transparent,var(--tint),transparent)}
.radar{width:min(100%,198px);fill:var(--tone);overflow:visible}
.mesh{fill:none;stroke:var(--thin)}
.actual{stroke:var(--tone);fill:color-mix(in srgb,var(--tone) 20%,transparent);stroke-width:1.8}
.radar text{font:15px var(--kai);fill:var(--ink)}
.radar tspan{font:15px var(--number);fill:var(--tone)}
.moves,footer{border-top:1px solid var(--rule);padding:9px 0}
.moves>b{color:var(--gold);margin-right:1.4em}
.moves button{flex:1;justify-content:flex-start;text-align:left;padding:0 1em;gap:.6em}
.moves small{display:block}
.hit{margin-left:auto}
.hit b{color:var(--red)}
.moves:has(button+button) .hit{font-size:14px}
.moves:has(button+button) .hit b{display:block}
.moves .ic,#compare .ic:last-child{width:.9em;color:var(--gold)}
footer{gap:1.2em;padding-block:12px}
#compare{gap:1.1em}
#compare .ic:first-child{color:var(--gold)}
#compare b{color:var(--jade);font:20px var(--number)}
#compare span:nth-child(3) b{color:var(--red)}
#compare .delta{color:var(--jade);font-size:.95em}
#compare .delta[data-below=true]{color:var(--red)}
.me{margin-right:auto;color:var(--soft)}
.primary{margin-left:auto;padding:0 1.6em;background:linear-gradient(170deg,#b34332,#932b26);color:#fff7e7;border:1px solid #932b26;border-radius:3px;box-shadow:inset 0 0 0 2px #b44935,inset 0 0 0 3px #ffd89494}
.me~.primary{margin-left:0}
.primary:is(:hover,:active):not(:disabled){color:white;filter:brightness(1.1)}
.primary:focus-visible{outline-offset:2px}

#trial,#composer{margin:14px 6px 0;padding:4px 14px;font-size:16px;color:var(--soft);background:color-mix(in srgb,var(--paper) 86%,transparent);border-radius:8px}
#trial nav{display:flex;gap:1.5em}
#trial button[aria-pressed=true]{color:var(--red);box-shadow:inset 0 -1px}
#trial summary{list-style-position:inside;cursor:pointer;line-height:42px;color:var(--gold);width:max-content}
#trial details{margin-top:-42px}
#trial summary{margin-left:auto}
#trial summary:hover{color:var(--red)}
#trial p{padding:5px 0;text-wrap:pretty}
#composer>div{gap:8px}
#composer label{color:var(--ink)}
#undo{margin-left:auto;color:var(--red)}
#draft{color:var(--ink);background:none;width:100%;resize:vertical;border:none;border-top:1px solid var(--rule);font:17px/1.5 var(--kai);padding:7px 0}
summary:focus-visible,textarea:focus-visible{outline:2px solid var(--blue)}
html:has(dialog[open]){overflow:hidden}
dialog{width:min(470px,calc(100% - 24px));max-width:none;max-height:90dvh;overflow:auto;overscroll-behavior:contain;color:var(--ink);background:var(--paper);
  border:1px solid var(--surface);border-radius:13px;box-shadow:0 23px 70px var(--shadow);outline:1px solid var(--thin);outline-offset:-6px;padding:0}
dialog::backdrop{background:#10182885;backdrop-filter:blur(4px)}
#content{padding:28px}
.close{z-index:2;min-height:36px;width:36px}
dialog h2{font-size:26px;padding-right:24px;gap:9px}
dialog h2 .ic{color:var(--gold)}
dialog p{font:18px/1.7 var(--kai);text-wrap:pretty;margin-top:14px}
dialog small{display:block;line-height:1.6}
dialog dl{padding-block:10px;border-block:1px solid var(--thin);margin:12px 0}
dl div{display:flex;gap:1em;justify-content:space-between;align-items:baseline;padding:3px 0}
dt{color:var(--soft)}
dd{text-align:right}
.versus{display:grid;grid-template-columns:1fr 1fr;margin-top:18px;gap:7%;font-size:16px}
.versus h3{gap:6px;height:32px}
.versus dd{font-family:var(--number)}
.versus strong{color:var(--jade);font-size:18px}
.versus section+section strong{color:var(--red)}
.magnified dd{flex:1;display:flex;align-items:center;justify-content:space-between}
.magnified i{background:linear-gradient(to right,var(--tone) var(--amount),var(--rule) var(--amount));width:74%;height:4px}
.magnified b{color:var(--tone)}
.artView{width:min(880px,calc(100% - 24px))}
.artView #content{padding:0 0 20px}
.artView .painting{width:100%;aspect-ratio:3/2;background-size:contain;position:relative}
.artView .painting[data-animal=marten]{background-size:cover}
.artView .moon{left:50%}
.artView h2,.artView p{margin:14px 6% 0}
@media(prefers-reduced-motion:no-preference){
  #zoom .painting{animation:arrive .68s ease-out}
  #book,dialog[open]{animation:openBook .18s ease-out}
  @keyframes arrive{from{opacity:.25;transform:translateX(12px)}}
  @keyframes openBook{from{opacity:.4;transform:translateY(-4px)}}
}
@container (max-width:820px){
  #cases button{padding-inline:.4em;gap:5px}
  #cases .rm-item-art{width:23px;height:23px}
}
@container (max-width:704px){
  #cases .rm-item-art{display:none}
  .mast{gap:2px}
}
@container (max-width:540px){
  .mast{flex-wrap:wrap;padding:4px 6px 5px}
  .mast nav{order:3;flex-basis:100%;justify-content:space-between;gap:0;font-size:15px}
  #cases .rm-item-art{display:block}
  #cases button{padding:0 .32em}
  #cases button:before{display:none}
  .mast h1{font-size:25px}
  #trial,#composer{margin:10px 0 0;padding:4px 9px;font-size:15px}
  #trial nav{gap:.8em}
  #content{padding:22px 18px}
  dialog h2{font-size:22px}
  .versus{gap:5%;font-size:15px}
  .versus dl div{gap:3px}
  .versus strong{font-size:16px}
}
@container(max-width:700px){
  .moves:has(button+button) .hit{display:none}
  .story{padding-block:14px;line-height:1.55}
  .caption{padding-block:12px 5px}
  .rings{padding-block:9px}
  .meterRing{gap:5px;font-size:16px}
  .meterRing small,.value{font-size:14px}
  .dial{width:32px}
  .graphs{padding-block:7px}
  .moves button{padding:0 .45em}
  .moves>b{margin-right:.5em}
  .moves,footer{font-size:17px}
  #compare{gap:.65em}
}
@container(max-width:540px){
  .story{padding-block:13px;font-size:16px}
  .arrival{min-height:165px}
  .caption{width:59%}
  #zoom{width:60%}
  #zoom .painting{mask-image:linear-gradient(90deg,transparent,#0002 13%,black 42%);background-position-x:71%}
  #zoom .ic{width:28px;height:28px;top:8px;right:8px}
  #zoom .moon{height:auto;width:69%;left:60%}
  #name{font-size:34px;gap:6px}
  #name .seal{font-size:12px;padding:4px 3px 2px}
  .element{font-size:14px}
  [data-quality]{font-size:14px;padding-inline:2px}
  .facts{margin-block:8px 5px;font-size:16px}
  .facts span+span:before{margin-inline:.4em}
  .talents{font-size:15px;gap:.7em}
  .status{gap:1em;font-size:15px}
  #fold{gap:4px}
  #scene[data-source=raw] .caption{gap:4px 1.2em}
  .rings{grid-template-columns:repeat(2,1fr);gap:5px 0}
  .meterRing{justify-content:flex-start;gap:7px;padding-left:5%}
  .graphs{margin-inline:-2cqi}
  .graph{gap:5px;font-size:16px}
  .graph b{letter-spacing:0;word-spacing:-.28em}
  .radar text{font-size:19px}
  .radar tspan{font:18px var(--kai)}
  .radar text:first-of-type{transform:translateY(-4px)}
  .radar text:nth-of-type(3),.radar text:nth-of-type(4){transform:translateY(4px)}
  .moves{font-size:16px;padding-block:7px}
  .moves button{gap:5px;padding-inline:6px}
  .moves small{font-size:13px}
  .hit b{display:block}
  .moves .rm-item-art{width:32px;height:32px}
  .moves:has(button+button)>b,.moves:has(button+button) .ic{display:none}
  footer{gap:.7em;padding-block:8px;font-size:16px}
  #compare{gap:6px}
  #compare b{font-size:17px}
  #compare .delta{display:none}
  .primary{padding:0 1.22em}
}
@container(max-width:360px){
  #name{font-size:29px;gap:5px}
  .caption .facts,.talents,.status{font-size:14px}
  .talents{gap:.4em}
  .graph{font-size:14px}
  .meterRing{padding:0;font-size:14px;gap:4px}
  .meterRing small,.value{font-size:13px}
  .dial{width:26px}
  .radar text{font-size:21px}
  .radar tspan{font-size:20px}
  .radar text:first-of-type{transform:translateY(-7px)}
  .radar text:nth-of-type(3),.radar text:nth-of-type(4){transform:translateY(8px)}
  .moves button{font-size:15px;padding-inline:3px}
  .moves small{font-size:12px}
  .moves:has(button+button) .type{display:none}
  #compare{font-size:14px;gap:4px}
  #compare .ic:first-child{display:none}
}
@container (max-width:364px){
  #cases button{font-size:14px;gap:3px}
  #cases .rm-item-art{width:20px;height:20px}
  #trial{font-size:14px}
  #trial nav{gap:.55em}
  .versus small{font-size:13px}
  .versus strong{font-size:15px}
  dialog h2{font-size:20px;gap:6px}
  dialog h2 .rm-item-art{width:36px;height:36px}
}
@media(max-height:680px) and (min-width:560px){
  body{padding-top:max(3px,env(safe-area-inset-top))}
  .mast{min-height:47px}
  .story{font-size:16px;padding-block:12px;line-height:1.45}
  .arrival{min-height:160px}
  .caption{padding-block:10px 3px}
  .rings{padding-block:7px}
  .graphs{padding-block:6px}
  .radar{max-width:164px}
  .moves,footer{padding-block:7px}
}`

export const sightHTML=String.raw`<article id="scene" aria-labelledby="name"></article><dialog id="details" aria-labelledby="title">
    <button class="close" aria-label="关闭" autofocus>
      <svg viewBox="0 0 32 32" class="ic" aria-hidden="true"><path d="M7 7l18 18M25 7 7 25"/></svg>
    </button>
    <div id="content"></div>
  </dialog>`

// 正文只使用本楼已披露的回执。独立群体试阅入口另见初遇.js。
export function drawSighting(root,entry,key,intend){
const $=id=>root.querySelector('#'+id)
let open=true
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
$('scene').dataset.source=entry.record?'known':'seen'
$('scene').innerHTML=encounter(entry,entry.record?'辨识':'初遇')
$('scene').onclick=e=>{
    const el=e.target.closest('button')
    if(!el)return
    if(el.id==='zoom')artDetail(entry)
    if(el.id==='compare')comparison(entry)
    if(el.id==='fold'){
      open=!open
      $('book').hidden=!open
      el.setAttribute('aria-expanded',open)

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
}

export const FightCSS=String.raw`/* 以纸页承接正文，断桥、对阵与结算属于同一幅横卷。 */
.paper{scrollbar-gutter:stable;--jade:#176553;--sheet:#fbf8ef;--shade:#efe7d5;--inset:#c6974c;--highlight:#fffaf1;--metal:#946126}
[data-theme=night]{--jade:#7edac9;--sheet:#202d40;--shade:#2a3b52;--inset:#dcb475;--highlight:#25364c;--metal:#ecc589}
.atlas{position:absolute;overflow:hidden}
.icon{width:1.22em;height:1.22em;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;flex:none;pointer-events:none}
main{max-width:1040px;margin-top:clamp(12px,2.7vh,30px)}
.mast{padding-block:14px 12px}
.mast h1{font-size:32px}
.prefs button,#views button,#watch,#transport button,#brief,.where,.titlebar,#views,.playback,#transport,.textHead,#summary,.textHead label{display:flex;align-items:center;gap:9px}
#cases{margin-bottom:14px;gap:clamp(2px,1.2vw,18px)}
#cases button{white-space:nowrap;padding:6px .58em}
#cases button[aria-pressed=true]{background:linear-gradient(0deg,var(--hover),transparent)}
.prose{font:19px/1.95 var(--song);text-indent:2em;padding:20px 5%;text-wrap:pretty}
aside{display:flex;align-items:baseline;gap:.9em;margin:20px auto 0;width:94%;font:15px/1.8 var(--kai);color:var(--soft)}
aside>span{flex:none;color:var(--metal);border-inline-end:1px solid var(--line);padding-right:.9em}
#scroll{
  --fiber:url('data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="144" height="144"%3E%3Cfilter id="n"%3E%3CfeTurbulence baseFrequency=".48 .75" numOctaves="3" stitchTiles="stitch"/%3E%3C/filter%3E%3Cpath filter="url(%23n)" opacity=".05" d="M0 0h144v144H0z"/%3E%3C/svg%3E');
  --pad:clamp(14px,3.3cqw,36px);font-variant-numeric:tabular-nums;
  --page-bg:var(--day-sheet,var(--sheet));--page-edge:var(--day-mist,var(--shade));
  background:var(--fiber),linear-gradient(100deg,var(--page-edge),transparent 26% 74%,var(--page-edge)),var(--page-bg);
  border-block:1px solid var(--line);box-shadow:inset 0 3px var(--page-bg),inset 0 4px var(--line),inset 0 -3px var(--page-bg),inset 0 -4px var(--line);overflow-wrap:anywhere
}
#scroll button{justify-content:center;min-height:44px}
#scroll button:focus-visible{outline-offset:-3px}
.titlebar{justify-content:space-between;padding:5px var(--pad) 0;min-height:62px;gap:6px 10px}
.where{gap:13px}
.where i{flex:none;writing-mode:vertical-rl;font:15px/1.2 var(--kai);letter-spacing:1px;padding:4px 3px;color:#fff7e7;background:#ac3622;box-shadow:inset 0 0 0 2px #ac3622,inset 0 0 0 3px #edd2a0;transform:rotate(-4deg);border-radius:2px}
.where h2{font:clamp(22px,2.8cqw,30px)/1.25 var(--flow);letter-spacing:.05em}
#views{gap:clamp(3px,1.8cqw,18px);align-self:stretch}
#views button{font-size:18px;position:relative;height:100%;min-height:55px;gap:7px;padding-inline:10px}
#views .icon{color:var(--metal);width:20px}
#views button[aria-pressed=true]{background:linear-gradient(0deg,var(--hover),transparent);color:var(--seal)}
#views button[aria-pressed=true] .icon{color:var(--seal)}
#views button[aria-pressed=true]::after{
  content:"";position:absolute;inset:auto 0 -2px;height:7px;z-index:5;
  background:linear-gradient(90deg,transparent,currentColor 23% 77%,transparent) center/100% 2px no-repeat,
    linear-gradient(45deg,transparent 24%,currentColor 26% 74%,transparent 76%) center /7px 7px no-repeat;
  clip-path:polygon(0 35%,46% 35%,50% 0,54% 35%,100% 35%,100% 65%,54% 65%,50% 100%,46% 65%,0 65%)
}
/* 对阵、招式和播放控制共用一幅雪谷。画布只在交手人物所在的区域收发招式。 */
#visual{
  position:relative;isolation:isolate;overflow:hidden;background:#16293b;color:#fff8e9;
  --rim:#f3d398;--mute:#d4e1e9;--glass:#11233c66;--wire:#efce925e;--sky:clamp(142px,17.8cqw,192px);
  border-block:1px solid #be935e;box-shadow:inset 0 1px #fff8e799,inset 0 -3px #101f30
}
#visual button:focus-visible,#visual input:focus-visible{outline-color:#ffde94}
#visual button:hover:not(:disabled){color:#ffe3a7;background-color:#fff1cd12}
#visual button[aria-pressed=true]{color:#ffdfa0}
.land,.air,#fx,#impact{position:absolute;inset:0;pointer-events:none}
.land{z-index:-3;background:var(--art-battle) center 31% / cover no-repeat}
[data-theme=night] .land{filter:brightness(.55) saturate(.85) hue-rotate(6deg)}
.air{z-index:-1;background:
  linear-gradient(180deg,#2434480a,#0c1c3126 calc(var(--sky) * .46),#102137bb var(--sky),#102237e0 calc(var(--sky) + 120px),#0e1d30ec),
  linear-gradient(90deg,#16536455,transparent 40% 60%,#7b402833)}
[data-theme=night] .air{background:linear-gradient(180deg,#182e4436,#0b172aae var(--sky),#081527ed)}
#visual:has([data-shape=trio]){--sky:clamp(165px,20cqw,205px)}
#visual:has(.frozen) .air::before,#visual:has(.frozen) .air::after{animation-play-state:paused}
.air::before,.air::after{
  content:"";position:absolute;inset:0;opacity:.72;
  background:radial-gradient(circle at 12% 18%,white 1px,transparent 2px),radial-gradient(circle at 52% 65%,#ead1a5 1.4px,transparent 2.6px),radial-gradient(circle at 89% 36%,white 1.2px,transparent 2px);
  background-size:205px 137px;animation:snow 15s linear infinite
}
.air::after{background-size:317px 221px;animation:snowClose 9s linear infinite;opacity:.83;filter:blur(.7px)}
@keyframes snow{to{background-position:-205px 274px}}
@keyframes snowClose{to{background-position:-317px 221px}}
#stage{--size:clamp(102px,13.5cqw,140px);--rate:1;position:relative}
#teams{display:flex;justify-content:space-between;flex-wrap:wrap;padding:clamp(23px,3.4cqw,35px) var(--pad) 13px}
.camp{position:relative;min-width:0}
#teams>.camp{width:36%;display:flex;flex-direction:column;align-items:stretch;text-align:center}
.fighter{position:relative;min-width:0}
[data-side="0"]{--team:#84efee;--tone:#157579;--barStart:#297c95;--barEnd:#93faf0}
[data-side="1"]{--team:#ffd6a7;--tone:#a64428;--barStart:#b34628;--barEnd:#ffb764}
[data-side="2"]{--team:#ffdda4;--tone:#995c23;--barStart:#ad721a;--barEnd:#ffdf75}
[data-side="3"]{--team:#e9caff;--tone:#775a9b;--barStart:#66419c;--barEnd:#d7affb}
.readout{min-width:0}
.portrait{display:block;position:relative;width:var(--size);aspect-ratio:1;margin-inline:auto;flex:none}
.mat{position:absolute;inset:0;overflow:hidden;border-radius:50%;background:#d2d8d7}
.mat img{display:block;position:absolute;width:100%;height:100%;object-fit:cover;max-width:none;pointer-events:none}
.mat.woman,.mat.man{background-color:#e4e0d5;background-size:144% auto;background-position:center 7%;background-repeat:no-repeat}
.mat.woman{background-image:var(--art-woman)}
.mat.man{background-image:var(--art-silhouette)}
/* 头像裁口固定，周边的金线和阵营纹样不要求原图透明。 */
#teams>.camp .fighter .portrait{
  border-radius:50%;border:2px solid #f7dea0;box-shadow:0 0 0 2px #594129,0 0 0 4px var(--team),0 0 0 5px #755129,0 5px 18px #17253785,0 0 28px 6px var(--team)
}
#teams>.camp .fighter .mat{box-shadow:inset 0 0 6px #41251a}
#teams>.camp .fighter .portrait::before,#teams>.camp .fighter .portrait::after{
  content:"";position:absolute;inset:-13px;border-radius:50%;pointer-events:none
}
#teams>.camp .fighter .portrait::before{
  background:repeating-conic-gradient(#fce4b9 0deg 1deg,transparent 1.3deg 7.5deg);
  mask:radial-gradient(closest-side,transparent 92%,#000 93%);border:1px solid #f2d396bb;animation:revolve 52s linear infinite
}
#teams>.camp .fighter .portrait::after{clip-path:none;border-radius:0;
  background:linear-gradient(135deg,#a27535,#fff0b6,#bd8a46);mask:radial-gradient(closest-side,#000 90%,transparent) center top/10px 10px no-repeat,radial-gradient(closest-side,#000 90%,transparent) center bottom/10px 10px no-repeat,radial-gradient(closest-side,#000 90%,transparent) left center/10px 10px no-repeat,radial-gradient(closest-side,#000 90%,transparent) right center/10px 10px no-repeat}
#teams>.camp .fighter.casting .portrait{box-shadow:0 0 0 2px #7c4e20,0 0 0 5px #ffe5a2,0 0 37px 12px #ffc362cc}
#teams>.camp .fighter.aimed .mat::after{content:"";position:absolute;inset:0;box-shadow:inset 0 0 14px #fff9cc;border-radius:50%}
#teams>.camp .fighter>.readout{padding-top:19px;position:relative;text-shadow:0 1px 3px #142636,0 0 9px #14253c,0 1px 7px #121d2d}
.name,.counts{display:flex;align-items:center;justify-content:center;gap:9px;line-height:1.25}
.name strong{font:clamp(25px,3.45cqw,38px)/1.25 var(--flow);letter-spacing:.04em;white-space:nowrap}
.name .state{font-size:16px;line-height:1.32;text-wrap:balance;color:#fff6e3}
.name .team{
  font:15px/1.4 var(--kai);color:var(--team);white-space:nowrap;
  background:#10233087;padding:1px 5px;border:1px solid currentColor;border-radius:2px
}
.bar{position:relative;height:9px;margin:6px 0 8px;border:1px solid #ddc091;background:#172230d9;box-shadow:0 0 0 1px #25324982,inset 0 0 2px #111}
.bar::after,.bar::before{content:"";position:absolute;width:7px;height:7px;top:50%;transform:translate(-50%,-50%) rotate(45deg);left:0;background:#f4d8a0;box-shadow:inset 0 0 0 1px #94693b;z-index:1}
.bar::after{left:100%}
.bar i{position:absolute;inset:0 auto 0 0;width:var(--hp);transition:width calc(.28s / var(--rate)) ease-out}
.bar .trail{background:#fff0cc;transition:width calc(.55s / var(--rate)) calc(.2s / var(--rate)) ease-in}
.bar .hp{background:linear-gradient(to bottom,#fff7,transparent 55%),linear-gradient(90deg,var(--barStart),var(--barEnd))}
.bar .hp::after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 29px,#1d304e38 29px 30px)}
.low .bar{box-shadow:0 0 9px #ff714d99}
.fallen .portrait{filter:grayscale(.8) contrast(.94)}
.fallen .bar .hp{background:#b5bbc1}
.counts{font-size:16px;gap:6px}
.counts b{font:600 19px/1.05 var(--kai)}
.counts .pool{font-size:15px;color:var(--team)}
#teams>.camp .name{flex-wrap:wrap;gap:2px 9px}
#teams>.camp .fighter .state{max-width:100%}
#teams>.camp .fighter .name .team{font:15px/1.4 var(--kai);color:var(--team);border:1px solid currentColor;padding:1px 5px;background:#1023356b}
#teams>.camp .fighter .name strong{font:clamp(25px,3.3cqw,35px)/1.18 var(--flow);letter-spacing:.045em}
#teams>.camp .fighter .bar{margin-top:8px}
#teams>.camp .fighter .counts{height:22px}
#crest,#outcome{position:absolute;left:50%;transform:translateX(-50%);pointer-events:none}
#crest{width:clamp(76px,10.7cqw,115px);aspect-ratio:1;top:clamp(30px,4cqw,41px);filter:drop-shadow(0 1px 5px #fff6e5b3);background:var(--art-crossing) right center/200% 100% no-repeat}
#crest::after{content:"";position:absolute;left:50%;top:45%;width:65%;height:65%;background:radial-gradient(closest-side,#fffad7,#ffbd4f66 26%,transparent 74%);transform:translate(-50%,-50%);animation:flare 3.6s ease-in-out infinite}
@keyframes flare{0%,70%,100%{opacity:.22}85%{opacity:1}}
#crest i{position:absolute;inset:-10%;border-radius:50%;border:1px solid #bf8d43ab;border-inline-color:transparent;animation:revolve 16s linear infinite}
#crest i+i{inset:-5%;border:1px dashed #946d3b88;animation-direction:reverse;animation-duration:34s}
@keyframes revolve{to{transform:rotate(360deg)}}
#outcome{
  top:calc(var(--size) + clamp(26px,3.5cqw,38px));width:29%;display:grid;justify-items:center;gap:2px;z-index:1;
  color:#fff4d8;text-shadow:0 2px 3px #142436,0 1px 10px #142436,0 1px 16px #142436;text-align:center
}
#outcome strong{font:clamp(22px,3.35cqw,37px)/1.25 var(--flow);letter-spacing:.05em}
#duration{font-size:17px;line-height:1.5;display:flex;align-items:center;gap:9px}
#duration::after,#duration::before{content:"";width:13px;height:1px;background:var(--rim)}
[data-mode=replay] #crest{opacity:.68}
[data-mode=replay] #result{font-size:clamp(21px,2.85cqw,30px)}
#stage:not([data-shape=duel]) #crest{display:none}
#stage:not([data-shape=duel]) #outcome{
  position:relative;left:auto;top:auto;transform:none;display:flex;align-items:center;justify-content:center;gap:1.4em;width:100%;min-height:42px;
  background:linear-gradient(90deg,#11233a33,#0c192ede,#11233a33);border-bottom:1px solid var(--wire)
}
#stage:not([data-shape=duel]) #result{font-size:23px;color:var(--rim)}
#stage:not([data-shape=duel]) #duration{font-size:16px}
#stage[data-shape=trio]{--size:clamp(86px,11cqw,115px)}
[data-shape=trio] #teams>.camp{width:30%}
[data-shape=trio] #teams>.camp .fighter .name strong{font-size:clamp(20px,3cqw,30px)}
[data-shape=trio] #teams>.camp .fighter .state{width:100%;min-height:20px;font-size:15px}
[data-shape=trio] #teams>.camp .fighter .state[hidden]{display:block!important}
/* 灵兽、傀儡和单人阵属于所在人物。多人共持时，阵纹连向维持者所在栏。 */
.companion{
  position:relative;display:flex;align-items:center;min-width:0;gap:11px;margin-top:14px;padding:6px 11px;
  background:linear-gradient(90deg,transparent,color-mix(in srgb,var(--tone) 29%,#10223980) 15% 85%,transparent);
  border-block:1px solid color-mix(in srgb,var(--team) 38%,transparent)
}
.camp>.companion::before,.shared::before{
  content:"";position:absolute;top:-14px;left:50%;width:7px;height:17px;transform:translateX(-50%);
  background:linear-gradient(45deg,transparent 24%,var(--rim) 25% 75%,transparent 76%) center 11px/7px 7px no-repeat,
    linear-gradient(var(--rim),var(--rim)) center top/1px 12px no-repeat;clip-path:polygon(24% 0,76% 0,76% 71%,100% 83%,50% 100%,0 83%,24% 71%)
}
.companion .portrait{width:41px;margin:0;display:grid;place-items:center;filter:drop-shadow(0 2px 3px #081628ad)}
.companion .portrait img{width:100%;height:auto;display:block}
.companion .readout{flex:1;min-width:0;display:flex;align-items:center;justify-content:space-between;gap:3px 6px;flex-wrap:wrap}
.companion .name{gap:6px;flex-wrap:wrap}
.companion .name strong{font-size:21px}
.companion .name .team{background:none;padding:0;border:none;color:var(--team);font-size:14px}
.companion .name .state{font-size:14px;color:var(--rim)}
.companion .counts{font-size:15px;gap:4px}
.companion .counts b{font-size:16px;font-weight:400}
.companion .counts .pool{font-size:14px}
.companion .bar{width:100%;height:5px;order:2;box-shadow:none;margin:2px 0;border:none;background:#fff2d82e}
.companion .bar::after,.companion .bar::before{width:5px;height:5px}
.companion.casting,.companion.aimed{border-color:var(--rim);background-color:#edbf6026}
.companion.casting .portrait{filter:drop-shadow(0 0 5px #ffe298)}
.companion.formation{--team:#ffe3a1;--barStart:#b37b29;--barEnd:#ffedac}
.shared{display:flex;align-items:center;justify-content:center;position:relative;gap:1em;width:100%;margin-top:20px;border-block:1px solid var(--wire);background:linear-gradient(90deg,transparent,#ecb75022,transparent)}
.shared .companion{margin:0;border:none;background:none}
.shared .companion .readout{display:grid;grid-template-columns:auto auto;gap:3px 15px}
.shared .companion .bar{grid-column:1/-1}
.holders{color:var(--rim);font-size:16px}
.camp.maintaining::after{content:"";flex:1;align-self:center;width:1px;background:linear-gradient(transparent,var(--wire));margin-bottom:-9px}
.shared.linked{--left:0%;--right:0%;width:calc(100% - var(--left) - var(--right));margin-inline:var(--left) var(--right)}
.shared.linked::before{inset:auto var(--join) 100%;width:auto;height:12px;transform:none;border:1px solid var(--wire);border-top:0;clip-path:none;background:none}
#summary{justify-content:space-between;gap:7px 18px;padding:8px var(--pad) 11px;border-top:1px solid var(--wire)}
#brief{color:var(--mute);gap:3px 0;flex-wrap:wrap;font-size:16px}
#brief span+span::before{content:"";display:inline-block;vertical-align:middle;width:4px;height:4px;background:var(--rim);transform:rotate(45deg);margin:0 14px}
#watch{flex:none;color:#fff6df;background:linear-gradient(115deg,#8f2a1d,#b6422d 65%,#992a20);font:21px/1.3 var(--flow);padding-inline:23px;box-shadow:inset 0 0 0 3px #a03224,inset 0 0 0 4px #e2b986;letter-spacing:.06em;border-radius:3px 1px}
#watch .icon{width:16px}
#watch:hover:not(:disabled){color:white;filter:brightness(1.13)}
#watch:focus-visible{outline-color:white}
[data-shape=siege] #teams{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;height:auto;padding:14px var(--pad)}
.squad{position:relative;min-width:0;align-self:stretch;display:grid;color:var(--ink);grid-template-rows:max-content repeat(3,auto);background:color-mix(in srgb,var(--sheet) 92%,transparent);border:1px solid var(--line);box-shadow:0 1px 7px #10233344}
.squad h3{font-size:19px;color:#fff8e6;text-align:center;background:linear-gradient(90deg,#10162377,transparent,#10162377),var(--tone);padding:3px}
.squad h3::before,.squad h3::after{content:"";display:inline-block;width:21%;border-top:1px solid #f9e0b377;vertical-align:middle;margin-inline:16px}
.squad .fighter{display:flex;align-items:center;width:100%;min-height:var(--row-height,0);gap:12px;padding:7px 16px;transition:background-color .25s}
.squad .camp+.camp{border-top:1px solid var(--line)}
.squad .fighter>.portrait{width:42px;margin:0;background-color:var(--shade);overflow:hidden;border-radius:50%;border:1px solid var(--inset)}
.squad .fighter>.readout{position:static;color:var(--ink);text-align:left;text-shadow:none;flex:1;display:flex;flex-wrap:wrap;align-items:center;gap:0 9px;justify-content:space-between}
.squad .fighter :is(.name,.counts){flex-direction:row;justify-content:flex-start;gap:4px;flex-wrap:wrap}
.squad .name strong{font:600 17px/1.35 var(--kai);white-space:normal}
.squad .name .state{font-size:14px;color:var(--soft)}
.squad .fallen .name .state{color:var(--seal)}
.squad .fighter .bar{order:2;width:100%;height:6px;margin:5px 0 1px;transform:none;background:#4a5765}
.squad .counts b{font:16px/1.3 var(--kai)}
.squad .counts .pool{display:none}
.squad .counts .max{color:var(--soft);font-size:14px}
.squad .name .state{color:var(--soft)}
.squad .casting{background:color-mix(in srgb,var(--inset) 25%,transparent);box-shadow:inset 3px 0 var(--metal)}
.squad .aimed{background:#d341291c;box-shadow:inset 3px 0 var(--seal)}
/* 每一式与剑气命中帧同步。暂停时保留剑迹和数字。 */
#fx,#impact{width:100%;height:100%;z-index:5}
#impact{overflow:hidden}
.casting .name strong{color:#ffe5a1;text-shadow:0 0 12px #e3822e,0 1px 4px #2d1910}
.squad .casting .name strong{color:var(--metal);text-shadow:none}
.fighter.struck .portrait{animation:flash calc(.46s / var(--rate)) ease-out both}
@keyframes flash{0%{filter:brightness(1.8) drop-shadow(0 0 13px #ffca76)}100%{filter:brightness(1)}}
.float{
  position:absolute;transform:translate(-50%,-50%);font:clamp(25px,4.6cqw,48px)/1 var(--flow);letter-spacing:.02em;
  color:#fff5df;text-shadow:0 2px 4px #410a00,0 0 12px #901708,0 0 18px #b62918;white-space:nowrap;
  animation:rise calc(1.18s / var(--rate)) ease-out forwards
}
.float.crit{color:#ffe386}
[data-shape=siege] .float{font-size:clamp(18px,3cqw,31px);text-shadow:0 1px 3px #351309,0 0 8px #932400,0 1px 14px #892109}
.float.heal,.float.summon{color:#c0ffed;text-shadow:0 2px 3px #063841,0 0 13px #00685e}
.float.miss,.float.guard{color:#fffbeb;text-shadow:0 1px 2px #143045,0 0 10px #143045}
@keyframes rise{0%{transform:translate(-50%,-25%) scale(.75)}15%{transform:translate(-50%,-47%) scale(1.12)}29%{transform:translate(-50%,-50%)}65%{opacity:1}100%{transform:translate(-50%,-100%);opacity:0}}
.frozen *,.frozen *::before,.frozen *::after{animation-play-state:paused!important}
.still #scroll *,.still #scroll *::before,.still #scroll *::after{animation:none!important;transition:none!important}
/* 由同一片山色过渡到回放刻度，细看是画幅外唯一的附页。 */
#player{
  --seal:#f5c881;--sheet:#182935;--metal:#f5d298;--soft:var(--mute);--line:var(--wire);--jade:#87e3ca;
  position:relative;padding:0 var(--pad) 9px
}
#player::before{content:"";position:absolute;inset:0 0 auto;height:1px;background:linear-gradient(to right,transparent,var(--wire) 18%,var(--rim) 50%,var(--wire) 82%,transparent)}
#action{display:flex;justify-content:center;align-items:center;flex-wrap:wrap;gap:2px .65em;min-height:54px;line-height:1.35;padding-block:6px;text-align:center}
.technique{display:inline-flex;align-items:center;gap:5px;font:clamp(20px,2.6cqw,27px)/1.3 var(--flow);color:var(--metal)}
#action b{font-size:17px;white-space:nowrap}
.loss{color:#ffaf93}
.restore{color:var(--jade)}
#action .miss{color:var(--soft)}
#transport{gap:14px;padding-block:2px 5px}
.playback{gap:1px}
#transport button{padding:0;width:44px;flex:none}
#transport .icon{width:19px}
#transport button:disabled{opacity:.3}
#playing{border-radius:50%;background:linear-gradient(130deg,#b13c29,#902617);color:#fff0cd;box-shadow:inset 0 0 0 2px #642015,inset 0 0 0 3px #efce8b,0 0 0 1px #ecd4a4}
#playing:hover:not(:disabled){filter:brightness(1.18)}
#playing:focus-visible{outline-offset:1px!important}
#track{position:relative;flex:1;height:44px;display:flex;align-items:center}
#ticks{position:absolute;inset:0 7px;display:flex;align-items:center;justify-content:space-between}
#ticks::before{content:"";position:absolute;inset:calc(50% - 1px) 0 auto;height:3px;background:linear-gradient(90deg,var(--seal) var(--at),var(--line) var(--at))}
#ticks i{transform:rotate(45deg);width:7px;height:7px;border:1px solid var(--metal);background:var(--sheet)}
#cursor{width:100%;height:44px;position:absolute;inset:0;cursor:pointer;appearance:none;opacity:1;background:none;margin:0}
#cursor::-webkit-slider-thumb{appearance:none;width:15px;height:15px;transform:rotate(45deg);border:2px solid var(--sheet);background:var(--seal);box-shadow:0 0 0 1px var(--seal)}
#cursor::-moz-range-thumb{width:14px;height:14px;background:var(--seal);border:2px solid var(--sheet)}
.single :is(#cursor,#ticks i){visibility:hidden}
.dense #ticks i{width:4px;height:4px}
#clock,#speed{font-size:16px;color:var(--soft);white-space:nowrap}
#speed{display:flex;align-items:center;gap:3px;white-space:nowrap;font-size:16px}
#speed button{width:46px;color:var(--mute);position:relative}
#speed button[aria-pressed=true]{background:linear-gradient(180deg,transparent,#eeb86520);font-weight:700}
#speed button[aria-pressed=true]::after{content:"";position:absolute;inset:auto 1px 2px;height:2px;background:linear-gradient(90deg,transparent,var(--rim),transparent)}
#moves{position:relative;display:flex;flex:1;gap:3px;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none;padding:2px 0 5px}
#moves::-webkit-scrollbar{display:none}
#sequence{display:flex;align-items:stretch;gap:5px}
#sequence>button{flex:none;width:28px;display:flex;align-items:center;color:var(--metal);padding:0}
#sequence>button:disabled{visibility:hidden}
#sequence>button .icon{width:16px}
#moves .move{
  flex:1 0 auto;position:relative;display:grid;grid-template-columns:auto minmax(0,max-content);align-content:center;align-items:center;gap:0 7px;
  font-size:16px;line-height:1.3;text-align:left;min-width:100px;max-width:min(88%,176px);min-height:55px;padding:6px 12px;
  border-left:1px solid var(--wire);border-top:1px solid transparent;border-bottom:1px solid transparent
}
#moves .move:first-child{border-left-color:transparent}
.move :is(.icon,.rm-item-art){grid-row:1/span 2}
.move .icon{color:var(--metal);width:22px}
.move :is(span,b){grid-column:2}
.move b{font-size:14px;color:var(--soft);font-weight:400}
.move:is(.hit,.crit,.thunder) b{color:#ffb29c}
.move.heal b{color:var(--jade)}
.move b:empty{display:none}
#moves .move[aria-pressed=true]{background:linear-gradient(180deg,#fbe4a212,#edb96825);border-block-color:var(--wire)}
.move[aria-pressed=true]::after{content:"";position:absolute;bottom:0;left:0;height:2px;background:var(--rim);width:var(--fraction)}
.move[aria-pressed=true] :is(.icon,.rm-item-art){filter:drop-shadow(0 0 5px #ffd58c80)}
#trend{display:none}
.history #trend{display:block;position:absolute;inset:2px 7px auto;width:calc(100% - 14px);height:31px;fill:none;stroke-width:1.75;stroke-linejoin:round}
#trend polyline{stroke:var(--team)}
.history #ticks{top:28px}
.history #cursor{padding-top:28px}
.history #ticks i{width:5px;height:5px}
.actionRow{display:grid;align-items:center;grid-template-columns:5em 1fr 5em;border-bottom:1px solid var(--line)}
#action{grid-column:2}
#judge{display:flex;gap:5px;align-items:center;font-size:16px;justify-self:end;padding:0 4px;color:var(--rim)}
#judge:hover,#judge[aria-expanded=true]{color:var(--seal)}
#detail{padding:13px 4%;background:var(--field);border-bottom:1px solid var(--line)}
#rolls,.roll{display:flex;gap:12px;align-items:center;justify-content:center}
#rolls{margin-bottom:8px;font-size:19px;color:var(--ink)}
#rolls strong{font:22px/1 var(--flow);color:var(--seal)}
.die{display:grid;place-items:center;width:39px;height:41px;background:linear-gradient(45deg,#12425c88,transparent),#2d7879;color:#fff7e3;clip-path:polygon(50% 0,98% 24%,98% 76%,50% 100%,2% 76%,2% 24%)}
.roll:last-child .die{background:linear-gradient(45deg,#49291b88,transparent),#b56030}
#evidence{font:16px/1.7 var(--kai);white-space:pre-wrap;color:var(--soft)}
.textHead{display:flex;padding:6px var(--pad);border-block:1px solid var(--line);font-size:16px;flex-wrap:wrap}
.textHead select{font-size:16px;padding:7px;background:var(--field);border:0;border-bottom:1px solid var(--line)}
#lines{color:var(--soft)}
#toFrame{margin-left:auto;color:var(--seal)}
#raw{margin:0;max-height:min(54vh,490px);overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;padding:18px var(--pad);font:16px/1.92 var(--kai);background:var(--field);scrollbar-color:var(--line) transparent}
#raw:focus-visible{outline-offset:-3px}
@container (max-width:800px){
  #cases{gap:0}
  #cases button{padding:4px .45em}
  .prose{font-size:17px;padding:16px 5%}
  main{margin-top:12px}
}
@container (max-width:540px){
  body{padding-inline:max(8px,env(safe-area-inset-left)) max(8px,env(safe-area-inset-right))}
  .mast{padding-block:5px}
  .mast h1{font-size:24px}
  .mast h1 span{font-size:13px}
  .prefs button{padding:4px}
  .prefs button+button{padding-left:6px}
  .prefs button .icon{width:16px}
  #cases{gap:0 3px;margin-bottom:7px;justify-content:center}
  #cases button{padding:4px 6px;min-height:40px}
  aside{margin-top:12px}
}
/* 窄屏仍按人看随行。招式在横卷内平移，正文宽度保持不变。 */
#cases{gap:clamp(1px,.6vw,8px)}
@container(max-width:940px){
  .companion .readout{flex-direction:column;align-items:flex-start;gap:3px}
  .companion .name strong{font-size:20px}
  .companion .counts{font-size:14px}
  .companion .portrait{width:37px}
  .companion{gap:8px}
  #teams>.camp .fighter .state{width:100%;min-height:20px;font-size:15px}
  #teams>.camp .fighter .state[hidden]{display:block!important}
  .squad .fighter{padding:6px 10px}
  .squad .fighter>.portrait{width:35px}
  [data-shape=siege] #teams{gap:8px;padding:8px}
}
@container(max-width:760px){
  #teams>.camp{width:37%}
  #stage{--size:clamp(71px,15cqw,110px)}
  #outcome{width:28%}
  #outcome strong{font-size:clamp(17px,3.65cqw,24px)}
  #duration{font-size:14px;gap:4px}
  #duration::before,#duration::after{width:7px}
  .counts{font-size:14px;gap:3px;flex-wrap:wrap}
  .counts b{font-size:16px}
  #teams>.camp .fighter .name .team{font-size:13px}
  .companion .counts .pool{font-size:13px}
  .companion .name strong{font-size:18px}
  .companion .counts b{font-size:15px}
  .companion{padding-inline:5px}
  .shared{gap:5px}
  .holders{font-size:14px}
  #stage[data-shape=trio] .shared{flex-wrap:wrap;gap:0}
  #transport{gap:7px}
  #transport #speed button{width:43px}
  #action{font-size:16px}
  #sequence{gap:2px}
  #sequence>button{width:22px}
  #moves .move{min-width:88px;padding:3px 9px;font-size:15px}
}
@container(max-width:650px){
  .titlebar{flex-wrap:wrap;justify-content:center;padding-top:10px;gap:0 6px}
  .where{justify-content:center;gap:9px}
  .where i{writing-mode:horizontal-tb;font-size:14px;padding:4px}
  #views{min-height:46px}
  #views button{min-height:46px;font-size:16px}
  #brief{font-size:14px}
  #brief span+span::before{margin-inline:7px}
  #watch{font-size:18px;padding-inline:13px;gap:5px}
  .squad .fighter>.portrait{display:none}
  .squad h3{font-size:16px}
  .squad h3::before,.squad h3::after{margin-inline:7px}
  .squad .name strong{font-size:16px}
  .squad .fighter>.readout{display:grid;grid-template-columns:minmax(0,1fr)}
  .squad .fighter{align-items:flex-start}
  .squad .fighter .name{gap:1px 4px}
  .squad .fighter .counts{margin-top:2px}
  .actionRow{grid-template-columns:minmax(0,1fr) auto;gap:6px}
  #action{grid-column:1;font-size:16px}
  #sequence{gap:2px}
  #sequence>button{width:22px}
  #visual{--sky:115px}
  #stage{--size:clamp(76px,17cqw,104px)}
  #crest{width:clamp(47px,12.5cqw,74px);top:24px}
  #outcome{top:clamp(84px,18.5cqw,120px);width:32%}
  #stage[data-shape=trio]{--size:clamp(64px,14cqw,84px)}
  #visual:has([data-shape=trio]){--sky:145px}
  #teams>.camp .fighter .name .team{display:none}
  #teams>.camp .fighter .state{font-size:13px;min-height:35px}
  #stage[data-shape=trio] #teams>.camp .fighter .state{font-size:13px;min-height:35px}
  #teams>.camp .fighter .name{align-content:flex-start;gap:1px}
  #teams>.camp .fighter .bar{height:7px;margin:4px 0}
  .companion{padding-inline:2px;gap:4px}
  .companion .portrait{width:31px}
  .companion .counts{gap:2px}
  .companion .name{gap:2px 4px}
  [data-shape=trio] .fighter .pool{display:none}
  .companion .name .team,.companion .name .state{font-size:13px}
  .companion .counts .pool{display:none}
  #transport{display:grid;grid-template-columns:auto 1fr auto;gap:0 5px}
  #track{grid-column:1/-1;grid-row:1}
  #clock{text-align:center}
  #track:not(.history),#track:not(.history) #cursor{height:32px}
  #action{min-height:69px;gap:2px 7px}
}
@container(max-width:490px){
  #scroll{--pad:10px}
  #views{width:100%;justify-content:space-evenly}
  .titlebar{gap:4px}
  #stage{--size:clamp(62px,18.5cqw,92px)}
  #visual{--sky:96px}
  #visual:has([data-shape=trio]){--sky:139px}
  #teams{padding:20px var(--pad) 10px}
  #teams>.camp .fighter .portrait::before{inset:-10px}
  #teams>.camp .fighter .portrait::after{display:none}
  #teams>.camp .fighter>.readout{padding-top:14px}
  #outcome{top:clamp(69px,18cqw,86px);width:31%}
  #outcome strong,[data-mode=replay] #result{font-size:17px}
  #duration{font-size:13px;gap:3px}
  #duration::before,#duration::after{display:none}
  #crest{top:17px}
  #teams>.camp .fighter .name strong{font-size:22px}
  [data-shape=trio] #teams>.camp .fighter .name strong{font-size:19px}
  .fighter .counts .pool{display:none}
  #stage[data-shape=trio] #teams>.camp .fighter .state{min-height:52px}
  [data-shape=trio] #teams>.camp .fighter .counts{height:34px;line-height:1;font-size:13px;gap:1px}
  [data-shape=trio] .fighter .counts b{font-size:14px}
  [data-shape=siege] #teams{gap:5px;padding:5px}
  .squad .fighter{padding:5px 8px}
  .squad .name .state{font-size:13px}
  .squad .counts b,.squad .counts .max{font-size:clamp(13px,4cqw,14px)}
  .squad .fighter .counts{gap:2px}
  .camp .companion{display:block;padding:5px 0;margin-top:13px}
  .camp .companion .readout{align-items:center}
  .camp .companion .portrait{width:30px;margin:0 auto 4px}
  .camp .companion .name{min-height:23px;justify-content:center}
  .camp .companion .counts{min-height:18px}
  .companion .counts{font-size:13px}
  .companion .counts b{font-size:14px}
  [data-shape=trio] .companion .name .team{display:none}
  [data-shape=trio] .companion .counts{flex-wrap:wrap}
  .shared .companion .readout{display:flex;align-items:center}
  .shared .companion .counts .pool{display:inline}
  #stage[data-shape=trio] .shared{width:100%;margin-inline:0;padding-top:4px}
  #stage[data-shape=trio] .shared.linked::before{left:calc(var(--left) + 15%);right:calc(var(--right) + 15%)}
  #brief{font-size:13px}
  #brief span+span::before{margin-inline:6px}
  #speed{gap:0;font-size:15px}
  #transport #speed button{width:40px}
  #transport .playback button:not(#playing){width:36px}
  #clock{font-size:14px}
  .move .rm-item-art{width:23px;height:23px}
  #track:not(.history),#track:not(.history) #cursor{height:32px}
  #moves .move{gap:0 4px}
  .move .icon{width:18px}
  #judge{flex-direction:column;gap:0;font-size:14px;padding:2px}
  #rolls,.roll{font-size:15px;gap:5px}
  .die{width:31px;height:32px}
  #detail{padding:8px 2%}
  #rolls strong{font-size:17px}
  #evidence{font-size:15px}
  #clock{text-align:center}
  #action{min-height:70px;gap:2px 8px}
  [data-shape=siege]~#player #action{min-height:92px}
  #stage[data-shape=siege] .float{display:none}
  #action b{font-size:15px}
  #raw{font-size:15px}
  .textHead{gap:3px 8px}
}
@container(max-width:355px){
  #brief{display:flex;gap:3px 7px}
  #brief span+span::before{display:none}
  #clock{font-size:13px}
  #transport{gap:0 1px}
  #transport .playback button:not(#playing){width:30px}
  #transport #speed button{width:34px;font-size:14px}
  #watch{font-size:16px;padding-inline:10px}
  #teams>.camp .fighter .name strong{font-size:19px}
  #teams>.camp .fighter .counts{height:34px;line-height:1.05}
  .fighter .counts b{font-size:15px}
  .companion .name strong{font-size:16px}
  .camp .companion .name{gap:1px 3px}
  .camp .companion .name .team{font-size:12px}
  .camp .companion .name:has(.state:not([hidden])) .team{display:none}
  #stage:not([data-shape=duel]) #outcome{gap:8px}
  #stage:not([data-shape=duel]) #result{font-size:19px}
  #stage:not([data-shape=duel]) #duration{font-size:14px}
  .textHead label{width:100%}
}
/* 交锋与结算共用战场，下一楼的回执另起一页。 */
#cases{display:grid;gap:0;justify-content:stretch}
.caseGroup,.caseGroup>div{display:flex;align-items:center}
.caseGroup{gap:14px;padding-inline:2%;justify-content:center}
.caseGroup>div{flex:1;display:grid;grid-template-columns:repeat(8,minmax(0,1fr))}
.caseGroup strong{font:20px/1.2 var(--flow);color:var(--metal);border-inline-end:1px solid var(--line);padding-inline-end:14px}
#cases button{font-size:clamp(15px,1.66vw,18px);padding:4px 2px;min-height:44px}
#cases .caseGroup+.caseGroup{border-top:1px solid var(--line)}
@container (max-width:980px){
  .caseGroup{padding:0;gap:8px}
  .caseGroup strong{font-size:17px;padding-inline-end:8px}
  .caseGroup>div{grid-template-columns:repeat(5,1fr) 1.2fr 1.25fr .82fr}
}
@container (max-width:790px){
  .caseGroup>div{grid-template-columns:repeat(4,minmax(0,1fr))}
  #cases button{min-height:39px}
  .caseGroup strong{writing-mode:vertical-rl;border-inline:0;border-right:1px solid var(--line);padding:0 8px 0 0}
}
@container (max-width:455px){
  .caseGroup{gap:4px}
  .caseGroup strong{font-size:16px;padding-right:4px}
  #cases button{white-space:normal;font-size:15px;line-height:1.2;text-wrap:balance}
}
@container (max-width:355px){#cases button{font-size:14px;padding-inline:0}}

/* 一人一队。旗号标记队伍，队色不承担唯一的辨认任务。 */
[data-side="4"]{--team:#c4ec8a;--tone:#52782b;--barStart:#7da44a;--barEnd:#caf481}
[data-side="5"]{--team:#fbbacd;--tone:#932951;--barStart:#ae4864;--barEnd:#f6aacb}
[data-side="6"]{--team:#b6d4ff;--tone:#305dac;--barStart:#3876b6;--barEnd:#a5ceff}
[data-side="7"]{--team:#87f2c1;--tone:#17614b;--barStart:#368e75;--barEnd:#8bffce}
[data-side="8"]{--team:#ede3ff;--tone:#575992;--barStart:#8072b7;--barEnd:#d0caff}
[data-side="9"]{--team:#ffc6be;--tone:#aa3639;--barStart:#bc5651;--barEnd:#ffb6a1}
[data-side="10"]{--team:#a3eaff;--tone:#2e6682;--barStart:#3b85a6;--barEnd:#9be2fc}
[data-side="11"]{--team:#ffe9c7;--tone:#8d542b;--barStart:#bd824a;--barEnd:#ffdfa0}
#stage[data-layout=solo] #teams{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding-inline:clamp(8px,2.4cqw,24px)}
#stage[data-layout=solo]:has(.squad:nth-child(5)) #teams{grid-template-columns:repeat(3,minmax(0,1fr))}
[data-layout=solo] .squad{
  display:block;position:relative;border:1px solid #bca37b92;color:#fff9ee;
  box-shadow:inset 0 0 0 2px #0e1b2c88,0 2px 8px #0e182a50;
  background:linear-gradient(110deg,color-mix(in srgb,var(--tone) 37%,transparent),transparent 65%),linear-gradient(95deg,#102139ed,#162a3dec)
}
[data-layout=solo] .squad h3{
  position:absolute;top:-1px;left:8px;min-width:27px;padding:7px 2px 11px;line-height:1;font-family:var(--flow);font-weight:400;font-size:19px;
  background:linear-gradient(90deg,transparent 8%,#f6d69399 8% 11%,transparent 11% 89%,#f6d69399 89% 92%,transparent 92%),var(--tone);
  clip-path:polygon(0 0,100% 0,100% 100%,50% 83%,0 100%);border-top:2px solid var(--team)
}
[data-layout=solo] h3::before,[data-layout=solo] h3::after{display:none}
[data-layout=solo] .squad .fighter{gap:10px;padding:10px 13px 10px 44px;align-items:center}
[data-layout=solo] .squad .fighter>.portrait{display:block;width:clamp(37px,5cqw,54px);box-shadow:0 0 0 2px #101c28,0 0 0 3px var(--team);border-color:#e1cc97}
[data-layout=solo] .squad .fighter>.readout{display:flex;flex-direction:column;align-items:stretch;gap:2px;color:inherit;min-width:0}
[data-layout=solo] .squad .fighter .name{align-items:baseline;gap:1px 8px;justify-content:space-between}
[data-layout=solo] .squad .name strong{font:clamp(17px,2.02cqw,22px)/1.2 var(--flow);text-wrap:balance;letter-spacing:0}
[data-layout=solo] .squad .name .state{font-size:14px;line-height:1.28;color:var(--mute)}
[data-layout=solo] .squad .fallen .name .state{color:#ffad89}
[data-layout=solo] .squad .fighter .bar{order:0;margin:2px 0;height:5px}
[data-layout=solo] .squad .fighter .counts{gap:5px;margin:0;color:var(--mute);line-height:1.25}
[data-layout=solo] .counts b{color:#fff8e6}
[data-layout=solo] .counts .max{color:inherit}
[data-layout=solo] .squad .casting .name strong{color:#ffe2a6}
[data-layout=solo] .squad .casting{box-shadow:inset 0 0 0 2px var(--rim),0 0 16px #ffcc718f}
[data-layout=solo] .squad .aimed{box-shadow:inset 0 0 0 2px #ff906a;background-color:#a320243d}
[data-layout=solo] .camp,[data-layout=solo] .fighter{height:100%}
[data-layout=solo] .squad:has(.fallen){border-color:#d98e63}
[data-layout=solo] .squad .fallen .name .state{color:#ffd6ae;background:#94331e;padding-inline:4px;box-shadow:inset 0 0 0 1px #e8ae77}
[data-layout=solo] .squad .fallen .name .state{width:fit-content}
#stage[data-layout=solo]:has(.squad:nth-child(5)) .name{display:grid;grid-template-columns:minmax(0,1fr);min-height:43px;align-content:start}
.playNote{display:flex;align-items:center;gap:5px 14px;flex-wrap:wrap;justify-content:center;grid-column:2}
#reviewEnd{color:var(--rim);text-decoration:underline;text-underline-offset:5px}
@container(max-width:650px){.playNote{grid-column:1}}
.retired{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:4px 12px;padding-block:3px;color:var(--mute);font-size:16px}
.growth{display:flex;align-items:center;justify-content:center;gap:3px 10px;flex-wrap:wrap;border-top:1px solid #ecce9029;padding:8px 0 3px;color:var(--mute);font-size:16px}
.growth span{white-space:pre-line;text-wrap:pretty}
.growth strong,.growth .icon{color:var(--rim);font-weight:500}
@container(max-width:550px){.growth span{text-align:center;width:100%;font-size:15px}}
.retired strong,.retired .icon{font:20px/1.25 var(--flow);color:var(--rim)}
@container(max-width:800px){
  #stage[data-layout=solo]:has(.squad:nth-child(5)) #teams{grid-template-columns:repeat(2,minmax(0,1fr))}
  #stage[data-layout=solo] #teams{gap:6px}
  [data-layout=solo] .squad .fighter{padding:8px 10px 8px 36px}
  [data-layout=solo] .squad h3{left:5px;min-width:23px;font-size:17px}
}
@container(max-width:540px){
  #stage[data-layout=solo] #teams{gap:5px;padding:6px}
  [data-layout=solo] .squad .fighter{display:block;position:relative;padding:6px 7px}
  [data-layout=solo] .squad .fighter>.portrait{position:absolute;left:28px;top:6px;width:26px}
  [data-layout=solo] .squad h3{font-size:15px;left:3px;min-width:20px;padding:5px 1px 9px}
  [data-layout=solo] .squad .fighter .name{display:block}
  [data-layout=solo] .squad .fighter .name strong{display:flex;align-items:center;min-height:27px;padding-left:54px;font-size:17px;line-height:1.1}
  [data-layout=solo] .squad .name .state{display:block;font-size:13px;margin-top:5px}
  [data-layout=solo] .squad .fighter .counts{gap:2px;font-size:13px}
  [data-layout=solo] .squad .fighter .bar{margin:2px 0}
}
@container(max-width:345px){
  [data-layout=solo] .squad .fighter .name strong{font-size:16px}
  [data-layout=solo] .counts b,[data-layout=solo] .counts .max{font-size:12px}
}

/* 交涉在战果里交代，追逃保留原分数供细看。 */
#settlement{background:linear-gradient(90deg,transparent,#0717278a,transparent);border-top:1px solid var(--wire);padding:6px var(--pad)}
.parley,.branches,.pursuit,.race,.runner{display:flex;align-items:center}
.parley,.pursuit{gap:14px;justify-content:center;padding-block:5px}
.parley>.icon{width:33px;height:33px;color:var(--rim)}
.parley strong{font:23px/1.25 var(--flow);display:block;color:var(--rim)}
.parley span{font-size:16px;color:var(--mute)}
.branches{margin-left:auto;gap:12px}
.branch{border:1px solid #eacb8a99;background:linear-gradient(#f2db9c14,#b472281c);padding-inline:18px;color:#ffebbf}
.parley+.pursuit{border-top:1px solid #ecce9029}
.pursuit{column-gap:24px}
.race{gap:26px;flex:1;max-width:680px;font-size:16px}
.runner{justify-content:space-between;flex-wrap:wrap;gap:2px 7px;flex:1;line-height:1.4}
.runner b{color:var(--rim);font-weight:500}
.runner i{width:100%;background:linear-gradient(90deg,#e29559,#ffd894) left/var(--distance) 100% no-repeat,#788da259;height:4px}
.runner+.runner i{background-image:linear-gradient(90deg,#41aaa6,#99ebe6)}
.runner+.runner b{color:#99ebe6}
.ruling{font:21px/1.3 var(--flow);color:var(--rim)}
#rolls .runner b{color:var(--metal)}
#rolls .runner+.runner b{color:var(--jade)}
@container(max-width:790px){
  .race{gap:14px}
  .runner{display:grid;grid-template-columns:1fr}
  .branches{gap:7px}
  .parley strong{font-size:20px}
  .parley span{font-size:15px}
}
@container(max-width:685px){
  .parley{flex-wrap:wrap;gap:7px 10px;text-align:center}
  .branches{flex-basis:100%;justify-content:center;flex-wrap:wrap}
  .parley .branch{padding-inline:10px}
  .pursuit{flex-wrap:wrap;gap:6px}
  .pursuit .race{flex-basis:100%}
  .ruling{font-size:18px}
  .race{font-size:15px}
}
#visual .branch[aria-pressed=true]{border-color:var(--rim);background:#a63125;color:#fff7db}
.caseGroup:nth-child(2)>div{grid-template-columns:repeat(6,minmax(0,1fr))}
.caseGroup:nth-child(3)>div{grid-template-columns:repeat(4,minmax(0,1fr))}
@container (max-width:790px){
  .caseGroup:nth-child(2)>div{grid-template-columns:repeat(3,minmax(0,1fr))}
}
@container (max-width:370px){.branches span{width:100%}}
/* 搜刮回执为独立的下楼样例。 */
.receiptHeading,.changes>div{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.receiptHeading strong{font:26px/1.3 var(--flow);color:var(--seal)}
[data-theme=day] #receipt{--sheet:var(--day-sheet)}
#receipt small{font-size:15px;color:var(--soft)}
#receipt{margin-top:17px;text-align:left;padding:12px 4% 16px;background:var(--sheet);border-block:1px solid var(--line);box-shadow:0 10px 20px #13213d0d}
.receiptHeading span{background:#a03321;color:#fff4d6;padding:2px 9px;font-size:16px;transform:rotate(-3deg)}
.receiptHeading small{margin-left:auto}
.changes{display:flex;gap:8px 24px;flex-wrap:wrap;border-block:1px solid var(--line);padding:12px 0;margin-bottom:8px}
.changes>div{gap:9px;color:var(--jade)}`

export const fightHTML=String.raw`<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" aria-hidden="true" class="atlas">
    <defs>
      <symbol id="pin" viewBox="0 0 24 24"><path d="m15 3 6 6m-5-5-7 5-4 .5 9.5 9.5.5-4 5-7M10 14l-7 7"/></symbol>
      <symbol id="trait" viewBox="0 0 32 32"><path d="M2 15Q14 14 16 1q2 13 14 14-12 2-14 15Q14 17 2 15Zm10 0 4-5 4 5-4 6zM4 8l5-5m14 0 5 5M4 23l5 5m14 0 5-5"/></symbol>
      <symbol id="findLoot" viewBox="0 0 32 32"><path d="M23 14a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM21 21l8 8"/></symbol>
      <symbol id="play" viewBox="0 0 24 24"><path d="M6 3.9Q6 2 8 3l13 8q1 1 0 2L8 21q-2 1-2-1z" fill="currentColor" stroke="none"/></symbol>
      <symbol id="stop" viewBox="0 0 24 24"><path d="M8 5v14m8-14v14" stroke-width="4"/></symbol>
      <symbol id="prev" viewBox="0 0 24 24"><path d="M5 5v14m14 0L9 12l10-7z" fill="currentColor"/></symbol>
      <symbol id="next" viewBox="0 0 24 24"><path d="M19 5v14M5 19l10-7L5 5z" fill="currentColor"/></symbol>
      <symbol id="again" viewBox="0 0 24 24"><path d="M4 5v6h6M4.3 10a8 8 0 1 1 1 6"/></symbol>
      <symbol id="roll" viewBox="0 0 24 24"><path d="M4 5h16v14H4zM2 4h20M2 20h20M6 2v2m12-2v2M6 20v2m12-2v2M8 9h8m-8 3h8m-8 3h5"/></symbol>
      <symbol id="duel" viewBox="0 0 24 24"><path d="M2 2l4 1 12 13-2 2L3 6zM22 2l-4 1-4.5 5m3 2 5-4zM9.5 12L6 16l2 2 4-4M3 13l8 8m10-8-8 8M6 18l-4 4m16-4 4 4"/></symbol>
      <symbol id="sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/></symbol>
      <symbol id="moon" viewBox="0 0 24 24"><path d="M14 3a9 9 0 1 0 7 13Q9 18 14 3Z"/><path d="M19 4v6m-3-3h6"/></symbol>
      <symbol id="dice" viewBox="0 0 24 24"><path d="m12 1 10 6v10l-10 6-10-6V7zM2 7h20L12 23zM2 17l5-2h10l5 2M7 7l5-6 5 6"/></symbol>
      <symbol id="left" viewBox="0 0 24 24"><path d="m15 4-8 8 8 8"/></symbol>
      <symbol id="right" viewBox="0 0 24 24"><path d="m9 4 8 8-8 8"/></symbol>
      <symbol id="hit" viewBox="0 0 24 24"><path d="m7 14 10-11 5-1-1 5-11 10M5 11l8 8m-5-3-5 5m-2-2 4 4"/></symbol>
      <symbol id="heal" viewBox="0 0 24 24"><path d="M12 21Q2 20 1 9q4 0 7 3m4 9q10-1 11-12-4 0-7 3M12 2q-9 10 0 19 9-9 0-19Z"/></symbol>
      <symbol id="guard" viewBox="0 0 24 24"><path d="M12 2Q7 6 3 6q0 12 9 16 9-4 9-16-4 0-9-4Zm0 5-4 5 4 5 4-5z"/></symbol>
      <symbol id="miss" viewBox="0 0 24 24"><path d="M2 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 0-3-3M2 16h12a3 3 0 1 1-3 3"/></symbol>
      <symbol id="summon" viewBox="0 0 24 24"><path d="M20 13 12 22 4 13l6 1L2 4q8 2 10 8 2-6 10-8l-8 10z"/></symbol>
      <symbol id="thunder" viewBox="0 0 24 24"><path d="M15 1 3 14h7l-2 9L21 9h-8z"/></symbol>
      <symbol id="bag" viewBox="0 0 24 24"><path d="m9 7-3-5 6 2 6-2-3 5m-7 1h8M9 9C0 16 1 22 12 22S24 16 15 9m1-1q5-2 5 3m-5-3q5 2 2 5M9 15l3-3 3 3-3 3z"/></symbol>
      <symbol id="flag" viewBox="0 0 24 24"><path d="M4 22V2m0 3c7-6 9 4 17-1l-3 5 3 4c-8 5-10-5-17 1"/></symbol>
    </defs>
  </svg>
<section id="scroll" aria-labelledby="place">
        <header class="titlebar">
          <div class="where"><i id="battleType"></i><h2 id="place"></h2></div>
          <div id="views" role="group" aria-label="战报视图">
            <button type="button" data-view="result"><svg class="icon"><use href="#duel"/></svg>战果</button>
            <button type="button" data-view="replay"><svg class="icon"><use href="#play"/></svg>回放</button>
            <button type="button" data-view="text"><svg class="icon"><use href="#roll"/></svg>原文</button>
          </div>
        </header>
        <section id="visual">
          <div class="land" aria-hidden="true"></div>
          <div class="air" aria-hidden="true"></div>
          <div id="stage">
            <div id="crest" aria-hidden="true">
              <i></i><i></i>
            </div>
            <div id="outcome"><strong id="result"></strong><span id="duration"></span></div>
            <div id="teams"></div>
            <canvas id="fx" aria-hidden="true"></canvas>
            <div id="impact" aria-hidden="true"></div>
          </div>
          <div id="settlement" hidden></div>
          <div id="summary">
            <div id="brief"></div>
            <button type="button" id="watch"><svg class="icon"><use href="#play"/></svg>战斗回放</button>
          </div>
          <div id="player" hidden>
            <div class="actionRow">
              <div class="playNote"><div id="action" aria-live="off"></div><button type="button" id="reviewEnd" hidden></button></div>
              <button type="button" id="judge" aria-expanded="false" aria-controls="detail"><svg class="icon"><use href="#dice"/></svg>细看</button>
            </div>
            <div id="transport">
              <div class="playback">
                <button type="button" id="back" aria-label="上一轮" title="上一轮"><svg class="icon"><use href="#prev"/></svg></button>
                <button type="button" id="playing" aria-label="播放"></button>
                <button type="button" id="forward" aria-label="下一轮" title="下一轮"><svg class="icon"><use href="#next"/></svg></button>
              </div>
              <div id="track">
                <svg id="trend" viewBox="0 0 1000 48" preserveAspectRatio="none" aria-hidden="true"></svg>
                <div id="ticks" aria-hidden="true"></div>
                <input type="range" min="1" max="2" value="1" id="cursor" aria-label="定位回合">
              </div>
              <span id="clock"></span>
              <div id="speed" role="group" aria-label="回放速度">
                <button type="button" data-rate="0.5" aria-pressed="false">0.5×</button>
                <button type="button" data-rate="1" aria-pressed="true">1×</button>
                <button type="button" data-rate="2" aria-pressed="false">2×</button>
              </div>
            </div>
            <div id="sequence">
              <button type="button" id="earlier" aria-label="前一组招式"><svg class="icon"><use href="#left"/></svg></button>
              <div id="moves" role="group" aria-label="本轮招式"></div>
              <button type="button" id="later" aria-label="后一组招式"><svg class="icon"><use href="#right"/></svg></button>
            </div>
          </div>
        </section>
        <div id="detail" hidden>
          <div id="rolls"></div>
          <div id="evidence"></div>
        </div>
        <section id="transcript" hidden aria-label="原始战报">
          <div class="textHead">
            <label>查阅<select id="which" aria-label="选择战报轮次"></select></label>
            <span id="lines"></span>
            <button type="button" id="toFrame">回放此轮</button>
          </div>
          <pre id="raw" tabindex="0"></pre>
        </section>
      </section>`

// 只拆读当前战报。姓名、判定、轮末和实扣取自 slice-session 的原文，未识别的行保留在 raw。
function parseBattle(c={}){
  const panel=c.panel??{}
  const title=String(panel.title??'').match(/^(.+?)\s*·\s*(\d+)\s*秒[（(](.+)[）)]$/)
  const source=String(panel.rawText??'').replace(/\r\n?/g,'\n')
  const header=source.match(/^【真实战斗结算 · 共 (\d+) 秒（停止原因：(.+?)）】\n?/)
  const body=source.slice(header?.[0].length??0)
  const rounds=Array.isArray(panel.rounds)&&panel.rounds.length
    ? panel.rounds : body?body.split(/\n(?=--- (?:第 \d+ 秒|轮间交涉 · 不计时) ---)/):[]
  const roster=new Map([...(c.teams??[]),...(c.allies??[])].map(x=>[x.name,x]))
  // 同名阵法可分属不同阵营。以实例 ID 记账，维持者只提供归属，不分摊阵法的灵气。
  const formations=new Map((c.formations??[]).map(f=>[f.id,{...f,status:f.status??''}]))
  const fieldLabels=new Map([...formations.values()].map(f=>[f.id+'·'+f.name,f]))
  const final=[]
  for(const part of String(panel.summary??'').split('｜')){
    const m=part.trim().match(/^([^·]+)·(.+?)\s+(\d+)\/(\d+)[（(](\d+)%·(.+)[）)]$/)
    if(!m)continue
    const [,team,name,hp,max,,status]=m
    final.push({name,team,hp:Number(hp),max:Number(max),status})
    if(!roster.has(name))roster.set(name,{name,team})
  }

  function readUnits(text){
    const units=[]
    for(const part of text.split('｜')){
      const m=part.trim().match(/^(.+?)\((气血|结构)(\d+)\/(\d+)(?:·(.*))?\)$/)
      if(!m)continue
      const [,name,resource,hp,max,status='']=m
      const meta=roster.get(name)
      units.push({name,hp:Number(hp),max:Number(max),status,structure:resource==='结构',
        team:meta?.team??'',owner:meta?.owner??''})
    }
    return units
  }
  const signed=n=>n>0?'+'+n:n<0?'−'+Math.abs(n):''
  function frame(raw){
    const lines=raw.split(/\r?\n/)
    const label=lines[0].match(/^--- (.+) ---$/)?.[1]??''
    const units=readUnits(lines.find(x=>x.startsWith('轮末：'))?.slice(3)??'')
    const names=new Set([...roster.keys(),...units.map(u=>u.name)])
    const longest=[...names].sort((a,b)=>b.length-a.length)
    const targetName=(label,divider)=>longest.find(n=>label===n||label.startsWith(n+divider))??label.split(divider)[0]
    const events=[]
    let strike,cast,trigger,escaping
    for(const text of lines){
      const line=text.match(/^\[([^\]]+)\] *([^：]*)：(.*)$/)
      if(!line)continue
      const [,phase,actor,detail]=line
      function add(kind,target,skill,value='',resource=''){
        const event={actor,target,kind,phase,skill,value,resource,text}
        events.push(event)
        return event
      }
      function notice(action,skill,target='',extra){
        return Object.assign(add('other',target,skill),{action},extra)
      }
      if(strike&&(strike.actor!==actor||strike.phase!==phase))strike=null
      if(cast&&(cast.actor!==actor||cast.phase!==phase))cast=null
      if(trigger&&(trigger.actor!==actor||trigger.phase!==phase))trigger=null
      if(escaping&&(escaping.actor!==actor||escaping.phase!==phase))escaping=null

      // 轮末请求、交涉结果分属不同楼。拒绝后可能直接续战，不能从后续出手反推决定。
      const plea=detail.match(/^(.+?)(代表全队|为自己)求饶$/)
      if(plea){
        notice('plea',plea[2]+'求饶','',{actor:plea[1],scope:plea[2]==='代表全队'?'全队':'个人'})
        continue
      }
      if(detail==='求饶获准'){notice('mercy',detail);continue}
      const refused=detail.match(/^(.+?)求饶，未获各方接受$/)
      if(refused){notice('refuse','求饶未获接受','',{actor:refused[1]});continue}

      // 追逃的两个分数不是伤害。通过判定后还可能死于流血，实际脱战另有一行。
      const race=detail.match(/^逃跑 (\S+) 对 (.+?) 追击 (\S+)，(成功|失败)$/)
      if(race&&Number.isFinite(+race[1])&&Number.isFinite(+race[3])){
        const [,run,chaser,chase,result]=race
        const event=notice('escape','逃跑'+result,chaser,{run:Number(run),chase:Number(chase),result})
        escaping=result==='成功'?event:null
        continue
      }
      if(detail==='无人能追击，逃跑成功'){
        escaping=notice('escape','逃跑成功','',{result:'成功'})
        continue
      }
      const exit=detail.match(/^(.+?) (脱战|认输|寿尽|损坏|归器)$/)
      if(exit&&names.has(exit[1])){
        notice('exit',exit[2],exit[1],{actor:actor||exit[1],status:exit[2]})
        continue
      }
      const contest=detail.match(/^(俘获|干扰) → (.+?) d20\(\d+\) 总分\d+ 对 d20\(\d+\) 含难度\d+ 总分\d+，(成功|失败)$/)
      if(contest){
        const [,type,target,result]=contest
        notice(type==='俘获'?'capture':'interfere',type+result,target,{result})
        continue
      }
      const resist=detail.match(/^(.+?) d20\(\d+\) 总分\d+ 对 \d+，(成功|失败)$/)
      if(resist){notice('control','挣脱'+resist[1]+resist[2],actor,{result:resist[2]});continue}
      if(/^(冻结|眩晕)，跳过本轮行动$/.test(detail)){notice('control',detail,actor);continue}

      // 同一次出手的判定和伤害可被格挡、离场等消息隔开。下一次判定必须重新指定对象。
      const roll=detail.match(/^(.+?) → (.+?)\s+d20\(.+，(命中|暴击|未命中)$/)
      if(roll){
        const [,action,destination,result]=roll
        const target=fieldLabels.get(destination)?.id??targetName(destination,'·')
        const kind=result==='暴击'?'crit':result==='命中'?'hit':'miss'
        const event=add(kind,target,action.split('·').at(-1))
        strike=kind==='miss'?null:event
        cast=trigger=null
        continue
      }
      if(formations.size){
        const damage=detail.match(/^(.+?) 原伤\d+，坚韧度\d+，灵气−(\d+)，剩余 (\d+)$/)
        const upkeep=phase==='轮末'&&!actor&&detail.match(/^(.+?) 灵气−(\d+)，剩余 (\d+)$/)
        const loss=damage||upkeep
        if(loss){
          // 无人署名的维持费没有实例 ID，有多个同名在场阵法时仅保留原文。
          const candidates=upkeep?[...formations.values()].filter(f=>f.name===upkeep[1]&&f.active):[]
          const field=damage?fieldLabels.get(damage[1]):candidates.length===1?candidates[0]:null
          if(!field)continue
          const event=upkeep?add('other',field.id,'维持阵法')
            :strike?.target===field.id?strike:add('hit',field.id,'攻阵')
          if(event===strike)event.text+='\n'+text
          event.resource='灵气'
          event.value=signed(-Number(loss[2]))
          event.remaining=field.mp=Number(loss[3])
          strike=null
          continue
        }
        // 紧跟实扣的消散没有实例 ID，只与同一出手、同一阵名、灵气归零的事件合并。
        const prev=events.at(-1)
        const broken=formations.get(prev?.target)
        const status=prev?.skill==='维持阵法'?'灵气耗尽':'阵破'
        if(broken&&prev.actor===actor&&prev.phase===phase&&prev.remaining===0&&detail===broken.name+' · '+status){
          prev.text+='\n'+text
          prev.status=broken.status=status
          broken.active=false
          continue
        }
      }
      // 试算伤害、偏转、屏障吸收与灵气扣除均不能冒充掉血量。
      const loss=detail.match(/，(气血|结构)−(\d+)$/)
      if(loss&&detail.includes('，偏转')){
        const value=signed(-Number(loss[2]))
        const arrow=detail.indexOf(' → ')
        if(arrow>=0){
          const skill=detail.slice(0,arrow).replace(/\(L=\d+\)$/,'')
          const target=targetName(detail.slice(arrow+3),' ')
          // 环境结算有时先打印死亡通知，再打印致命伤。回放合为一击，证据仍按原行序。
          const note=events.at(-1)
          const terminal=note?.phase===phase&&note.actor===actor&&note.target===target&&/^(死亡|落败)$/.test(note.skill)
          if(terminal)events.pop()
          const event=add(/雷|闪电/.test(skill)?'thunder':'hit',target,skill,value,loss[1])
          if(terminal)event.text=note.text+'\n'+text
        }else if(strike){
          strike.resource=loss[1]
          strike.value=value
          strike.text+='\n'+text
        }
        strike=null
        continue
      }
      const summon=detail.match(/^(?:收回.+，)?放出(.+)$/)
      if(summon&&names.has(summon[1])){
        add('summon',summon[1],'放出'+summon[1])
        continue
      }
      const block=detail.match(/^(.+?)·.+ 格挡加值.+，成功$/)
      if(block){add('guard',block[1],'格挡');continue}
      const shield=detail.match(/^(.+?) 护盾(吸收)? (\d+)$/)
      if(shield){
        const skill=shield[2]?'护盾吸收':cast?.target===shield[1]?cast.skill:'护盾'
        add('guard',shield[1],skill)
        continue
      }
      const gain=detail.match(/^(.+?) (气血|结构)([+−-]\d+)$/)
      if(gain){
        const [,name,resource,delta]=gain
        const n=Number(delta.replace('−','-'))
        const periodic=phase==='轮末'||(escaping&&!names.has(name))
        const target=periodic?actor:name
        if(!n||!names.has(target))continue
        const supportSkill=cast?.target===target?cast.skill:trigger?.target===target?trigger.skill:''
        const skill=periodic?name:supportSkill||(resource==='结构'?'修复结构':'恢复气血')
        const event=add(n>0?'heal':'hit',target,skill,signed(n),resource)
        // 例如敌方进攻触发己方闪避恢复，日志行动者仍是敌方。
        if(trigger?.target===target&&!periodic)event.actor=target
        continue
      }
      const effect=detail.match(/^(.+?)\/.+ · (.+)$/)
      if(effect){trigger={phase,actor,target:effect[1],skill:effect[2]};continue}
      const support=detail.match(/^(.+?) → (.+)$/)
      if(support&&names.has(support[2])){
        cast={phase,actor,skill:support[1],target:support[2]}
        continue
      }
      const status=detail.match(/^(.+?) (获得.+|死亡|落败|被俘获|逃离|收回)$/)
      if(status&&names.has(status[1]))add('other',status[1],status[2])
      else if(phase==='结束'||phase==='交涉'||detail.includes('求饶'))add('other','',detail)
    }
    const result={label,units,events,raw}
    if(formations.size)result.formations=Array.from(formations.values(),f=>({...f}))
    return result
  }
  return {
    title:title?.[1]||panel.title||'交锋战报',
    duration:Number(title?.[2]??header?.[1]??0),
    reason:title?.[3]??header?.[2]??'',
    final,
    frames:rounds.filter(x=>typeof x==='string'&&x.trim()).map(frame)
  }
}

// 当楼战斗演出，不计算命中、伤害或状态。传入起止点使用画布局部 CSS 像素。
// 每次出手只绘制 800ms。剑尖在 315ms 处抵达，随后留下残锋与碎光。
// controlled 模式只随 at(本招已过毫秒) 绘制，倍速和暂停由外部回放时钟统一推进。
function createSwordFX(canvas,embedded=false) {
  const ctx = canvas.getContext('2d')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const duration = 800, contact = 315/duration
  const tau = Math.PI * 2
  const {sin, cos, PI} = Math
  const clamp = x => Math.max(0, Math.min(x, 1))
  const out = x => 1 - (1 - clamp(x)) ** 3
  const fade = (t, start, peak, end) => clamp((t-start)/(peak-start))*clamp((end-t)/(end-peak))
  const jade = ['#124a65','#149fae','#86f6ef']
  const cinnabar = ['#923121','#ec7331','#ffd076']
  const violet = ['#443881','#7466dc','#c4dcff']
  const spring = ['#216452','#33ae7a','#a1ffbf']
  const gold = ['#914d1c','#dda244','#ffeba5']
  const white = '#fffdf1'
  const night = () => window.RemakeTheme?.dark ?? ['night','dark'].includes(document.documentElement.dataset.theme)
  const active = []
  let width = 0, height = 0, unit = 1
  let controlled = false, paused = false, destroyed = false, frame = null
  let dark = false

  function path(color, alpha, stroke = 0) {
    ctx.globalAlpha = clamp(alpha)
    if (stroke) {
      ctx.strokeStyle = color
      ctx.lineWidth = stroke
      ctx.stroke()
    } else {
      ctx.fillStyle = color
      ctx.fill()
    }
  }
  function glow(x,y,r,color,a) {
    if (a <= 0 || r <= 0) return
    const g = ctx.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,color)
    g.addColorStop(1,color+'00')
    ctx.globalAlpha = clamp(a)
    ctx.fillStyle = g
    ctx.fillRect(x-r,y-r,r*2,r*2)
  }
  function ray(x,y,angle,length,thick,color,alpha) {
    const dx = cos(angle), dy = sin(angle)
    ctx.beginPath()
    ctx.moveTo(x+dx*length,y+dy*length)
    ctx.lineTo(x-dy*thick,y+dx*thick)
    ctx.lineTo(x-dx*length*.32,y-dy*length*.32)
    ctx.lineTo(x+dy*thick,y-dx*thick)
    ctx.closePath()
    path(color,alpha)
  }
  function glint(x,y,angle,r,a,c) {
    for (let i=0; i<4; i++) ray(x,y,angle+i*PI/2,r*(i%2? .56:1),r*.15,c,a)
    glow(x,y,r*.6,white,a)
  }

  // 变化只在起手时生成，逐帧和暂停重绘共用同一组弧线与碎片。
  function noise(seed) {
    let v = seed >>> 0
    return () => ((v=(Math.imul(v,1664525)+1013904223)>>>0) / 4294967296)
  }
  function flecks(list,t,p,kind) {
    const strong = kind === 'crit' || kind === 'thunder'
    const rising = kind === 'summon' || kind === 'heal'
    for (const [u,v,f,w] of list) {
      const age = (t - u*.16) / (.66 + .18*w)
      if (age<=0 || age>=1) continue
      const k = out(age), angle = v*tau
      const dist = (strong?128:86)*(.3 + .7*f)*k
      const alpha = fade(age,0,.09,1)
      const x = rising ? 46*cos(angle)*(.5+f*.6) + 9*sin(t*tau+v) : cos(angle)*dist
      const y = rising ? 32*sin(angle) - 80*k*f : sin(angle)*dist*.81 + 31*age*age
      const color = w<.3 ? gold : p
      const d = (strong?1.25:1) * (.5 + .9*w)
      if (w>.65 && f>.3) {
        glint(x,y,angle+t, d*8*alpha,alpha,color[dark?2:1])
      } else {
        const r = rising ? -PI/2 : angle
        ray(x,y,r, d*(5+14*(1-k)),1.8*d,color[dark?2:0],alpha)
        ray(x,y,r, d*(3+10*(1-k)),.9*d,color[2],alpha)
      }
    }
  }

  // 阴阳两面的剑身、鎏金折枝剑格与双股剑穗。剑尖是局部原点。
  function sword(size,t,a,p) {
    ctx.save()
    ctx.scale(size,size)
    const [ink,paint,light] = p
    const metal = ctx.createLinearGradient(-112,0,0,0)
    metal.addColorStop(0,paint)
    metal.addColorStop(.54,light)
    metal.addColorStop(.93,white)
    ctx.beginPath()
    ctx.moveTo(0,0)
    ctx.lineTo(-23,4.3)
    ctx.lineTo(-108,6)
    ctx.lineTo(-115,0)
    ctx.lineTo(-108,-6)
    ctx.lineTo(-23,-4.3)
    ctx.closePath()
    path(metal,a)
    path(ink,.92*a,1.4)
    ctx.beginPath()
    ctx.moveTo(0,0)
    ctx.lineTo(-104,0)
    ctx.lineTo(-109,5)
    ctx.lineTo(-23,3.7)
    path(ink,a*.82)
    ray(-71,-1.8,0,55,1,white,a)
    ctx.fillStyle = ink
    ctx.globalAlpha = a
    ctx.fillRect(-141,-3.2,33,6.4)
    for(let i=0;i<6;i++) {
      ctx.beginPath()
      ctx.moveTo(-140+5*i,-3)
      ctx.lineTo(-137+5*i,3)
      path(gold[2],a,1.6)
    }
    for(const dir of [-1,1]) {
      ctx.beginPath()
      ctx.moveTo(-96,0)
      ctx.quadraticCurveTo(-108,dir*9,-107,dir*17)
      ctx.quadraticCurveTo(-117,dir*13,-115,dir*6)
      ctx.lineTo(-124,0)
      path(gold[1],a)
      path(gold[0],a,1)
      ctx.beginPath()
      ctx.moveTo(-141,0)
      ctx.bezierCurveTo(-159,dir*14,-171,sin(t*10)*18,-213,cos(t*13)*7+dir*3)
      ctx.bezierCurveTo(-169,sin(t*10)*18,-159,dir*3,-141,0)
      path(ink,.77*a)
    }
    for(const x of [-110,-142]) {
      ctx.beginPath()
      ctx.arc(x,0,5,0,tau)
      path(ink,a)
      path(gold[2],a,1.5)
    }
    glint(-110,0,.15,10,a,white)
    glint(-4,0,.25,19,a,white)
    ctx.restore()
  }

  // 二次曲线的局部切线决定飞剑角度，涂层叠加形成笔锋，末端逐丝退去。
  function fly(d,bow,p,t,kind) {
    if (t<0 || t>.71 || d<3) return
    const head = clamp(t/contact)**1.18
    const tail = clamp((t-.18)/.50)**1.36
    const span = head-tail
    if (span<=0) return
    const height = q => 4*bow*q*(1-q)
    const alpha = clamp(t/.16)*clamp((.71-t)/.35)
    const wash = ctx.createLinearGradient(d*tail,0,d*head,0)
    wash.addColorStop(0,p[0]+'00')
    wash.addColorStop(.45,p[1])
    wash.addColorStop(1,p[2])
    for (let i=-4; i<=4; i++) {
      const f = tail+span*(Math.abs(i)*.045)
      const h = head-span*Math.abs(i)*.024
      const mid = (f+h)/2
      const y = height(f)+(i*10+2*sin(i*7))*span
      const bend = 2*height(mid)-(height(f)+height(h))*.5+i*2
      ctx.beginPath()
      ctx.moveTo(d*f,y)
      ctx.quadraticCurveTo(d*mid,bend,d*h,height(h))
      ctx.quadraticCurveTo(d*mid,bend+(i===0?40:2+1.5*cos(i*4)),d*f,y)
      path(i===0?wash:i%2?p[dark?2:0]:p[1],alpha*(i===0? .78:.47))
    }
    ctx.beginPath()
    ctx.moveTo(d*tail,height(tail))
    ctx.quadraticCurveTo(d*(tail+head)/2,2*height((tail+head)/2)-(height(tail)+height(head))/2,d*head,height(head))
    path(wash,alpha,5)
    path(white,alpha*.77,1.6)
    for (let j=0;j<13;j++) {
      const k = (.073*j + t*.64) % 1
      const q = tail + k*span
      const x = d*q
      const y = height(q) + span*(sin(j*34+q)*37*(1-k)+4)
      const a = alpha * sin(k*PI)
      if (j%4===0) glint(x,y,0,4.5,a,gold[dark?2:1])
      else ray(x,y,Math.atan2(4*bow*(1-2*q),d),4+6*k,1.25,p[dark?2:0],a)
    }
    if (t>=.45) return
    const x = d*head, y = height(head)
    const a = clamp(t/.14)*clamp((.45-t)/.086)
    glow(x,y,45,p[1],a*.48)
    ctx.save()
    ctx.translate(x,y)
    // 剑尖在轨迹上，剑脊与剑身跨过的弧段对齐。
    const chord = Math.min(head,105/d)
    ctx.rotate(Math.atan2(4*bow*(1-2*head+chord),d))
    if(kind==='summon' || kind==='heal') {
      glint(0,0,t*6,24,a,p[2])
      glow(0,0,10,white,a)
    } else sword(Math.max(.03, Math.min(1.17,.40+d/530,x/140)),t,a,p)
    ctx.restore()
  }

  // 斩痕由几缕留白的柳叶形曲线组成。重击第二刀延迟交错，格挡只到阵面为止。
  function cut(t,angle,r,p) {
    if (t<=0 || t>=1) return
    const alpha = clamp(t/.14)*clamp((1-t)/.7)
    ctx.save()
    ctx.rotate(angle)
    const k = r*(.19+.81*out(t*2.6))
    ctx.scale(k,k)
    for (let i=0; i<4; i++) {
      const left = -.98 + i*.08
      const right = 1.1-i*.025
      const off = i*.025
      ctx.beginPath()
      ctx.moveTo(left,-.33+off*3)
      ctx.quadraticCurveTo(.1,.31+off,right,-.27+off*3)
      ctx.quadraticCurveTo(-.14,.47+off-(i? .13:0),left,-.33+off*3)
      path(i===0?p[0]:i===1?p[1]:i===2?white:p[2], alpha*(i===0? .83:1))
    }
    ctx.restore()
  }
  function ring(r,angle,squash,p,a,ornate) {
    ctx.save()
    if (squash < .5) ctx.scale(1,squash)
    else ctx.scale(squash,1)
    ctx.rotate(angle)
    ctx.beginPath()
    ctx.arc(0,0,r,0,tau)
    path(p[dark?2:0],a*.52,1.3)
    if (ornate) {
      ctx.beginPath()
      ctx.arc(0,0,r*.83,0,tau)
      path(p[1],a,1.5)
      for(let i=0;i<8;i++){
        ctx.rotate(PI/4)
        ctx.beginPath()
        ctx.moveTo(0,-r)
        ctx.lineTo(r*.71,0)
        ctx.lineTo(0,r*.71)
        path(p[dark?2:1],a*.7,1.1)
        ray(0,-r*.92,-PI/2,7,2.2,gold[dark?2:0],a)
      }
    }
    for(const n of [0,PI]){
      ctx.beginPath()
      ctx.arc(0,0,r,n,n+1.1)
      path(p[1],a,3.5)
      path(p[2],a,1.4)
    }
    ctx.restore()
  }
  function blossom(t,p) {
    const a = fade(t,0,.3,1)
    const r = 72*out(t*2.4)
    ctx.save()
    ctx.translate(0,10+r*.25)
    ring(r,1.1*t,.36,p,a,true)
    for(let i=-3;i<=3;i++){
      const h = 1.04*r*(1-Math.abs(i)*.1)
      ctx.save()
      ctx.rotate(i*.36)
      ctx.beginPath()
      ctx.moveTo(0,0)
      ctx.quadraticCurveTo(-.3*h,-.32*h,0,-h)
      ctx.quadraticCurveTo(.3*h,-.32*h,0,0)
      path(p[1],a*.17)
      path(p[dark?2:0],a*.8,1.3)
      ray(0,-h*.42,-PI/2,h*.47,2.3,white,a)
      glint(0,-h,PI/4,6,a,gold[2])
      ctx.restore()
    }
    ctx.restore()
    glint(0,-r*.6,t*.8,22,a,p[2])
  }
  function wings(t,p) {
    const alpha = fade(t,0,.25,1), lift = out(t*1.8)
    const y = 28-60*lift
    const a = dark?2:0
    ring(70*lift,t,.34,p,alpha,true)
    ctx.save()
    ctx.translate(0,y)
    for (const z of [-1,1]) {
      ctx.save()
      ctx.scale(z,1)
      ctx.rotate((1-lift)*1.3+.09*sin(8*t))
      for (let i=0;i<8;i++) {
        const x = (98-7*i)*lift, h = 45-9*i
        ctx.beginPath()
        ctx.moveTo(0,4)
        ctx.bezierCurveTo(x*.28,15,x*.23,-21,x,-h)
        ctx.quadraticCurveTo(x*.8,5-h*.48,0,4)
        path(p[1],alpha*.44)
        path(i%3===0?gold[1]:p[a],alpha,1.4)
        ray(x,-h,-.58,5,1.5,white,alpha)
      }
      ctx.restore()
    }
    glint(0,4,PI/2,33*lift,alpha,white)
    ctx.restore()
  }
  function lightning(t,y,p,seeds) {
    const a = clamp((t-.18)/.12)*clamp((.68-t)/.23)
    if (!a) return
    const tips = Math.floor(13*clamp((t-.18)/(contact-.18)))
    const x = i => i===0 || i===12 ? 0 : (seeds[i][2]-.5)*46
    ctx.beginPath()
    for(let i=0;i<tips;i++){
      const py = y*(i/12-1)
      ctx.lineTo(x(i),py)
      if(i%3===1) {
        const off = seeds[i][0]>.5?1:-1
        ctx.lineTo(x(i)+off*32,py+8)
        ctx.lineTo(x(i)+off*26,py+22)
        ctx.lineTo(x(i)+off*54,py+29)
        ctx.moveTo(x(i),py)
      }
    }
    path(p[1],a*.14,14)
    path(p[dark?2:0],a*.78,4.5)
    path(white,a,1.8)
    for(let i=3;i<tips;i+=4)glow(x(i),y*(i/12-1),28,p[1],a*.56)
  }
  function paint(f) {
    const t = f.time/duration
    const {kind,side,seeds} = f
    const p = kind==='thunder' ? violet : kind==='heal' ? spring : side?cinnabar:jade
    const x = f.x*width, y = f.y*height
    const tx = f.tx*width, ty = f.ty*height
    const angle = Math.atan2(ty-y,tx-x)
    const distance = Math.hypot(tx-x,ty-y)/unit
    const dir = tx>=x ? 1:-1
    const miss = kind==='miss', magic = kind==='heal' || kind==='summon'
    const critical = kind==='crit'
    const guard = kind==='guard'
    const upstream = guard ? Math.min(distance*.42,54) : 0
    const wind = fade(t,0,.15,.38)
    ctx.save()
    ctx.translate(x,y)
    ctx.scale(unit,unit)
    if (kind!=='thunder') {
      if(wind>0) {
        glow(0,0,42,p[1],.45*wind)
        glint(0,0,t*.8,24,wind,white)
        ring(out(t/.38)*36,t*2,.8,p,wind,false)
      }
      const dx = (tx-x)/unit - cos(angle)*upstream
      const evade = miss ? (ty>=height*.5 ? -1 : 1) * Math.min(51,height*.26/unit) : 0
      const dy = (ty-y)/unit - sin(angle)*upstream + evade
      const bow = Math.min(distance*.093,height*.19/unit,44) * dir * (y+ty>=height ? -1 : 1)
      ctx.save()
      ctx.rotate(Math.atan2(dy,dx))
      fly(Math.hypot(dx,dy), miss ? bow*.12 : bow,p,t,kind)
      ctx.restore()
    }
    ctx.restore()

    ctx.save()
    ctx.translate(tx,ty)
    ctx.scale(unit,unit)
    if(kind==='thunder')lightning(t,ty/unit,p,seeds)
    if (guard && t>.2) {
      const a = fade(t,.2,.38,1)
      ring(64*out((t-.2)/.22),t*.82,.84,gold,a,true)
      ctx.translate(-cos(angle)*upstream,-sin(angle)*upstream)
    }
    const age = clamp((t-contact)/(1-contact))
    if (age>0 && miss) {
      ctx.rotate(angle)
      for(const i of [-1,0,1]){
        ctx.beginPath()
        ctx.ellipse(0,0,63*out(age),46+6*i,-.22,PI+.09+i*.2,tau-.18+i*.2)
        path(i===0?p[1]:p[dark?2:0],fade(age,0,.16,1),i===0?2.5:1)
      }
    } else if (age>0) {
      const hit = fade(age,0,.12,.78)
      const r = out(age)*(critical?116:78)
      glow(0,0,r*1.24,p[1],hit*.58)
      if (kind==='summon') wings(age,p)
      else if (magic) blossom(age,p)
      else {
        if (kind!=='thunder')ctx.rotate(angle)
        ring(r,-age*2,1,p,hit,false)
        if (critical)cut((age-.11)*1.18,PI/3,96,gold)
        if (!guard && kind!=='thunder')cut(age,-PI/3,critical?108:88,p)
        if (kind==='thunder')ring(1.35*r,age*2,.32,p,fade(age,0,.17,1),true)
        glint(0,0,.75*age,hit*(critical?65:44),hit,white)
        glow(0,0,25,white,hit)
      }
      flecks(seeds,age,p,kind)
    }
    ctx.restore()
  }

  function redraw() {
    ctx.clearRect(0,0,width,height)
    dark = night()
    for (const f of active) if (f.time < duration) paint(f)
  }
  function at(elapsed) {
    if (!controlled || paused || destroyed || !active.length || !Number.isFinite(elapsed)) return
    const time = Math.max(0,Math.min(elapsed,duration))
    // 余韵散尽时只清一次屏，保留起手参数使向前拖回时仍能逐帧复现。
    if (active.every(f=>f.time===time)) return
    for (const f of active) f.time = time
    redraw()
  }
  function tick(now) {
    frame = null
    if (controlled || destroyed || paused) return
    for (let i=active.length-1;i>=0;i--) {
      const effect = active[i]
      effect.time += Math.max(0,now-effect.last)
      effect.last = Math.max(effect.last,now)
      if (effect.time>=duration) active.splice(i,1)
    }
    redraw()
    schedule()
  }
  function schedule() {
    if (frame===null && !controlled && !paused && !destroyed && active.length) frame = requestAnimationFrame(tick)
  }
  function clear() {
    if (frame!==null) cancelAnimationFrame(frame)
    frame = null
    controlled = false
    active.length = 0
    ctx.clearRect(0,0,width,height)
  }
  function resize(w,h) {
    if (destroyed) return
    if (w<=0 || h<=0) { clear(); width = height = 0; return }
    const dpr = Math.min(window.devicePixelRatio||1,2.5,Math.sqrt(2700000/(w*h)))
    const backingWidth = Math.max(1,Math.round(w*dpr)), backingHeight = Math.max(1,Math.round(h*dpr))
    if (w===width && h===height && canvas.width===backingWidth && canvas.height===backingHeight) return
    width = w
    height = h
    const grid=canvas.parentElement?.dataset.shape==='siege'
    unit = Math.min(grid ? .66 : 1.23,Math.max(.45,Math.min(width/630,height/185)))
    canvas.width = backingWidth
    canvas.height = backingHeight
    ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0)
    ctx.lineJoin = ctx.lineCap = 'round'
    redraw()
  }
  function strike({from,to,kind='hit',side=0,controlled:external=false}) {
    if (destroyed || paused || reduced.matches || !from || !to) return
    const [x,y] = from, [tx,ty] = to
    if (![x,y,tx,ty].every(Number.isFinite)) return
    if (!width || !height) resize(canvas.clientWidth,canvas.clientHeight)
    if (!width || !height) return
    if (controlled !== external) clear()
    controlled = external
    const random = noise(x*31+y*197+tx*919+ty*1703+kind.length)
    const count = kind==='crit' || kind==='thunder' ? 30 : 18
    const seeds = Array.from({length:count},()=>[random(),random(),random(),random()])
    if (active.length>=6) active.shift()
    active.push({x:x/width,y:y/height,tx:tx/width,ty:ty/height,kind,side,seeds,time:0,last:controlled?0:performance.now()})
    schedule()
  }
  function pause(value) {
    if (destroyed || !!value===paused) return
    paused = !!value
    if (paused) {
      if (frame!==null) cancelAnimationFrame(frame)
      frame = null
    } else if (!controlled) {
      const now = performance.now()
      for(const f of active) f.last = now
      schedule()
    }
  }
  function onResize() { resize(canvas.clientWidth,canvas.clientHeight) }
  const observer = new ResizeObserver(([entry])=>resize(entry.contentRect.width,entry.contentRect.height))
  observer.observe(canvas)
  // 正文组件可能随楼层滚动被移除，由元素观察器处理尺寸，不让全局监听保留旧楼。
  if(!embedded){
    reduced.addEventListener('change',clear)
    window.addEventListener('resize',onResize)
  }
  function destroy() {
    if (destroyed) return
    destroyed = true
    clear()
    observer.disconnect()
    reduced.removeEventListener('change',clear)
    window.removeEventListener('resize',onResize)
  }
  return {strike,at,pause,clear,destroy}
}

export function drawFight(root,report,writeDraft,scrollToLoot,previews){
const $=id=>root.querySelector('#'+id)

const el=(tag,cls,text)=>{
  const n=document.createElement(tag)
  if(cls)n.className=cls
  if(text!=null)n.textContent=text
  return n
}
const fmt=value=>value.toLocaleString('zh-CN')
const icon=name=>{
  const ns='http://www.w3.org/2000/svg'
  const svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use')
  svg.setAttribute('class','icon')
  svg.setAttribute('aria-hidden','true')
  use.setAttribute('href','#'+name)
  svg.append(use)
  return svg
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const fx=createSwordFX($('fx'),true)
const modes=['result','replay','text']
let c,book,view,index=0,move=0,speed=1,playing=false,finished=false,still=false
let stepOnly=false,byMove=false
let timer=0,last=0,elapsed=0,arrived=false,sequence=[],fighters=new Map()
const clamp=(value,max)=>Math.max(0,Math.min(Number.isInteger(value)?value:0,max))
const phases={hit:'命中',miss:'未命中',crit:'暴击',guard:'格挡',heal:'恢复',summon:'出战',thunder:'落雷',other:''}

function save(){}
function clearEffects(){fx.clear()
  $('impact').replaceChildren()
  for(const {node} of fighters.values())node.classList.remove('struck','casting','aimed')
}

function verdict(){
  if(c.pending)return '求饶待复'
  if(c.ending?.结束原因==='求饶获准')return '求饶获准'
  if(c.ending?.结束原因==='停战')return '停战'
  const race=sequence.flat().findLast(e=>e.action==='escape')
  if(race&&c.teams.length===2){
    const escaped=book.final.some(p=>p.name===race.actor&&p.status==='脱战')
    if(escaped||race.result==='失败'&&!c.ended)return race.skill
  }
  if(!c.ended&&c.stopReason==='有单位离场')return '交锋暂歇'
  return book.reason
}

function chaseScore(event){
  const pair=el('div','race')
  const top=Math.max(1,event.run,event.chase)
  for(const [name,role,score] of [[event.actor,'逃跑',event.run],[event.target,'追击',event.chase]]){
    const track=el('div','runner')
    const value=el('b','',score.toLocaleString('zh-CN',{maximumFractionDigits:2}))
    value.title=String(score)
    track.append(el('span','',shownName(name)+' · '+role),value,el('i'))
    track.style.setProperty('--distance',Math.max(0,score/top)*100+'%')
    pair.append(track)
  }
  return pair
}

function pleaButton(action,plea){
  const b=el('button','branch',action+'求饶')
  b.type='button'
  const scope=plea.求饶范围==='全队'?'代表全队':'为自己'
  const decision=action==='接受'?'，同意停战。':'，继续战斗。'
  const line='我'+action+plea.求饶者+scope+'提出的求饶'+decision
  b.dataset.sentence=line
  b.onclick=()=>writeDraft(line)
  return b
}
function renderSettlement(){
  const strip=$('settlement')
  strip.replaceChildren()
  const actions=sequence.flat()
  const race=actions.findLast(e=>e.action==='escape')
  const plea=c.pending||c.previousPending
  if(!plea&&c.teams.length>=12&&c.stopReason==='有单位离场'){
    const gone=book.final.filter(p=>/死亡|脱战|落败|被俘获|认输/.test(p.status))
    if(gone.length){
      const line=el('div','retired')
      line.append(icon('flag'),el('strong','',gone.map(p=>p.name+' '+p.status).join('、')),el('span','','本轮暂停，战斗未结束'))
      strip.append(line)
    }
  }
  if(plea){
    const line=el('div','parley')
    const scope=plea.求饶范围==='全队'?'代表全队':'为自己'
    const actor=plea.求饶者
    const desc=el('div')
    const title=c.pending?actor+scope+'求饶':
      c.event==='拒绝求饶'?'你拒绝了'+actor+'的求饶':c.event==='接受求饶'?'你接受了'+actor+'的求饶':actor+scope+'求饶'
    desc.append(el('strong','',title))
    const status=c.pending?'战斗暂停，等你回应':c.ending?.结束原因==='求饶获准'?'各方同意，交锋结束':
      actions.filter(e=>e.actor===actor&&(['interfere','escape','exit'].includes(e.action)||e.skill==='流血')).map(e=>e.skill+e.value).join(' → ')
    desc.append(el('span','',status))
    line.append(icon('flag'),desc)
    if(c.pending){
      const choices=el('div','branches')
      choices.append(el('span','','填入输入栏'),pleaButton('接受',plea),pleaButton('拒绝',plea))
      line.append(choices)
    }
    strip.append(line)
  }
  if(race&&Number.isFinite(race.run)&&Number.isFinite(race.chase)){
    const line=el('div','pursuit')
    line.append(chaseScore(race))
    const end=actions.some(e=>e.action==='exit'&&e.actor===race.actor&&e.status==='脱战')
    line.append(el('span','ruling',end?race.actor+'已脱战':race.skill))
    strip.append(line)
  }
  // 只有最后一轮里明列的本人成长可以展示，不从新档倒推。
  const gains=book.frames.at(-1)?.raw.split(/\r?\n【战后技艺成长】\r?\n/)[1]
  if(gains){
    const growth=el('div','growth')
    growth.append(icon('roll'),el('strong','','战后技艺成长'),el('span','',gains.trim()))
    strip.append(growth)
  }
  strip.hidden=!strip.childElementCount

}

function portrait(person){
  const face=el('span','portrait')
  face.setAttribute('aria-hidden','true')
  if(person.kind){
    const def=person.kind==='阵法'?{...person,kind:'功法',类型:'阵法'}:person
    if(window.RemakeIcons)face.innerHTML=RemakeIcons.icon(def,{size:44})
    if(!face.firstChild)face.append(icon(person.kind==='阵法'?'guard':'summon'))
    if(person.kind==='灵兽'||person.kind==='傀儡')RemakeCompanionArt.mount(face,person,'100%')
    return face
  }
  const mat=el('span','mat')
  face.append(mat)
  const saved=person.portrait
  const sample=previews.get(person.name)
  const src=person.avatar||saved?.image||saved?.src||sample?.getAttribute('src')
  function fallback(){
    mat.replaceChildren()
    mat.classList.add(person.sex==='女'?'woman':'man')
  }
  if(!src){fallback();return face}
  const img=new Image()
  img.alt=''
  img.draggable=false
  img.onerror=fallback
  if(!person.avatar&&saved?.crop?.avatar){
    // 山河人物志保存相对于可拖动余量的 x、y 和缩放。
    const {x,y,z}=saved.crop.avatar
    const pos=x+'% '+y+'%'
    Object.assign(img.style,{objectPosition:pos,transformOrigin:pos,transform:'scale('+z+')'})
  }else if(!person.avatar&&saved?.image&&saved.w&&saved.h&&saved.r){
    // 对应开局 frameAvatar，原图圆心和半径按图像像素计算。
    const {w,h,x,y,r}=saved
    Object.assign(img.style,{width:(50*w/r)+'%',height:'auto',left:'50%',top:'50%',transform:'translate('+(-100*x/w)+'%,'+(-100*y/h)+'%)'})
  }else if(!person.avatar&&!saved&&sample?.dataset.eye){
    const [x,y,z]=sample.dataset.eye.split(' ').map(Number)
    Object.assign(img.style,{width:z*100+'%',height:'auto',left:'50%',top:'45%',transform:'translate('+(-x)+'%,'+(-y)+'%)'})
  }
  mat.append(img)
  img.src=src
  return face
}
function makeUnit(person,slot,mini=false){
  const formation=person.kind==='阵法'
  const node=el('div',mini?'unit companion':'unit fighter')
  const side=Number(person.team.replace('队伍',''))-1
  node.dataset.side=side
  const meta=el('div','readout')
  const name=el('div','name')
  const team=el('span','team',person.kind||person.team)
  const title=el('strong','',person.name)
  const state=el('span','state')
  const bar=el('div','bar')
  bar.setAttribute('aria-hidden','true')
  bar.append(el('i','trail'),el('i','hp'))
  const values=el('div','counts')
  if(!mini&&c.teams.length>3)name.append(title,state)
  else name.append(team,title,state)
  meta.append(name,bar,values)
  node.append(portrait(person),meta)
  if(formation)node.classList.add('formation')
  const record={node,bar,values,state,person,slot,side}
  fighters.set(formation?person.id:person.name,record)
  return node
}
function paintTeams(){
  fighters.clear()
  const siege=c.teams.length>3
  const solos=siege&&new Set(c.teams.map(p=>p.team)).size===c.teams.length
  $('stage').dataset.layout=solos?'solo':'group'
  $('stage').dataset.shape=siege?'siege':c.teams.length===3?'trio':'duel'
  const teams=$('teams'),groups=new Map(),homes=new Map()
  teams.replaceChildren()
  c.teams.forEach((person,slot)=>{
    if(siege&&!groups.has(person.team)){
      const group=el('section','squad')
      group.dataset.side=Number(person.team.replace('队伍',''))-1
      const badge=el('h3','',solos?person.team.replace('队伍',''):person.team)
      badge.setAttribute('aria-label',person.team)
      group.append(badge)
      groups.set(person.team,group)
      teams.append(group)
    }
    const home=el('section','camp')
    home.setAttribute('aria-label',person.name+'与所属单位')
    home.dataset.owner=person.name
    home.dataset.side=Number(person.team.replace('队伍',''))-1
    home.append(makeUnit(person,slot))
    homes.set(person.name,home)
    ;(groups.get(person.team)||teams).append(home)
  })
  // 按主人或维持者归组。共持的阵只画一次，避免将一座阵算成多份。
  for(const unit of [...c.allies,...(c.formations||[])]){
    const owners=unit.kind==='阵法'?(unit.owners||[]):[unit.owner]
    const home=owners.length===1?homes.get(owners[0]):null
    const mini=makeUnit(unit,fighters.get(owners[0])?.slot,true)
    const label=owners.filter(Boolean).join('、')
    mini.dataset.owner=label
    if(home){
      home.append(mini)
    }else{
      const shared=el('section','shared')
      const slots=owners.map(name=>fighters.get(name)?.slot).filter(Number.isInteger)
      if(slots.length>1&&slots.length===owners.length&&!siege){
        const first=Math.min(...slots),last=Math.max(...slots)
        // 三人时每席占三成，席间空半成。双人和三人均按实际维持者位置连线。
        shared.classList.add('linked')
        const span=30+35*(last-first)
        shared.style.setProperty('--join',c.teams.length===2?'18%':(15/span*100)+'%')
        shared.style.setProperty('--left',first*35+'%')
        shared.style.setProperty('--right',(c.teams.length-1-last)*35+'%')
        for(const owner of owners)homes.get(owner)?.classList.add('maintaining')
      }
      shared.append(el('span','holders',label?label+(owners.length>1?' 共持':''):'归属未明'),mini)
      ;(groups.get(unit.team)||teams).append(shared)
    }
  }
}
function setHp(rec,hp,max,status='',structure=false){
  const {bar,node,state,values,person}=rec
  const ready=Number.isFinite(hp)&&max>0
  const ratio=ready?hp/max:0
  const mark=status||''
  node.classList.toggle('fallen',/死亡|落败|收回|离场|逃离|脱战|认输|被俘获|阵破/.test(mark))
  node.classList.toggle('low',ready&&ratio<=.25)
  const kind=person.kind==='阵法'?'灵气':structure||person.kind==='傀儡'?'结构':'气血'
  bar.style.setProperty('--hp',hp>0&&ready?'max(2px,'+(ratio*100)+'%)':'0%')
  bar.classList.toggle('unknown',!ready)
  state.textContent=mark
  state.hidden=!mark
  values.replaceChildren(el('span','pool',kind))
  if(ready)values.append(el('b','',fmt(hp)),el('span','max','/ '+fmt(max)))
  else values.append(el('span','max','待结算'))
  node.setAttribute('aria-label',[person.team,node.dataset.owner,person.kind,person.name,mark,values.textContent].filter(Boolean).join('，'))
}
function combinedStatus(final,end){
  const parts=[final?.status,end?.status].filter(Boolean).flatMap(s=>s.split('·'))
  return [...new Set(parts)].join(' · ')
}
function resultUnits(){
  const last=book.frames.at(-1)?.units??[]
  for(const [name,rec] of fighters){
    if(rec.person.kind==='阵法'){
      const field=book.frames.at(-1)?.formations?.find(f=>f.id===name)
      setHp(rec,field?.mp,field?.max,field?.status)
      continue
    }
    const final=book.final.find(u=>u.name===name)
    const end=last.find(u=>u.name===name)
    const u=final||end
    setHp(rec,u?.hp,u?.max,combinedStatus(final,end),u?.structure)
  }
}
// 多队结算时状态字数骤增。用完整排版测出各行所需的高度，再恢复到当前招式。
let gridWidth=0
function fitSquads(){
  if(view!=='replay'||c.teams.length<=3||!$('teams').clientWidth)return
  gridWidth=$('teams').clientWidth
  const rows=[...fighters.values()].filter(rec=>!rec.person.kind)
  const was=rows.map(({state})=>state.textContent)
  for(const {node} of rows)node.style.removeProperty('--row-height')
  const heights=rows.map(({node})=>Math.ceil(node.getBoundingClientRect().height))
  // 各轮可能先中毒、后落败。只量最终状态会低估中途换行。
  const full=heights.slice()
  for(const frame of book.frames){
    for(const {state,person} of rows){
      const final=frame===book.frames.at(-1)?book.final.find(u=>u.name===person.name):null
      state.textContent=combinedStatus(final,frame.units.find(u=>u.name===person.name))
      state.hidden=!state.textContent
    }
    rows.forEach(({node},i)=>{full[i]=Math.max(full[i],Math.ceil(node.getBoundingClientRect().height))})
  }
  rows.forEach(({state,node},i)=>{
    state.textContent=was[i]
    state.hidden=!was[i]
    node.style.setProperty('--row-height',full[i]+'px')
  })
}
new ResizeObserver(()=>{
  if($('teams').clientWidth!==gridWidth)fitSquads()
}).observe($('teams'))
function showResult(){
  clearEffects()
  $('stage').classList.remove('frozen')
  $('result').textContent=verdict()
  $('duration').textContent=book.duration?'历时 '+book.duration+' 秒':'不计时'
  resultUnits()
  const brief=$('brief')
  brief.replaceChildren()
  const wild=c.teams.filter(p=>p.kind).length
  const facts=[c.spectator?'观战':'参战',new Set(c.teams.map(u=>u.team)).size+' 队 '+(c.teams.length-wild)+' 人']
  if(wild)facts.push('野外单位 '+wild)
  if(c.allies.length)facts.push('随行 '+c.allies.length)
  if(c.formations?.length)facts.push('阵法 '+c.formations.length)
  renderSettlement()
  if(c.ending?.胜方)facts.push(c.ending.胜方+'胜')
  else if(c.ending?.结束原因==='停战')facts.push('双方停战')
  else if(book.reason==='达到轮数')facts.push('交锋未止')
  else if(book.reason==='玩家重伤')facts.push('暂停待命')
  if(c.teams.length>=12||book.frames.length>=20){
    facts.push(sequence.flat().length+' 式',c.panel.rounds.join('\n').split('\n').length+' 行轮报')
  }
  for(const fact of facts)brief.append(el('span','',fact))
  $('watch').lastChild.textContent=book.duration?'战斗回放':'回看交涉'
}
function rawText(){
  const v=$('which').value
  const text=v==='all'?c.panel.rawText:book.frames[Number(v)].raw
  $('raw').textContent=text
  $('raw').scrollTop=0
  $('lines').textContent=text.split('\n').length+' 行'
  $('toFrame').textContent=v==='all'?'从头回放':'回放此轮'
  save()
}
function mode(target,start=false){
  stop()
  clearEffects()
  detail(false)
  view=target
  $('scroll').dataset.mode=view
  for(const b of $('views').children)b.setAttribute('aria-pressed',String(b.dataset.view===view))
  $('visual').hidden=view==='text'
  $('settlement').hidden=true
  $('player').hidden=view!=='replay'
  $('summary').hidden=view!=='result'
  if($('summary').hidden&&root.getRootNode().activeElement===$('watch'))$('views').children[1].focus({preventScroll:true})
  $('transcript').hidden=view!=='text'
  if(view==='result'){
    for(const {node} of fighters.values())node.style.removeProperty('--row-height')
    showResult()
  }
  if(view==='text')rawText()
  if(view==='replay'){
    if(c.teams.length>3)updateReadings(0)
    fitSquads()
    seek(index,move,start)
  }
  save()
}

function loadCase(sample,target="result",at=-1,step=-1){

c=sample
  book=parseBattle(c)
  sequence=book.frames.map(f=>f.events.length?f.events:[{kind:'other',skill:'轮末',actor:'',target:'',value:'',text:f.raw}])
  index=clamp(at,book.frames.length-1)
  move=clamp(step,sequence[index].length-1)

$('place').textContent=book.title
  $('battleType').textContent=c.battleType
  $('which').replaceChildren(new Option('完整战报','all'),...book.frames.map((f,i)=>new Option(f.label||'第 '+(i+1)+' 轮',String(i))))
  if(at>=0)$('which').value=String(index)
  // 单轮混战也能直接跳向任意一式。跨轮时，整条时间轴用于定位回合。
  byMove=sequence.length===1
  const total=byMove?sequence[0].length:sequence.length
  const unit=byMove?'式':'轮'
  for(const [id,label] of [['back','上一'],['forward','下一']]){
    $(id).title=label+unit
    $(id).setAttribute('aria-label',label+unit)
  }
  $('cursor').setAttribute('aria-label',byMove?'定位招式':'定位回合')
  $('cursor').disabled=total===1
  $('cursor').max=total
  $('ticks').replaceChildren(...Array.from({length:total},()=>el('i')))
  $('track').classList.toggle('single',total===1)
  $('track').classList.toggle('dense',total>24)
  paintTeams()

drawTrend()
  mode(target,false)
}

// 只使用已知的轮前快照与明确的实扣。遇到交涉或未记录的被动效果，以轮末原文为准。
function updateReadings(count){
  const frame=book.frames[index]
  const prev=index?book.frames[index-1].units:[...c.teams,...c.allies]
  const end=count>=sequence[index].length
  if(end&&index===book.frames.length-1)return resultUnits()
  for(const [name,rec] of fighters){
    if(rec.person.kind==='阵法'){
      const source=end?frame.formations:index?book.frames[index-1].formations:c.formations
      const field=source?.find(f=>f.id===name)
      const event=end?null:sequence[index].slice(0,count).findLast(e=>e.target===name&&e.remaining!=null)
      setHp(rec,event?.remaining??field?.mp,field?.max,event?.status??field?.status)
      continue
    }
    const stop=frame.units.find(u=>u.name===name)
    const initial=prev.find(u=>u.name===name)
    if(end&&stop){setHp(rec,stop.hp,stop.max,stop.status,stop.structure);continue}
    let hp=initial?.hp
    for(const event of sequence[index].slice(0,count)){
      if(event.target===name&&event.value&&initial)hp+=Number(event.value.replace('−','-'))
    }
    const exit=sequence[index].slice(0,count).findLast(e=>e.target===name&&isDeparture(e))
    setHp(rec,hp,initial?.max,exit?.status||exit?.skill||initial?.status||initial?.离场,initial?.structure)
  }
}
function aim(rec){
  const container=$('stage').getBoundingClientRect()
  if(!rec)return [container.width*.5,container.height*.18]
  const face=rec.node.querySelector('.portrait')
  const p=(face.offsetWidth?face:rec.node).getBoundingClientRect()
  return [p.x-container.x+p.width/2,p.y-container.y+p.height/2]
}
function strike(event){
  if(still||reduced.matches||event.kind==='other')return
  const source=fighters.get(event.actor),dest=fighters.get(event.target)
  if(!dest)return
  const to=aim(dest)
  const from=event.kind==='thunder'?[to[0]-25,0]:aim(source)
  const kind=event.kind
  fx.strike({from,to,kind,controlled:true,side:source?.side%2||0})
}
function impact(event){
  const rec=fighters.get(event.target)
  if(!rec||event.kind==='other')return
  if(!still&&!reduced.matches&&event.kind!=='miss')rec.node.classList.add('struck')
  const value=event.value
  const caption=event.kind==='crit'?'暴击 '+value:value||phases[event.kind]
  if(!caption)return
  if(still||reduced.matches)return
  const n=el('div','float '+event.kind,caption)
  $('impact').replaceChildren(n)
  placeImpact(rec,n)
}
function placeImpact(rec,n){
  const [x,y]=aim(rec)
  const w=$('stage').clientWidth
  const edge=n.offsetWidth*.56+6
  const gap=rec.person.kind?35:c.teams.length>3?20:w<540?28:52
  n.style.left=Math.max(edge,Math.min(w-edge,x))+'px'
  n.style.top=Math.max(n.offsetHeight+7,y-gap)+'px'
}
new ResizeObserver(()=>{
  const n=$('impact').firstChild
  if(n&&view==='replay')placeImpact(fighters.get(sequence[index][move].target),n)
}).observe($('stage'))
// 只描当楼所列的轮末气血。没有上一轮记录的单位不向前补线。
function drawTrend(){
  const long=book.frames.length>=4
  $('track').classList.toggle('history',long)
  $('trend').replaceChildren()
  $('track').title=long?'拖动定位 · 折线按阵营颜色标示各轮结束时的气血比例':byMove?'拖动定位招式':'拖动定位回合'
  if(!long)return
  for(const person of c.teams){
    const curve=document.createElementNS('http://www.w3.org/2000/svg','polyline')
    const points=[]
    for(const [i,f] of book.frames.entries()){
      const u=f.units.find(x=>x.name===person.name)
      if(!u?.max)break
      points.push([1000*i/(book.frames.length-1),44-40*u.hp/u.max])
    }
    curve.setAttribute('points',points.join(' '))
    curve.setAttribute('vector-effect','non-scaling-stroke')
    curve.dataset.side=fighters.get(person.name).side
    $('trend').append(curve)
  }
}
function drawDetail(event){
  const roll=event.text.match(/d20\((\d+)\)([^=\s]*)=(\d+) 对 d20\((\d+)\)([^=\s]*)=(\d+)，(未命中|命中|暴击)/)
  $('rolls').replaceChildren()
  $('rolls').hidden=!roll
  if(event.action==='escape'&&event.target&&Number.isFinite(event.run)){
    $('rolls').hidden=false
    $('rolls').append(chaseScore(event))
  }
  if(roll){
    const die=i=>{
      const side=el('span','roll')
      side.append(el('b','die',roll[i]),el('span','',roll[i+1]+' = '+roll[i+2]))
      return side
    }
    $('rolls').append(die(1),el('strong','',roll[7]),die(4))
  }
  $('evidence').textContent=event.text
}
function detail(open){
  $('detail').hidden=!open
  $('judge').setAttribute('aria-expanded',String(open))
  $('judge').lastChild.textContent=open?'合上':'细看'
  if(open){
    if(playing)pause()
    drawDetail(sequence[index][move])
  }
}
$('judge').onclick=()=>{detail($('detail').hidden);save()}
function checkRail(){
  const row=$('moves')
  if(!row.clientWidth)return
  $('earlier').disabled=row.scrollLeft<=2
  $('later').disabled=row.scrollLeft+row.clientWidth>=row.scrollWidth-2
}
for(const [i,side] of ['earlier','later'].entries()){
  $(side).onclick=()=>{
    const row=$('moves')
    row.scrollBy({left:(i?1:-1)*row.clientWidth*.82,behavior:still||reduced.matches?'instant':'smooth'})
  }
}
$('moves').addEventListener('scroll',checkRail,{passive:true})
new ResizeObserver(()=>{
  if(view==='replay'&&$('moves').clientWidth)markMove()
}).observe($('moves'))

// 未收录公开图样的判定和状态保留原有标记，不按名字猜测品质或五行。
function techniqueIcon(event,size){
  const def=c.images?.[event.skill]??(event.skill==='机体攻击'?c.allies.find(p=>p.kind==='傀儡'&&p.name===event.actor):null)
  return def&&window.RemakeIcons?RemakeIcons.icon(def,{size}):''
}
const shownName=key=>fighters.get(key)?.person.name??key
// 离场通知的行动者可能是出手者，真正落败的是通知中点名的目标。
function isDeparture(event){
  return event.action==='exit'||(event.kind==='other'&&/^(死亡|落败|被俘获|逃离|收回)$/.test(event.skill))
}
function isNotice(event){
  return event.target&&(isDeparture(event)||event.kind==='other'&&event.skill.startsWith('获得'))
}
function describe(event){
  const label=event.skill||phases[event.kind]||'轮末'
  const nodes=[]
  const subject=isNotice(event)?event.target:event.actor
  if(subject)nodes.push(el('span','actor',shownName(subject)))
  const technique=el('strong','technique',label)
  technique.insertAdjacentHTML('afterbegin',techniqueIcon(event,32))
  nodes.push(technique)
  if(event.target&&event.target!==subject&&event.kind!=='summon'){
    nodes.push(el('span','target',(event.action==='escape'?'追击者 · ':'→ ')+shownName(event.target)))
  }
  const pool=fighters.get(event.target)?.person.kind==='傀儡'?'结构':event.resource
  if(event.value)nodes.push(el('b',event.kind==='heal'?'restore':'loss',(event.kind==='crit'?'暴击 ':'')+pool+' '+event.value+(event.status?' · '+event.status:'')))
  else if(event.kind==='miss')nodes.push(el('b','miss','未命中'))
  $('action').replaceChildren(...nodes)
  if(!$('detail').hidden)drawDetail(event)
}
function sync(){
  $('reviewEnd').hidden=!finished
  const end=finished?'重新播放':playing?'暂停':'播放'
  $('playing').setAttribute('aria-label',end)
  $('playing').title=end
  $('playing').replaceChildren(icon(finished?'again':playing?'stop':'play'))
  $('player').dataset.state=playing?'playing':finished?'done':'paused'
  $('stage').classList.toggle('frozen',!playing)
  syncPosition()
}
function syncPosition(){
  const pos=byMove?move:index,total=Number($('cursor').max)
  $('back').disabled=!pos
  $('forward').disabled=pos===total-1
  $('clock').textContent=total===1&&!book.duration?'交涉':(pos+1)+'/'+total+(byMove?' 式':' 轮')
  $('cursor').value=pos+1
  $('track').style.setProperty('--at',(100*pos/Math.max(1,total-1))+'%')
  $('cursor').setAttribute('aria-valuetext',byMove?'第 '+(move+1)+' 式 '+sequence[index][move].skill:book.frames[index].label)
}
function rail(){
  $('moves').dataset.frame=c.id+'-'+index
  $('moves').replaceChildren(...sequence[index].map((ev,i)=>{
    const button=el('button','move '+ev.kind)
    button.type='button'
    button.title=ev.text
    const mark=ev.kind==='crit'?'duel':ev.kind!=='other'?ev.kind:
      ({escape:'miss',exit:'right',plea:'flag',mercy:'flag',interfere:'dice',control:'guard'})[ev.action]||'roll'
    button.innerHTML=techniqueIcon(ev,28)
    if(!button.firstChild)button.append(icon(mark))
    const subject=isNotice(ev)?shownName(ev.target):''
    button.append(el('span','',ev.skill),el('b','',subject||ev.value||phases[ev.kind]||''))
    const words=subject?[subject,ev.skill]:[shownName(ev.actor),ev.skill,shownName(ev.target),ev.value||phases[ev.kind]]
    button.setAttribute('aria-label',words.filter(Boolean).join(' '))
    button.onclick=()=>seek(index,i,!still&&!reduced.matches,true)
    return button
  }))
}
function markMove(){
  const row=$('moves')
  ;[...row.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===move)))
  const btn=row.children[move],left=btn.offsetLeft-row.scrollLeft
  if(left<2||left+btn.offsetWidth>row.clientWidth-2)row.scrollLeft=btn.offsetLeft-(row.clientWidth-btn.offsetWidth)/2
  checkRail()
}
function progress(){
  const ratio=Math.min(1,elapsed/perMove)
  $('moves').children[move].style.setProperty('--fraction',(ratio*100)+'%')
}
function beginMove(animate){
  elapsed=0
  arrived=!animate
  clearEffects()
  const event=sequence[index][move]
  describe(event)
  $('result').textContent=book.duration?book.frames[index].label:'轮间交涉'
  $('duration').textContent=book.duration?(move+1)+' / '+sequence[index].length+' 式':'不计时'
  syncPosition()
  markMove()
  updateReadings(move+(arrived?1:0))
  const actor=fighters.get(event.actor)
  if(actor)actor.node.classList.add('casting')
  const target=fighters.get(event.target)
  if(target&&target!==actor)target.node.classList.add('aimed')
  if(animate)strike(event)
  progress()
}
const perMove=1600
function tick(now){
  if(!playing)return
  if(!$('scroll').isConnected||document.hidden){pause();return}
  elapsed+=Math.max(0,Math.min(150,now-last))*speed
  if(stepOnly)elapsed=Math.min(elapsed,405)
  fx.at(elapsed)
  last=now
  if(!arrived&&elapsed>=315){
    arrived=true
    updateReadings(move+1)
    impact(sequence[index][move])
  }
  progress()
  if(stepOnly&&elapsed>=405){
    stepOnly=false
    pause()
    return
  }
  if(elapsed>=perMove){
    if(move+1<sequence[index].length)move++
    else if(index+1<sequence.length){index++;move=0;rail()}
    else{
      finished=true
      stop()
      clearEffects()
      $('duration').textContent='回放完毕'
      $('result').textContent=verdict()
      $('reviewEnd').textContent=c.pending?'查看求饶':c.panel.loot?'查看战场遗留':'查看战果'
      sync()
      save()
      return
    }
    beginMove(true)
  }
  timer=requestAnimationFrame(tick)
}
function stop(){
  cancelAnimationFrame(timer)
  playing=false
  fx.pause(true)
}
function pause(){
  stepOnly=false
  stop()
  sync()
  save()
}
function resume(){
  if(finished){seek(0,0,true);return}
  fx.pause(false)
  playing=true
  if(!elapsed)beginMove(true)
  last=performance.now()
  timer=requestAnimationFrame(tick)
  sync()
}
function seek(round,step,run,single=false){
  stop()
  stepOnly=single
  finished=false
  elapsed=0
  index=clamp(round,sequence.length-1)
  move=clamp(step,sequence[index].length-1)
  if($('moves').dataset.frame!==c.id+'-'+index){
    rail()
  }
  if(run)resume()
  else{beginMove(false);sync()}
  save()
}
function startReplay(){
  index=move=0
  mode('replay',true)
}

for(const btn of $('views').children)btn.onclick=()=>{
  const next=btn.dataset.view
  if(view===next)return
  if(next==='text')$('which').value=view==='replay'?String(index):'all'
  if(next==='replay'){
    index=view==='text'&&$('which').value!=='all'?Number($('which').value):0
    move=0
  }
  mode(next,next==='replay')
}
$('reviewEnd').onclick=()=>{
  if(c.panel.loot){scrollToLoot(true);return}
  $('views').firstElementChild.focus({preventScroll:true})
  mode('result')
}
$('playing').onclick=()=>playing?pause():resume()
function locate(pos,run){
  if(byMove)seek(0,pos,run)
  else seek(pos,0,run)
}
$('back').onclick=()=>locate((byMove?move:index)-1,playing)
$('forward').onclick=()=>locate((byMove?move:index)+1,playing)
$('cursor').oninput=()=>locate(Number($('cursor').value)-1,false)
$('watch').onclick=()=>{ $('views').children[1].focus({preventScroll:true});startReplay() }
function setSpeed(rate){
  speed=[.5,1,2].includes(rate)?rate:1
  for(const option of $('speed').children){
    option.setAttribute('aria-pressed',String(Number(option.dataset.rate)===speed))
  }
  $('stage').style.setProperty('--rate',speed)
}
for(const option of $('speed').children)option.onclick=()=>{
  setSpeed(Number(option.dataset.rate))
  save()
}
$('which').onchange=rawText
$('toFrame').onclick=()=>{
  index=$('which').value==='all'?0:Number($('which').value)
  move=0
  $('views').children[1].focus({preventScroll:true})
  mode('replay',true)
}

$('scroll').addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!$('detail').hidden){
    detail(false)
    save()
    $('judge').focus({preventScroll:true})
  }else if(e.key==='Escape'&&view!=='result'){
    $('views').children[0].focus({preventScroll:true})
    mode('result')
  }
})

loadCase(report)
return {state:()=>({view,index,move,speed,detail:!$('detail').hidden,which:$('which').value}),

restore(s){setSpeed(s.speed);index=clamp(s.index,sequence.length-1);move=clamp(s.move,sequence[index].length-1);

$('which').value=s.which;mode(s.view);if(s.view==='replay'&&s.detail)detail(true)}}
}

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

// 单人回执用空串表示主角。只有展示层能挂载画稿，回执自身不能指定图片地址。
function avatar(name){
  const frame=document.createElement('span')
  frame.className='cv-avatar'
  frame.dataset.person=name
  frame.dataset.seal=Array.from(name)[0]||'修'
  frame.setAttribute('role','img')
  frame.setAttribute('aria-label',(name||'主角')+'头像')
  return frame
}
function paint(frame,src,x=50,y=50,zoom=1){
  const img=new Image()
  img.alt=''
  img.draggable=false
  img.onerror=()=>img.remove()
  if(zoom!==1)Object.assign(img.style,{
    width:zoom*100+'%',height:'auto',left:'50%',top:'45%',transform:'translate('+(-x)+'%,'+(-y)+'%)'
  })
  frame.replaceChildren(img)
  if(src)img.src=src
  return img
}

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
  const actor=entry.actor??name
  if(typeof actor==='string')row.append(avatar(actor))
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
return Object.freeze({draw,stop,avatar,paint})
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

export const ArrivalCSS=String.raw`.arrival{
  position:relative;isolation:isolate;margin:clamp(12px,1.9cqi,18px) 0;
  border-block:1px solid var(--thin);background:linear-gradient(90deg,var(--wash),transparent 78%)
}
.arrival:last-child{margin-bottom:0}
.arrival:has(.inset){background:linear-gradient(98deg,var(--wash),transparent 60%)}
.sheetBody>header,.excerpt>header,.again>summary,.personLabel,.intro,.more>summary{display:flex;align-items:center;gap:12px}
.personLabel{gap:8px}
.personLabel b{font:clamp(24px,3.45cqi,31px)/1.24 var(--flow);letter-spacing:.04em}
.personLabel .seal{font-size:12px;flex:none}
.intro{flex:1;flex-wrap:wrap;gap:5px 16px}
.identity{color:var(--soft);font:17px/1.45 var(--kai)}
.arrival .importance{margin-left:auto;flex:none;font-size:15px;line-height:1.36;padding:2px 6px}
.arrival .npcNotes{padding:0;overflow:visible;margin-inline:0;border:0}
.arrival .npcNotes dl{gap:8px}
.arrival .npcNotes dl div{grid-template-columns:4.5em minmax(0,1fr);gap:5px}
.arrival .npcNotes dt{font-size:16px}
.arrival .garment{display:inline-block;max-width:100%;vertical-align:top}
.arrival .sheetBody:not(.update) .npcNotes dl div{grid-template-columns:2.6em minmax(0,1fr)}
.arrival .sheetBody:not(.update) .npcNotes dt{letter-spacing:.16em}
.arrival .npcNotes dd{font:17px/1.55 var(--fang);white-space:pre-line}
.line,.brief,.update,.again>summary{padding:11px clamp(10px,2cqi,20px)}
.brief>header,.again>summary{gap:clamp(10px,2.3cqi,20px)}
.brief>.npcNotes,.update>.npcNotes{margin-top:9px}
.brief .avatar,.again .avatar{width:50px;height:50px}
.medallion{flex:none;cursor:zoom-in;border-radius:50%}
.medallion:focus-visible{outline-offset:4px}
.update{background:linear-gradient(105deg,var(--tint),transparent)}
.update>.npcNotes{padding-block:10px;border-top:1px solid var(--thin)}
.arrival:has(.update){border-top-color:var(--earth)}
.arrival summary{cursor:pointer;list-style:none;touch-action:manipulation}
.arrival summary::-webkit-details-marker{display:none}
.arrival summary:hover{color:var(--red)}
.arrival summary>.ic{width:17px}
.arrival details[open]>summary>.ic{transform:rotate(180deg)}
.again[open]>summary{border-bottom:1px solid var(--rule);padding-block:5px;min-height:40px}
.again[open]>summary :is(.personLabel,.importance,.avatar){display:none}
.again:not([open]) .hideRecall{display:none}
.hideRecall{font-size:16px;margin-left:auto;color:var(--soft)}
.more>summary{min-height:36px;width:fit-content;gap:7px;font:16px var(--kai);color:var(--jade)}
.arrival .more{margin:0 clamp(10px,2cqi,20px) 5px}
.arrival .brief:has(+.more){padding-bottom:4px}
.arrival :is(.inset,.column,.update)+.more,.arrival .more+.more{border-top:1px solid var(--rule)}
.more>.npcNotes{padding:5px 0 10px}
/* 重要与核心共用同一版式。没有配图时用题签。 */
.column{display:grid;grid-template-columns:26% 1fr;gap:3cqi;padding:15px 2cqi}
.column>header{flex-direction:column;align-items:center;justify-content:center;gap:7px;padding-right:2cqi;border-right:1px solid var(--thin)}
.column .importance{margin:0}
.column .excerpt{padding:0 1cqi 0 0}
.column .identity{text-align:center}
.sheetBody.inset{display:grid;grid-template-columns:24% minmax(0,1fr);align-items:start;column-gap:3.2cqi;padding:0;overflow:visible}
.vignette{position:relative;align-self:stretch;min-height:clamp(184px,23.5cqi,226px);max-height:340px}
.vignette .likeness{cursor:zoom-in}
.vignette .likeness>.painting{object-position:50% 14%;width:109%;
  mask-image:linear-gradient(90deg,#000 73%,transparent),linear-gradient(transparent,#000 8%,#000 84%,transparent)}
.lens{position:absolute;left:9px;bottom:10px;border-radius:50%;background:var(--glow);color:var(--soft);display:grid;place-items:center;width:30px;height:30px}
.lens .ic{width:16px}
.excerpt{align-self:center;padding:13px 2cqi 10px 0}
.excerpt>header{padding-bottom:10px;border-bottom:1px solid var(--thin);margin-bottom:11px}
#artwork{padding:0;overflow:visible;border:0;max-width:94vw;max-height:94dvh;background:transparent;color:var(--ink)}
#artwork::backdrop{background:#0a1323da}
#artwork button{border-radius:50%;background:var(--paper);position:absolute;top:10px;right:10px;box-shadow:0 2px 8px var(--shadow)}
#artwork img{display:block;max-width:94vw;max-height:94dvh;object-fit:contain}
html:has(#artwork[open]){overflow:hidden}
@container(max-width:690px){
  .intro{flex-direction:column;align-items:start;gap:3px}
  .sheetBody.inset{grid-template-columns:29% minmax(0,1fr)}
  .sheetBody.inset .intro{gap:5px}
  .inset .vignette{min-height:188px;max-height:280px}
  .arrival .npcNotes dl div{grid-template-columns:4.2em minmax(0,1fr);gap:3px}
  .arrival .npcNotes dt{font-size:15px;letter-spacing:0}
  .arrival .npcNotes dd{font-size:16px}
  .identity{font-size:15px}
  .arrival .importance{font-size:14px}
  .prose{font-size:18px}
  #cases button{font-size:17px;padding:0 .8em}
}
@container(min-width:536px) and (max-width:720px){
  .sheetBody.inset{grid-template-columns:30% 1fr;row-gap:6px}
  .inset .excerpt{display:contents}
  .inset .excerpt>header{align-self:center;margin:0;padding:12px 2cqi 12px 0;border:0}
  .inset .vignette{min-height:152px;height:26cqi}
  .inset .npcNotes{grid-column:1/-1;margin:0 2cqi 12px}
}
@container(max-width:535px){
  #cases{gap:2px;padding:10px 1.8% 7px}
  #cases button{font-size:clamp(14px,4.25cqi,17px);flex:1;min-height:36px;padding:0}
  #cases button:only-child,#cases button:nth-last-child(2):first-child,#cases button:nth-child(2):last-child{max-width:34%}
  #story{padding-inline:4.8cqi}
  .prose{font-size:17px;line-height:1.78;letter-spacing:0}
  .arrival .importance{padding:2px 4px;font-size:13px}
  .brief .avatar,.again .avatar{width:40px;height:40px}
  .brief>header,.again>summary{gap:10px}
  .personLabel{gap:5px}
  .personLabel .seal{font-size:11px}
  .levels{gap:4px}
  .levels button{font-size:clamp(14px,4cqi,16px);padding-inline:.3em}
  .compareBar label{font-size:14px}
  .column{display:block;padding:11px 10px}
  .column>header{flex-direction:row;flex-wrap:wrap;justify-content:start;border:0;border-bottom:1px solid var(--thin);padding:0 0 9px;margin-bottom:10px}
  .column .importance{margin-left:auto}
  .column .identity{order:3;flex:1 0 100%;text-align:left}
  .inset .excerpt{display:contents}
  .sheetBody.inset{grid-template-columns:32% 1fr;column-gap:3cqi;padding-bottom:6px}
  .vignette,.inset .vignette{height:31cqi;min-height:108px}
  .inset .excerpt>header{flex-wrap:wrap;align-self:center;border:0;margin:0;padding:9px 7px 8px 0;gap:5px}
  .sheetBody.inset .intro{flex-basis:100%}
  .inset .importance{margin-left:0}
  .inset .npcNotes{grid-column:1/-1;margin:6px 10px 0}
  .lens{width:23px;height:23px;left:4px;bottom:5px}
}
@media(max-width:560px){
  .mast{flex-wrap:wrap;gap:0 2px;padding-block:6px}
  .mast h1{font-size:24px}
  .mast nav{order:3;flex:1 0 100%;justify-content:space-around;font-size:17px}
  .mast nav button{flex:1}
  .mast nav button[aria-pressed=true]:after{display:block}
  .mast .seal{display:inline-grid}
}
/* 楼内只放随身摘要。完整资料使用人物志的画幅、页签与各页原有样式。 */
.arrival .bio{display:inline-flex;align-items:center;justify-content:flex-start;gap:4px;min-height:30px;font:16px/1.25 var(--kai);color:var(--gold)}
.arrival .bio .ic{width:17px;height:17px}
.arrival .brief .bio{font-size:15px}
.arrival .inset .excerpt>header{flex-wrap:wrap}
.arrival .inset .intro{row-gap:2px}
.arrival .profileLinks{display:flex;align-items:center;flex-wrap:wrap;gap:0 14px}
.arrival .inset .profileLinks{flex-basis:100%}
.arrival .essenceButton{min-height:32px;font-size:16px}
.arrival .essenceStack{display:flex;flex-wrap:wrap;gap:4px 9px}
.arrival .essenceMark{height:19px;width:19px}
.arrival .essenceButton>.ic{color:var(--soft)}
html:has(#inspect[open]){overflow:hidden}
.possessions{display:flex;align-items:center;flex-wrap:wrap;gap:0 4cqi;margin-inline:1.8cqi;padding:1px 3px 2px;border-top:1px solid var(--thin)}
.possessions .collection{gap:6px;font:16px/1.35 var(--kai);color:var(--soft);white-space:nowrap}
.collection>.ic{width:20px;height:20px}
.collection small{color:inherit;font:16px var(--number)}
`

export function drawArrival(panel,esc,icon){

const valley={portraits:{}}

// 只接收本楼人物卡和该位置另行获准使用的画稿。回执 id 不是人物 id。
function arrivalView({panel,picture}){
  if(panel?.type!=='character'||!panel.data?.称呼?.trim())return null
  const {grade,continued,kind,data,history}=panel
  const event=kind==='promotion'?'补录':kind==='return'?'重逢':continued?'结识':'初见'
  const rows=record=>Object.entries(record??{}).filter(([k,v])=>k!=='称呼'&&typeof v==='string'&&v.trim())
  const old=kind==='promotion'?rows(history):[]
  const entries=rows(data)
  const title=entries.find(([k])=>k==='可见身份')?.[1]||''
  const looks=([k])=>k==='外貌'||k==='着装'
  const notes=entries.filter(pair=>pair[0]!=='可见身份'&&!looks(pair))
  const dress=entries.filter(looks).sort(([a],[b])=>Number(a==='着装')-Number(b==='着装'))
  const sparse=!entries.length
  const face=!sparse&&kind!=='promotion'&&picture&&Object.hasOwn(valley.portraits,picture)?picture:null
  // 无画稿时依旧按等级排版。只剩称呼或身份时不强撑出一页空白。
  let layout='brief'
  if(kind==='promotion'&&(entries.length||old.length))layout='update'
  else if(sparse)layout='line'
  else if((grade==='重要人物'||grade==='核心人物')&&dress.length){
    layout=face?'inset':'column'
  }
  return {name:data.称呼,grade,event,title,notes,dress,old,face,layout,returning:kind==='return'&&!sparse}
}
function renderArrival(entry){
  const v=arrivalView(entry)
  if(!v)return ''
  const {name,grade,event,title,notes,dress,old,face,layout,returning}=v
  const who=esc(name), titleText=title?`<span class="identity">${esc(title)}</span>`:''
  const label=`<span class="seal">${event}</span>`
  const identity=`<span class="personLabel"><b>${who}</b>${label}</span>`
  const badge=grade?`<span class="importance" data-level="${esc(grade)}">${esc(grade)}</span>`:''
  const angle=icon('down')
  // 槽位与装备名尽量同行，普通叙述保持原文。
  const lookText=(k,val)=>k==='着装'&&/^[^、:：]{1,4}[:：]/.test(val)
    ?val.split('、').map((s,i,a)=>'<span class="garment">'+esc(s)+(i<a.length-1?'、':'')+'</span>').join('')
    :esc(val)
  const rows=list=>list.length?`<div class="npcNotes"><dl>${list.map(([k,val])=>
    `<div><dt>${esc(k)}</dt><dd>${lookText(k,val)}</dd></div>`).join('')}</dl></div>`:''
  const more=(text,list)=>list.length?`<details class="more"><summary>${text}${angle}</summary>${rows(list)}</details>`:''
  // 登场先看形貌衣着。独立补录仍直接展示本次新增内容，旧档另折。
  const front=layout==='update'?[...dress,...notes]:dress
  const extra=layout==='update'?[]:notes
  const extraLabel=extra.some(([k])=>k==='性格'||k==='行事习惯')?'性格与近况':'更多资料'
  const art=face?valley.portraits[face]:null
  const zoom=`data-key="zoom" aria-label="放大${who}的画像"`
  const round=face?avatar({id:face}):''
  const head=`<div class="intro">${identity}${titleText}</div>${badge}`
  let body
  if(layout==='inset'||layout==='column'){
    const painting=layout==='inset'
    const side=painting?`<div class="vignette"><button class="likeness" type="button" ${zoom}>
      ${imageTag(art,'','painting')}<span class="lens">${icon('zoom')}</span></button></div>`:
      `<header>${identity}${titleText}${badge}</header>`
    body=side+`<div class="excerpt">${painting?'<header>'+head+'</header>':''}${rows(front)}</div>`
  }else{
    const portrait=round?`<button type="button" class="medallion" ${zoom}>${round}</button>`:''
    body=`<header>${portrait}${head}</header>${rows(front)}`
  }
  const panel=`<div class="sheetBody ${layout}">${body}</div>${more(extraLabel,extra)}${more('此前已知',old)}`
  const inner=returning?`<details class="again"><summary>${round}${identity}${badge}<span class="hideRecall">收起重逢</span>${angle}</summary>
    <div class="recalled">${panel}</div></details>`:panel
  return `<article class="arrival" aria-label="${who} · ${event}"${face?` data-picture="${esc(face)}"`:''}>${inner}</article>`
}

return renderArrival({panel})

}
