import './private-profile.js'

// 对话框只拿所选人物的可校录副本。关闭时连同未保存的文字一起销毁。
export function openProfileEditor({controller,people,selected,slot,chatId,current,saved}){
  if(document.getElementById('remake-profile'))return
  const model=globalThis.RemakePrivateProfile
  const dialog=document.createElement('dialog')
  dialog.id='remake-profile'
  dialog.setAttribute('aria-labelledby','rpTitle')
  dialog.innerHTML=`<header><h2 id="rpTitle">修改人物资料</h2><button type="button" aria-label="关闭校录">×</button></header>
    <div class="rpBody">
      <aside><input name="person" type="search" placeholder="查找人物…" aria-label="查找人物" autocomplete="off">
        <nav aria-label="已建档人物"></nav></aside>
      <section><h3></h3><div class="rpTraits"></div>
        <details><summary>私密档案</summary><div class="rpTabs" role="group" aria-label="私密档案分组"></div>
        <div class="rpFields"></div></details><p class="rpEmpty">档案未确认成年，暂不可编辑私密档案。</p>
      </section>
    </div>
    <footer><small role="status"></small><button type="button">取消</button><button type="button" disabled>保存修改</button></footer>`
  const el=s=>dialog.querySelector(s)
  const nav=el('nav'),search=el('input'),status=el('small'),submit=el('footer button:last-child')
  const expectedHash=slot.remake_meta.statHash
  const buttons=(root,label,fn)=>{
    const button=document.createElement('button')
    button.type='button'
    button.textContent=label
    button.onclick=fn
    root.append(button)
    return button
  }
  let person,actor,page=0,busy=false,limit=50
  const changes=new Map()
  const dirty=()=>changes.size>0
  const discard=()=>!dirty()||confirm('放弃还没有保存的修改？')
  const close=()=>{if(!busy&&discard())dialog.close()}
  el('header button').onclick=el('footer button').onclick=close
  dialog.oncancel=e=>{e.preventDefault();close()}
  dialog.onclose=()=>dialog.remove()
  function directory(){
    const q=search.value.trim().toLowerCase()
    const list=people.filter(p=>p.label.toLowerCase().includes(q))
    const selected=list.indexOf(actor)
    if(selected>=limit)list.unshift(...list.splice(selected,1))
    nav.replaceChildren()
    for(const p of list.slice(0,limit)){
      const b=buttons(nav,p.label,()=>choose(p))
      if(p.id===actor?.id)b.setAttribute('aria-current','true')
    }
    if(!list.length)nav.textContent='没有匹配的人物'
    if(list.length>limit)buttons(nav,'显示更多',()=>{limit+=50;directory();nav.children[limit-50]?.focus()})
  }
  function update(){
    submit.disabled=busy||!dirty()
    status.textContent=dirty()?'已修改 '+changes.size+' 项，仅保存到当前候选':'仅修改当前候选中的人物资料'
    if(page===2&&person){
      const copy={体质:{...person.体质}}
      for(const {path} of model.traits)if(changes.has(path))model.write(copy,path,changes.get(path))
      const current=model.branch(copy.体质,person.性别)
      for(const row of el('.rpFields').children){
        const active=!!current&&row.querySelector('textarea').name.endsWith('.'+current)
        row.querySelector('label').dataset.current=active?'当前':''
      }
    }
  }
  function field(root,{path,label},trait=false){
    const row=document.createElement('div')
    const title=document.createElement('label'),input=document.createElement(trait?'select':'textarea')
    title.textContent=label
    title.htmlFor=input.id='rp-'+path
    input.name=path
    input.autocomplete='off'
    if(trait)for(const text of model.options)input.add(new Option(text,text))
    else {input.rows=4;input.maxLength=12000}
    const original=model.read(person,path)
    input.value=changes.get(path)??original
    row.append(title)
    const undo=buttons(row,'撤回',()=>{input.value=original;input.oninput();input.focus()})
    undo.hidden=!changes.has(path)
    input.oninput=()=>{
      if(input.value===original)changes.delete(path)
      else changes.set(path,input.value)
      undo.hidden=!changes.has(path)
      update()
    }
    row.append(input)
    root.append(row)
  }
  function showPage(i){
    page=i
    const fields=el('.rpFields')
    fields.replaceChildren()
    Array.from(el('.rpTabs').children).forEach((b,n)=>b.setAttribute('aria-pressed',String(n===i)))
    if(model.adult(person.寿元.年龄))for(const f of model.groups[i].fields)field(fields,f)
    update()
  }
  async function choose(p){
    if(busy||actor?.id===p.id||!discard())return
    busy=true
    el('section').inert=true
    submit.disabled=true
    try{
      const data=await controller.readProfile({chatId,slot,id:p.id})
      if(!dialog.open||!current())return dialog.close()
      actor=p
      person=data
      changes.clear()
      el('h3').textContent=p.label
      const root=el('.rpTraits')
      root.replaceChildren()
      for(const f of model.traits)field(root,f,true)
      const adult=model.adult(data.寿元.年龄)
      el('details').hidden=!adult
      el('details').open=false
      el('.rpEmpty').hidden=adult
      directory()
      nav.querySelector('[aria-current]')?.scrollIntoView({block:'nearest',inline:'nearest'})
      el('section').scrollTop=0
      showPage(0)
    }catch(e){status.textContent=e.message}
    finally{
      busy=false
      el('section').inert=!person
      submit.disabled=!dirty()
    }
  }
  model.groups.forEach((group,i)=>buttons(el('.rpTabs'),group.title,()=>showPage(i)))
  search.oninput=()=>{limit=50;directory()}
  submit.onclick=async()=>{
    if(!dirty()||busy)return
    busy=submit.disabled=el('.rpBody').inert=true
    status.textContent='正在保存…'
    try{
      await controller.setProfile({chatId,slot,id:actor.id,expectedHash,changes:Object.fromEntries(changes)})
      dialog.close()
      saved()
    }catch(e){status.textContent=e.message}
    finally{busy=submit.disabled=el('.rpBody').inert=false}
  }
  document.body.append(dialog)
  dialog.showModal()
  const initial=people.find(p=>p.id===selected)??people[0]
  choose(initial)
}
