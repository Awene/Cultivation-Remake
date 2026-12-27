// 方案 D 插件自控多轮工具循环（零 TT 原生 Agent 耦合、零 workspace_finish 废请求）
// 严格落实《方案CD评审.md》第 3 节协议边界：
//   1. 终止工具（submit_plan_handoff / submit_settlement）是阶段唯一成功判据，绝不把纯文本 stop 当成成功；
//   2. 拒绝同一批 tool_calls 中混排终止工具与副作用工具（如 advance_battle + submit_plan_handoff）；
//   3. 拒绝同批重复 tool_call.id；
//   4. 程序硬控总轮数、总耗时、以及终止工具最大提交次数（超次硬停，绝不受理第 4 次）；
//   5. 每次 await 前后均核对 guard.assertActive()（运行代次 + 信号取消 + 路由指纹）；
//   6. accepted === true 仅表示本地受理了该阶段产出，绝不在此函数内直接写盘！

import { sendToolTurn, TransportError } from './transport.mjs'

export async function runPlanDToolLoop({
  stage,
  route,
  getLiveProfile,
  systemPrompt,
  userContent,
  tools,
  execTool,
  terminalTool,
  sideEffectTools = [],
  maxTurns = 8,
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
  const allowedToolNames = new Set((tools || []).map(t => t?.function?.name).filter(Boolean))
  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userContent }
  ]

  const t0 = Date.now()
  let reqCount = 0
  let terminalAttempts = 0
  const trace = []
  const usageTotal = { prompt: 0, cacheHit: 0, completion: 0, reasoning: 0 }

  const assertAlive = () => {
    if (signal?.aborted) throw new TransportError('ABORTED', '本轮已取消')
    if (guard && typeof guard.assertActive === 'function') guard.assertActive()
    if (Date.now() - t0 > totalTimeoutMs) {
      throw new TransportError('TOTAL_TIMEOUT', `${stage} 阶段超过总时限 ${totalTimeoutMs}ms`)
    }
  }

  try {
    while (reqCount < maxTurns) {
      assertAlive()
      reqCount++
      const remainingMs = Math.max(5000, totalTimeoutMs - (Date.now() - t0))
      const reqTimeout = Math.min(perRequestTimeoutMs, remainingMs)

      onEvent?.({ type: 'request_start', stage, reqCount })
      const turn = await sendToolTurn({
        route,
        getLiveProfile,
        messages,
        tools,
        maxTokens,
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

      const msg = turn.message
      const calls = Array.isArray(msg.tool_calls) ? msg.tool_calls : []

      // 协议边界：未调用任何工具就 stop，绝不能当成成功！
      if (!calls.length) {
        trace.push({ reqCount, finishReason: turn.finishReason, note: 'no_tool_calls' })
        return {
          status: 'PAUSED_NO_TERMINAL_TOOL',
          stage,
          elapsedMs: Date.now() - t0,
          reqCount,
          terminalAttempts,
          usage: usageTotal,
          trace,
          error: `${stage} 阶段模型未调用终止工具 ${terminalTool} 即结束（finish_reason=${turn.finishReason || 'unknown'}）。`
        }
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

      messages.push({ role: 'assistant', content: msg.content ?? '', tool_calls: calls })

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

      if (hasSideEffect && (hasTerminal || calls.filter(c=>sideSet.has(c.function?.name)).length > 1)) {
        trace.push({ reqCount, rejected: 'MIXED_TERMINAL_AND_SIDE_EFFECT' })
        for (const c of calls) {
          messages.push({
            role: 'tool',
            tool_call_id: c.id,
            content: JSON.stringify({
              accepted: false,
              error: `每次只执行一个行动工具，查看回执后再执行后续行动或单独提交「${terminalTool}」。`
            })
          })
        }
        onEvent?.({ type: 'batch_rejected', stage, reqCount, reason: 'MIXED_TERMINAL_AND_SIDE_EFFECT' })
        continue
      }

      // 顺序执行本批合法工具
      for (const c of calls) {
        assertAlive()
        const fname = c?.function?.name || ''
        if (!allowedToolNames.has(fname)) {
          trace.push({ reqCount, tool: fname, accepted: false, reason: 'UNKNOWN_TOOL' })
          messages.push({
            role: 'tool',
            tool_call_id: c.id,
            content: JSON.stringify({ accepted: false, error: `未知工具「${fname}」，仅允许：${[...allowedToolNames].join('、')}` })
          })
          continue
        }

        let parsedArgs
        try {
          parsedArgs = JSON.parse(c.function.arguments || '{}')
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
        const res = await execTool(fname, parsedArgs, { reqCount, callId: c.id, terminalAttempts })
        assertAlive()

        trace.push({
          reqCount,
          tool: fname,
          accepted: res?.accepted ?? true,
          action: res?.action,
          verdict: res?.verdict,
          exhausted: res?.exhausted
        })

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
      error: `${stage} 阶段超过最大请求轮数（${maxTurns}），已安全暂停。`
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
