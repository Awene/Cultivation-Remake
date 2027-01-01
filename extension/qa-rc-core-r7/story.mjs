import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
globalThis.fetch=()=>assert.fail('只允许固定回放')
const base=resolve(process.env.REMAKE_B_FIXTURES,'../../../story/extension')
const load=f=>import(pathToFileURL(join(base,f+'.mjs')))
const A=await load('qa-story-r6/stories'),X=await load('qa-live/fixtures'),H=await load('qa-story-r3/host')
const source=name=>JSON.parse(readFileSync(join(base,'qa-story-r6',name+'.json')))
const cause='林弦已经身亡，地上只剩下林弦的尸身。'
const sampleRun=async(name,c,frame)=>{
  const groups=c.requests.slice()
  let author=false
  const r=await A.run(name,frame??await A.frame(name),q=>{
    const row=groups.shift()
    if(q.provider==='gemini'){
      author=true
      assert.ok(!JSON.stringify(q.body.messages).includes(cause))
      assert.equal(row.stage,'write')
      return X.scripted([['prose',c.raw]],A.presets)(q)
    }
    const tool_calls=row.calls.map(({tool,args},i)=>({id:'fixed_'+groups.length+'_'+i,type:'function',function:{name:tool,arguments:JSON.stringify(args)}}))
    return {choices:[{message:{role:'assistant',content:null,tool_calls},finish_reason:'tool_calls'}]}
  })
  assert.ok(!r.evidence.service)
  return {...r,author}
}
function complete(r){
  const e=r.evidence
  assert.ok(r.next&&e.row.ok&&e.row.checks.meow&&e.row.checks.reloaded&&e.disk.saved.committed&&!e.disk.saved.pending,
    JSON.stringify([e.row.failure,e.row.rejections,e.requests.at(-1).receipt?.preview]))
}
for(const keys of [['field','observe'],['firstGu','guAfter'],['revise']])test('A6 原组 '+keys.join('→'),async()=>{
  let frame
  for(const key of keys){
    const c=source(key)
    const r=await sampleRun(key,c,frame)
    complete(r)
    for(const k of ['raw','saved','event','panels'])assert.deepEqual(JSON.parse(JSON.stringify(r.evidence))[k],c[k])
    frame=r.next
  }
})
for(const stage of ['handoff','body','memory','all','fact','locked','stopAt'])test('A6 在世者死亡注入 '+stage,async()=>{
  const c=source('firstGu'),h=c.requests[2],args=h.calls[0].args
  if(['handoff','all'].includes(stage))args.beats[1].summary=cause
  if(stage==='fact')args.beats[1].newFacts=[cause]
  if(stage==='locked')args.factsLocked=[cause]
  if(stage==='stopAt')args.stopAt=cause
  if(['body','all'].includes(stage))c.raw=c.raw.replace('<story_end/>',cause+'\n<story_end/>')
  if(['memory','all'].includes(stage))c.requests.at(-1).calls[0].args.memoryOps.addEvents[0].summary=cause
  const early=!['body','memory'].includes(stage)
  if(early)c.requests.splice(3,0,structuredClone(h))
  const {evidence:e,next,author}=await sampleRun('firstGu',c)
  assert.equal(author,!early)
  assert.equal(e.row.tools.filter(x=>x==='use_relic').length,1)
  assert.ok(!next&&!e.row.committed)
  assert.equal(e.row.failure,early?'PAUSED_VALIDATION_FAILED':'PAUSED_HARD_CONFLICT')
  if(early)assert.match(e.requests.at(-1).receipt.preview,/人物生死/)
})
test('A6 先撤销初步设想再明确改选，实际工具结契一次',async()=>{
  const f=await A.frame('gu'),order='我原本想对周砚使用问心蛊，算了，改为只对林弦使用问心蛊。'
  const {tool,args}=source('gu').requests[1].calls[0]
  const r=await A.fixed('gu',f,[X.select(),[tool,args],X.hand(f.initial.presentNpcIds,1),
    X.story('你对林弦施用问心蛊，蛊契结成。<panel id="1"/>林弦依命停手，自己说怕药受潮。周砚仍在理绳。'),X.settle()],order)
  complete(r)
  const s=H.snapshot(r.next)
  assert.equal(s.天地灵宝.受蛊人,s.人物.林弦.人物ID)
  assert.notEqual(s.天地灵宝.受蛊人,s.人物.周砚.人物ID)
  assert.equal(r.evidence.row.tools.filter(x=>x==='use_relic').length,1)
})
for(const stage of ['handoff','body','correct'])test('A6 单炉 3600 秒 '+stage,async()=>{
  const c=source('furnace')
  const i=c.requests.findIndex(x=>x.calls[0]?.tool==='submit_plan_handoff')
  const h=c.requests[i]
  if(stage==='handoff')c.requests.splice(i+1,0,structuredClone(h))
  else h.calls[0].args.beats[0].summary=h.calls[0].args.beats[0].summary.replace('一时辰','半个时辰')
  if(stage==='correct')c.raw=c.raw.replace('一时辰','半个时辰')
  const r=await sampleRun('furnace',c),e=r.evidence
  assert.equal(e.row.tools.filter(x=>x==='craft_batch').length,1)
  if(stage==='correct'){
    complete(r)
    assert.deepEqual(JSON.parse(JSON.stringify(e.saved)),c.saved)
    assert.deepEqual(JSON.parse(JSON.stringify(e.panels)),c.panels)
    assert.match(e.raw,/两粒地品/)
    assert.equal(e.panels[1].production.planned,2)
  }else{
    assert.ok(!r.next&&!e.row.committed)
    assert.equal(r.author,stage==='body')
    assert.equal(e.row.failure,stage==='handoff'?'PAUSED_VALIDATION_FAILED':'PAUSED_HARD_CONFLICT')
    if(stage==='handoff')assert.match(e.requests.at(-1).receipt.preview,/3600.*7200/)
  }
})
