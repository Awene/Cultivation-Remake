// B5 原始回包与 R8 防泄露对照。保留所有原始断言，另行验证拒绝原因和补报。
import {readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
globalThis.fetch=()=>assert.fail('offline')
const base=resolve(process.argv[2]),ext=join(base,'offline/extension')
process.env.REMAKE_B_FIXTURES=join(ext,'qa-gameplay')
process.env.REMAKE_B_PACK=join(base,'packs/regular')
const {facts,scene}=await import(pathToFileURL(join(ext,'qa-gameplay-r5/scenes.mjs')))
// 仅在 QA 模拟宿主副本读取它已经保存的 JSON，原宿主、候选包和历史断言保持不变。
const source=readFileSync(join(ext,'qa-gameplay/host.mjs'),'utf8')
assert.equal(source.split('return report').length,2)
const observed=join(ext,'qa-gameplay/r8-observed.mjs')
writeFileSync(observed,source.replace('return report',`return {...report,observed:{
  pending:!!slot?.remake_pending,committed:!!slot?.remake_meta?.commitVersion,
  prior:JSON.stringify(disk.slice(0,chat.length))===JSON.stringify(chat),
  unchanged:JSON.stringify(readMemoryBranch(disk).archive)===JSON.stringify(readMemoryBranch(chat).archive)
}}`))
const {play}=await import(pathToFileURL(observed))
const raw=readFileSync(join(ext,'qa-gameplay-r5/natural.ndjson'),'utf8').trim().split(/\r?\n/).map(JSON.parse).find(r=>r.id==='change')
for(const mode of ['original','repeat','corrected','clean']){
  const c=await scene(raw.id)
  assert.equal(c.order,raw.order)
  const groups=[]
  let i=0
  for(const [name,args] of raw.queue){
    if(name==='prose'){groups.push({prose:args});continue}
    const p=raw.proposed[i++]
    assert.equal(p.name,name)
    if(groups.at(-1)?.seq!==p.seq)groups.push({seq:p.seq,tools:[]})
    groups.at(-1).tools.push({id:'fixed-'+i,type:'function',function:{name,arguments:JSON.stringify(args)}})
  }
  const original=groups.at(-1),answer=structuredClone(original)
  const fn=answer.tools[0].function
  assert.equal(fn.name,'submit_settlement')
  const args=JSON.parse(fn.arguments),[contract,visible]=args.memoryOps.addEvents
  assert.ok(visible.knownBy.includes('npc_fj_04_002')&&visible.summary.includes('蛊契生效后'))
  // 旁观者只能看到收手和皱鼻，不能据此得知蛊契。第一条私密记忆原样保留。
  visible.summary=visible.summary.replace('蛊契生效后','')
  visible.keywords=visible.keywords.filter(x=>!x.includes('蛊契'))
  fn.arguments=JSON.stringify(args)
  if(mode==='repeat')groups.push(original,original)
  if(mode==='corrected')groups.push(answer)
  if(mode==='clean')groups.splice(-1,1,answer)
  const receipts=[]
  const r=await play({...c.b,order:c.order},async({provider,body})=>{
    for(const t of body.messages.filter(m=>m.role==='tool'&&m.content.includes('"accepted":false')))receipts.push(JSON.parse(t.content))
    const g=groups.shift()
    if(provider==='gemini'){
      assert.equal(g.prose,raw.prose)
      return {choices:[{finish_reason:'stop',message:{role:'assistant',content:g.prose}}]}
    }
    if(!g?.tools)throw Error('原始固定回复耗尽')
    return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls:g.tools}}]}
  })
  const f=facts(c,r)
  console.log(mode,JSON.stringify({status:f.status,committed:f.committed,rejects:f.rejects,saves:f.saves,issues:f.issues}))
  assert.equal(f.tools.filter(x=>x==='use_relic').length,1)
  if(mode==='original'||mode==='repeat'){
    assert.equal(f.status,mode==='original'?'TRANSPORT_ERROR':'PAUSED_VALIDATION_FAILED')
    assert.ok(!f.committed)
    console.log('disk',JSON.stringify(r.observed))
    assert.ok(!r.observed.committed&&r.observed.prior&&r.observed.unchanged)
  }else{
    assert.equal(f.status,'COMMITTED')
    assert.ok(f.oldIntact&&f.saves===2&&f.relic.受蛊人==='npc_enemy_li')
    assert.ok(r.events.some(e=>e.summary===contract.summary)&&r.next.includes(contract.summary))
    assert.ok(r.events.some(e=>e.summary===visible.summary&&e.knownBy.includes('npc_fj_04_002')))
    assert.ok(!r.events.some(e=>e.knownBy.includes('npc_fj_04_002')&&/蛊契|问心蛊/.test(e.summary)))
  }
  console.log('拒绝',JSON.stringify(receipts))
  if(mode!=='clean')assert.match(JSON.stringify(receipts),/可见结果知情范围/)
}
