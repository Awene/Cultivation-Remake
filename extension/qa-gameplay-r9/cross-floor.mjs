// Reproduce the cross-floor error, then change only the final memory payload to split causes from effects.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {setup,parent,group,copy,replay,han,li,prior} from '../qa-gameplay-r7/cases.mjs'
import {readback} from './read.mjs'
globalThis.fetch=()=>assert.fail('offline only')
const command=readFileSync(new URL('natural.ndjson',import.meta.url),'utf8').trim().split(/\r?\n/).map(JSON.parse).find(e=>e.id==='command')
const base=await parent()
const c=await setup('command',base)
assert.equal(c.order,command.order)
const describe=(chat,probes=[])=>{
  const msg=chat.at(-1),slot=msg.variables[msg.swipe_id],meta=slot.remake_meta
  const s=slot.stat_data,loaded=readback(copy(chat),probes)
  return {loaded,probes,panels:meta.panels,roles:[s.玩家名,'韩映雪','厉无常'].map(name=>({name,id:name===s.玩家名?'player':s.人物[name].人物ID})),
    contract:s.天地灵宝,prose:msg.mes,newEvents:meta.memoryDelta.newEvents}
}
const earlier=describe(base.chat)
assert.equal(earlier.loaded.gu,han)
assert.equal(earlier.loaded.events[0].who[li],false)
const plan=command.queue.filter(([k])=>k==='submit_plan_handoff').at(-1)[1]
assert.deepEqual(plan.refs.events[0].audience,['player',han])
assert.ok(plan.visibilityGuards.some(g=>g.includes('无从知道蛊为何物')))
assert.ok(!command.outcome.tools.includes('use_relic'))
const actual=await replay(c,group(command))
assert.ok(actual.committed)
const current=describe(actual.chat)
if(process.argv[2]){
  const disk=JSON.parse(readFileSync(join(process.argv[2],'command.synthetic.json'),'utf8'))
  assert.deepEqual(describe(disk),current)
  assert.deepEqual(describe(disk.slice(0,3)),earlier)
}
assert.equal(current.loaded.statHash,'1f746485d7f382cd')
assert.equal(current.loaded.gu,han)
assert.deepEqual(current.loaded.focus,[8])
assert.deepEqual(Object.keys(current.panels),['start'])
assert.doesNotMatch(current.prose,/蛊契|问心蛊/)
assert.deepEqual(current.loaded.events.map(e=>e.who[li]),[false,true])
const leak=current.probes.find(p=>p.audience===li&&p.event==='evt_f4_s0_1')
assert.match(leak.actualBriefLine,/蛊契之权/)
console.log('R9 original P0',leak.actualBriefLine)
const fixed=copy(command)
const ops=fixed.queue.at(-1)[1].memoryOps
ops.addEvents=[
  {type:'关系转折',summary:'沈青舟依已有蛊契命韩映雪把手放在石桌上，韩映雪照做，仍保留自己的看法。',participants:['player',han],knownBy:['player',han],keywords:['蛊契','韩映雪'],importance:'中'},
  {type:'见闻',summary:'韩映雪把手放在石桌上，说自己仍想练剑，厉无常在树下。',participants:['player',han,li],knownBy:['player',han,li],keywords:['韩映雪','石桌','练剑'],importance:'中'}
]
const split=await replay(c,group(fixed))
assert.ok(split.committed)
const control=describe(split.chat)
assert.deepEqual(control.loaded.events.map(e=>e.who[li]),[false,false,true])
assert.deepEqual(control.loaded.events.map(e=>e.who[han]),[true,true,true])
assert.deepEqual(control.contract,current.contract)
assert.deepEqual(control.loaded.clock,current.loaded.clock)
assert.deepEqual(control.loaded.focus,current.loaded.focus)
assert.equal(control.prose,current.prose)
const evidence={runtime:'f9dc9cea843eb7d0fb6f6ffd065b053b0b3825fa',source:'R9 command seq 24-33 real DS planning + verification, fixed prose. Parent is older replay. Split is offline only.',
  parentInput:prior('gu').order,parent:earlier,order:command.order,groups:command.groups,queue:command.queue,trial:command.outcome.trial,
  rejects:command.outcome.rejects,original:current,controlChange:ops,split:control}
const json=JSON.stringify(evidence,null,2)+'\n'
assert.doesNotMatch(json,/sk-[\w-]{12,}|AIza[\w-]{19,}|[A-Za-z]:[\\/]|Bearer [\w-]{14,}|https?:\/\/|authorization|api[_-]?key|password|secret[_-]?key|remake_gzip|stat_data/i)
const file=new URL('cross-floor.json',import.meta.url)
if(process.argv[2])writeFileSync(file,json,{flag:'wx'})
else assert.deepEqual(evidence,JSON.parse(readFileSync(file)))
console.log('split control',control.loaded.statHash,control.loaded.events.map(e=>e.who[li]))
