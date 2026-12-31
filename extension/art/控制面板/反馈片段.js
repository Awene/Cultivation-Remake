// 只处理本地试阅样例。历史、当前副本和玩家手工对照必须分别标明来源。
;(()=>{
  const categories=['提示词','世界书','记忆','MVU','对话']
  const origins=['回合样例','当前试阅副本','当前记忆修订','手工对照']
  const limit=600, maxItems=12
  const chars=s=>Array.from(s)
  const length=s=>chars(s).length
  const bytes=s=>new TextEncoder().encode(s).length
  const secret=/(?:\bsk-[a-z0-9_-]{12,}|(?:authorization|cookie|api[_ -]?key|access[_ -]?token|password)\s*["']?\s*[:=]|bearer\s+\S+|\/api\/webhooks\/\d+\/|https?:\/\/[^\s]+|-----BEGIN [^\n]*PRIVATE KEY)/i
  const valid=(ok,message)=>{if(!ok)throw Error(message)}
  const stringify=v=>v==null?'':typeof v==='string'?v:JSON.stringify(v)
  const clip=s=>chars(s).slice(0,limit).join('')
  const parts=row=>Object.hasOwn(row,'excerpt')?['excerpt']:['before','after']
  const label={before:'改前',after:'改后',excerpt:'片段'}
  const trimField=s=>s.replace(/\s+/g,' ').slice(0,100)
  const events=(state,anchor,depth)=>{
    const index=state.rounds.findIndex(r=>r.id===anchor)
    valid(index>=0&&[1,2,3].includes(depth)&&index+depth<=state.rounds.length,'请重新选择关联回合和范围。')
    return state.rounds.slice(index,index+depth).map(r=>r.id)
  }
  // 按 Unicode 字符定位。两处变化之间若有至少 8 个连续相同字符，分开供玩家选择。
  // 仅在本机用相同片段辅助对齐，不将它们写入报告。
  function differences(before,after){
    const a=chars(stringify(before)),b=chars(stringify(after))
    const changes=[]
    const width=8
    function visit(startA,endA,startB,endB,level){
      while(startA<endA&&startB<endB&&a[startA]===b[startB]){startA++;startB++}
      while(startA<endA&&startB<endB&&a[endA-1]===b[endB-1]){endA--;endB--}
      if(startA===endA&&startB===endB)return
      if(level<7&&Math.min(endA-startA,endB-startB)>=width){
        const indices=new Map()
        for(let i=startA;i<=endA-width;i++){
          const key=a.slice(i,i+width).join('')
          if(!indices.has(key))indices.set(key,i)
        }
        let split,dist=Infinity
        for(let j=startB;j<=endB-width;j++){
          const i=indices.get(b.slice(j,j+width).join(''))
          if(i===undefined)continue
          const score=Math.abs(i*2-startA-endA)+Math.abs(j*2-startB-endB)
          if(score<dist){dist=score;split=[i,j]}
        }
        if(split){
          const [i,j]=split
          visit(startA,i,startB,j,level+1)
          visit(i+width,endA,j+width,endB,level+1)
          return
        }
      }
      changes.push({startAt:startA+1,before:a.slice(startA,Math.min(endA,startA+limit)).join(''),
        after:b.slice(startB,Math.min(endB,startB+limit)).join(''),
        ...(Math.max(endA-startA,endB-startB)>limit?{partial:true}:{})})
    }
    visit(0,a.length,0,b.length,0)
    return changes
  }
  function rowsFor(state,anchor,depth){
    const rounds=events(state,anchor,depth)
    const rows=[]
    const excerpt=(category,round,field,value)=>{
      if(value)rows.push({category,origin:origins[0],round,field,excerpt:clip(value),...(length(value)>limit?{partial:true}:{})})
    }
    function change(category,origin,field,a,b){
      for(const diff of differences(a,b))rows.push({category,origin,field:trimField(field),...diff})
    }
    for(const round of rounds){
      const t=Panel.trace(state,round)
      for(const section of t.briefText.split(/\n(?=【)/)){
        const match=section.match(/^【([^】]+)】/)
        excerpt('提示词',round,'第二步简报 · '+(match?.[1]||'正文'),section.slice(match?.[0].length||0).trim())
      }
      for(const [index,e] of (t.settlement.memoryOps?.addEvents||[]).entries()){
        excerpt('记忆',round,(t.committed?'新增事件':'待写入事件')+' '+(index+1),e.summary)
      }
      for(const c of t.changes){
        rows.push({category:'MVU',origin:origins[0],round,field:(t.committed?'已写入 · ':'未写入 · ')+c.field,
          before:stringify(c.before),after:stringify(c.after)})
      }
      excerpt('对话',round,'玩家输入',t.input)
      t.prose.split(/\n+/).forEach((p,i)=>excerpt('对话',round,'正文第 '+(i+1)+' 段',p))
    }
    // 试阅没有记录每个回合所用的副本版本。这些对照不关联到某一历史楼层。
    const book=Panel.world(state)
    let sequence=0
    for(const kind of ['global','person','place']){
      for(const item of book.list(kind,{deleted:true})){
        if(!item.changed&&!item.added&&!item.deleted)continue
        const old=book.original(item.id),now=item.deleted?null:item
        const type=kind==='global'?'常驻设定':kind==='person'?'人物':'地志'
        const prefix=type+' · '+(old?old.name+' ['+old.id+']':'自建条目 '+(++sequence))+' · '
        const fieldName=item.deleted?'删除条目':item.added?'新增条目':'名称'
        change('世界书',origins[1],prefix+fieldName,old?.name,now?.name)
        if(!now)continue
        for(const [key,value] of Object.entries(now.fields)){
          change('世界书',origins[1],prefix+key,old?.fields[key],value)
        }
      }
    }
    for(const {base,current} of Panel.memoryEdits(state)){
      if(!rounds.some(r=>current.start<=r*2&&r*2<=current.end))continue
      for(const [key,name] of [['title','标题'],['summary','摘要'],['keywords','关键词']]){
        change('记忆',origins[2],current.kind+' · '+current.start+'–'+current.end+' 楼 · '+name,base[key],current[key])
      }
    }
    return rows
  }

  // 最终只重建勾选的字段，绝不序列化表单、整条原始记录或手工对照的原稿。
  function packageFor(state,anchor,draft){
    if(!draft?.items?.length)return
    valid(draft.anchor===anchor,'关联回合已经变化，请重新选择内容。')
    const range=events(state,anchor,draft.depth)
    valid(Array.isArray(draft.items)&&draft.items.length<=maxItems,'最多可选择 12 项。')
    const items=draft.items.map(x=>{
      valid(categories.includes(x.category)&&origins.includes(x.origin)&&typeof x.field==='string'&&x.field.length<=120,'内容来源无效。')
      const row={category:x.category,origin:x.origin,field:x.field}
      if(x.origin===origins[0]){
        valid(range.includes(x.round),'所选片段超出了本次范围。')
        row.round=x.round
      }
      for(const k of parts(x)){
        valid(typeof x[k]==='string'&&length(x[k])<=limit,'请将每段内容缩减到 600 字以内。')
        row[k]=x[k]
      }
      valid(parts(row).some(k=>row[k].trim()),'请移除空白片段。')
      valid(![row.field,...parts(row).map(k=>row[k])].some(s=>secret.test(s)),'所选片段可能包含密钥或网址，请先遮盖或移除。')
      if(Number.isSafeInteger(x.startAt)&&x.startAt>0)row.startAt=x.startAt
      if(x.category==='世界书'&&x.origin===origins[1])row.baseRevision=Panel.base.id
      if(x.partial===true)row.partial=true
      if(x.edited===true)row.edited=true
      return row
    })
    return {anchor,depth:draft.depth,items}
  }
  function measure(packet){
    const size=bytes(JSON.stringify(packet,null,2))
    valid(size<=32*1024,'报告超过 32 KiB，请减少片段或缩短文字。')
    return size
  }
  function mask(items,phrase){
    const term=phrase.trim()
    let hits=0,labels=0
    if(term)for(const item of items){
      if(item.field.includes(term))labels++
      for(const k of parts(item)){
        const pieces=item[k].split(term)
        if(pieces.length===1)continue
        hits+=pieces.length-1
        item[k]=pieces.join('〔已遮盖〕')
        item.edited=true
      }
    }
    return {hits,labels}
  }
  Panel.evidence={events,rowsFor,differences,packageFor,measure,secret,mask}

  function showRows(items,esc){
    return items.map(x=>`<article class="ev-entry">
      <b>${esc(x.category)} · ${esc(x.field)}</b>
      <small>${esc(x.origin)}${x.round?' · 第 '+x.round+' 回合':''}${x.startAt?' · 原稿第 '+x.startAt+' 字起':''}${x.partial?' · 节选':''}${x.edited?' · 玩家已编辑':''}</small>
      ${parts(x).map(k=>`<div class="ev-${k}"><strong>${label[k]}</strong><span>${esc(x[k]||'（空）')}</span></div>`).join('')}
    </article>`).join('')
  }
  Panel.evidenceView=(packet,esc)=>packet.evidence?`<div class="ev-view">
    <h3>所选内容 · ${packet.evidence.items.length} 项</h3>
    ${showRows(packet.evidence.items,esc)}
  </div>`:''

  Panel.pickEvidence=({root,state,anchor,initial,esc,done})=>{
    const dialog=document.createElement('dialog')
    dialog.className='ev-dialog'
    dialog.setAttribute('aria-labelledby','ev-title')
    const maxDepth=Math.min(3,state.rounds.length-state.rounds.findIndex(r=>r.id===anchor))
    let depth=initial?.depth||1,active='提示词',rows=rowsFor(state,anchor,depth)
    const chosen=structuredClone(initial?.items||[])
    const known=(a,b)=>a.category===b.category&&a.round===b.round&&a.origin===b.origin&&a.field===b.field&&a.startAt===b.startAt
    const manual=chosen.filter(x=>x.origin===origins[3])
    dialog.innerHTML=`<div class="dialog-head"><h2 id="ev-title">选择片段与改动</h2><button type="button" data-cancel>取消</button></div>
      <div class="ev-range"><label>回合范围 <select name="depth">${Array.from({length:maxDepth},(_,i)=>`<option value="${i+1}" ${depth===i+1?'selected':''}>${i?'第 '+state.rounds[state.rounds.findIndex(r=>r.id===anchor)+i].id+'–'+anchor+' 回合':'仅第 '+anchor+' 回合'}</option>`).join('')}</select></label>
      <span class="hint">同一分支，最多往前两回合</span></div>
      <div class="ev-tabs" role="group" aria-label="内容类别">${[...categories,'已选'].map(c=>`<button type="button" data-tab="${c}">${c}</button>`).join('')}</div>
      <section class="ev-body"></section>
      <div class="ev-tail"><span class="hint" role="status"></span><button class="btn primary" data-done type="button">保留选择</button></div>`
    root.append(dialog)
    const $=s=>dialog.querySelector(s),body=$('.ev-body')
    const prompt={before:'写到冰崖便停笔，不替玩家做决定。',after:'写到山门便停笔，不替玩家做决定。'}
    const texts={before:'',after:'',stage:'第二步正文'}
    const hints={
      '提示词':'回合样例只保存了第二步简报。勾选后可删改片段。若改过提示词模板，可手工对比同一段的改前和改后文本。',
      '世界书':'仅列当前试阅副本与官方版的字段差异，含常驻设定。适用于当前副本，无法证明出错时已生效。',
      '记忆':'显示所选回合的新增事件和覆盖这些楼层的记忆修订。修订以当前试阅原稿为基准。',
      'MVU':'仅显示所选回合发生变化的字段，包含写入状态。未写入的值仍是候选。',
      '对话':'玩家输入与正文分段列出，可删除无关内容。不会附带其他聊天。',
      '已选':'报告只附带以下内容。可删减、遮盖或取消选择。每段最多 600 字。'
    }
    const close=()=>{dialog.close();dialog.remove()}
    function tally(){
      const n=chosen.length
      const total=bytes(JSON.stringify(chosen,null,2))
      $('[data-tab=已选]').textContent='已选 '+n
      $('.ev-tail span').textContent='已选 '+n+' / '+maxItems+' 项 · '+(total/1024).toFixed(1)+' KiB'
    }
    function draw(){
      dialog.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===active)))
      const list=active==='已选'?[...chosen]:[...manual,...rows].filter(x=>x.category===active)
      body.innerHTML=`<p class="hint">${hints[active]}</p>
        ${active==='已选'&&list.length?`<div class="ev-mask">
          <label>统一遮盖 <input type="search" name="mask" maxlength="600" placeholder="输入姓名或原句…" autocomplete="off"></label>
          <button class="btn" data-mask type="button">遮盖全部匹配</button>
          <span class="hint" role="status">只替换已选正文和改动值中的相同文字。请另行核对字段名与问题描述。</span>
        </div>`:''}
        ${active==='提示词'?`<details class="ev-compare"><summary>对比手改提示词</summary>
          <p class="hint">按原稿位置拆分改动，每处单独勾选。两份原稿只在此窗口使用。</p>
          <label class="ev-stage">来源 <select name="manualStage"><option>第一步规划</option><option>第二步正文</option><option>第三步核验</option><option>酒馆预设</option></select></label>
          <div class="ev-pair">${['before','after'].map(k=>`<label>${label[k]}<textarea name="${k}" rows="3" maxlength="12000" autocomplete="off">${esc(texts[k])}</textarea></label>`).join('')}</div>
          <button class="btn" type="button" data-diff>提取差异</button> <button class="link" type="button" data-demo>填入对照示例</button>
          <p role="status"></p></details>`:''}
        ${!list.length?`<p class="ev-empty">${active==='已选'?'还没有勾选内容。':active==='世界书'?'当前没有个人改动。可先在世界书另存并修改一项。':'此范围内暂无可选内容。'}</p>`:''}
        ${list.map((r,i)=>{
          const x=chosen.find(c=>known(c,r))||r
          return `<article class="ev-row">
          <label class="ev-title"><input type="checkbox" name="piece" value="${i}" ${chosen.includes(x)?'checked':''}>
            <span>${esc(x.field)}<small>${esc(x.origin)}${x.round?' · 第 '+x.round+' 回合':''}${x.startAt?' · 原稿第 '+x.startAt+' 字起':''}${x.partial?' · 仅前 600 字':''}</small></span></label>
          <div class="ev-values">${parts(x).map(k=>`<label class="ev-${k}"><span>${label[k]}</span>
            <textarea data-part="${k}" rows="${Math.min(5,Math.ceil(length(x[k])/32)||1)}" autocomplete="off" ${chosen.includes(x)?'':'readonly'} placeholder="（空）">${esc(x[k])}</textarea></label>`).join('')}</div>
          </article>`
        }).join('')}`
      body.scrollTop=0
      if($('.ev-mask')){
        const search=$('[name=mask]')
        $('[data-mask]').onclick=()=>{
          if(!search.value.trim()){search.focus();return}
          const {hits,labels}=mask(chosen,search.value)
          draw()
          $('.ev-mask [role=status]').textContent='已遮盖 '+hits+' 处。'+(labels?'还有 '+labels+' 个字段名含有该文字，请取消相关条目。':'请另行检查描述和可能的同义表述。')
          $('[name=mask]').focus({preventScroll:true})
        }
        search.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();$('[data-mask]').click()}}
      }
      if(active==='提示词'){
        const compare=$('.ev-compare')
        $('[name=manualStage]').value=texts.stage
        $('[name=manualStage]').onchange=e=>{texts.stage=e.target.value}
        for(const k of ['before','after'])$('textarea[name='+k+']').oninput=e=>{texts[k]=e.target.value}
        $('[data-demo]').onclick=()=>{
          Object.assign(texts,prompt)
          for(const k of ['before','after'])$('textarea[name='+k+']').value=texts[k]
        }
        $('[data-diff]').onclick=()=>{
          const error=compare.querySelector('[role=status]')
          if(!texts.before.trim()||!texts.after.trim()){error.textContent='请填入两份原文。';return}
          if(secret.test(texts.before)||secret.test(texts.after)){error.textContent='请先移除密钥或地址。';return}
          const patches=differences(texts.before,texts.after)
          if(!patches.length){error.textContent='两段文字相同，没有差异。';return}
          const start=manual.reduce((n,x)=>Math.max(n,Number(x.field.split(' ').at(-1))||0),0)+1
          manual.unshift(...patches.map((patch,i)=>({category:active,origin:origins[3],field:texts.stage+' · 提示词改动 '+(start+i),...patch})))
          texts.before=texts.after=''
          draw()
          $('input[name=piece]').focus()
        }
      }
      body.querySelectorAll('input[name=piece]').forEach((cb,i)=>{
        const row=list[i],box=cb.closest('article')
        cb.onchange=()=>{
          if(cb.checked){
            if(chosen.length>=maxItems){cb.checked=false;$('.ev-tail span').textContent='最多选择 12 项，请先移除一项。';return}
            chosen.push({...row})
          }else{
            const index=chosen.findIndex(c=>known(c,row))
            if(index>=0)chosen.splice(index,1)
            if(active==='已选'){draw();return}
          }
          for(const el of box.querySelectorAll('textarea')){
            el.readOnly=!cb.checked
            if(!cb.checked)el.value=row[el.dataset.part]
          }
          tally()
        }
        for(const el of box.querySelectorAll('textarea'))el.oninput=()=>{
          const item=chosen.find(c=>known(c,row))
          if(!item)return
          item[el.dataset.part]=el.value
          item.edited=true
          tally()
        }
      })
      tally()
    }
    $('[name=depth]').onchange=e=>{
      depth=Number(e.target.value)
      const range=events(state,anchor,depth)
      for(let i=chosen.length-1;i>=0;i--)if(chosen[i].round&&!range.includes(chosen[i].round))chosen.splice(i,1)
      rows=rowsFor(state,anchor,depth)
      draw()
    }
    dialog.querySelectorAll('[data-tab]').forEach(btn=>btn.onclick=()=>{active=btn.dataset.tab;draw()})
    $('[data-cancel]').onclick=close
    dialog.onclose=()=>dialog.remove()
    $('[data-done]').onclick=()=>{
      try{
        const draft=packageFor(state,anchor,{anchor,depth,items:chosen})
        if(draft)measure(draft)
        done(draft)
        close()
      }catch(e){
        if(active!=='已选'){active='已选';draw()}
        $('.ev-tail span').textContent=e.message
      }
    }
    draw()
    dialog.showModal()
  }
})()
