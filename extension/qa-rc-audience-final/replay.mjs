// 在已构建的 regular 包上运行 B9 的固定回包。只在新建的观察目录放夹具。
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve,join} from 'node:path'
globalThis.fetch=()=>assert.fail('offline')
const [,,work,pack]=process.argv
const dir=resolve(work),root=resolve(pack)
const rev='d6d1294e30c04ac3558d880f17962c917716e5ff'
const src=name=>execFileSync('git',['show',rev+':extension/qa-gameplay-r9/'+name],{encoding:'utf8'})
const sample=JSON.parse(src('cross-floor.json'))
const read=p=>readFileSync(p,'utf8').replaceAll('\r','')
for(const name of ['gu-receipts','fact-audience']){
  const p='cultivation-remake/src/'+name+'.mjs'
  assert.ok(read(join(root,p))===read(join('extension',p)),name)
}
execFileSync(process.execPath,['extension/qa-rc-facts-r8/prepare.mjs',dir,root])
const load=p=>import(pathToFileURL(join(dir,'extension',p+'.mjs')))
const helpers=join(dir,'extension/qa-gameplay-r9')
mkdirSync(helpers)
writeFileSync(join(helpers,'read.mjs'),src('read.mjs'),{flag:'wx'})
process.env.REMAKE_B_PACK=root
process.env.REMAKE_B_FIXTURES=join(dir,'extension/qa-gameplay')
const {parent,setup,replay,group,copy,han,li}=await load('qa-gameplay-r7/cases')
const {readback}=await load('qa-gameplay-r9/read')
const base=await parent(),c=await setup('command',base)
assert.deepEqual(readback(base.chat),sample.parent.loaded)
assert.equal(c.order,sample.order)
const original={queue:sample.queue,groups:sample.groups}
const split=copy(original)
split.queue.at(-1)[1].memoryOps=sample.controlChange
const again=fix=>{
  const chunks=group(original)
  const last=group(fix).at(-1)
  assert.equal(last.tools[0].function.name,'submit_settlement')
  chunks.push(last)
  return replay(c,chunks)
}
const checkReason=r=>{
  const retry=r.log.at(-1)
  assert.equal(retry.stage,'verify')
  const receipt=retry.messages.findLast(m=>m.role==='tool')
  assert.match(receipt.content,/手段与可见结果知情范围不同/)
  assert.equal(r.log.filter(m=>m.stage==='verify').length,3)
  assert.equal(r.log.filter(m=>m.stage==='plan').length,new Set(sample.groups.slice(1,-2)).size)
}
const wrong=await again(original)
assert.equal(wrong.committed,false)
checkReason(wrong)
const clean=await replay(c,group(split)),fixed=await again(split)
checkReason(fixed)
for(const result of [clean,fixed]){
  assert.equal(result.committed,true)
  const probes=[]
  const actual=readback(result.chat,probes)
  assert.deepEqual(actual,sample.split.loaded)
  assert.deepEqual(probes,sample.split.probes)
  assert.deepEqual(actual.events.map(e=>e.who[li]),[false,false,true])
  assert.deepEqual(actual.events.map(e=>e.who[han]),[true,true,true])
  assert.deepEqual(actual.clock,sample.parent.loaded.clock)
  assert.deepEqual(actual.focus,[8])
  assert.deepEqual(result.after.天地灵宝,sample.parent.contract)
  assert.equal(result.chat.at(-1).mes,sample.original.prose)
  assert.deepEqual(result.meta.panels,sample.original.panels)
  assert.deepEqual(readback(result.chat.slice(0,3)),sample.parent.loaded)
}
console.log(JSON.stringify({qa:rev,wrongCommitted:wrong.committed,corrected:fixed.committed,split:clean.committed,
  parent:base.meta.statHash,final:fixed.meta.statHash,probesPerRun:sample.split.probes.length,
  observer:sample.split.loaded.events.map(e=>e.who[li]),seconds:0,focus:sample.split.loaded.focus}))
