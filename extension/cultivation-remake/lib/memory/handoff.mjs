// plan_handoff 校验器与「本轮创作简报」编译器（DeepSeek → 扩展安检 → Gemini 正文）
// 核心职责：
// 1. 定义 submit_plan_handoff 工具协议（强约束 8 字段结构 + 纯场记防文风污染要求）；
// 2. 扩展硬安检：校验 refs ID 合法性、按 MVU 好感/道侣门控拦截未解锁人设、按 knownBy 拦截越权记忆、检测 DS 是否偷写了完整台词或套话修辞；
// 3. 本地毫秒级展开：把 ID 替换为真实公开地点卡 + MVU 可感知底座 + 点菜 MVU 物件 + 已解锁人物卡 + 创作抓手，输出零 JSON、零内部 ID 的中文【本轮创作简报】。

import { estimateTokens } from './memory.mjs'
import { milestonesFor, milestoneText } from './milestones.mjs'

export const SUBMIT_HANDOFF_TOOL = {
  type: 'function',
  function: {
    name: 'submit_plan_handoff',
    description: '规划与查证全部完成后，提交本轮结构化交接单给扩展校验并编译给 Gemini 正文模型。所有叙述字段必须使用「电影场记/新闻电报体」：只写客观动作、事实、态度意图，严禁替角色写完整对话引号台词或文学比喻修辞。',
    parameters: {
      type: 'object',
      properties: {
        scene: {
          type: 'object',
          properties: {
            nodeId: { type: 'string' },
            specificPlace: { type: 'string' },
            timeAnchor: { type: 'string' },
            timeAdvance: { type: 'string' },
            presentNpcIds: { type: 'array', items: { type: 'string' } }
          },
          required: ['nodeId', 'specificPlace', 'timeAnchor', 'timeAdvance', 'presentNpcIds'],
          additionalProperties: false
        },
        refs: {
          type: 'object',
          properties: {
            locations: { type: 'array', items: { type: 'string' }, description: '本轮需要展示公开环境资料的节点 ID 白名单' },
            characters: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  fields: { type: 'array', items: { type: 'string', enum: ['appearance', 'clothing', 'manner', 'deep', 'confession', 'companion'] } }
                },
                required: ['id', 'fields'],
                additionalProperties: false
              }
            },
            events: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  mode: { type: 'string', enum: ['summary', 'quote'] },
                  quote: { type: 'string', description: '仅当必须一字不差复述原话/暗语时填原文，否则省略' },
                  audience: { type: 'array', items: { type: 'string' }, description: '谁在本轮内心或对话中接触此记忆，如 ["player"] 或 ["player","npc_fj_04_002"]' }
                },
                required: ['id', 'mode', 'audience'],
                additionalProperties: false
              }
            },
            mvu: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  owner: { type: 'string', description: '归属者姓名（必填！如 "沈青舟"、"韩映雪"、"厉无常"）' },
                  key: { type: 'string', description: '该归属者本轮实际掏出、穿戴凸显或施展的装备/物品/功法名称' }
                },
                required: ['owner', 'key'],
                additionalProperties: false
              },
              description: '本轮实际用到的物品、装备或功法清单，必须逐条标明 owner 归属，绝不混写；一般每方仅列本轮实际出手/触碰的 1~3 项'
            }
          },
          required: ['locations', 'characters', 'events', 'mvu'],
          additionalProperties: false
        },
        beats: {
          type: 'array',
          minItems: 1,
          maxItems: 4,
          items: {
            type: 'object',
            properties: {
              order: { type: 'integer' },
              summary: { type: 'string', description: '纯场记体：只写谁做了什么动作、表达了什么意图与态度；严禁写完整引号台词和修辞比喻' },
              panelId: { type: ['string', 'null'], description: '若有程序判定面板则填编号如 "1"，否则填 null' },
              newFacts: { type: 'array', items: { type: 'string' } },
              observableBy: { type: 'array', items: { type: 'string' } }
            },
            required: ['order', 'summary', 'panelId', 'newFacts', 'observableBy'],
            additionalProperties: false
          }
        },
        factsLocked: {
          type: 'array',
          items: { type: 'string' },
          description: '仅写本轮不可违背的机械/状态硬结果（如判定成败、灵石/灵气消耗、物品归属、未说出口的心思），限 1~3 条短句，不要与 visibilityGuards 重复'
        },
        visibilityGuards: {
          type: 'array',
          items: { type: 'string' },
          description: '显式防全知禁区（哪位在场角色不知晓什么，严禁写进其台词、眼神或心理）'
        },
        writingFuel: {
          type: 'object',
          properties: {
            sensory: { type: 'array', items: { type: 'string' }, description: '2~4 条真实可落笔的环境感官物象（纯白描短语）' },
            subtextCues: { type: 'array', items: { type: 'string' }, description: '2~3 条外在微动作/神态停顿提示（可将暗面转译为不泄密的外在肢体反应）' },
            pacing: { type: 'string', description: '本轮情绪梯度与详略节奏指示（如：叙旧偏缓 → 试探转冷 → 追问收紧）' },
            doNotInvent: { type: 'array', items: { type: 'string' }, description: '2~3 条禁自创红线（如不新增路人、不自创旧往事）' }
          },
          required: ['sensory', 'subtextCues', 'pacing', 'doNotInvent'],
          additionalProperties: false
        },
        profilesToGenerate: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              fields: { type: 'array', items: { type: 'string' } }
            },
            required: ['id', 'fields'],
            additionalProperties: false
          }
        },
        stopAt: { type: 'string', description: '精确停笔瞬间，将下一步选择权交回玩家' }
      },
      required: ['scene', 'refs', 'beats', 'factsLocked', 'visibilityGuards', 'writingFuel', 'profilesToGenerate', 'stopAt'],
      additionalProperties: false
    }
  }
}

