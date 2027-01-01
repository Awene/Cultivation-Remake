import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {join} from 'node:path'
globalThis.fetch=()=>assert.fail('离线，不允许外发')
// 保留控制器的本地冲突原话，仅扩充 QA 观察器。
const hook=registerHooks({load(url,ctx,next){
  const m=next(url,ctx)
  if(!url.endsWith('/qa-live/diagnostics.mjs'))return m
  const src=Buffer.from(m.source).toString('utf8'),needle='row.localConflict=classify('
  assert.ok(src.includes(needle))
  return {...m,source:src.replace(needle,'row.localReason=result.settleOutcome.error,row.localConflict=classify(')}
}})
const E=await import('./cases.mjs')
const X=await import('../qa-live/fixtures.mjs')
const H=await import('../qa-story-r3/host.mjs')
const A=await import('../qa-story-r6/stories.mjs')
const {readMemoryBranch}=await import('../cultivation-remake/lib/memory/branch.mjs')
hook.deregister()
const read=n=>JSON.parse(fs.readFileSync(join(E.source,n+'.json')))
const plain=x=>JSON.parse(JSON.stringify(x))
const restored={},report={originals:[],visibility:[],name:[],timing:{}}

async function replay(name,{order,raw,end,fill=false,inject}={}){
  const test=read(name),p=E.parents[name]
  const f=p?structuredClone(restored[p]):await E.frame(name)
  const queue=test.requests.slice(0,end),responses=[]
  inject?.(queue)
  const send=q=>{
    const rec=queue[responses.length]
    responses.push(q)
    if(!rec){
      assert.ok(fill&&responses.length===queue.length+1,'意外需要更多响应')
      return X.scripted([X.settle()],A.presets)(q)
    }
    if(rec.stage==='write')return X.scripted([['prose',raw??test.raw]],A.presets)(q)
    assert.ok(rec.calls.length&&!rec.calls.some(t=>t.invalidArguments))
    const tool_calls=rec.calls.map(({tool,args},j)=>({id:'r7_'+responses.length+'_'+j,type:'function',function:{name:tool,arguments:JSON.stringify(args)}}))
    return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls}}]}
  }
  const run=order?await A.run(name,f,send,A.presets,order):await E.run(name,f,send)
  const w=responses.find(r=>r.provider==='gemini')
  const wtext=w.body.messages.filter(t=>t.role==='user').at(-1)?.content??''
  const sample=wtext.split('\n').filter(t=>/本名|简短报|简短答|小时|时辰/.test(t)).map(t=>t.trim().slice(0,160)).slice(-5)
  return {...run,sample}
}
for(const name of new Set(read('ledger').requests.map(r=>r.name))){
  const x=read(name)
  const {evidence:e,next,sample}=await replay(name)
  assert.equal(e.raw,x.raw)
  assert.equal(e.row.failure,x.row.failure)
  assert.equal(e.row.committed,x.row.committed)
  assert.equal(e.requests.length,x.total)
  assert.deepEqual(plain(e.disk.saved),x.disk.saved)
  if(next){
    assert.ok(e.oldTextUnchanged&&e.oldHashesUnchanged)
    assert.deepEqual(plain(e.cold),x.cold)
    assert.deepEqual(plain(e.event),x.event)
    assert.deepEqual(plain(e.panels),x.panels)
    restored[name]=next
  }
  const notes=next&&readMemoryBranch(next.chat).archive.events.filter(x=>x.note).map(x=>[x.id,x.note,x.knownBy])
  report.originals.push({name,stored:!!next,stopped:e.row.failure,local:e.row.localReason,notes,
    ...(['furnace','reveal'].includes(name)?{sample}:{})})
  console.log(name,!!next,e.row.failure??'',e.row.localReason??'')
}
assert.equal(Object.keys(restored).length,9)

