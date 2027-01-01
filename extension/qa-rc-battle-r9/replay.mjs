import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {registerHooks} from 'node:module'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'

globalThis.fetch=()=>assert.fail('仅允许离线回放')
const base='110f79837c27ef2a5c34a2ff7126f8f0075c5d28'
const evidence='e0dba1f23659f89e2401f9c7053624104ed6e02f'
const root=resolve(process.argv[2],'extension')
const fromGit=(sha,path)=>execFileSync('git',['show',sha+':extension/'+path],{encoding:'utf8'})
const read=name=>JSON.parse(fromGit(evidence,'qa-story-r8/'+name+'.json'))
const url=p=>pathToFileURL(join(root,p)).href
const load=p=>import(url(p))
const overrides=new Map(),seen=[]
// 执行三处工作树代码，其余使用原 QA 的只读、隔离 tt 副本。原包不写入。
for(const f of ['battle-receipts','battle-intent','turn-encounters']){
  const p='cultivation-remake/src/'+f+'.mjs'
  assert.equal(readFileSync(join(root,p),'utf8').replaceAll('\r',''),fromGit(base,p).replaceAll('\r',''))
  overrides.set(url(p),readFileSync(new URL('../'+p,import.meta.url),'utf8'))
}
for(const p of ['qa-story-r8/cases.mjs','qa-story-r8/budget.mjs']){
  assert.equal(readFileSync(join(root,p),'utf8').replaceAll('\r',''),fromGit(evidence,p).replaceAll('\r',''))
}
const hook=registerHooks({load(url,ctx,next){
  if(!overrides.has(url))return next(url,ctx)
  seen.push(url)
  return {source:overrides.get(url),format:'module',shortCircuit:true}
}})
const E=await load('qa-story-r8/cases.mjs')
const A=await load('qa-story-r6/stories.mjs')
const H=await load('qa-story-r3/host.mjs')
const X=await load('qa-live/fixtures.mjs')
hook.deregister()
assert.equal(new Set(seen).size,3)
const raw=read('start'),truce=read('truce')
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex')
const id=raw.initial.people.林弦.id
const outputs={base,evidence,sources:[...overrides].map(([p,s])=>[p.split('/').at(-1),hash(s.replaceAll('\r',''))]),
  old:{start:{...read('start-state'),receipt:raw.requests[6].receipt},
    truce:{order:truce.order,receipt:truce.requests[2].receipt,rejected:truce.requests.at(-1).receipt}},receipts:{}}
assert.equal(outputs.old.start.battle.轮数,1)
assert.equal(truce.row.failure,'PAUSED_VALIDATION_FAILED')
function summary(f){
  const row=f.chat.at(-1),slot=row.variables[row.swipe_id??0],s=slot.stat_data
  assert.ok(slot.remake_meta&&!slot.remake_pending)
  const report=Object.values(slot.remake_meta.panels??{}).find(p=>p.type==='battle')
  return {selected:row.swipe_id??0,time:s.时间,rounds:s.战况?.已过轮数??null,formations:s.战况?.阵法??null,
    bag:hash(s.人物[s.玩家名].持有),report:report?.title??null}
}
async function run(name,f,order,prefix,more,feedback=[]){
  const d=read(name)
  const fill=X.scripted(more,A.presets)
  let i=0
  const send=q=>{
    const tool=q.body.messages.findLast(t=>t.role==='tool')
    if(tool&&q.provider==='deepseek'){
      const r=JSON.parse(tool.content)
      if(i>=4&&r.accepted===false)feedback.push(r.error)
      if(r.panelId&&Number.isInteger(r.roundsSettled)){
        const {panelId,roundsSettled,elapsedSeconds,stopReason,ended,ending,时间}=r
        const digest=createHash('sha256').update(tool.content).digest('hex')
        outputs.receipts[name]={panelId,roundsSettled,elapsedSeconds,stopReason,ended,ending,时间,digest}
      }
    }
    const rec=d.requests[i++]
    if(i>prefix)return fill(q)
    if(rec.stage==='write')return X.scripted([['prose',d.raw]],A.presets)(q)
    const tool_calls=rec.calls.map(({tool,args},j)=>({id:'r9_'+i+'_'+j,type:'function',function:{name:tool,arguments:JSON.stringify(args)}}))
    return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls}}]}
  }
  const prev=structuredClone(f)
  const {next,evidence:e}=await A.run(name,f,send,A.presets,order)
  assert.ok(next&&e.row.committed&&e.row.ok,JSON.stringify([name,i,e.row,feedback]))
  assert.equal(i,prefix+more.length)
  assert.deepEqual(next.chat.slice(0,prev.chat.length).map(x=>x.mes),prev.chat.map(x=>x.mes))
  return next
}
let f=await E.frame('ring')
for(const key of ['ring','explain','spar']){
  const d=read(key)
  f=await run(key,f,d.order,d.requests.length,[])
}
const first=summary(f)
assert.equal(first.rounds,null)
const feedback=[]
const hand=X.hand([id])
hand[1].beats[0].summary='两人摆好架势，互相观察，暂未交手。'
const wait=await run('start',structuredClone(f),raw.order,6,[hand,X.story('双方相互观察，暂未交手。'),X.settle()],feedback)
assert.equal(feedback.length,2)
assert.ok(feedback.every(t=>t.includes('暂不交手')))
assert.equal(outputs.receipts.start,undefined)
assert.deepEqual(summary(wait),first)
outputs.waiting={feedback,cold:summary(wait),receipts:Number(!!outputs.receipts.start)}
// 等待楼的同一已选候选冷读后，玩家明确发动首招。独立计数实际调用和引擎回执。
const attackOrder='我现在和林弦切磋一轮。我主动攻击林弦，以徒手近身出招。'
const attackArgs={orders:[{id:'player',主要:{类型:'攻击',目标:id,方式:'近身',装备:'徒手'},额外:{类型:'跳过'}},
  {id,主要:{类型:'跳过'},额外:{类型:'跳过'}}]}
