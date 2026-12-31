// 同一份目录用于桌面和手机。子项交给对应页面的切换函数，保留草稿确认、筛选和回合上下文。
;(()=>{
  const groups=[
    ['home','运行概览'],
    ['trace','回合记录',[
      ['0','规划交接'],['1','正文生成'],['2','变量结算'],
      ['replay','预演本回合','prompts'],['diagnostics','运行诊断','diagnostics']
    ]],
    ['prompts','提示词预演',[
      ['select','选择工具组'],['plan','正式规划'],['write','正文简报'],['settle','变量核验']
    ]],
    ['lore','世界书',[
      ['person','人物'],['place','地志'],['global','常驻设定']
    ]],
    ['memory','记忆管理',[
      ['全部','全部记忆'],['卷纲','卷纲'],['章节','章节'],['事件','事件']
    ]],
    ['saves','存档管理',[
      ['0','分支恢复点'],['1','备份与恢复']
    ]],
    ['versions','版本管理',[
      ['0','游戏版本'],['1','美术图包']
    ]],
    ['game','插件设置',[
      ['models','模型设置','models'],['game','游戏设置','game']
    ]]
  ]
  Panel.createMenu=({icon,go})=>{
    const menu=document.getElementById('menu')
    const fold=document.getElementById('fold-menu')
    const desk=document.querySelector('.desk')
    const owner=page=>({models:'game',diagnostics:'trace'})[page]||page
    let current,expanded,choose,selected
    menu.innerHTML=groups.map(([id,label,children])=>`
      <div class="nav-group" data-group="${id}">
        ${children?`<button type="button" class="nav-main" aria-controls="nav-${id}" aria-expanded="false">
          ${icon(id,20)}<span>${label}</span>${icon('down',15)}
        </button>`:`<a href="#home" class="nav-main">${icon('home',20)}<span>${label}</span></a>`}
        ${children?`<div class="nav-children" id="nav-${id}" hidden>
          ${children.map(([key,name,page])=>page
            ?`<a href="#${page}" data-key="${key}">${name}${key==='replay'?icon('arrow',14):''}</a>`
            :`<button type="button" data-key="${key}">${name}</button>`).join('')}
        </div>`:''}
      </div>`).join('')
    const rows=[...menu.children]
    function reveal(target){
      if(!target||target.offsetHeight===0)return
      const box=menu.getBoundingClientRect(),pos=target.getBoundingClientRect()
      if(pos.bottom>box.bottom)menu.scrollTop+=pos.bottom-box.bottom+3
      if(pos.top<box.top)menu.scrollTop-=box.top-pos.top+3
    }
    function paint(){
      for(const row of rows){
        const {group}=row.dataset,active=group===owner(current),open=expanded===group
        row.classList.toggle('nav-active',active)
        const sub=row.querySelector('.nav-children'),parent=row.firstElementChild
        const mark=(el,on)=>on?el.setAttribute('aria-current','page'):el.removeAttribute('aria-current')
        if(!sub){mark(parent,active);continue}
        parent.setAttribute('aria-expanded',String(open))
        sub.hidden=!open
        mark(parent,active&&!open)
        for(const item of sub.children)mark(item,active&&item.dataset.key===selected)
      }
    }
    function show(id){
      expanded=id
      paint()
      const row=rows.find(r=>r.dataset.group===id)
      reveal(row&&row.offsetHeight<=menu.clientHeight?row:menu.querySelector('[aria-current]'))
    }
    function section(key,handler){
      selected=String(key)
      choose=handler
      paint()
      if(expanded===owner(current))reveal(menu.querySelector('[aria-current]'))
    }
    // 主项一次点开默认页，再点同项可折叠。底下的子项与页内分段双向同步。
    menu.onclick=e=>{
      const target=e.target.closest('a,button')
      if(!target||e.ctrlKey||e.shiftKey||e.metaKey||e.altKey)return
      e.preventDefault()
      const id=target.closest('[data-group]').dataset.group
      if(!target.hasAttribute('data-key')){
        if(id!=='home'&&owner(current)===id){show(expanded===id?null:id);return}
        go(id,undefined,'')
        return
      }
      const key=target.dataset.key
      if(key==='replay'){go('prompts',undefined,'trace');return}
      if(target.hash){go(target.hash.slice(1));return}
      if(current!==id){go(id,key,'');return}
      choose?.(key)
      if(!document.querySelector('dialog[open]'))window.scrollTo(0,0)
    }
    menu.onkeydown=e=>{
      const btn=e.target.closest('a,button')
      if(!btn||e.altKey||e.metaKey||e.ctrlKey)return
      const row=btn.closest('.nav-group'),id=row.dataset.group,main=row.firstElementChild
      const visible=[...menu.querySelectorAll('button,a')].filter(el=>el.offsetHeight)
      const i=visible.indexOf(btn)
      const next={ArrowUp:visible[i-1],ArrowDown:visible[i+1],Home:visible[0],End:visible.at(-1)}[e.key]
      if(next){e.preventDefault();next.focus();return}
      if(e.key==='ArrowLeft'&&id!=='home'){
        e.preventDefault()
        if(btn===main)show(null)
        main.focus()
      }
      if(e.key==='ArrowRight'&&id!=='home'){
        e.preventDefault()
        show(id)
        row.querySelector('[data-key]')?.focus()
      }
    }
    function foldTo(small){
      desk.classList.toggle('reading',small)
      fold.setAttribute('aria-expanded',String(!small))
      fold.setAttribute('aria-label',small?'展开目录':'收起目录')
      fold.title=fold.getAttribute('aria-label')
      fold.innerHTML=icon('right',16)+'<span>'+(small?'目录':'收起目录')+'</span>'
      if(!small)reveal(menu.querySelector('[aria-current]'))
    }
    foldTo(false)
    fold.onclick=()=>foldTo(!desk.classList.contains('reading'))
    return {
      enter(page){
        choose=null
        selected=page
        current=page
        show(page==='home'||page==='feedback'?'trace':owner(page))
      },
      section,
      activate(key){if(key!=null)choose?.(key)}
    }
  }
})()
