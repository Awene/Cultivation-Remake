// 独立试阅。只保存本机显示偏好、世界书副本和记忆修订。
;(() => {
  const $=id=>document.getElementById(id)
  const pages=new Map()
  window.Panel={page:(name,build)=>pages.set(name,build)}
  const names={home:'运行概览',models:'模型设置',game:'游戏设置',lore:'世界书',memory:'记忆管理',saves:'存档管理',versions:'版本管理',prompts:'提示词预演',trace:'回合记录',diagnostics:'运行诊断',feedback:'异常反馈'}
  const paths={
    feedback:'M4 4h16v13H9l-5 4ZM12 7v4m0 2.7v.3',
    home:'M3 11 12 3l9 8m-16-1v10h5v-6h4v6h5V10M9 8h6',
    models:'m12 2 8 4.5v10L12 22l-8-5.5v-10L12 2Zm0 0v6m8 8.5-5-3m-11 3 5-3 M8.5 10l3.5-2 3.5 2v4L12 16l-3.5-2Z',
    game:'M4 6h5m4 0h7M4 12h10m4 0h2M4 18h2m4 0h10M9 4h4v4H9zm5 6h4v4h-4zm-8 6h4v4H6Z',
    lore:'M6 3h13a2 2 0 0 1 2 2v3h-4m2-5a2 2 0 0 0-2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3h10v3a2 2 0 0 0 2 2M6 16V5a2 2 0 0 1 2-2m1 5h5m-5 4h4',
    prompts:'M4 3h16v14H9l-5 4zM8 8h8m-8 4h5',
    trace:'M3 4h6v5H3zm12 11h6v5h-6zM6 9v6q0 2.5 3 2.5h6M9 6.5h8m-3-3 3 3-3 3',
    memory:'M12 6C9 4 6 4 2 4v15c4 0 7 0 10 2 3-2 6-2 10-2V4c-4 0-7 0-10 2v15M5 8l4 .6M15 9l4-.8M5 12l4 .6M15 13l4-.8',
    saves:'M4 9h16v11H4zM2.5 4h19v5h-19ZM9 13h6v2H9z',
    versions:'m12 2 10 5-10 5L2 7Zm-10 10 10 5 10-5M2 17l10 5 10-5',
    diagnostics:'M2 12h5l3-9 4 18 3-9h5',
    sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0Zm-5-10v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
    moon:'M20.8 14A9.3 9.3 0 0 1 10 3a9 9 0 1 0 10.8 11ZM18 3v5m-2.5-2.5h5',
    check:'m4 12 5 5L20 6',down:'m5 9 7 7 7-7',right:'m9 5 7 7-7 7',
    refresh:'M3 4v6h6M3 10a9 9 0 1 1 .6 6',
    search:'M16 10a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0Zm-2 5 7 7',
    info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 16v-5m0-3v-.4',
    help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM9.6 9a2.5 2.5 0 1 1 4 2c-1 .8-1.6 1.2-1.6 2.4m0 3v-.3',
    close:'M5 5l14 14M5 19 19 5',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l4 2',
    book:'M6 4h13v16H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm-2 14a2 2 0 0 1 2-2h13M9 4v7l2-2 2 2V4',
    pin:'M19 10c0 4.8-7 11-7 11S5 14.8 5 10a7 7 0 1 1 14 0Zm-4.6 0a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 0 1 4.8 0Z',
    download:'M4 16v4h16v-4M12 3v12m-5-5 5 5 5-5',upload:'M4 16v4h16v-4M12 15V3m-5 5 5-5 5 5',
    alert:'M12 3 2 20h20ZM12 9v4m0 3v.5',arrow:'M3 12h18m-6-6 6 6-6 6',
    star:'M12 2c1 6 4 9 10 10-6 1-9 4-10 10-1-6-4-9-10-10C8 11 11 8 12 2Z',
    eye:'M2 12Q12-2 22 12 12 26 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
    copy:'M8 8h12v13H8zM4 16V3h12',plus:'M12 4v16M4 12h16',folder:'M3 5h7l2 3h9v12H3ZM3 11h18',
    lock:'M5 10h14v10H5ZM8 10V7a4 4 0 0 1 8 0v3m-4 4v2',menu:'M3 6h18M3 12h18M3 18h18',
    mountain:'M1 19 9 5l4 7 3-5 7 12ZM6 11l3 1 2-2 2 2m1 2 3 5'
  }
  const icon=(name,size=19)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]||paths.star}"/></svg>`
  const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
  const sample=[
    [24,'雪谷问剑','14:32:16',[3200,8600,1700],[3,1,2]],
    [23,'初见韩映雪','14:26:50',[4100,10500,1800],[4,1,2]],
    [22,'追踪兽迹','14:20:14',[2800,7300,1500],[3,1,2]],
    [21,'踏入雪谷','14:15:09',[3100,7900,31600],[3,1,3],'重试成功'],
    [20,'领取巡山令','14:10:03',[2900,9700,1800],[3,1,2]],
    [19,'山门晨课','14:03:56',[2200,7800,1400],[2,1,2]]
  ]
  const state={planner:'DeepSeek V3.2',writer:'Gemini 3 Pro',autoChapters:true,disableThinking:true,bound:true,scale:100,motion:true,scenario:'ready',release:'凡界初卷',selectedRound:24}
  const scenarios={ready:'已落盘',pending:'待核验',saved:'待补存',readonly:'已落盘'}
  const query=new URLSearchParams(location.search)
  function scenario(value){
    state.scenario=Object.hasOwn(scenarios,value)?value:'ready'
    $('scenario').value=state.scenario
    state.rounds=sample.map(([id,title,time,ms,req,status='已落盘'])=>({id,title,time,ms:[...ms],req:[...req],status}))
    const last=state.rounds[0]
    last.status=scenarios[state.scenario]
    if(state.scenario==='pending'){last.ms[2]=30000;last.req[2]=1}
    if(state.archives)delete state.archives.round
    state.selectedRound=24
  }
  let current='home',releaseTheme,timeout
  function toast(s){
    const el=$('notice')
    clearTimeout(timeout)
    el.textContent=s
    el.classList.add('show')
    timeout=setTimeout(()=>el.classList.remove('show'),3100)
  }
  function apply(){
    document.documentElement.style.fontSize=state.scale+'%'
    document.documentElement.classList.toggle('still',!state.motion)
  }
  const dialog=$('dialog')
  function openDialog(title,html,done,ok='确定'){
    $('dialog-title').textContent=title
    $('dialog-body').innerHTML=html
    $('dialog-actions').innerHTML=done?`<button class="btn" type="button" id="cancel">取消</button><button class="btn primary" type="button" id="accept">${esc(ok)}</button>`:''
    if(done){
      $('cancel').onclick=()=>dialog.close()
      $('accept').onclick=()=>{dialog.close();done()}
    }
    dialog.showModal()
  }
  const confirm=(title,text,callback,ok)=>openDialog(title,`<p>${esc(text)}</p>`,callback,ok)
  function showHelp(){
    openDialog('控制面板试阅',`<p>此处使用沈青舟的「雪谷巡山」样例。可以自由调整设置、查阅记忆、演练备份与恢复。</p>
      <p>点左侧大类展开子项，再点一次收起。阅读长文时可收起目录。切换页首的试阅情境，观察第 48 楼的候选、回合记录和可用操作如何变化。</p>
      <p class="hint">试阅不连接酒馆、不调用模型。日夜偏好、世界书副本和记忆修订保存在当前浏览器。请导出世界书副本留存。其余操作刷新后还原。</p>`)
  }
  let menu,requested
  function go(id,key,source){
    if(!pages.has(id))return
    requested={id,key}
    if(id==='prompts')state.previewFrom=source??current
    if(dialog.open)dialog.close()
    if(location.hash!=='#'+id)location.hash=id
    else render(true)
  }
  function render(focus=false){
    releaseTheme?.()
    current=pages.has(location.hash.slice(1))?location.hash.slice(1):'home'
    document.title=names[current]+' · 本格修仙控制面板试阅'
    menu.enter(current)
    if(current==='feedback')$('report-link').setAttribute('aria-current','page')
    else $('report-link').removeAttribute('aria-current')
    $('heading').textContent=names[current]
    const root=$('content')
    root.replaceChildren()
    root.dataset.page=current
    pages.get(current)(root,{state,go,section:menu.section,render:()=>render(),toast,icon,esc,confirm,apply,
      onTheme(fn){releaseTheme=RemakeTheme.onChange(fn)}})
    const request=requested
    requested=null
    if(request?.id===current)menu.activate(request.key)
    if(focus&&!dialog.open){
      $('notice').classList.remove('show')
      $('heading').focus({preventScroll:true})
      window.scrollTo(0,0)
      if(state.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
        root.animate([{opacity:.45,transform:'translateY(3px)'},{opacity:1,transform:'none'}],{duration:170})
    }
  }
  function showStatus(){
    const plan={
      pending:['核验超时，已保留正文。重试只会请求结算。','仅重试结算'],
      saved:['核验已完成，结果尚未写入存档。补存无需再次调用模型。','核对并补存'],
      readonly:['另一窗口正在写入此聊天。当前窗口可以查看和导出记录。','查看存档']
    }[state.scenario]
    if(state.scenario==='readonly')return plan
    if(!state.bound)return ['已解除当前角色卡绑定。重新绑定后可在聊天中继续行动。','前往设置','game']
    if(!state.planner&&state.scenario!=='saved'&&state.scenario!=='readonly')return ['尚未选择规划与结算连接，请先设置连接。','选择连接','models']
    return plan
  }
  function resolve(flag){
    if(flag[2])return go(flag[2])
    if(state.scenario==='readonly')return go('saves')
    const retry=state.scenario==='pending'
    confirm(flag[1],retry?'将用本轮已有正文重新核验，不会重新规划或生成正文。此处仅演示，不实际请求模型。':'将核对第 48 楼候选 1，模拟补存已完成的核验结果。不会重复结算。',()=>{
      scenario('ready')
      if(retry)Object.assign(state.rounds[0],{status:'重试成功',ms:[3200,8600,31700],req:[3,1,3]})
      render(true)
      toast(retry?'核验完成，示例已保存':'第 48 楼已补存，未增加请求')
    },retry?'模拟重试':'模拟补存')
  }

  const elapsed=r=>(r.ms.reduce((a,b)=>a+b,0)/1000).toFixed(1)
  const badge=r=>`<span class="stamp ${r.status.startsWith('待')?'warn':''}">${r.status==='已落盘'?'已保存':r.status}</span>`
  Panel.page('home',root=>{
    const r=state.rounds[0],flag=showStatus()
    root.innerHTML=`
      <section class="scene" aria-label="当前分支">
        <div class="identity">
          <div class="portrait"></div>
          <div class="bio"><h2>沈青舟<span class="seal">本局</span></h2>
            <p>天玄剑宗<span class="split"></span>炼气后期</p>
            <p class="site">${icon('pin',16)}雪谷巡山<span class="split"></span>第 48 楼　候选 1</p>
          </div>
        </div>
        <button type="button" class="scene-more" data-target="saves">查看存档 ${icon('right',14)}</button>
      </section>
      ${flag?`<div class="warning">${icon('alert')}<span>${flag[0]}</span><button type="button" class="link" id="report-current">反馈问题</button><button type="button" class="btn" id="solve">${flag[1]}</button></div>`:''}
      <section class="course">
        <div class="section-head">
          <h2 class="section-title">本轮运行</h2>
          <span class="course-id">第 ${r.id} 回合</span>${badge(r)}
          <button class="link" data-round="24">运行详情 ${icon('right',15)}</button>
        </div>
        <div class="journey">
          ${['规划','正文','结算'].map((t,i)=>`<button type="button" class="phase" data-phase="${i}" title="查看本轮${t}记录">
            <i class="prop prop-${i}" aria-hidden="true"></i>
            <span class="phase-info"><strong>${t}</strong>
            <span>${(r.ms[i]/1000).toFixed(1)} 秒<b></b>${r.req[i]} 次请求</span></span>
          </button>`).join('')}
        </div>
      </section>
      <div class="bottom">
        <section class="recent">
          <div class="section-head"><h2 class="section-title">近期回合</h2><button class="link" data-round="24">查看全部 ${icon('right',15)}</button></div>
          <div class="rounds">${state.rounds.slice(0,4).map(row=>`<button class="round" data-round="${row.id}">
            <small>第 ${row.id} 回合</small><strong>${row.title}</strong><span>${elapsed(row)} 秒</span>${badge(row)}${icon('right',15)}
          </button>`).join('')}</div>
        </section>
        <section class="prefs">
          <div class="section-head"><h2 class="section-title">当前配置</h2><button class="link" data-target="game">游戏设置 ${icon('right',15)}</button></div>
          <div class="quick">${[
            ['models','规划与结算',state.planner||'未选连接','models'],['book','正文生成',state.writer,'models'],
            ['memory','自动总结',state.autoChapters?'已开启':'已关闭','game'],['versions','本局版本',state.release,'versions']
          ].map(([glyph,k,v,dest])=>`<button data-target="${dest}">${icon(glyph,17)}<span>${k}</span><strong>${esc(v)}</strong>${icon('right',15)}</button>`).join('')}</div>
        </section>
      </div>`
    root.querySelectorAll('[data-target]').forEach(b=>b.onclick=()=>go(b.dataset.target))
    root.querySelectorAll('[data-phase]').forEach(b=>b.onclick=()=>{
      state.selectedRound=r.id
      state.traceStage=Number(b.dataset.phase)
      go('trace')
    })
    root.querySelectorAll('[data-round]').forEach(b=>b.onclick=()=>{state.selectedRound=Number(b.dataset.round);go('diagnostics')})
    if(flag){
      $('solve').onclick=()=>resolve(flag)
      $('report-current').onclick=()=>{state.selectedRound=r.id;go('feedback')}
    }
  })
  // 参数用于直接打开异常试样；切换情境不清除本页试选的偏好、版本和备份。
  document.addEventListener('DOMContentLoaded',()=>{
    scenario(query.get('case'))
    $('scenario').onchange=e=>{
      scenario(e.target.value)
      if(['home','saves','diagnostics','memory','lore','prompts','trace','feedback'].includes(current))render()
      else go('home')
      toast('已切换至「'+$('scenario').selectedOptions[0].text+'」')
    }
    $('scenario').insertAdjacentHTML('afterend',icon('down',14))
    document.querySelector('.skip').onclick=e=>{e.preventDefault();$('content').focus()}
    menu=Panel.createMenu({icon,go})
    $('report-link').innerHTML=icon('feedback',18)+'异常反馈'
    $('preview').innerHTML=icon('info',16)+'独立试阅'
    $('preview').onclick=showHelp
    $('help').innerHTML=icon('help',22)
    $('help').onclick=showHelp
    $('dismiss').innerHTML=icon('close')
    $('dismiss').onclick=()=>dialog.close()
    dialog.onclick=e=>{
      const r=dialog.getBoundingClientRect()
      if(e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))dialog.close()
    }
    RemakeTheme.subscribe(dark=>{
      const btn=$('theme')
      btn.title=dark?'切换至日间':'切换至夜间'
      btn.setAttribute('aria-label',btn.title)
      btn.innerHTML=icon(dark?'sun':'moon',22)
      document.querySelector('meta[name="theme-color"]').content=dark?'#18272e':'#f9f8f3'
    })
    $('theme').onclick=RemakeTheme.toggle
    window.addEventListener('hashchange',()=>{if(dialog.open)dialog.close();render(true)})
    apply()
    render()
  })
})()
