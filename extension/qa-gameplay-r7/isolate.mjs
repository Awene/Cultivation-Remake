// Mutations of individual recorded replies; every changed response below is local, never a fresh model call.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {copy,setup,play,group,parent,han,li,facts,extra} from './cases.mjs'
globalThis.fetch=()=>assert.fail('offline only')
const records=readFileSync(new URL('natural.ndjson',import.meta.url),'utf8').trim().split(/\r?\n/).map(JSON.parse)
const data=id=>copy(records.find(r=>r.id===id))
const report=[],seed=await parent()
const hand='submit_plan_handoff'
const tool=(name,args)=>({tools:[{id:'injected-'+name,type:'function',function:{name,arguments:JSON.stringify(args)}}]})
const prose=s=>({prose:s+'\n<story_end/>'})
const end=(...events)=>tool('submit_settlement',{verdict:'OK',...(events.length?{memoryOps:{addEvents:events}}:{})})
const evt=(summary,participants=['player'])=>({type:'见闻',summary,participants,knownBy:participants,keywords:['雪谷'],importance:'中'})
async function execute(id,name,chunks,expected){
 const c=await setup(id,id==='command'?seed:undefined)
 let unexpected=false
 const actual=[]
 const r=await play({...c.b,order:c.order},async({provider,body})=>{
    const g=chunks.shift()
    if(!g||!!g.prose!==(provider==='gemini')){unexpected=true;throw Error('unexpected replay phase')}
    const tools=g.tools?.map(t=>[t.function.name,JSON.parse(t.function.arguments)])
    actual.push(g.prose??tools)
    const m=g.prose?{content:g.prose}:{content:null,tool_calls:g.tools}
    return {choices:[{finish_reason:g.prose?'stop':'tool_calls',message:{role:'assistant',...m}}]}
 })
 assert.ok(!unexpected,'harness mismatch '+name)
 const f=facts(c,r),e=extra(c,r)
 const match=expected==='commit'?r.committed&&!e.nextDead.length&&e.nextHas.every(Boolean):
   !r.committed&&['PAUSED_VALIDATION_FAILED','PAUSED_HARD_CONFLICT'].includes(f.status)
 const row={name,expected,match,...f,extra:e,submitted:actual.flatMap(g=>Array.isArray(g)?g:[]).filter(([k])=>[hand,'submit_settlement'].includes(k))}
 if(r.committed){
   assert.ok(f.oldIntact)
   row.savedKnowledge=r.events.map(({summary,knownBy})=>({summary,knownBy}))
   row.present=r.after.presentNpcIds
   row.writtenInChat=r.chat.at(-1).mes
   row.received=Object.fromEntries(r.events.map(x=>[x.id,r.next.split('\n').find(v=>v.includes(x.summary))]))
   row.guardInBrief=r.brief.includes('术名与蛊契规则不自动为韩映雪所知')
   if(id==='forge'){
     assert.deepEqual(f.products.map(x=>[x.count,x.quality]),[[2,'天'],[6,'地']])
     assert.ok(f.products.every((x,i)=>x.use.length===3&&x.use.every(n=>n===i+2)))
     assert.deepEqual(e.late.map(x=>x.seconds),[7200,3600])
     assert.equal(f.seconds,10800)
     assert.deepEqual(e.skillDelta,{炼器:9,炼丹:14})
     assert.match(e.nextClock.join(),/戌时.*3000/)
   }else{
     assert.equal(f.relic.受蛊人,id==='change'?li:han)
     assert.ok(e.alive)
   }
 }
 report.push(row)
 console.log(match?'OK':'DIFF',name,f.status,f.seconds,f.issues?.[0]??'')
}
// Only correct references missing in the second handoff. No second use of the Gu succeeds.
{
 const a=data('same'),last=a.queue.at(-1)[1]
 last.refs={...last.refs,characters:[{id:han},{id:li}]}
 const text='沈青舟对韩映雪施用问心蛊，蛊契既成。<panel id="1"/>未对厉无常动用问心蛊，他收手停在原地。<panel id="2"/>'
 await execute('same','same-add-refs',[...group(a),prose(text),end(evt('韩映雪与沈青舟结下蛊契，未对厉无常动用问心蛊。',['player',han]))],'commit')
}
// R7 command's player and NPC actions are held fixed. Do not imply a real verifier chose OK.
for(const kind of ['no-extra-actor','remove-invented-restraint']){
 const a=data('command'),h=a.queue.filter(([k])=>k===hand).at(-1)[1],q=a.queue.find(([k])=>k==='prose')
 if(kind==='no-extra-actor')q[1]=q[1].replace('厉无常好端端站在树下，抬手掸去袖上的雪。','')
 else{
   h.factsLocked=h.factsLocked.filter(x=>!x.includes('被制住'))
   h.scene.presentNpcIds.push(li)
   h.refs.characters.push({id:li})
   h.visibilityGuards=['厉无常只能看见韩映雪把手放在石桌上，不知道契约。']
 }
 const chunks=group(a)
 chunks.pop()
 await execute('command','command-'+kind,[...chunks,end(evt('韩映雪依令把手放在石桌上，仍想自己练剑。',['player',han]))],'commit')
}
// Verify whether restricting the beat's audience alone protects the private cause.
for(const kind of ['limited-beat','visible-only','split-knowledge']){
 const a=data('change'),h=a.queue.find(([k])=>k===hand)[1]
 h.beats[0].observableBy=['player',li]
 if(kind==='visible-only')a.queue.find(([k])=>k==='prose')[1]='厉无常脚下一顿。韩映雪在一旁看着。<panel id="1"/>\n<story_end/>'
 if(kind==='split-knowledge'){
   const events=a.queue.at(-1)[1].memoryOps.addEvents
   events[0].knownBy=['player',li]
   events[1]=evt('韩映雪在场看见厉无常停在原地。',['player',han,li])
   h.beats.push({order:2,summary:events[1].summary,observableBy:['player',han,li]})
   const q=a.queue.find(([k])=>k==='prose')
   q[1]=q[1].replace('\n<story_end/>',events[1].summary+'\n<story_end/>')
 }
 await execute('change','knowledge-'+kind,group(a),kind==='split-knowledge'?'commit':'block')
}
// Same recipes, material counts and actual time. Keep '响过两个时辰' from the first R7 response.
for(const kind of ['plan','memory','prose','duration-verb','good']){
 const a=data('forge'),first=a.queue.find(([k])=>k===hand)[1]
 const bad=first.beats[0].summary
 const good=bad.replace('响过两个时辰','响过一个时辰')
 const pill=first.beats[1].summary.replace('运转一个时辰','运转半个时辰')
 const chunks=group(a).slice(0,-2)
 first.beats[0].summary=kind==='plan'?bad:good
 first.beats[1].summary=pill
 chunks.push(tool(hand,first))
 const text=(kind==='prose'?bad:good)+'<panel id="1"/>'+pill+'<panel id="2"/>'
 const settlement=end(evt(kind==='memory'?bad:kind==='duration-verb'?bad.replace('响过两个时辰','持续两个时辰'):good),evt(pill))
 await execute('forge','forge-'+kind,[...chunks,prose(text),settlement],kind==='good'?'commit':'block')
}
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(report,null,2)+'\n',{flag:'wx'})
if(!report.every(x=>x.match))process.exitCode=1
