// 凡界四层空间视野（Spatial LOD）、三灯软绿灯与双模型世界书上下文组装器。
// 核心原则：
// 1. 重要度（高/中/低）× 距离/路网跳数 × 境界缩放，动态控制喂给模型的地图信息量；
// 2. 规划（DeepSeek）与正文（Gemini）严格分流：
//    - 规划可见：ID、灵气参数、人口构成简表、门内外地标、核心人物蓝图、商店上限、护山阵/环境伤害条件、秘境全层+BOSS/掉落蓝图、暗面与知情门槛、软绿灯提及索引；
//    - 正文仅见：公开风貌、门外/门内过滤后的地标（聚焦当前具体地标）、秘境仅已抵达层实景、动态未听闻传闻、隐蔽隔离后的周边地标，以及规划显式放行的远方地点公开层。
// 3. 精确统计每层字数与估算 Token，方便直接调参定标。

import { isNodeHidden } from './tools.mjs'
import { compassDirection, distG, formatDistance, getRealmProfile, TIER_RANK } from './graph.mjs'

export function estimateTokens(text = '') {
  if (!text) return 0
  let cjk = 0, other = 0
  for (const ch of text) {
    if (ch.charCodeAt(0) > 127) cjk++
    else other++
  }
  return Math.ceil(cjk * 0.65 + other * 0.28)
}

export function formatStudyHints(studies) {
  if (!studies?.length) return ''
  return '· 仅供规划的可选机缘，抵达不自动触发\n' + studies.map(s =>
    `  - site=${s.site}${s.place ? '，须在「'+s.place+'」' : ''}，${s.rubbing === true ? '可拓印' : '只可观摩'}。${s.note || ''}`
  ).join('\n')
}

function formatLandmarksForContext(lore, { forPlanner = false } = {}) {
  const lms = lore.landmarks || []
  if (!lms.length) return ''
  const lines = []
  const activeName = lore.activeLandmark?.name || ''
  if (lore.activeLandmark) {
    const lm = lore.activeLandmark
    lines.push(`  ★ 当前所处地标【${lm.name}】(${lm.access || '公开'}${lm.qiBonus ? `，灵气+${lm.qiBonus}` : ''})：${lm.desc}`)
  }
  const others = lms.filter(lm => lm.name !== activeName)
  if (others.length) {
    if (forPlanner) {
      lines.push(`  · 可达地标名录（共${lms.length}处${lore.hiddenInsideLandmarkCount ? `，另有${lore.hiddenInsideLandmarkCount}处门内日常地标入内后展开` : ''}）：` +
        others.map(lm => `${lm.name}[${lm.visibility === 'inside' ? '门内' : '门外'}/${lm.access || '公开'}]`).join('、'))
    } else {
      lines.push(`  · 其余可见地标：` +
        others.map(lm => `${lm.name}（${lm.desc.slice(0, 34)}${lm.desc.length > 34 ? '…' : ''}）`).join('；'))
    }
  }
  return lines.join('\n')
}

