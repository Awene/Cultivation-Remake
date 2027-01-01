import {phrases} from './phrases.mjs'
import {replyIcon} from './reply-icons.mjs'

const customKey='cultivation-remake.quick-replies.v1'
const asList=value=>Array.isArray(value)?value:[]
const nextId=()=>globalThis.crypto?.randomUUID?.()||'r'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)
const labels=['人物一','人物二','人物三']

// 同一人物可分饰多角。仅替换约定的文本占位符，不解释 JS 或酒馆宏。
export function resolveReply(template,{user='主角',female=false},chosen=[]){
  const seen=new Map([[user,1]])
  const people=chosen.map(name=>{
    if(!name)return ''
    const n=seen.get(name)||0
    seen.set(name,n+1)
    return n?name+'分身'+n:name
  })
  const [npc1,npc2,npc3]=people
  const [yuri1,yuri2,yuri3]=female?[user,...people]:people
  const values={user,npc1,npc2,npc3,npcs:people.filter(Boolean).join('、'),yuri1,yuri2,yuri3}
  return template.replace(/主角|\{\{(user|npc[123]|npcs|yuri[123])(?:\|([^{}]*))?\}\}/g,
    (_,slot,fallback='')=>!slot?user:values[slot]||fallback.replaceAll('主角',()=>user))
}

export function appendReply(input,text){
  if(!input||input.disabled||input.readOnly)throw Error('输入框暂不可用。')
  if(!text.trim())throw Error('请先指定人物或填写回复。')
  const draft=input.value
  const result=draft+(draft&&!draft.endsWith('\n')?'\n':'')+text
  if(input.maxLength>=0 && result.length>input.maxLength)throw Error('内容超出输入框上限，请先缩短草稿。')
  input.value=result
  input.dispatchEvent(new Event('input',{bubbles:true}))
  input.focus()
  input.setSelectionRange(input.value.length,input.value.length)
  input.scrollTop=input.scrollHeight
}

// 旧卡的数组、导出单及带分组的预设均可手动导入。导入不覆盖本机同名的不同内容。
export function mergeReplies(stored,payload){
  const merged=[...stored]
  let count=0
  function add(row,category,group){
    const label=String(row?.label||row?.name||row?.title||'').trim()
    const text=String(row?.text||row?.content||row?.value||'').trim()
    if(!label||!text)return
    const item={
      id:String(row.id||nextId()),
      label:[category?.label,group?.label,label].filter(Boolean).join(' · '),
      text:(category?.prefix||'')+(group?.prefix||'')+text
    }
    if(category?.id==='nsfw'||group?.id==='declaration'||category?.private||group?.private||row.private===true)item.private=true
    if(item.label.length>60||item.text.length>6000)throw Error('名称限 60 字，回复限 6000 字。')
    count++
    if(merged.some(r=>r.label===item.label&&r.text===item.text))return
    if(merged.some(r=>r.id===item.id))item.id=nextId()
    merged.push(item)
    if(merged.length>300)throw Error('自定义回复最多 300 条，本次未保存。')
  }
  for(const row of asList(Array.isArray(payload)?payload:payload?.replies))add(row)
  for(const category of asList(payload?.categories)){
    for(const row of asList(category?.replies))add(row,category)
    for(const group of asList(category?.groups))for(const row of asList(group?.replies))add(row,category,group)
  }
  if(!count)throw Error('文件中没有可用的快捷回复。')
  return merged
}

// 旧卡内置预设始终完整展示。私密标记仍用于保护玩家自行导入的条目。
export function availablePhrases(){
  return phrases.map(c=>({...c,groups:c.groups.map(g=>({
    ...g,replies:g.replies.map(r=>({...r,text:(g.prefix||'')+r.text}))
  }))}))
}

