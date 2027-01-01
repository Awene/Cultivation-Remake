import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'

// 只读历史 QA 证据。历史观察器使用与本轮相同的 qa-live/run.mjs 和产品模块。
globalThis.fetch=()=>assert.fail('离线回放禁止外发')
const show=ref=>execFileSync('git',['show',ref],{encoding:'utf8'})
const original=JSON.parse(show('0211dc1533f0ff68a19ff18b2172e1e3c82ab279:extension/qa-story-r7/reveal.json'))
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
const handoff=original.requests[4].calls[0]
assert.equal(handoff.tool,'submit_plan_handoff')
assert.equal(handoff.args.refs.characters[0].id,H.id)
const beat=handoff.args.beats[1],fact=beat.newFacts[0]
assert.equal(fact,'蒙面女医的本名是白秋禾。')
assert.equal(original.trace.brief,false)
assert.equal(original.row.failure,'PAUSED_HARD_CONFLICT')

async function replay(raw,order=original.order){
  let i=0,brief
  const send=q=>{
    const rec=original.requests[i++]
    if(rec.stage==='write'){
      brief=q.body.messages.findLast(m=>m.role==='user').content
      return X.scripted([['prose',raw]],H.models)(q)
    }
    if(rec.stage==='settle'&&raw!==original.raw)return X.scripted([X.settle()],H.models)(q)
    const tool_calls=rec.calls.map(({tool,args},j)=>({id:'r8_'+i+'_'+j,type:'function',function:{name:tool,arguments:JSON.stringify(args)}}))
    return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls}}]}
  }
  const r=await H.run(await H.seed(),order,send)
  assert.equal(r.raw,raw)
  assert.ok(brief.includes(fact)&&brief.includes(beat.summary),'作者实际请求未完整保留规划实名与新事实')
  assert.equal(brief.includes('本名是蒙面女医'),false)
  assert.equal(r.trace.previous,false)
  return r
}
const unchanged=await replay(original.raw)
assert.equal(unchanged.next,null)
assert.equal(unchanged.row.failure,original.row.failure)
assert.deepEqual(unchanged.trace.calls.map(t=>t.stage),original.requests.map(t=>t.stage))
const stopped=JSON.parse(readFileSync(unchanged.disk,'utf8')).at(-1).variables[0]
assert.ok(stopped.remake_pending&&!stopped.remake_meta)
console.log('原七次回包，简报保留实名，正文仍答代称，原核验暂停且只存待验证')

const long=original.raw.replace('答道：“蒙面女医。”','答道：“白秋禾。”')
const simple=long.replace(/沈青舟抬手拱了拱，开口问道：[^\n]+\s*蒙面女医站在原地，[^\n]+/,'你问蒙面女医怎么称呼。蒙面女医答道：“白秋禾。”')
assert.notEqual(long,original.raw)
assert.notEqual(simple,long)
for(const raw of [long,simple.replace('怎么称呼','伤势如何'),'白秋禾走来。'+simple]){
  const stop=await replay(raw)
  assert.equal(stop.next,null)
  assert.equal(stop.row.failure,'PAUSED_HARD_CONFLICT')
  assert.match(stop.row.localReason,/未公开姓名/)
}
console.log('只换答名的长句、错问、提前泄名均未通过现有正文证据检查')

for(const order of [original.order,original.order.replace('”她愿意','”\n她愿意')]){
  const r=await replay(simple,order)
  assert.ok(r.next&&r.row.committed)
  const old=await H.surface(r.next.chat,2),current=await H.surface(r.next.chat)
  assert.equal(old.known,false)
  assert.equal(old.saved||old.swipe||old.card||old.rosterName,false)
  assert.ok(current.known&&current.prior.includes(H.mask)&&current.count===1)
  assert.equal(current.roster,H.secret)
  const next=await H.fixed(r.next,'我向白秋禾点点头。',[X.select(),X.hand([H.id]),X.story('白秋禾点头回礼。'),X.settle()])
  assert.ok(next.next&&next.row.committed)
  assert.equal((await H.surface(next.next.chat)).known,true)
  assert.equal((await H.surface(next.next.chat,2)).known,false)
}
console.log('原输入与换行对照，固定明确短答提交，冷读前楼匿名、本楼一人保留旧称、后续可玩')
