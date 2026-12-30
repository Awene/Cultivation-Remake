// 29 正文中段的交割只读当次记录。
行囊试阅(交割样例,(sample,q,{el,link,inspect:show})=>{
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
    const bill=document.getElementById('bill')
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
})
