// 30 行囊变动。按原顺序绘制，点击只读当次物品图鉴。
行囊试阅(行囊样例,(sample,q,{el,link,inspect})=>{
  const root=document.getElementById('changes')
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
})
