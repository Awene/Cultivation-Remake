// 方案 D 插件自控多轮工具循环（零 TT 原生 Agent 耦合、零 workspace_finish 废请求）
// 严格落实《方案CD评审.md》第 3 节协议边界：
//   1. 终止工具（submit_plan_handoff / submit_settlement）是阶段唯一成功判据，绝不把纯文本 stop 当成成功；
//   2. 拒绝同一批 tool_calls 中混排终止工具与副作用工具（如 advance_battle + submit_plan_handoff）；
//   3. 拒绝同批重复 tool_call.id；
//   4. 程序硬控总轮数、总耗时、以及终止工具最大提交次数（超次硬停，绝不受理第 4 次）；
//   5. 每次 await 前后均核对 guard.assertActive()（运行代次 + 信号取消 + 路由指纹）；
//   6. accepted === true 仅表示本地受理了该阶段产出，绝不在此函数内直接写盘！

import { sendToolTurn, TransportError } from './transport.mjs'

// DeepSeek Flash 高峰价估算（元/百万 token）。未知模型或缺失用量时不推断费用。
export function flashEstimate(route,usage) {
  if(!/(^|\/)deepseek-flash$/i.test(route?.model)||!usage?.prompt)return null
  const hit=Math.min(usage.prompt,usage.cacheHit)
  return (hit*0.04+(usage.prompt-hit)*2+usage.completion*8)/1e6
}

// 回执编号、人物或检索到的新记录才算进展。重复读取同一对象、改写关键词不续期。
function progressKeys(name,res) {
  if(!res||res.accepted===false)return []
  if(res.panelId)return ['panel:'+res.panelId]
  if(name==='create_battle')return ['battle']
  const data=res.result??res
  const rows=Array.isArray(data)?data:data.items??data.nodes??data.matches??[data]
  if(!Array.isArray(rows))return []
  return rows.flatMap(row=>{
    const id=row?.id??row?.nodeId??row?.人物ID
    return id?[name+':'+id]:[]
  })
}

// 入口只核对模型公开参数的形状和取值范围，行动条件和跨字段约束仍由各工具负责。
export function checkArguments(value,schema,path) {
  const invalid=detail=>{ throw Error(path+' 不符合工具参数声明'+(detail?'，'+detail:'')) }
  const kind=Array.isArray(value)?'array':value===null?'null':typeof value
  if (schema.enum && !schema.enum.includes(value))
    invalid(schema.enum.length<=10 && schema.enum.join('、').length<90?'可选 '+schema.enum.join('、'):'请按枚举原名填写')
  if (schema.type==='integer') {
    if (!Number.isSafeInteger(value)) invalid('应填整数')
  } else if (schema.type && ![schema.type].flat().includes(kind)) invalid('应填 '+[schema.type].flat().join(' 或 '))
  if (kind==='object') {
    if (Object.keys(value).length<schema.minProperties) invalid()
    const missing=(schema.required??[]).filter(key=>!Object.hasOwn(value,key))
    if(missing.length)throw Error(path+' 缺少 '+missing.join('、'))
    for (const [key,x] of Object.entries(value)) {
      if (Object.hasOwn(schema.properties??{},key)) checkArguments(x,schema.properties[key],path+'.'+key)
      else if (schema.additionalProperties===false){
        const names=Object.keys(schema.properties??{}).join('、')
        throw Error(path+' 不接受参数 '+key+(names&&names.length<=80?'，仅可填 '+names:''))
      }
    }
  } else if (kind==='array') {
    if (value.length>schema.maxItems) throw Error(path+' 最多允许 '+schema.maxItems+' 项，请择取后重新提交')
    if(value.length<schema.minItems)invalid('至少 '+schema.minItems+' 项')
    if(schema.uniqueItems && new Set(value).size!==value.length)invalid('请去掉重复项')
    if (schema.items) value.forEach((x,i)=>checkArguments(x,schema.items,path+'['+i+']'))
  } else if (kind==='number') {
    if(!Number.isFinite(value))invalid()
    if(value<schema.minimum)invalid('不能小于 '+schema.minimum)
    if(value>schema.maximum)invalid('不能大于 '+schema.maximum)
    if(value<=schema.exclusiveMinimum)invalid('须大于 '+schema.exclusiveMinimum)
  } else if (kind==='string') {
    const size=[...value].length
    if(size<schema.minLength)invalid('至少 '+schema.minLength+' 字')
    if(size>schema.maxLength)invalid('最多 '+schema.maxLength+' 字')
  }
}

