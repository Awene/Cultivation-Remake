// 正文卷面只接收单次委托快照。明细、回看和物品预览都不调用游戏工具。
window.QuestUI=(()=>{
  const el=(tag,cls,text)=>{
    const node=document.createElement(tag)
    if(cls)node.className=cls
    if(text!=null)node.textContent=text
    return node
  }
  const box=cls=>el('div',cls)
  const btn=(text,cls,action)=>{
    const b=el('button',cls,text)
    b.type='button'
    b.onclick=action
    return b
  }
  function motif(name){
    const ns='http://www.w3.org/2000/svg'
    const svg=document.createElementNS(ns,'svg')
    svg.classList.add('glyph',name)
    svg.setAttribute('aria-hidden','true')
    const use=document.createElementNS(ns,'use')
    use.setAttribute('href','#'+name)
    svg.append(use)
    return svg
  }
  const number=n=>Number(n).toLocaleString('zh-CN')
  const progress=e=>e.panel.data.变化.find(s=>s.startsWith('进展 · '))?.slice(5)||e.terms.progress
  const goods=(e,role)=>e.art.filter(a=>a.role===role)
  const grade=a=>[a.def.大境界,a.def.品质&&a.def.品质+'品'].filter(Boolean).join(' · ')
  const art=(a,size)=>{
    const t=document.createElement('template')
    t.innerHTML=RemakeIcons.icon(a.def,{kind:a.kind,name:a.name,size})
    return t.content
  }
  function item(a,compact=false){
    const row=el('span','object')
    const text=el('span','ident')
    text.append(el('span','name',a.name))
    if(!compact&&grade(a))text.append(el('small','',grade(a)))
    if(a.qty>1||compact)text.firstChild.append(el('span','amount','×'+number(a.qty)))
    row.append(art(a,compact?26:41),text)
    return row
  }
  const modal=document.getElementById('viewer')
  const sheet=document.getElementById('sheet')
  const heading=document.getElementById('sheetTitle')
  function open(title,...nodes){
    heading.textContent=title
    sheet.replaceChildren(...nodes)
    if(!modal.open)modal.showModal()
    sheet.scrollTop=0
  }
  document.getElementById('close').onclick=()=>modal.close()
  modal.addEventListener('click',ev=>{
    if(ev.target!==modal)return
    const r=modal.getBoundingClientRect()
    if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)modal.close()
  })
  function charter(e){
    const {terms:t,panel:{data}}=e
    const page=box('charter')
    const head=box('contractHead')
    const issuer=principal(e)
    issuer.setAttribute('aria-label','委托方')
    head.append(issuer)
    if(t.deadline)head.append(record('clock','期限',t.deadline,'limit'))
    page.append(head)
    const clause=(label,value,style='')=>{
      if(!value)return
      const row=box('clause '+style)
      row.append(el('h3','',label),el('div','',value))
      page.append(row)
    }
    clause('目标',t.goal)
    clause('进展',progress(e),'current')
    clause('交付',t.delivery)
    for(const label of ['交物','约定报酬']){
      const prefix=label+' · '
      clause(label,data.变化.find(s=>s.startsWith(prefix))?.slice(prefix.length),label==='约定报酬'?'reward':'')
    }
    if(e.art.length)page.append(btn('查看交物与奖品','detailsLink',()=>inspect(e,e.art[0],true)))
    const foot=box('signedAt')
    for(const text of [data.时间,data.地点])if(text)foot.append(el('span','',text))
    if(foot.childElementCount)page.append(foot)
    open(t.title,page)
  }
  // 未交付时只列约定。交付时，逐项以当次实际交割文字为准。
  function payment(e){
    const items=[]
    let money
    for(const text of e.panel.data.变化){
      const cash=text.match(/灵石 \+(\d+)，余额 (\d+)$/)
      if(cash)money={value:cash[1],balance:cash[2]}
      const match=text.match(/^(上交|交给.+|获得|从.+收取|委托奖励获得)「([^「」]+)」(?:×(\d+))?$/)
      if(!match)continue
      const [,verb,name,count]=match
      const role=/获得$|收取$/.test(verb)?'reward':'submit'
      const def=e.art.find(a=>a.name===name&&a.role===role)
      items.push({...def,role,name,qty:Number(count||1),def:def?.def??{名称:name}})
    }
    return {money,items}
  }
  function inspect(e,choice,original=false){
    const paid=e.op==='交付'&&!original
    const list=paid?payment(e).items:e.art
    const frame=box('treasury'),tabs=box('switch'),grid=box('itemGrid'),focus=box('inspect')
    const label=role=>role==='submit'?(paid?'已交物品':'应交物品'):(paid?'已收奖品':'约定奖品')
    const detail=(a,b)=>{
      grid.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false')
      b.setAttribute('aria-pressed','true')
      const text=box('showInfo')
      text.append(el('h3','',a.name+' ×'+number(a.qty)))
      const d=a.def
      const attributes=[grade(a),d.子类||d.形式||d.类型,d.制造加成&&'工艺 '+(d.制造加成>0?'+':'')+d.制造加成+'%']
      text.append(el('p','tags',attributes.filter(Boolean).join('　')))
      if(d.描述)text.append(el('p','description',d.描述))
      focus.replaceChildren(art(a,60),text)
    }
    function show(role,chosen){
      for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.role===role))
      grid.replaceChildren()
      for(const a of list.filter(v=>v.role===role)){
        const b=btn('','slot',()=>detail(a,b))
        b.append(item(a))
        b.onfocus=()=>detail(a,b)
        b.onpointerenter=ev=>{if(ev.pointerType!=='touch')detail(a,b)}
        grid.append(b)
        if(chosen?a.name===chosen.name:grid.childElementCount===1)detail(a,b)
      }
    }
    for(const role of ['submit','reward']){
      const n=list.filter(a=>a.role===role).length
      if(!n)continue
      const b=btn(label(role)+' '+n,'',()=>show(role))
      b.dataset.role=role
      tabs.append(b)
    }
    show(choice.role,choice)
    frame.append(tabs,grid,focus)
    if(original)frame.append(btn('返回原约','detailsLink',()=>charter(e)))
    open(e.terms.title,frame)
  }
  function picture(short){
    const left=box('illust')
    left.setAttribute('aria-hidden','true')
    const img=box('painting')
    const veil=box('breeze')
    for(let i=0;i<(short?5:12);i++){
      const fleck=el('i')
      fleck.style.cssText='left:'+(i*47%96)+'%;--delay:-'+(i*2.73%10).toFixed(2)+'s;--duration:'+(6+i%6)+'s;--wind:'+(i%2?-1:1)*(11+i%8*4)+'px'
      veil.append(fleck)
    }
    left.append(img,veil)
    return left
  }
  function seal(text){
    const stamp=box('questSeal')
    stamp.append(el('span','',text))
    return stamp
  }
  function principal(e){
    const a=box('issuer')
    if(e.avatar)a.append(document.getElementById('portrait').content.cloneNode(true))
    else a.append(motif('peak'))
    a.append(el('span','',e.terms.issuer))
    return a
  }
  function record(icon,title,value,style=''){
    const row=box('record '+style)
    const field=el('span','label',title)
    field.prepend(motif(icon))
    row.append(field)
    if(typeof value==='string')row.append(el('span','copy',value))
    else row.append(value)
    return row
  }
  function termsButton(e,label='查看原约'){
    const b=btn(label,'readMore',()=>charter(e))
    b.prepend(motif('paper'))
    return b
  }
  function submitLine(e,items){
    const group=box('required')
    if(items.length>1){
      const b=btn('','bundle',()=>inspect(e,items[0]))
      for(const a of items.slice(0,3))b.append(art(a,26))
      b.append(el('span','',items.length+' 项 · 查看清单'))
      group.append(b)
    }else{
      const b=btn('','single',()=>inspect(e,items[0]))
      b.append(item(items[0],true))
      group.append(b)
    }
    return record('paper',e.op==='交付'?'已交':'交物',group)
  }
  function rewards(e,paid){
    const t=e.terms,wrap=box('bounty')
    const items=paid?paid.items.filter(v=>v.role==='reward'):goods(e,'reward')
    const amount=paid?paid.money?.value:t.currency
    const hasGoods=items.length||amount
    const title=box('bountyTitle')
    title.append(motif('swirl'),el('span','',paid?(hasGoods?'实收报酬':'引荐之约'):'约定报酬'),motif('swirl'))
    wrap.append(title)
    const list=box('prizes')
    if(amount){
      const stones=box('object stonesIcon')
      const caption=el('span','ident')
      caption.append(el('span','name','灵石'),el('strong','',(paid?'+':'')+number(amount)))
      stones.append(art({name:'灵石',kind:'灵石',def:{名称:'灵石'}},41),caption)
      list.append(stones)
    }
    for(const a of items.slice(0,items.length>3?2:3)){
      const b=btn('','prize',()=>inspect(e,a))
      b.append(item(a))
      list.append(b)
    }
    if(items.length>3)list.append(btn('全部 '+items.length+' 项','allGoods',()=>inspect(e,items[0])))
    if(hasGoods)wrap.append(list)
    if(t.favor)wrap.append(el('p','favor',t.favor))
    return wrap
  }
  const marks={接取:'已接取',达成:'待交差',交付:'已结清',失败:'失败',放弃:'已放弃'}
  function render(e,shortened=false){
    const {terms:t,op}=e
    const expired=['失败','放弃'].includes(op)
    const short=expired||op==='推进'||shortened
    const frame=el('section','deed'+(short?' brief':'')+(expired?' void':''))
    frame.dataset.op=op
    frame.setAttribute('aria-label',t.title+' · '+t.status)
    const leaf=box('scrollPaper')
    const wall=picture(short)
    const content=box('writing')
    const title=box('deedTitle')
    const header=box('subject')
    if(!short)header.append(principal(e))
    const name=el('h2','',t.title)
    if(t.title.length>10)name.classList.add('longTitle')
    header.append(name)
    if(short&&!expired)header.prepend(el('span','shortMark',op==='推进'?'进展':marks[op]))
    title.append(header)
    if(!short||expired)title.append(seal(marks[op]))
    if(short)title.append(termsButton(e))
    content.append(title)
    const body=box('clauses')
    if(short){
      const note=op==='达成'?t.delivery:op==='接取'?t.goal:op==='放弃'?'已辞去这桩差事。':progress(e)
      body.append(el('p','entry',note))
      if(expired)body.append(el('span','noPay','未发放报酬'))
      if(op==='达成'){
        const submit=goods(e,'submit')
        if(submit.length)body.append(submitLine(e,submit))
        body.append(el('span','noPay','报酬尚未领取'))
      }
    }else if(op==='接取'||op==='达成'){
      const reached=op==='达成'
      const details=box('stipulations')
      if(reached)details.append(record('ink','进展',progress(e)))
      else details.append(record('goal','目标',t.goal))
      details.append(record('gate','交差',t.delivery,reached?'next':''))
      const submit=goods(e,'submit')
      if(submit.length)details.append(submitLine(e,submit))
      if(t.deadline)details.append(record('clock','期限',t.deadline,'limit'))
      body.append(details)
      if(reached){
        const foot=box('footerLine')
        foot.append(el('span','noPay','目标已达成，交差后方可领取报酬。'),termsButton(e))
        body.append(foot)
      }else{
        body.append(rewards(e))
        if(t.title.length>10||[t.goal,t.delivery,t.favor].some(value=>value?.length>55)){
          frame.classList.add('lengthy')
          body.append(termsButton(e,'展读全文'))
        }
      }
    }else if(op==='交付'){
      const paid=payment(e)
      const submit=paid.items.filter(v=>v.role==='submit')
      if(submit.length)body.append(submitLine(e,submit))
      body.append(rewards(e,paid))
      const foot=box('footerLine')
      if(paid.money)foot.append(el('span','balance','灵石结余　'+number(paid.money.balance)))
      foot.append(termsButton(e))
      body.append(foot)
    }
    content.append(body)
    leaf.append(wall,content)
    if(!short){
      const silk=box('tag')
      const tag=op==='接取'?'委托契书':op==='交付'?'结契':'交差'
      silk.append(el('span','',tag),el('i','pendant'))
      leaf.append(silk)
    }
    frame.append(leaf)
    return frame
  }
  return {render,open,payment}
})()
