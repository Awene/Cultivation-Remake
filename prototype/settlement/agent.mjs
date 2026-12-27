// 第三步「DeepSeek 结算核验 Agent」最小闭环实现
// 特点：
// 1. 不是单轮盲写，而是自带「校验失败 → 返回精确错误路径/候选 → 自我修复重提（最多 3 次）」的 Agent 循环；
// 2. 结算 AI 只核验冲突 + 补叙事字段 + 记记忆事件，绝不重算/覆盖 stagedSave 里的硬数值；
// 3. 校验通过后由唯一入口 atomicCommit 按四元组原子落盘；硬冲突或超次失败时保留草稿安全暂停。

import { parseInlineProfiles, validateAndStageSettlement, atomicCommit, hashText } from './mvu-commit.mjs'

export const SUBMIT_SETTLEMENT_TOOL = {
  type: 'function',
  function: {
    name: 'submit_settlement',
    description: '提交本轮结算核验与 MVU 叙事更新提案。程序会立即校验字段、地点 ID、人物名与事件 ID；若校验失败会返回具体错误路径与合法候选，请仅修正报错项并重新提交（最多 3 次）。',
    parameters: {
      type: 'object',
      properties: {
        verdict: {
          type: 'string',
          enum: ['OK', 'SOFT_DRIFT', 'HARD_CONFLICT'],
          description: 'OK=完全一致；SOFT_DRIFT=仅有修辞夸大或微小口误不改实质归属；HARD_CONFLICT=正文违背硬结果（如失败写成成功、死人写活、凭空斩杀强敌或变出关键重宝）'
        },
        conflicts: {
          type: 'array',
          items: { type: 'string' },
          description: '仅 verdict=HARD_CONFLICT 时必填：逐条指出正文哪句话与哪条硬结果矛盾'
        },
        softDriftNotes: {
          type: 'array',
          items: { type: 'string' },
          description: '仅 verdict=SOFT_DRIFT 时填写微小偏差说明（程序将以 stagedSave 判定结果为准静默落盘）'
        },
        location: {
          type: 'object',
          properties: {
            nodeId: { type: 'string', description: '若地点变动则填正式节点 ID（如 loc_fj_04_001），未换节点可省略' },
            domain: { type: 'string' },
            specificPlace: { type: 'string', description: '当前具体子地点/地标名' }
          },
          additionalProperties: false
        },
        npcUpdates: {
          type: 'array',
          description: '仅提交本轮正文产生的叙事变更（禁止写气血/灵石/装备等硬数值！）。人物名必须精确匹配暂存存档中的人物键名。',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              affinityDelta: { type: 'integer', description: '本轮好感度微调，范围 -10~+10，无变化填 0' },
              fields: {
                type: 'object',
                properties: {
                  外貌: { type: 'string' },
                  着装: { type: 'string' },
                  性格: { type: 'string' },
                  关系: { type: 'string' },
                  道侣: { type: 'boolean' }
                },
                additionalProperties: false
              }
            },
            required: ['name'],
            additionalProperties: false
          }
        },
        memoryOps: {
          type: 'object',
          properties: {
            addEvents: {
              type: 'array',
              description: '本轮是否产生影响后续剧情的硬事实（0~2 条；普通闲聊/无新进展留空数组 []）',
              items: {
                type: 'object',
                properties: {
                  type: { type: 'string', enum: ['约定', '借物', '恩情', '仇怨', '秘密', '身份揭示', '关系转折', '探索', '委托', '物品来历', '见闻', '重大战果'] },
                  importance: { type: 'string', enum: ['高', '中', '低'] },
                  status: { type: 'string', enum: ['active', 'fulfilled', 'expired'] },
                  participants: { type: 'array', items: { type: 'string' } },
                  knownBy: { type: 'array', items: { type: 'string' } },
                  dueTime: { type: 'string' },
                  summary: { type: 'string' },
                  keywords: { type: 'array', items: { type: 'string' } }
                },
                required: ['type', 'summary', 'participants', 'knownBy', 'keywords'],
                additionalProperties: false
              }
            },
            updateEvents: {
              type: 'array',
              description: '若本轮履行/终结了某条旧事件，填其精确 eventId 与新状态',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  status: { type: 'string', enum: ['active', 'fulfilled', 'expired', 'corrected'] },
                  note: { type: 'string' }
                },
                required: ['id', 'status'],
                additionalProperties: false
              }
            }
          },
          additionalProperties: false
        }
      },
      required: ['verdict'],
      additionalProperties: false
    }
  }
}

