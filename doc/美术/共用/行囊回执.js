// 时地、前后两段正文、切换情境与原回执只属于独立试阅。图鉴不带购买或操作按钮。
function 行囊试阅(samples,render){
  const $=id=>document.getElementById(id)
  const el=(tag,cls,text)=>{
    const node=document.createElement(tag)
    if(cls)node.className=cls
    if(text!=null)node.textContent=text
    return node
  }
  const dialog=物品图鉴.create()
  dialog.querySelector('.treasureFoot').remove()
  $('glass').append(dialog)
  let sample
  const params=()=>new URLSearchParams(location.hash.slice(1))
  function link(key,value){
    const q=params()
    q.set('case',sample.id)
    if(value)q.set(key,value)
    else q.delete(key)
    history.replaceState(null,'','#'+q)
  }
  function inspect({def,info},note,direction,key){
    const origin=物品图鉴.draw(dialog,{def,info,row:info},note)
    origin.classList.add(direction)
    if(!dialog.open)dialog.showModal()
    dialog.querySelector('.glassBody').scrollTop=0
    dialog.scrollTop=0
    link('item',String(key))
  }
  dialog.querySelector('.dismiss').onclick=()=>dialog.close()
  dialog.onclick=e=>{
    if(e.target!==dialog)return
    const r=dialog.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()
  }
  dialog.onclose=()=>{if(!dialog.open)link('item',null)}
  function raw(show){
    $('source').hidden=!show
    $('check').setAttribute('aria-expanded',String(show))
    $('check').textContent=show?'收起':'回执'
  }
  $('check').onclick=()=>{
    const open=$('source').hidden
    raw(open)
    link('raw',open?'1':null)
    if(open)$('source').scrollIntoView({block:'nearest'})
  }
  for(const {id,label} of samples){
    const a=el('a','',label)
    a.href='#case='+id
    a.dataset.case=id
    $('cases').append(a)
  }
  function open(){
    const q=params()
    if(dialog.open)dialog.close()
    sample=samples.find(s=>s.id===q.get('case'))||samples[0]
    for(const a of $('cases').children){
      if(a.dataset.case===sample.id)a.setAttribute('aria-current','page')
      else a.removeAttribute('aria-current')
    }
    const {data}=sample.panel
    const place=(data.地点||'').split(' · ')
    $('place').textContent=place.pop()
    $('region').textContent=place.join(' · ')
    $('when').textContent=data.时间||''
    $('before').textContent=sample.before
    $('after').textContent=sample.after
    $('source').replaceChildren(...(data.变化||[]).map(text=>el('li','',text)))
    $('check').hidden=!$('source').children.length
    raw(q.get('raw')==='1')
    render(sample,q,{el,link,inspect})
  }
  document.querySelector('.skip').onclick=e=>{
    e.preventDefault()
    $('reading').focus()
    $('reading').scrollIntoView({block:'start'})
  }
  $('theme').onclick=()=>RemakeTheme.toggle()
  RemakeTheme.subscribe(dark=>{
    document.documentElement.dataset.theme=dark?'night':'day'
    $('glass').dataset.theme=dark?'dark':'light'
    $('color').content=dark?'#141f32':'#edf0f6'
    $('theme').textContent=dark?'日读':'夜读'
  })
  window.addEventListener('hashchange',open)
  open()
}
