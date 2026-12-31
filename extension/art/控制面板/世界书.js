// 版本、条目和文件都由 world 管理。视图只保存检索、选中位置和未提交的表单。
;(() => {
  const types = {person:'人物', place:'地志', global:'常驻设定'}
  const privateField = key=>/^(主持人|深交)/.test(key)
  const publicFields = entry=>Object.entries(entry.fields).filter(([k])=>!privateField(k))
  const warn = e=>{e.preventDefault();e.returnValue=''}
  const tag = row=>row.deleted?'已删除':row.added?'新增':row.changed?'已修改':''
  const match = (row,q)=>!q || row.name.toLowerCase().includes(q) ||
    publicFields(row).some(([,text])=>text.toLowerCase().includes(q))

  Panel.page('lore',(root,{state,go,icon,esc,confirm,toast,section})=>{
    const api=Panel.world(state)
    const view=state.loreView??={kind:'person',query:'',draft:null}
    const items = kind=>api.list(kind,{deleted:true})
    const byId = id=>items(view.kind).find(r=>r.id===id)
    const find = sel=>root.querySelector(sel)
    const action = (title,cmd,glyph='',style='link')=>`<button class="${style}" type="button" data-lore="${cmd}">${glyph?icon(glyph,16):''}${title}</button>`
    const copyName = ()=>{
      const names=new Set(api.books().map(b=>b.name))
      const base=api.active().official?'我的世界书':api.active().name.slice(0,26)+' · 副本'
      if(!names.has(base))return base
      let n=2
      while(names.has(base+' '+n))n++
      return base+' '+n
    }
    function checkDirty(){
      const draft=view.draft
      const dirty=draft && (draft.name!==draft.initial.name||
        Object.keys(draft.fields).some(k=>draft.fields[k]!==draft.initial.fields[k]))
      if(dirty)window.addEventListener('beforeunload',warn)
      else window.removeEventListener('beforeunload',warn)
      return dirty
    }
    function closeDraft(){
      view.draft=null
      checkDirty()
    }
    function attempt(fn){
      try{fn()}catch(e){
        const error=find('.wb-fork:not([hidden]) .wb-error,.wb-editor .wb-error')
        if(error){error.textContent=e.message;error.focus()}
        toast(e.message)
      }
    }
    function leave(next){
      const proceed=()=>{closeDraft();attempt(next)}
      if(checkDirty())confirm('放弃未保存的修改？','本次修改尚未保存。继续后将丢弃草稿，已保存的条目不受影响。',proceed,'放弃修改')
      else proceed()
    }
    function select(id){
      state.loreRef=id||''
      draw()
    }
    function edit(row){
      const initial={name:row?.name??'',fields:row?.fields??api.schema(view.kind)}
      view.draft={book:api.active().id,kind:view.kind,id:row?.id??'',name:initial.name,fields:{...initial.fields},initial,fixed:row?.fixed===true}
      draw()
      find('.wb-editor :is(input:not([readonly]),textarea)')?.focus()
    }

    function bookTools(book){
      return `<div class="wb-books">
        <label for="wb-book">当前版本</label>
        <select id="wb-book" name="worldBook" autocomplete="off">
          ${api.books().map(b=>`<option value="${esc(b.id)}" ${book.id===b.id?'selected':''}>${esc(b.name)}${b.official?'（只读）':''}</option>`).join('')}
        </select>
        ${action('另存为','fork','copy','btn')}
        <div class="wb-files">
          ${action('导入','import','upload')}
          <input name="worldFile" type="file" accept=".json,application/json" hidden aria-label="导入世界书副本">
          ${book.official?'':action('导出','export','download')+action('删除版本','drop','','link wb-danger')}
        </div>
      </div>
      <form class="wb-fork" hidden>
        <label for="wb-copy-name">副本名称</label>
        <input id="wb-copy-name" name="copy" type="text" maxlength="36" required autocomplete="off" value="${esc(copyName())}">
        <button type="submit" class="btn primary">保存副本</button>${action('取消','cancelCopy')}
        <span class="wb-error" role="alert" tabindex="-1"></span>
      </form>
      <p class="hint wb-info">${book.official?'官方原版只读。另存副本后可自由编改。':'导出文件仅包含基于当前官方底稿的修改。'}已出场人物的本局信息请到人物志校录。
        ${api.volatile()?'<strong>浏览器无法持久保存，刷新前请导出副本。</strong>':''}</p>`
    }
    function list(matches){
      // 千余处地志按选中条目定位页码，桌面目录和手机下拉共用同一批结果。
      const selected=view.draft?.id??state.loreRef
      const size=20
      const start=Math.max(0,Math.floor(matches.findIndex(r=>r.id===selected)/size))*size
      const rows=matches.slice(start,start+size),pages=Math.ceil(matches.length/size)
      if(!rows.length)return `<p class="hint">${view.query?'没有匹配的条目。':'暂无条目。'}</p>`
      const page=(label,target)=>`<button class="link" type="button" ${target?'data-entry="'+esc(target.id)+'"':'disabled'}>${label}</button>`
      return `<div class="wb-list" aria-label="条目目录">
        ${rows.map(row=>{
          const sub=publicFields(row).find(([,v])=>v)?.[1]||types[row.kind]
          return `<button type="button" data-entry="${esc(row.id)}" aria-pressed="${selected===row.id}">
            <span><strong>${esc(row.name)}</strong>${tag(row)?`<small>${tag(row)}</small>`:''}</span>
            <span class="wb-sub">${esc(sub.slice(0,40))}</span></button>`
        }).join('')}
      </div>
      <select class="wb-mobile" name="entry" autocomplete="off" aria-label="选择条目">
        ${rows.some(x=>x.id===selected)?'':'<option value="">选择条目</option>'}
        ${rows.map(r=>`<option value="${esc(r.id)}" ${selected===r.id?'selected':''}>${esc(r.name)} ${tag(r)}</option>`).join('')}
      </select>
      ${matches.length<=size?'':`<div class="wb-paging">
        ${page('上一页',matches[start-size])}
        <select name="bookPage" autocomplete="off" aria-label="跳转目录页码">
          ${Array.from({length:pages},(_,i)=>`<option value="${esc(matches[i*size].id)}" ${i===start/size?'selected':''}>${i+1} / ${pages} 页</option>`).join('')}
        </select>
        ${page('下一页',matches[start+size])}</div>`}`
    }
    function fields(row,editing=false){
      const all=Object.entries(row.fields)
      function section(privateOnly){
        return all.flatMap(([key,value],i)=>{
          if(privateField(key)!==privateOnly)return []
          // 名册、地志先并列短字段，正文与未公开设定各自占一整行。
          const compact=/^(称号|别名|常驻地|势力|身份|所属州|类别)$/.test(key)&&value.length<40
          const cls=compact?'wb-field wb-short':'wb-field'
          if(editing){
            const isLong=value.length>28||/概述|相貌|作风|正文|地标|描述|经历|介绍|主持人|深交/.test(key)
            return `<label class="${cls}"><span>${esc(key)}</span>
              <textarea name="field${i}" data-field="${esc(key)}" maxlength="30000" ${key==='常驻正文'?'required':''} rows="${isLong?3:1}" autocomplete="off">${esc(value)}</textarea></label>`
          }
          if(!value.trim())return []
          const text=`<p>${esc(value)||'尚未填写'}</p>`
          return value.length>180
            ?`<details class="wb-long"><summary>${esc(key)}　<small>${value.length} 字</small></summary>${text}</details>`
            :`<div class="${cls}"><h3>${esc(key)}</h3>${text}</div>`
        }).join('')
      }
      const secrets=section(true)
      return `<div class="wb-grid">${section(false)||'<p class="hint">尚未填写公开资料。</p>'}</div>`+
        (secrets?`<details class="wb-secret"><summary>未公开设定 · 展开查看</summary>${secrets}</details>`:'')
    }
    function detail(row,book){
      const d=view.draft
      const note=view.kind==='global'?'这些设定由插件常驻注入，在第一步正式规划和第二步正文生效。程序判定与第三步核验规则独立。':''
      if(d)return `<form class="wb-editor">
        <div class="wb-heading">
          <h2 class="section-title">${d.id?'编辑':'新增'}${types[d.kind]}</h2>
          <div>${action('取消','cancel')}<button type="submit" class="btn primary">保存条目</button></div>
        </div>
        <span class="wb-error" role="alert" tabindex="-1"></span>
        ${note?`<p class="hint">${note}</p>`:''}
        <label class="wb-field"><span>${d.fixed?'分组名称（只读）':'名称'}</span>
          <input type="text" name="title" value="${esc(d.name)}" maxlength="64" autocomplete="off" ${d.fixed?'readonly':'required'}>
        </label>
        ${fields(d,true)}
      </form>`
      if(!row)return `<div class="wb-empty">${icon('book',34)}<p>${view.query?'未找到相符的公开资料。':'此处尚无条目。'}</p>
        ${view.query?action('清空搜索','clear'):action('新增'+types[view.kind],'add','plus','btn')}</div>`
      const restore=(row.changed||row.deleted)&&api.original(row.id)
      return `<div class="wb-heading"><h2 class="section-title">${esc(row.name)}</h2>
        ${row.deleted?'':`<div>${action('三步预演','preview','eye')}
          ${book.official?action('另存并编辑','edit','copy','btn primary'):action('编辑条目','edit','','btn primary')}</div>`}
      </div>
      ${row.deleted?'<p class="hint">此条目已从副本移除。下方为官方原文。</p>':note?`<p class="hint">${note}</p>`:''}
      ${fields(row.deleted?api.original(row.id)??row:row)}
      <div class="wb-bottom">
        ${restore?action('还原官方条目','restore','refresh'):''}
        ${!book.official&&!row.fixed&&!row.deleted?action('删除条目','remove','','link wb-danger'):''}
      </div>`
    }
    function changeKind(kind){
      if(kind!==view.kind)leave(()=>{view.kind=kind;view.query='';select('')})
    }
    function draw(filter=false){
      if(root.dataset.page!=='lore')return
      section(view.kind,changeKind)
      const book=api.active(),kind=view.kind
      const query=view.query.trim().toLowerCase()
      const rows=items(kind).filter(r=>match(r,query))
      const row=rows.find(r=>r.id===state.loreRef)??rows[0]
      if(!view.draft)state.loreRef=row?.id??''
      // 不替换输入法正在使用的搜索框。检索期间保留已展开的编辑草稿。
      if(filter){
        find('.wb-index').innerHTML=list(rows)
        if(!view.draft)find('.wb-sheet').innerHTML=detail(row,book)
        bind(book,row)
        return
      }
      root.innerHTML=`<div class="wb-page">
        ${bookTools(book)}
        <div class="wb-tools">
          <div class="wb-types" role="group" aria-label="世界书类别">
            ${Object.entries(types).map(([k,name])=>`<button type="button" data-kind="${k}" aria-pressed="${k===kind}">${name}<small>${api.list(k).length}</small></button>`).join('')}
          </div>
          <label class="wb-search">${icon('search',17)}
            <input name="loreSearch" type="search" aria-label="搜索当前类别" autocomplete="off" placeholder="搜索名称或公开内容…" value="${esc(view.query)}">
          </label>
          ${action('新增'+types[kind],'add','plus','btn')}
        </div>
        <div class="wb-leaves">
          <div class="wb-index">${list(rows)}</div>
          <section class="wb-sheet" aria-label="条目内容">${detail(row,book)}</section>
        </div>
      </div>`
      bind(book,row)
      const active=find('.wb-list button[aria-pressed=true]')
      if(active)active.parentElement.scrollTop=Math.max(0,active.offsetTop-active.parentElement.clientHeight/2)
    }

    function bind(book,row){
      const search=find('.wb-search input')
      search.oninput=search.oncompositionend=e=>{
        if(e.isComposing||view.query===search.value)return
        view.query=search.value
        draw(true)
      }
      const bookSelect=find('#wb-book')
      bookSelect.onchange=()=>{
        const id=bookSelect.value
        bookSelect.value=book.id
        leave(()=>{api.select(id);view.query='';draw()})
      }
      for(const btn of root.querySelectorAll('[data-kind]'))btn.onclick=()=>{
        changeKind(btn.dataset.kind)
      }
      for(const btn of root.querySelectorAll('[data-entry]'))btn.onclick=()=>leave(()=>{
        select(btn.dataset.entry)
        find('.wb-list button[aria-pressed=true]')?.focus({preventScroll:true})
      })
      const page=find('.wb-paging select')
      if(page)page.onchange=()=>{
        const id=page.value
        page.value=page.querySelector('option[selected]').value
        leave(()=>{select(id);find('.wb-paging select')?.focus({preventScroll:true})})
      }
      const mobile=find('.wb-mobile')
      if(mobile)mobile.onchange=()=>{
        const id=mobile.value
        mobile.value=view.draft?.id??state.loreRef
        if(id)leave(()=>{select(id);find('.wb-mobile')?.focus({preventScroll:true})})
      }
      const editor=find('.wb-editor')
      if(editor){
        const draft=view.draft
        editor.oninput=e=>{
          const field=e.target.dataset.field
          if(field!==undefined)draft.fields[field]=e.target.value
          else if(e.target.name==='title')draft.name=e.target.value
          checkDirty()
        }
        editor.onsubmit=e=>{
          e.preventDefault()
          attempt(()=>{
            if(draft.book!==api.active().id)throw Error('版本已切换，请返回原副本保存。')
            const {kind,id,name,fields}=draft
            const saved=api.save({kind,id,name:name.trim(),fields})
            closeDraft()
            view.query=''
            select(saved.id)
            toast('条目已保存到「'+book.name+'」')
          })
        }
      }
      const fork=find('.wb-fork')
      fork.onsubmit=e=>{
        e.preventDefault()
        attempt(()=>{api.fork(find('#wb-copy-name').value.trim());draw();toast('已选中新副本')})
      }
      const file=find('input[type=file]')
      file.onchange=async()=>{
        if(!file.files[0])return
        const sheet=find('.wb-page')
        try{
          sheet.inert=true
          await api.importFile(file.files[0])
          view.query=''
          if(sheet.isConnected)draw()
          toast('世界书已导入为新副本')
        }catch(err){toast(err.message)}
        finally{file.value='';sheet.inert=false}
      }

      const commands={
        clear:()=>{view.query='';draw()},
        fork:()=>leave(()=>{draw();find('.wb-fork').hidden=false;find('#wb-copy-name').select()}),
        cancelCopy:()=>{fork.hidden=true;find('[data-lore="fork"]').focus()},
        import:()=>leave(()=>{draw();find('input[type=file]').click()}),
        export:()=>{if(checkDirty())throw Error('请先保存或取消修改。');api.exportFile()},
        drop:()=>confirm('删除世界书版本？','将删除「'+book.name+'」及其中的全部个人修改和未保存的草稿。官方原版会保留。',()=>{
          attempt(()=>{api.drop(book.id);closeDraft();view.query='';draw();toast('版本已删除')})
        },'删除版本'),
        add:()=>leave(()=>{
          if(book.official){api.fork(copyName());toast('已创建个人副本')}
          view.query=''
          edit()
        }),
        edit:()=>{
          if(book.official){api.fork(copyName());toast('已创建个人副本')}
          edit(byId(row.id))
        },
        cancel:()=>leave(draw),
        preview:()=>{state.loreRef=row.id;go('prompts')},
        restore:()=>confirm('还原官方条目？','「'+row.name+'」将恢复为官方原文，副本内对此条目的修改会丢失。',()=>{
          attempt(()=>{api.restore(row.id);view.query='';select(row.id);toast('已还原官方条目')})
        },'还原'),
        remove:()=>confirm('删除条目？',row.added?'「'+row.name+'」为自建条目，删除后无法还原。':'「'+row.name+'」将从副本移除，可在原目录还原。',()=>{
          attempt(()=>{api.remove(row.id);draw();toast('条目已删除')})
        },'删除条目')
      }
      for(const btn of root.querySelectorAll('[data-lore]'))btn.onclick=()=>attempt(commands[btn.dataset.lore])
    }

    if(!view.draft&&state.loreRef&&!byId(state.loreRef)){
      const kind=Object.keys(types).find(k=>items(k).some(r=>r.id===state.loreRef))
      if(kind){view.kind=kind;view.query=''}
    }
    draw()
  })
})()
