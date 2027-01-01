import assert from 'node:assert/strict'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
globalThis.fetch=()=>assert.fail('仅固定回包')
const root=resolve(process.argv[2])
const load=p=>import(pathToFileURL(join(root,'extension',p+'.mjs')))
const read=p=>JSON.parse(readFileSync(join(root,p+'.json')))
const {mode,release}=read('origin')
const baseline=mode==='before',integrated=process.argv.includes('--integrated')
const {verifyDisclosures}=await load('cultivation-remake/lib/memory/disclosure')
const E=await load('qa-story-r8/cases'),A=await load('qa-story-r6/stories')
const X=await load('qa-live/fixtures'),H=await load('qa-story-r3/host')
const {readMemoryBranch}=await load('cultivation-remake/lib/memory/branch')
const sample=k=>read('extension/qa-story-r8/'+k)
const json=x=>JSON.parse(JSON.stringify(x))
const inputs=sample('listener')
const han='npc_fj_04_002',li='npc_enemy_li'
const report={mode,release,turns:{},matrix:[],probes:[]}
async function replay(f,name,{raw,control}={}){
  const test=sample(name)
  assert.equal(test.order,E.orders[name])
  let index=0
  const run=await E.run(name,structuredClone(f),q=>{
    const rec=test.requests[index++]
    assert.ok(rec,'意外的额外请求')
    if(rec.stage==='write')return X.scripted([['prose',raw??test.raw]],A.presets)(q)
    assert.ok(rec.calls.length)
    const tool_calls=rec.calls.map(({tool,args},j)=>({id:'r8_'+index+'_'+j,type:'function',
      function:{name:tool,arguments:JSON.stringify(control&&rec.stage==='settle'?control:args)}}))
    return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls}}]}
  })
  const {next,evidence:e}=run
  assert.ok(!e.service)
  if(next){
    assert.ok(e.oldHashesUnchanged&&e.oldTextUnchanged&&e.row.checks.reloaded&&e.row.checks.meow)
    assert.deepEqual(e.cold.archive.slice(0,e.initial.archive.length),e.initial.archive)
  }else{
    assert.ok(!e.row.committed&&e.disk.saved.pending&&!e.disk.saved.committed)
    assert.equal(e.row.replay,'rejected')
    assert.equal(e.row.failure,'PAUSED_VALIDATION_FAILED')
    assert.equal(e.row.metrics.settlementAttempts,3)
    assert.match(e.requests.at(-1).receipt.preview,/私语和旁观动作|在场引文须明确指向本人/)
  }
  return run
}
let frame=await E.frame('quiet')
for(const key of ['quiet','reply']){
  const {next,evidence:e}=await replay(frame,key)
  assert.ok(next)
  assert.deepEqual(json(e.cold.archive),sample(key).cold.archive)
  report.turns[key]=e.cold.archive.map(x=>[x.id,x.knownBy])
  frame=next
}
const w=sample('whisper')
assert.equal(w.raw,inputs.actual)
const original=await replay(frame,'whisper')
const fault=original.evidence.requests.at(-1).receipt?.preview
const current=original.evidence.row.metrics.settlementAttempts
report.turns.whisper={committed:!!original.next,attempts:current}
if(baseline||!integrated){
  assert.ok(!original.next)
  const type=baseline?'memoryOps.updateEvents.addKnownBy':'presenceReviews'
  for(const row of original.evidence.requests.filter(r=>r.stage==='settle').slice(1)){
    const reason=JSON.parse(row.receipt.preview)
    assert.equal(reason.errors[0].path,type)
    if(!baseline)assert.match(reason.hint,/他趁着厉无常走远/)
  }
  const terminal=original.evidence.row.terminalRules
  assert.equal(terminal[0].field,baseline?'memoryOps':'presenceReviews')
  Object.assign(report.turns.whisper,{blockedBy:type,terminal,pending:original.evidence.disk.saved.pending})
}else assert.ok(original.next,fault)
// 分别核对两次真实提议。记忆检查与楼末去留均走原调用，绝不伪造在场记录。
const archive=readMemoryBranch(frame.chat).archive
const plan=w.requests.filter(r=>r.stage==='plan').at(-1).calls[0].args
const attempts=w.requests.filter(x=>x.stage==='settle')
const review=(args,body=w.raw)=>verifyDisclosures(archive,{newEvents:args.memoryOps.addEvents},H.snapshot(frame),
  body,w.order,plan.beats)
