// 这份试阅只使用六个回合样例。没有上传地址，不读宿主、浏览器环境或真实聊天。
;(()=>{
  const kinds=['生成中断或超时','结算与变量','存档与恢复','记忆与世界书','界面显示','其他问题']
  const tools=new Set(['inspect_inventory','inspect_quests','search_nodes','search_memory','prepare_character','advance_scene','manage_quest','submit_plan_handoff'])
  const stages=['规划','正文','结算']
  const statuses={
    '待核验':['SETTLEMENT_TIMEOUT','第三步未收到核验结果，已有正文待核验。'],
    '待补存':['SAVE_UNCONFIRMED','核验已完成，存档写入尚未确认。'],
    '重试成功':['SETTLEMENT_RETRIED','首次核验超时，重试后已保存。'],
    '已落盘':['COMMITTED','本回合已保存。其他异常需结合玩家描述判断。']
  }
  const inList=(value,allowed)=>allowed.includes(value)?value:'未知'
  const count=v=>Number.isSafeInteger(v)&&v>=0?v:null
  const incident=round=>Object.hasOwn(statuses,round.status)?statuses[round.status]:['UNKNOWN','状态不明']
  const id=()=> 'DEMO-'+Array.from(crypto.getRandomValues(new Uint8Array(5)),v=>v.toString(16).padStart(2,'0')).join('').toUpperCase()
  function digest(round){
    return {
      round:count(round.id),floor:count(round.id*2),candidate:1,code:incident(round)[0],
      stages:stages.map((name,i)=>({name,ms:count(round.ms[i]),requests:count(round.req[i])}))
    }
  }
  // 各字段从白名单重新构造，任何原始错误消息、终端日志和模型返回均不复制。
  Panel.feedbackPacket=(state,fields)=>{
    const description=fields.text.trim()
    if(!description||description.length>2000)throw Error('请在 2,000 字内描述发生了什么。')
    if(Panel.evidence.secret.test(description))
      throw Error('描述中可能有密钥、Cookie 或 Webhook 地址，请删除后再试。')
    const report={format:'remake.feedback.preview/1',id:id(),category:inList(fields.kind,kinds),description}
    const evidence=Panel.evidence.packageFor(state,Number(fields.round),fields.evidence)
    if(evidence){
      report.format='remake.feedback.preview/2'
      report.evidence=evidence
    }
    if(!fields.include){
      Panel.evidence.measure(report)
      return report
    }
    const index=state.rounds.findIndex(r=>r.id===Number(fields.round))
    if(index<0)throw Error('该回合已不可用，请重新选择。')
    const r=state.rounds[index]
    report.environment={
      source:'虚构环境，仅用于试阅',extension:'0.1.0',release:'凡界初卷',host:'TT（样例）',
      browser:'Edge（样例）',os:'Windows（样例）',
      planner:inList(state.planner,['DeepSeek V3.2','DeepSeek Flash','DeepSeek 备用']),
      writer:inList(state.writer,['Gemini 3 Pro']),readOnly:state.scenario==='readonly'
    }
    report.focus=digest(r)
    if(fields.history)report.previous=state.rounds.slice(index+1,index+3).map(digest)
    if(fields.tools){
      const sample=Panel.trace(state,r.id)
      report.operations={
        planner:sample.calls.map(c=>c.tool).filter(name=>tools.has(name)),
        settlementReceived:!!sample.settlement?.verdict,
        variableCount:sample.changes.length,committed:sample.committed
      }
    }
    Panel.evidence.measure(report)
    return report
  }

  // 确定性初筛。只依据玩家同意附带的状态和计时，不推断服务商、网络或脚本的责任。
  Panel.feedbackFinding=packet=>{
    const r=packet.focus
    if(!r)return '未附带技术日志。需要时向玩家索要出错回合的结果码与三步耗时。'
    const previous=packet.previous??[]
    const repeated=previous.filter(p=>p.code===r.code).length
    const history=previous.length?'对照前 '+previous.length+' 回合，另有 '+repeated+' 次相同结果。':''
    const next={
      SETTLEMENT_TIMEOUT:'先查第三步核验。结算用时 '+r.stages[2].ms/1000+' 秒，前两步已有结果。需核对请求是否返回，以及超时后草稿是否保留。',
      SAVE_UNCONFIRMED:'先查写入确认。核对候选是否切换、是否失去写权限，以及补存后能否读回。',
      SETTLEMENT_RETRIED:'先对照首次核验与重试的返回状态，确认重试没有重复写入。',
      COMMITTED:'存档显示已写入。若仍有异常，请对照玩家描述检查显示、记忆与当前候选。'
    }
    return (next[r.code]||'暂无可定位的阶段。')+history
  }

  function download(data,name){
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([data],{type:'application/json;charset=utf-8'}))
    link.download=name+'.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),5000)
  }
  Panel.page('feedback',(root,{state,icon,esc,go,toast})=>{
    // 页面切换时清除已授权的报告，只为这一次操作生成预览快照。
    const round=state.rounds.find(r=>r.id===state.selectedRound)||state.rounds[0]
    const $=q=>root.querySelector(q)
    root.innerHTML=`<div class="fb">
      <div class="fb-head"><p class="hint">离线试阅 · 不会上传数据或联系开发者</p>
        <button class="link" type="button" data-fb="sample">${icon('eye',16)}查看开发者收件示例 ${icon('right',14)}</button>
      </div>
      <form class="fb-form" autocomplete="off">
        <section>
          <h2 class="section-title">遇到了什么问题？</h2>
          <div class="fb-picks">
            <label>关联回合<select name="round">${state.rounds.map(r=>`<option value="${r.id}" ${round===r?'selected':''}>第 ${r.id} 回合 · ${esc(r.title)}</option>`).join('')}</select></label>
            <label>问题类型<select name="kind">${kinds.map((k,i)=>`<option ${(round.status==='待补存'?2:0)===i?'selected':''}>${k}</option>`).join('')}</select></label>
          </div>
          <div class="fb-glance"></div>
          <label>问题描述<textarea name="description" maxlength="2000" rows="6" required placeholder="例如，正文已经出现，但等了半分钟还在结算。刷新后仍然显示待核验。"></textarea></label>
          <div class="fb-note"><span class="hint">写下当时的操作、预期和实际结果。请勿粘贴密钥、聊天或隐私信息。</span><span class="fb-count hint"></span></div>
          <div class="fb-actions"><button class="btn primary" type="submit">${icon('eye',17)}预览并确认</button>
            <button type="button" class="link" data-fb="fill">填入示例</button>
            <button type="button" class="link" data-fb="clear">清空</button></div>
          <p class="fb-error" role="alert"></p>
        </section>
        <section class="fb-scopes">
          <h2 class="section-title">随附诊断</h2>
          <p class="hint">只提交描述也可以。勾选后，下一步会列出每个字段供你检查。</p>
          <label><input type="checkbox" name="include"><span>附带环境和本回合日志<small>版本、系统与模型类别、楼层和候选、三步耗时、请求次数与结果码</small></span></label>
          <fieldset disabled>
            <legend>可选补充</legend>
            <label><input type="checkbox" name="history"><span>之前两回合的摘要<small>仅含本分支已有回合的计时和状态</small></span></label>
            <label><input type="checkbox" name="tools"><span>工具和变量处理概况<small>工具名称、核验和写入状态、变量条数，不含参数与数值</small></span></label>
          </fieldset>
          <div class="ev-launch">
            <h3>内容片段与改动 <span>可选</span></h3>
            <p class="hint">按回合选取提示词、世界书、记忆、MVU 或对话。只附上你亲自勾选的部分。</p>
            <div class="fb-actions"><button class="btn" data-fb="pick" type="button">${icon('plus',16)}选择片段与改动</button>
              <button class="link" data-fb="forget" type="button" hidden>移除全部</button></div>
            <p class="ev-summary" role="status"></p>
          </div>
          <div class="fb-exclude">${icon('lock',17)}<p>默认不附带私密内容。请检查并遮盖个人信息。不会自动打包整份存档、聊天或连接配置。</p></div>
        </section>
      </form>
      <section class="fb-inbox" hidden></section>
    </div>`
    const form=$('form'),target=$('.fb-inbox'),controls=form.elements
    const current=()=>state.rounds.find(r=>r.id===Number(controls.round.value))
    let evidence
    function keep(value){
      evidence=value
      const summary=$('.ev-summary')
      $('[data-fb=forget]').hidden=!value
      summary.textContent=value?'已选 '+value.items.length+' 项 · '+[...new Set(value.items.map(x=>x.category))].join('、')+' · '+(Panel.evidence.measure(value)/1024).toFixed(1)+' KiB':''
      error.textContent=''
    }
    $('[data-fb=pick]').onclick=()=>Panel.pickEvidence({root,state,anchor:current().id,initial:evidence,esc,done:keep})
    $('[data-fb=forget]').onclick=()=>keep(null)
    const desc=controls.description,error=$('.fb-error')
    function highlight(){
      const r=current()
      $('.fb-glance').innerHTML=`<span class="stamp ${r.status.startsWith('待')?'warn':''}">${esc(r.status)}</span>第 ${r.id*2} 楼 · 候选 1 <button type="button" class="link">查看诊断 ${icon('right',14)}</button>`
      $('.fb-glance button').onclick=()=>{
        const leave=()=>{state.selectedRound=r.id;go('diagnostics')}
        if(!desc.value.trim()||window.confirm('查看运行诊断会离开本页并清除未提交的描述，是否继续？'))leave()
      }
      controls.history.disabled=r===state.rounds.at(-1)
      if(controls.history.disabled)controls.history.checked=false
    }
    function update(){
      $('.fb-count').textContent=desc.value.length+' / 2000'
      error.textContent=''
      $('fieldset').disabled=!controls.include.checked
      if(!controls.include.checked)controls.tools.checked=controls.history.checked=false
    }
    controls.round.onchange=()=>{
      if(evidence){keep(null);toast('关联回合已更换，请重新选择内容。')}
      highlight()
    }
    form.oninput=update
    $('[data-fb=clear]').onclick=()=>{form.reset();keep(null);update();highlight();desc.focus()}
    $('[data-fb=fill]').onclick=()=>{
      if(desc.value.trim()&&!window.confirm('用示例替换当前描述？'))return
      desc.value=current().status==='待核验'?'正文出来以后一直卡在结算，刷新后仍然提示待核验。我还没有点重试。':'切换到这一回合后，面板显示的时间和上一回合一样。重新打开面板仍然如此。'
      if(current().status!=='待核验')controls.kind.value='界面显示'
      update()
    }
    function inbox(packet,demo=false){
      form.hidden=true
      $('.fb-head').hidden=true
      target.hidden=false
      const focus=packet.focus,env=packet.environment,op=packet.operations
      const signal=focus?Object.values(statuses).find(s=>s[0]===focus.code)?.[1]:'玩家选择仅反馈文字。'
      const note=focus?`第 ${focus.round} 回合 · ${focus.floor} 楼 · 候选 ${focus.candidate}`:packet.evidence?'附有自选内容':'仅文字'
      const data=JSON.stringify(packet,null,2)
      const finding=Panel.feedbackFinding(packet)
      target.innerHTML=`<div class="fb-head">
        <h2 class="section-title" tabindex="-1">开发者收件示例</h2>
        <button class="btn" type="button" data-fb="return">返回填写</button>
      </div>
      <p class="hint">${demo?'以下是虚构的超时案例，与表单内容无关。':'模拟提交完成。'}没有上传报告，也没有发送 Discord 通知。</p>
      <div class="fb-discord"><b>Discord 私密通知</b>
        <p><span class="fb-number">${esc(packet.id)}</span>　${esc(packet.category)}　${esc(focus?.code||'未附日志')}</p>
        <button type="button" class="link" data-fb="jump">打开私有报告 ${icon('right',15)}</button>
      </div>
      <section class="fb-private" tabindex="-1">
        <div class="fb-head"><h2 class="section-title">${esc(packet.category)}</h2><span class="hint">${note}</span></div>
        <blockquote>${esc(packet.description)}</blockquote>
        <p>${esc(signal||'没有可判定的结果码。')}</p>
        ${env?`<p class="hint">${esc([env.release,'插件 '+env.extension,env.host,env.os,env.browser,env.planner,env.writer].join(' · '))}</p>`:''}
        ${focus?`<div class="fb-stages">${focus.stages.map(x=>`<div><b>${x.name}</b>${x.ms/1000} 秒<small>${x.requests} 次请求</small></div>`).join('')}</div>`:''}
        ${op?`<p class="hint">已记录 ${op.planner.length} 次规划工具调用 · ${op.variableCount} 条变量变化 · ${op.committed?'已写入':'未写入'}</p>`:''}
        <div class="fb-finding"><b>初步排查</b><p>${esc(finding)}</p><small class="hint">按状态和耗时自动整理，未调用 AI。</small></div>
        ${Panel.evidenceView(packet,esc)}
        <details><summary>完整报告 · JSON</summary><pre tabindex="0">${esc(data)}</pre></details>
        <div class="fb-actions"><button class="btn primary" type="button" data-fb="copy">${icon('copy',16)}复制报告编号</button>
        <button class="btn" type="button" data-fb="download">${icon('download',16)}下载报告</button></div>
      </section>`
      $('[data-fb=return]').onclick=()=>{
        target.replaceChildren()
        target.hidden=true
        form.hidden=$('.fb-head').hidden=false
        desc.focus({preventScroll:true})
        window.scrollTo(0,0)
      }
      $('[data-fb=jump]').onclick=()=>{
        $('.fb-private').focus({preventScroll:true})
        $('.fb-private').scrollIntoView({block:'start'})
      }
      $('[data-fb=download]').onclick=()=>download(data,packet.id)
      $('[data-fb=copy]').onclick=async()=>{
        try{await navigator.clipboard.writeText(packet.id);toast('已复制试阅编号，未复制报告内容。')}
        catch{
          const range=document.createRange()
          range.selectNodeContents($('.fb-number'))
          const selection=getSelection()
          selection.removeAllRanges()
          selection.addRange(range)
          toast('请手动复制选中的编号。')
        }
      }
      $('h2[tabindex]').focus({preventScroll:true})
      window.scrollTo(0,0)
    }
    $('[data-fb=sample]').onclick=()=>{
      const example={...state,rounds:state.rounds.map(r=>r.id===24?{...r,status:'待核验',ms:[3200,8600,30000],req:[3,1,1]}:r)}
      inbox(Panel.feedbackPacket(example,{round:24,kind:kinds[0],text:'正文生成后停在结算，重开页面后仍提示待核验。',include:true,tools:true,history:true}),true)
    }
    form.onsubmit=e=>{
      e.preventDefault()
      let packet
      try{
        packet=Panel.feedbackPacket(state,{kind:controls.kind.value,text:desc.value,round:controls.round.value,
          include:controls.include.checked,evidence,history:controls.history.checked,tools:controls.tools.checked})
      }catch(err){error.textContent=err.message;desc.focus();return}
      const data=JSON.stringify(packet,null,2)
      const modal=document.createElement('dialog')
      modal.className='fb-popup'
      modal.setAttribute('aria-labelledby','fb-title')
      modal.innerHTML=`<div class="dialog-head"><h2 id="fb-title">确认本次反馈</h2><button aria-label="关闭" type="button" data-close>${icon('close')}</button></div>
        <p>${packet.focus?'问题描述、环境和所选诊断信息':'问题类型和描述'}${packet.evidence?'，另附 '+packet.evidence.items.length+' 项内容':''} · <span style="white-space:nowrap">${new Blob([data]).size} 字节</span></p>
        <p class="hint">正式版拟由本格修仙开发者私下查看，报告保留 30 天。Discord 只通知编号、类型和状态。本次仅离线演示。</p>
        ${Panel.evidenceView(packet,esc)}
        <pre tabindex="0" aria-label="报告全文">${esc(data)}</pre>
        <label><input type="checkbox" name="consent" autocomplete="off">我已核对以上内容，同意本次${packet.focus?'附带所选诊断资料':'使用问题描述'}。</label>
        ${packet.evidence?'<label class="ev-consent"><input type="checkbox" name="contentConsent" autocomplete="off">我同意本次附带上面单独列出的片段和改动，其中可能有私人内容。</label>':''}
        <div class="fb-actions"><button type="button" class="btn" data-close>返回修改</button>
          <button class="btn" data-local type="button" disabled>仅导出文件</button>
          <button class="btn primary" data-submit type="button" disabled>模拟提交</button></div>`
      root.append(modal)
      const consent=modal.querySelector('[name=consent]'),extra=modal.querySelector('[name=contentConsent]')
      const agreed=()=>consent.checked&&(!packet.evidence||extra?.checked)
      const save=modal.querySelector('[data-local]'),send=modal.querySelector('[data-submit]')
      modal.onchange=()=>{save.disabled=send.disabled=!agreed()}
      const close=()=>{modal.close();modal.remove()}
      modal.querySelectorAll('[data-close]').forEach(b=>b.onclick=close)
      modal.onclose=()=>modal.remove()
      save.onclick=()=>{if(agreed()){close();download(data,packet.id);toast('已请求下载 JSON 文件，没有上传。')}}
      send.onclick=()=>{if(agreed()){close();inbox(packet)}}
      modal.showModal()
    }
    update()
    highlight()
  })
})()