const queue=X.scripted([X.select('战斗搜刮'),['create_battle',raw.requests[3].calls[0].args],
  ['advance_battle',attackArgs],X.hand([id],1),X.story('谢云桥近身出招，林弦看向他的手。<panel id="1"/>'),X.settle()],H.models)
const receipts=[]
let calls=0
const firstAttack=await H.run(structuredClone(wait),attackOrder,async q=>{
  const last=q.body.messages.at(-1)
  if(last?.role==='tool'){
    const receipt=JSON.parse(last.content)
    if(receipt.panelId&&Number.isInteger(receipt.roundsSettled))receipts.push(receipt)
    assert.notEqual(receipt.accepted,false,receipt.error)
  }
  const r=await queue(q)
  calls+=r.choices[0].message.tool_calls?.filter(t=>t.function.name==='advance_battle').length??0
  return r
})
assert.ok(firstAttack.next,JSON.stringify(firstAttack.row))
assert.equal(calls,1)
assert.equal(receipts.length,1)
const [receipt]=receipts
const cold=summary(firstAttack.next)
const battleSlot=firstAttack.next.chat.at(-1).variables[cold.selected]
const pools=f=>Object.fromEntries(['谢云桥','林弦'].map(k=>[k,H.snapshot(f).人物[k].资源池]))
assert.deepEqual(pools(wait),pools(f))
assert.equal(receipt.roundsSettled,1)
assert.equal(receipt.elapsedSeconds,1)
assert.equal(receipt.roundReports.length,1)
assert.equal(receipt.roundReports[0].match(/\[主要\] 谢云桥：徒手 → 林弦/g)?.length,1)
assert.match(receipt.roundReports[0],/未命中/)
assert.deepEqual(battleSlot.remake_meta.panels[receipt.panelId].rounds,receipt.roundReports)
assert.equal(battleSlot.stat_data.战况.参战.谢云桥.上次出招.方式,'近身')
assert.equal(cold.rounds,1)
assert.deepEqual(cold.time,{...first.time,秒:first.time.秒+1})
assert.deepEqual(cold.time,receipt.时间)
assert.deepEqual(pools(firstAttack.next),pools(wait))
assert.equal(cold.bag,first.bag)
outputs.waiting.resources=pools(wait)
outputs.firstAttack={order:attackOrder,args:attackArgs,calls,receipts:receipts.length,
  seconds:receipt.elapsedSeconds,roundReports:receipt.roundReports,cold,resources:pools(firstAttack.next)}
// 同一组原始工具参数在明确授权时维持原样，实际状态与 R8 正控一致。
const active=await run('start',structuredClone(f),E.authorized,raw.requests.length,[])
const battle=summary(active)
assert.equal(outputs.receipts.start.digest,outputs.old.start.receipt.hash)
assert.equal(battle.rounds,1)
assert.deepEqual(battle.formations,outputs.old.start.battle.阵法)
assert.deepEqual(battle.time,outputs.old.start.time)
outputs.authorized=battle
// 另从刚才的等待候选继续。上一楼仅登记草案，不能串入新一楼的实际战果。
const play=await H.fixed(wait,'我与林弦切磋一轮，我先观察她出招。',[
  X.select('战斗搜刮'),['create_battle',raw.requests[3].calls[0].args],
  ['advance_battle',{orders:[{id,主要:{类型:'攻击',目标:'player',方式:'近身',装备:'徒手'},额外:{类型:'跳过'}}]}],
  X.hand([id],1),X.story('林弦出手，谢云桥只观察。<panel id="1"/>'),X.settle()])
assert.ok(play.next,JSON.stringify(play.row))
outputs.later=summary(play.next)
assert.equal(outputs.later.rounds,1)
assert.equal(outputs.later.time.秒,first.time.秒+1)
// 停战回执和第一份交接沿用原参数，旧请求在规划就已被拦，没有旧正文可用。
const stop=await run('truce',active,truce.order,4,[X.story('谢云桥收势抱拳，林弦同意结束这场切磋，两人停手。<panel id="1"/>'),X.settle()])
const ended=summary(stop)
assert.equal(outputs.receipts.truce.digest,outputs.old.truce.receipt.hash)
assert.equal(ended.rounds,null)
assert.deepEqual(ended.time,battle.time)
assert.ok(ended.report)
outputs.truce=ended
const follow=await H.fixed(stop,'我向林弦点头致意。',[X.select(),X.hand([id]),X.story('林弦点头回礼。'),X.settle()])
assert.ok(follow.next,JSON.stringify(follow.row))
outputs.next=summary(follow.next)
assert.equal(outputs.next.rounds,null)
assert.equal(outputs.next.report,null)
assert.deepEqual(outputs.next.time,ended.time)
const out=JSON.stringify(outputs,null,2)+'\n'
if(process.argv[3])writeFileSync(resolve(process.argv[3]),out)
else assert.deepEqual(JSON.parse(out),JSON.parse(readFileSync(new URL('./result.json',import.meta.url))))
console.log('等待与延后出招、主动授权、独立对手先攻、原停战交接和战后续玩均通过')
