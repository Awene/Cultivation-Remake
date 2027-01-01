// 从 A5/B5 的无凭据测试目录加载，运行原始工具分组和额外的反向断言。
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
globalThis.fetch=()=>assert.fail('只允许固定回放')
const fixtures=resolve(process.env.REMAKE_B_FIXTURES)
const from=p=>import(pathToFileURL(join(fixtures,'..',p+'.mjs')))
const {scene,play,facts,ids,cast,match,turn,copy}=await from('qa-gameplay-r5/scenes')
const {select,story,settle,hand,han,li}=await from('qa-live/fixtures')
const runs=readFileSync(join(fixtures,'../qa-gameplay-r5/natural.ndjson'),'utf8').trim().split(/\r?\n/).map(JSON.parse)
assert.equal(runs.length,11)
assert.equal(runs.reduce((n,x)=>n+x.calls,0),72)
let parent
// 与 R5 一致地按请求序号还原并行调用，沿用原文和原核验提议。只改变两条已知误拦的预期。
for(const x of runs)test('B5 原工具分组 '+x.id,async()=>{
  const c=await scene(x.id,parent)
  assert.equal(c.order,x.order)
  const groups=[]
  let i=0
  for(const [name,args] of x.queue){
    if(name==='prose'){groups.push({prose:args});continue}
    const p=x.proposed[i++]
    assert.equal(p.name,name)
    if(groups.at(-1)?.seq!==p.seq)groups.push({seq:p.seq,tools:[]})
    groups.at(-1).tools.push({id:'fixed-'+i,type:'function',function:{name,arguments:JSON.stringify(args)}})
  }
  assert.equal(i,x.proposed.length)
  assert.equal(groups.filter(g=>g.tools).length,x.calls)
  const r=await play({...c.b,order:c.order},async({provider})=>{
    const g=groups.shift()
    if(provider==='gemini'){
      assert.equal(g.prose,x.prose)
      return {choices:[{finish_reason:'stop',message:{role:'assistant',content:g.prose}}]}
    }
    assert.ok(g.tools)
    return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls:g.tools}}]}
  })
  assert.equal(groups.length,0)
  const f=facts(c,r)
  if(x.id==='gu')parent=r
  if(['spar2','change'].includes(x.id)){
    assert.equal(x.status,'PAUSED_HARD_CONFLICT')
    assert.equal(f.status,'COMMITTED')
    assert.equal(f.confirmed,'OK')
    assert.ok(f.oldIntact&&f.saves===2)
    const message=x.queue.at(-1)[1].memoryOps.addEvents[0].summary
    assert.ok(r.events.some(e=>e.summary===message))
    assert.ok(r.next.includes(message))
    if(x.id==='spar2'){
      assert.equal(f.rounds,1)
      assert.equal(f.formations,0)
      assert.equal(f.seconds,1)
      assert.equal(f.battle.join().match(/韩映雪：青藤蚀骨符 −1/g)?.length,1)
      assert.match(f.battle.join(),/沈青舟：跳过/)
      assert.doesNotMatch(f.battle.join(),/沈青舟：[^\n]*→/)
    }else{
      assert.equal(f.relic.受蛊人,li)
      assert.equal(f.tools.filter(x=>x==='use_relic').length,1)
    }
  }else{
    for(const k of ['status','committed','issues','seconds','relic','confirmed','oldIntact','saves','tools','panels','receipts','battle','ledger','products','delta','rejects'])
      assert.deepEqual(copy(f)[k],x[k],x.id+' '+k)
  }
})
const settleWith=message=>settle({memoryOps:{addEvents:[{type:'见闻',summary:message,participants:['player',...ids],knownBy:['player',...ids],keywords:['切磋'],importance:'低'}]}})
const shot=()=>turn(undefined,{类型:'结阵',功法:'天星阵'})
const create=()=>turn(undefined,{类型:'结阵',功法:'守山阵'})
for(const [use,description,ok] of [
  [shot,'韩映雪布置天星阵失败。',true],
  [shot,'韩映雪布置守山阵失败。',false],
  [shot,'韩映雪未结成天星阵。',true],
  [shot,'韩映雪结成天星阵。',false],
  [turn,'韩映雪布置天星阵失败。',false],
  [turn,'韩映雪没有结成天星阵。',true],
  [create,'韩映雪布置守山阵失败。',false],
  [create,'韩映雪并未结成守山阵。',false],
  [create,'韩映雪没结成长风阵，却布成了守山阵。',true],
  [create,'韩映雪未结成长风阵，沈青舟却布成了守山阵。',false]
])test(use.name+' 记忆与下一楼 '+description,async()=>{
  const c=await scene('spar2')
  const r=await play({...c.b,order:c.order},[select('战斗搜刮'),match,use(),hand(ids,1),story('两人切磋一轮。<panel id="1"/>'),settleWith(description)])
  const f=facts(c,r)
  assert.equal(f.committed,ok)
  if(ok){
    assert.ok(f.oldIntact&&f.saves===2)
    assert.equal(f.rounds,1)
    assert.equal(f.formations,Number(use===create))
    if(use===shot)assert.match(f.battle.join(),/阵法未掌握/)
    assert.ok(r.next.includes(description))
  }else{
    assert.equal(f.status,'PAUSED_HARD_CONFLICT')
    assert.match(f.issues.join(),/战斗回执/)
    assert.ok(!r.next&&!r.after)
  }
})
for(const [kind,lie,truth] of [
  ['gu','你未对厉无常、而改对韩映雪施下问心蛊。','你未对韩映雪、而改对厉无常施下问心蛊。'],
  ['battle','韩映雪尚未结成守山阵。','韩映雪结成了守山阵。']
])test(kind+' 交接补正不能重做已执行动作',async()=>{
  const gu=kind==='gu',c=await scene(gu?'change':'spar2')
  const report=text=>{
    const h=hand(ids,1)
    h[1].beats[0].summary=text
    return h
  }
  const events=gu?[select(),cast('厉无常')]:[select('战斗搜刮'),match,create()]
  const r=await play({...c.b,order:c.order},[...events,report(lie),report(truth),story(truth+'<panel id="1"/>'),settle()])
  const f=facts(c,r)
  assert.equal(f.status,'COMMITTED')
  assert.ok(f.oldIntact&&f.saves===2)
  assert.equal(f.tools.filter(t=>t==='submit_plan_handoff').length,2)
  assert.equal(f.tools.filter(t=>t===(gu?'use_relic':'advance_battle')).length,1)
  assert.ok(f.rejects.some(e=>(gu?/问心蛊/:/战斗回执/).test(e.error)))
  if(gu)assert.equal(f.relic.受蛊人,li)
  else assert.ok(f.seconds===1&&f.rounds===1&&f.formations===1)
  assert.ok(!r.next.includes(lie))
})
