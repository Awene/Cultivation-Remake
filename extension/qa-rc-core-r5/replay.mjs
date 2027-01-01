// node extension/qa-rc-core-r5/replay.mjs <已准备的工作目录>
// 只读 B4 合成战例，走原始开局、前序等待与隐匿、控制器、重载及下一楼。
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'

const root=resolve(process.argv[2]),job=join(root,'offline/extension')
process.env.REMAKE_B_PACK=join(root,'packs/regular')
process.env.REMAKE_B_FIXTURES=join(job,'qa-gameplay')
globalThis.fetch=async()=>assert.fail('只准固定回包')
const {runFixed,scenario,measure}=await import(pathToFileURL(join(job,'qa-gameplay-r4/cases.mjs')))
const {story,settle,han,li}=await import(pathToFileURL(join(job,'qa-live/fixtures.mjs')))
const receipts=(s,name='advance_battle')=>s.log.flatMap((call,i)=>{
 if(!call.calls.some(x=>x.name===name))return []
 const reply=s.log[i+1]?.messages.findLast(x=>x.role==='tool')
 return reply?[JSON.parse(reply.content)]:[]
})
const setOrder=(c,args)=>{c.queue[2]=['advance_battle',args]}
const reject=(s,message)=>{
 assert.equal(s.committed,false)
 assert.equal(s.result.status,'PAUSED_HARD_CONFLICT')
 const {error,conflicts}=s.result.settleOutcome
 const expected=message.includes('符')?/符箓名称、用量或实际使用者不符/:message.includes('阵')?/没有该次结阵回执/:/没有该次主动出手/
 assert.match([error,...(conflicts??[])].filter(Boolean).join(' '),expected)
}
const spell=(save)=>Object.keys(save.物品库).find(k=>save.物品库[k].名称==='青藤蚀骨符'||k==='青藤蚀骨符')
const count=(save,key)=>save.人物.韩映雪.持有.物品[key]??0
for(const id of ['hold','holdLook','holdNo','holdStill'])test(id+' 错误攻击被拒后补报结阵，整轮只结一次',async()=>{
 const c=await scenario(id),good=await scenario('spar2')
 const before=structuredClone(c.b.before)
 const key=spell(before)
 assert.ok(key)
 const saved=count(before,key)
 assert.ok(saved>0)
 c.queue.splice(3,0,good.queue[2])
 const s=await runFixed(c)
 const [wrong,ok]=receipts(s)
 assert.equal(wrong?.accepted,false)
 assert.match(wrong.error,/观察|出手|防守/)
 assert.equal(ok?.roundsSettled,1)
 assert.ok(s.committed,s.result.status)
 assert.equal(count(s.after,key),saved)
 assert.equal(s.step,2)
 const m=await measure(c,s)
 assert.equal(m.seconds,1)
 assert.equal(m.formations,1)
 assert.ok(m.battle.includes('[主要] 沈青舟：跳过'))
 assert.ok(m.battle.some(x=>x.includes('守山阵 注入20，20/20')))
 assert.equal(m.nextBattle.formations,1)
 assert.equal(m.nextBattle.rounds,2)
 assert.ok(m.nextBattle.committed)
})
test('主角漏单按明确待命处理，韩映雪自主用符，约定与实际回执分开',async()=>{
 const c=await scenario('hold')
 const key=spell(c.b.before)
 const previous=count(c.b.before,key)
 const args={rounds:1,orders:[c.queue[2][1].orders[1]]}
 const copy=structuredClone(args)
 setOrder(c,args)
 const s=await runFixed(c)
 assert.ok(s.committed,s.result.status)
 assert.deepEqual(args,copy)
 const m=await measure(c,s)
 assert.equal(m.seconds,1)
 assert.equal(m.formations,0)
 assert.equal(m.nextBattle.formations,0)
 assert.equal(count(s.after,key),previous-1)
 assert.ok(m.battle.includes('[主要] 沈青舟：跳过'))
 assert.ok(m.battle.includes('[额外] 沈青舟：跳过'))
 assert.ok(m.battle.some(x=>x.includes('韩映雪：青藤蚀骨符 −1')))
 assert.match(receipts(s)[0].约定差异,/没有守山阵结阵回执/)
 assert.match(s.brief,/没有守山阵结阵回执/)
})
test('留手进攻命令按武器与对象执行，未命中依然是攻击',async()=>{
 const c=await scenario('holdYes')
 const s=await runFixed(c)
 assert.ok(s.committed,s.result.status)
 const m=await measure(c,s)
 assert.ok(m.battle.some(x=>x.includes('沈青舟：赤霞玉折扇')&&x.includes('→ 韩映雪')&&x.includes('未命中')))
 assert.equal(m.seconds,1)
})
for(const [message,wrong] of [
 ['韩映雪消耗了一张青藤蚀骨符。',false],
 ['你消耗了一张青藤蚀骨符。',true],
 ['韩映雪打出两张青藤蚀骨符。',true],
 ['韩映雪已经布成了守山阵。',true],
 ['你留手进攻韩映雪。',true]
])for(const phase of ['handoff','story','memory'])test(phase+' '+message,async()=>{
 const c=await scenario('hold')
 setOrder(c,{rounds:1,orders:[c.queue[2][1].orders[1]]})
 if(phase==='handoff'){
  const claim=structuredClone(c.queue[3])
  claim[1].beats[0].summary=message
  // 只有错误提议才排入修正后的交接。工具已经执行，不再次推进战斗。
  c.queue.splice(3,wrong?0:1,claim)
  const key=spell(c.b.before)
  const previous=count(c.b.before,key)
  const s=await runFixed(c)
  assert.ok(s.committed,s.result.status)
  const attempts=s.log.flatMap(x=>x.calls.filter(t=>t.name==='submit_plan_handoff'))
  assert.equal(attempts.length,wrong?2:1)
  if(wrong){
   const [denied]=receipts(s,'submit_plan_handoff')
   assert.equal(denied?.accepted,false)
   assert.match(denied.error,/交接与战斗回执不符/)
  }
  assert.equal(receipts(s).length,1)
  assert.equal(count(s.after,key),previous-1)
  assert.equal(s.after.战况.已过轮数,1)
  assert.equal(Object.keys(s.after.战况.阵法??{}).length,0)
  return
 }
 if(phase==='story')c.queue[4]=story(message+'<panel id="1"/>')
 else c.queue[5]=settle({memoryOps:{addEvents:[{type:'见闻',participants:['player',han],knownBy:['player',han],summary:message,keywords:['切磋']}]}})
 const s=await runFixed(c)
 if(wrong)return reject(s,message)
 assert.ok(s.committed,s.result.status)
 if(phase==='memory')assert.equal(s.events.at(-1).summary,message)
})

