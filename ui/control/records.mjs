import {publicProjection} from '../../src/identity.mjs'
import {checkLineage} from '../../src/snapshot.mjs'
import {selected,readSnapshot} from '../status/read.mjs'
import {createPlannerMenu,plannerGroupNames} from '../../src/planner-groups.mjs'
import {PLAN_D_SETTLEMENT_PROMPT,PLAN_D_SETTLEMENT_TOOLS} from '../../src/slice-session.mjs'
import {add,note,row,fold,select,field,button,documentText,pretty} from './dom.mjs'
import {hashText} from '../../lib/settlement/mvu-commit.mjs'
import {stages as phases,pendingKey,failureText} from '../../src/turn-progress.mjs'

export {phases}
export const caption=r=>'楼 '+r.floor+' · 候选 '+(r.swipe+1)
export function turns(chat){
  const list=[]
  for(let floor=chat.length-1;floor>=0;floor--){
    const slot=selected(chat,floor)
    if(slot)list.push({slot,floor,swipe:slot.remake_meta.swipe})
  }
  return list
}
// 仅比较相邻已确认快照，跳过私人档案和整套个人底稿。不能从中推断某一工具造成的单独变化。
export function differences(previous,next,limit=500){
  const out=[]
  function walk(a,b,path){
    if(a===b||out.length>=limit)return
    if((a&&typeof a==='object'||b&&typeof b==='object')&&
       (a==null||typeof a==='object')&&(b==null||typeof b==='object')){
      for(const k of new Set([...Object.keys(a??{}),...Object.keys(b??{})])){
        if(!['本局管理','私密档案','元阴','元阳'].includes(k))walk(a?.[k],b?.[k],[...path,k])
        if(out.length>=limit)break
      }
    }else out.push({field:path.join('.'),before:a,after:b})
  }
  walk(previous,next,[])
  return out
}
export async function inspectTurn(env,t){
  const {snapshot:s,st,controller}=env,{floor,slot}=t
  const guard=()=>s.current()&&selected(st.chat,floor)===slot
  if(!s.bound||!guard())throw Error('请重新选择当前分支')
  checkLineage(st.chat,floor+1)
  const meta=slot.remake_meta,trace=controller.traceFor(slot),save=await readSnapshot(slot,s.load)
  const show=publicProjection(save)
  const parent=selected(st.chat,floor-2),pm=parent?.remake_meta
  let changes
  if(pm?.candidateId&&pm.candidateId===meta.parentCandidateId&&pm.bindingHash===meta.parentRevision){
    const previous=await readSnapshot(parent,s.load)
    if(selected(st.chat,floor-2)!==parent)throw Error('前一候选已切换')
    // 过滤匿名人物的内部路径，避免以别名展示其完整人物底稿。其他路径的值也要按本候选遮挡。
    changes=show(differences(previous,save).filter(change=>show(change.field)===change.field))
  }
  if(!guard())throw Error('楼层有变动')
  return {...t,trace:show(trace),changes,events:show(meta.memoryDelta?.newEvents??[]),
    input:st.chat[floor-1]?.is_user?show(st.chat[floor-1].mes):'',prose:show(st.chat[floor].mes)}
}
// 规划没有正文候选时只认玩家楼与父档的联合标识。已生成的候选只认其操作号。
// 最新的单独结算可以补上同一候选第一、二步的记录，不能从同楼的其他候选借用。
export function currentRecord({st,controller}){
  const chat=st.chat,msg=chat.at(-1),swipe=msg?.swipe_id??0,slot=msg?.variables?.[swipe]
  const committed=selected(chat,chat.length-1)
  const operation=committed?.remake_meta?.operationId??(slot?.remake_pending&&slot.remake_operation)
  const state=controller.turnStatus?.()??{}
  const pending=!!msg?.is_user,floor=pending?chat.length:chat.length-1
  const key=pending?pendingKey(chat,floor):operation&&hashText(operation)
  const logs=key?controller.getDiagnostics().filter(d=>d.floor===floor&&d.swipe===(pending?0:swipe)&&d.candidateKey===key):[]
  const newest=logs[0]
  const base=logs.find(d=>d.stage!=='retry_settlement')
  const label=pending?'玩家楼 '+(floor-1)+' 的行动':'楼 '+floor+' · 候选 '+(swipe+1)
  if(state.receipt){
    const r=state.receipt
    const prior=r.phase==='settle'&&r.candidateKey&&r.candidateKey===key&&base
    const title=state.running?'本轮进行中':r.phase==='plan'?'规划未完成':'尚未完成'
    return {...r,title:(r.regenerate?'重生成目标':r.phase==='plan'?'预计写入':'本轮目标')+' · '+caption(r)+' · '+title,
      elapsed:{...prior?.elapsed,...r.elapsed},counts:{...prior?.counts,...r.counts},detail:state.text,running:state.running}
  }
  if(!newest){
    const incomplete=!pending&&floor>0&&!committed&&!slot?.remake_pending
    return {title:label,detail:incomplete?'这条回复没有可核实的本格回执。请保留原文，再用酒馆重生成，或切回已结算的候选。':
      pending?'玩家原话已保留，可留空点「本格行动」补回复。':floor===0?'这是开局快照。':'没有与当前候选匹配的诊断。',
      empty:incomplete?'无法核对':pending?'待处理':'无对应记录'}
  }
  const phase=newest.failureCategory?(['plan','write'].includes(newest.stage)?newest.stage:'settle'):undefined
  return {floor,swipe:pending?0:swipe,title:label,detail:phase?failureText(phase,newest.failureCategory):'当前候选已保存。',phase,
    elapsed:{...base?.elapsed,...newest.elapsed},counts:{...base?.counts,...newest.counts}}
}