async function reference(name,who,event){
  const f=structuredClone(restored[name])
  const actor=H.snapshot(f).人物[who].人物ID
  const hand=X.hand(H.snapshot(f).presentNpcIds)
  hand[1].refs.events=[{id:event,audience:[actor],mode:'summary'}]
  const scripted=X.scripted([X.select(),hand,X.story('你抬眼看天，原地等了一会儿。'),X.settle()],A.presets)
  const {evidence:e}=await A.run('probe',f,scripted,A.presets,'我在原地等了一会儿。')
  const planner=e.requests.find(r=>r.stage==='plan')?.memory?.filter(t=>t.includes(event))??[]
  const writer=e.requests.find(r=>r.stage==='write')?.memory??[]
  const result={name,who,event,planner,writer:writer.filter(m=>m.includes('调用')),rejected:e.row.rejections}
  report.visibility.push(result)
  console.log('memory',name,who,event,planner.length,result.writer.length,e.row.failure??'')
  return result
}
for(const [name,who] of [['ring','林弦'],['explain','林弦'],['reply','韩映雪'],['reply','厉无常'],['recall','林弦'],['recall','周砚']]){
  for(const e of read(name).cold.archive)await reference(name,who,e.id)
}

const orig=read('reveal')
const separated=orig.order.replace('”她愿意','”\n她愿意')
const fixedBody=orig.raw.replace('答道：“蒙面女医。”','答道：“白秋禾。”')
assert.notEqual(fixedBody,orig.raw)
const simple=fixedBody.replace(/沈青舟抬手拱了拱，开口问道：[^\n]+\s*蒙面女医站在原地，[^\n]+/,'你问蒙面女医怎么称呼。蒙面女医答道：“白秋禾。”')
assert.notEqual(simple,fixedBody)
const noEvidence=simple.replace('你问蒙面女医怎么称呼。','你问蒙面女医伤势如何。')
for(const [key,order,raw] of [
  ['换行隔开引语，正文仍用代称',separated,orig.raw],
  ['换行并只换答名',separated,fixedBody],
  ['只改问话归属',separated,fixedBody.replace('沈青舟抬手拱了拱，开口问道：“上次还没请教，你叫什么名字？”','你问蒙面女医怎么称呼。')],
  ['只改回答提示',separated,fixedBody.replace(/蒙面女医站在原地，[^\n]+/,'蒙面女医答道：“白秋禾。”')],
  ['明确短答',separated,simple],
  ['不曾问名',separated,noEvidence],
  ['提前泄名',separated,'白秋禾走来。'+simple]
]){
  // 只观察换行时沿用原核验的停机结论。替换正文时以固定 OK 作为核验正控。
  const same=raw===orig.raw
  const {evidence:e,sample}=await replay('reveal',{order,raw,end:same?undefined:-1,fill:!same})
  report.name.push({key,sample,brief:e.trace.brief,conflict:e.row.localReason,committed:e.row.committed,
    first:e.disk.first?.known,current:e.disk.current?.known,previous:e.disk.current?.prior,total:e.disk.current?.count})
  console.log(key,e.trace.brief,e.row.committed,e.row.localReason)
}
const t=read('furnace'),correct=t.raw.replace('约莫过了一个时辰','约莫过了半个时辰')
assert.notEqual(t.raw,correct)
const {evidence:ok}=await replay('furnace',{raw:correct,fill:true})
report.timing={change:'一个时辰改为半个时辰，追加固定 OK',committed:ok.row.committed,conflict:ok.row.localReason,
  initial:ok.initial.time,end:ok.cold?.time,inventory:ok.inventory,panels:ok.panels}
console.log('furnace fixed',ok.row.committed,ok.row.localReason)

