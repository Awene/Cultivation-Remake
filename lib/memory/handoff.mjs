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
                  owner: { type: 'string', description: '归属者姓名（必填，按本轮人物档案填写）' },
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
const panelPositions = {
  scene:'新场景开始前', items:'物品亮相处', quest:'委托进展落定后',
  learning:'研习或写书结果落定后', study:'研读结果落定后', field_use:'用物或施术后',
  noncombat:'判定结果落定后', transfer:'修为转移结算后', dual:'双修结算后',
  physique:'体质变化后', medicine:'服药结算后', heart:'切换心法后', cultivation:'打坐结束后',
  breakthrough:'突破结果揭晓后', battle:'此段交锋结束处'
}
function panelPosition(card) {
  return card?.type==='retraining' ? card.data.标题+'后' : panelPositions[card?.type]??'结果落定处'
}

export function compileGeminiBrief(handoff, {
  world,
  mem,
  mvuState,
  characterLoresById = {},
  milestonePeopleById = {},
  panelsById = {},
  timeline, worldRules, factCues = {},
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
  const baseLines = timeline?.start ?? [
    `- 时间与地点：${handoff.scene.timeAnchor}（本轮流逝：${handoff.scene.timeAdvance}）｜${world.graph.nodeById.get(handoff.scene.nodeId)?.name || handoff.scene.nodeId} · ${handoff.scene.specificPlace}`,
    `- 主角可感知状态：${p.姓名}（${p.境界}），当前着装：${p.着装}；配装武器：${p.武器外观}；气色状态：${p.气色}；灵石余量：${p.灵石量级}。`
  ]

  // 3. 按 refs.locations 展开地点公开资料（绝不带 gm.secrets）
  const locPublicLines = []
  for (const locId of new Set(handoff.refs?.locations)) {
    if (timeline?.visited.has(locId)) continue
    const {node} = world.tools.getLocation({nodeId:locId,mode:'writer'})
    if (!node) { securityLog.push(`忽略未知或未发现的地点ID: ${locId}`); continue }
    locPublicLines.push(`- ${node.name}：${node.overview || node.brief || ''}`)
    const lm = (node.landmarks || []).find(l => l.name === handoff.scene.specificPlace || (handoff.scene.specificPlace || '').includes(l.name))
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
    const canNsfw = allowNsfw === true && handoff.scene?.nsfwActive === true && cMvu.私密档案?.gate?.nsfwOnly === true
    if (canNsfw) allowed.add('nsfw')

    const intro = [cMvu.可见境界,cLore.layers.public.identity,cMvu.关系 && '与主角关系：'+cMvu.关系,
      cMvu.外观年龄!=null && '外观约'+cMvu.外观年龄+'岁（只写观感，不能推断实龄，以既有外貌为准）',
      cMvu.着装 && '实时着装：'+cMvu.着装,cMvu.衣饰 && '衣饰细节：'+cMvu.衣饰,cMvu.气色].filter(Boolean)
    const header = '- '+cLore.name+'（'+intro.join('｜')+'）'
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
          const samples = Array.isArray(v.samples) && v.samples.length ? `｜原声例句：「${v.samples[0]}」` : ''
          sub.push(`  · 声口定调：${v.style || ''}${samples}`)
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
      if (f === 'nsfw') {
        const ns = cMvu.私密档案
        const purityKey = cLore.gender === '男' ? '元阳' : cLore.gender === '女' ? '元阴'
          : cMvu.元阴 == null ? '元阳' : cMvu.元阳 == null ? '元阴' : null
        // 只有明确的布尔值可以选分支。不具备或未记录时不推断，也不回退到开局初值。
        const purity = purityKey && typeof cMvu[purityKey] === 'boolean' ? cMvu[purityKey] : undefined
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
    mvuByOwner.get(owner).push(`  · 【${item.名称}】（${[item.类别,item.品阶].filter(Boolean).join('·')}）：${item.外观与表现}`)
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

  // 人物、记忆和场景均为裁切后的资料。细节与格式只在实际使用时出现。
  const sections = []
  function block(title, lines) {
    const items = lines.filter(Boolean)
    if (items.length) sections.push('【'+title+'】', ...items)
  }
  if (worldRules) block('凡界', [worldRules])
  sections.push('沿用当前预设的文风和视角。人物依亲历、听闻与推断行动。按事件顺序写到停笔处。')
  block(timeline?'起点':'场景', baseLines)
  block('相关地点',locPublicLines)
  block('出场人物',charLines)
  block('物品与功法',mvuRefLines)
  const common=[]
  for (const id of present) {
    const person=milestonePeopleById[id]
    const rows=milestonesFor(mem,id,person?.grade)
    if (rows.length) common.push('主角与'+person.name+'的共同经历（仅双方可用）',...rows.map(m=>'- '+milestoneText(mem,m)))
  }
  block('往事，按需取用', [...common,...memLines])
  const wf=handoff.writingFuel || {}
  block('本轮依据', [...(timeline?timeline.given:handoff.factsLocked??[]),...(handoff.visibilityGuards??[]),...(wf.doNotInvent??[])])
  block('可用细节', [...(wf.sensory??[]),...(wf.subtextCues??[]),wf.pacing])
  sections.push('【本轮经过】')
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
    const observers = b.observableBy?.map(id=>id==='player'?'主角':present.has(id)?characterLoresById[id].name:null).filter(Boolean)
    const scope = observers ? '〔'+(observers.length?'仅'+[...new Set(observers)].join('、')+'感知':'仅读者可见')+'〕' : ''
    const frame = emitPanel && timeline?.byPanel.get(pid)
    const nf = b.newFacts?.length ? '（此刻起：'+b.newFacts.join('；')+'）' : ''
    sections.push(b.order+'. '+scope+b.summary+nf)
    for(const cue of new Set(b.record)) if (Object.hasOwn(factCues,cue)) sections.push(factCues[cue])
    if(frame) sections.push('  '+frame.at,...frame.details.map(line=>'  '+line))
    if (emitPanel) sections.push('  '+panelPosition(card)+'，单独一行 <panel id="'+pid+'"/>')
  })
  if(timeline) block('段末',timeline.end)

  if (handoff.profilesToGenerate?.length && !handoff.gradePlan) {
    sections.push('【初见档案】')
    for (const pg of handoff.profilesToGenerate) {
      sections.push(`- 人物 ${pg.id} 首次出场时请就地插入 <character_profile id="${pg.id}"> 补全字段：${pg.fields.join('、')}`)
    }
  }

  sections.push('【停笔】'+handoff.stopAt)

  const briefText = sections.join('\n')
  return {
    briefText,
    briefTokens: estimateTokens(briefText),
    securityLog,
    styleWarnings
  }
}
