// Replay every paid response in its original group. Never call a provider.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {copy,setup,play,group,replay,parent,han,li,facts,extra} from './cases.mjs'
globalThis.fetch=()=>assert.fail('offline only')
const read=name=>readFileSync(new URL(name+'.ndjson',import.meta.url),'utf8').trim().split(/\r?\n/).map(JSON.parse)
const usage=read('usage'),events=read('natural'),base=await parent(),out=[]
const sum=(a,k)=>a.reduce((n,x)=>n+x[k],0)
let before=0
for(const [n,x] of usage.entries()){
 assert.equal(x.seq,n+1)
 assert.equal(x.prior,before)
 assert.equal(x.hold,2500000)
 assert.ok(x.prior+x.hold<=5000000&&x.limit>0&&x.limit<=4096&&x.bytes>0&&x.bytes<=300000)
 assert.ok((1100000*2+x.limit*8)*11<=x.hold*10)
 assert.equal(x.requested,'deepseek-flash')
 assert.equal(x.served,x.requested)
 assert.equal(x.status,200)
 assert.match(x.fingerprint,/^[\da-f]{32}$/)
 for(const k of ['requestHash','requestId','responseId'])assert.match(x[k],/^[\da-f]{16}$/)
 assert.ok(x.input>0&&x.input<=1100000&&x.cached>=0&&x.cached<=x.input&&x.output>0&&x.output<=x.limit)
 assert.equal(x.finish,'tool_calls')
 assert.equal(x.reasoning,0)
 assert.equal(x.upper,Math.ceil((x.input*2+x.output*8)*11/10))
 assert.ok(x.upper<=x.hold)
 before+=x.upper
}
assert.deepEqual([usage.length,before],[26,770545])
assert.deepEqual(events.map(x=>x.id),[...new Set(usage.map(x=>x.id))])
for(const event of events){
 const {id,order,queue}=event,c=await setup(id,id==='command'?base:undefined)
 const charges=usage.filter(x=>x.id===id),groups=group(event)
 assert.equal(order,c.order)
 assert.ok(charges.length<=14)
 assert.deepEqual(groups.filter(g=>g.tools).map(x=>x.seq),charges.map(x=>x.seq))
 const r=await replay(c,groups),f=facts(c,r),e=extra(c,r)
 assert.deepEqual(r.log.map(x=>x.stage),charges.map(x=>x.stage))
 const observed=copy({...f,extra:e,offered:event.stages.some(s=>s.offered),briefFreedom:e.briefFreedom})
 assert.deepEqual(observed,{...event.outcome,order},id)
 const proof={id,status:f.status,committed:r.committed,saves:r.step,verify:charges.filter(x=>x.stage==='verify').length,
   seq:[charges[0].seq,charges.at(-1).seq],counts:Object.fromEntries(['input','output','cached','upper'].map(k=>[k,sum(charges,k)]))}
 if(id==='change'){
   const h=queue.find(([k])=>k==='submit_plan_handoff')[1]
   const known=r.events.filter(x=>x.knownBy.includes(han))
   assert.equal(f.relic.受蛊人,li)
   assert.deepEqual(e.receipts.map(x=>x.target),[li])
   assert.ok(f.oldIntact&&e.alive&&r.committed&&e.nextHas.every(Boolean))
   assert.ok(r.brief.includes(h.visibilityGuards[0])&&known[0].summary.includes('问心蛊'))
   const exposed=r.next.split('\n').find(x=>x.includes(known[0].summary))
   assert.ok(exposed.includes(han))
   Object.assign(proof,{guard:h.visibilityGuards,briefUsesGuard:true,beatAudience:h.beats[0].observableBy,
    known:known.map(({summary,participants,knownBy})=>({summary,participants,knownBy})),next:exposed})
 }else{
   assert.equal(r.committed,false)
   if(id==='forge'){
     assert.deepEqual(e.late.map(x=>x.seconds),[7200,3600])
     assert.deepEqual(e.receipts.filter(x=>x.product).map(({product:p})=>[p.materials,p.quantity,p.quality,p.skills,p.bonus.预算加成]),
       [[2,2,'天',9,50],[3,6,'地',14,50]])
     assert.ok(!r.step&&!r.prose&&f.rejects.at(-1).error.includes('3600 秒')&&f.issues[0].includes('7200 秒'))
   }
   if(id==='same'){
     assert.deepEqual(e.receipts.filter(x=>x.target).map(x=>x.target),[han])
     assert.ok(!r.step&&!r.prose&&f.rejects.some(x=>x.error?.includes('已使用'))&&f.issues[0].includes('refs.characters'))
   }
   if(id==='command'){
     assert.ok(base.next.includes('在场·厉无常')&&base.after.presentNpcIds.includes(li)&&!base.after.战况)
     assert.ok(!event.stages.some(x=>x.offered))
     assert.equal(f.status,'PAUSED_HARD_CONFLICT')
     const hand=queue.findLast(([k])=>k==='submit_plan_handoff')[1]
     assert.ok(hand.factsLocked.some(x=>x.includes('被制住')))
     const actor=base.after.人物.厉无常
     Object.assign(proof,{before:{present:base.after.presentNpcIds,activeBattle:!!base.after.战况,
      effects:[...actor.资源池.常规状态,...actor.资源池.战斗状态].map(x=>x.名称),events:base.events.map(x=>x.summary)},
      claimed:hand.factsLocked.at(-1),inWriter:r.brief.includes(hand.factsLocked.at(-1)),
      blockedBy:queue.at(-1)[1].verdict,issues:f.issues})
   }
 }
 out.push(proof)
 console.log(id,f.status,proof.counts.upper)
}
const result={currency:'CNY microyuan',geminiUSD:0,upper:before,remaining:5000000-before,held:0,requests:usage.length,
 totals:Object.fromEntries(['input','output','cached','reasoning'].map(k=>[k,sum(usage,k)])),cases:out}
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(result,null,2)+'\n',{flag:'wx'})
console.log('R7 responses reproduced; this checks fidelity, not release readiness.')
