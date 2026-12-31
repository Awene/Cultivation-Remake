// 当前分支的虚构纪要。保留已成章的文字，未落盘的候选不参与检索。
;(() => {
  const chapters = [
    ['第四章','雪谷巡山',37,48,'天玄剑宗 巡山令 韩映雪 兽迹',
      '晨课散时，沈青舟接下东线的巡山令。入谷不远，栈道上便断了人迹，只有一串新鲜的兽印直抵冰崖。循迹追去，他在崖下遇见了飞雪剑脉的韩映雪。两人以剑试探，积雪滑落，露出石阶上半道未干的水痕。'],
    ['第三章','剑坪听松',25,36,'天玄剑宗 松风 晨课',
      '沈青舟在天玄剑宗安顿下来。剑坪旁有一株古松，风过时，松针一阵响过一阵。他跟着众弟子练剑，渐渐能在风声中分辨出领剑师兄收腕的时机。冬末，山中传来了封路的消息。'],
    ['第二章','初引灵气',13,24,'入门 引气入体 天玄剑宗',
      '山门外的小院一连落了三日雪。沈青舟按师兄教的法门吐纳，到第四日清晨，一缕凉意终于随呼吸沉入丹田。再听见晨钟时，他已入了炼气期。'],
    ['第一章','负笈入山',1,12,'山门 旧友 问道',
      '沈青舟辞别故人，搭船北上。船家指给他看云中时隐时现的山门。下船后他独自走了半天，赶在暮鼓前抵达天玄剑宗。'],
    ['第一卷','叩问仙门',1,24,'天玄剑宗 入门 引气入体',
      '江北一别，沈青舟负笈跋山，循着一线钟声找到天玄剑宗。初到山中，举目无亲，全靠守门师兄指引才有了落脚处。雪霁之后，他在院中引气入体，自此正式踏上修行路。']
  ]
  const events = [
    ['冰崖', '沈青舟应韩映雪之邀出剑。两剑相击，崖边积雪散落，石阶上隐约现出一道水痕。', '沈青舟 韩映雪'],
    ['雪谷', '沈青舟沿兽迹走到冰崖下，第一次见到飞雪剑脉脉主韩映雪。她指了指崖壁，示意他放轻脚步。','沈青舟 韩映雪'],
    ['东线栈道','小径尽头，积雪中有一串兽印，前深后浅，直朝冰崖去了。沈青舟沿着兽印追查。','沈青舟 兽迹'],
    ['雪谷', '沈青舟从东线进入雪谷，风已转急，路上不见其他巡山弟子。','沈青舟 巡山'],
    ['执事堂', '沈青舟领了东线巡山令，约定巡过栈道和冰崖后，回执事堂交差。','沈青舟 巡山令'],
    ['剑坪', '晨钟过后，沈青舟随同门练剑。散课时，师兄嘱他今日去执事堂一趟。','沈青舟 晨课']
  ]
  const records = state => state.records ??= {filter:'全部', query:'', chosen:null,debug:false}
  const stageNames = ['规划','正文','结算']
  const plannerTools = {
    24:'search_memory',23:'prepare_character',22:'search_nodes',
    21:'search_nodes',20:'inspect_quests',19:'inspect_inventory'
  }
  const seconds = ms => (ms/1000).toFixed(1) + ' 秒'
  const total = r => r.ms.reduce((a,b)=>a+b,0)
  const resultText = r => r.status==='已落盘'?'已保存':r.status
  const pending = r => ['待核验','待补存'].includes(r.status)
  const floor = e => e.start===e.end ? '第 '+e.end+' 楼' : '第 '+e.start+'–'+e.end+' 楼'
  const limit = e => e.kind==='卷纲'?300:200
  const fields = ['title','summary','keywords']
  const same = (a,b) => fields.every(k=>a[k]===b[k])
  const normalize = s => s.trim().replace(/[\r\n]+/g,' ')
  const tags = s => [...new Set(s.split(/[\s,，、]+/).filter(Boolean))]
  function errors(entry,values){
    const issues={}
    if(!values.title || values.title.length>24)issues.title='请填写 1 到 24 字的标题。'
    if(!values.summary)issues.summary='请填写摘要。'
    else if(values.summary.length>limit(entry))issues.summary='还需删减 '+(values.summary.length-limit(entry))+' 字。'
    const keys=tags(values.keywords)
    if(!keys.length || keys.length>6 || keys.some(k=>k.length>16))issues.keywords='请填写 1 到 6 个关键词，每个不超过 16 字。'
    for(const k of fields)if(/[<>\x00-\x1f]/.test(values[k]))issues[k]='请移除尖括号和控制字符。'
    return issues
  }
  function originals(state) {
    return chapters.map(([name,title,start,end,keywords,summary])=>({
      name,title,start,end,keywords,summary,key:'outline'+start+'-'+end,kind:name.endsWith('章')?'章节':'卷纲'
    })).concat(state.rounds.map(r=>{
      const [name,summary,keywords]=events[24-r.id]
      return {name,title:r.title,start:r.id*2,end:r.id*2,summary,keywords,key:'event'+r.id,kind:'事件',round:r.id}
    }))
  }
  // 仅允许覆盖当前样例已知条目的文字。位置、人物身份、楼层和关联关系均取原样例。
  function revisions(state){
    const ui=records(state)
    if(ui.changes)return ui.changes
    const changes={},stored=Panel.load?.('memory',{})
    if(stored && typeof stored==='object'&&!Array.isArray(stored))for(const item of originals(state)){
      const patch=stored[item.key]
      if(!patch || typeof patch!=='object'||!fields.every(k=>typeof patch[k]==='string'))continue
      const values={title:patch.title.trim(),summary:normalize(patch.summary),keywords:tags(patch.keywords).join(' ')}
      if(!same(item,values)&&!Object.keys(errors(item,values)).length)changes[item.key]=values
    }
    return ui.changes=changes
  }
  Panel.memory=state=>{
    const changes=revisions(state)
    const through=pending(state.rounds[0])?46:48
    return originals(state).filter(e=>e.end<=through).map(e=>({...e,...changes[e.key]}))
  }
  Panel.memoryEdits=state=>{
    const base=new Map(originals(state).map(x=>[x.key,x]))
    return Panel.memory(state).filter(x=>!same(x,base.get(x.key))).map(current=>({current,base:base.get(current.key)}))
  }
  function readOnlyReason(state){
    if(state.scenario==='readonly')return '当前为只读模式，可查阅记忆和原稿。'
    if(pending(state.rounds[0]))return '请先处理第 48 楼的'+(state.scenario==='pending'?'核验':'补存')+'，再修订记忆。'
    return ''
  }

  function editMemory(root,e,{esc},save){
    const dialog=document.createElement('dialog')
    dialog.className='rec-editor'
    dialog.setAttribute('aria-labelledby','rec-editor-title')
    dialog.innerHTML=`<form novalidate>
      <header class="dialog-head"><h2 id="rec-editor-title">修改${e.kind}</h2><span class="hint">${floor(e)}</span></header>
      <label>标题<input name="title" type="text" autocomplete="off" value="${esc(e.title)}" aria-describedby="rec-title-err"></label>
      <span class="rec-error" id="rec-title-err"></span>
      <label><span class="rec-counter">摘要<small id="rec-count"></small></span>
        <textarea name="summary" rows="6" autocomplete="off" aria-describedby="rec-count rec-summary-err">${esc(e.summary)}</textarea></label>
      <span class="rec-error" id="rec-summary-err"></span>
      <label>关键词 <small class="hint">用空格或逗号分隔</small>
        <input name="keywords" type="text" autocomplete="off" value="${esc(e.keywords)}" aria-describedby="rec-keywords-err"></label>
      <span class="rec-error" id="rec-keywords-err"></span>
      <p class="hint">修订用于本机试阅和提示词预演，原稿会保留。楼层正文和人物变量保持原样。</p>
      <footer><button type="button" class="btn">取消</button><button type="submit" class="btn primary">保存修改</button></footer>
    </form>`
    root.append(dialog)
    const form=dialog.querySelector('form')
    const input=k=>form.elements.namedItem(k)
    function validate(){
      const values={title:input('title').value.trim(),summary:normalize(input('summary').value),keywords:tags(input('keywords').value).join(' ')}
      const issues=errors(e,values)
      dialog.querySelector('#rec-count').textContent=values.summary.length+' / '+limit(e)+' 字'
      for(const k of fields){
        input(k).setAttribute('aria-invalid',String(!!issues[k]))
        dialog.querySelector('#rec-'+k+'-err').textContent=issues[k]||''
      }
      return {issues,values}
    }
    form.oninput=validate
    form.onsubmit=ev=>{
      ev.preventDefault()
      const {issues,values}=validate()
      const bad=fields.find(k=>issues[k])
      if(bad){input(bad).focus();return}
      dialog.close()
      if(!same(e,values))save(values)
    }
    dialog.querySelector('button[type=button]').onclick=()=>dialog.close()
    dialog.onclose=()=>dialog.remove()
    validate()
    dialog.showModal()
  }

  // 宽屏以左目录选择，窄屏用同源下拉，避免把读到的正文挤到长列表之后。
  function choose(host,entries,active,label,onSelect) {
    const choices=host.querySelector('.rec-choices')
    choices.innerHTML=`<div class="rec-rail" role="group" aria-label="${label}">${entries.map(x=>
      `<button type="button" class="rec-pick" data-key="${x.key}">${x.row}</button>`).join('')}</div>
      <select aria-label="${label}" class="rec-select">${entries.map(x=>`<option value="${x.key}">${x.label}</option>`).join('')}</select>`
    const select=choices.querySelector('select')
    const buttons=choices.querySelectorAll('.rec-pick')
    function show(key) {
      select.value=key
      buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.key===key)))
      onSelect(entries.find(x=>x.key===key).item)
    }
    buttons.forEach(b=>b.onclick=()=>show(b.dataset.key))
    select.onchange=()=>show(select.value)
    show(entries.some(x=>x.key===active)?active:entries[0].key)
    if(active)choices.querySelector('[aria-pressed="true"]').scrollIntoView({block:'nearest'})
  }
  Panel.page('memory',(root,ctx)=>{
    const {state,icon,esc,go,confirm,toast}=ctx
    const ui=records(state)
    let list=Panel.memory(state)
    const base=originals(state)
    const reason=readOnlyReason(state)
    const filters=['全部','卷纲','章节','事件']
    root.innerHTML=`<div class="rec-memory">
      <div class="rec-tools">
        <div class="rec-filters" role="group" aria-label="记忆类型">${filters.map(k=>
          `<button type="button" data-kind="${k}">${k}<small>${k==='全部'?list.length:list.filter(e=>e.kind===k).length}</small></button>`).join('')}</div>
        <label class="rec-search">${icon('search',17)}<input name="memorySearch" type="search" autocomplete="off" aria-label="搜索记忆" placeholder="搜章节、人物或地点…" value="${esc(ui.query)}"></label>
      </div>
      ${reason?`<p class="rec-reason">${icon('lock',16)}${reason}</p>`:''}
      <div class="rec-body"><div class="rec-choices"></div><article class="rec-sheet" aria-live="polite"></article></div>
      <div class="rec-foot hint">${icon('info',16)}<span>只显示本分支已保存的记忆。${pending(state.rounds[0])?'第 48 楼尚未计入。':''}</span>
        <button type="button" class="link rec-config">自动总结${state.autoChapters?'已开启':'已关闭'}</button></div></div>`
    const search=root.querySelector('input')
    const filtersEl=root.querySelectorAll('[data-kind]')
    const sheet=root.querySelector('.rec-sheet')
    function matches(e){
      const q=ui.query.trim().toLowerCase()
      return (ui.filter==='全部'||e.kind===ui.filter) &&
        [e.title,e.summary,e.keywords,e.name,e.kind,floor(e),'沈青舟'].some(x=>x.toLowerCase().includes(q))
    }
    function draw() {
      ctx.section(ui.filter,key=>filter(key,''))
      const result=list.filter(matches)
      filtersEl.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.kind===ui.filter)))
      const body=root.querySelector('.rec-body')
      body.classList.toggle('rec-empty',!result.length)
      if(!result.length){
        root.querySelector('.rec-choices').replaceChildren()
        sheet.innerHTML=`<h2>没有找到相关记忆</h2><p>试试「雪谷」或「韩映雪」。</p><button class="btn" type="button">查看全部</button>`
        sheet.querySelector('button').onclick=()=>{filter('全部','');search.focus()}
        return
      }
      choose(root,result.map(e=>({
        key:e.key,item:e,label:`${e.name}　${esc(e.title)}　${floor(e)}${ui.changes[e.key]?'　已修订':''}`,
        row:`<span>${e.kind==='事件'?e.kind:e.name}${ui.changes[e.key]?' · 已修订':''}<small>${floor(e)}</small></span><strong>${esc(e.title)}</strong>`
      })),ui.chosen,'选择记忆',e=>{
        ui.chosen=e.key
        const original=base.find(x=>x.key===e.key)
        const revised=!same(e,original)
        function save(change){
          if(!sheet.isConnected||ui.chosen!==e.key||readOnlyReason(state)||!Panel.memory(state).some(x=>x.key===e.key&&same(e,x))){
            toast('当前候选已变化，请重新打开记忆。')
            return
          }
          const restore=!change||same(change,original)
          if(restore)delete ui.changes[e.key]
          else ui.changes[e.key]=change
          const persisted=Panel.store?.('memory',ui.changes)
          list=Panel.memory(state)
          const current=list.find(x=>x.key===e.key)
          filter(ui.filter,matches(current)?ui.query:'',e.key)
          sheet.querySelector('.rec-edit').focus({preventScroll:true})
          toast((restore?'已还原原稿':'已保存修订')+(persisted?'':'，本机存储不可用，仅本页有效'))
        }
        const related=list.filter(x=>e.kind==='卷纲' ? x.kind==='章节'&&x.end<=e.end :
          e.kind==='章节' ? x.kind==='事件' && x.start>=e.start&&x.end<=e.end : x.kind==='章节'&&x.start<=e.start&&x.end>=e.end)
        sheet.innerHTML=`<div class="rec-source">${icon(e.round?'pin':'book',17)} ${e.name}　${floor(e)}${revised?'<span class="rec-revised">已修订</span>':''}</div>
          <h2>${esc(e.title)}</h2><p class="rec-summary">${esc(e.summary)}</p>
          <div class="rec-keys">${e.keywords.split(' ').map(x=>`<button class="link" type="button" data-tag="${esc(x)}" aria-label="搜索${esc(x)}">${esc(x)}</button>`).join('')}</div>
          <div class="rec-actions">
            <button type="button" class="btn rec-edit" ${reason?'disabled':''}>修改内容</button>
            <button type="button" class="link rec-prompt">预演提示词 ${icon('right',14)}</button>
          </div>
          ${revised?`<details class="rec-original"><summary>查看原稿</summary>
            <h3>${esc(original.title)}</h3><p>${esc(original.summary)}</p><p class="hint">${esc(original.keywords)}</p>
            <button type="button" class="link rec-restore" ${reason?'disabled':''}>${icon('refresh',15)}还原原稿</button></details>`:''}
          ${related.length?`<div class="rec-related"><h3>${e.kind==='章节'?'章内事件':e.kind==='卷纲'?'卷内章节':'所属章节'}</h3>
          ${related.map(x=>`<button type="button" data-entry="${x.key}">${esc(x.title)}${icon('right',13)}</button>`).join('')}</div>`:''}
          ${e.round?`<button type="button" class="link rec-inspect">查看第 ${e.round} 回合诊断 ${icon('right',14)}</button>`:''}`
        sheet.querySelector('.rec-prompt').onclick=()=>{state.memoryRef=e.key;go('prompts')}
        sheet.querySelector('.rec-edit').onclick=()=>editMemory(root,e,ctx,save)
        if(revised)sheet.querySelector('.rec-restore').onclick=()=>{
          confirm('还原原稿','「'+e.title+'」的标题、摘要和关键词将恢复原样。其他记忆保持不变。',()=>save(null),'还原')
        }
        sheet.querySelectorAll('[data-tag]').forEach(b=>b.onclick=()=>{filter('全部',b.dataset.tag);search.focus()})
        sheet.querySelectorAll('[data-entry]').forEach(b=>b.onclick=()=>{
          filter('全部','',b.dataset.entry)
          sheet.querySelector('h2').tabIndex=-1
          sheet.querySelector('h2').focus()
        })
        if(e.round)sheet.querySelector('.rec-inspect').onclick=()=>{state.selectedRound=e.round;go('diagnostics')}
      })
    }
    function filter(kind,query,key=null){
      ui.filter=kind
      ui.query=query
      ui.chosen=key
      if(search.value!==query)search.value=query
      draw()
    }
    search.oninput=()=>filter(ui.filter,search.value)
    filtersEl.forEach(b=>b.onclick=()=>filter(b.dataset.kind,ui.query))
    root.querySelector('.rec-config').onclick=()=>go('game')
    draw()
  })

  Panel.page('diagnostics',(root,{state,icon,go})=>{
    const ui=records(state)
    root.innerHTML=`<div class="rec-diagnostics"><div class="rec-body">
      <div class="rec-choices"></div><article class="rec-sheet" aria-live="polite"></article></div>
      <div class="rec-foot hint">${icon('lock',16)}<span>仅展示脱敏摘要，省略正文、密钥和请求原文。</span></div></div>`
    choose(root,state.rounds.map(r=>({
      key:String(r.id),item:r,label:`第 ${r.id} 回合　${r.title}　${resultText(r)}`,
      row:`<span>第 ${r.id} 回合<small>${r.time}</small></span>
      <strong>${r.title}<small class="${pending(r)?'rec-warn':''}">${resultText(r)}</small></strong>`
    })),String(state.selectedRound),'选择回合',r=>{
      state.selectedRound=r.id
      const sum=total(r),req=r.req.reduce((a,b)=>a+b,0)
      const cause={
        待核验:'结算请求超时，正文已保留。仅重试结算可避免重复生成正文。',
        待补存:'核验已完成，保存时未收到确认。先核对当前候选，再补存，无需再次请求模型。',
        重试成功:'首次核验超时，重试结算后已保存。沿用了原正文。'
      }[r.status]
      const sheet=root.querySelector('.rec-sheet')
      sheet.innerHTML=`<div class="rec-source">${icon('clock',17)} 第 ${r.id*2} 楼　候选 1　${r.time}</div>
        <h2>${r.title}</h2>
        <div class="rec-totals"><strong>${seconds(sum)}</strong><span>共 ${req} 次请求</span><span class="${pending(r)?'rec-warn':''}">${icon(pending(r)?'alert':'check',16)}${resultText(r)}</span></div>
        <div class="rec-chart" role="group" aria-label="各阶段耗时和请求次数">${stageNames.map((name,i)=>
          `<div><strong>${name}</strong><span aria-hidden="true"><i style="width:${r.ms[i]/(sum||1)*100}%"></i></span><b>${seconds(r.ms[i])}</b><small>${r.req[i]} 次</small></div>`).join('')}</div>
        ${cause?`<p class="rec-cause ${pending(r)?'rec-warn':''}">${cause}</p>`:''}
        <div class="rec-actions"><button class="btn primary rec-trace" type="button">查看交接与变量 ${icon('right',16)}</button>
          <button class="btn rec-feedback" type="button">${icon('feedback',16)}反馈本回合</button></div>
        <details ${ui.debug?'open':''}><summary>开发者详情</summary>
          <dl><dt>回合状态</dt><dd translate="no">${({待核验:'PENDING_SETTLEMENT',待补存:'PENDING_SAVE'})[r.status]||'COMMITTED'}</dd>
          <dt>计时范围</dt><dd>三段生成耗时合计，含重试，不计写盘和后台总结。</dd>
          <dt>规划与核验</dt><dd>${r.req[0]+r.req[2]} 次请求</dd>
          <dt>正文生成</dt><dd>TT 主连接，${r.req[1]} 次请求</dd>
          <dt>规划工具</dt><dd translate="no">${plannerTools[r.id]}、submit_plan_handoff</dd>
          <dt>结算工具</dt><dd>${r.status==='待核验'?'超时，未收到提交':'<span translate="no">submit_settlement</span>'}</dd>
          <dt>异常记录</dt><dd>${({待核验:'核验超时',待补存:'写入未确认',重试成功:'核验超时后重试'})[r.status]||'无'}</dd></dl>
        </details>${pending(r)?'<button class="btn rec-resolve" type="button">返回概览处理</button>':''}`
      const details=sheet.querySelector('details')
      sheet.querySelector('.rec-feedback').onclick=()=>go('feedback')
      sheet.querySelector('.rec-trace').onclick=()=>go('trace')
      details.ontoggle=()=>{if(details.isConnected)ui.debug=details.open}
      if(pending(r))sheet.querySelector('.rec-resolve').onclick=()=>go('home')
    })
  })
})()
