import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'

// 只读历史 QA 证据。历史观察器使用与本轮相同的 qa-live/run.mjs 和产品模块。
globalThis.fetch=()=>assert.fail('离线回放禁止外发')
const show=ref=>execFileSync('git',['show',ref],{encoding:'utf8'})
// 基线运行时从冻结提交只读加载本次涉及的四个运行模块，不切换或覆盖工作树。
const baseline=process.argv.includes('--expect-baseline')
if(baseline)registerHooks({load(url,ctx,next){
  const path=decodeURI(url).match(/extension\/cultivation-remake\/(?:src\/(?:identity|slice-session)|lib\/npc\/(?:evidence|turn))\.mjs$/)?.[0]
  if(path)return {format:'module',shortCircuit:true,source:show('110f79837c27ef2a5c34a2ff7126f8f0075c5d28:'+path)}
  return next(url,ctx)
}})
const original=JSON.parse(readFileSync(new URL('./reveal.json',import.meta.url)))
const sourceRef='bb8de349b822a399baa5cd5868d03952304de722:extension/qa-story-r8/reveal.json'
const live=JSON.parse(show(sourceRef))
assert.deepEqual(original.order,live.order)
assert.deepEqual(original.raw,live.raw)
assert.deepEqual(original.requests,live.requests.map(({stage,calls,bodyHash})=>({stage,calls,bodyHash})))
assert.deepEqual(original.disk,live.disk.saved)
assert.equal(original.failure,live.row.failure)
const observer=new URL('./observed-host.mjs',import.meta.url).href
const source=show('45cefd6af019452a65d02a52e9d583244127f05f:extension/qa-story-r3/host.mjs')
const hook=registerHooks({
  resolve(specifier,ctx,next){return specifier===observer?{url:observer,shortCircuit:true}:next(specifier,ctx)},
  load(url,ctx,next){
    if(url===observer)return {format:'module',source,shortCircuit:true}
    const m=next(url,ctx)
    // 保留原核验理由，便于区分姓名证据不足和无关中断。
    if(!url.endsWith('/qa-live/diagnostics.mjs'))return m
    const needle='row.localConflict=classify('
    return {...m,source:Buffer.from(m.source).toString().replace(needle,'row.localReason=result.settleOutcome.error,'+needle)}
  }
})
const H=await import(observer).finally(()=>hook.deregister())
const X=await import('../qa-live/fixtures.mjs')
import {createHash} from 'node:crypto'
// Only used to match the observed request. Both providers are intercepted in memory.
const models={deepseek:'deepseek-flash',gemini:'google/gemini-4-hydrogen'}
const base=await H.seed()
const writers=[]
const exact=original.requests.find(t=>t.stage==='write').bodyHash
assert.equal(exact,'d09a84d4a35852bcf24542b3cb5ea7960601a85a356d63437357c787def0b666')
async function replay(raw=original.raw,order=original.order,departure){
 let reason
 let i=0,verified=0
 const send=q=>{
   const rec=original.requests[i++]
   if(!rec){
     if(verified){
       assert.ok(departure,'unexpected settlement retry')
       const receipt=JSON.parse(q.body.messages.findLast(m=>m.role==='tool').content)
       assert.equal(receipt.accepted,false)
       reason=receipt.errors[0].reason
       assert.match(reason,/实际离场动作/)
     }
     verified++
     if(departure)assert.ok(raw.includes(departure))
     const review=departure?{presenceReviews:[{id:H.id,status:'离场',quote:departure}]}:{}
     return X.scripted([X.settle(review)],models)(q)
   }
   if(rec.stage==='write'){
     writers.push(createHash('sha256').update(JSON.stringify(q.body)).digest('hex'))
     return X.scripted([['prose',raw]],models)(q)
   }
   const tool_calls=rec.calls.map(({tool,args},j)=>({id:'r8_'+i+'_'+j,type:'function',function:{name:tool,arguments:JSON.stringify(args)}}))
   return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls}}]}
 }
 const result=await H.run(structuredClone(base),order,send,models)
 assert.equal(result.raw,raw)
 return {...result,verified,reason}
}
const r=await replay()
console.log(baseline?'R8':'R9',writers[0],r.row.failure??'committed',r.verified)
assert.equal(writers[0],exact)