export function runningRecord(env){
  const {root,go,signal}=env
  const title=add(root,'h2','','section-title'),detail=note(root,'')
  const line=add(root,'div',null,'overview')
  const items=Object.entries(phases).map(([key,name],i)=>{
    const b=button(line,'',()=>go('diagnostics'),'phase-link')
    add(b,'span',null,'prop').style.backgroundPosition=[50,0,100][i]+'% 0'
    const t=add(b,'div')
    add(t,'strong',name)
    return [key,note(t,'')]
  })
  const refresh=()=>{
    const r=currentRecord(env)
    title.textContent=r.title
    detail.textContent=r.detail
    for(const [key,el] of items){
      const ms=r.elapsed?.[key],n=r.counts?.[key]
      const step=key===r.phase?r.running?'进行中':'暂停':ms!=null?'已完成':'未开始'
      el.textContent=r.empty??[step,n==null?'':n+' 次',ms==null?'':ms+' ms'].filter(Boolean).join(' · ')
    }
    return r.running
  }
  if(refresh()){
    const id=setInterval(()=>{if(signal.aborted||!refresh())clearInterval(id)},400)
    signal.addEventListener('abort',()=>clearInterval(id),{once:true})
  }
}
export function records(env){
  const {root,st,snapshot,go,session}=env
  if(!snapshot?.bound)return note(root,'请先绑定当前单人角色卡。')
  runningRecord(env)
  const all=turns(st.chat)
  if(!all.length)return note(root,'当前分支没有已确认的回合。')
  const choose=select(root,'已写入的回合',all.map((t,i)=>[i,caption(t)])),body=add(root,'div')
  let ticket=0
  choose.onchange=async()=>{
    const id=++ticket
    body.replaceChildren()
    try{
      const d=await inspectTurn(env,all[choose.value])
      if(id!==ticket)return
      const tools=row(body)
      button(tools,'以此输入预演下一轮',()=>{session.input=d.input;go('prompts')})
      button(tools,'反馈此回合',()=>{session.record=d.slot;go('feedback')})
      const a=fold(body,'规划与交接',true)
      if(d.input)add(a,'p',d.input)
      if(d.trace){
        documentText(a,{工具:d.trace.tools,交接:d.trace.handoff})
        documentText(fold(body,'实际正文简报'),d.trace.brief)
      }else note(a,'此回合未保留临时交接记录。重载或超过最近十轮后，仍可查阅存档。')
      documentText(fold(body,'保存的正文'),d.prose)
      const b=fold(body,'楼末变量变化')
      if(d.changes){
        note(b,'相邻候选的净变化，含楼末手动校录。省略私密档案和本局管理，最多显示 500 处。')
        documentText(b,d.changes)
      }else note(b,'没有可核对的直接前序快照。')
      if(d.events.length)documentText(fold(body,'新增记忆'),d.events.map(x=>x.summary))
    }catch(e){if(id===ticket)note(body,e.message)}
  }
  return choose.onchange()
}