export function mountReplies(root,{context}){
  const doc=root.ownerDocument
  const make=(tag,text,css)=>{
    const el=doc.createElement(tag)
    if(css)el.className=css
    if(text)el.textContent=text
    return el
  }
  let active,signature,selected='daily',chosen=['','',''],categories
  const lastGroup=new Map()
  const templates=new WeakMap()
  let notice,caption,groups,menu,content,actors,chatKey,remember,draft
  const say=message=>{if(notice)notice.textContent=message}
  const resolve=t=>resolveReply(t,active,chosen)
  // 每次实际操作都重查身份与权限，异步文件读取结束也需核对当时打开的编辑器。
  function valid(el){
    sync()
    if(!active||!root.isConnected||root.hidden)return false
    if(root.contains(el))return true
    say('人物或聊天已变化，请重新选择。')
    return false
  }
  function action(label,callback,css){
    const el=make('button',label,css)
    el.type='button'
    el.onclick=()=>{
      if(!valid(el))return
      try{callback(el)}catch(e){say(e.message)}
    }
    return el
  }
  function fill(text){
    appendReply(doc.querySelector('#send_textarea'),resolve(text))
    say('已追加到输入框。')
  }
  function choice(item){
    const el=action(item.label,button=>{
      fill(item.text)
      if(button.animate&&!doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches){
        button.animate([{backgroundColor:'var(--cr-tint)',borderColor:'var(--cr-accent)'},{}],480)
      }
    },'cr-fill')
    templates.set(el,item.text)
    el.title=resolve(item.text)
    return el
  }
  function read(){
    let list
    try{list=JSON.parse(localStorage.getItem(customKey)||'[]')}catch{}
    if(!Array.isArray(list)||!list.every(r=>typeof r?.label==='string'&&typeof r.text==='string'&&typeof r.id==='string'))
      throw Error('无法读取本机自定义回复，请检查浏览器存储。')
    return list
  }
  function save(list){
    try{localStorage.setItem(customKey,JSON.stringify(list))}
    catch{throw Error('本机存储不可用或已满，未保存。')}
  }
  function custom(){
    content.innerHTML=`
      <div class="cr-edit">
        <input type="text" aria-label="按钮名称" maxlength="60" placeholder="按钮名称…" autocomplete="off">
        <textarea rows="2" aria-label="回复内容" maxlength="6000" placeholder="输入回复，可用 {{npc1|某人}} 代入人物…" autocomplete="off"></textarea>
        <div class="cr-actions"></div>
      </div>
      <div class="cr-exchange"><span>仅存本机</span><input type="file" accept="application/json,.json" hidden></div>
      <div class="cr-list cr-saved"></div>`
    const label=content.querySelector('input'),body=content.querySelector('textarea')
    const file=content.querySelector('[type=file]'),list=content.querySelector('.cr-list')
    const visible=rows=>rows.filter(r=>!r.private||active.privateCustomAllowed)
    let editing
    const reset=()=>{
      editing=null
      label.value=body.value=''
      submit.textContent='添加'
      cancel.hidden=true
    }
    remember=()=>{draft={label:label.value,text:body.value,editing}}
    function replace(old,replacement){
      const items=read()
      const i=items.findIndex(r=>r.id===old.id&&r.label===old.label&&r.text===old.text)
      if(i<0)throw Error('此回复已变动，请重新打开自定。')
      items.splice(i,1,...replacement)
      save(items)
    }
    function redraw(){
      list.replaceChildren()
      for(const r of visible(read())){
        const row=make('div')
        const edit=action('编辑',()=>{
          const modified=label.value!==(editing?.label||'')||body.value!==(editing?.text||'')
          if(modified&&(!doc.defaultView.confirm('放弃尚未保存的编辑？')||!valid(edit)))return
          editing=r
          label.value=r.label
          body.value=r.text
          submit.textContent='保存'
          cancel.hidden=false
          label.focus()
        })
        const remove=action('删除',()=>{
          if(!doc.defaultView.confirm('删除「'+r.label+'」？')||!valid(remove))return
          replace(r,[])
          if(editing?.id===r.id)reset()
          redraw()
          say('已删除。')
        })
        edit.setAttribute('aria-label','编辑「'+r.label+'」')
        remove.setAttribute('aria-label','删除「'+r.label+'」')
        row.append(choice(r),edit,remove)
        list.append(row)
      }
    }
    const submit=action('添加',()=>{
      const item={...editing,label:label.value.trim(),text:body.value.trim()}
      if(!item.label||!item.text){
        const missing=item.label?body:label
        missing.focus()
        throw Error('请填写按钮名称和回复内容。')
      }
      if(editing)replace(editing,[item])
      else save(mergeReplies(read(),[item]))
      reset()
      redraw()
      say('已保存到本机。')
    })
    const cancel=action('取消',reset)
    cancel.hidden=true
    if(draft){
      label.value=draft.label
      body.value=draft.text
      editing=draft.editing
      submit.textContent=editing?'保存':'添加'
      cancel.hidden=!editing
    }
    file.setAttribute('aria-label','导入自定义快捷回复')
    content.querySelector('.cr-actions').append(action('填入',()=>fill(body.value.trim())),submit,cancel)
    file.onchange=async()=>{
      const data=file.files[0]
      file.value=''
      if(!data)return
      try{
        if(data.size>8*1024*1024)throw Error('请导入 8 MB 以内的 JSON 文件。')
        const payload=JSON.parse(await data.text())
        if(!valid(file))return
        const old=read()
        const items=mergeReplies(old,payload)
        save(items)
        redraw()
        say('已导入 '+(items.length-old.length)+' 条，重复项已跳过。')
      }catch(e){if(valid(file))say(e instanceof SyntaxError?'文件格式有误，请选择快捷回复 JSON。':e.message)}
    }
    const download=action('导出',()=>{
      const data={format:'rb-custom-quick-replies',version:1,replies:visible(read())}
      const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
      const link=make('a')
      link.download='本格修仙-自定义快捷回复.json'
      link.href=url
      link.click()
      setTimeout(()=>URL.revokeObjectURL(url),1000)
    })
    content.querySelector('.cr-exchange').append(action('导入',()=>file.click()),download)
    redraw()
  }

  function showGroup(group){
    lastGroup.set(selected,group.id)
    for(const tab of groups.children){
      const active=tab.dataset.group===group.id
      tab.setAttribute('aria-selected',String(active))
      tab.tabIndex=active?0:-1
    }
    caption.textContent=group.label+' · '+group.replies.length+' 项'
    content.setAttribute('aria-labelledby','cr-group-'+group.id)
    const list=make('div','','cr-list')
    list.append(...group.replies.map(choice))
    content.replaceChildren(list)
  }
  function groupTabs(category){
    const current=category.groups.find(g=>g.id===lastGroup.get(category.id))||category.groups[0]
    groups.replaceChildren(...category.groups.map(g=>{
      const tab=action(g.label,el=>{
        if(el.getAttribute('aria-selected')!=='true'){
          say('点击填入输入框，不会自动发送')
          showGroup(g)
        }
        revealTab(el)
      })
      tab.prepend(replyIcon(doc,g.id))
      tab.dataset.group=g.id
      tab.id='cr-group-'+g.id
      tab.setAttribute('role','tab')
      tab.setAttribute('aria-controls',content.id)
      return tab
    }))
    groups.scrollLeft=0
    content.setAttribute('role','tabpanel')
    showGroup(current)
    revealTab(groups.querySelector('[aria-selected=true]'))
  }
  function revealTab(tab){
    const box=groups.getBoundingClientRect(),rect=tab.getBoundingClientRect()
    if(rect.left<box.left)groups.scrollLeft+=rect.left-box.left
    if(rect.right>box.right)groups.scrollLeft+=rect.right-box.right
  }
  function draw(){
    say('点击填入输入框，不会自动发送')
    const category=categories.find(c=>c.id===selected)
    groups.hidden=!category
    for(const el of menu.children)el.setAttribute('aria-pressed',String(el.dataset.category===selected))
    remember?.()
    remember=null
    content.replaceChildren()
    if(!category){
      caption.textContent='自定义快捷回复'
      content.removeAttribute('role')
      content.removeAttribute('aria-labelledby')
      try{custom()}catch(e){say(e.message)}
      return
    }
    groupTabs(category)
  }
  function sync(){
    const current=context()
    const sig=JSON.stringify([current.key,current.allowed,current.reason,current.user,current.names,current.female,current.privateCustomAllowed])
    if(signature===sig)return
    signature=sig
    remember?.()
    remember=null
    if(current.key!==chatKey){
      draft=null
      lastGroup.clear()
      selected='daily'
      chatKey=current.key
      chosen=['','','']
    }
    if(!current.privateCustomAllowed&&draft?.editing?.private)draft=null
    active=current.allowed?current:null
    root.replaceChildren()
    if(!active){
      groups=actors=content=menu=notice=caption=null
      root.append(make('div',current.reason||'当前无法填写快捷回复。','cr-notice'))
      return
    }
    const names=[...new Set([active.user,...active.names].filter(Boolean))]
    chosen=chosen.map(name=>names.includes(name)?name:'')
    categories=availablePhrases()
    if(selected!=='custom'&&!categories.some(c=>c.id===selected))selected='daily'
    const top=make('div','','cr-tools')
    menu=make('div','','cr-categories')
    menu.setAttribute('role','group')
    menu.setAttribute('aria-label','回复分类')
    for(const c of [...categories,{id:'custom',label:'自定'}]){
      const button=action(c.label,()=>{
        if(selected===c.id)return
        selected=c.id
        draw()
      })
      button.dataset.category=c.id
      button.prepend(replyIcon(doc,c.id))
      menu.append(button)
    }
    groups=make('div','','cr-groups')
    groups.setAttribute('role','tablist')
    groups.setAttribute('aria-label','回复分组')
    groups.onkeydown=event=>{
      const tabs=[...groups.children],i=tabs.indexOf(event.target)
      if(i<0||event.altKey||event.ctrlKey||event.metaKey)return
      const next={ArrowRight:(i+1)%tabs.length,ArrowLeft:(i+tabs.length-1)%tabs.length,Home:0,End:tabs.length-1}[event.key]
      if(!Number.isInteger(next))return
      event.preventDefault()
      event.stopPropagation()
      tabs[next].focus({preventScroll:true})
      tabs[next].click()
    }
    groups.addEventListener('wheel',event=>{
      if(event.ctrlKey||event.shiftKey||Math.abs(event.deltaX)>=Math.abs(event.deltaY))return
      const before=groups.scrollLeft
      groups.scrollLeft+=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?groups.clientWidth:1)
      if(groups.scrollLeft!==before)event.preventDefault()
    },{passive:false})
    actors=make('div','','cr-actors')
    const toggle=action('指定人物',el=>{
      actors.hidden=!actors.hidden
      el.setAttribute('aria-expanded',String(!actors.hidden))
    })
    const updateActors=()=>{
      const n=chosen.filter(Boolean).length
      toggle.textContent=n?'指定人物 · '+n:'指定人物'
      toggle.prepend(replyIcon(doc,'actors'))
      toggle.setAttribute('aria-label','指定人物')
      toggle.title=n?'已指定 '+n+' 位人物':'指定人物'
      // 更新预览文字时保留玩家当前浏览的行和自定编辑草稿。
      for(const el of root.querySelectorAll('.cr-fill'))el.title=resolve(templates.get(el))
    }
    updateActors()
    actors.hidden=true
    toggle.setAttribute('aria-expanded','false')
    const player=make('div','主角','cr-player')
    const name=make('strong',active.user)
    name.title=active.user
    player.append(name)
    actors.append(player)
    labels.forEach((name,i)=>{
      const label=make('label',name)
      const select=make('select')
      select.setAttribute('aria-label',name)
      for(const value of ['',...names]){
        const option=make('option',value||'未指定')
        option.value=value
        select.append(option)
      }
      select.value=chosen[i]
      select.onchange=()=>{
        if(!valid(select))return
        chosen[i]=select.value
        updateActors()
        say('已更新人物，重复选择会使用分身。')
      }
      label.append(select)
      actors.append(label)
    })
    actors.append(action('清空',()=>{
      chosen=['','','']
      for(const select of actors.querySelectorAll('select'))select.value=''
      updateActors()
      say('已清空指定人物。')
    },'cr-clear'))
    top.append(menu,toggle)
    content=make('div')
    content.id='cr-reply-content'
    const head=make('div','','cr-reply-head')
    caption=make('span')
    notice=make('div','','cr-notice')
    notice.setAttribute('role','status')
    head.append(caption,notice)
    root.append(top,actors,groups,head,content)
    draw()
  }
  // 防止自定义输入时的回车被聊天页快捷键接管。
  root.addEventListener('keydown',event=>{if(event.key!=='Escape'&&event.target.matches('input,textarea,select'))event.stopPropagation()})
  sync()
  return sync
}
