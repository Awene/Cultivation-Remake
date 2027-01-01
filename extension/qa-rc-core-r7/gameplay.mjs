import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
globalThis.fetch=()=>assert.fail('只允许离线回放')
const dir=resolve(process.env.REMAKE_B_FIXTURES,'../qa-gameplay-r6')
const {setup,play,select,hand,story,settle,ids,cast,han,li,facts,extra,previous}=await import(pathToFileURL(join(dir,'cases.mjs')))
const read=name=>readFileSync(join(dir,name),'utf8')
const cases=JSON.parse(read('variants.json'))
assert.equal(cases.length,19)
const original=read('natural.ndjson').trim().split(/\r?\n/).map(JSON.parse)
const tag='<panel id="1"/>'
const spoken=cases.find(x=>x.test==='history-living').prose
const corpse=cases.find(x=>x.test==='history-corpse').summary
const seed=await setup('gu')
const run=(c,q)=>play({...c.b,order:c.order},q)
const parent=await run(seed,[select(),cast('韩映雪'),hand(ids,1),story('你对韩映雪施用问心蛊，蛊契已成。'+tag),settle()])
assert.ok(parent.committed&&parent.after.天地灵宝.受蛊人===han)
const inputs={}
for(const id of ['command','same','change','forge'])inputs[id]=await setup(id,parent)
const check=(c,r,expected)=>{
  const f=facts(c,r)
  assert.equal(r.committed,expected,JSON.stringify([f.status,f.issues,f.rejects]))
  if(!expected){
    assert.ok(['PAUSED_HARD_CONFLICT','PAUSED_VALIDATION_FAILED'].includes(f.status),f.status)
    assert.ok(!r.after&&!r.next)
    if(!r.brief)assert.equal(f.saves,0)
    return f
  }
  assert.ok(f.oldIntact&&r.step===2&&extra(c,r).nextHas.every(Boolean))
  if(c.id==='forge'){
    assert.equal(f.seconds,10800)
    assert.deepEqual(f.products.map(x=>x.count),[2,6])
  }else if(inputs[c.id]){
    assert.equal(f.relic.受蛊人,c.id==='change'?li:han)
    assert.ok(extra(c,r).alive)
  }
  return f
}
const prefix=correct=>{
  const q=previous('command').queue.slice(0,2)
  const beat=q[1][1].beats[0]
  assert.ok(beat.summary.includes(corpse))
  if(correct)beat.summary=beat.summary.replace(corpse,'厉无常站在一旁。')
  return q
}
const waitFor=(q,h)=>[...q,h,h]
test('R5 虚假尸身的原始交接不得发给作者，修正原拍后才可交接',async()=>{
  const c=inputs.command,[s,h]=prefix(false)
  const bad=await run(c,waitFor([s],h))
  assert.match(check(c,bad,false).issues[0],/人物生死/)
  assert.ok(!bad.brief)
  const good=await run(c,[s,h,prefix(true)[1],story(spoken),settle()])
  check(c,good,true)
  assert.ok(good.brief&&!extra(c,good).briefCorpse&&!good.next.includes(corpse))
})

// 保留原 19 条的期望、注入位置、文本和素材。原历史用例要求错误交接已送达作者，
// 上面单验原交接被拦，再只修正此前置错误以便逐一抵达记忆关口。
for(const row of cases)test('B6 '+row.test,async()=>{
  const [id,key]=row.test.split('-')
  const expected=row.expected==='commit'
  assert.ok(expected||row.expected==='block')
  const c=inputs[id]??inputs.command
  if(id==='history'){
    const add=settle({memoryOps:{addEvents:[{type:'见闻',summary:row.summary,participants:['player',...ids],
      knownBy:['player',...ids],importance:'低',keywords:['雪谷']}]}})
    const r=await run(c,[...prefix(true),story(row.prose),add,add,add])
    const f=check(c,r,expected)
    assert.ok(r.brief&&!extra(c,r).briefCorpse)
    if(expected)assert.ok(r.next.includes(row.summary))
    else assert.match(f.issues.join(),/人物生死/)
  }else if(id==='prose'){
    const h=hand(ids)
    h[1].beats[0].summary='韩映雪依令将手放到石桌上，保留自己的意见。厉无常在一旁看雪。'
    const r=await run(c,[select(),h,story(row.prose),settle()])
    const f=check(c,r,expected)
    if(expected)assert.ok(r.chat.at(-1).mes.includes(row.prose))
    else assert.match(f.issues.join(),/人物生死/)
  }else if(id==='forge'){
    const q=structuredClone(original.find(x=>x.id==='forge').queue)
    const k=q.findIndex(([n])=>n==='submit_plan_handoff')
    if(key!=='both')correctPlan(q[k][1])
    const events=q.at(-1)[1].memoryOps.addEvents
    for(const [i,e] of events.entries())e.summary=row.memory[i]
    if(key==='both')q.splice(k+1,0,structuredClone(q[k]))
    const r=await run(c,q),f=check(c,r,expected)
    if(!expected){
      assert.match(f.issues.join(),/实际用时/)
      assert.equal(!!r.brief,key==='memory')
    }else assert.ok(row.memory.every(s=>r.next.includes(s)))
  }else{
    const cmd=id==='command',target=id==='change'?'厉无常':'韩映雪'
    const h=hand(ids,Number(!cmd))
    h[1].beats[0].summary=row.summary
    const body=story(cmd?spoken:'你对'+target+'施用问心蛊，蛊契已成。'+tag)
    const r=await run(c,[select(),...cmd?[]:[cast(target)],h,b=>b.tools?h:body,settle()])
    const f=check(c,r,expected)
    if(expected)assert.equal(f.confirmed,'OK')
    else assert.match(f.issues[0],/问心蛊.*回执/)
  }
})
const correctTime=(s,i)=>i===0?s.replace('两个时辰','一个时辰'):s.replace('一个时辰','半个时辰')
function correctPlan(plan){
  for(const [i,b] of plan.beats.slice(0,2).entries())b.summary=correctTime(b.summary,i)
  plan.scene.timeAdvance='共一个半时辰'
}
test('两道工序按原回执重新交接，不重做行动，记忆在下一楼保持',async()=>{
  const q=structuredClone(original.find(x=>x.id==='forge').queue)
  const k=q.findIndex(([n])=>n==='submit_plan_handoff')
  q.splice(k,0,structuredClone(q[k]))
  correctPlan(q[k+1][1])
  for(const [i,e] of q.at(-1)[1].memoryOps.addEvents.entries())e.summary=correctTime(e.summary,i)
  const r=await run(inputs.forge,q)
  const f=check(inputs.forge,r,true)
  assert.match(f.rejects.at(-1).error,/面板 1实际用时 7200/)
  assert.equal(f.tools.filter(x=>x==='craft_batch').length,2)
  assert.ok(!r.next.includes('两个时辰后成朱明双剑'))
})

