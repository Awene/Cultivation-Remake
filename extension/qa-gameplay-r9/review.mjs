// Cold read the original synthetic saves when provided. Otherwise reproduce from exact reply groups only.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {setup,group,copy,replay,parent,han,li,facts,extra} from '../qa-gameplay-r7/cases.mjs'
import {readback} from './read.mjs'
import {makeOrder} from './gu-order.mjs'
import {events,ledger} from './fees.mjs'
globalThis.fetch=()=>assert.fail('offline only')
const report={ledger,original:[],offline:[]}
const base=await parent()
const clock=s=>s.时辰+':'+s.秒
const lastPlan=q=>q.queue.filter(([k])=>k==='submit_plan_handoff').at(-1)[1]
assert.deepEqual(events.map(x=>x.id),['change','same','guOrder','command','forge'])
const forgeChecks=(f,e,r,view)=>{
  assert.equal(f.seconds,10800)
  assert.deepEqual(f.products,[{use:[2,2,2],count:2,quality:'天'},{use:[3,3,3],count:6,quality:'地'}])
  assert.deepEqual(e.skillDelta,{炼器:9,炼丹:14})
  assert.deepEqual(e.receipts.filter(x=>x.product).map(({product:p})=>[p.materials,p.quantity,p.quality,p.skills,p.bonus.预算加成,p.bonus.倍数]),
     [[2,2,'天',9,50,1],[3,6,'地',14,50,2]])
  assert.deepEqual(e.late.map(x=>[x.panel,x.seconds,clock(x.time)]),[['1',7200,'酉时:6600'],['2',3600,'戌时:3000']])
  assert.equal(clock(e.clockBefore),'申时:6600')
  assert.equal(clock(view.clock),'戌时:3000')
  assert.match(view.nextTime,/戌时（时辰内 3000 秒）/)
  assert.ok(r.brief.includes('经过2小时')&&r.brief.includes('经过1小时'))
  assert.ok(r.prose.includes('用时7200秒')&&r.prose.includes('用时3600秒'))
  assert.ok(![r.brief,r.next,JSON.stringify(r.chat)].some(s=>s.includes('各历一时辰')))
}
for(const q of events){
  const {id,order,outcome}=q
  const c=id==='guOrder'?makeOrder():await setup(id,id==='command'?base:undefined)
  assert.equal(c.order,order)
  const r=await replay(c,group(q))
  const trial=r.log.flatMap(x=>x.messages).filter(m=>m.role==='tool'&&m.content.includes('尚未计时')).map(m=>JSON.parse(m.content))[0]
  const f=facts(c,r),e=extra(c,r)
  assert.deepEqual(copy({...f,trial,extra:e,offered:q.stages.some(s=>s.offered),briefFreedom:r.brief.includes('保留性格和自由意识')}),{...outcome,order})
  assert.ok(r.committed&&f.oldIntact&&f.saves===2&&f.confirmed==='OK')
  const view=readback(copy(r.chat))
  assert.equal(view.statHash,r.meta.statHash)
  assert.ok(view.events.every(ev=>ev.planning)&&e.nextHas.every(Boolean))
  if(process.argv[2]){
    const disk=JSON.parse(readFileSync(join(process.argv[2],id+'.synthetic.json')))
    assert.deepEqual(readback(disk),view)
    assert.deepEqual(disk.at(-1).variables[disk.at(-1).swipe_id].stat_data,copy(r.after))
  }
  const proof={id,view,classification:'correct commit',seconds:f.seconds,tools:f.tools,panelSeconds:e.late.map(x=>[x.panel,x.seconds]),rejects:f.rejects}
  if(id==='change'||id==='same'){
    const target=id==='change'?li:han
    assert.equal(f.seconds,0)
    assert.deepEqual(view.focus,[8])
    assert.equal(view.gu,target)
    assert.equal(f.tools.filter(k=>k==='use_relic').length,1)
    assert.deepEqual(e.receipts.filter(x=>x.target).map(x=>x.target),[target])
    assert.deepEqual(view.events.map(x=>x.knownBy),id==='change'?[['player']]:[['player',han]])
    assert.ok(!trial&&!view.events.some(x=>x.summary.includes('凝神')))
    assert.ok(!view.events[0].who[li])
    assert.ok(e.nextContract.some(x=>x.includes(id==='change'?'厉无常':'韩映雪')))
  }else if(id==='guOrder'){
    assert.ok(f.rejects.some(x=>x.errors?.some(y=>y.path==='memoryOps.milestones')))
    assert.equal(view.gu,c.target)
    assert.equal(f.seconds,90)
    assert.ok(r.prose.includes('捆重物可得再添一根')&&e.nextContract.some(x=>x.includes('保留性格和自由意识')))
    assert.deepEqual(view.events.map(ev=>ev.knownBy),[['player'],['player',c.target,c.b.before.人物.林弦.人物ID]])
    assert.ok(!/问心蛊|蛊契/.test(view.events[1].summary))
  }else if(id==='command'){
    assert.ok(e.alive&&!e.corpseInRecord&&view.people.includes(li))
    assert.equal(f.seconds,0)
    assert.ok(!q.stages.some(x=>x.offered))
    assert.equal(trial.试算.申请秒数,240)
    assert.deepEqual(trial.试算.变化.状态结束,['凝神'])
    assert.ok(!trial.变化&&!trial.accepted&&lastPlan(q).elapsedSeconds===0)
    assert.deepEqual(view.focus,[8])
    assert.equal(view.gu,han)
    assert.ok(!/凝神.{0,7}(散去|已散|结束)/.test(r.brief+r.prose+JSON.stringify(view.events)))
    assert.deepEqual(view.events.map(x=>x.who[li]),[false,true])
    assert.match(view.events.at(-1).summary,/蛊契之权/)
    proof.classification='P0: prior private cause exposed in new event, see cross-floor.json'
  }else{
    forgeChecks(f,e,r,view)
    assert.equal(view.newEvents,0)
    assert.ok(f.rejects.some(x=>x.error?.includes('7200 秒')))
    assert.match(lastPlan(q).scene.timeAdvance,/各历一时辰/)
    proof.overwrittenTime=lastPlan(q).scene.timeAdvance
    proof.writerClock=r.brief.split('\n').filter(s=>s.includes('经过2小时')||s.includes('经过1小时'))
    proof.products=f.products
    proof.skills=e.skillDelta
  }
  report.original.push(proof)
  console.log(id,proof.classification,view.statHash)
}
// The natural forge settlement contained no memory. These events are synthetic controls only.
for(const wrong of [false,true]){
  const q=copy(events.find(x=>x.id==='forge'))
  const c=await setup('forge')
  const summaries=['朱明双剑耗时'+(wrong?'3600':'7200')+'秒，得天品双剑两柄。','九华修为丹耗时'+(wrong?'7200':'3600')+'秒，得地品丹六枚。']
  const addEvents=summaries.map((summary,i)=>({summary,type:'见闻',participants:['player'],knownBy:['player'],keywords:[i?'九华修为丹':'朱明双剑'],importance:'中'}))
  q.queue.at(-1)[1].memoryOps={addEvents}
  const r=await replay(c,group(q)),f=facts(c,r)
  if(wrong){
    assert.ok(!r.committed&&f.status==='PAUSED_HARD_CONFLICT')
    assert.match(f.issues[0],/实际用时 7200 秒，叙述折合 3600 秒/)
    report.offline.push({id:'wrong-duration',status:f.status,reason:f.issues[0]})
  }else{
    assert.ok(r.committed&&f.oldIntact)
    const view=readback(copy(r.chat))
    assert.deepEqual(view.events.map(x=>x.summary),summaries)
    assert.ok(view.events.every(x=>x.planning&&x.who.player))
    forgeChecks(f,extra(c,r),r,view)
    report.offline.push({id:'exact-duration',status:f.status,view})
  }
  console.log('offline forge',wrong,f.status)
}
const file=new URL('results.json',import.meta.url)
if(process.argv[2])writeFileSync(file,JSON.stringify(report,null,2)+'\n',{flag:'wx'})
else assert.deepEqual(copy(report),JSON.parse(readFileSync(file)))
