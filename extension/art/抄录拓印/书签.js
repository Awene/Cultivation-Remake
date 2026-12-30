// learning 同时承载研习，按标题区分。旧楼不读取当前库存或余额。
window.ScribeUI=(()=>{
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
