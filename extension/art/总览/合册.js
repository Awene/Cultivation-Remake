;(()=>{
  const $=id=>document.getElementById(id)
  const el=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e}
  const get=name=>album.find(p=>p.name===name)
  const modes=[...document.querySelectorAll('nav button')]
  const groups=['全部',...new Set(album.map(p=>p.group))]
  let mode,left,right,pick,group,visible=[],returnTo
  const matching=['自由炼制','按方炼制','装备改铸','素材加工','灵兽初遇','喂养灵兽','传授灵兽','伙伴进化','交锋战报','战场遗留']
  function url(p,embedded=false){
    const other=p===left?right:left
    const hash=p.name==='插件实样'&&mode==='pair'&&matching.includes(other.name)?'case='+other.name:p.hash
    return p.file+(embedded?'?remake-gallery=1':'')+(hash?'#'+hash:'')
  }
  function save(push=false){
    const state=new URLSearchParams()
    if(group!=='全部')state.set('组',group)
    if($('find').value)state.set('查',$('find').value)
    if(pick)state.set('选',pick.name)
    if(mode!=='all'){
      state.set('页',left.name)
      if(mode==='pair')state.set('比',right.name)
      if($('size').value!=='full')state.set('宽',$('size').value)
    }
    history[push?'pushState':'replaceState'](null,'',location.pathname+location.search+(state.size?'#'+state:''))
  }
  function send(frame){
    frame.contentWindow?.postMessage({remakeGalleryTheme:RemakeTheme.value},'*')
  }
  RemakeTheme.subscribe(dark=>{
    $('theme').textContent=dark?'日读':'夜读'
    document.querySelector('meta[name=theme-color]').content=dark?'#151f32':'#f4f5f8'
    document.querySelectorAll('iframe').forEach(send)
  })
  $('theme').onclick=RemakeTheme.toggle
  window.addEventListener('message',e=>{
    if(e.origin!==location.origin||!['light','dark'].includes(e.data?.remakeGalleryTheme))return
    if([...$('desks').querySelectorAll('iframe')].some(frame=>frame.contentWindow===e.source)
      &&e.data.remakeGalleryTheme!==RemakeTheme.value)RemakeTheme.set(e.data.remakeGalleryTheme)
  })
  function frameFor(p,small){
    const frame=el('iframe')
    frame.title=p.name+'试阅'
    if(small){
      frame.tabIndex=-1
      frame.setAttribute('aria-hidden','true')
      frame.style.top=-p.top+'px'
    }
    frame.onload=()=>send(frame)
    frame.src=url(p,true)
    return frame
  }
  // 一次只保留视口附近的缩览。阅览与并排使用单独的原页，换宽度不会丢失当前操作。
  const resize=new ResizeObserver(entries=>{
    for(const {target,contentRect} of entries)if(contentRect.width)target.style.setProperty('--zoom',contentRect.width/760)
  })
  const observe=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      if(!target.isConnected)continue
      if(!isIntersecting||mode!=='all'){target.replaceChildren();continue}
      if(!target.firstChild)target.append(frameFor(get(target.dataset.name),true))
    }
  },{rootMargin:'180px 0px'})
  for(const g of groups){
    const b=el('button',g)
    b.onclick=()=>{group=g;grid();save()}
    $('groups').append(b)
  }
  function selection(){
    for(const b of $('pages').querySelectorAll('button')){
      const on=b.dataset.name===pick?.name
      b.setAttribute('aria-pressed',String(on))
      b.textContent=on?'已选':'对照'
    }
    $('guide').textContent=pick?'已选「'+pick.name+'」，再选一篇对照':'点画面试阅，选两篇对照'
    $('clear').hidden=!pick
  }
  function grid(){
    for(const b of $('groups').children)b.setAttribute('aria-pressed',String(b.textContent===group))
    const q=$('find').value.trim().toLowerCase()
    visible=album.filter(p=>(group==='全部'||p.group===group)&&p.keywords.toLowerCase().includes(q))
    $('count').textContent=visible.length?visible.length+' 幅':'没有找到对应试阅'
    $('reset').hidden=!!visible.length
    observe.disconnect()
    resize.disconnect()
    $('pages').replaceChildren()
    for(const p of visible){
      const row=el('article'),a=el('a'),pane=el('span'),cut=el('span'),title=el('h2'),b=el('button')
      pane.className='pane'
      cut.className='cut'
      cut.inert=true
      cut.dataset.name=p.name
      pane.append(cut)
      title.append(el('small',p.no||p.group),p.name)
      a.append(pane,title)
      const state=new URLSearchParams(location.hash.slice(1))
      state.set('页',p.name)
      state.delete('比')
      a.href='#'+state
      a.onclick=e=>{
        if(e.button||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey)return
        e.preventDefault()
        returnTo=p.name
        switchTo('one',p)
      }
      b.dataset.name=p.name
      b.setAttribute('aria-label','对照'+p.name)
      b.onclick=()=>{
        if(!pick||pick===p){pick=pick?null:p;selection();save()}
        else{const first=pick;pick=null;returnTo=p.name;switchTo('pair',first,p)}
      }
      row.append(a,b)
      $('pages').append(row)
      resize.observe(pane)
      observe.observe(cut)
    }
    selection()
  }
  function changePage(desk,p){
    desk.querySelector('select').value=p.name
    desk.querySelector('a').href=url(p)
    desk.querySelector('.holder').replaceChildren(frameFor(p,false))
    $('official').hidden=mode!=='one'||!matching.includes(p.name)
  }
  function deskFor(p,second){
    const desk=el('section'),bar=el('div'),menu=el('select'),open=el('a','打开原页 ↗'),holder=el('div')
    menu.name=second?'right':'left'
    menu.setAttribute('aria-label',mode==='one'?'试阅篇目':second?'右侧篇目':'左侧篇目')
    for(const g of groups.slice(1)){
      const list=el('optgroup')
      list.label=g
      for(const item of album.filter(t=>t.group===g))list.append(new Option(item.label,item.name))
      menu.append(list)
    }
    menu.onchange=()=>{
      const item=get(menu.value)
      const onRight=second!==$('desks').classList.contains('flipped')
      if(onRight)right=item
      else left=item
      changePage(desk,item)
      if(mode==='pair'&&item.name!=='插件实样'){
        const other=onRight?left:right
        if(other.name==='插件实样')changePage($('desks').children[second?0:1],other)
      }
      save()
    }
    open.target='_blank'
    open.rel='noopener'
    holder.className='holder'
    bar.append(menu,open)
    desk.append(bar,holder)
    changePage(desk,p)
    return desk
  }
  function width(){
    const value=$('size').value
    $('desks').style.setProperty('--width',value==='full'?'100%':Number(value)+2+'px')
  }
  function draw(){
    for(const b of modes)b.setAttribute('aria-pressed',String(b.dataset.mode===mode))
    document.body.dataset.mode=mode
    $('browse').hidden=mode!=='all'
    $('reader').hidden=mode==='all'
    $('desks').classList.remove('flipped')
    $('desks').replaceChildren()
    if(mode==='all'){
      grid()
      const b=[...$('pages').querySelectorAll('button')].find(b=>b.dataset.name===returnTo)
      if(b){b.previousElementSibling.focus({preventScroll:true});b.parentElement.scrollIntoView({block:'nearest'})}
    }else{
      observe.disconnect()
      resize.disconnect()
      $('pages').replaceChildren()
      $('swap').hidden=mode!=='pair'
      $('next').hidden=$('prev').hidden=mode==='pair'
      $('desks').append(deskFor(left,false))
      if(mode==='pair')$('desks').append(deskFor(right,true))
      width()
      window.scrollTo(0,0)
    }
  }
  function switchTo(next,a=left,b=right){
    if(mode!=='all')returnTo=left.name
    mode=next;left=a;right=b
    save(true)
    draw()
    if(mode!=='all')$('back').focus({preventScroll:true})
  }
  function move(delta){
    const items=visible.includes(left)&&visible.length>1?visible:album
    left=items[(items.indexOf(left)+delta+items.length)%items.length]
    changePage($('desks').firstElementChild,left)
    save()
  }
  $('size').onchange=()=>{width();save()}
  $('clear').onclick=()=>{pick=null;selection();save()}
  $('find').oninput=()=>{grid();save()}
  $('reset').onclick=()=>{group='全部';$('find').value='';grid();save();$('find').focus()}
  $('back').onclick=()=>switchTo('all')
  $('official').onclick=()=>switchTo('pair',left,get('插件实样'))
  $('prev').onclick=()=>move(-1)
  $('next').onclick=()=>move(1)
  $('swap').onclick=()=>{
    const desks=$('desks')
    ;[left,right]=[right,left]
    // 两边可能已经翻页，互换时不重载试阅。
    const flipped=desks.classList.toggle('flipped')
    for(const [i,menu] of [...desks.querySelectorAll('select')].entries()){
      menu.setAttribute('aria-label',Boolean(i)!==flipped?'右侧篇目':'左侧篇目')
    }
    save()
  }
  for(const b of modes)b.onclick=()=>{
    if(b.dataset.mode===mode)return
    const a=mode==='all'?pick||visible[0]||left:left
    switchTo(b.dataset.mode,a,right===a?album.find(p=>p!==a):right)
  }
  window.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey||e.target.matches('input,textarea'))return
    if(e.key==='Escape'&&mode!=='all')switchTo('all')
    if(e.target.matches('select'))return
    if(mode==='one'&&['ArrowLeft','ArrowRight'].includes(e.key))move(e.key==='ArrowLeft'?-1:1)
    if(mode==='all'&&e.key==='/'){e.preventDefault();$('find').focus()}
  })
  function restore(){
    const state=new URLSearchParams(location.hash.slice(1))
    pick=get(state.get('选'))
    group=groups.includes(state.get('组'))?state.get('组'):'全部'
    $('find').value=state.get('查')||''
    $('size').value=['320','390','760'].includes(state.get('宽'))?state.get('宽'):'full'
    const a=get(state.get('页')),b=get(state.get('比'))
    left=a||album[0]
    right=b||album[1]
    mode=a?b?'pair':'one':'all'
    draw()
  }
  window.addEventListener('hashchange',restore)
  restore()
})()