export async function runPlanDToolLoop({
  stage,
  route,
  getLiveProfile,
  systemPrompt,
  userContent,
  tools: fixedTools,
  menu = null,
  execTool,
  terminalTool,
  sideEffectTools = [],
  maxTurns = 8,
  adaptive = false,
  onlySubmit = false,
  maxTerminalAttempts = 3,
  perRequestTimeoutMs = 75000,
  totalTimeoutMs = 150000,
  maxTokens = 2200,
  disableThinking = true,
  signal = null,
  guard = null,
  hostSendRequest,
  onEvent = null
}) {
  const sideSet = new Set(sideEffectTools)
  const messages = []

  const t0 = Date.now()
  let reqCount = 0
  let terminalAttempts = 0
  const trace = []
  const usageTotal = { prompt: 0, cacheHit: 0, completion: 0, reasoning: 0, requests:[] }
  const elastic=adaptive&&stage==='plan'&&!!menu
  const seen=new Set()
  let limit=elastic?Math.min(9,maxTurns):maxTurns,lastProgress=0,closing=false
  // Flash 的 max_tokens 同时计思考与工具参数。正式规划实测 2400 全部用于思考。
  // 只为保留服务默认或明确启用思考的 Flash 规划、结算留余量，不更改思考参数、请求次数或超时。
  const flashThinking=!disableThinking&&['custom','deepseek'].includes(route.source)&&
    /^(?:deepseek\/)?deepseek-(?:v4-)?flash$/i.test(route.model)&&['plan','settle'].includes(stage)
  let outputLimit=flashThinking?Math.max(8192,maxTokens):maxTokens,selectionRetried=false

  const assertAlive = () => {
    if (signal?.aborted) throw new TransportError('ABORTED', '本轮已取消')
    if (guard && typeof guard.assertActive === 'function') guard.assertActive()
    if (Date.now() - t0 > totalTimeoutMs) {
      throw new TransportError('TOTAL_TIMEOUT', `${stage} 阶段超过总时限 ${totalTimeoutMs}ms`)
    }
  }

  try {
    while (reqCount < limit) {
      assertAlive()
      reqCount++
      const remainingMs = Math.max(5000, totalTimeoutMs - (Date.now() - t0))
      const reqTimeout = Math.min(perRequestTimeoutMs, remainingMs)

      // 发送和执行共用同一轮可见名单。即使本批提出补选，也不能借此执行尚未开放的工具。
      const view=menu?.current()
      const choosing=!!view?.choosing
      const planning=stage==='plan'&&menu&&!choosing
      if(elastic&&planning&&!closing){
        // 在收起多步操作之前重新评估。留两次机会提交及纠错，不提高总超时。
        const cost=flashEstimate(route,usageTotal)
        if(Date.now()-t0>=60000||(cost!=null&&cost>=0.10)){
          closing=true
          limit=Math.min(limit,reqCount+1)
        }else if(limit-reqCount<=2&&reqCount-lastProgress<=2&&lastProgress>0){
          limit=Math.min(maxTurns,limit+3)
        }
      }
      const left=limit-reqCount+1
      const handoffOnly=planning&&(onlySubmit||closing||left===1)
      // 补选和新建战斗草案都至少还需要一次非交接调用才能生效。
      const needsFollowup=name=>planning&&left===2&&(name===menu.name||name==='create_battle')
      const tools=planning?view.tools.filter(t=>handoffOnly?t.function.name===terminalTool:!needsFollowup(t.function.name))
        :view?.tools??fixedTools
      // 仅缩减工具列表时，模型仍可能重复历史调用。未知网关保留 auto。
      const canForce=disableThinking&&
        (route.source==='deepseek'||(route.source==='custom'&&/deepseek/i.test(route.model)))
      const forced=canForce && (choosing?menu.name:handoffOnly?terminalTool:null)
      const schemas=new Map((tools??[]).map(t=>[t.function.name,t.function.parameters]))
      const budget=handoffOnly?'本次仅能提交交接，按已有回执写明实际停点。':
        planning&&left<=3?'剩余 '+left+' 次请求（含本次），最后一次仅能交接。':''
      // 提醒紧跟最新回执，不混入玩家原话。开战草案并不代表已经交手。
      const noCombat=planning&&!onlySubmit&&left<=2&&view.tools.some(t=>t.function.name==='advance_battle')&&
        !trace.some(t=>t.tool==='advance_battle'&&t.accepted)
      const reminder=budget?'【规划预算】'+budget+(noCombat?'本轮尚无战斗回执，未结算不写交手结果。':''):''
      onEvent?.({ type: 'request_start', stage, reqCount, choosing, limit })
      const sentAt=Date.now()
      const turn = await sendToolTurn({
        route,
        getLiveProfile,
        messages: [
          { role:'system', content:view?.systemPrompt ?? systemPrompt },
          { role:'user', content:view?.userContent??userContent },
          ...messages,
          ...(reminder?[{role:'user',content:reminder}]:[])
        ],
        tools,
        toolChoice:forced?{type:'function',function:{name:forced}}:'auto',
        maxTokens: choosing ? (disableThinking ? Math.min(maxTokens,384) : maxTokens) : outputLimit,
        timeoutMs: reqTimeout,
        signal,
        disableThinking,
        hostSendRequest
      })
      assertAlive()

      if (turn.usage) {
        usageTotal.prompt += turn.usage.prompt_tokens || 0
        usageTotal.cacheHit += turn.usage.prompt_cache_hit_tokens || turn.usage.prompt_tokens_details?.cached_tokens || 0
        usageTotal.completion += turn.usage.completion_tokens || 0
        usageTotal.reasoning += turn.usage.completion_tokens_details?.reasoning_tokens || 0
      }
      const meter={reqCount,limit,elapsedMs:Date.now()-sentAt,
        prompt:turn.usage?.prompt_tokens||0,completion:turn.usage?.completion_tokens||0,
        cacheHit:turn.usage?.prompt_cache_hit_tokens??turn.usage?.prompt_tokens_details?.cached_tokens??0}
      meter.estimatedCny=flashEstimate(route,meter)
      usageTotal.requests.push(meter)
      onEvent?.({type:'request_end',stage,...meter})

      const msg = turn.message
      const calls = Array.isArray(msg.tool_calls) ? msg.tool_calls : []

      // 核验输出被截断时丢弃整批，原样重发一次，仍占用本阶段的请求额度。
      if(stage==='settle'&&turn.finishReason==='length'&&reqCount<limit&&outputLimit===maxTokens&&maxTokens<4096){
        trace.push({reqCount,rejected:'INCOMPLETE_RESPONSE',finishReason:'length',retryMaxTokens:4096})
        outputLimit=4096
        continue
      }

      // 协议边界：未调用任何工具就 stop，绝不能当成成功！
      if (!calls.length) {
        // 仅无行动的初选可重发一次。仍占原预算，至少留一轮正式规划，不传回闲聊内容。
        const retry=choosing && turn.finishReason==='stop' && !selectionRetried && left>=3
        trace.push({ reqCount, finishReason: turn.finishReason, note: 'no_tool_calls',choosing,
          reasoningOnly:turn.finishReason==='length'&&meter.completion>0&&turn.usage.completion_tokens_details?.reasoning_tokens===meter.completion,
          choice:forced?'指定工具':'自动',...(retry&&{retry:'selection'}) })
        if(retry){
          selectionRetried=true
          continue
        }
        return {
          status: 'PAUSED_NO_TERMINAL_TOOL',
          stage,
          elapsedMs: Date.now() - t0,
          reqCount,
          terminalAttempts,
          usage: usageTotal,
          trace,
          error: choosing?'选组未收到工具调用，本轮尚未执行游戏行动。':`${stage} 阶段模型未调用终止工具 ${terminalTool} 即结束（finish_reason=${turn.finishReason || 'unknown'}）。`
        }
      }

      if (!['tool_calls','stop'].includes(turn.finishReason)) {
        trace.push({reqCount,finishReason:turn.finishReason,rejected:'INCOMPLETE_RESPONSE'})
        return {status:'PAUSED_PROTOCOL_ERROR',stage,elapsedMs:Date.now()-t0,reqCount,terminalAttempts,
          usage:usageTotal,trace,error:'工具回包未正常结束，已丢弃本批调用（'+turn.finishReason+'）'}
      }

      // 校验同批重复 call.id 与“终止工具 + 副作用工具混批”
      const seenCallIds = new Set()
      let hasDuplicateId = false
      let hasTerminal = false
      let hasSideEffect = false
      for (const c of calls) {
        const cid = String(c?.id || '')
        const fname = c?.function?.name || ''
        if (!cid || seenCallIds.has(cid)) hasDuplicateId = true
        seenCallIds.add(cid)
        if (fname === terminalTool) hasTerminal = true
        if (sideSet.has(fname)) hasSideEffect = true
      }

      // DeepSeek 思考模式下工具回合须原样带回本次 assistant 的推理字段。
      // 仅在同一路由、同一轮内转交，不进入工具回执、正文简报、诊断或存档。
      const replay=(route.source==='deepseek'||route.source==='custom'&&/deepseek/i.test(route.model))&&
        typeof msg.reasoning_content==='string'
      messages.push({role:'assistant',content:msg.content??'',tool_calls:calls,
        ...(replay&&{reasoning_content:msg.reasoning_content})})

      if (hasDuplicateId) {
        trace.push({ reqCount, rejected: 'DUPLICATE_TOOL_CALL_ID' })
        return {
          status: 'PAUSED_PROTOCOL_ERROR',
          stage,
          elapsedMs: Date.now() - t0,
          reqCount,
          terminalAttempts,
          usage: usageTotal,
          trace,
          error: '模型在同一次返回中生成了重复或空的 tool_call.id，已中止执行。'
        }
      }

      // 最后一次即使模型越过可见名单返回行动，也不能再改动暂存状态。
      if(handoffOnly&&(calls.length!==1||!hasTerminal)){
        trace.push({reqCount,rejected:'HANDOFF_REQUIRED'})
        break
      }
      const mixedSelection=menu && calls.length!==1 && calls.some(c=>c.function?.name===menu.name)
      if (mixedSelection || (hasTerminal && calls.length!==1) || (hasSideEffect && calls.filter(c=>sideSet.has(c.function?.name)).length>1)) {
        const reason=mixedSelection?'MIXED_GROUP_SELECTION':'MIXED_TERMINAL_AND_SIDE_EFFECT'
        trace.push({ reqCount, rejected: reason })
        for (const c of calls) {
          messages.push({
            role: 'tool',
            tool_call_id: c.id,
            content: JSON.stringify({
              accepted: false,
              error: mixedSelection?'选组必须单独调用。此次整批未执行。':`每次只执行一个行动工具，查看回执后再执行后续行动或单独提交「${terminalTool}」。`
            })
          })
        }
        onEvent?.({ type: 'batch_rejected', stage, reqCount, reason })
        continue
      }

      // 顺序执行本批合法工具
      for (const c of calls) {
        assertAlive()
        const fname = c?.function?.name || ''
        if (!schemas.has(fname)) {
          trace.push({ reqCount, tool: fname, accepted: false, reason: 'UNKNOWN_TOOL' })
          const error=needsFollowup(fname)?'剩余请求不足以补选或新建战斗草案。请按已有回执交接。'
            :menu?'该工具本次不可用。先单独调用 '+menu.name+' 选择所需组。'
            :`未知工具「${fname}」，仅允许：${[...schemas.keys()].join('、')}`
          messages.push({
            role: 'tool',
            tool_call_id: c.id,
            content: JSON.stringify({ accepted: false, error:menu?.unavailable?.(fname)??error })
          })
          continue
        }

        let parsedArgs
        try {
          parsedArgs = JSON.parse(c.function.arguments)
        } catch (parseErr) {
          trace.push({ reqCount, tool: fname, accepted: false, reason: 'INVALID_JSON' })
          messages.push({
            role: 'tool',
            tool_call_id: c.id,
            content: JSON.stringify({ accepted: false, error: '工具参数 JSON 解析失败：' + parseErr.message })
          })
          continue
        }

        if (fname === terminalTool) {
          if (terminalAttempts >= maxTerminalAttempts) {
            trace.push({ reqCount, tool: fname, attempt: terminalAttempts + 1, rejected: 'MAX_TERMINAL_ATTEMPTS' })
            return {
              status: 'PAUSED_VALIDATION_FAILED',
              stage,
              elapsedMs: Date.now() - t0,
              reqCount,
              terminalAttempts,
              usage: usageTotal,
              trace,
              error: `已达终止工具 ${terminalTool} 最大提交上限（${maxTerminalAttempts} 次），程序已硬停并保留草稿。`
            }
          }
          terminalAttempts++
        }

        onEvent?.({ type: 'tool_exec', stage, reqCount, tool: fname })
        let res
        try {
          const schema=schemas.get(fname)
          checkArguments(parsedArgs,schema??{type:'object'},fname)
        } catch (error) {
          res={accepted:false,error:error.message}
        }
        res ??= menu && fname===menu.name ? menu.select(parsedArgs)
          : await execTool(fname, parsedArgs, { reqCount, callId: c.id, terminalAttempts })
        assertAlive()
        if(planning)menu.observe?.(fname,res,reqCount)
        if(elastic&&planning)for(const key of progressKeys(fname,res)){
          if(!seen.has(key)){seen.add(key);lastProgress=reqCount}
        }

        trace.push({
          reqCount,
          tool: fname,
          ...(menu && fname===menu.name && res?.accepted && {groups:res.已选}),
          accepted: res?.accepted ?? true,
          action: res?.action,
          verdict: res?.verdict,
          exhausted: res?.exhausted
        })

        // 首次选组没有游戏回执。正式规划从干净的消息历史开始，补选保留此前所有行动回执。
        if (choosing && fname===menu.name && res?.accepted) {
          messages.length=0
          continue
        }
        if (fname === terminalTool) {
          if (res?.accepted === true) {
            // 收到本地终止工具明确受理：直接跳出循环！零 workspace_finish 额外往返！
            const status = res.action === 'PAUSE_HARD_CONFLICT'
              ? 'PAUSED_HARD_CONFLICT'
              : 'TERMINAL_ACCEPTED'
            onEvent?.({ type: 'stage_done', stage, status, reqCount, elapsedMs: Date.now() - t0 })
            return {
              status,
              stage,
              elapsedMs: Date.now() - t0,
              reqCount,
              terminalAttempts,
              usage: usageTotal,
              trace,
              terminalResult: res,
              terminalArgs: parsedArgs
            }
          }
          // 若本次失败已达硬上限，立刻硬停，不再发下一轮请求！
          if (res?.exhausted || terminalAttempts >= maxTerminalAttempts) {
            return {
              status: 'PAUSED_VALIDATION_FAILED',
              stage,
              elapsedMs: Date.now() - t0,
              reqCount,
              terminalAttempts,
              usage: usageTotal,
              trace,
              errors: res?.errors || [res?.error || '校验未通过'],
              error: `终止工具 ${terminalTool} 连续 ${terminalAttempts} 次未通过校验，程序已硬停并保留草稿。`
            }
          }
        }

        messages.push({
          role: 'tool',
          tool_call_id: c.id,
          content: JSON.stringify(res)
        })
      }
    }

    return {
      status: 'LOOP_LIMIT',
      stage,
      elapsedMs: Date.now() - t0,
      reqCount,
      terminalAttempts,
      usage: usageTotal,
      trace,
      error: `${stage} 阶段超过最大请求轮数（${limit}），已安全暂停。`
    }
  } catch (err) {
    if (err instanceof TransportError) {
      const mapped = err.code === 'ABORTED'
        ? 'ABORTED'
        : err.code === 'ROUTE_CHANGED'
          ? 'ROUTE_CHANGED'
          : err.code === 'TIMEOUT' || err.code === 'TOTAL_TIMEOUT'
            ? 'TIMEOUT'
            : 'TRANSPORT_ERROR'
      return {
        status: mapped,
        stage,
        elapsedMs: Date.now() - t0,
        reqCount,
        terminalAttempts,
        usage: usageTotal,
        trace,
        code: err.code,
        error: err.message
      }
    }
    return {
      status: 'INTERNAL_ERROR',
      stage,
      elapsedMs: Date.now() - t0,
      reqCount,
      terminalAttempts,
      usage: usageTotal,
      trace,
      error: err?.message || String(err)
    }
  }
}
