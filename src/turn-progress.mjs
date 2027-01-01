import {hashText} from '../lib/settlement/mvu-commit.mjs'

// 尚无回复时，只能把一次失败关联到明确保留的玩家楼和同一个父候选，不能冒用上次已落盘的回执。
export function pendingKey(chat,floor){
  const input=chat[floor-1],parent=chat[floor-2]
  const meta=parent?.variables?.[parent.swipe_id??0]?.remake_meta
  if(!input?.is_user||input.is_system||!meta?.commitVersion)return
  return hashText(JSON.stringify([floor,meta.commitVersion,meta.candidateId,parent.swipe_id??0,input.mes]))
}

// 只保存末次退回的本地类别。核验器原始错误可包含人名、未公开档案或整段模型回包。
const settlementReasons={
  evidence:'初见引文无法确认本人登场',
  appearance:'初见人物的核对结果有误',
  profile:'初见人物的补录字段缺少依据或超出权限',
  presence:'人物的进出场记录与正文不符',
  memory:'本轮记忆或知情范围未通过核对',
  milestone:'精选经历不符合本轮要求，普通事件仍可单独记录',
  memoryQuote:'事件原话与本轮正文不符',
  memoryPerson:'事件参与者或知情者未匹配到有效人物',
  npc:'人物档案变更未通过核对',
  place:'地点与行动结果不一致',
  format:'结算工具的参数格式有误',
  rules:'结算结果未通过规则核对'
}
export function settlementIssue(errors){
  const first=errors?.[0]
  if(typeof first==='string')return /^submit_settlement\.memoryOps\.milestones\b/.test(first)?'milestone':'format'
  const {path,reason}=first??{}
  if(path==='appearanceReviews'){
    if(/登场引文|登场原句|须提供登场/.test(reason))return 'evidence'
    if(/补录|丢弃|定稿/.test(reason))return 'profile'
    return 'appearance'
  }
  if(path==='presenceReviews')return 'presence'
  if(path==='memoryOps.milestones')return 'milestone'
  if(/^memoryOps\.addEvents\[\d+\]\.quote$/.test(path))return 'memoryQuote'
  if(/^memoryOps\.addEvents\[\d+\]\.(participants|knownBy)$/.test(path))return 'memoryPerson'
  if(/^memoryOps\b/.test(path))return 'memory'
  if(/^npcUpdates\b/.test(path))return 'npc'
  if(path==='location')return 'place'
  return 'rules'
}
export function settlementNote(issue){
  const key=typeof issue==='string'&&Object.hasOwn(settlementReasons,issue)?issue:'rules'
  return settlementReasons[key]+'。正文已保留，可仅重试结算。'
}

export function phaseNote(phase,result){
  if(phase==='settle'&&result?.status==='PAUSED_VALIDATION_FAILED')return settlementNote(settlementIssue(result.errors))
  if(result?.status!=='PAUSED_NO_TERMINAL_TOOL')return ''
  const last=result.trace?.at(-1)
  const need=last?.choosing?'选组':phase==='plan'?'规划交接':'结算结果'
  const why=last?.reasoningOnly?'模型思考用尽了本次输出额度':last?.finishReason==='length'?'输出达到长度上限':last?.finishReason==='content_filter'?'服务过滤了回复':
    last?.finishReason==='stop'?'模型结束了回复':'服务没有返回有效工具调用'
  return why+'，未收到'+need+'工具。'+(phase==='plan'?'未生成正文，可重试规划。':'正文已保留，请重试结算。')
}

