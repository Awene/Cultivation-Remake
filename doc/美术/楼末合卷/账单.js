// 只用当楼回执。约定报酬、交付要求和报价留在原文，不能当成已经收付的钱物。
function renderLedger(root,panels){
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
