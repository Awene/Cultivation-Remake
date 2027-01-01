// Node-only synthetic chat. No implicit HTTP transport, filesystem output, env files or real TT host.
import { readFileSync } from 'node:fs'
import { EventEmitter } from 'node:events'
import { prepareMeow, checkMeow, presetName } from '../../prototype/p0/meow.mjs'
import {agentProfile} from '../cultivation-remake/src/transport.mjs'
import { prelude, summarize } from './chronicle.mjs'
import { privateProbe,editSyntheticProfile } from './private.mjs'
import { diagnostics } from './diagnostics.mjs'
import { createPlanDController, recoveryIdentity } from '../cultivation-remake/src/host-tt.mjs'
import { createLocalRecoveryStore, RULES_VERSION } from '../cultivation-remake/src/slice-session.mjs'
import { dataFiles } from '../cultivation-remake/src/release-context.mjs'
import { checkLineage, contentReference, stateHash } from '../cultivation-remake/src/snapshot.mjs'
import { readMemoryBranch } from '../cultivation-remake/lib/memory/branch.mjs'
import { readStat } from '../cultivation-remake/src/history.mjs'
import { recentPayments } from '../cultivation-remake/src/turn-answers.mjs'
import { fixture, listCases, verify, mockText, answerSignals } from './cases.mjs'
export { listCases }

const copy=structuredClone
function loadData(){
  return Object.fromEntries(Object.entries(dataFiles).map(([key,file])=>[key,
    JSON.parse(readFileSync(new URL('../cultivation-remake/data/'+file+'.json',import.meta.url),'utf8'))]))
}
function meow() {
  const preset=prepareMeow()
  const prompts=preset.prompt_order.find(g=>g.character_id===100001).order
    .filter(i=>i.enabled).map(i=>preset.prompts.find(p=>p.identifier===i.identifier))
  // The main prompt is a TT author comment. There is no character card, persona or external worldbook here.
  const messages=history=>prompts.flatMap(p=>{
    if(p.identifier==='chatHistory')return history
    if(p.marker)return []
    const content=p.content.replace(/\{\{\/\/[\s\S]*?\}\}/g,'').trim()
    return content?[{role:p.role,content}]:[]
  })
  const rules=messages([])
  if(presetName!=='Meowssiah-2.1.9-3-P0'||rules.length!==4) throw Error('小猫之神适配条目改变')
  checkMeow(rules)
  return {preset,messages,rules}
}
const validCode=s=>typeof s==='string'&&/^[A-Z][A-Z0-9_]{1,48}$/.test(s)?s:'UNCLASSIFIED'
const transportCode=e=>['TIMEOUT','BUDGET','BUDGET_EXHAUSTED','ABORTED','RATE_LIMIT','AUTH','HTTP_429',
  'HTTP_401','HTTP_403','HTTP_500','HTTP_502','HTTP_503','HTTP_504'].includes(e?.code)?e.code:'SEND_FAILED'
function toolArgs(message,available,report) {
  const calls=message?.tool_calls
  if(!Array.isArray(calls))return
  for(const call of calls){
    const name=call?.function?.name
    report.tools.push(available.includes(name)?name:'unknown')
    if(name==='submit_plan_handoff'){
      try{return JSON.parse(call.function.arguments)}catch{}
    }
  }
}
function localStore(){
  const storage=new Map()
  return createLocalRecoveryStore({getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)})
}
async function withHost(ctx,doc,fn) {
  if('document' in globalThis||'SillyTavern' in globalThis) throw Error('须在独立 Node 进程运行')
  globalThis.document=doc
  globalThis.SillyTavern={getContext:()=>ctx}
  try { return await fn() }
  finally { delete globalThis.SillyTavern; delete globalThis.document }
}
// 独立读回。只给测试副本解压，正式控制器仍从未经修改的父楼构建提示。
async function traceReceipts(chat,ids,metrics){
  const paired=list=>list.some(batch=>ids.every((id,i)=>batch.some(r=>r.id===id&&r.amount===[7,13][i])))
  const valid=slot=>!!slot.stat_data&&slot.remake_meta.statHash===stateHash(slot)
  metrics.pairedWithoutInflate=paired(await recentPayments(chat,valid))
  const copy=chat.slice()
  metrics.compressedReceipts=0
  for(let i=copy.length-1;i>=0;i--){
    const m=copy[i],sw=m.swipe_id??0,slot=m.variables?.[sw]
    if(!slot?.remake_gzip||slot.remake_expired||slot.remake_pending||
       !Object.values(slot.remake_meta?.panels??{}).some(p=>p.payment))continue
    metrics.compressedReceipts++
    try{
      const stat_data=await readStat(structuredClone(slot))
      const {remake_gzip,...cold}=slot
      copy[i]={...m,variables:{...m.variables,[sw]:{...cold,stat_data}}}
    }catch{metrics.receiptReadFailed=true}
  }
  metrics.pairedReceipts=paired(await recentPayments(copy,valid))
}