// ---------------------------------------------------------------------
// 扩展安检 + 编译器：校验 handoff、执行权限过滤、生成零 JSON 中文【本轮创作简报】
// ---------------------------------------------------------------------
export function compileGeminiBrief(handoff, {
  world,
  mem,
  mvuState,
  characterLoresById = {},
  milestonePeopleById = {},
  panelsById = {},
  allowNsfw = false
}) {
  const securityLog = []
  const styleWarnings = []

  // 1. 轻检 DS 是否偷写了完整台词或油腻修辞（文风污染巡检）
  const fullQuoteRe = /[“「『][^”」』]{8,}[”」』]/g
  const purpleProseRe = /(如寒潭|如利剑|勾起一丝|若有若无|冷笑一声|缓缓说道|淡淡地道|眼中闪过一丝)/g
  for (const b of handoff.beats || []) {
    const qHits = b.summary.match(fullQuoteRe)
    if (qHits) styleWarnings.push(`节拍${b.order}含较长引号台词(${qHits.join('、')})，建议仅写说话意图`)
    const pHits = b.summary.match(purpleProseRe)
    if (pHits) styleWarnings.push(`节拍${b.order}含修辞腔(${pHits.join('、')})`)
  }
  for (const c of handoff.writingFuel?.subtextCues || []) {
    const pHits = c.match(purpleProseRe)
    if (pHits) styleWarnings.push(`微动作提示含修辞腔(${pHits.join('、')})`)
  }

  // 2. 自动构建「MVU 可感知状态底座」（不暴露裸公式与敌方隐匿底牌）
  const p = mvuState.player
  const baseLines = [
    `- 时间与地点：${handoff.scene.timeAnchor}（本轮流逝：${handoff.scene.timeAdvance}）｜${world.graph.nodeById.get(handoff.scene.nodeId)?.name || handoff.scene.nodeId} · ${handoff.scene.specificPlace}`,
    `- 主角可感知状态：${p.姓名}（${p.境界}），当前着装：${p.着装}；配装武器：${p.武器外观}；气色状态：${p.气色}；灵石余量：${p.灵石量级}。`
  ]

  // 3. 按 refs.locations 展开地点公开资料（绝不带 gm.secrets）
  const locPublicLines = []
  for (const locId of handoff.refs?.locations || []) {
    const node = world.lore.pack.nodes[locId]
    if (!node) { securityLog.push(`忽略未知地点ID: ${locId}`); continue }
    locPublicLines.push(`- ${node.name}（公开表象）：${node.public?.overview || ''}`)
    const lm = (node.public?.landmarks || []).find(l => l.name === handoff.scene.specificPlace || (handoff.scene.specificPlace || '').includes(l.name))
    if (lm) locPublicLines.push(`- 当前地标【${lm.name}】：${lm.desc}`)
  }

  // 4. 按 refs.characters 展开在场人物资料 + 强制校验好感/道侣门控（兼容 v1.0 与 v2.0 人物世界书！）
  const charLines = []
  for (const ref of handoff.refs?.characters || []) {
    const cLore = characterLoresById[ref.id]
    const cMvu = mvuState.npcs?.[ref.id]
    if (!cLore || !cMvu) { securityLog.push(`忽略未知人物ID: ${ref.id}`); continue }
    const aff = cMvu.好感度 ?? 0
    const isDaoLv = Boolean(cMvu.道侣)
    const allowed = new Set(['appearance', 'clothing', 'manner'])
    const deepGate = cLore.layers.deep?.gate?.minAffinity ?? 25
    if (cLore.layers.deep && aff >= deepGate) allowed.add('deep')

    // v2.0 close 层（区分 romance 与 bond）与 v1.0 intimate 层统一门控
    const closeLayer = cLore.layers.close
    const turnMin = closeLayer?.turning?.gate?.minAffinity ?? cLore.layers.intimate?.confession?.gate?.minAffinity ?? 65
    const deepGateObj = closeLayer?.deepened?.gate
    const canTurn = closeLayer
      ? (closeLayer.type === 'bond' ? aff >= turnMin : (aff >= turnMin && !isDaoLv))
      : Boolean(cLore.layers.intimate?.confession && aff >= turnMin && !isDaoLv)
    const canDeepen = closeLayer
      ? (deepGateObj?.daoLv ? isDaoLv : aff >= (deepGateObj?.minAffinity ?? 85))
      : Boolean(cLore.layers.intimate?.companion && isDaoLv)

    if (canTurn) allowed.add('confession')
    if (canDeepen) allowed.add('companion')
    const canNsfw = Boolean(allowNsfw && handoff.scene?.nsfwActive && cLore.layers?.nsfw?.gate?.nsfwOnly === true)
    if (canNsfw) allowed.add('nsfw')

    const header = `- ${cLore.name}（${cMvu.可见境界} · ${cLore.layers.public.identity}｜与主角关系：${cMvu.关系}｜实时着装：${cMvu.着装}｜气色：${cMvu.气色}）`
    const sub = []
    for (const f of ref.fields || []) {
      if (!allowed.has(f)) {
        const reason = f === 'nsfw'
          ? `当前非 NSFW 激活态(allowNsfw=${Boolean(allowNsfw)}, scene.nsfwActive=${Boolean(handoff.scene?.nsfwActive)})或角色无门控 nsfw 层，零注入`
          : `当前好感=${aff}, 道侣=${isDaoLv} 未达门控`
        securityLog.push(`🛡️ 拦截越权人物切面：${cLore.name}.${f}（${reason}）`)
        continue
      }
      if (f === 'appearance') {
        sub.push(`  · 外貌基线：${cLore.layers.public.appearance}`)
        if (cLore.marital && cLore.marital.status && cLore.marital.status !== '未婚') {
          const sp = cLore.marital.spouse ? `（配偶：${cLore.marital.spouse}${cLore.marital.note ? `；${cLore.marital.note}` : ''}）` : ''
          sub.push(`  · 婚配状况：${cLore.marital.status}${sp}`)
        }
        if (cLore.layers.public.appearanceDetails) {
          sub.push(`  · 外观魅力细节：${cLore.layers.public.appearanceDetails}`)
        }
        if (cLore.layers.public.stylePreference) {
          sub.push(`  · 穿衣偏好与随身信物：${cLore.layers.public.stylePreference}`)
        }
      }
      if (f === 'manner') {
        sub.push(`  · 言行习惯：${cLore.layers.public.manner}`)
        const v = cLore.layers.public.voice
        if (v) {
          const samples = Array.isArray(v.samples) && v.samples.length ? `｜原声例句：${v.samples.map(s => `「${s}」`).join(' / ')}` : ''
          const avoid = v.avoid ? `｜避忌：${v.avoid}` : ''
          sub.push(`  · 声口定调：${v.style || ''}${samples}${avoid}`)
        }
      }
      if (f === 'deep' && cLore.layers.deep) {
        sub.push(`  · 性格底色：${cLore.layers.deep.core}`)
        for (const a of cLore.layers.deep.anchors || []) {
          sub.push(`  · [行为锚点] ${a}`)
        }
        for (const t of cLore.layers.deep.traits || []) {
          sub.push(`  · [${t.tag}] ${(t.anchors || [])[0] || ''}`)
        }
        if (cLore.layers.deep.taboos) sub.push(`  · 逆鳞避忌：${cLore.layers.deep.taboos}`)
      }
      if (f === 'confession') {
        if (closeLayer?.turning) {
          const label = closeLayer.type === 'bond' ? '托付转向' : '动心转向'
          sub.push(`  · [${label}] ${closeLayer.turning.rule}`)
          if (closeLayer.turning.motifs?.length) sub.push(`  · [可选氛围意象] ${closeLayer.turning.motifs.join('；')}`)
        } else if (cLore.layers.intimate?.confession) {
          sub.push(`  · [表白窗口] ${cLore.layers.intimate.confession.text}`)
        }
      }
      if (f === 'companion') {
        if (closeLayer?.deepened) {
          const label = closeLayer.type === 'bond' ? '生死同道相处' : '道侣日常变化'
          sub.push(`  · [${label}] ${(closeLayer.deepened.dynamics || []).join(' ')}`)
        } else if (cLore.layers.intimate?.companion) {
          sub.push(`  · [道侣相处] ${(cLore.layers.intimate.companion.scenes || []).join(' ')}`)
        }
      }
      if (f === 'nsfw' && cLore.layers.nsfw) {
        const ns = cLore.layers.nsfw
        const purityKey = cLore.gender === '男' ? '元阳' : '元阴'
        const rawPurity = cMvu[purityKey] !== undefined
          ? cMvu[purityKey]
          : (cLore.initialPurity !== undefined ? cLore.initialPurity : undefined)
        const purity = rawPurity === undefined ? undefined : Boolean(rawPurity)
        const purityTag = purity === undefined ? '' : `｜当前${purityKey}状态：${purity ? '未泄' : '已失'}`
        sub.push(`  · [亲密体态档案（仅限本轮 NSFW 场景）· ${ns.elementBasis || ''}${purityTag}]`)
        if (ns.oral) sub.push(`    - 口腔唇舌：${ns.oral}`)
        if (ns.breasts) sub.push(`    - 胸乳形态：${ns.breasts}`)
        if (ns.vaginal) sub.push(`    - 密处甬道：${ns.vaginal}`)
        if (ns.anal) sub.push(`    - 后庭特征：${ns.anal}`)
        if (ns.responseStyle) sub.push(`    - 亲密反应节奏：${ns.responseStyle}`)
        if (ns.virginityNote) {
          if (typeof ns.virginityNote === 'object') {
            if (purity === true && ns.virginityNote.intact) {
              sub.push(`    - ${purityKey}未泄反应：${ns.virginityNote.intact}`)
            } else if (purity === false && ns.virginityNote.lost) {
              sub.push(`    - ${purityKey}已失/熟稔反应：${ns.virginityNote.lost}`)
            } else if (purity === undefined) {
              if (ns.virginityNote.intact) sub.push(`    - 若${purityKey}未泄：${ns.virginityNote.intact}`)
              if (ns.virginityNote.lost) sub.push(`    - 若${purityKey}已失：${ns.virginityNote.lost}`)
            }
          } else {
            sub.push(`    - ${purityKey}状态差异：${ns.virginityNote}`)
          }
        }
      }
    }
    charLines.push([header, ...sub].join('\n'))
  }

  // 5. 按 refs.mvu 点菜展开本轮互动到的物品/功法——强制按「归属者」分组，并校验敌方未显露底牌不得泄密！
  const mvuByOwner = new Map()
  for (const entry of handoff.refs?.mvu || []) {
    const owner = typeof entry === 'string' ? '未指定' : entry.owner
    const key = typeof entry === 'string' ? entry : entry.key
    const ownerCatalog = mvuState.catalogByOwner?.[owner] || {}
    const item = ownerCatalog[key]
    if (!item) {
      securityLog.push(`忽略未命中的 MVU 点菜项: ${owner}.${key}`)
      continue
    }
    if (item.hiddenUntilRevealed && !item.revealed) {
      securityLog.push(`🛡️ 拦截敌方未显露底牌：${owner} 的【${item.名称}】本场尚未出手，禁止泄露给 Gemini`)
      continue
    }
    if (!mvuByOwner.has(owner)) mvuByOwner.set(owner, [])
    mvuByOwner.get(owner).push(`  · 【${item.名称}】（${item.类别}·${item.品阶}）：${item.外观与表现}`)
  }
  const mvuRefLines = []
  for (const [owner, lines] of mvuByOwner.entries()) {
    mvuRefLines.push(`- 归属【${owner}】：`)
    mvuRefLines.push(...lines)
  }

  // 6. 按 refs.events 展开准许带出的记忆 + 强制校验 knownBy 与 audience 一致性！
  const memLines = []
  const present=new Set((handoff.refs?.characters || []).map(r=>r.id).filter(id=>characterLoresById[id] && mvuState.npcs?.[id]))
  for (const evRef of handoff.refs?.events || []) {
    const ev = mem.eventById.get(evRef.id)
    if (!ev) { securityLog.push(`忽略未知事件ID: ${evRef.id}`); continue }
    if (ev.status==='corrected' || ev.floor>mem.archive?.currentFloor) continue
    const known=new Set(Array.isArray(ev.knownBy)?ev.knownBy:[])
    const requested=new Set(Array.isArray(evRef.audience)?evRef.audience:[])
    const cut=evRef.cutawayNpcId
    // 默认主角视角。短暂切镜仅放行指定出场者本人的记忆，绝不顺带授权主角。
    const allowed=[...requested].filter(id=>known.has(id) && (cut
      ? id===cut && present.has(id)
      : known.has('player') && (id==='player' || present.has(id))))
    if (allowed.length!==requested.size) securityLog.push('拦截越权记忆放行 '+ev.id+'（检查出场与 knownBy）')
    if (!allowed.length) continue
    const names=allowed.map(id=>id==='player'?'主角':characterLoresById[id].name).join('、')
    const scope=cut?'仅限切镜中的'+names+'，不可转为主角认知':'仅限'+names+'调用'
    // 原句只从事件的核验记录取。未保存、错引或拼接时退回摘要。
    const quote=evRef.mode==='quote' && ev.quote && (!evRef.quote || evRef.quote===ev.quote) ? ev.quote : ''
    memLines.push(`- [${scope}｜${ev.status==='fulfilled'?'已履行':ev.status==='expired'?'已失效':'当时记录'}] ${ev.summary}${quote?'｜当时原话「'+quote+'」':''}`)
  }

  // 7. 组装零 JSON、零内部 ID 的中文【本轮创作简报】
  const sections = [
    '【本轮创作简报（文风隔离声明）】',
    '以下仅为本轮必须遵循的客观事实、场面调度与创作抓手，严禁照搬其中句式、词藻或干瘪节奏；请完全按当前预设文风、叙事视角与人物口吻自然落笔创作。',
    '',
    '## 一、实时场景与可感知底座',
    ...baseLines,
    ...(locPublicLines.length ? locPublicLines : []),
    '',
    '## 二、在场人物（已按实时状态与关系门控裁切）',
    ...(charLines.length ? charLines : ['- （无在场重要人物）'])
  ]

  if (mvuRefLines.length) {
    sections.push('', '## 三、本轮涉及的物品与功法外观（按归属严格区分，严禁张冠李戴）', ...mvuRefLines)
  }

  sections.push('', '## 四、本轮剧情节拍（严格按先后顺序推进）')
  // 对同编号 panelId 去重：只保留最后一个引用该 panelId 的拍，防 Gemini 在正文里重复输出两次 <panel id="1"/>
  const beatsList = handoff.beats || []
  const lastBeatIndexByPanel = new Map()
  beatsList.forEach((b, idx) => {
    const pid = b.panelId ? String(b.panelId).trim() : ''
    if (pid) lastBeatIndexByPanel.set(pid, idx)
  })
  beatsList.forEach((b, idx) => {
    // 面板精确数字与 d20 战报由前端在 <panel id="N"/> 处直接渲染，严禁整段塞进 Gemini 正文提示（既省 2K token 又防正文出现网游数字）
    const pid = b.panelId ? String(b.panelId).trim() : ''
    const emitPanel = pid && lastBeatIndexByPanel.get(pid) === idx
    if (pid && !emitPanel) {
      securityLog.push(`面板占位去重：节拍${b.order}重复标注 panelId=${pid}，已仅保留于最后落定拍`)
    }
    const card = panelsById[pid]
    const panelNote = emitPanel && card?.type === 'scene'
      ? ` 【在此拍新场景开始前单独一行插入 <panel id="${pid}"/>，只插一次】`
      : emitPanel && card?.type === 'items'
      ? ` 【在此拍物品亮相处单独一行插入 <panel id="${pid}"/>，只插一次。依照已公开的物品与报价叙述，不自行补写成交。】`
      : emitPanel && card?.type === 'quest'
      ? ` 【在委托进展落定处单独一行插入 <panel id="${pid}"/>，只插一次。待结算时不写成已领奖，交付时按约定写，不追加收益】`
      : emitPanel && card?.type === 'learning'
      ? ` 【本拍研习或写书结果落定后单独一行插入 <panel id="${pid}"/>，只插一次。依回执写实际指导者、所得或完成册数，不追加收益或交易】`
      : emitPanel && card?.type === 'study'
      ? ` 【本拍研读结果落定后单独一行插入 <panel id="${pid}"/>，只插一次。按回执写所得，现场参悟不获得实物，中断时不授艺，研读分、门槛和熟练度交给面板】`
      : emitPanel && card?.type === 'field_use'
      ? ` 【在此拍用物或施术后单独一行插入 <panel id="${pid}"/>，只插一次。按回执写结果，具体消耗和恢复量交给面板】`
      : emitPanel && card?.type === 'noncombat'
      ? ` 【在此拍判定结果落定后单独一行插入 <panel id="${pid}"/>，只插一次。依照已定成败描写，具体数值交给面板】`
      : emitPanel && card?.type === 'retraining'
      ? ` 【在此拍${card.data.标题}后单独一行插入 <panel id="${pid}"/>，只插一次。按回执写清人物后果，不另行突破或重算寿命】`
      : emitPanel && card?.type === 'transfer'
      ? ` 【在此拍修为转移结算后单独一行插入 <panel id="${pid}"/>，只插一次。按回执写清双方后果，具体数值交给面板】`
      : emitPanel && card?.type === 'dual'
      ? ` 【在此拍双修结算后单独一行插入 <panel id="${pid}"/>，只插一次。双方修为与中断按回执叙述】`
      : emitPanel && card?.type === 'medicine'
      ? ` 【在此拍服药结算后单独一行插入 <panel id="${pid}"/>，只插一次。药力和突破按回执叙述】`
      : emitPanel && card?.type === 'heart'
      ? ` 【在此拍切换心法后单独一行插入 <panel id="${pid}"/>，只插一次】`
      : emitPanel && card?.type === 'cultivation'
      ? ` 【在此拍打坐结束后单独一行插入 <panel id="${pid}"/>，只插一次】`
      : emitPanel && card?.type === 'breakthrough'
      ? ` 【在此拍突破结果揭晓后单独一行插入 <panel id="${pid}"/>，只插一次。成败以回执为准，正文省略强度和难度数值】`
      : emitPanel
      ? ` 【请在此拍结果落定处单独一行插入占位符：<panel id="${pid}"/>（全篇仅此一处，切勿重复插入；精确骰值与数值战报由程序在面板内呈现，正文中只用定性文学描写伤势、破甲与消耗，勿照念数字）】`
      : ''
    const nf = b.newFacts?.length ? `（自此拍起生效：${b.newFacts.join('；')}）` : ''
    sections.push(`${b.order}. ${b.summary}${nf}${panelNote}`)
  })

  sections.push('', '## 五、不可违背的硬结果红线', ...(handoff.factsLocked || []).map(x => `- ${x}`))

  const common=[]
  for (const id of present) {
    const person=milestonePeopleById[id]
    const rows=milestonesFor(mem,id,person?.grade)
    if (!rows.length) continue
    common.push('主角与'+person.name+'的共同经历（仅双方可用）',...rows.map(m=>'- '+milestoneText(mem,m)))
  }
  if (memLines.length || common.length) {
    sections.push('', '## 六、本轮准许自然带出的相关记忆')
    if (common.length) sections.push('以下往事仅作创作参考，可用于把握称呼、语气与相处习惯，也可完全不提。不要逐条复述、杜撰旧约或让旁人凭空知情。经历描述当时情形，现状以本轮资料为准。',...common)
    sections.push(...memLines)
  }

  sections.push('', '## 七、视角与防全知禁区（严禁越界）', ...(handoff.visibilityGuards || []).map(x => `- ${x}`))

  const wf = handoff.writingFuel || {}
  sections.push(
    '',
    '## 八、多维度创作抓手（供丰满正文，请自然融入勿机械罗列）',
    `- 环境感官物象：${(wf.sensory || []).join('；')}`,
    `- 人物微动作与潜台词提示：${(wf.subtextCues || []).join('；')}`,
    `- 情绪梯度与节奏：${wf.pacing || '自然推进'}`,
    `- 禁止自创边界：${(wf.doNotInvent || []).join('；')}`
  )

  if (handoff.profilesToGenerate?.length && !handoff.gradePlan) {
    sections.push('', '## 九、首次登场人物档案要求')
    for (const pg of handoff.profilesToGenerate) {
      sections.push(`- 人物 ${pg.id} 首次出场时请就地插入 <character_profile id="${pg.id}"> 补全字段：${pg.fields.join('、')}`)
    }
  }

  sections.push('', '## 停笔位置', `- ${handoff.stopAt}`)

  const briefText = sections.join('\n')
  return {
    briefText,
    briefTokens: estimateTokens(briefText),
    securityLog,
    styleWarnings
  }
}