const SETTLEMENT_SYSTEM_PROMPT = [
  '你是本格修仙双模型架构中的「第三步 · DeepSeek 结算核验 Agent」。',
  '你的任务：对照「本轮硬结果红线（已由引擎算完并暂存在 stagedSave）」与「Gemini 生成的最终正文」，核验有无冲突、补齐叙事类 MVU 变动、并提炼本轮长期记忆事件，最后调用 `submit_settlement` 提交。',
  '【核心铁律】',
  '1. 严禁修改或重算硬数值（气血、灵气、装备完整度、灵石、功法、境界等已自动暂存在 stagedSave，你只管叙事字段：外貌/着装/性格/关系/好感微调/具体地点）。',
  '2. 若本轮地点未更换大节点，无需调用 `search_nodes`，`location` 可省略或仅更新 `specificPlace`；填写 `memoryOps.addEvents` 的 `participants` / `knownBy` 时，必须精确使用快照中列出的 `[人物ID]` 与 `"player"`。',
  '3. 严查硬冲突：若正文违背了本轮硬结果（例如引擎判定“失败/未斩杀/重伤停手”，正文却写成“一剑斩杀强敌并缴获法宝”或“成功破阵入室”），必须立刻判 `verdict: "HARD_CONFLICT"` 并在 `conflicts` 指出矛盾原句；若只是修辞夸大或轻微数字口误且未改变归属与胜负，判 `SOFT_DRIFT` 照常提交。',
  '4. 自我修复：如果 `submit_settlement` 返回校验失败（如地点 ID 不合法、人物名拼错、人物 ID 填串、旧事件 ID 不存在），请仔细看返回的错误路径与合法候选（必要时先调 `search_nodes` 或 `search_memory` 查准 ID），只修正报错字段后立刻重新调用 `submit_settlement`（总计最多 3 次提交机会）！'
].join('\n')