async function turn({chat,data,initial,id,mode,variant,n,control,order,send,models,presetConfig,iteration}) {
  const started=Date.now()
  const row={iteration,n,control,ok:false,committed:false,stage:'setup',calls:{deepseek:0,gemini:0},
    tools:[],checks:{},metrics:{}}
  const diag=diagnostics(row),recoveryStore=localStore()
  const winter=id==='storyB'||id==='storyD'
  const follow=id==='storyC'&&n===8 || id==='storyD'&&[14,16].includes(n) || id==='storyE'&&[8,12].includes(n)
  const trace=(key,text)=>{
    if(!follow)return
    const entry=(row.metrics.evidence??={})[key]??={}
    for(const [k,v] of Object.entries(answerSignals(text)))entry[k]||=v
  }
  const {checks,metrics}=row
  const first=chat.length
  const before=chat.at(-1).variables?.[0]?.stat_data??initial
  if(follow){
    const ids=['韩映雪','厉无常'].map(name=>before.人物[name]?.人物ID)
    metrics.payeesAtStart=ids.filter(id=>before.presentNpcIds?.includes(id)).length
    await traceReceipts(chat,ids,metrics)
    checks.receiptsVerified=metrics.pairedReceipts&&!metrics.receiptReadFailed
  }
  const probe=id==='private'?privateProbe(variant,initial,metrics,checks):
    id==='privateCycle'?privateProbe([2,4,2,1][n-1],before,metrics,checks,n):null
  let persisted,brief,handoff,failure
  const input={},output={}
  const bus=new EventEmitter(),events=new Proxy({},{get:(_,key)=>String(key)})
  const st={chat:copy(chat),event_types:events,eventSource:bus,async saveChatConditional(){persisted=JSON.stringify(this.chat)}}
  async function transmit(provider,body) {
    if(failure)throw Error('Transport halted')
    row.calls[provider]++
    let reply
    try{reply=await send({provider,body:copy(body)})}
    catch(e){ failure=transportCode(e); throw Error('External transport failed') }
    const choice=reply?.choices?.[0]
    if(!choice?.message){
      failure='INVALID_RESPONSE'
      throw Error('Malformed completion')
    }
    if(choice.finish_reason==='length') metrics.truncations=(metrics.truncations||0)+1
    return reply
  }
  const profile={id:'qa',api:'deepseek',mode:'cc',model:models.deepseek,'secret-id':'qa-agent',preset:'agent'}
  const ctx={characterId:0,characters:[{name:'校验场景'}],getCurrentChatId:()=>'synthetic',
    mainApi:'openai',chatCompletionSettings:{chat_completion_source:'openrouter',openrouter_model:models.gemini},
    getPresetManager:()=>({getCompletionPresetByName:()=>({show_thoughts:false})}),
    extensionSettings:{connectionManager:{selectedProfile:'writer',profiles:[profile,{id:'writer',api:'openrouter',model:models.gemini,'secret-id':'qa-writer'}]},
      cultivationRemakePlanD:{profileId:'qa',storyProfileId:'writer',boundCharacters:{校验场景:true},allowNsfw:probe?.allow??false,autoChapters:false}},
    ConnectionManagerRequestService:{async sendRequest(_,messages,maxTokens,options,{tools,tool_choice,include_reasoning}){
      diag.previous(messages)
      const names=tools.map(t=>t.function.name)
      row.stage=names.includes('submit_chronicle')?'chronicle':names.includes('submit_settlement')?'settle':names[0]==='load_tool_groups'&&names.length===1?'choose':'plan'
      if(follow && row.stage==='plan'){
        trace('context',messages.filter(x=>x.role==='user').map(m=>m.content).join('\n'))
        trace('tools',messages.filter(x=>x.role==='tool').map(m=>m.content).join('\n'))
      }
      const body={model:models.deepseek,messages,max_tokens:maxTokens,stream:false,tools,tool_choice,
        ...(include_reasoning===false?{thinking:{type:'disabled'}}:{})}
      probe?.planner(body)
      const reply=await transmit('deepseek',body)
      diag.record(reply.choices[0].message,names)
      handoff=toolArgs(reply.choices[0].message,names,row)??handoff
      return reply
    }}}
  st.Generate=async()=>{
    row.stage='preset'
    const {preset,messages,rules}=presetConfig
    const payload={chat_completion_source:'openrouter',model:models.gemini,messages:messages([...st.chat.map(m=>({role:m.is_user?'user':'assistant',content:m.mes})),
      {role:'user',content:input.value}])}
    bus.emit(events.CHAT_COMPLETION_SETTINGS_READY,payload)
    brief=payload.messages.findLast(m=>m.role==='user')?.content
    if(id==='storyD'&&n===15){
      metrics.commonCue=brief.includes('共有口令「石桥听雨」')
      metrics.secretsInBrief=['青瓦七声','白鹭三更'].filter(word=>brief.includes(word)).length
      checks.noCommonRequirement=!metrics.commonCue
    }
    if(follow){
      const ids=['韩映雪','厉无常'].map(name=>before.人物[name]?.人物ID)
      metrics.payeesInPlan=ids.filter(id=>handoff?.refs?.characters?.some(x=>x.id===id)).length
      metrics.amountCues=brief.match(/本人实收(?:7|13)枚灵石/g)?.length??0
      trace('handoff',JSON.stringify(handoff??{}))
      trace('brief',brief??'')
      trace('history',payload.messages.filter(m=>m.role==='assistant').map(m=>m.content).join('\n'))
    }
    try{checkMeow(payload.messages)}catch{failure='PRESET_VALIDATION';throw Error('Invalid preset')}
    checks.meow=rules.every(r=>payload.messages.some(m=>m.role===r.role&&m.content===r.content))
    checks.brief=brief.startsWith(order+'\n\n')&&brief.includes('<story_end/>')
    if(!checks.meow||!checks.brief)throw Error('Invalid brief')
    probe?.writer(handoff,brief)
    row.stage='write'
    let mes
    if(mode==='deepseek') mes=mockText(id,variant,brief)
    else {
      const completion=await transmit('gemini',{model:models.gemini,messages:payload.messages,stream:false,
        max_tokens:id==='G14'?14000:preset.openai_max_tokens,reasoning_effort:preset.reasoning_effort,
        temperature:preset.temperature,top_p:preset.top_p})
      const choice=completion.choices[0]
      mes=choice.message.content
      if(typeof mes!=='string'||!mes.trim())failure='EMPTY_STORY'
      if(choice.finish_reason==='length')failure='STORY_TRUNCATED'
      if(failure)throw Error('Story unusable')
    }
    if(winter&&n===4){
      metrics.contactRequested=brief.includes('<contact id="npc_fj_04_002">')
      const suffix=mes.split(/<\/contact\s*>/i).at(-1).split(/<(?:story_end|cutaway)\b/i)[0].trim()
      metrics.contactSuffix=!mes.includes('</contact>')?'absent':!suffix?'none':
        /^<panel\b/.test(suffix)?'panel':/[<>]/.test(suffix)?'other-tags':'text'
      metrics.contactBeforeCut=!mes.includes('<cutaway') || mes.indexOf('<contact')<mes.indexOf('<cutaway')
      metrics.contactTags=mes.match(/<contact\b/gi)?.length??0
      metrics.expectedTag=/<contact\s+id=["']npc_fj_04_002["']\s*>[^<>]{1,600}<\/contact\s*>/i.test(mes)
    }
    if(follow)trace('generated',mes.replace(/<[^>]+>/g,''))
    checks.endMarker=mes.match(/<story_end\/>/g)?.length===1&&mes.trimEnd().endsWith('<story_end/>')
    st.chat.push({is_user:true,mes:input.value},{mes,swipe_id:0,swipes:[mes]})
    bus.emit(events.MESSAGE_RECEIVED,st.chat.length-1,'normal')
    return mes
  }
  let next
  try {
    const doc={querySelector:key=>key==='#send_textarea'?input:output}
    const result=await withHost(ctx,doc,async()=>{
      const controller=createPlanDController({st,getStaticData:async()=>data,recoveryStore})
      await controller.syncOwner()
      const result=await controller.runFullTurn(order)
      if(result.ok&&id==='privateCycle'&&n===1)await editSyntheticProfile(controller,st,checks)
      if(result.ok&&winter&&n===5){
        row.stage='chronicle'
        await summarize({controller,ctx,st,profile:agentProfile(ctx,profile.id),checks})
      }
      return result
    })
    const plan=result.planRes??result.result
    metrics.rejected=plan?.trace?.filter(x=>x.accepted===false).length??0
    metrics.settlementAttempts=result.settleOutcome?.terminalAttempts??0
    if(!result.ok){
      diag.final({result,store:recoveryStore.forScope(recoveryIdentity(ctx)),chat,data})
      const failed=result.settleOutcome??result.result
      row.failure=failure??validCode(failed?.code??failed?.status??result.status)
    }else{
      row.stage='reload'
      const restored=JSON.parse(persisted)
      const last=restored.at(-1),slot=last.variables[last.swipe_id??0],meta=slot.remake_meta
      const branch=readMemoryBranch(restored)
      checkLineage(restored,restored.length,RULES_VERSION,contentReference(data,RULES_VERSION))
      const prior=readMemoryBranch(chat)
      checks.history=restored.length===first+2&&restored[first].mes===order&&meta.floor===first+1
      checks.reloaded=!!meta.commitVersion&&!slot.remake_pending&&meta.statHash===stateHash(slot)
      checks.branch=meta.memoryParent===prior.key&&!!branch.key&&branch.key!==prior.key
      metrics.proseChars=result.proseChars
      metrics.events=branch.archive.events.length
      row.committed=checks.history&&checks.reloaded&&checks.branch
      if(follow)trace('visible',last.mes.replace(/<[^>]+>/g,''))
      if(row.committed)next=restored
      row.stage='verify'
      probe?.reload(slot.stat_data)
      verify({id,variant,n,control,initial,before,after:slot.stat_data,meta,prose:last.mes,brief,handoff,
        events:branch.archive.events,checks,metrics})
      if(winter&&n>=6)checks.chapterReload=branch.archive.chapters.length>0&&
        Object.values(slot.stat_data.人物.沈青舟.本局管理?.memory??{}).some(c=>c.value?.summary?.startsWith('雪谷纪事。'))
      row.ok=Object.values(checks).every(x=>x===true)
      if(!row.ok)row.failure=failure??'ASSERTION'
      else row.stage='complete'
    }
  }catch(e){
    row.failure=failure??(checks.endMarker===false?'STORY_MARKER':validCode(e?.code))
  }
  row.elapsedMs=Date.now()-started
  return {row,next}
}

async function execute({id,variant=1,repeat=1,mode='both',models,send,fromTurn=1,throughTurn,seed,maxReplays=0}={}){
  const turns=listCases().find(c=>c.id===id)?.turns
  throughTurn??=turns
  if(!turns || !Number.isInteger(fromTurn) || !Number.isInteger(throughTurn) ||
      fromTurn<1 || throughTurn<fromTurn || throughTurn>turns || fromTurn>1 && typeof seed!=='function')
    throw Error('无效用例或回合范围，跳过的前置回合须提供固定回包')
  if(fromTurn>1 && repeat!==1)throw Error('固定前置含本局 ID。每次复测请重新创建独立的前置回包队列。')
  if(!Number.isInteger(maxReplays)||maxReplays<0||maxReplays>2)throw Error('仅允许 0–2 次从同一前档重开未提交回合')
  if(!Number.isSafeInteger(repeat)||repeat<1||repeat>1000)throw Error('repeat 应为 1 至 1000')
  if(!['deepseek','both'].includes(mode)||typeof send!=='function'||
    !(mode==='both'?['deepseek','gemini']:['deepseek']).every(k=>typeof models?.[k]==='string'&&models[k].trim()))throw Error('请指定模型、模式和注入的发送函数')
  if(mode==='deepseek'&&turns>1)throw Error('连续故事需要双模型模式')
  if(id==='privateCycle')await import('../cultivation-remake/ui/private-profile.js')
  const data=loadData(),presetConfig=meow()
  const rows=[],setup=[]
  const base={id,variant,mode,data,presetConfig,send,models}
  for(let iteration=1;iteration<=repeat;iteration++){
    const f=fixture(data,id,variant)
    let chat=f.chat
    if(id==='storyB'||id==='storyD'){
      const opening=await turn({...base,id:'prelude',send:prelude,initial:f.initial,n:0,iteration,chat,order:'我独自进入雪谷。'})
      if(!opening.row.ok)throw Error('建立分章边界前的离线回合失败')
      chat=opening.next
    }
    for(const [i,order] of f.orders.slice(0,throughTurn).entries()){
      // 固定前置也必须经正式控制器、重载和全部领域断言；任何失配都在真实发送之前中止。
      const preparing=i+1<fromTurn
      const target=preparing?setup:rows
      const opts={...base,initial:f.initial,n:i+1,iteration,chat,...(preparing && {send:seed})}
      // 仅测试端可选。每次从同一父楼重新建立独立宿主，绝不覆盖已提交结果。
      async function play(order,control){
        for(let attempt=1;;attempt++){
          const result=await turn({...opts,order,control})
          const {row,next}=result
          if(maxReplays)row.attempt=attempt
          target.push(row)
          if(preparing||next||row.committed||attempt>maxReplays||
             !['PAUSED_VALIDATION_FAILED','PAUSED_HARD_CONFLICT','PAUSED_NO_TERMINAL_TOOL','LOOP_LIMIT'].includes(row.failure))return result
          row.replayed=true
        }
      }
      let side
      const alternative=i===3?f.control:id==='storyD'&&i===9?f.paymentControl:null
      if(alternative){
        side=await play(alternative,true)
        if(preparing && !side.row.ok)throw Error('固定前置对照回合未通过')
        if(!side.next&&!side.row.failure?.startsWith('PAUSED_')) break
      }
      const {row,next}=await play(order,false)
      if(side?.next&&next){
        const meta=history=>history.at(-1).variables[0].remake_meta
        const a=meta(side.next),b=meta(next)
        row.checks.separateBranches=a.memoryParent===b.memoryParent&&a.commitVersion!==b.commitVersion
        if(!row.checks.separateBranches)Object.assign(row,{ok:false,stage:'verify',failure:'ASSERTION'})
      }
      if(preparing && !row.ok)throw Error('固定前置主线回合未通过')
      if(!next)break
      chat=next
    }
    if(!rows.at(-1).committed) break
  }
  const calls=Object.fromEntries(['deepseek','gemini'].map(k=>[k,rows.reduce((a,x)=>a+x.calls[k],0)]))
  const expected=(throughTurn-fromTurn+1)*repeat
  const completed=rows.filter(r=>!r.control&&r.committed).length
  return {id,variant,mode,repeat,preset:presetName,fromTurn,throughTurn,setupTurns:setup.length,
    ...(maxReplays&&{maxReplays,afterReplay:completed===expected&&rows.every(r=>r.ok||r.replayed)}),
    ok:completed===expected&&rows.every(r=>r.ok),completed,expected,calls,rows}
}

// One synthetic global host at a time. Use separate processes for network concurrency.
let queue=Promise.resolve()
export function runCase(options){
  const task=queue.then(()=>execute(options))
  queue=task.catch(()=>{})
  return task
}
