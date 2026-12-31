// 独立试阅只使用面板内存中的样例。连接名来自演示清单，不读取 TT 的配置或密钥。
;(() => {
  const defaults = {planner:'DeepSeek V3.2',disableThinking:true}
  const profiles = [
    [defaults.planner,'默认连接','使用酒馆中配置的默认连接。'],
    ['DeepSeek Flash','快速连接','使用酒馆中配置的快速连接。'],
    ['DeepSeek 备用','备用连接','使用自定义连接。']
  ]

  // 试阅中的模型名只作为样例键使用。界面统一展示连接的用途。
  Panel.connectionLabel = key=>profiles.find(([id])=>id===key)?.[1]||'未选择连接'

  function toggle(key,label,hint,checked){
    return `<label class="pref-line pref-toggle">
      <span><strong>${label}</strong><span class="pref-note">${hint}</span></span>
      <input type="checkbox" role="switch" name="${key}" autocomplete="off" aria-label="${label}" ${checked?'checked':''}>
    </label>`
  }

  function resetButton(){
    return `<div class="pref-end"><button class="btn" type="button" data-reset>还原本页默认值</button></div>`
  }

  Panel.page('models',(root,{state,icon,esc,toast,confirm})=>{
    const stages = [['规划','book','推演行动'],['正文','star','撰写故事'],['结算','check','核对变化']]
    root.innerHTML = `<div class="pref-page">
      <ol class="pref-route" aria-label="本轮模型分工">
        ${stages.map(([label,name,role])=>`<li>
          <span class="pref-phase-icon">${icon(name,21)}</span><strong>${label}</strong>
          <span class="pref-role">${role}</span>
        </li>`).join('')}
      </ol>
      <h2 class="section-title">连接配置</h2>
      <div class="pref-line pref-field">
        <label for="pref-profile"><strong>规划与结算</strong>
          <span class="pref-note">共用同一连接，负责行动判定与结果核验。</span>
        </label>
        <div class="pref-input">
          <select id="pref-profile" name="planner" autocomplete="off" aria-describedby="pref-source">
            <option value="">未选择连接</option>
            ${profiles.map(([id,name])=>`<option value="${esc(id)}">${esc(name)}</option>`).join('')}
          </select>
          <span id="pref-source" role="status"></span>
        </div>
      </div>
      <label class="pref-line pref-toggle">
        <span><strong>自动关闭思考</strong>
          <span class="pref-note" data-thinking></span>
        </span>
        <input type="checkbox" name="disableThinking" role="switch" aria-label="自动关闭思考" autocomplete="off">
      </label>
      <div class="pref-line pref-field">
        <div><strong>正文生成</strong><span class="pref-note">沿用酒馆当前的聊天连接、预设与生成参数。</span></div>
        <div class="pref-readonly">${icon('lock',17)}<span>酒馆当前连接</span>只读</div>
      </div>
      <details class="pref-help">
        <summary>如何在酒馆更换连接？</summary>
        <p>在酒馆的连接管理中配置支持工具调用的模型，再回到「规划与结算」选择该连接。</p>
        <p>更换正文模型或调整思考强度，请前往酒馆的聊天连接与预设设置。试阅页只演示选择过程，不会发送请求。</p>
      </details>
      ${resetButton()}
    </div>`
    const select = root.querySelector('#pref-profile')
    const thinking = root.querySelector('[name="disableThinking"]')
    const source = root.querySelector('#pref-source')
    function update(){
      const profile = profiles.find(([name])=>name===state.planner)
      select.value = profile?.[0]??''
      source.classList.toggle('pref-alert',!profile)
      source.textContent = profile?.[2]??'请先选择连接，再开始行动。'
      thinking.checked = state.disableThinking
      thinking.disabled = !profile
      root.querySelector('[data-thinking]').textContent = state.disableThinking
        ? '连接支持时，规划与结算会自动关闭思考模式。'
        : '规划与结算时沿用连接自身的思考设置。'
    }
    select.onchange = ()=>{state.planner=select.value;update()}
    thinking.onchange = ()=>{state.disableThinking=thinking.checked;update()}
    root.querySelector('[data-reset]').onclick = ()=>confirm('还原模型设置',
      '恢复默认连接，并自动关闭思考。正文连接保持不变。',()=>{
        Object.assign(state,defaults)
        update()
        toast('已还原模型设置')
      },'还原')
    update()
  })

  Panel.page('game',(root,{state,toast,confirm,apply})=>{
    root.innerHTML = `<div class="pref-page">
      <div class="pref-line pref-field">
        <label for="pref-scale"><strong>面板字号</strong>
          <span class="pref-note">拖动滑块预览文字大小。</span>
        </label>
        <div class="pref-slider">
          <input id="pref-scale" type="range" name="scale" autocomplete="off" min="90" max="115" step="5">
          <output for="pref-scale"></output>
        </div>
      </div>
      ${toggle('motion','界面动效','切换页面时显示过渡效果，遵循系统的减少动态效果设置。',state.motion)}
      <h2 class="section-title">游戏偏好</h2>
      ${toggle('bound','绑定当前角色卡','在这张单人卡的聊天输入框上方显示「本格行动」。',state.bound)}
      ${toggle('autoChapters','自动章节总结与封卷','在回合保存后按需整理记忆，每次最多额外调用一次规划连接。',state.autoChapters)}
      ${resetButton()}
    </div>`
    const scale = root.querySelector('#pref-scale')
    const size = root.querySelector('output')
    const switches = root.querySelectorAll('[role="switch"]')
    function update(){
      scale.value = state.scale
      size.value = state.scale+'%'
      scale.setAttribute('aria-valuetext',size.value)
      for(const sw of switches)sw.checked=state[sw.name]
    }
    scale.oninput = ()=>{state.scale=scale.valueAsNumber;update();apply()}
    for(const sw of switches)sw.onchange=()=>{
      state[sw.name] = sw.checked
      if(sw.name==='motion')apply()
      if(sw.name==='bound')toast(sw.checked?'已绑定样例角色卡':'样例角色卡已解绑，保留原有存档')
    }
    root.querySelector('[data-reset]').onclick = ()=>confirm('还原游戏设置',
      '恢复标准字号，开启界面动效、角色卡绑定和自动章节总结。',()=>{
        Object.assign(state,{scale:100,motion:true,bound:true,autoChapters:true})
        update()
        apply()
        toast('已还原游戏设置')
      },'还原')
    update()
  })
})()