export function createVisionEngine(graph, loreProvider, tools) {
  function effectiveTier(node, overrides = {}) {
    return overrides.nodes?.[node.id]?.tier || node.tier
  }

  function assembleContext(state = {}) {
    const {
      currentNodeId,
      specificPlace = '',
      realm = '炼气',
      isInside = false,
      secretLayer = 0,
      recentChatText = '',
      dynamicRumors = [],
      activeQuests = [],
      discoveredIds = [],
      citedNodeIds = [],
      travelTargetId = '',
      overrides = {},
      config = {}
    } = state

    const current = graph.nodeById.get(currentNodeId)
    if (!current) throw new Error(`当前节点无效：${currentNodeId}`)

    const profile = getRealmProfile(realm)
    const cfg = {
      l1RadiusG: config.l1RadiusG ?? profile.l1RadiusG,
      l1MaxNodes: config.l1MaxNodes ?? 16,
      l2MaxNodes: config.l2MaxNodes ?? profile.l2MaxNodes,
      l3MaxNeighbors: config.l3MaxNeighbors ?? 4,
      l1IncludeLow: config.l1IncludeLow ?? true,
      l2IncludeMid: config.l2IncludeMid ?? true,
      includeOneHopInL1: config.includeOneHopInL1 ?? true,
      writerL1MaxNodes: config.writerL1MaxNodes ?? 8,
      softGreenLightMax: config.softGreenLightMax ?? 6
    }

    const discoveredSet = new Set(discoveredIds)
    const currentDom = graph.domainById.get(current.domainId)
    const domLore = loreProvider.getDomainLore(current.domainId)
    const currentAreaLores = (current.areas || []).map(aid => loreProvider.getAreaLore(aid)).filter(Boolean)
    const loreOpts = { isInside, specificPlace, secretLayer, dynamicRumors, overrides }
    const currentNodePlanner = loreProvider.getNodeLore(current.id, { ...loreOpts, mode: 'planner' })
    const currentNodeWriter = loreProvider.getNodeLore(current.id, { ...loreOpts, mode: 'writer' })

    // 统计从当前节点 1 跳商路直达的邻点
    const oneHopMap = new Map()
    for (const e of graph.adj.get(current.id) || []) {
      if (!oneHopMap.has(e.to)) oneHopMap.set(e.to, e)
    }

    // —— L1：近邻感知 ——
    const l1All = []
    const l1IdSet = new Set([current.id])
    for (const n of graph.nodes) {
      if (n.id === current.id) continue
      const d = distG(current.coord, n.coord)
      const directEdge = oneHopMap.get(n.id) || null
      const inL1 = d <= cfg.l1RadiusG || (cfg.includeOneHopInL1 && Boolean(directEdge))
      if (!inL1) continue
      const tier = effectiveTier(n, overrides)
      if (!cfg.l1IncludeLow && tier === '低') continue
      const hiddenNow = isNodeHidden(n, overrides, discoveredSet, loreProvider.pack.nodes[n.id])
      l1All.push({
        id: n.id,
        name: overrides.nodes?.[n.id]?.name || n.name,
        domain: n.domain,
        sameDomain: n.domainId === current.domainId,
        type: n.type,
        tier,
        hidden: hiddenNow,
        dir: compassDirection(current.coord, n.coord),
        distG: Math.round(d * 10) / 10,
        distText: formatDistance(d),
        directRoute: directEdge ? `${directEdge.routeName}(${directEdge.modeTag}${directEdge.restricted ? '·受限' : ''})` : '',
        desc: (n.desc || '').slice(0, 56)
      })
    }
    l1All.sort((a, b) => (Boolean(b.directRoute) - Boolean(a.directRoute)) || (TIER_RANK[a.tier] - TIER_RANK[b.tier]) || (a.distG - b.distG))
    const l1Selected = l1All.slice(0, cfg.l1MaxNodes)
    for (const x of l1Selected) l1IdSet.add(x.id)

    // —— L2：本域格局 ——
    const l2All = []
    for (const n of graph.nodesByDomain.get(current.domainId) || []) {
      if (l1IdSet.has(n.id)) continue
      const tier = effectiveTier(n, overrides)
      if (tier === '低') continue
      if (!cfg.l2IncludeMid && tier === '中') continue
      const hiddenNow = isNodeHidden(n, overrides, discoveredSet, loreProvider.pack.nodes[n.id])
      const d = distG(current.coord, n.coord)
      l2All.push({
        id: n.id,
        name: overrides.nodes?.[n.id]?.name || n.name,
        type: n.type,
        tier,
        hidden: hiddenNow,
        dir: compassDirection(current.coord, n.coord),
        distG: Math.round(d * 10) / 10,
        distText: formatDistance(d)
      })
    }
    l2All.sort((a, b) => (TIER_RANK[a.tier] - TIER_RANK[b.tier]) || (a.distG - b.distG))
    const l2Selected = l2All.slice(0, cfg.l2MaxNodes)

    // —— L3：天下大势 ——
    const neighbors = (graph.domainNeighbors.get(current.domainId) || []).slice(0, cfg.l3MaxNeighbors).map(nb => {
      const domNodes = graph.nodesByDomain.get(nb.domain.id) || []
      const landmarks = domNodes.filter(n => n.type === '宗门' || n.type === '城市').slice(0, 3).map(n => n.name)
      return { domainId: nb.domain.id, code: nb.domain.code, name: nb.domain.name, dir: nb.dir, linked: nb.linked, landmarks }
    })
    const seenExit = new Set()
    const exits = []
    for (const lk of graph.crossDomainLinks.get(current.domainId) || []) {
      const key = `${lk.exitNodeId}->${lk.targetDomainId}`
      if (seenExit.has(key)) continue
      seenExit.add(key)
      exits.push(lk)
    }

    // —— 软绿灯预扫描（仅发给 DeepSeek；自动排除已在 L0/L1/本大域/当前圈地里的条目） ——
    const softExclude = new Set([current.id, current.domainId, ...(current.areas || []), ...l1IdSet])
    const softGreenHits = loreProvider.scanSoftGreenLight
      ? loreProvider.scanSoftGreenLight(recentChatText, {
          excludeIds: softExclude,
          discoveredIds: discoveredSet,
          overrides,
          limit: cfg.softGreenLightMax
        })
      : []

    // —— 活跃远方任务挂载 ——
    const questBriefs = []
    for (const q of activeQuests) {
      if (!q?.targetNodeId || !graph.nodeById.has(q.targetNodeId)) continue
      const tr = tools.queryTravel({ fromNodeId: current.id, toNodeId: q.targetNodeId, realm })
      if (!tr.ok) continue
      questBriefs.push({
        title: q.title || '未命名任务',
        note: q.note || '',
        targetId: tr.to.id,
        targetName: tr.to.name,
        targetDomain: tr.to.domain,
        direction: tr.straight.direction,
        distanceText: tr.straight.distanceText,
        domains: tr.straight.domains.map(d => d.name),
        hazards: tr.straight.hazards.map(h => h.name),
        commercialPreview: tr.commercial.reachable
          ? tr.commercial.legs.map(l => `${l.fromName}→${l.toName}(${l.modeTag})`).slice(0, 4).join(' / ') + (tr.commercial.legs.length > 4 ? ' …' : '')
          : '无直达商路（须越野/自备舟楫或御空）'
      })
    }

    const travelPlan = travelTargetId && travelTargetId !== current.id && graph.nodeById.has(travelTargetId)
      ? tools.queryTravel({ fromNodeId: current.id, toNodeId: travelTargetId, realm })
      : null

    // =========================================================================
    // 组装 A：喂给 DeepSeek · 规划的完整空间与世界书上下文
    // =========================================================================
    const pSections = {}
    const pLmText = formatLandmarksForContext(currentNodePlanner, { forPlanner: true })
    const l0PlannerLines = [
      `## [L0 · 身处之地] ${currentDom.code}·${currentDom.name}｜${currentNodePlanner.name}（${current.id}，${currentNodePlanner.template}/${currentNodePlanner.tier}${currentNodePlanner.isPlaceholder ? '·占位' : '·正式世界书'}）`,
      specificPlace ? `· 具体位置：${specificPlace}（当前视角：${isInside ? '门内' : '门外'}）` : `· 当前视角：${isInside ? '门内' : '门外'}`,
      // 地点背景有长度限制。先列可供查找的身份和 ID，详情由人物工具读档，避免把初值当成现状。
      currentNodePlanner.roster?.length
        ? '· 本地候选人物（仅供查找，提及不登场）：' + currentNodePlanner.roster.map(r =>
            `${r.role}·${r.name} [${r.npcId || r.mode}]${r.loreRef ? ' ' + r.loreRef : ''}`
          ).join('、')
        : '',
      formatStudyHints(currentNodePlanner.studies),
      `· 灵气环境：倍率 ${currentNodePlanner.qi?.level ?? 1.0}x｜主五行:${currentNodePlanner.qi?.element || '均衡'}（来源:${currentNodePlanner.qiSource}）`,
      currentNodePlanner.demographicsLine ? `· 人口构成（生成角色 & 规划共用，来源:${currentNodePlanner.demoSource}）：${currentNodePlanner.demographicsLine}` : '',
      `· 地点简介：${currentNodePlanner.brief}`,
      `· 本域总纲：${domLore.overview}${domLore.factions ? ' ' + domLore.factions : ''}`,
      domLore.rules ? `· 本域行律：${domLore.rules}` : '',
      currentAreaLores.length ? `· 所属圈地环境：${currentAreaLores.map(a => `【${a.name}】${a.summary}`).join('；')}` : '',
      currentNodePlanner.overview ? `· 场景风貌：${currentNodePlanner.overview}` : '',
      pLmText ? `· 内部地标：\n${pLmText}` : '',
      currentNodePlanner.dangerHint ? `· 外部公开难度提示：${currentNodePlanner.dangerHint}` : '',
      currentNodePlanner.rules ? `· 当地规矩：${currentNodePlanner.rules}` : '',
      currentNodePlanner.shopCap ? `· 坊市货品上限（generate_equipment/consumable）：maxL=${currentNodePlanner.shopCap.maxL}，maxQ=${currentNodePlanner.shopCap.maxQ}，物价×${currentNodePlanner.shopCap.priceRate}` : '',
      (currentNodePlanner.combatEnv?.arrays?.length || currentNodePlanner.combatEnv?.hazards?.length)
        ? `· 固定战斗环境（按 mode 决定是否带入战斗，亦可临场自创）：\n` +
          [
            ...(currentNodePlanner.combatEnv.arrays || []).map(a => `  - [阵法/${a.mode}] ${a.name}(L${a.tierL})：${a.when ? `触发条件「${a.when}」；` : ''}${a.note || ''}`),
            ...(currentNodePlanner.combatEnv.hazards || []).map(h => `  - [环境伤害/${h.mode}] ${h.name}：${h.when ? `触发条件「${h.when}」；` : ''}${h.spec ? JSON.stringify(h.spec) : ''}`)
          ].join('\n')
        : '',
      currentNodePlanner.gmLayers?.length
        ? `· [仅规划可见·秘境多层跃迁]（当前玩家在第 ${currentNodePlanner.secretRealm.currentLayer}/${currentNodePlanner.gmLayers.length} 层）：\n` +
          currentNodePlanner.gmLayers.map(l => {
            const flag = l.layer === currentNodePlanner.secretRealm.currentLayer ? '◀当前' : (l.layer < currentNodePlanner.secretRealm.currentLayer ? '✓已过' : '🔒未至')
            const extras = []
            if (l.combatEnv?.hazards?.length) extras.push(`环境伤害:${l.combatEnv.hazards.map(h => `${h.name}(${h.mode})`).join('/')}`)
            if (l.combatEnv?.arrays?.length) extras.push(`阵法:${l.combatEnv.arrays.map(a => `${a.name}(${a.mode})`).join('/')}`)
            if (l.boss) extras.push(`BOSS:${l.boss.args?.姓名 || l.boss.name}(L${l.boss.args?.L})`)
            if (l.specialLoot?.length) extras.push(`特殊掉落:${l.specialLoot.map(s => `${s.args?.名称 || s.name}(L${s.args?.L}/Q${s.args?.Q})`).join('/')}`)
            return `  - 第${l.layer}层·${l.name} [L${(l.difficultyL || []).join('~')}] ${flag}：${l.scene}${l.transition ? `｜切层:${l.transition}` : ''}${extras.length ? `｜${extras.join('；')}` : ''}`
          }).join('\n')
        : '',
      (currentNodePlanner.ecology?.produce?.length || currentNodePlanner.ecology?.wildBeasts?.length)
        ? `· 当地常规野外生态（常驻产出与常见妖兽）：` +
          [
            currentNodePlanner.ecology.produce?.length ? `物产[${currentNodePlanner.ecology.produce.slice(0, 4).map(p => `${p.name}(L${(p.L || []).join('~')}/Q${(p.Q || []).join('~')})`).join('、')}]` : '',
            currentNodePlanner.ecology.wildBeasts?.length ? `妖兽[${currentNodePlanner.ecology.wildBeasts.slice(0, 4).map(b => `${b.物种}(${b.原型},L${(b.L || []).join('~')})`).join('、')}]` : ''
          ].filter(Boolean).join('｜')
        : '',
      currentNodePlanner.statusNote ? `· [分支动态变化]：${currentNodePlanner.statusNote}` : '',
      currentNodePlanner.rumors?.length ? `· 当前传闻（${currentNodePlanner.rumorSource === 'dynamic' ? '存档动态池' : '静态底色'}）：${currentNodePlanner.rumors.join('；')}` : '',
      currentNodePlanner.tension?.length ? `· 世界推进矛盾种子：${currentNodePlanner.tension.slice(0, 5).join('、')}` : '',
      currentNodePlanner.secrets?.length
        ? `· [仅规划可见暗面]：\n` + currentNodePlanner.secrets.map(s => `  - [知情门槛:${s.scope || '未标'}] ${s.text}`).join('\n')
        : '',
      (currentNodePlanner.availableNpcs?.length || currentNodePlanner.availableItems?.length || currentNodePlanner.availableEquipment?.length)
        ? `· 候选资源 ID：人物[${(currentNodePlanner.availableNpcs || []).join(', ')}]｜物品[${(currentNodePlanner.availableItems || []).join(', ')}]｜装备[${(currentNodePlanner.availableEquipment || []).join(', ')}]`
        : ''
    ].filter(Boolean)
    pSections.L0 = l0PlannerLines.join('\n')

    const l1PlannerLines = [
      `## [L1 · 近邻视野] 半径 ${formatDistance(cfg.l1RadiusG)}（${cfg.l1RadiusG}G，${profile.id}）及直达邻点（共 ${l1Selected.length}/${l1All.length} 处）`
    ]
    for (const x of l1Selected) {
      const tag = x.hidden ? '[隐蔽·未探]' : ''
      const via = x.directRoute ? `｜直连:${x.directRoute}` : ''
      l1PlannerLines.push(`- ${x.id} ${x.name}${tag}（${x.type}/${x.tier}）｜${x.dir}${x.distText}${via}：${x.desc}`)
    }
    pSections.L1 = l1PlannerLines.join('\n')

    const l2PlannerLines = [
      `## [L2 · 本域格局] ${currentDom.name}域内其余要地（中/高重要度，共 ${l2Selected.length}/${l2All.length} 处）`
    ]
    if (l2Selected.length) {
      l2PlannerLines.push(l2Selected.map(x => `${x.id} ${x.name}${x.hidden ? '[隐蔽]' : ''}(${x.type}/${x.tier},${x.dir}${x.distText})`).join('；'))
    } else {
      l2PlannerLines.push('（域内所有要地已完整收入 L1 视野）')
    }
    pSections.L2 = l2PlannerLines.join('\n')

    const l3PlannerLines = [
      `## [L3 · 天下大势与出域口]`,
      `· 邻接大地域：${neighbors.map(nb => `${nb.dir}→${nb.code}·${nb.name}${nb.linked ? '(通商直连)' : ''}[${nb.landmarks.join('/') || '散落据点'}]`).join('；')}`,
      exits.length
        ? `· 本域跨州出入口：${exits.slice(0, 6).map(e => `${e.exitNodeName}(${e.exitNodeId})─[${e.routeName}/${e.modeTag}${e.restricted ? '·封航' : ''}]→${e.targetDomainName}·${e.targetNodeName}`).join('；')}`
        : `· 本域跨州出入口：无固定跨州商道，出域须自备舟楫或御空`
    ]
    pSections.L3 = l3PlannerLines.join('\n')

    const greenLines = []
    if (softGreenHits.length) {
      greenLines.push(`## [软绿灯 · 对话提及远方索引]（仅喂规划；详查选地点回查组，由大纲明确放行给正文）`)
      for (const h of softGreenHits) {
        const flags = [h.hasRoster ? '含人物表' : '', h.hasLayers ? '含秘境分层' : '', h.hasSecrets ? '含暗面' : ''].filter(Boolean).join('/')
        greenLines.push(`- ${h.id} ${h.name}（${h.kind}${h.domain ? '·' + h.domain : ''}｜命中词「${h.matchedKey}」${flags ? '｜' + flags : ''}）：${h.brief}`)
      }
    }
    pSections.GREEN = greenLines.join('\n')

    const questLines = []
    if (questBriefs.length) {
      questLines.push(`## [活跃远方任务空间锚点]（详细路线选地点回查组）`)
      for (const qb of questBriefs) {
        questLines.push(`- 《${qb.title}》目标：${qb.targetDomain}·${qb.targetName}(${qb.targetId})｜${qb.direction}${qb.distanceText}｜飞越:${qb.domains.join('→')}${qb.hazards.length ? `｜⚠️险地:${qb.hazards.join('/')}` : ''}｜商路:${qb.commercialPreview}`)
      }
    }
    if (travelPlan?.ok) {
      questLines.push(`## [本轮行程单]\n${travelPlan.summaryText}`)
    }
    pSections.QUEST = questLines.join('\n')

    const plannerPrompt = [pSections.L0, pSections.L1, pSections.L2, pSections.L3, pSections.GREEN, pSections.QUEST].filter(Boolean).join('\n\n')

    // =========================================================================
    // 组装 B：喂给 Gemini · 正文的可描写空间上下文（零暗面、零未抵达秘境层、零软绿灯越权）
    // =========================================================================
    const wSections = {}
    const wLmText = formatLandmarksForContext(currentNodeWriter, { forPlanner: false })
    const l0WriterLines = [
      `【当前场景】${currentDom.name} · ${currentNodeWriter.name}${specificPlace ? `（${specificPlace}）` : ''}`,
      `· 大域风土：${domLore.overview}`,
      currentAreaLores.length ? `· 周边地貌：${currentAreaLores.map(a => `${a.name}（${a.summary}）`).join('；')}` : '',
      `· 此地实景：${currentNodeWriter.brief}`,
      currentNodeWriter.overview ? `· 氛围细节：${currentNodeWriter.overview}` : '',
      wLmText ? `· 场所与地标：\n${wLmText}` : '',
      currentNodeWriter.dangerHint ? `· 凶险传闻（外围所知）：${currentNodeWriter.dangerHint}` : '',
      currentNodeWriter.secretRealm?.currentLayerScene
        ? `· 【当前置身秘境 · 第${currentNodeWriter.secretRealm.currentLayerScene.layer}层·${currentNodeWriter.secretRealm.currentLayerScene.name}】：${currentNodeWriter.secretRealm.currentLayerScene.scene}`
        : '',
      currentNodeWriter.rules ? `· 当地常识：${currentNodeWriter.rules}` : '',
      currentNodeWriter.publicRoster?.length ? `· 已知坐镇人物：${currentNodeWriter.publicRoster.join('；')}` : '',
      currentNodeWriter.statusNote ? `· 近期变故：${currentNodeWriter.statusNote}` : '',
      currentNodeWriter.rumors?.length ? `· 可闻传闻：${currentNodeWriter.rumors.join('；')}` : ''
    ].filter(Boolean)
    wSections.L0 = l0WriterLines.join('\n')

    const visibleL1 = l1Selected.filter(x => !x.hidden).slice(0, cfg.writerL1MaxNodes)
    const l1WriterLines = [
      `【周边可知地标】（严禁凭空杜撰此范围之外的临近城镇）`,
      visibleL1.map(x => `${x.dir}${x.distText}为「${x.name}」（${x.type}${x.directRoute ? `，经${x.directRoute}` : ''}）`).join('；') || '四周旷野苍茫，近处无人烟。'
    ]
    wSections.L1 = l1WriterLines.join('\n')

    const extraWriterLines = []
    if (travelPlan?.ok) {
      extraWriterLines.push(`【本轮既定行程】（按以下真实地名与沿途地貌行文，不得编造途经城镇）\n${travelPlan.summaryText}`)
    }
    const citedSet = new Set(citedNodeIds.filter(id => id !== current.id && graph.nodeById.has(id)))
    if (travelTargetId && travelTargetId !== current.id && graph.nodeById.has(travelTargetId)) citedSet.add(travelTargetId)
    for (const cid of citedSet) {
      const n = graph.nodeById.get(cid)
      if (isNodeHidden(n, overrides, discoveredSet, loreProvider.pack.nodes[n.id])) continue
      const wl = loreProvider.getNodeLore(cid, { mode: 'writer', isInside: false, overrides })
      extraWriterLines.push(`【本轮规划放行 · ${n.domain}·${wl.name}】${wl.brief}${wl.overview ? ' ' + wl.overview : ''}${wl.dangerHint ? '（外围凶险：' + wl.dangerHint + '）' : ''}`)
    }
    wSections.EXTRA = extraWriterLines.join('\n\n')

    const writerPrompt = [wSections.L0, wSections.L1, wSections.EXTRA].filter(Boolean).join('\n\n')

    return {
      meta: {
        currentNodeId: current.id,
        currentNodeName: current.name,
        isCustomLore: !currentNodePlanner.isPlaceholder,
        domainId: currentDom.id,
        domainName: `${currentDom.code} · ${currentDom.name}`,
        realm: profile.id,
        isInside,
        secretLayer: currentNodePlanner.secretRealm?.currentLayer || 0,
        qi: currentNodePlanner.qi,
        l1RadiusG: cfg.l1RadiusG,
        l1RadiusText: formatDistance(cfg.l1RadiusG),
        hiddenFilteredForWriter: l1Selected.filter(x => x.hidden).length,
        softGreenHitCount: softGreenHits.length
      },
      layers: {
        l1: l1Selected,
        l2: l2Selected,
        l3: { neighbors, exits },
        softGreen: softGreenHits,
        quests: questBriefs,
        travelPlan
      },
      planner: {
        text: plannerPrompt,
        sections: pSections,
        chars: plannerPrompt.length,
        tokens: estimateTokens(plannerPrompt),
        byLayerTokens: {
          L0: estimateTokens(pSections.L0),
          L1: estimateTokens(pSections.L1),
          L2: estimateTokens(pSections.L2),
          L3: estimateTokens(pSections.L3),
          GREEN: estimateTokens(pSections.GREEN),
          QUEST: estimateTokens(pSections.QUEST)
        }
      },
      writer: {
        text: writerPrompt,
        sections: wSections,
        chars: writerPrompt.length,
        tokens: estimateTokens(writerPrompt),
        byLayerTokens: {
          L0: estimateTokens(wSections.L0),
          L1: estimateTokens(wSections.L1),
          EXTRA: estimateTokens(wSections.EXTRA)
        }
      }
    }
  }

  return { assembleContext }
}