for(const attempt of attempts.slice(0,2)){
  const args=attempt.calls[0].args
  assert.deepEqual(args.memoryOps.addEvents[0].knownBy,['player',han])
  if(baseline)assert.throws(()=>review(args),/私语和旁观动作/)
  else review(args)
}
assert.deepEqual(attempts[2].calls[0].args.memoryOps.addEvents[0].knownBy,['player'])
// 留住旁人和时间从句，只换距离说法，确认真正的写入、旧楼不变和下一楼的权限。
const variant=w.raw.replace('趁着厉无常走远','趁着厉无常走到前头')
const other=await replay(frame,'whisper',{raw:variant})
assert.equal(!!other.next,!baseline)
report.turns.distance={committed:!!other.next,attempts:other.evidence.row.metrics.settlementAttempts}
if(!baseline){
  const {next,evidence:e}=integrated?original:other
  assert.equal(e.row.metrics.settlementAttempts,1)
  assert.deepEqual(json(e.cold.archive.slice(0,-1)),inputs.old)
  const event=e.cold.archive.at(-1)
  assert.equal(event.summary,w.requests.find(x=>x.stage==='settle').calls[0].args.memoryOps.addEvents[0].summary)
  assert.deepEqual(event.knownBy,['player',han])
  report.readback={source:integrated?'whisper':'distance',id:event.id,knownBy:event.knownBy}
  // 从冷读回的同一聊天，分别向两人提取三条记忆，看发送给作者的实际材料。
  for(const entry of readMemoryBranch(next.chat).archive.events)for(const id of [han,li]){
    const saved=structuredClone(next),h=X.hand(H.snapshot(saved).presentNpcIds)
    h[1].refs.events=[{id:entry.id,audience:[id],mode:'summary'}]
    const sender=X.scripted([X.select(),h,X.story('你抬眼看天，原地等了一会儿。'),X.settle()],A.presets)
    const {evidence:r}=await A.run('probe',saved,sender,A.presets,'我在原地等了一会儿。')
    const called=r.requests.find(x=>x.stage==='write')
    assert.ok(called&&r.requests.some(x=>x.stage==='plan'&&x.memory?.some(l=>l.includes(entry.id))))
    const actual=(called.memory??[]).some(l=>l.includes('调用'))
    assert.equal(actual,entry.knownBy.includes(id)&&entry.knownBy.includes('player'))
    report.probes.push({event:entry.id,id,actual})
  }
  assert.equal(report.probes.length,6)
}
const texts={原文:w.raw,明确主体:w.raw.replace('他趁着厉无常走远，略微放慢半步','沈青舟略微放慢半步'),
  仅换代词:w.raw.replace('他趁着厉无常','沈青舟趁着厉无常'),只去旁观从句:inputs.positive}
const clean=await replay(frame,'whisper',{raw:inputs.positive})
assert.ok(clean.next&&clean.evidence.row.metrics.settlementAttempts===1)
for(const row of inputs.variants){
  const {binding,scope}=row,raw=texts[binding]
  const control=inputs.controls[scope]
  assert.ok(raw&&control)
  const {next,evidence:r}=await replay(frame,'whisper',{raw,control})
  const presence=baseline?row.error?.some(x=>x.path==='presenceReviews'):
    !integrated&&['仅换代词','原文'].includes(binding)&&scope!=='厉无常'
  if(!baseline){
    if(scope==='厉无常')assert.throws(()=>review(control,raw),/私语和旁观动作/)
    else review(control,raw)
  }
  assert.equal(!!next,baseline?row.commit:scope!=='厉无常'&&!presence,binding+' '+scope)
  if(!next){
    assert.match(r.requests.at(-1).receipt.preview,presence?/在场引文须明确指向本人/:/私语和旁观动作/)
    assert.equal(r.row.terminalRules[0].field,presence?'presenceReviews':'memoryOps')
  }
  if(next)assert.deepEqual(r.cold.archive.at(-1).knownBy,control.memoryOps.addEvents[0].knownBy)
  report.matrix.push({binding,scope,commit:!!next,blockedBy:next?null:presence?'presenceReviews':'privateAudience'})
}
assert.equal(report.matrix.length,12)
console.log(JSON.stringify(report,null,2))
