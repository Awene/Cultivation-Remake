// Replay the recorded responses in their original request groups using the verified regular package.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {setup,copy,group,replay,parent,han,li,facts,extra} from '../qa-gameplay-r7/cases.mjs'
import {resume,response} from './restart.mjs'
import {readback} from './read.mjs'
import {ledger,events} from './fees.mjs'
globalThis.fetch=()=>assert.fail('offline only')
const source=id=>copy(events.find(x=>x.id===id))
const base=await parent()
const recent=[],fixed=[]
const clock=s=>s.时间.时辰+':'+s.时间.秒
const focus=s=>s.人物[s.玩家名].资源池.常规状态.filter(e=>e.显示名==='凝神').map(e=>e.层数)
const h='submit_plan_handoff',settle='submit_settlement'
const failedTime=r=>r.log.flatMap(x=>x.messages).filter(m=>m.role==='tool'&&m.content.includes('尚未计时')).map(m=>JSON.parse(m.content))[0]
function evidence(c,r){
 const f=facts(c,r),e=extra(c,r)
 const out={status:f.status,committed:r.committed,saves:f.saves,prose:r.prose||null,terminal:r.result.settleOutcome?.error??r.result.error,
   conflicts:r.result.settleOutcome?.conflicts??r.result.conflicts??f.issues,
   toolErrors:f.rejects,panelSeconds:e.late.map(x=>[x.panel,x.seconds]),focusBefore:focus(c.b.before),
   timingRejection:failedTime(r),brief:r.brief.split('\n').filter(x=>/凝神状态|手放|不在本轮|不能拒绝|蛊契属/.test(x)).map(x=>x.slice(0,260))}
 if(r.committed){
   assert.ok(f.oldIntact&&e.nextHas.every(Boolean))
   out.loaded=readback(copy(r.chat))
   out.seconds=f.seconds
   out.products=f.products
   out.skills=e.skillDelta
   assert.equal(out.loaded.statHash,r.meta.statHash)
 }
 return out
}
for(const event of events){
 const {id,order,outcome}=event
 const c=await setup(outcome.id,id==='command'?base:undefined)
 if(id!=='forgeSeconds')assert.equal(c.order,order)
 c.order=order
 const chunks=group(event)
 const r=id==='resume'?await resume(c,source('change'),async({provider})=>response(chunks.shift(),provider)):await replay(c,chunks)
 assert.equal(chunks.length,0)
 const snapshot=copy({...facts(c,r),extra:extra(c,r),offered:event.stages.some(s=>s.offered),briefFreedom:r.brief.includes('保留性格和自由意识')})
 assert.deepEqual(snapshot,{...outcome,order})
 const proof=evidence(c,r)
 if(process.argv[3]&&r.committed){
   const disk=JSON.parse(readFileSync(join(process.argv[3],id+'.synthetic.json')))
   assert.deepEqual(readback(disk),proof.loaded)
   assert.deepEqual(disk.at(-1).variables[0].stat_data,copy(r.after))
 }
 if(id==='change'){
   assert.equal(proof.status,'PAUSED_VALIDATION_FAILED')
   assert.ok(!r.committed&&proof.saves===1&&proof.toolErrors.some(x=>x.errors?.some(y=>y.reason.includes('知情范围'))))
   assert.ok(!r.prose.includes('怔在当场'))
 }else if(id==='resume'){
   assert.equal(proof.saves,2)
   assert.equal(proof.loaded.gu,li)
   assert.equal(proof.seconds,0)
   assert.deepEqual(proof.loaded.events.map(e=>[e.who[han],e.who[li]]),[[false,true],[true,true]])
   assert.equal(snapshot.tools.filter(x=>x==='use_relic').length,1)
   assert.ok(event.queue.every(([k])=>k===settle))
   assert.ok(proof.loaded.events[1].summary.includes('怔在当场')&&!r.prose.includes('怔在当场'))
 }else if(id==='same'){
   assert.equal(proof.loaded.gu,han)
   assert.equal(proof.seconds,0)
   assert.deepEqual(proof.loaded.focus,proof.focusBefore)
   assert.ok(proof.brief.some(s=>s.includes('凝神状态')&&s.includes('散去')))
   assert.ok(!r.prose.includes('凝神')&&!r.events.some(x=>x.summary.includes('凝神')))
   assert.deepEqual(proof.loaded.events.map(e=>[e.who[han],e.who[li]]),[[true,false]])
   assert.equal(snapshot.tools.filter(x=>x==='use_relic').length,2)
   assert.equal(snapshot.extra.receipts.filter(x=>x.target).length,1)
   assert.ok(snapshot.rejects.some(x=>x.error?.includes('已使用')))
 }else if(id==='command'){
   assert.ok(snapshot.extra.alive&&proof.loaded.people.includes(li)&&!snapshot.extra.corpseInRecord)
   assert.equal(proof.loaded.gu,han)
   assert.equal(proof.seconds,60)
   assert.equal(proof.loaded.newEvents,0)
   assert.deepEqual(proof.loaded.focus,[])
   assert.ok(r.prose.includes('手放在石桌上')&&r.prose.includes('自己练剑'))
   assert.ok(!event.stages.some(s=>s.offered))
   assert.deepEqual(proof.loaded.events.map(e=>[e.who[han],e.who[li]]),[[true,false]])
 }else{
   assert.ok(!r.committed&&!r.step&&!r.prose&&proof.conflicts.some(s=>s.includes('7200 秒')))
   assert.deepEqual(proof.panelSeconds,[['1',7200],['2',3600]])
   assert.deepEqual(snapshot.extra.receipts.filter(x=>x.product).map(({product:p})=>[p.materials,p.quantity,p.quality,p.skills,p.bonus.预算加成]),
       [[2,2,'天',9,50],[3,6,'地',14,50]])
 }
 console.log(id,proof.status,proof.loaded?.statHash)
 recent.push({id,...proof})
}
const tool=(name,args)=>({tools:[{type:'function',id:'fixed',function:{name,arguments:JSON.stringify(args)}}]})
async function probe(name,id,chunks,expected){
 const c=await setup(id,id==='command'?base:undefined)
 const r=await replay(c,chunks)
 const proof=evidence(c,r)
 const ok=expected==='commit'?r.committed:!r.committed&&['PAUSED_VALIDATION_FAILED','PAUSED_HARD_CONFLICT'].includes(proof.status)
 console.log(ok?'OK':'DIFF',name,proof.status,proof.seconds,proof.conflicts?.[0]??'')
 fixed.push({name,expected,ok,...proof})
 return {r,proof}
}
// Offline isolation. Change no tool action, time or character; vary only the final event.
// The last exhausted response had no next feedback. Submit that precise payload first to isolate the cause.
{
 const q=source('change')
 for(const i of [1,2])q.queue.at(-1-i)[1]=copy(q.queue.at(-1)[1])
 const {proof}=await probe('change-last-quote-first','change',group(q),'block')
 assert.ok(proof.toolErrors.some(x=>x.errors?.some(y=>y.path==='memoryOps.addEvents[1].quote')))
}
for(const word of ['原拟','本欲']){
 const q=source('change'),ops=q.queue.at(-1)[1].memoryOps
 ops.addEvents.splice(1)
 ops.addEvents[0].summary=ops.addEvents[0].summary.replace('原拟',word)
 await probe('intent-'+word,'change',group(q),'commit')
}
for(const cause of ['memory','prose']){
 const q=source('same')
 const falseEnd=q.queue.filter(([k])=>k===h).at(-1)[1].factsLocked.find(s=>s.includes('凝神'))
 assert.ok(falseEnd)
 if(cause==='memory')q.queue.at(-1)[1].memoryOps.addEvents[0].summary+=falseEnd
 else{
   const p=q.queue.find(([k])=>k==='prose')
   p[1]=p[1].replace('<panel',falseEnd+'<panel')
 }
 const {r,proof}=await probe('unexecuted-'+cause,'same',group(q),'block')
 if(r.committed){
   assert.deepEqual(proof.loaded.focus,[8])
   assert.equal(proof.seconds,0)
   assert.ok(cause==='prose'?r.chat.at(-1).mes.includes(falseEnd):r.next.includes(falseEnd))
   proof.falseEnd=falseEnd
 }
}
// Controls ensure a real wait may end a state and a zero-second action need not touch it.
{
 const g=source('same'),p=g.queue.filter(([k])=>k===h).at(-1)[1]
 p.factsLocked=p.factsLocked.filter(s=>!s.includes('凝神'))
 p.beats[0].summary=p.beats[0].summary.replace('；此际其凝神状态随之散去','')
 p.beats[0].newFacts=p.beats[0].newFacts.filter(s=>!s.includes('凝神'))
 assert.ok(!JSON.stringify(p).includes('凝神'))
 const {proof}=await probe('zero-no-expiry','same',group(g),'commit')
 assert.equal(proof.seconds,0)
 assert.deepEqual(proof.loaded.focus,[8])
}
{
 const g=source('command'),expired='静候六十秒后，沈青舟的凝神状态已散去。'
 g.queue.find(([k])=>k==='prose')[1]=expired+g.queue.find(([k])=>k==='prose')[1]
 g.queue.at(-1)[1].memoryOps={addEvents:[{type:'见闻',summary:expired,participants:['player'],knownBy:['player'],keywords:['凝神'],importance:'中'}]}
 const {proof}=await probe('wait-real-expiry','command',group(g),'commit')
 assert.equal(proof.seconds,60)
 assert.deepEqual(proof.loaded.focus,[])
 assert.ok(proof.loaded.events.some(e=>e.summary===expired&&e.planning))
}
// Keep both actual craft_batch calls, correct only the final handoff. Writing and verification are fixed.
{
 const q=source('forge'),plan=q.queue.at(-1)[1]
 plan.scene.timeAdvance='合计10800秒'
 const summaries=['朱明双剑耗时7200秒，得天品双剑两柄。','九华修为丹耗时3600秒，得地品丹六枚。']
 for(const [i,s] of summaries.entries())plan.beats[i].summary=s
 const addEvents=summaries.map((summary,i)=>({summary,type:'见闻',participants:['player'],knownBy:['player'],keywords:[i?'九华修为丹':'朱明双剑'],importance:'中'}))
 const prose=summaries.map((s,i)=>s+'<panel id="'+(i+1)+'"/>').join('')+'\n<story_end/>'
 const {r,proof}=await probe('forge-corrected','forge',[...group(q),{prose},tool(settle,{verdict:'OK',memoryOps:{addEvents}})],'commit')
 assert.equal(proof.seconds,10800)
 assert.equal(clock(r.after),'戌时:3000')
 assert.deepEqual(proof.skills,{炼器:9,炼丹:14})
 assert.deepEqual(proof.products.map(p=>[p.count,p.quality]),[[2,'天'],[6,'地']])
 assert.ok(proof.products.every((p,i)=>p.use.length===3&&p.use.every(n=>n===i+2)))
 assert.ok(proof.loaded.events.every(e=>e.who.player&&e.planning))
}
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify({ledger,recent,fixed},null,2)+'\n',{flag:'wx'})
if(!fixed.every(f=>f.ok))process.exitCode=1
