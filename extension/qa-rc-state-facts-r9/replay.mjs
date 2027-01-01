import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {check} from './overlay.mjs'
const qa='4c3f43614610af0dd682463573de3788c5a0a548:extension/qa-gameplay-r8/'
const git=f=>execFileSync('git',['show',qa+f],{encoding:'utf8'})
const file=resolve(process.argv[2],'read.mjs')
assert.ok(readFileSync(file,'utf8').replace(/\r\n/g,'\n')===git('read.mjs'))
const {group,setup,replay,parent,copy,facts,han,li}=await import('../qa-gameplay-r7/cases.mjs')
const {readback}=await import(pathToFileURL(file))
check()
const events=git('natural.ndjson').trim().split(/\r?\n/).map(JSON.parse)
const source=id=>copy(events.find(e=>e.id===id))
const lastPlan=q=>q.queue.filter(([k])=>k==='submit_plan_handoff').at(-1)[1]
const falseEnd=lastPlan(source('same')).factsLocked.find(s=>s.includes('凝神'))
assert.equal(falseEnd,'沈青舟此前的凝神状态已散去。')
function cleaned(){
  const q=source('same'),p=lastPlan(q)
  p.factsLocked=p.factsLocked.filter(s=>!s.includes('凝神'))
  p.beats[0].summary=p.beats[0].summary.replace('；此际其凝神状态随之散去','')
  p.beats[0].newFacts=p.beats[0].newFacts.filter(s=>!s.includes('凝神'))
  assert.ok(!JSON.stringify(p).includes('凝神'))
  return q
}
let count=0
async function run(name,q,expected,chunks=group(q)){
  const c=await setup(q.id,q.id==='command'?await parent():undefined)
  assert.equal(c.order,q.order)
  const r=await replay(c,chunks),f=facts(c,r)
  const errors=[r.result.settleOutcome?.error,r.result.error,r.result.settleOutcome?.conflicts,r.result.conflicts,f.issues,f.rejects]
  console.log(++count,name,f.status,f.saves,r.meta?.statHash??'-')
  if(expected!=='commit'){
    assert.equal(r.committed,false)
    assert.match(JSON.stringify(errors),expected)
    return {r,f}
  }
  assert.ok(r.committed&&f.oldIntact,JSON.stringify(errors))
  const loaded=readback(copy(r.chat))
  assert.equal(loaded.statHash,r.meta.statHash)
  assert.ok(loaded.events.every(e=>e.planning))
  return {r,f,loaded}
}
// Replay the original two handoffs unchanged. There must be no writing or settlement call.
{
  const q=source('same'),parts=group(q)
  const {r,f}=await run('original-plan',q,/并未结束主角的「凝神」/,parts.slice(0,parts.findIndex(x=>x.prose)))
  assert.ok(!r.prose&&!r.brief&&!f.saves)
  const trial=JSON.parse(r.log.flatMap(x=>x.messages).find(m=>m.role==='tool'&&m.content.includes('尚未计时')).content)
  assert.ok(trial.accepted===false&&!trial.变化)
  assert.equal(trial.试算.申请秒数,60)
  assert.equal(trial.试算.预计经过秒数,60)
  assert.deepEqual(trial.试算.变化.状态结束,['凝神'])
  assert.deepEqual(trial.panelIds,['1'])
  assert.equal(trial.advance_scene.step,2)
}
for(const where of ['memory','prose']){
  const q=cleaned()
  if(where==='memory')q.queue.at(-1)[1].memoryOps.addEvents[0].summary+=falseEnd
  else{
    const p=q.queue.find(([k])=>k==='prose')
    p[1]=p[1].replace('<panel',falseEnd+'<panel')
  }
  const chunks=group(q)
  if(where==='prose')chunks.splice(chunks.findIndex(x=>x.prose)+1)
  const {f}=await run('injected-'+where,q,/并未结束主角的「凝神」/,chunks)
  assert.equal(f.status,'PAUSED_HARD_CONFLICT')
  assert.equal(f.saves,1)
}
{
  const {loaded,f,r}=await run('corrected-plan-0s',cleaned(),'commit')
  assert.deepEqual(loaded.focus,[8])
  assert.equal(f.seconds,0)
  assert.equal(loaded.gu,han)
  assert.equal(f.tools.filter(k=>k==='use_relic').length,2)
  assert.ok(f.rejects.some(x=>x.error?.includes('已使用')))
  assert.deepEqual(loaded.events.map(e=>[e.who[han],e.who[li]]),[[true,false]])
  assert.ok(!r.brief.includes(falseEnd)&&!r.next.includes(falseEnd))
}
{
  const q=cleaned()
  q.queue.find(([k])=>k==='submit_plan_handoff')[1]=lastPlan(source('same'))
  const {f,r,loaded}=await run('fix-status-on-second-handoff',q,'commit')
  assert.ok(r.log.some(x=>x.messages.some(m=>m.role==='tool'&&m.content.includes('并未结束主角的「凝神」'))))
  assert.equal(f.seconds,0)
  assert.equal(loaded.statHash,'3f9a42330f93a8fc')
  assert.equal(loaded.gu,han)
  assert.deepEqual(loaded.focus,[8])
}
{
  const {loaded,f}=await run('original-command',source('command'),'commit')
  assert.equal(f.seconds,60)
  assert.deepEqual(loaded.focus,[])
  assert.equal(loaded.statHash,'7b5a871d9d7d2a98')
}
{
  const q=source('command'),expired='静候六十秒后，沈青舟的凝神状态已散去。'
  const p=q.queue.find(([k])=>k==='prose')
  p[1]=expired+p[1]
  q.queue.at(-1)[1].memoryOps={addEvents:[{type:'见闻',summary:expired,participants:['player'],knownBy:['player'],keywords:['凝神'],importance:'中'}]}
  const {loaded,f}=await run('actual-60s',q,'commit')
  assert.deepEqual(loaded.focus,[])
  assert.equal(f.seconds,60)
  assert.ok(loaded.events.some(e=>e.summary===expired&&e.planning))
}
// Preserve the original audience and verbatim-quote checks. Only the isolated private event can pass.
{
  const q=source('change')
  const {f}=await run('original-change',q,/知情范围/)
  assert.equal(f.status,'PAUSED_VALIDATION_FAILED')
  for(const i of [1,2])q.queue.at(-1-i)[1]=copy(q.queue.at(-1)[1])
  const last=await run('unmatched-quote',q,/memoryOps\.addEvents\[1\]\.quote/)
  assert.equal(last.f.status,'PAUSED_VALIDATION_FAILED')
}
for(const word of ['原拟','本欲','错误目标']){
  const q=source('change'),ops=q.queue.at(-1)[1].memoryOps
  ops.addEvents.splice(1)
  const evt=ops.addEvents[0]
  if(word==='错误目标'){
    evt.summary=evt.summary.replace('临念改向厉无常施蛊','临念改向韩映雪施蛊')
    const {f}=await run(word,q,/本轮施用及对象须与 use_relic 实际结契回执相符/)
    assert.equal(f.status,'PAUSED_HARD_CONFLICT')
  }else{
    evt.summary=evt.summary.replace('原拟',word)
    const {loaded,f}=await run(word,q,'commit')
    assert.equal(f.seconds,0)
    assert.equal(loaded.gu,li)
    assert.deepEqual(loaded.events.map(e=>[e.who[han],e.who[li]]),[[false,true]])
    assert.equal(loaded.events[0].summary,evt.summary)
  }
}
console.log('passed',count)
