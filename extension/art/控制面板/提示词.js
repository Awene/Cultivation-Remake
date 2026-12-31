// 离线预演。用户可指定模型本来要生成的选组、节拍和正文。
;(()=>{
  const labels={plan:'正式规划',select:'选择工具组',write:'正文简报',settle:'变量核验'}
  const json=v=>JSON.stringify(v,null,2)
  const clean=s=>s.trim()
  Panel.page('prompts',(root,{state,go,toast,icon,esc,section})=>{
    const book=Panel.world(state),memories=Panel.memory(state)
    const ui=state.preview??={
      input:'我蹲下查看水痕，问韩映雪，这里可有妖兽出没？',
      beat:'沈青舟就眼前的线索发问，韩映雪按她所知作答，不替玩家决定下一步。',
      prose:'韩映雪收剑入鞘，俯身拨开石阶旁的薄雪。“你看，这两道爪印，一深一浅。”她抬手指向冰崖下的窄道。',
      groups:['地点回查'],stage:'plan'
    }
    function detach(){
      delete ui.ref
      delete ui.memoryKey
      delete ui.round
    }
    const from=state.previewFrom
    delete state.previewFrom
    if(from){
      detach()
      ui.stage='plan'
      if(from==='lore')ui.ref=state.loreRef
      if(from==='memory')ui.memoryKey=state.memoryRef
      if(from==='trace'){
        const t=Panel.trace(state)
        ui.input=t.input
        ui.beat=t.handoff.beats.map(b=>b.summary).join('')
        ui.prose=t.prose
        ui.round=state.selectedRound
      }
    }
    const ref=ui.ref&&['global','person','place'].flatMap(k=>book.list(k)).find(x=>x.id===ui.ref)
    const memory=memories.find(x=>x.key===ui.memoryKey)
    const source=ref?.name||memory?.title||(ui.round?'取用第 '+ui.round+' 回合的输入和示例正文':'')
    const $=s=>root.querySelector(s)
    root.innerHTML=`<div class="pp">
      <div class="pp-line">
        <h2 class="section-title">模拟一次输入</h2>
        <button class="link pp-book" type="button">${icon('book',16)}${esc(book.active().name)} ${icon('right',14)}</button>
      </div>
      <form class="pp-form" autocomplete="off">
        <div class="pp-write">
          <textarea aria-label="模拟玩家输入" name="input" rows="2" maxlength="8000" required>${esc(ui.input)}</textarea>
          <button class="btn primary" type="submit">${icon('eye',17)}组装预演</button>
        </div>
        <div class="pp-line pp-source">
          <span class="hint">雪谷样例 · 离线组装，不发送请求</span>
          ${source?`<button type="button" class="link pp-detach" title="移除选取">${esc(source)}${ui.round?'':icon('close',15)}</button>`:''}
          <details class="pp-assumptions">
            <summary>调整工具组、场记和示例正文</summary>
            <div class="pp-options">
              <p class="hint">模拟第一步选组。常驻工具始终可用，预演不会执行战斗、交易等行动。</p>
              <div class="pp-groups">${Panel.groups.map(g=>`<label><input type="checkbox" value="${esc(g)}" name="groups" ${ui.groups.includes(g)?'checked':''}> ${esc(g)}</label>`).join('')}</div>
              <label>交给正文模型的场记<textarea name="beat" rows="2" maxlength="1000" required>${esc(ui.beat)}</textarea></label>
              <label>交给结算模型的示例正文<textarea name="prose" rows="3" maxlength="18000" required>${esc(ui.prose)}</textarea></label>
              <p class="hint">预演从最新已保存的雪谷样例继续，引用旧回合只带入文本。更换输入后，请相应调整场记和正文。</p>
              <button class="btn" type="submit">应用并重新组装</button>
            </div>
          </details>
        </div>
      </form>
      <p role="status" class="pp-status" aria-live="polite"></p>
      <section class="pp-output">
        <div class="pp-steps" role="group" aria-label="提示词阶段">
          ${[['plan','一','规划',Panel.connectionLabel(state.planner)],['write','二','正文','酒馆当前连接'],['settle','三','结算',Panel.connectionLabel(state.planner)]].map(([id,n,title,model])=>
            `<button type="button" data-pp="${id}"><span>${n}</span>${title}<small>${esc(model||'未选择连接')}</small></button>`).join('')}
        </div>
        <div class="pp-result"></div>
      </section>
    </div>`
    const form=$('form'),status=$('.pp-status'),result=$('.pp-result')
    let output
    $('.pp-book').onclick=()=>go('lore')
    if(ui.round){
      const tag=$('.pp-detach')
      tag.title='返回回合记录'
      tag.onclick=()=>go('trace')
    }else if(source)$('.pp-detach').onclick=()=>{
      detach()
      $('.pp-detach').remove()
      assemble()
    }
    function draw(){
      section(ui.stage,key=>{ui.stage=key;draw()})
      const k=ui.stage,part=output[k],planning=k==='plan'||k==='select'
      const tools=part.tools
      const msgs=[...(part.system?[['system','系统提示词',part.system]]:[]),
        ['user',k==='write'?'模拟末条用户消息':'用户消息',part.user]]
      const full=msgs.map(([role,,body])=>'['+role+']\n'+body).join('\n\n')+(tools?'\n\n[tools]\n'+json(tools):'')
      const desc={
        select:'先用场景和输入选择工具组。这次请求还没有加入常驻世界设定。',
        plan:'包含 '+output.globals+' 组常驻设定。'+(output.refs.length?'试阅附录按名称或手选补入公开资料（最多四条） · '+output.refs.join('、'):'未附加点名资料。'),
        write:'插件把简报追加到最后一条用户消息。酒馆预设、聊天历史和额外世界书由 TT 拼装，离线页无法显示。'+(output.event?' 选取事件 · '+output.event:''),
        settle:'用下方核验规则检查示例正文。实际的变量增减和记忆写入请看回合记录中的示例。'
      }[k]
      root.querySelectorAll('[data-pp]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.pp===(planning?'plan':k)))
      result.innerHTML=`<div class="pp-line pp-head">
        ${planning?`<div class="pp-switch" role="group" aria-label="第一步请求">${['select','plan'].map(id=>`<button type="button" data-req="${id}" aria-pressed="${id===k}">${labels[id]}</button>`).join('')}</div>`:`<h2 class="section-title">${labels[k]}</h2>`}
        <span class="hint">消息 ${msgs.reduce((n,m)=>n+m[2].length,0).toLocaleString('zh-CN')} 字符${tools?' · '+tools.length+' 个工具':''}</span>
        <button type="button" class="link pp-copy">${icon('copy',15)}${tools?'复制消息与工具':'复制消息'}</button>
      </div>
      <p class="hint pp-desc">${esc(desc)}</p>
      <div class="pp-find">
        <input type="search" name="find" aria-label="在当前消息中查找" placeholder="在消息中查找…" autocomplete="off" maxlength="160">
        <button type="button" class="link pp-next">下一处</button>
        <span role="status" class="hint"></span>
        <button type="button" class="link pp-jump">${icon('pin',15)}定位${k==='settle'?'示例正文':'玩家输入'}</button>
      </div>
      ${k==='write'?`<details class="pp-json"><summary>上一步交接 · 模拟 submit_plan_handoff</summary><pre>${esc(json(output.handoff))}</pre></details>`:''}
      <div class="pp-messages">
        ${msgs.map(([role,title,body])=>`<details class="pp-msg" open>
          <summary>${title}<small>${role}</small></summary>
          <pre tabindex="0" aria-label="${title}">${esc(body)}</pre></details>`).join('')}
      </div>
      ${tools?`<details class="pp-json"><summary>工具定义 · ${tools.length} 项</summary><pre tabindex="0">${esc(json(tools))}</pre></details>`:''}
      <div class="pp-line pp-bottom"><p class="hint">修改后重新组装即可对照。回合记录保留原来的示例。</p>
      <button type="button" class="link pp-trace">查看回合交接 ${icon('arrow',16)}</button></div>`
      const locate=$('.pp-find input'),next=$('.pp-next'),count=$('.pp-find span')
      const boxes=[...result.querySelectorAll('.pp-msg pre')]
      let matches=[],index=-1
      function advance(){
        if(!matches.length)return
        matches[index]?.classList.remove('pp-hit')
        index=(index+1)%matches.length
        const mark=matches[index],el=mark.parentNode
        mark.classList.add('pp-hit')
        el.closest('details').open=true
        el.scrollTop+=mark.getBoundingClientRect().top-el.getBoundingClientRect().top-24
        count.textContent=(index+1)+' / '+matches.length
      }
      function find(value){
        matches=[]
        index=-1
        boxes.forEach((el,i)=>{
          const raw=msgs[i][2],chunks=[]
          let start=0,pos
          while(value&&(pos=raw.indexOf(value,start))>=0&&matches.length<1000){
            const mark=document.createElement('mark')
            mark.textContent=value
            chunks.push(raw.slice(start,pos),mark)
            matches.push(mark)
            start=pos+value.length
          }
          el.replaceChildren(...chunks,raw.slice(start))
          el.scrollTop=0
        })
        next.disabled=matches.length<2
        count.textContent=value?'未找到':''
        advance()
      }
      locate.oninput=()=>find(locate.value)
      locate.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();advance()}}
      next.onclick=advance
      $('.pp-jump').onclick=()=>{
        const value=k==='settle'?ui.prose:k==='select'?JSON.stringify(ui.input).slice(1,-1):ui.input
        locate.value=value.slice(0,160).split('\n')[0]
        find(locate.value)
        const el=matches[index]?.parentNode
        if(el&&el.getBoundingClientRect().top>innerHeight*.7)el.scrollIntoView({block:'center'})
      }
      const focusText=memory?.summary||ref?.fields.常驻正文||ref?.id
      locate.value=focusText&&msgs.some(m=>m[2].includes(focusText))?focusText.split('\n')[0].slice(0,160):''
      find(locate.value)
      result.querySelectorAll('[data-req]').forEach(btn=>btn.onclick=()=>{
        ui.stage=btn.dataset.req
        draw()
        $('button[data-req="'+ui.stage+'"]').focus({preventScroll:true})
      })
      $('.pp-trace').onclick=()=>go('trace')
      $('.pp-copy').onclick=async()=>{
        try{
          await navigator.clipboard.writeText(full)
          toast('已复制当前消息'+(tools?'及工具定义':''))
        }catch{
          const box=document.createElement('textarea')
          box.setAttribute('aria-label','手动复制请求')
          box.value=full
          box.rows=5
          $('.pp-head').after(box)
          box.select()
          toast('浏览器限制自动复制，已选中请求，请手动复制。')
        }
      }
    }
    function assemble(){
      const fields=new FormData(form)
      Object.assign(ui,{input:clean(fields.get('input')),beat:clean(fields.get('beat')),prose:clean(fields.get('prose')),groups:fields.getAll('groups')})
      try{
        if(!ui.input||!ui.beat||!ui.prose)throw Error('请输入玩家行动，并补全场记和示例正文。')
        output=Panel.assemble(state,ui)
        $('.pp-output').hidden=false
        status.textContent=''
        draw()
      }catch(error){
        $('.pp-output').hidden=true
        status.textContent='未能组装。'+error.message
      }
    }
    root.querySelectorAll('[data-pp]').forEach(b=>b.onclick=()=>{ui.stage=b.dataset.pp;draw()})
    form.oninput=()=>{delete ui.round
      if($('.pp-detach')?.title==='返回回合记录')$('.pp-detach').remove()
      status.textContent='有尚未组装的改动。下方仍显示上一次结果。'}
    form.onsubmit=e=>{
      e.preventDefault()
      assemble()
      if(!status.textContent){
        $('.pp-assumptions').open=false
        toast('三步消息已重新组装')
      }
    }
    assemble()
  })
})()