const pending=run=>{
  assert.equal(run.next,null)
  assert.equal(run.verified,0)
  assert.equal(run.row.failure,original.failure)
  assert.match(run.row.localReason,/未公开姓名/)
  const last=JSON.parse(readFileSync(run.disk,'utf8')).at(-1)
  const slot=last.variables[last.swipe_id??0]
  assert.deepEqual({pending:!!slot.remake_pending,committed:!!slot.remake_meta,mesName:last.mes.includes(H.secret),
    candidateName:!!last.swipes?.some(t=>t.includes(H.secret))},original.disk)
}
if(baseline){
  pending(r)
  console.log('R8 local pause before settlement, pending only')
  process.exit(0)
}
const check=async run=>{
  assert.equal(run.verified,1)
  assert.ok(run.next&&run.row.committed)
  assert.ok(run.trace.brief&&!run.trace.previous)
  assert.ok(run.trace.firstRaw&&run.trace.firstVisible>=run.trace.firstRaw)
  const old=await H.surface(run.next.chat,2),fresh=await H.surface(run.next.chat)
  assert.ok(!old.known&&!old.saved&&!old.swipe&&!old.card&&!old.rosterName&&!old.folioName)
  assert.equal(old.label,H.mask)
  assert.ok(fresh.known&&fresh.count===1&&fresh.saved&&fresh.swipe&&fresh.prior.includes(H.mask))
  assert.deepEqual([fresh.label,fresh.roster,fresh.panelLabel],[H.secret,H.secret,H.secret])
  return {old,fresh}
}
const result=await check(r)
console.log('original',JSON.stringify(result))
const follow=await H.fixed(r.next,'我再向白秋禾点头致谢。',[X.select(),X.hand([H.id]),X.story('白秋禾轻轻点头，向你回礼。'),X.settle()])
assert.ok(follow.next&&follow.row.committed)
assert.equal((await H.surface(follow.next.chat)).known,true)
assert.deepEqual(await H.surface(follow.next.chat,2),result.old)
const alternate=await H.fixed(structuredClone(base),original.order,H.back('蒙面女医没有回答，只轻轻摇了摇头。'),{sibling:r.next})
assert.ok(alternate.next&&alternate.row.committed)
const other=await H.surface(alternate.next.chat)
assert.ok(!other.known&&!other.saved&&!other.rosterName&&other.label===H.mask)
assert.deepEqual(await H.surface(r.next.chat),result.fresh)
console.log('subsequent turn, cold prior and independent anonymous sibling passed')
const body=original.raw
const change=(a,b)=>{
 const value=body.replace(a,b)
 assert.notEqual(value,body)
 return value
}
const good={
 inline:body.replaceAll('\n',''),
 pronoun:change('走近了，你停下脚步，抬手向她拱了拱','我向她拱手问'),
 direct:change(/走近了，你停下脚步，[^\n]+\s*她闻言[^\n]+/,'你问蒙面女医怎么称呼。蒙面女医答道：“白秋禾。”')
}
for(const [key,text] of Object.entries(good)){
 await check(await replay(text))
 console.log('accepted',key)
}
const bad={
 early:'白秋禾朝你走来。'+body,
 player:change('她闻言停住脚步','你闻言停住脚步'),
 third:change('你叫什么名字','你师父叫什么名字'),
 wrong:change('你叫什么名字','你是哪里人'),
 other:change('她闻言停住脚步','她的女伴闻言停住脚步'),
 reading:change('隔着面巾开口','照着纸条念道'),
 substitute:change('报完名字','这是替同门报的名字。报完名字'),
 reported:change('正是上回','传闻正是上回'),
 ambiguous:change('那位女医。','两位女医。'),
 absent:change('那位女医。','那位女医。她已经转身离去。'),
 interruption:change('她闻言','一旁的书童插了一句。她闻言'),
 different:change('向她拱了拱','向他拱了拱'),
 noAnswer:change('“白秋禾。”','“蒙面女医。”'),
 owner:change('“白秋禾。”','“沈青舟。”')
}
for(const [key,text] of Object.entries(bad)){
 pending(await replay(text))
 console.log('pending only',key)
}
// Separate probe, not a required failure. A later attendance fix may accept the original.
const leave='白秋禾微微颔首，算作应下，随后便错身而过，踩着石道上的积雪继续往前走去。'
for(const quote of [leave,'白秋禾转身离开了。']){
 const v=await replay(body.replace(leave,quote),original.order,quote)
 if(v.next){
   const {fresh}=await check(v)
   assert.equal(fresh.at,false)
   console.log('departure',quote===leave?'original':'explicit','left after introduction')
 }else{
   assert.equal(quote,leave)
   assert.match(v.reason,/实际离场动作/)
   assert.equal(v.row.failure,'PAUSED_VALIDATION_FAILED')
   const tail=JSON.parse(readFileSync(v.disk,'utf8')).at(-1)
   const slot=tail.variables[tail.swipe_id??0]
   assert.ok(slot.remake_pending&&!slot.remake_meta)
   console.log('separate attendance issue',v.row.failure,v.reason)
 }
}

assert.ok(writers.every(x=>x===exact))
console.log('same author payload',writers.length,'fixed writer and settlement only, no network')
