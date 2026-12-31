// 试阅只在内存保留示例清单。导出、校验和副本均不接触玩家文件。
;(() => {
  const editions = ['凡界初卷', '凡界续卷']
  const kinds = { point: '分支恢复点', chat: '对话备份', offline: '离线恢复包' }
  const packs = [
    ['开局场景', 18.2, 'bundled'],
    ['九族主角立绘', 26.4, 'cache'],
    ['开局十景', 9.8, 'cache'],
    ['正文插图', 32.6, 'remote'],
    ['辰州风物', 6.2, 'local']
  ]
  function archive(state) {
    return state.archives ??= {
      edition: state.release, installed: packs.map(p => p[2] === 'cache'),
      kind: 'chat', serial: 2, backups: [
        { id: 2, kind: 'chat', round: 22, swipe: 1, version: state.release },
        { id: 1, kind: 'point', round: 19, swipe: 1, version: state.release, incomplete: true }
      ], copies: 0
    }
  }
  const at = entry => '第 ' + (entry.round * 2) + ' 楼　候选 ' + entry.swipe
  const unavailable = scenario => scenario === 'pending' || scenario === 'saved'

  function parts(root,ctx){
    const rows=[...root.querySelectorAll('.arc-unit')]
    const key=root.dataset.page+'Section'
    function show(index){
      ctx.state[key]=index
      rows.forEach((el,i)=>el.hidden=String(i)!==index)
      ctx.section(index,show)
    }
    show(ctx.state[key]??'0')
  }
  Panel.page('saves', function saves(root, ctx) {
    const { state, esc, toast, icon } = ctx
    const data = archive(state)
    const waiting = unavailable(state.scenario)
    const readOnly = state.scenario === 'readonly'
    const rows = state.rounds.filter((_, i) => !waiting || i > 0)
    const latest = rows[0]
    // 只浏览历史快照。换候选绝不切换运行中的分支，恢复须另建空聊天。
    if (data.latest !== latest.id || !rows.some(r => r.id === data.round)) {
      data.latest = latest.id
      data.round = latest.id
      data.swipe = 1
    }
    const selected = rows.find(r => r.id === data.round)
    const alt = selected.id >= 23
    if (!alt) data.swipe = 1
    const title = data.swipe === 1 ? selected.title : selected.id === 24 ? '收剑问路' : '沿溪寻踪'
    const current = selected === latest && data.swipe === 1
    const entry = data.backups.find(b => b.id === data.chosen) ?? data.backups[0]
    function refresh(focus) {
      const scroll = root.querySelector('.arc-rounds')?.scrollTop
      saves(root, ctx)
      if (scroll != null) root.querySelector('.arc-rounds').scrollTop = scroll
      root.querySelector(focus)?.focus({ preventScroll: true })
    }
    root.innerHTML = `
      <section class="arc-unit">
        <div class="arc-heading">
          <h2 class="section-title">分支恢复点</h2>
          <span class="hint">${readOnly ? '当前聊天只读' : waiting ? '本轮尚未保存，显示上一轮进度' : '沈青舟 · 雪谷巡山'}</span>
        </div>
        <div class="arc-folio">
          <div class="arc-rounds" role="group" aria-label="最近已保存的楼层">
            ${rows.map(r => `<button type="button" data-round="${r.id}" aria-pressed="${r === selected}">
              <span>${r.id * 2} 楼</span><strong>${esc(r.title)}</strong>
              ${icon('right', 15)}
            </button>`).join('')}
          </div>
          <div class="arc-scene">
            <div class="arc-caption">${current ? '最近保存' : '分支预览'}　·　第 ${selected.id * 2} 楼</div>
            <h3>${esc(title)}</h3>
            <div class="arc-swipes" role="group" aria-label="查看候选">
              ${alt ? [1, 2].map(n => `<button type="button" data-swipe="${n}" aria-pressed="${n === data.swipe}">候选 ${n}</button>`).join('') : '<span>仅有候选 1</span>'}
            </div>
            <button class="btn primary" type="button" data-export="point">${icon('download', 16)} 导出所选分支</button>
          </div>
        </div>
        <p class="hint">分支只含选中回复和此前的正文与快照。查看其他候选不会切换当前进度。</p>
      </section>
      <section class="arc-unit">
        <div class="arc-heading">
          <h2 class="section-title">备份与恢复</h2>
          <span class="hint">仅演示流程，不读写本机文件</span>
        </div>
        <div class="arc-row">
          <div><strong>备份本局</strong><div class="hint">${waiting ? '未结算的草稿需另存。' : ''}${data.kind === 'chat' ? '含已加载的对话、候选和人物资料。' : '另附本局恢复资料，继续生成仍需模型。'}</div></div>
          <div class="arc-controls">
            <select name="kind" aria-label="备份内容">${['chat', 'offline'].map(k =>
              `<option value="${k}" ${k === data.kind ? 'selected' : ''}>${kinds[k]}</option>`).join('')}</select>
            <button type="button" class="btn" data-export="${data.kind}">${icon('download', 16)} 导出备份</button>
          </div>
        </div>
        <div class="arc-row">
          <div><strong>校验备份</strong><div class="hint">${entry.incomplete ? '旧备份样例，部分快照缺失。' : at(entry) + ' · ' + esc(entry.version)}</div></div>
          <div class="arc-controls">
            <select name="files" aria-label="选择试阅备份">${data.backups.map(b =>
              `<option value="${b.id}" ${b === entry ? 'selected' : ''}>#${b.id}　${kinds[b.kind]} · ${b.round * 2} 楼</option>`).join('')}</select>
            <button type="button" class="btn" data-check>${icon('check', 16)} 校验</button>
          </div>
        </div>
        ${data.checked !== entry.id ? '' : entry.incomplete ?
          `<div class="arc-report arc-warning" role="status">${icon('alert')}快照不完整，无法恢复。请选择其他备份。</div>` :
          `<div class="arc-report">
            <div role="status">${icon('check')} 校验通过　${entry.round} 回合
              <div class="hint">${readOnly ? '当前只读，需在可写的空聊天中恢复。' : '副本沿用原版，原聊天保留。'}</div>
            </div>
            <button type="button" class="btn primary" data-restore ${readOnly ? 'disabled' : ''}>恢复为副本</button>
          </div>`}
        ${data.last ? `<div class="arc-copy" role="status">${icon('copy', 17)} 已建副本 ${data.copies}　${esc(data.last)}</div>` : ''}
      </section>`
    parts(root,ctx)
    const pick = selector => root.querySelector(selector)
    root.querySelectorAll('[data-round]').forEach(el => {
      el.onclick = () => {
        data.round = Number(el.dataset.round)
        data.swipe = 1
        refresh('.arc-rounds [aria-pressed=true]')
      }
    })
    root.querySelectorAll('[data-swipe]').forEach(el => {
      el.onclick = () => {
        data.swipe = Number(el.dataset.swipe)
        refresh('.arc-swipes [aria-pressed=true]')
      }
    })
    pick('[name=kind]').onchange = e => {
      data.kind = e.target.value
      refresh('[name=kind]')
    }
    pick('[name=files]').onchange = e => {
      data.chosen = Number(e.target.value)
      data.checked = null
      refresh('[name=files]')
    }
    root.querySelectorAll('[data-export]').forEach(el => {
      el.onclick = () => {
        const kind = el.dataset.export
        const file = { kind, version: state.release, round: kind === 'point' ? selected.id : latest.id, swipe: kind === 'point' ? data.swipe : 1 }
        ctx.confirm('导出' + kinds[kind], (kind === 'point' ? at(file) : '含已加载的候选与人物私密资料') + '。试阅将生成一条备份样例，可在「备份与恢复」中校验。', () => {
          file.id = data.chosen = ++data.serial
          data.backups.unshift(file)
          state.savesSection='1'
          data.checked = null
          refresh('[data-check]')
          pick('[data-check]').scrollIntoView({block:'nearest'})
          toast('已生成备份 #' + file.id + '，请校验后恢复。')
        }, '生成备份')
      }
    })
    pick('[data-check]').onclick = () => {
      data.checked = entry.id
      refresh('[data-check]')
      pick('.arc-report').scrollIntoView({block:'nearest'})
      toast(entry.incomplete ? '快照不完整，请换一份备份。' : '备份校验通过。')
    }
    if (pick('[data-restore]')) pick('[data-restore]').onclick = () => {
      ctx.confirm('恢复为副本', '将备份 #' + entry.id + ' 的' + at(entry) + '恢复到新的空聊天。保留当前进度。', () => {
        if (state.scenario === 'readonly' || entry.id !== data.checked || entry.incomplete) return
        data.last = at(entry) + ' · ' + entry.version
        data.copies++
        data.checked = null
        refresh('[data-check]')
        toast('已模拟恢复到新聊天。')
      }, '创建副本')
    }
  })

  Panel.page('versions', function versions(root, ctx) {
    const { state, icon, esc, toast } = ctx
    const data = archive(state)
    const filtered = packs.map((_, i) => i).filter(i => !data.missing || (!data.installed[i] && packs[i][2] !== 'bundled'))
    const mb = n => n.toLocaleString('zh-CN', {maximumFractionDigits:1}) + ' MB'
    const used = packs.reduce((n, [,size], i) => n + (data.installed[i] ? size : 0), 0)
    const selected = data.preview ?? data.edition
    const detail = selected === state.release ? '随附十七州地志与人物资料。' : '演示新版地志和新增剧情，保留原版。'
    const controls = (i) => {
      const [name, size, type] = packs[i]
      const installed = data.installed[i]
      const status = type === 'bundled' ? '随插件提供' : installed ? '已缓存' : type === 'local' ? '需本地导入' : '未安装'
      const action = (id, label) => `<button class="link" type="button" data-pack="${i}" data-action="${id}" aria-label="${label}${name}">${label}</button>`
      return `<div class="arc-art">
        <div><strong>${name}</strong><span class="arc-mb hint">${mb(size)}</span></div>
        <span class="arc-badge ${installed ? 'arc-ready' : ''}">${status}</span>
        <div class="arc-options">${type === 'bundled' ? '' : installed ?
          action('remove','卸载') : (type === 'remote' ? action('get','下载') : '') + action('import','导入')}</div>
      </div>`
    }
    root.innerHTML = `
      <section class="arc-unit">
        <div class="arc-heading">
          <h2 class="section-title">游戏版本</h2>
          <span class="hint">插件 v0.1.0　存档格式 v1</span>
        </div>
        <div class="arc-editions">
          <div class="arc-scene arc-cover">
            <div class="arc-caption">${icon('lock', 15)} 本局锁定</div>
            <h3>${esc(state.release)}</h3>
            <span>雪谷巡山　沈青舟</span>
          </div>
          <div class="arc-default">
            <strong>新局默认　<span>${esc(data.edition)}</span></strong>
            <div class="arc-controls">
              <select name="edition" aria-label="选择新局版本">${editions.map(v =>
                `<option ${v === selected ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
              <button class="btn primary" type="button" data-use ${selected === data.edition ? 'disabled' : ''}>设为新局默认</button>
            </div>
            <div class="hint">${detail}切换仅影响以后新开的游戏。</div>
          </div>
        </div>
      </section>
      <section class="arc-unit">
        <div class="arc-heading">
          <h2 class="section-title">美术图包</h2>
          <label class="arc-filter"><input type="checkbox" name="missing" ${data.missing ? 'checked' : ''}>仅看未安装</label>
        </div>
        <div class="arc-meter"><span>已缓存 ${mb(used)}</span>
          <span class="arc-stripe" aria-hidden="true"><i style="width:${100 * used / packs.slice(1).reduce((n,p) => n+p[1], 0)}%"></i></span>
          <span>共 ${packs.length - 1} 个可选图包</span>
        </div>
        ${filtered.map(controls).join('') || '<p class="hint">图包均已安装，取消筛选可查看全部。</p>'}
        <p class="hint">试阅只模拟图包变化。卸载仅清理可选图片，人物、进度和本局版本都会保留。</p>
      </section>`
    parts(root,ctx)
    const pick = selector => root.querySelector(selector)
    function refresh(focus) {
      versions(root, ctx)
      const btn = pick(focus) ?? pick('[name=missing]')
      btn.focus({ preventScroll: true })
      btn.scrollIntoView({ block:'nearest' })
    }
    pick('[name=edition]').onchange = e => {
      data.preview = e.target.value
      refresh('[name=edition]')
    }
    pick('[data-use]').onclick = () => {
      data.edition = selected
      refresh('[name=edition]')
      toast('新局将采用「' + data.edition + '」，本局仍用「' + state.release + '」。')
    }
    pick('[name=missing]').onchange = e => {
      data.missing = e.target.checked
      refresh('[name=missing]')
    }
    root.querySelectorAll('[data-pack]').forEach(button => {
      const i = Number(button.dataset.pack)
      const [name, size] = packs[i]
      const action = button.dataset.action
      const verb = {remove:'卸载', get:'下载', import:'导入'}[action]
      button.onclick = () => ctx.confirm(verb + '「' + name + '」',
        action === 'remove' ? '模拟释放 ' + mb(size) + ' 缓存。之后可以重新安装。' :
          '模拟' + verb + ' ' + mb(size) + ' 图包。不会联网或读取本地文件。', () => {
          data.installed[i] = action !== 'remove'
          refresh('[data-pack="' + i + '"]')
          toast('已模拟' + verb + '「' + name + '」。')
        }, verb)
    })
  })
})()