// 只展示本地编写的原因。传输错误、模型原文与工具实参都可能含敏感信息。
export const stages={plan:'① Agent 规划',write:'② 正文生成',settle:'③ Agent 结算'}
const failures={
  INPUT_CHANGED:'输入框内容已改变，新草稿已保留，请核对后再发送。',
  INVALID_INPUT:'请在输入框写下行动。斜杠命令请用酒馆发送。',
  NO_CHAT:'请先打开已保存的单人聊天。',
  INPUT_EXISTS:'末楼已有玩家行动。请留空点「本格行动」补回复，或先编辑原行动。',
  NO_OPENING:'请先点「自定义开局」创建人物。',
  MISSING_TURN_STATE:'当前回复没有匹配的存档。请切回已结算的候选，或从原玩家行动重生成。',
  LIFE_ENDED:'本世已结束。请切回存活候选或另开聊天。',
  TARGET_CHANGED:'候选或正文已变化，请在原聊天核对进度。',
  CHAT_MUTATED_DURING_PLAN:'行动或聊天已变化，请核对原楼层。',
  PERMISSION_CHANGED:'私密档案授权已改变，请核对设置后重新行动。',
  ROUTE_NOT_SELECTED:'未选择 Agent 模型。请在模型设置中选择可调用工具的连接。',
  ROUTE_CHANGED:'模型连接已改变，请在模型设置中核对。',
  NO_HOST_TRANSPORT:'酒馆连接管理器不可用，请在模型设置中检查连接。',
  ROUTE_STORY_INACTIVE:'请在酒馆连接管理器切换到所选正文插头，再回来刷新。',
  ROUTE_STORY_INPUT:'无法核实正文请求中的本轮输入，请检查正文预设与正则。',
  STORY_CONNECTION:'正文模型未连接，请在模型设置中核对酒馆的聊天补全。',
  HTTP_OR_PROVIDER_ERROR:'模型服务请求失败，请检查网络、认证与额度。',
  TIMEOUT:'模型响应超时，请检查网络后再试。',
  TOTAL_TIMEOUT:'本阶段超时，请检查模型连接后再试。',
  MALFORMED_RESPONSE:'模型没有返回有效消息，请检查模型设置。',
  TRANSPORT_ERROR:'模型请求失败，请在模型设置中检查连接。',
  PAUSED_NO_TERMINAL_TOOL:'Agent 未提交结果，请检查模型是否支持工具调用。',
  PAUSED_PROTOCOL_ERROR:'模型返回的工具调用格式不正确，请检查模型设置。',
  PAUSED_VALIDATION_FAILED:'Agent 的结果未通过规则核对，请检查行动或重试。',
  PAUSED_HARD_CONFLICT:'正文与已发生的事实冲突。请检查原回复，或切回已结算的候选。',
  LOOP_LIMIT:'Agent 在请求上限内未完成，请简化行动或检查模型设置。',
  PAYLOAD_VIOLATION:'正文请求混入额外工具或重复注入，请检查预设与插件兼容性。',
  INJECT_COUNT_MISMATCH:'未能确认正文简报已正确发送，请检查预设和模型设置。',
  STORY_INCOMPLETE:'正文为空或缺少完整结束标记，请核对正文模型与预设。',
  SAVE_FAILED:'酒馆未保存成功，请按下方提示恢复。',
  SAVE_UNCONFIRMED:'尚未确认写入结果，请重新打开原聊天核对。',
  RECOVERY_UNAVAILABLE:'浏览器无法保存草稿，请先导出再检查存储。',
  RECOVERY_CONFLICT:'恢复记录发生冲突。请保留原件并检查浏览器存储。'
}
export function failureText(phase,code){
  if(Object.hasOwn(failures,code))return failures[code]
  if(/^ROUTE_(STORY_|PRESET_MISMATCH|OFFLINE|OVERRIDE)/.test(code))return '正文模型连接不可用，请在酒馆核对所选插头、预设和认证。'
  if(String(code).startsWith('ROUTE_'))return 'Agent 模型连接不可用，请在模型设置中检查来源、模型和认证。'
  if(phase==='write')return '未收到完整且匹配的正文，请检查正文模型、预设与网络。'
  if(phase==='settle')return '未确认结算结果。请核对当前候选与恢复状态。'
  return '未能完成规划，请在控制面板核对版本、存档和模型连接。'
}

