import {createChronicleWorker} from '../cultivation-remake/src/chronicle.mjs'
import {memoryRows} from '../cultivation-remake/src/control-data.mjs'
import {validateProfileRoute} from '../cultivation-remake/src/transport.mjs'

// Seed one quiet synthetic exchange. The fifth live exchange then crosses the 12-floor threshold.
export function prelude({provider,body}) {
  if(provider==='gemini')return {choices:[{finish_reason:'stop',message:{role:'assistant',content:'你踏入寂静的雪谷，山径仍空着。\n<story_end/>'}}]}
  const names=body.tools.map(x=>x.function.name)
  const [name,args]=names.length===1&&names[0]==='load_tool_groups'?['load_tool_groups',{groups:[]}]:
    names.includes('submit_plan_handoff')?['submit_plan_handoff',{scene:{presentNpcIds:[]},refs:{characters:[],events:[]},
      elapsedSeconds:0,beats:[{order:1,summary:'你走进雪谷。'}],stopAt:'等待行动'}]:
      ['submit_settlement',{verdict:'OK'}]
  return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,
    tool_calls:[{type:'function',id:'qa_'+name,function:{name,arguments:JSON.stringify(args)}}]}}]}
}

// Use the same worker as the host. Schedule explicitly to await it before reloading the synthetic chat.
export async function summarize({controller,ctx,st,profile,checks}) {
  const svc=ctx.ConnectionManagerRequestService
  const worker=createChronicleWorker({st,getLiveProfile:()=>profile,
    hostSendRequest:(...args)=>svc.sendRequest(...args),enabled:()=>true,report:()=>{}})
  const prior=await controller.controlSnapshot()
  await worker.schedule(ctx.getCurrentChatId(),validateProfileRoute(profile),true)
  const current=await controller.controlSnapshot()
  const item=memoryRows(current.archive).find(r=>r.kind==='chapters')
  checks.chapter=!!item
  if(!item)return
  const value={...item.original,summary:'雪谷纪事。'+item.original.summary}
  await controller.changeControl({...current,operation:{type:'memory',id:item.id,source:item.source,value}})
  const after=await controller.controlSnapshot()
  const preview=after.preview('我看看附近。').mem.archive
  const original=JSON.stringify(prior.archive.events)
  checks.revised=preview.chapters[0].summary===value.summary&&after.archive.chapters[0].summary===item.original.summary
  checks.knowledgeIntact=JSON.stringify(preview.events)===original&&JSON.stringify(after.archive.events)===original
}
