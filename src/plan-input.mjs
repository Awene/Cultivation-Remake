import {createPlannerMenu} from './planner-groups.mjs'
import {runPlanDToolLoop} from './tool-loop.mjs'

// 只有完整的面板勾选才直接交给原工具。动作只改本轮暂存，和普通规划共用交接、核验及保存。
export async function planTurn(session,options) {
  const {groups,loot}=session.panelInput?.()??{groups:[]}
  const menu=createPlannerMenu(session.plannerTools,loot?.only?'':session.buildSelectionContext(),session.mem.archive,groups,session.worldRules)
  let input,local
  if(loot?.only) {
    options.guard?.assertActive()
    if(options.signal?.aborted) return {status:'ABORTED',reqCount:0,elapsedMs:0,trace:[]}
    menu.select({groups})
    const r=session.execPlannerTool('collect_loot',{step:1})
    local={reqCount:0,tool:'collect_loot',groups,accepted:r.accepted,local:true}
    if(!r.accepted) return {status:'PAUSED_VALIDATION_FAILED',stage:'plan',reqCount:0,
      elapsedMs:0,trace:[local],error:r.error}
    const bag=r.result.背包
    input='按勾选搜刮战场。已执行 collect_loot，panelId='+r.panelId+'，共'+bag.明细.length+
      '项，灵石变化'+bag.灵石变化+'，当前余额'+bag.余额+'。明细见面板。'
  }
  const result=await runPlanDToolLoop({
    ...options,stage:'plan',menu,userContent:session.buildPlanningUserMessage(input),
    execTool:(name,args)=>session.execPlannerTool(name,args),
    terminalTool:'submit_plan_handoff',maxTerminalAttempts:2,maxTokens:2400,
    maxTurns:local?2:16,onlySubmit:!!local,adaptive:!local
  })
  if(local)result.trace.unshift(local)
  return result
}