// UI 按钮只持有一次性的重试入口。规划和正文的凭据只留在当前页面，
// 切走再回来也不恢复。第三步始终从选中候选的原始草稿重新核对。
export function createTurnProgress({st,scope,update,recoveryStatus,retrySettlement}){
  let active,last,epoch=0
  function invalidate(){
    epoch++
    last=undefined
  }
  for(const key of ['MESSAGE_SWIPE_DELETED','MESSAGE_DELETED','MESSAGE_EDITED']){
    if(st.event_types[key])st.eventSource.on(st.event_types[key],invalidate)
  }
  function capture(){
    const id=scope(),chat=st.chat,ticket=epoch
    return ()=>id&&scope()===id&&chat===st.chat&&ticket===epoch
  }
  async function observe(phase,work){
    if(active)throw Object.assign(Error('正在处理上一轮行动。'),{code:'CONCURRENT_TURN'})
    const job=active={phase,current:capture(),started:Date.now(),elapsed:{},counts:{}}
    job.start=next=>{
      job.phase=next
      job.started=Date.now()
      job.counts[next]=0
    }
    job.start(phase)
    last=undefined
    let failure
    try{
      const outcome=await work(job)
      if(!outcome.ok)failure=outcome.result??outcome.settleOutcome??outcome
      return outcome
    }catch(err){
      failure=err
      throw err
    }finally{
      active=undefined
      if(job.current()){
        const code=failure?.code??failure?.status
        const cancelled=code==='ABORTED'||job.cancelled
        const msg=st.chat.at(-1),swipe=msg?.swipe_id,slot=msg?.variables?.[swipe??0]
        const valid=job.current
        const pending=msg?.is_user&&pendingKey(st.chat,st.chat.length)
        const current=()=>valid()&&((msg===st.chat.at(-1)&&msg?.swipe_id===swipe&&msg?.variables?.[swipe??0]===slot)||
          (failure&&job.restored?.()))&&(!pending||pending===pendingKey(st.chat,job.floor??st.chat.length))
        const receipt=measure(job)
        const text=!failure?(job.success??'已完成，当前候选已保存。'):cancelled?'已停止本轮。':failure.phaseNote||phaseNote(job.phase,failure)||failureText(job.phase,code)
        last={phase:job.phase,current,text,receipt:failure?receipt:undefined,failed:!!failure&&!cancelled,cancelled:!!failure&&cancelled,
          modelIssue:job.phase==='write'||/^(?:ROUTE_|HTTP_|TRANSPORT_|MALFORMED_|PAUSED_|TOTAL_TIMEOUT|TIMEOUT|LOOP_LIMIT)/.test(code),
          // 只有发送前的缺项会在补齐设置后解除。正文实际请求被替换时，保留原失败原因。
          connection:code==='STORY_CONNECTION'||code==='ROUTE_NOT_SELECTED'||code==='ROUTE_INVALID',
          resume:failure&&!cancelled?job.resume:undefined}
      }
      update()
    }
  }
  function measure(job){
    const {floor,swipe,phase,elapsed,counts,operation}=job
    if(floor==null)return
    return {floor,swipe,phase,regenerate:!!job.restored,candidateKey:operation&&hashText(operation),elapsed:{...elapsed,[phase]:elapsed[phase]??Date.now()-job.started},counts:{...counts}}
  }
  function status(info){
    if(active?.current())return {phase:active.phase,receipt:measure(active),running:true,text:active.cancelled?'正在停止…':'进行中…',stopping:active.cancelled}
    if(!last?.current())last=undefined
    const {current,resume,...state}=last??{}
    if(active)return state
    if(info?.canRetry){
      const valid=capture(),msg=st.chat.at(-1),swipe=msg.swipe_id??0,slot=msg.variables?.[swipe]
      const hash=info.retryHash
      return {...state,phase:'settle',retry:async options=>{
        if(!valid()||active||msg!==st.chat.at(-1)||(msg.swipe_id??0)!==swipe||msg.variables?.[swipe]!==slot)return
        const live=recoveryStatus()
        if(!hash||!live.canRetry||live.retryHash!==hash)return
        return retrySettlement(options)
      }}
    }
    if(!info?.readOnly&&resume?.valid()){
      const ticket=last
      state.matchesInput=resume.matchesInput
      state.retry=()=>{
        if(active||last!==ticket||!current()||!resume.valid())return
        return resume.run()
      }
    }
    return state
  }
  return {observe,status,invalidate,busy:()=>!!active,cancel(){if(active)active.cancelled=true}}
}
