window.RepairUI=(()=>{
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
