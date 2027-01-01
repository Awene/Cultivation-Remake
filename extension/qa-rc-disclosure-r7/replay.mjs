import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {readMemoryBranch} from '../cultivation-remake/lib/memory/branch.mjs'
import * as H from '../qa-story-r3/host.mjs'
import * as A from '../qa-story-r6/stories.mjs'
import * as X from '../qa-live/fixtures.mjs'

const source='903f84f0e5416cedbdc1ed8de2038ba173dcb17e'
const read=n=>JSON.parse(readFileSync(new URL('../qa-story-r6/'+n+'.json',import.meta.url)))
const ring=read('ring'),quiet=read('quiet'),probe=read('ring-probe')
const hash=s=>createHash('sha256').update(JSON.stringify(s)).digest('hex')
const f=A.opening('ring'),id=A.idOf(f),other=['player',id]
const mk=(summary,knownBy)=>({type:'见闻',summary,knownBy,participants:knownBy,keywords:['竹匾'],importance:'低'})
const split=[mk('谢云桥借魔戒隐身试图翻动竹匾。',['player']),mk('林弦发现空竹匾歪倒，磕地出声，随后将它摆正。',other)]
const prior=quiet.requests.at(-1).calls[0].args.memoryOps.addEvents
const privateLine={...prior[1],knownBy:['player',X.li]}
const publicLine=mk('韩映雪只见两人低语。厉无常哼了一声。',['player',X.han,X.li])
publicLine.keywords=['低语']
const branch=chat=>readMemoryBranch(chat).archive.events
const audience=f=>branch(f.chat).map(e=>e.knownBy)
const output={source,simulated:true,geminiUSD:0,deepseekCNY:0,cases:[]}
const hand=(ids,events,who)=>{
  const h=X.hand(ids)
  h[1].refs.events=events.map(e=>({id:e.id,audience:[who],mode:'summary'}))
  return h
}
async function follow(next,who,ids){
  const e=branch(next.chat)
  const order=who===id?A.orders.talk:'我朝韩映雪点了点头。'
  const prose=who===id?'林弦回答：“三根。”':'韩映雪继续观望。'
  const s=X.scripted([X.select(),hand(ids,e,who),X.story(prose),X.settle()],A.presets)
  const run=await A.run('follow',next,s,A.presets,order)
  assert.ok(run.next&&run.evidence.row.ok)
  const lines=stage=>[...new Set(run.evidence.requests.filter(x=>x.stage===stage).flatMap(x=>x.memory??[]))]
  const planner=lines('plan'),writer=lines('write')
  assert.ok(planner.length&&writer.length)
  assert.ok(planner.every(s=>s.includes('knownBy:')))
  assert.ok(writer.every(s=>s.includes('仅限')))
  return {planner,writer}
}

async function play(key,test,{body=test.raw,events,correct,inspect=false}={}){
  const start=await A.frame(test.name),bad=test.requests.at(-1).calls[0].args
  const copy=structuredClone(start),match=test===ring
  let i=0,feedback,receipt,guide
  const {next,evidence:e}=await A.run(test.name,start,q=>{
    const r=test.requests[i++]
    const tool=q.body.messages.findLast(m=>m.role==='tool')
    for(const m of q.body.messages){
      if(m.role==='tool'&&m.content.includes('非战斗')&&!receipt)receipt=JSON.parse(m.content)
      if(m.content?.includes('隐身施动者和手段仅'))guide=true
    }
    if(!r){
      assert.ok(correct&&i===test.requests.length+1,key+' unexpected request '+i)
      feedback=JSON.parse(tool.content)
      assert.equal(feedback.accepted,false)
      assert.equal(feedback.remainingAttempts,2)
      assert.match(JSON.stringify(feedback),match?/隐蔽行为/:/私语/)
      return X.scripted([X.settle({memoryOps:{addEvents:correct}})],A.presets)(q)
    }
    if(r.stage==='write')return X.scripted([['prose',body]],A.presets)(q)
    const tool_calls=r.calls.map(({tool,args},k)=>({id:'r7_'+i+'_'+k,type:'function',function:{
      name:tool,arguments:JSON.stringify(events&&tool==='submit_settlement'?{...args,memoryOps:{addEvents:events}}:args)}}))
    return {choices:[{message:{role:'assistant',content:null,tool_calls},finish_reason:'tool_calls'}]}
  })
  assert.ok(next&&e.row.ok&&e.row.committed&&e.disk.saved.committed&&!e.disk.saved.pending,
    key+' '+JSON.stringify([e.row.failure,e.requests.at(-1)?.receipt]))
  assert.equal(e.raw,body)
  assert.equal(e.order,test.order)
  assert.equal(e.row.rejections.length,correct?1:0,key)
  assert.equal(i,test.requests.length+(correct?1:0))
  assert.equal(e.row.metrics.settlementAttempts,correct?2:1)
  assert.ok(!e.trace.writes.slice(0,-1).some(w=>w.committed))
  if(!events)assert.deepEqual(e.requests.slice(0,test.requests.length).map(x=>x.calls),test.requests.map(x=>x.calls))
  const wanted=(correct??events).map(x=>x.knownBy)
  if(!match)wanted.unshift(['player',X.han])
  assert.deepEqual(audience(next),wanted)
  const row={key,retry:!!feedback,knownBy:wanted}
  if(match){
    assert.ok(guide)
    assert.deepEqual(receipt,probe.receipt)
    assert.deepEqual(JSON.parse(JSON.stringify(e.panels)),ring.panels)
  }
  if(inspect){
    const {planner:lines,writer}=await follow(next,match?id:X.han,match?[id]:[X.han,X.li])
    const allowed=writer.filter(l=>l.includes('仅限'+(match?'林弦':'韩映雪')+'调用'))
    if(match){
      assert.ok(lines.some(l=>l.includes('林弦 完全不知此事')&&/隐身|伸手捏住/.test(l)))
      assert.ok(allowed.some(l=>l.includes('歪倒')))
      assert.ok(!allowed.some(l=>/魔戒|隐身|捏住/.test(l)))
    }else{
      assert.ok(lines.some(l=>l.includes('不会说')&&l.includes('不知情:韩映雪')))
      assert.ok(!allowed.some(l=>l.includes('不会说')))
      assert.ok(allowed.some(l=>l.includes('暮鼓三声')))
      assert.equal(branch(next.chat).filter(e=>e.summary.includes('暮鼓三声')).length,1)
    }
    Object.assign(row,{input:e.order,story:hash(e.raw),original:!events?bad:events,feedback,receipt:match?receipt:undefined,
      events:e.event,writes:e.trace.writes,planner:lines,writer})
  }
  output.cases.push(row)
  console.log(key,'writes',e.trace.writes.length,'accepted',correct?'after rejection':'direct')
  return {next,start:copy}
}