const {createPlanDTurnSession}=await import('../cultivation-remake/src/slice-session.mjs')
report.control={}
for(const k of ['ring','quiet']){
  const {evidence:e,next}=await replay(k,{inject:q=>{
    const genuine=q.at(-1),wrong=structuredClone(genuine)
    const shared=wrong.calls[0].args.memoryOps.addEvents[0]
    if(k==='ring'){
      const id=shared.participants[1]
      shared.knownBy.push(id)
      shared.summary='谢云桥借魔戒隐身，把空竹匾挪到台阶另一侧，林弦只看到竹匾换了位置。'
      genuine.calls[0].args.memoryOps.addEvents.push({type:'见闻',importance:'低',keywords:['竹匾','台阶'],participants:['player',id],knownBy:['player',id],summary:'林弦发现空竹匾换了位置，自己伸手试了风向。',quote:'她刚跨出门槛，目光在台阶上顿了顿，停在那只换了位置的竹匾上。'})
    }else{
      shared.knownBy.push(X.han)
      shared.summary='沈青舟拒绝向厉无常透露昨夜暗号，韩映雪在前面走着。'
    }
    q.splice(-1,0,wrong)
  }})
  console.log(k,'injection',e.row.committed,e.row.metrics.settlementAttempts,e.requests.at(-1)?.receipt?.preview)
  const note={committed:e.row.committed,attempts:e.row.metrics.settlementAttempts,lastReceipt:e.requests.at(-1)?.receipt?.preview,cold:e.cold?.archive}
  report.control[k]=note
  if(k==='ring'&&next&&e.cold.archive.length===2){
    restored.split=next
    for(const ev of e.cold.archive)await reference('split','林弦',ev.id)
  }
}
const recall=read('recall')
const used=H.snapshot(restored.gu)
for(const variation of [false,true]){
  const s=createPlanDTurnSession(H.data,{previousStat:structuredClone(used),playerInput:recall.order})
  const args=structuredClone(recall.requests[1].calls[0].args)
  if(variation)args.beats[0].summary=args.beats[0].summary.replace('施蛊结契','结契')
  const r=s.execPlannerTool('submit_plan_handoff',args)
  report.control[variation?'omit':'original']={summary:args.beats[0].summary,accepted:r.accepted,error:r.error}
}
const twice=createPlanDTurnSession(H.data,{previousStat:structuredClone(used),playerInput:'我再对林弦使用问心蛊。'})
assert.ok(!twice.plannerTools.some(t=>t.function?.name==='use_relic'))
const retry=twice.execPlannerTool('use_relic',{step:1,op:'施蛊',targetName:'林弦'})
assert.equal(retry.accepted,false)
assert.deepEqual(twice.exportRecoveryDraft().stagedSave.天地灵宝,used.天地灵宝)
report.control.repeat=retry
console.log('history',report.control.original,report.control.omit)
assert.equal(report.originals.find(x=>x.name==='reveal').sample.some(x=>x.includes('本名是蒙面女医')),true)
assert.ok(report.name.every(x=>x.brief))
assert.deepEqual(report.name.map(t=>t.committed),[false,false,false,false,true,false,false])
const v=report.name[4]
assert.ok(v.current&&!v.first&&v.previous.includes(H.mask)&&v.total===1)
assert.ok(report.timing.committed&&report.timing.end.秒===3600)
assert.deepEqual(report.timing.inventory.map(m=>m.change),[-1,-1,2])
assert.equal(report.timing.inventory.at(-1).quality,'地')
assert.match(report.originals.find(x=>x.name==='furnace').local,/3600.+7200/)
assert.ok(!report.control.original.accepted&&report.control.omit.accepted)
for(const k of ['ring','quiet']){
  const t=report.control[k]
  assert.ok(t.committed&&t.attempts===2)
  assert.match(t.lastReceipt,/知情/)
}
for(const v of report.visibility){
  const s=v.name==='split'?report.control.ring.cold:read(v.name).cold.archive
  const id=read(v.name==='split'?'ring':v.name).cold.people[v.who].id
  const event=s.find(t=>t.id===v.event)
  assert.ok(v.planner.some(t=>t.includes(v.event)))
  assert.equal(v.writer.some(t=>t.includes(event.summary)),event.knownBy.includes(id))
}
fs.writeFileSync(process.argv[2],JSON.stringify(report,null,2)+'\n')