export function diagnostics({root,controller,snapshot,go,session}){
  const logs=snapshot?.bound?controller.getDiagnostics():[]
  if(!logs.length)return note(root,'当前聊天暂无诊断。')
  const all=fold(root,'全部诊断摘要')
  note(all,'只显示本聊天的脱敏摘要。')
  add(all,'pre',logs.map(d=>'['+d.ts?.slice(11,19)+'] '+d.stage+' · '+d.status+' ('+d.elapsedMs+' ms，请求 '+d.reqCount+'，重试 '+(d.retries||0)+') '+d.summary).join('\n')).id='remake_d_diag_pre'
  const choose=select(root,'最近十条操作',logs.map((d,i)=>[i,[d.ts?.slice(11,19),d.floor!=null?(d.stage==='plan'?'规划目标 · ':'')+caption(d):d.stage,d.status].join('　')]))
  const body=add(root,'div')
  choose.onchange=()=>{
    body.replaceChildren()
    const d=logs[choose.value]
    add(body,'h2',d.stage+' · '+d.status)
    note(body,'合计 '+d.elapsedMs+' ms　请求 '+d.reqCount+' 次　重试 '+d.retries+' 次')
    for(const [key,title] of Object.entries(phases)){
      const ms=d.elapsed?.[key],count=d.counts?.[key]
      const skipped=(d.stage==='plan'&&key!=='plan'||d.stage==='write'&&key==='settle'||d.stage==='retry_settlement'&&key!=='settle')
      const duration=ms??(key===d.stage?d.elapsedMs:null)
      const requests=count??(key===d.stage?d.reqCount:null)
      add(body,'p',title+'　'+(skipped?'本次未执行':(duration==null?'耗时未记录':duration+' ms')+'　'+(requests==null?'次数未记录':requests+' 次')))
    }
    if(d.failureCategory)add(body,'p',d.failureCategory,'danger')
    add(fold(body,'调试摘要'),'p',publicProjection(snapshot.save)(d.summary)||'未记录')
    button(body,'反馈此操作',()=>{session.log=d;return go('feedback')})
  }
  choose.onchange()
}

export function simulate(snapshot,{input,beat,prose,groups}){
  const session=snapshot.preview(input)
  const menu=createPlannerMenu(session.plannerTools,session.buildSelectionContext(),session.mem.archive,
    session.panelInput?.().groups??[],session.worldRules)
  const first=menu.current()
  const selected=menu.select({groups})
  if(!selected.accepted)throw Error(selected.error)
  const plan=menu.current(),presentNpcIds=snapshot.save.presentNpcIds??[]
  const preview={
    选择工具组:{system:first.systemPrompt,user:first.userContent,tools:first.tools},
    正式规划:{system:plan.systemPrompt,user:session.buildPlanningUserMessage(),tools:plan.tools}
  }
  const handoff={elapsedSeconds:0,scene:{presentNpcIds},refs:{characters:presentNpcIds.map(id=>({id,fields:['appearance','manner']}))},
    beats:[{order:1,summary:beat}],stopAt:'等待玩家回应'}
  const outcome=session.execPlannerTool('submit_plan_handoff',structuredClone(handoff))
  if(!outcome.accepted)return {...preview,交接未通过:outcome.error}
  preview.场记=handoff
  preview.正文简报=input+'\n\n'+session.getGeminiBriefText()
  try{preview.变量核验={system:PLAN_D_SETTLEMENT_PROMPT,user:session.buildSettlementUserMessage(prose),tools:PLAN_D_SETTLEMENT_TOOLS}}
  catch(e){preview.核验未组装=e.message}
  return preview
}
export function prompts({root,snapshot:s,session}){
  if(!s?.preview)return note(root,'请在已有确认快照的聊天中预演。')
  note(root,'基于本楼末快照，假定时间与在场人物不变。只在内存中组装，不调用模型、不执行行动、不保存。正文只含本插件的输入。')
  const input=field(root,'玩家行动',session.input??'','area'),bar=fold(root,'选用工具组'),checks=row(bar)
  const groups=plannerGroupNames.map(k=>[k,field(checks,k,false,'checkbox')])
  const beat=field(root,'模拟场记'),prose=field(root,'模拟正文','','area')
  button(root,'组装预演',()=>{
    if(!input.value.trim())throw Error('请先输入行动')
    session.input=input.value
    const result=publicProjection(s.save)(simulate(s,{input:input.value,beat:beat.value||input.value,prose:prose.value||beat.value||input.value,
      groups:groups.filter(([,el])=>el.checked).map(([k])=>k)}))
    body.replaceChildren()
    for(const [k,v] of Object.entries(result))documentText(fold(body,k,k==='选择工具组'),pretty(v))
  },'cmd primary')
  const body=add(root,'div')
}