export async function runSettlementAgent({
  askModel,
  rawProse,
  factsLocked = [],
  stagedSummary = '',
  stagedSave,
  worldTools = null,
  memEngine = null,
  store,
  targetMeta,
  timeText = '',
  maxSubmitAttempts = 3,
  extraValidatorHook = null
}) {
  const { cleanProse, profiles } = parseInlineProfiles(rawProse)
  const targetGuard = {
    chatId: targetMeta.chatId,
    floor: targetMeta.floor,
    swipe: targetMeta.swipe,
    textHash: hashText(cleanProse)
  }

  const validNames = Object.keys(stagedSave.人物 || {})
  const npcSnapshot = validNames.map(n => {
    const charObj = stagedSave.人物[n]
    const info = charObj?.npc信息
    const cid = charObj?.人物ID ? ` [人物ID: ${charObj.人物ID}]` : ''
    return info
      ? `- ${n}${cid}（关系:${info.关系 || '无'}｜好感:${info.好感度 ?? 0}｜道侣:${Boolean(info.道侣)}｜着装:${info.着装 || '未录'}）`
      : `- ${n} [人物ID: player]（玩家主角）`
  }).join('\n')

  const activeMemHints = (memEngine?.archive?.events || [])
    .filter(e => e.status === 'active')
    .slice(-10)
    .map(e => `- [${e.id}｜${e.floor}楼] ${e.summary}`)
    .join('\n')

  const tools = [SUBMIT_SETTLEMENT_TOOL]
  if (worldTools) {
    tools.push({
      type: 'function',
      function: {
        name: 'search_nodes',
        description: '按地名关键词查询凡界合法正式节点 ID（用于修正无效 location.nodeId）。',
        parameters: {
          type: 'object',
          properties: { query: { type: 'string' }, domain: { type: 'string' } },
          required: ['query'],
          additionalProperties: false
        }
      }
    })
  }
  if (memEngine) {
    tools.push({
      type: 'function',
      function: {
        name: 'search_memory',
        description: '按关键词检索当前分支记忆库中的精确 eventId（用于更新旧事件状态）。',
        parameters: {
          type: 'object',
          properties: { query: { type: 'string' }, status: { type: 'string', enum: ['all', 'active', 'fulfilled', 'expired'] } },
          required: ['query'],
          additionalProperties: false
        }
      }
    })
  }

  const userPayload = [
    `## 本轮暂存状态快照（已锁定硬数值，勿重算）`,
    `- 当前地点：${stagedSave.地点?.地域 || ''} / ${stagedSave.地点?.节点 || ''}（${stagedSave.地点?.节点名 || ''} · ${stagedSave.地点?.具体地点 || ''}）`,
    `- 引擎暂存变动摘要：${stagedSummary || '无数值变动'}`,
    `- 存档内合法人物名（npcUpdates.name 必须精确选自此表）：\n${npcSnapshot}`,
    ...(activeMemHints ? [`- 当前分支活跃事件参考（更新旧事件须用精确 ID）：\n${activeMemHints}`] : []),
    '',
    `## 本轮不可违背的硬结果红线（核验基准）`,
    ...(factsLocked.length ? factsLocked.map(f => `- ${f}`) : ['- 无特殊判定']),
    '',
    ...(profiles.length ? [`## 正文中已解析出的 <character_profile> 标签\n${JSON.stringify(profiles, null, 2)}`, ''] : []),
    `## Gemini 生成的本轮完整正文`,
    cleanProse
  ].join('\n')

  const messages = [
    { role: 'system', content: SETTLEMENT_SYSTEM_PROMPT },
    { role: 'user', content: userPayload }
  ]

  const t0 = Date.now()
  let submitAttempts = 0
  let reqCount = 0
  const repairTrace = []
  let totalPrompt = 0, totalHit = 0, totalComp = 0

  while (reqCount < maxSubmitAttempts + 4) {
    reqCount++
    const reply = await askModel(messages, { tools })
    const u = reply.usage || {}
    totalPrompt += u.prompt_tokens || 0
    totalHit += u.prompt_cache_hit_tokens || 0
    totalComp += u.completion_tokens || 0

    const msg = reply.message
    if (!msg?.tool_calls?.length) {
      return {
        status: 'PAUSED_NO_SUBMISSION',
        elapsedMs: Date.now() - t0,
        reqCount,
        submitAttempts,
        repairTrace,
        rawText: msg?.content || '',
        draftPreserved: true
      }
    }

    messages.push({ role: 'assistant', content: msg.content || '', tool_calls: msg.tool_calls })

    for (const call of msg.tool_calls) {
      let args
      try {
        args = JSON.parse(call.function.arguments || '{}')
      } catch (e) {
        messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify({ accepted: false, error: 'JSON 解析失败：' + e.message }) })
        continue
      }

      if (call.function.name === 'search_nodes' && worldTools) {
        const r = worldTools.searchNodes({ query: args.query, domain: args.domain, limit: 6 })
        repairTrace.push({ step: reqCount, tool: 'search_nodes', args, hits: r.items.length })
        messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(r) })
        continue
      }
      if (call.function.name === 'search_memory' && memEngine) {
        const r = memEngine.searchMemory({ query: args.query, status: args.status || 'all', limit: 6 })
        repairTrace.push({ step: reqCount, tool: 'search_memory', args, hits: r.items.length })
        messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(r) })
        continue
      }
      if (call.function.name === 'submit_settlement') {
        submitAttempts++
        let check = validateAndStageSettlement(args, {
          stagedSave,
          worldTools,
          memEngine,
          floor: targetMeta.floor,
          swipe: targetMeta.swipe,
          timeText,
          extractedProfiles: profiles
        })
        if (typeof extraValidatorHook === 'function') {
          check = extraValidatorHook(submitAttempts, args, check) || check
        }

        if (!check.ok) {
          repairTrace.push({ step: reqCount, attempt: submitAttempts, accepted: false, errors: check.errors })
          if (submitAttempts >= maxSubmitAttempts) {
            return {
              status: 'PAUSED_VALIDATION_FAILED',
              elapsedMs: Date.now() - t0,
              reqCount,
              submitAttempts,
              errors: check.errors,
              repairTrace,
              draftPreserved: true,
              usage: { totalPrompt, cacheHitRate: totalPrompt ? `${((totalHit / totalPrompt) * 100).toFixed(1)}%` : '0%', totalComp }
            }
          }
          messages.push({
            role: 'tool',
            tool_call_id: call.id,
            content: JSON.stringify({
              accepted: false,
              remainingAttempts: maxSubmitAttempts - submitAttempts,
              instruction: '校验未通过，未写入存档。请只修正以下报错项（必要时先调用 search_nodes 或 search_memory 查准 ID）后重新调用 submit_settlement。',
              errors: check.errors
            })
          })
          continue
        }

        if (check.action === 'PAUSE_HARD_CONFLICT') {
          repairTrace.push({ step: reqCount, attempt: submitAttempts, accepted: true, action: 'PAUSE_HARD_CONFLICT' })
          return {
            status: 'PAUSED_HARD_CONFLICT',
            elapsedMs: Date.now() - t0,
            reqCount,
            submitAttempts,
            conflicts: check.conflicts,
            repairTrace,
            draftPreserved: true,
            usage: { totalPrompt, cacheHitRate: totalPrompt ? `${((totalHit / totalPrompt) * 100).toFixed(1)}%` : '0%', totalComp }
          }
        }

        // Layer 3：唯一原子写回入口！
        const commitRes = atomicCommit(check, { targetGuard, store })
        repairTrace.push({ step: reqCount, attempt: submitAttempts, accepted: true, committed: commitRes.committed, autoRepairs: check.autoRepairs })
        return {
          status: commitRes.committed ? 'COMMITTED' : 'PAUSED_COMMIT_GUARD',
          elapsedMs: Date.now() - t0,
          reqCount,
          submitAttempts,
          commitRes,
          finalSave: commitRes.committed ? check.finalSave : null,
          memoryDelta: check.memoryDelta,
          repairTrace,
          usage: { totalPrompt, cacheHitRate: totalPrompt ? `${((totalHit / totalPrompt) * 100).toFixed(1)}%` : '0%', totalComp }
        }
      }
    }
  }

  return { status: 'PAUSED_LOOP_LIMIT', elapsedMs: Date.now() - t0, reqCount, submitAttempts, repairTrace, draftPreserved: true }
}
