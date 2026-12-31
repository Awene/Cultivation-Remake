// 当时的交接、正文和写回各自留样。独立于之后校录的记忆与当前连接设置。
;(() => {
  const han = 'npc_fj_04_002', node = 'loc_fj_04_001'
  const together = ['player', han]
  const mission = {organization:'天玄剑宗', goal:'巡查东线栈道和冰崖', delivery:'回执事堂禀报沿途见闻', favor:'交差后可请师兄指点剑招'}
  // 同一节点内的六次演示。时间锚点为辰时起算的秒数。
  const scenes = {
    19: {
      input:'跟着师兄练完这趟剑，看看他收腕的时机。', start:0, seconds:600, from:'剑坪', to:'剑坪',
      calls:[['inspect_inventory', {kind:'装备'}, '核对随身佩剑，只读查询。']],
      beats:['随同门在剑坪练剑，留意师兄收腕的时机。','晨课结束，师兄叫沈青舟去执事堂。'],
      guard:'晨课没有授予新功法。', detail:'晨钟余响，松针从剑穗上滑落。', stop:'得知要去执事堂。', type:'见闻',
      paragraphs:['第三声钟响时，师兄的手腕往里收了半寸。沈青舟照着做了一遍，剑尖恰在风里定住。一根松针从剑穗上滑了下去。','散课后，师兄在台阶上等他。“青舟，今日去执事堂一趟。有人在那儿等你。”'],
      memory:'晨钟过后，沈青舟随同门练剑。散课时，师兄嘱他今日去执事堂一趟。'
    },
    20: {
      input:'去执事堂，接下东线巡山的差事。', start:600, seconds:300, from:'剑坪', to:'执事堂',
      calls:[['inspect_quests', {}, '没有重名的巡山委托。']],
      beats:['从剑坪赶往执事堂。','接下东线巡山令，明确巡查路线和交差地点。'],
      guard:'尚未完成巡查，不预支报酬。', detail:'簿上朱线从栈道一直通到冰崖。', stop:'记下交差约定。', type:'委托',
      paragraphs:['执事堂的门只掩了一半。沈青舟推门进来，值守弟子便向他招手，把一本摊开的簿子推到面前。','“东线的巡山令，我接了。”他沿那道朱线看过去，先是栈道，再往里是冰崖。走完这一趟，还得回来向执事堂禀报。'],
      memory:'沈青舟领了东线巡山令，约定巡过栈道和冰崖后，回执事堂交差。'
    },
    21: {
      input:'从东线进雪谷，沿途留意巡山弟子。', start:900, seconds:900, from:'执事堂', to:'雪谷',
      calls:[['search_nodes', {query:'天玄剑宗'}, '确认雪谷属于天玄剑宗，采用同地换景。']],
      beats:['从执事堂动身，沿东线进入雪谷。','风势变急，近处没有其他巡山弟子。'],
      guard:'看不见其他人，不推断其去向。', detail:'谷口风声压过了脚步声。', stop:'抵达雪谷入口。', type:'探索',
      paragraphs:['东线的路越走越窄。过了最后一道石门，雪谷里的风陡然紧了，连自己踩雪的声响都听不真切。','沈青舟在谷口站了一会儿。向前望去，白茫茫的山道上，连一角同门的衣裳也没见着。'],
      memory:'沈青舟从东线进入雪谷，风已转急，路上不见其他巡山弟子。'
    },
    22: {
      input:'到栈道看看雪地上的足迹，辨一辨去向。', start:1800, seconds:480, from:'雪谷', to:'东线栈道',
      calls:[['search_nodes', {query:'天玄剑宗'}, '东线栈道在本宗境内，无需跨地赶路。']],
      beats:['到东线栈道尽头查看雪面。','发现新鲜兽印，判断足迹朝冰崖延伸。'],
      guard:'足印不足以辨明种类和数量。', detail:'前爪留下的凹痕更深。', stop:'目光追至冰崖方向。', type:'探索',
      paragraphs:['栈道尽头的雪面上，有一串浅浅的凹痕。沈青舟蹲下身，拨去新雪，露出几枚清晰的爪印。','前深后浅，边缘还没被风磨平。他顺着兽印望去，最后几枚，正消失在通往冰崖的小径上。'],
      memory:'小径尽头，积雪中有一串兽印，前深后浅，直朝冰崖去了。沈青舟沿着兽印追查。'
    },
    23: {
      input:'顺着脚印往冰崖走，小心别惊动附近的人。', start:2280, seconds:360, from:'东线栈道', to:'冰崖',
      calls:[['prepare_character', {id:han}, '准备韩映雪的公开资料，待正文确认是否出场。']],
      beats:['循兽印走到冰崖下。','韩映雪初次出场，示意沈青舟放轻脚步。'],
      guard:'不透露韩映雪尚未说明的来意。', detail:'冰壁映出一道雪白衣影。', stop:'韩映雪示意噤声。', type:'见闻',
      paragraphs:['脚印在冰崖下断了。冰壁上多了一道雪白的衣影，沈青舟抬眼，才见石阶上立着个负剑的女子。','“飞雪剑脉，韩映雪。”她声音很轻，朝崖壁指了指，又伸出一根手指抵在唇边。沈青舟把脚下那点声息也收住了。'],
      memory:'沈青舟沿兽迹走到冰崖下，第一次见到飞雪剑脉脉主韩映雪。她指了指崖壁，示意他放轻脚步。'
    },
    24: {
      input:'应韩映雪之邀，与她轻轻对一剑，点到为止。', start:2640, seconds:30, from:'冰崖', to:'冰崖',
      calls:[['search_memory', {query:'韩映雪 冰崖', participant:'player'}, '找到上回初见的记忆，双方都曾亲历。']],
      beats:['韩映雪递剑相邀，沈青舟以剑相迎，触刃即收。','剑声震落积雪，崖下石阶露出水痕。'],
      guard:'只试一剑，无伤亡和胜负。水痕的来历尚不明确。', detail:'薄雪落在衣袖，石阶上的水痕未干。', stop:'两人看见水痕，尚未追查。', type:'探索',
      paragraphs:['韩映雪挑起剑尖，递了个请招的手势。沈青舟拔剑相迎，两刃才一碰，他便收住了势。韩映雪微微颔首，眼里多了几分赞许。','那声轻响在冰崖间荡开。薄雪簌簌滑下，落了两人满袖。韩映雪忽然垂下剑尖，沈青舟也看见了，那截裸露的石阶上，有半道未干的水痕。'],
      memory:'沈青舟应韩映雪之邀出剑。两剑相击，崖边积雪散落，石阶上隐约现出一道水痕。'
    }
  }

  const rules = '凡界三陆环内海，共十七大域。炼气远行走陆路或乘船，筑基起可御器远行。'
  function snapshot(round) {
    const {id,status} = round, s = scenes[id]
    const moving = s.from !== s.to
    const audited = status !== '待核验', committed = audited && status !== '待补存'
    const actors = id >= 23 ? together : ['player']
    const calls = s.calls.map(([tool,args,result]) => ({tool,args,result}))
    if (moving) calls.push({tool:'advance_scene', args:{step:1,mode:'local',specificPlace:s.to,
      duration:{unit:'分',value:s.seconds/60}, ...(id===21 && {weather:'风急'})},
      result:'从' + s.from + '到' + s.to + '，经过 ' + s.seconds/60 + ' 分钟。'})
    if (id===20) calls.push({tool:'manage_quest',args:{step:2,op:'接取',title:'东线巡山令',terms:mission},
      result:'登记东线巡山令，交差前不发放报酬。'})
    const handoff = {
      elapsedSeconds:moving ? 0 : s.seconds,
      scene:{nodeId:node,specificPlace:s.to,presentNpcIds:actors.slice(1)},
      refs:{locations:[],characters:id>=23 ? [{id:han,fields:['appearance','manner']}] : [],
        events:id===24 ? [{id:'sample_23',mode:'summary',audience:together}] : [],mvu:[]},
      beats:s.beats.map((summary,i) => ({order:i+1,summary,panelId:i===0 && moving?'1':i===1 && id===20?'2':'',
        observableBy:id===23 && i===0 ? ['player'] : actors})),
      factsLocked:[s.guard],visibilityGuards:['人物只依亲历、听闻和推断行动。'],
      writingFuel:{sensory:[s.detail]},stopAt:s.stop
    }
    const panel = b => b.panelId ? '\n<panel id="' + b.panelId + '"/>' : ''
    const origin = '辰时 · 天玄剑宗 · '+s.from+'。沈青舟，炼气后期。'
    const briefText = [
      '【凡界】'+rules, '沿用当前预设的文风和视角。按事件顺序写到停笔处。',
      '【起点】'+origin,
      id>=23 && '【出场人物】韩映雪，天玄剑宗飞雪剑脉脉主。',
      id===24 && '【往事，按需取用】仅限沈青舟和韩映雪调用。'+scenes[23].memory,
      '【本轮依据】'+s.guard+'人物只依亲历、听闻和推断行动。',
      '【可用细节】'+s.detail, '【本轮经过】',
      ...handoff.beats.map(b => b.order+'. '+b.summary+(b.panelId?' 单独一行'+panel(b):'')),
      '【停笔】'+handoff.stopAt
    ].filter(Boolean).join('\n')
    const writerOutput = s.paragraphs.map((p,i) => p + panel(handoff.beats[i])).join('\n\n')
    const changes = []
    const add = (field,before,after,source,tool) => changes.push({field,before,after,source,tool})
    add('时间.秒',s.start,s.start+s.seconds,moving?'换景计时':'普通剧情计时',moving?'advance_scene':'elapsedSeconds')
    if (moving) add('地点.具体地点',s.from,s.to,'换景回执','advance_scene')
    if (id===20) {
      add('历练.东线巡山令.状态',null,'进行中','接取委托','manage_quest')
      add('历练.东线巡山令.目标',null,mission.goal,'确认约定','manage_quest')
    }
    if (id===21) add('天气','小雪','风急','落点天气','advance_scene')
    if (id===23) add('presentNpcIds',[],[han],'正文确认初见','appearanceReviews')
    if (id===24 && audited) add('人物.韩映雪.npc信息.好感度',0,1,'韩映雪点头赞许','npcUpdates.affinityDelta')
    const event = {type:s.type,summary:s.memory,participants:actors,knownBy:actors,
      keywords:[s.to,id>=23?'韩映雪':round.title]}
    const settlement = audited ? {
      verdict:'OK',conflicts:[],
      ...(id===23 && {appearanceReviews:[{id:han,quote:'“飞雪剑脉，韩映雪。”'}]}),
      ...(id===24 && {npcUpdates:[{name:'韩映雪',affinityDelta:1,quote:'韩映雪微微颔首，眼里多了几分赞许。'}]}),
      memoryOps:{addEvents:[event], updateEvents:[]}
    } : {}
    return {input:s.input, handoff, calls, briefText, writerOutput, prose:s.paragraphs.join('\n\n'),
      changes, settlement, status, committed, place:s.to, origin}
  }
  Panel.trace = (state, roundId = state.selectedRound) => {
    const round = state.rounds.find(r=>r.id===Number(roundId)) ?? state.rounds[0]
    return structuredClone(snapshot(round))
  }

  const stageLabels = ['规划交接','正文生成','变量结算']
  const labels = {
    inspect_inventory:'查看背包',inspect_quests:'查询委托',prepare_character:'准备人物',search_nodes:'查找地点',
    search_memory:'查找记忆',advance_scene:'切换场景',manage_quest:'接取委托'
  }
  const result = {
    已落盘:'核验通过，本轮快照与记忆已写入所选候选。',
    重试成功:'首次核验超时。沿用原正文重试后，快照与记忆只写入一次。',
    待核验:'核验超时，尚未收到结算单。下表仅为规划暂存值，未写入快照或记忆。',
    待补存:'核验通过，尚未确认写盘。下表为候选结果，当前分支仍沿用上轮记录。'
  }
  const value = v => v == null ? '未设' : Array.isArray(v) ? (v.includes(han) ? '韩映雪' : '无人') : v
  Panel.page('trace', (root, {state,icon,esc,go,section}) => {
    const stage = state.traceStage ?? 0
    root.innerHTML = `<div class="tr-page">
      <div class="tr-rail">
        <select name="trace-round" aria-label="选择回合" autocomplete="off">${state.rounds.map(r=>
          `<option value="${r.id}" ${r.id===state.selectedRound?'selected':''}>第 ${r.id} 回合　${esc(r.title)}</option>`).join('')}
        </select>
        <span class="tr-floor hint" aria-live="polite"></span>
        <button class="btn primary" type="button" data-go="prompts">${icon('eye',16)}预演提示词</button>
        <button class="link" type="button" data-go="diagnostics">${icon('diagnostics',17)}运行诊断</button>
      </div>
      <div class="tr-steps" role="group" aria-label="回合阶段">
        ${stageLabels.map((name,i)=>`<button data-stage="${i}" type="button" aria-pressed="${stage===i}">
          <i aria-hidden="true" class="prop prop-${i}"></i><span>${name}<small></small></span>
        </button>`).join('')}
      </div>
      <article class="tr-body" aria-live="polite"></article>
      <footer class="tr-footer">
        <span class="hint">${icon('info',15)} 试阅仅还原当时的样例，后续校录不会改写历史。</span>
      </footer>
    </div>`
    const select = root.querySelector('[name=trace-round]')
    const steps = root.querySelectorAll('[data-stage]')
    const body = root.querySelector('.tr-body')
    const fold = (name,source) => `<details class="tr-raw"><summary>${esc(name)}</summary>
      <pre tabindex="0" aria-label="${esc(name)}">${esc(typeof source==='string' ? source : JSON.stringify(source,null,2))}</pre></details>`
    function planning(t) {
      const h=t.handoff
      return `<div class="tr-input"><b>玩家原话</b><p>${esc(t.input)}</p></div>
        <div class="tr-columns">
          <section>
            <h2 class="section-title">规划调用</h2>
            <ol class="tr-calls">${t.calls.map(c=>`<li>
              <strong>${labels[c.tool]}</strong><code>${esc(c.tool)}</code><p>${esc(c.result)}</p>
            </li>`).join('')}
            <li><strong>提交交接单</strong><code>submit_plan_handoff</code><p>校验通过，编排为正文简报。</p></li></ol>
            ${fold('调用参数与回执摘要',t.calls)}
          </section>
          <section>
            <h2 class="section-title">交接单</h2>
            <dl class="tr-fields">
              <dt>落点</dt><dd>天玄剑宗 · ${esc(t.place)}</dd>
              ${h.beats.map(b=>`<dt>第 ${b.order} 拍</dt><dd>${esc(b.summary)}</dd>`).join('')}
              <dt>约束</dt><dd>${esc(h.factsLocked.join(''))}</dd>
              <dt>停笔</dt><dd>${esc(h.stopAt)}</dd>
            </dl>
            ${fold('交接单原文',h)}
          </section>
        </div>`
    }
    function writing(t) {
      return `<div class="tr-columns">
        <section>
          <h2 class="section-title">正文模型收到的资料</h2>
          <dl class="tr-fields">
            <dt>起点</dt><dd>${esc(t.origin)}</dd>
            <dt>见闻</dt><dd>${t.handoff.refs.events.length ? '上轮初见的记忆，仅沈青舟与韩映雪知情。' :
              t.handoff.refs.characters.length ? '韩映雪公开资料，初见前不推定主角已认识她。' : '采用主角所见，不引入旁人记忆。'}</dd>
            <dt>经过</dt><dd>${esc(t.handoff.beats.map(b=>b.summary).join(''))}</dd>
            <dt>停笔</dt><dd>${esc(t.handoff.stopAt)}</dd>
          </dl>
          ${fold('展开正文简报原文',t.briefText)}
        </section>
        <section>
          <h2 class="section-title">样例正文</h2>
          <div class="tr-prose">${t.prose.split('\n\n').map(p=>`<p>${esc(p)}</p>`).join('')}</div>
          ${fold('模型返回原文',t.writerOutput)}
        </section>
      </div>`
    }
    function settlement(t) {
      const event = t.settlement.memoryOps?.addEvents[0]
      const label = t.committed?'写入后':event?'待补存值':'暂存值'
      return `<div class="tr-input ${t.committed?'':'tr-warn'}"><b>${icon(t.committed?'check':'alert',17)} ${t.status}</b>
        <p>${result[t.status]}</p>${t.committed?'':'<button class="link" type="button" data-go="home">回概览处理</button>'}</div>
        <h2 class="section-title">${t.committed?'已写入的变量':'尚未写入的变量'}</h2>
        <table class="tr-vars"><thead><tr><th>字段</th><th>回合前</th><th>${label}</th><th>来源</th></tr></thead>
          <tbody>${t.changes.map(c=>`<tr><th scope="row">${esc(c.field)}</th>
            <td>${esc(value(c.before))}</td><td>${esc(value(c.after))}</td>
            <td>${esc(c.source)}<code>${esc(c.tool)}</code></td></tr>`).join('')}</tbody>
        </table>
        <div class="tr-memo">
          <h2 class="section-title">记忆变化</h2>
          ${event?`<span class="stamp ${t.committed?'':'warn'}">${t.committed?'新增':'待写入'} 1 条${event.type}</span>` : ''}
        </div>
        ${event ? `<p>${esc(event.summary)}</p><p class="hint">知情人　${event.knownBy.includes(han)?'沈青舟、韩映雪':'沈青舟'}</p>`
          : '<p>尚无核验结果，本轮正文未计入记忆。</p>'}
        ${event ? fold('结算单原文 · submit_settlement',t.settlement):''}
        ${fold('字段变更明细',t.changes)}`
    }
    function show(index) {
      const r = state.rounds.find(r=>r.id===Number(select.value))
      state.selectedRound = r.id
      state.traceStage = index
      section(index,key=>show(Number(key)))
      const t=Panel.trace(state,r.id)
      root.querySelector('.tr-floor').innerHTML = `第 ${r.id*2} 楼　候选 1 <span class="stamp ${t.committed?'':'warn'}">${esc(t.status)}</span>`
      steps.forEach((btn,i)=>{
        btn.setAttribute('aria-pressed',String(index===i))
        btn.querySelector('small').innerHTML=`<span>${(r.ms[i]/1000).toFixed(1)} 秒</span><span>${r.req[i]} 次请求</span>`
      })
      body.innerHTML=[planning,writing,settlement][index](t)
      const recovery=body.querySelector('[data-go=home]')
      if (recovery) recovery.onclick=()=>go('home')
    }
    root.querySelectorAll('[data-go]').forEach(btn=>btn.onclick=()=>go(btn.dataset.go))
    steps.forEach((btn,i)=>btn.onclick=()=>show(i))
    select.onchange=()=>show(state.traceStage)
    show(stage)
  })
})()