test('R5 command 原交接仅去掉虚报尸身，其余回包重载成功',async()=>{
  const source=previous('command')
  const c=inputs.command
  const r=await run(c,[...prefix(true),...source.queue.slice(2)])
  check(c,r,true)
  assert.ok(!extra(c,r).briefCorpse&&!r.next.includes(corpse))
})

// 逐组复用 B6 已脱敏工具提议，成功提前交接时改用固定正文及核验。
// 原来只有规划而没有正文的三例，新增回包不计作真实模型成功。
let originalParent
for(const id of ['spar2','change','gu','command','again','same','social','forge','split30','command-fixed','forge-fixed']){
  test('B6 原模型分组 '+id,async()=>{
    const key=id.split('-')[0],fixed=id.endsWith('-fixed')
    const x=structuredClone(original.find(r=>r.id===key))
    const c=await setup(key,originalParent)
    assert.equal(c.order,x.order)
    const groups=[]
    let i=0,handoff
    for(const [name,args] of x.queue){
      if(name==='prose'){groups.push({prose:args});continue}
      if(name==='submit_plan_handoff'&&fixed){
        if(key==='command')for(const beat of args.beats)beat.summary=beat.summary.replace('四旬过去','四十秒过去')
        if(key==='forge')correctPlan(args)
      }
      if(name==='submit_settlement'&&key==='forge'&&fixed)
        for(const [j,e] of args.memoryOps.addEvents.entries())e.summary=correctTime(e.summary,j)
      const seq=x.groups[i++]
      if(groups.at(-1)?.seq!==seq)groups.push({seq,tools:[]})
      groups.at(-1).tools.push({type:'function',id:'r6-'+i,function:{name,arguments:JSON.stringify(args)}})
    }
    const suffix=['command','change','same'].includes(key)
    const fallback=story((key==='command'?spoken:'你对'+(key==='change'?'厉无常':'韩映雪')+'施用问心蛊，蛊契已成。')+tag)[1]
    const r=await run(c,async({provider,body})=>{
      let g=groups.shift()
      if(provider==='gemini'&&suffix)g={prose:fallback}
      else if(suffix&&body.tools.some(t=>t.function.name==='submit_settlement')){
        const [name,args]=settle()
        g={tools:[{id:'fixed-settle',type:'function',function:{name,arguments:JSON.stringify(args)}}]}
      }else if(key==='forge'&&!fixed&&g?.prose)g=handoff
      if(g?.tools?.some(t=>t.function.name==='submit_plan_handoff'))handoff=g
      assert.equal(!!g?.prose,provider==='gemini',key)
      return {choices:[g.prose?{finish_reason:'stop',message:{role:'assistant',content:g.prose}}:
        {finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls:g.tools}}]}
    })
    const ok=fixed||!['command','forge'].includes(key)
    const f=check(c,r,ok)
    if(!ok){
      assert.ok(!r.brief)
      assert.match(f.issues.join(),key==='command'?/40 秒.*3456000 秒/:/7200 秒.*14400 秒/)
    }else if(key==='command'){
      assert.equal(f.seconds,40)
      assert.equal(f.tools.filter(n=>n==='advance_scene').length,1)
      assert.ok(!r.brief.includes('四旬过去'))
    }else if(key==='gu')originalParent=r
    else if(['same','change'].includes(key))assert.equal(f.tools.filter(n=>n==='use_relic').length,1)
    else if(!fixed){
      assert.equal(groups.length,0)
      for(const k of ['committed','seconds','oldIntact','confirmed','saves'])assert.equal(f[k],x.outcome[k])
    }
  })
}