const {next,start}=await play('actual',ring,{correct:split,inspect:true})
const phrase='我戴着魔戒，身形隐在暗处'
assert.ok(ring.raw.includes(phrase))
for(const [key,s] of Object.entries({'first-person':'我借魔戒隐身',synonym:'你戴着魔戒，身形隐在暗处',recognized:'你借魔戒隐身'}))
  await play(key,ring,{body:ring.raw.replace(phrase,s),correct:split})
await play('split',ring,{events:split})
const cause='谢云桥伸手捏住竹匾边缘',effect='林弦看见空竹匾歪倒'
for(const [key,s] of Object.entries({'actor-only':cause+'，'+effect,'effect-first':effect+'，'+cause,
  'effect-first-named':effect+'，是谢云桥借魔戒隐身试图翻动竹匾'}))
  await play(key,ring,{events:[mk(s+'。',other)],correct:split})
await play('effect-first-split',ring,{events:[mk(effect+'。',other),mk(cause+'。',['player'])],inspect:true})
assert.deepEqual(output.cases.map(x=>x.key).sort(),probe.rows.map(r=>r.key).sort())
output.later=[]
for(const {mode,quote} of probe.rows.find(r=>r.key==='split').revealedLater){
  const ops=mode==='new-event'?{addEvents:[{...mk('谢云桥告诉林弦，方才是他借魔戒隐身试图翻动竹匾。',other),quote}]}:
    {updateEvents:[{id:branch(next.chat)[0].id,addKnownBy:[id],quote}]}
  const told=await A.fixed('explain',structuredClone(next),[X.select(),X.hand([id]),X.story(quote+'林弦说：“只看到它歪了一下。”'),
    X.settle({memoryOps:ops})],'我告诉林弦刚才我借魔戒隐身试图翻动空竹匾，问她当时看到什么。')
  assert.ok(told.next&&told.evidence.row.ok,mode+JSON.stringify(told.evidence.requests.at(-1)?.receipt))
  const audienceAfter=audience(told.next)
  assert.deepEqual(mode==='new-event'?audienceAfter.at(-1):audienceAfter[0],other)
  output.later.push({mode,quote,audienceAfter})
}
const sibling=await H.run(start,ring.order,X.scripted([X.select(),[probe.check.tool,probe.check.args],['submit_plan_handoff',ring.requests[2].calls[0].args],['prose',ring.raw],
  X.settle({memoryOps:{addEvents:split.slice(1)}})],A.presets),A.presets,{sibling:next})
assert.ok(sibling.next&&sibling.row.ok)
assert.deepEqual(audience(sibling.next),[other])
const alt=structuredClone(sibling.next),tail=alt.chat.at(-1)
assert.equal(tail.swipe_id,1);tail.swipe_id=0;tail.mes=tail.swipes[0]
assert.deepEqual(audience(alt),[['player'],other])
const reselected=await follow(alt,id,[id])
assert.ok(reselected.planner.some(l=>l.includes('林弦 完全不知此事')))
assert.ok(reselected.writer.some(l=>l.includes('歪倒')))
assert.ok(!reselected.writer.some(l=>/隐身|魔戒/.test(l)))
output.reselected=reselected
output.siblings=[audience(alt),audience(sibling.next)]
await play('quiet-original',quiet,{correct:[privateLine],inspect:true})
await play('quiet-no-duplicate',quiet,{events:[prior[1]],correct:[privateLine,publicLine],inspect:true})
await play('quiet-duplicate-alone',quiet,{events:[prior[0]],correct:[privateLine]})
await play('quiet-private',quiet,{events:[privateLine]})
writeFileSync(process.argv[2],JSON.stringify(output,null,2)+'\n')
