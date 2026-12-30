window.MarrowUI=(()=>{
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
