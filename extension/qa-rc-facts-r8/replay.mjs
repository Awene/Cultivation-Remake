// Run after preparing the independent R7 QA fixtures. Never use a network sender.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'
globalThis.fetch=()=>assert.fail('offline only')
const source='983eb16f90c57936a79ee9bea357b1c532d57922',qa=resolve(process.argv[2])
const read=file=>{
  const body=readFileSync(resolve(qa,file),'utf8').replace(/\r\n/g,'\n')
  assert.equal(body===execFileSync('git',['show',source+':extension/qa-gameplay-r7/'+file],{encoding:'utf8'}),true,file)
  return body
}
read('cases.mjs')
const {setup,parent,group,copy,play,facts,extra,han,li,prior}=await import(pathToFileURL(resolve(qa,'cases.mjs')))
const natural=read('natural.ndjson').trim().split('\n').map(JSON.parse),probes=JSON.parse(read('probes.json'))
const h='submit_plan_handoff',v='submit_settlement'
const call=(name,args)=>({tools:[{type:'function',id:'fixed',function:{name,arguments:JSON.stringify(args)}}]})
const base=await parent()
let count=0
async function run(id,name,chunks,expected){
  const c=await setup(id,id==='command'?base:undefined)
  let mismatch=false
  const r=await play({...c.b,order:c.order},async({provider})=>{
    const g=chunks.shift()
    if(!g||!!g.prose!==(provider==='gemini')){mismatch=true;throw Error('unexpected phase')}
    return {choices:[{finish_reason:g.prose?'stop':'tool_calls',message:g.prose?{role:'assistant',content:g.prose}:
      {role:'assistant',content:null,tool_calls:g.tools}}]}
  })
  const f=facts(c,r),e=extra(c,r)
  const proof=JSON.stringify([f.rejects,f.issues,r.result.result?.errors])
  console.log(name,f.status,f.seconds??'-',f.rejects.length,f.issues?.[0]?.reason??f.issues?.[0]??'')
  assert.ok(!mismatch,'harness phase mismatch '+name)
  assert.equal(r.committed,expected==='commit',name)
  if(expected!=='commit'){
    assert.ok(['PAUSED_VALIDATION_FAILED','PAUSED_HARD_CONFLICT'].includes(f.status),f.status)
    assert.match(proof,expected==='knowledge'?/可见结果知情范围/:/7200 秒/)
  }else{
    assert.ok(f.oldIntact&&e.nextHas.every(Boolean))
    if(id==='forge'){
      assert.equal(f.seconds,10800)
      assert.deepEqual(f.products.map(x=>[x.count,x.quality]),[[2,'天'],[6,'地']])
      assert.ok(f.products.every((x,i)=>x.use.length===3&&x.use.every(n=>n===i+2)))
      assert.deepEqual(e.late.map(x=>x.seconds),[7200,3600])
      assert.deepEqual(e.skillDelta,{炼器:9,炼丹:14})
      assert.match(e.nextClock.join(),/戌时.*3000/)
      assert.ok(!r.events.some(x=>x.summary.includes('两个时辰')))
    }else{
      assert.ok(e.alive&&!e.nextDead.length)
      assert.equal(f.relic.受蛊人,id==='change'?li:han)
      assert.equal(f.seconds,{change:0,command:30,same:60}[id])
      if(id==='change'){
        assert.deepEqual(e.receipts.filter(x=>x.accepted).map(x=>x.target),[li])
        assert.equal(f.tools.filter(t=>t==='use_relic').length,1)
        assert.ok(r.events.some(e=>e.knownBy.includes('player')&&e.summary.includes('问心蛊')))
        assert.equal(r.events.some(e=>e.knownBy.includes(li)&&e.summary.includes('问心蛊')),!name.startsWith('R6-'))
        assert.ok(!r.events.some(e=>e.knownBy.includes(han)&&/蛊契|问心蛊/.test(e.summary)))
        if(!name.startsWith('R6-'))assert.ok(r.events.some(e=>e.knownBy.includes(han)&&e.summary.includes('韩映雪在场')))
      }
    }
    if(name.includes('corrected'))assert.match(proof,id==='forge'?/7200 秒/:/可见结果知情范围/)
  }
  count++
}
const raw=id=>copy(natural.find(n=>n.id===id))
const change=raw('change'),original=group(change),last=original.at(-1)
const split=probes.find(p=>p.name==='knowledge-split-knowledge')
await run('change','R7-original-repeat',copy([...original,last,last]),'knowledge')
const fixed=copy(split.submitted.at(-1)[1])
// Correct the settlement only. No replay of use_relic. The original prose did not mention a stop.
fixed.memoryOps.addEvents[1].summary='韩映雪在场旁观。'
await run('change','R7-corrected',copy([...original,call(v,fixed)]),'commit')
for(const item of probes){
  const {id,name,submitted,prose}=item
  const a=raw(id)
  let n=0
  for(const row of a.queue)if(row[0]===h&&n<submitted.length&&submitted[n][0]===h)row[1]=submitted[n++][1]
  const chunks=group(a),settle=call(...submitted.at(-1))
  if(id==='forge'){
    chunks.pop()
    if(name==='forge-plan'){
      await run(id,name,[...chunks,copy(chunks.at(-1))],'time')
      const good=probes.find(p=>p.name==='forge-good')
      await run(id,name+'-corrected',[...chunks,call(...good.submitted[0]),{prose:good.prose},call(...good.submitted.at(-1))],'commit')
      continue
    }
    chunks.push({prose},settle)
  }else if(id==='same')chunks.push({prose},settle)
  else{
    chunks.find(c=>c.prose).prose=prose
    chunks.splice(-1,1,settle)
    if(item.expected==='block')chunks.push(copy(settle),copy(settle))
  }
  await run(id,name,chunks,item.expected==='commit'?'commit':id==='change'?'knowledge':'time')
}
// Original R6 beats only authorized the player. Unlike the R7 handoff smoke test,
// keep the original handoffs and give the corrected settlement to the player alone.
for(const i of [0,1]){
  const q=group(prior('change')),both=q.splice(-2)
  const start=[...q,both[i],{prose:change.queue.find(([k])=>k==='prose')[1]}]
  const originalSmoke={type:'见闻',summary:'沈青舟原欲对韩映雪施蛊，改对厉无常施下问心蛊。',
    participants:['player',han],knownBy:['player',han],keywords:['石桌'],importance:'中'}
  const wrong=call(v,{verdict:'OK',memoryOps:{addEvents:[originalSmoke]}})
  await run('change','R6-wrong-audience-'+i,[...start,wrong,wrong,wrong],'knowledge')
  await run('change','R6-corrected-'+i,[...start,wrong,
    call(v,{verdict:'OK',memoryOps:{addEvents:[{...originalSmoke,knownBy:['player']}]}})],'commit')
}
console.log(count+' checks passed')
