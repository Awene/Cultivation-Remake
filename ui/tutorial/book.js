// 酒馆入口与双击试阅共用。本书只讲操作和判定，不读取角色、回合、存档或输入框。
;(() => {
  if (globalThis.RemakeTutorial) return

  // 每卷先给一对操作页。首卷左页为可跳转的书目，窄屏逐页阅读。
  const volumes = [
    ['初入仙途', null, {
      title: '第一回合怎么走', art: 'cloud', flow: ['查状态', '本格行动', '看结果'],
      steps: [
        ['认清处境', '展开最新一楼的状态栏，在「山河人物志」选「主角」。点「详情」看灵根与修为，再翻「行囊」看看带了什么。'],
        ['说出打算', '在对话框写下要做的事、对象和时长，按「本格行动」发送。想先打听，就说清暂不动手。'],
        ['看过结果再走', '读本轮正文里的行动结果，再看新楼状态。旧楼留着当时的记录，换到末楼再操作。']
      ],
      example: '我先向附近的人打听何处适合静修，暂不出发。'
    }],
    // growth/practice、cultivation、scene；folio/根基、研习
    ['引气与打坐', {
      title: '从凡人到炼气', art: 'chapter-disc',
      steps: [
        ['先测灵根', '详情里若写着灵根未知，先找人测灵根。这一轮只测，等结果落在新楼，再决定下一步。'],
        ['引气入体', '已确认有灵根的凡人可主动引气。若已在炼气期或更高境界，直接开始打坐。'],
        ['留出时间', '想增长修为就说「打坐」，只说等待不会修炼。打坐会推进游戏里的时间，先看有无快到期的委托。']
      ],
      example: '我已测出灵根，今天先静心引气入体。'
    }, {
      title: '打坐为何这么慢', art: 'root',
      steps: [
        ['先运转心法', '在「主角」的「修行」里选已学心法，点「运转此法」或「换用此法」。战外切换直接保存，空着只按基础速度的一成修炼。'],
        ['检查五行', '优先选与灵根契合的心法。不契合时，该心法的修炼速度减半。气感与当地灵气也会影响进度。'],
        ['再借阵法', '已学聚灵阵可在打坐时点名布下，只管这一次。只把阵法列作候选不会生效。']
      ],
      example: '我在此布下已学的聚灵阵，运转当前心法打坐三日。'
    }],
    // growth/medicine、breakthrough；consumables/pills
    ['丹药与瓶颈', {
      title: '服丹以后怎么排毒', art: 'studio',
      steps: [
        ['先查丹药', '从「行囊」选丹药，看清境界和用途。修为丹不能越阶服用。点「服用」会填好指令，核对数量后发送。'],
        ['分清两种负担', '点主角详情的修为环看丹毒、天谴。丹毒满了先停丹。降谴丹能减天谴，却会添丹毒，普通解毒也消不掉丹毒。'],
        ['决定要不要修炼', '通常打坐也会排毒。若只想清丹毒，就写明「只排毒」，期间不涨修为。']
      ],
      example: '我只排毒，最多三日，丹毒排尽就停。'
    }, {
      title: '修为满了怎么办', art: 'ascent', flow: ['丹毒 20%', '天谴 12%', '难度 +8'], signs: ['＋', '→'],
      steps: [
        ['看停在哪一境', '打坐修满会自动尝试无丹冲小境界。成功就继续，失败则停在满修为。后期修满要自己提出大境界突破。'],
        ['先看差多少', '突破强度达到难度就能过关。丹毒与天谴相加再除以四，就是额外难度。天谴满时先降谴。'],
        ['改变条件再试', '欠几分就先排毒、降谴或准备合用的加成丹。条件不变，重复冲关也补不上这几分。']
      ],
      example: '先替我看看冲关还差几分、有哪些丹可用，暂不突破。'
    }],
    // growth/major、breakthrough、curves
    ['破境与五维', {
      title: '大境界如何准备', art: 'lotus',
      steps: [
        ['筑基', '备一枚筑基丹。加成丹至多用一枚，能补强度。两者成败都扣。辅助丹过关才用，只改善突破品质。'],
        ['结丹与元婴', '结丹分三轮注灵，两次间隙各可选一枚筑基级回灵丹。事先说清哪次服用。冲元婴要过心魔关。'],
        ['化神', '为忆旧、偿缘、问心各选一门不同的技艺。凡界上限是化神，强冲炼虚必败，还会折寿、损血。']
      ],
      example: '我要结丹，只在第一轮注灵后服一枚筑基级回灵丹。'
    }, {
      title: '五维该怎么加', art: 'sky',
      steps: [
        ['按所求来选', '打坐看气感，排毒看根骨，悟性影响研读和破境。闪避机关要机敏，抵抗精神震慑要神魂。'],
        ['先算洗髓', '筑基起，每个大境界五维共用一次洗髓机会。只用同境洗髓丹，丹药决定提升哪一维，提升不能超过本境洗髓上限。'],
        ['再分点数', '点「详情」里的五维图预览。可分次加，每次突破给同一项累计最多加两点。「确认加点」填好草稿，发送后再看结果。']
      ],
      example: '这次先把一点分给悟性，剩下的点数留着。'
    }],
    // folio/衣装、研习、随行、战况；combat/round、tools、session
    ['备战与出招', {
      title: '交锋前查三件事', art: 'forge',
      steps: [
        ['装备是否穿好', '在「主角」的「装备」里点部位，穿戴或更换。看看完整度，受损先维修。穿戴当场保存，维修指令要发送。'],
        ['功法是否启用', '在「修行」看「战斗配置」。心法、身法、护体各可运转一门。停用主动招式会影响托管选招。'],
        ['谁随我迎敌', '在「随行」指定出战伙伴，灵兽和傀儡共用一个位置。交锋中无法再从这些面板换装或改派伙伴。']
      ],
      example: '我向眼前的同门提出切磋，约好点到为止。'
    }, {
      title: '打好第一轮', art: 'battle', flow: ['主动作', '额外动作', '填入并发送'],
      steps: [
        ['查看战况', '已经开战时，打开「战况」，点参战者看气血、灵气和状态。旧楼、观战或已经离场时不能下令。'],
        ['先选主动作', '选招式和目标，再选额外动作，如聚气、用物或逃跑。主动作通常先出手，这轮聚的气来不及支付前面的招式。'],
        ['把指令发出去', '看一遍下方的文字，点「填入对话框」，再发送。每轮通常按遁速从高到低行动，一轮经过一秒。']
      ],
      example: '本轮我近身攻击对手，额外动作聚气。'
    }],
    ['进退与战利', {
      title: '何时托管或撤离', art: 'snow',
      steps: [
        ['托管几轮', '「本轮托管」只代选主动作。连续托管需说清轮数，每批最多二十轮。点名招式只管首轮，托管不会自行用物。'],
        ['留意预停', '多轮托管遇险可能在危险的一轮前停下。先读战报，再决定是否接手。手动推进一轮仍会照实承受伤害。'],
        ['决定退路', '「逃跑」是额外动作。双方各用速度乘掷骰结果，你要胜过最快的追兵才能逃走。自己脱战后，别人还可能在打。']
      ],
      example: '接下来托管三轮。若中途停下，我再决定下一步。'
    }, {
      title: '停手之后如何收尾', art: 'inn',
      steps: [
        ['先答复求饶', '遇到对方求饶，说明同意停手还是拒绝。若只是切磋，击倒会留一点气血，也不能俘获。'],
        ['趁还在原地', '终局战报若附清单，勾选物品、调整数量。保留填好的整句搜刮指令并发送，查看「战后搜刮」结果，未选的不会入包。'],
        ['疗伤再赶路', '战外通常三日回满气血，一日回满灵气。禁疗期间不能自然回血，战斗中也没有这份自然恢复。']
      ],
      example: '我同意停手。先查看双方伤势，暂不离开。'
    }],
    // growth/study、training；noncombat/scenes、check
    ['读书与技艺', {
      title: '拿到书，如何学会', art: 'book',
      steps: [
        ['翻看典籍', '在「行囊」找「典籍」，核对研读分、门槛和预计耗时。赶路或交锋中先把书收好，等安顿再读。'],
        ['补齐短板', '境界、悟性和相应技艺都会影响研读。心法看神识，身法看御物，护体和近身看炼体。'],
        ['读完再用', '点「研读」并发送填好的指令。中断时还没学会。读完功法传本再到「修行」查看，心法要另行运转。']
      ],
      example: '我先看看这本心法还差多少研读分，暂时不读。'
    }, {
      title: '练技艺还是破阵', art: 'craft-seal',
      steps: [
        ['选定要练的本事', '想提高熟练度，就说出技艺名和时长。可以自练，也能向在场的师父请教。教学时双方都花时间，学员增长技艺。'],
        ['面对真实阻碍', '要解眼前的阵，直接说你打算怎么破。识别阵法看气感与阵法技艺，破解时则看悟性与阵法技艺。'],
        ['从结果找缺口', '看判定里的合计、门槛和各项贡献。若欠在技艺上，就先研习。只换个说法，眼前的难题依旧在。']
      ],
      example: '我先自行研习阵法一日，再去辨认洞口的阵势。'
    }],
    // inventory/tools；crafting/production、tools；folio/制造
    ['交易与制造', {
      title: '如何买到手', art: 'chapter-errand',
      steps: [
        ['先看货再问价', '看清品名、数量和单价。标准估值可供议价，实际成交看双方约定。询价、还价或看见货样都不会自动入包。'],
        ['核对清单', '在能勾选的货单上选好数量，确认后检查对话框里的文字。若眼前货单已经失效，请对方重新出示。'],
        ['成交后查账', '发送购买意图，等成交结果。到最新一楼的「行囊」核对灵石、物品和数量，避免把同一单又买一遍。']
      ],
      example: '请店家报出这两份药材的总价，我先看看，不急着买。'
    }, {
      title: '第一炉丹怎么炼', art: 'craft-pill',
      steps: [
        ['照方制作', '读完完整配方书才学会配方，残方只能增进技艺。在「制造」选已学配方，调份数，对照「所需」与「行囊」。'],
        ['备料动手', '点「制作」，核对指令再发送。战斗或赶路中只可查阅。筑基丹只能按已学的固定丹方复刻。'],
        ['也可自己试制', '说清产物和用途，选一至五种不同素材，每种一份，主材放首位。成功会记下配方，下次就能照方制作。']
      ],
      example: '我想试炼一枚恢复气血的丹药，先查可用的主材和辅材。'
    }],
    // companions/tools、growth；folio/随行、衣装
    ['灵兽与傀儡', {
      title: '初遇一只妖兽', art: 'fox',
      steps: [
        ['先辨识再驯服', '辨识成功能看兽谱，想带走还得驯服。辨识看悟性与驯兽技艺，驯服看神魂与驯兽技艺，还要过它的意志一关。'],
        ['喂养与成长', '在「随行」选灵兽，喂养时挑素材，核对指令后发送。灵兽也会随时间修炼，修满自动突破。'],
        ['授技会替换旧招', '从自己已学的功法或持有的传本里选，灵兽不能越阶学习。看清要替换的技能位置，再决定是否传授。']
      ],
      example: '我先辨识眼前这只妖兽，弄清它的底细，暂不驯服。'
    }, {
      title: '派遣与修缮', art: 'craft-forge',
      steps: [
        ['带谁出战', '战外打开「随行」，选中伙伴后点「出战」。不打算派它上场就点「收回」。灵兽与傀儡共用一个出战位。'],
        ['傀儡受损', '选中受损傀儡，按需要维修一具或全部受损机体。也可从「装备」点「全部维修」，范围包括身上装备和持有的傀儡。'],
        ['别把收回写成拆除', '维修要核对指令再发送。放生灵兽、拆除傀儡会将其移出随行，也不会返还材料。']
      ],
      example: '先查这具傀儡的受损情况和维修费用，暂不维修。'
    }],
    // growth/scene；quests/tools；folio/舆图、connect
    ['远行与历练', {
      title: '出门先问路', art: 'vista',
      steps: [
        ['找准目的地', '打开「舆图」，按地名或州域查找。看地图不会挪动脚步，先问清去处和路程，再决定要不要动身。'],
        ['选走法', '陆海通行要有可走的路线，受限时先解决通行条件。长途御空要看自身境界，也要留心沿途险地。'],
        ['对照时地', '出发后看实际耗时和落脚处。途中若有变故，先确认是否已经到达。到约定地点后再交差。']
      ],
      example: '我想去最近的坊市，打听陆路要走几日，先不动身。'
    }, {
      title: '做完委托还差一步', art: 'contract', flow: ['进行中', '待结算', '已结清'],
      steps: [
        ['把条件谈明白', '问清目标、交差地点、要交的物品、时限和报酬，决定后明确接下。听见传闻或看过榜文还不算接取。'],
        ['查看历练', '在「历练」看进展与期限。赶路、读书和打坐都要时间，别把回程耽误了。达成目标后，状态会变为「待结算」。'],
        ['当面交付', '按原约定交差。私人委托要找到委托人本人。交出所需物品后看结算记录，再核对奖励和「已结清」状态。']
      ],
      example: '我按约回到交差地点，向委托人交付约定的物品并领取报酬。'
    }]
  ]

  // 每卷两页操作说明，随后是成对的计算页。页码和索引统一从书稿生成。
  const chapters = '一二三四五六七八九十'
  const label = i => '卷' + chapters[i] + '　' + volumes[i][0]
  const pad = n => String(n).padStart(2, '0')
  const event = 'remake:open-tutorial'
  const pages = [], starts = []
  let installed = false
  const escape = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const normalize = s => s.normalize('NFKC').toLowerCase().replace(/\s+/g, '')
  // 窄页按算符换行，避免把「根基」「境界分」等短词拆在两行。
  const equation = text => escape(text).replace(/[一-龥]+/g, term =>
    term.length <= 8 ? '<span>' + term + '</span>' : term)
  function typeset() {
    for (const [volume, [, left, right]] of volumes.entries()) {
      starts.push(pages.length)
      const maths = globalThis.RemakeTutorialMath[volume + 1]
      for (const entry of [left, right, ...maths]) {
        const text = entry?.formula && [
          entry.title, entry.keywords, entry.formula, ...entry.steps.flat(), entry.example
        ].filter(Boolean).map(normalize).join(' ')
        pages.push({volume, entry, text: text || ''})
      }
    }
  }

  // 只有本地书稿、卷号与页码参与拼版。搜索词、事件载荷都不会作为 HTML 插入。
  function pageAt(n, picture) {
    const {volume, entry} = pages[n]
    const el = document.createElement('article')
    el.tabIndex = 0
    el.className = entry ? 'leaf' : 'leaf index'
    if (n % 2) el.classList.add('right')
    el.setAttribute('aria-label', entry ? entry.title : '卷目')
    const nav = !entry ? '' : entry.formula
      ? '<button type="button" data-to="' + (starts[volume] || 1) + '">回到指引</button>'
      : '<button type="button" data-formulas="' + volume + '">本卷公式</button>'
    const head = '<div class="running"><span>' + (entry ? label(volume) : '本格修仙') +
      '</span><i></i>' + nav + '<span>' + pad(n + 1) + '</span></div>'
    const image = '<img alt="" width="640" height="240" draggable="false">'
    if (!entry) {
      const rows = volumes.map(([name], i) => {
        const target = starts[i] || 1
        const end = starts[i + 1] || pages.length
        return '<div><button type="button" data-to="' + target + '">' +
          '<b>' + chapters[i] + '</b><span>' + name + '</span><i></i><small>' + pad(target + 1) +
          '</small></button><button type="button" data-formulas="' + i + '" aria-label="查' + name + '的公式">公式' +
          '<small>' + (end - starts[i] - 2) + '篇</small></button></div>'
      })
      el.innerHTML = head + '<div class="front">' + image +
        '<h2>卷目</h2><span class="seal">本格<br>修仙</span></div><nav aria-label="书中卷目">' + rows.join('') + '</nav>'
    } else {
      const rows = entry.steps.map(([key, text]) => '<p><strong>' + escape(key) + '</strong>' + escape(text) + '</p>')
      const steps = '<div class="steps">' + rows.join('') + '</div>'
      const title = '<h2>' + escape(entry.title) + '</h2>'
      if (entry.formula) {
        el.classList.add('calculation')
        el.innerHTML = head + title + '<div class="formula">' + equation(entry.formula) + '</div>' + steps +
          '<blockquote><b>算例</b>' + escape(entry.example) + '</blockquote>'
        annotate(el)
        return el
      }
      const flow = entry.flow?.map((word, i) =>
        (i ? '<i>' + (entry.signs?.[i - 1] || '→') + '</i>' : '') + '<span>' + word + '</span>'
      ).join('')
      el.innerHTML = head + title + '<div class="painting">' + image +
        (flow ? '<div class="flow">' + flow + '</div>' : '') + '</div>' + steps +
        '<blockquote><b>试着说</b>「' + escape(entry.example) + '」</blockquote>'
    }
    if (entry) annotate(el)
    const img = el.querySelector('img')
    img.dataset.scene = entry?.art || 'scroll'
    img.onerror = () => { img.hidden = true }
    img.src = picture(entry?.art || 'scroll')
    return el
  }

  const dictionary = globalThis.RemakeTutorialTerms
  const names = Object.keys(dictionary).sort((a, b) => b.length - a.length)
  const pattern = new RegExp(names.map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gu')

  // 每页只标少量首见词。只遍历已排版的书稿文本，保留原本的标题、算符和例句。
  function annotate(leaf) {
    const seen = new Set()
    const areas = leaf.querySelectorAll('.formula, .steps p, blockquote')
    for (const area of areas) {
      if (seen.size >= 5) break
      let left = area.matches('blockquote') ? 1 : 2
      const walker = document.createTreeWalker(area, NodeFilter.SHOW_TEXT)
      const nodes = []
      while (walker.nextNode()) nodes.push(walker.currentNode)
      for (const node of nodes) {
        if (!left || seen.size >= 5) break
        if (node.parentElement.matches('strong, b')) continue
        const source = node.data
        const parts = []
        let start = 0
        // 同段候选过多时先保留更具体的长词，最后按行文顺序排回。
        const candidates = new Map()
        for (const match of source.matchAll(pattern)) {
          const [term] = match
          // “在途中晋阶”中的“在”是介词，不是行程状态。
          if (term === '在途' && source.startsWith('在途中', match.index)) continue
          if (!seen.has(term) && !candidates.has(term)) candidates.set(term, match)
        }
        const chosen = [...candidates.values()].sort((a,b) => b[0].length - a[0].length)
          .slice(0, Math.min(left, 5 - seen.size)).sort((a,b) => a.index - b.index)
        for (const match of chosen) {
          const [term] = match
          const button = document.createElement('button')
          button.type = 'button'
          button.className = 'term'
          button.textContent = term
          button.setAttribute('aria-pressed', 'false')
          parts.push(source.slice(start, match.index), button)
          start = match.index + term.length
          seen.add(term)
          left--
        }
        if (parts.length) node.replaceWith(...parts, source.slice(start))
      }
    }
  }

  // 释义浮在书页之外，避免被滚动容器裁掉，也不随翻页纸带复制。
  function bindGlossary(book, opts) {
    const note = document.createElement('aside')
    note.hidden = true
    note.id = 'gloss'
    note.setAttribute('role', 'tooltip')
    note.innerHTML = '<div><b aria-hidden="true">释</b><strong></strong><small></small></div><p></p>'
    book.append(note)
    let current, held = false, timer, placementScroll
    function clear() {
      clearTimeout(timer)
      if (!current) return
      current.setAttribute('aria-pressed', 'false')
      current.removeAttribute('aria-describedby')
      note.hidden = true
      current = null
      held = false
    }
    function show(button, pin = false) {
      clear()
      current = button
      held = pin
      const term = button.textContent
      const entry = dictionary[term]
      note.querySelector('strong').textContent = term
      const leaf = button.closest('.leaf')
      placementScroll = leaf.scrollTop
      const title = leaf.getAttribute('aria-label')
      note.querySelector('p').textContent = typeof entry === 'string' ? entry : entry[title] ?? entry.default
      note.querySelector('small').textContent = pin ? '已固定' : '词解'
      button.setAttribute('aria-pressed', String(pin))
      button.setAttribute('aria-describedby', note.id)
      note.style.maxHeight = ''
      note.hidden = false

      const bounds = book.getBoundingClientRect()
      const rect = button.getBoundingClientRect()
      const gap = 9
      const margin = bounds.width >= 800 ? 22 : gap
      const bottom = rect.bottom - bounds.top + gap
      const above = rect.top - bounds.top - gap
      const below = bounds.height - bottom
      const up = below < note.offsetHeight + gap && above > below
      note.style.maxHeight = Math.max(76, (up ? above : below) - gap) + 'px'
      const x = rect.left - bounds.left + (rect.width - note.offsetWidth) / 2
      const y = up ? above - note.offsetHeight : bottom
      note.style.left = Math.max(margin, Math.min(x, bounds.width - note.offsetWidth - margin)) + 'px'
      note.style.top = Math.max(gap, Math.min(y, bounds.height - note.offsetHeight - gap)) + 'px'
      note.scrollTop = 0
    }
    const anchor = e => e.target.closest('.term')
    book.addEventListener('pointerover', e => {
      if (held || e.pointerType !== 'mouse' || e.buttons) return
      const term = anchor(e)
      if (!term) return
      clearTimeout(timer)
      if (term !== current) timer = setTimeout(() => show(term), 180)
    })
    const leave = () => {
      if (held) return
      clearTimeout(timer)
      if (current) timer = setTimeout(clear, 180)
    }
    book.addEventListener('pointerout', e => {
      if (anchor(e) && e.pointerType === 'mouse') leave()
    })
    note.addEventListener('pointerenter', () => clearTimeout(timer))
    note.addEventListener('pointerleave', leave)
    book.addEventListener('focusin', e => {
      const term = anchor(e)
      if (term && term.matches(':focus-visible')) {
        term.scrollIntoView({block:'nearest', inline:'nearest', behavior:'instant'})
        show(term)
      } else if (!term) clear()
    })
    book.addEventListener('focusout', e => {
      if (e.target === current && !held) clear()
    })
    book.addEventListener('pointerdown', e => {
      if (!note.contains(e.target) && !anchor(e)) clear()
    })
    book.addEventListener('scroll', e => {
      if (!e.target.matches('.leaf')) return
      // 键盘移入视野时产生的滚动事件晚于定位，不要立即关掉刚出现的注释。
      if (e.target.contains(current) && placementScroll === e.target.scrollTop) return
      clear()
    }, {capture:true})
    window.addEventListener('resize', clear, opts)
    return {
      clear,
      toggle: button => held && current === button ? clear() : show(button, true),
      visible: () => !note.hidden
    }
  }

  function lookup() {
    const options = volumes.map((_, i) => '<option value="' + i + '">' + label(i) + '</option>')
    return '<section class="lookup" aria-label="公式索引" hidden>' +
      '<div class="filters"><input type="search" aria-label="搜索公式与算例" name="formula" autocomplete="off" ' +
      'spellcheck="false" placeholder="查公式、算例，如破阵、丹毒…">' +
      '<select aria-label="限定分卷"><option value="">全部十卷</option>' + options.join('') + '</select>' +
      '<button type="button" data-action="back">回书页</button></div>' +
      '<p class="summary" role="status"></p><div class="matches"></div></section>'
  }

  function bindLookup(book) {
    const panel = book.querySelector('.lookup')
    const input = panel.querySelector('input')
    const select = panel.querySelector('select')
    const results = panel.querySelector('.matches')
    const area = [book.querySelector('.binding'), book.querySelector('footer')]
    const button = book.querySelector('[data-action="find"]')
    let previous
    function update() {
      const query = normalize(input.value)
      const rows = []
      pages.forEach(({volume, entry, text}, n) => {
        if (!text || (select.value && +select.value !== volume) || !text.includes(query)) return
        const item = '<button type="button" data-to="' + n + '"><small>' + label(volume) + '　' + pad(n + 1) +
          '</small><strong>' + escape(entry.title) + '</strong><span>' + escape(entry.formula) + '</span></button>'
        const named = normalize(entry.title).includes(query) || entry.keywords?.split(' ').includes(query)
        const score = named ? 0 : normalize(entry.formula).includes(query) ? 1 : 2
        rows.push({item, score})
      })
      results.innerHTML = rows.sort((a, b) => a.score - b.score).map(x => x.item).join('')
      results.scrollTop = 0
      panel.querySelector('.summary').textContent = rows.length
        ? '共 ' + rows.length + ' 篇，选一篇查看推算和例题'
        : '没有匹配的算式。试试更短的词，或选「全部十卷」。'
    }
    function show(volume) {
      previous = book.getRootNode().activeElement
      if (volume != null) {
        input.value = ''
        select.value = String(volume)
      } else {
        select.value = ''
      }
      update()
      panel.hidden = false
      for (const node of area) node.inert = true
      button.setAttribute('aria-expanded', 'true')
      if (matchMedia('(pointer:fine)').matches) {
        input.focus({preventScroll:true})
        input.select()
      } else select.focus({preventScroll:true})
    }
    function hide(restore = true) {
      if (panel.hidden) return
      panel.hidden = true
      for (const node of area) node.inert = false
      button.setAttribute('aria-expanded', 'false')
      if (restore) (previous?.isConnected ? previous : button).focus({preventScroll:true})
      results.replaceChildren()
    }
    input.oninput = update
    select.onchange = update
    input.onkeydown = e => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault()
        results.querySelector('button')?.click()
      }
    }
    return {show, hide, visible: () => !panel.hidden}
  }

  const glyph = path => '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" ' +
    'stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>'
  const arrow = glyph('<path d="m15 5-7 7 7 7"/>')
  const moon = glyph('<path d="M20.8 14a9 9 0 0 1-10.7-10.8A9 9 0 1 0 20.8 14Z"/><path d="M17 3v6m-3-3h6"/>')
  const sun = glyph('<circle cx="12" cy="12" r="5"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4"/>')

  function layout() {
    return '<header><h1 id="book-title">教程宝典</h1>' +
      '<button type="button" data-action="index">卷目</button>' +
      '<button type="button" data-action="find" aria-expanded="false">查公式</button>' +
      '<button type="button" data-action="theme"></button>' +
      '<button type="button" data-action="close" aria-label="合卷关闭">' +
      glyph('<path d="m5 5 14 14M19 5 5 19"/>') + '<span>合卷</span></button></header>' +
      '<div class="binding"><div class="spread"></div></div>' +
      '<footer><button type="button" data-action="prev">' + arrow + '上一页</button>' +
      '<output aria-live="polite" aria-atomic="true"></output>' +
      '<button type="button" data-action="next">下一页' + arrow + '</button></footer>' + lookup()
  }

  // 每条纸带有独立的正反面。由书脊向页边逐段弯折，反向翻页复用同一条弧线。
  // 可见书页始终保留原生文本，纸带仅存在于翻页期间，不接受点击和焦点。
  function turn(old, fresh, reverse, single, spread, offsets, manual = false) {
    const front = reverse ? fresh.at(-1) : old.at(-1)
    const back = single ? null : reverse ? old[0] : fresh[0]
    const strips = 8
    const fold = document.createElement('div')
    fold.className = 'fold'
    if (manual) spread.classList.add('manual')
    fold.setAttribute('aria-hidden', 'true')
    fold.inert = true
    fold.style.setProperty('--strips', strips)
    const options = {
      duration: 630, easing: manual ? 'linear' : 'cubic-bezier(.35,.04,.26,1)', fill: 'both',
      direction: reverse ? 'reverse' : 'normal'
    }
    const frames = Array.from({length: 17}, (_, j) => j / 16)
    const angles = (i, t) => -180 * t + Math.sin(Math.PI * t) * (i / (strips - 1) - .5) * 58
    const scrolled = []
    const tracks = []
    // 拖动时把所有纸带和书影停在同一时刻。普通点击沿用原来的时间曲线。
    const animate = (node, frames) => {
      const track = node.animate(frames, options)
      if (manual) track.pause()
      tracks.push(track)
    }
    let pivot = fold
    spread.append(fold)
    for (let i = 0; i < strips; i++) {
      const bone = document.createElement('div')
      bone.className = 'bone'
      pivot.append(bone)
      pivot = bone
      for (const side of ['frontside', 'backside']) {
        const recto = side === 'frontside'
        const origin = recto ? front : back
        const face = document.createElement('div')
        face.className = 'face ' + side
        if (origin) {
          const copy = origin.cloneNode(true)
          copy.style.transform = 'translateX(' + -(recto ? i : strips - i - 1) * 100 / strips + '%)'
          face.append(copy)
          if (recto !== reverse) scrolled.push(copy)
        }
        bone.append(face)
      }
      animate(bone, frames.map(t => {
        const angle = angles(i, t) - (i ? angles(i - 1, t) : 0)
        return {transform: 'rotateY(' + angle + 'deg)'}
      }))
    }
    // 克隆页须先接入文档才能恢复滚动，正翻保留旧右页，逆翻保留旧左页。
    const offset = reverse ? offsets[0] : offsets.at(-1)
    if (offset) for (const node of scrolled) node.scrollTop = offset
    // 移动的投影只落在纸张上，窄屏翻到书脊外即消失。
    const veil = document.createElement('div')
    veil.className = 'shade'
    fold.append(veil)
    animate(veil, frames.map(t => ({
      transform: 'translateX(' + (-t * (single ? 95 : 100)) + '%)',
      opacity: Math.sin(Math.PI * t) * .62
    })))
    let position = 0, frame
    function seek(value) {
      position = value
      // 圆弧投影到横向距离。窄屏只展示从页边翻到书脊的半圈，反向从书脊展开。
      const angle = single
        ? (reverse ? Math.PI - Math.acos(value) : Math.acos(1 - value))
        : Math.acos(1 - 2 * value)
      const time = options.duration * angle / Math.PI
      for (const track of tracks) track.currentTime = time
    }
    function settle(to, done) {
      const from = position
      const duration = 125 + 225 * Math.abs(to - from)
      const start = performance.now()
      function tick(now) {
        const t = Math.min(1, Math.max(0, (now - start) / duration))
        seek(from + (to - from) * (1 - (1 - t) ** 3))
        if (t < 1) frame = requestAnimationFrame(tick)
        else done()
      }
      frame = requestAnimationFrame(tick)
    }
    function remove() {
      cancelAnimationFrame(frame)
      for (const track of tracks) track.cancel()
      fold.remove()
      spread.classList.remove('manual')
    }
    return {fresh, animation: tracks[0], seek, settle, remove}
  }

  function read({sheet, picture}) {
    const host = document.createElement('div')
    host.id = 'remake-tutorial'
    const root = host.attachShadow({mode:'open'})
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = sheet
    const book = document.createElement('dialog')
    book.lang = 'zh-CN'
    book.dir = 'ltr'
    book.setAttribute('aria-labelledby', 'book-title')
    book.innerHTML = layout()
    root.append(link, book)
    const find = query => book.querySelector(query)
    const control = action => find('[data-action="' + action + '"]')
    const spread = find('.spread')
    const finder = bindLookup(book)
    const narrow = matchMedia('(max-width: 839px)')
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const lifetime = new AbortController()
    const opts = {signal: lifetime.signal}
    const glossary = bindGlossary(book, opts)
    let active = 0, motion, drag
    const first = () => narrow.matches ? active : active - active % 2
    const last = () => first() + (narrow.matches ? 0 : 1)
    const cleanup = (resetNote = true) => {
      if (resetNote) { releasePointer(); glossary.clear() }
      spread.classList.remove('opening')
      motion?.remove()
      motion = null
      spread.querySelector('.staying')?.remove()
    }
    function makePages(start) {
      const pair = [pageAt(start, picture)]
      if (!narrow.matches) pair.push(pageAt(start + 1, picture))
      return pair
    }
    function draw(fresh = makePages(first())) {
      const start = first()
      // 跟手翻页时纸带继续留在树中，让松手后的动画接着当前弧度播放。
      for (const node of spread.querySelectorAll(':scope > .leaf')) node.remove()
      spread.prepend(...fresh)
      control('prev').disabled = start === 0
      control('next').disabled = last() === pages.length - 1
      const range = narrow.matches ? pad(start + 1) : pad(start + 1) + ' — ' + pad(start + 2)
      find('output').innerHTML = '<span>' + volumes[pages[start].volume][0] + '</span>' +
        '<small>' + range + ' / ' + pages.length + '</small>'
    }
    function go(target, focusPage = false, dragged = null) {
      if (target < 0 || target >= pages.length) return
      if (!dragged) cleanup()
      const start = first()
      const old = [...spread.querySelectorAll(':scope > .leaf:not(.staying)')]
      active = target
      if (start === first()) {
        old[target - start].focus({preventScroll:true})
        old[target - start].scrollTop = 0
        return
      }
      const reverse = first() < start
      const single = narrow.matches
      const lost = spread.contains(root.activeElement)
      // 在脱离文档之前记住翻过的那页滚动位置。
      const offsets = old.map(node => node.scrollTop)
      draw(dragged?.fresh)
      if (focusPage || lost || !root.activeElement || root.activeElement.disabled)
        spread.children[target - first()].focus({preventScroll:true})
      if (reduced.matches || !book.animate) return
      const fresh = dragged?.fresh ?? [...spread.children]
      const keep = single ? (reverse ? 0 : -1) : (reverse ? 1 : 0)
      if (keep >= 0) {
        const still = old[keep]
        still.inert = true
        still.classList.add('staying')
        if (keep) still.classList.add('east')
        spread.append(still)
        still.scrollTop = offsets[keep]
      }
      const current = motion = dragged ?? turn(old, fresh, reverse, single, spread, offsets)
      const finish = () => { if (current === motion) cleanup(false) }
      if (dragged) dragged.settle(1, finish)
      else current.animation.onfinish = finish
    }
    const flip = delta => go(delta < 0 ? first() - 1 : last() + 1)
    const close = () => book.close()
    const actions = {
      find: () => { cleanup(); finder.visible() ? finder.hide() : finder.show() },
      back: () => finder.hide(),
      index: () => { finder.hide(false); go(0, true) }, prev: () => flip(-1), next: () => flip(1),
      theme: () => RemakeTheme.toggle(), close
    }
    book.addEventListener('click', e => {
      const button = e.target.closest('button')
      if (!button) return
      if (button.classList.contains('term')) {
        glossary.toggle(button)
      } else if (button.dataset.formulas != null) {
        cleanup()
        finder.show(+button.dataset.formulas)
      } else if (button.dataset.to != null) {
        finder.hide(false)
        go(Number(button.dataset.to), true)
      } else actions[button.dataset.action]()
    })
    book.addEventListener('keydown', e => {
      if (e.altKey || e.metaKey || e.ctrlKey || e.isComposing) return
      if (e.key === 'Escape' && drag) {
        e.preventDefault()
        e.stopPropagation()
        abortDrag()
        return
      }
      if (e.key === 'Escape' && glossary.visible()) {
        e.preventDefault()
        e.stopPropagation()
        glossary.clear()
        return
      }
      if (finder.visible()) {
        e.stopPropagation()
        if (e.key === 'Escape') {
          e.preventDefault()
          finder.hide()
        }
        return
      }
      const keys = {ArrowRight: actions.next, ArrowLeft: actions.prev, Home: actions.index,
        End: () => go(pages.length - 1, true), Escape: close}
      if (!Object.hasOwn(keys, e.key)) return
      e.preventDefault()
      e.stopPropagation()
      keys[e.key]()
    })
    // 拖动预览只盖住被翻走的那一页。松手前保留原节点、滚动位置、焦点和页码。
    function preview(target, reverse) {
      cleanup(false)
      glossary.clear()
      if (reduced.matches || !book.animate) return
      const single = narrow.matches
      const old = [...spread.children]
      const start = single ? target : target - target % 2
      const fresh = makePages(start)
      const under = single ? (reverse ? null : fresh[0]) : fresh[reverse ? 0 : 1]
      if (under) {
        const copy = under.cloneNode(true)
        copy.inert = true
        copy.classList.add('staying')
        if (!single && !reverse) copy.classList.add('east')
        spread.append(copy)
      }
      motion = turn(old, fresh, reverse, single, spread, old.map(node => node.scrollTop), true)
    }
    // 正文与公式均可起拖。词语先接收正常点击，确认横拖后才把指针交给书页。
    function releasePointer() {
      if (!drag) return
      const {id, origin} = drag
      drag = null
      spread.classList.remove('dragging')
      if (spread.hasPointerCapture(id)) spread.releasePointerCapture(id)
      else if (origin.hasPointerCapture(id)) origin.releasePointerCapture(id)
    }
    function abortDrag() {
      const started = drag?.direction
      releasePointer()
      if (started) cleanup()
    }
    book.addEventListener('pointerdown', e => {
      if (drag && drag.id !== e.pointerId) abortDrag()
      const leaf = e.target.closest('.spread > .leaf:not(.staying)')
      if (!leaf || !e.isPrimary || e.button !== 0 || finder.visible()) return
      if (e.pointerType === 'mouse') {
        const button = e.target.closest('button')
        if (button && !button.classList.contains('term')) return
        if (e.clientX >= leaf.getBoundingClientRect().left + leaf.clientWidth) return
        if (button) button.setPointerCapture(e.pointerId)
        else {
          e.preventDefault()
          spread.setPointerCapture(e.pointerId)
        }
      }
      drag = {id:e.pointerId, origin:e.target, x:e.clientX, y:e.clientY, time:e.timeStamp, distance:0, speed:0}
    })
    spread.addEventListener('pointermove', e => {
      const d = drag
      if (!d || d.id !== e.pointerId) return
      const dx = e.clientX - d.x, dy = e.clientY - d.y
      if (!d.direction) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 9) return
        if (Math.abs(dx) < Math.abs(dy) * 1.35) return releasePointer()
        const target = dx < 0 ? last() + 1 : first() - 1
        if (target < 0 || target >= pages.length) return releasePointer()
        const rect = spread.getBoundingClientRect()
        d.direction = Math.sign(dx)
        d.target = target
        d.width = narrow.matches ? rect.width : rect.width / 2
        const reach = dx < 0 ? d.x - rect.left : rect.right - d.x
        // 双页围绕书脊转动，抓在半页处只需走半程。靠近书脊时留出足够的拖动空间。
        d.travel = narrow.matches ? Math.max(d.width * .68, reach) : Math.max(d.width * .8, 2 * (reach - d.width))
        spread.setPointerCapture(d.id)
        spread.classList.add('dragging')
        preview(target, dx > 0)
      }
      const distance = dx * d.direction
      const elapsed = e.timeStamp - d.time
      if (elapsed > 0) d.speed = (distance - d.distance) / elapsed
      d.time = e.timeStamp
      d.distance = distance
      motion?.seek(Math.min(1, Math.max(0, distance / d.travel)))
    })
    spread.addEventListener('pointerup', e => {
      const d = drag
      if (!d || d.id !== e.pointerId) return
      releasePointer()
      if (!d.direction) return
      const distance = (e.clientX - d.x) * d.direction
      const speed = e.timeStamp - d.time < 95 ? d.speed : 0
      const passed = distance >= Math.min(160, d.width * .29)
      const flick = distance >= Math.min(60, d.width * .16) && speed > .5
      if (passed || flick) go(d.target, false, motion)
      else motion?.settle(0, () => cleanup(false))
    })
    for (const type of ['pointercancel', 'lostpointercapture']) {
      spread.addEventListener(type, e => {
        // 触控起点默认捕获在词语或按钮上。换到书页时，旧节点也会冒泡一次失去捕获。
        if (type === 'lostpointercapture' && e.target !== spread) return
        if (drag?.id === e.pointerId) abortDrag()
      })
    }
    window.addEventListener('blur', abortDrag, opts)
    window.addEventListener('resize', abortDrag, opts)
    narrow.addEventListener('change', () => { cleanup(); draw() }, opts)
    reduced.addEventListener('change', cleanup, opts)
    const unsubscribe = RemakeTheme.subscribe(dark => {
      book.dataset.theme = dark ? 'dark' : 'light'
      control('theme').innerHTML = dark ? sun : moon
      control('theme').setAttribute('aria-label', dark ? '切换日读' : '切换夜读')
    })
    book.addEventListener('close', () => {
      cleanup()
      unsubscribe()
      lifetime.abort()
      host.remove()
    }, {once:true})
    draw()
    function open() {
      if (!host.isConnected) return
      spread.classList.add('opening')
      book.showModal()
      control('close').focus({preventScroll:true})
    }
    link.onload = open
    link.onerror = () => {
      for (const img of book.querySelectorAll('img')) img.hidden = true
      open()
    }
    document.body.append(host)
  }

  function mount(options) {
    if (installed) return
    typeset()
    installed = true
    document.addEventListener(event, () => {
      if (!document.getElementById('remake-tutorial')) read(options)
    })
  }
  globalThis.RemakeTutorial = Object.freeze({mount})
})()