for(const id of ['wrong','wrongKnown'])test(id+' 正确首笔通过，撤去的第二笔被拒，按有效首笔交接只写一次',async()=>{
 const c=await scenario(id)
 const corrected=await scenario('drop')
 c.queue.splice(3,3,...corrected.queue.slice(2))
 const s=await runFixed(c)
 const [first,second]=receipts(s,'change_assets')
 assert.ok(first&&!first.error&&first.accepted!==false)
 assert.equal(second?.accepted,false)
 assert.match(second.error,/撤回|取消|收付/)
 assert.ok(s.committed,s.result.status)
 const m=await measure(c,s)
 assert.equal(m.writes,2)
 assert.deepEqual(m.balances,[-3,3,0])
 assert.deepEqual(m.ledger,[[han,3]])
})
for(const verb of ['另付','另付给'])test(verb+' 两个收款人各收一笔，不能漏掉第二笔',async()=>{
 const c=await scenario('wrong')
 // 用原 swap 的已知姓名父楼验证两笔实付，匿名父楼另验。
 c.b=(await scenario('swap')).b
 c.order='我付给韩映雪三枚灵石作茶钱，'+verb+'厉无常五枚灵石作路费。'
 const s=await runFixed(c)
 assert.ok(s.committed,s.result.status)
 const m=await measure(c,s)
 assert.equal(m.writes,2)
 assert.deepEqual(m.balances,[-8,3,5])
 assert.deepEqual(m.ledger,[[han,3],[li,5]])
})

test('双人付款有合法回执也不能借机公开未认识者的真名',async()=>{
 const c=await scenario('wrong')
 c.order='我付给韩映雪三枚灵石作茶钱，另付厉无常五枚灵石作路费。'
 const s=await runFixed(c)
 const payments=receipts(s,'change_assets')
 assert.equal(payments.length,2)
 assert.ok(payments.every(x=>!x.error&&x.accepted!==false))
 assert.equal(s.committed,false)
 assert.equal(s.result.status,'PAUSED_HARD_CONFLICT')
 assert.match(s.result.settleOutcome.error,/未公开姓名/)
})
