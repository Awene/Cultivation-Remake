// 仅在目录中的 QA 观察器进行挂载，禁止加载替换产品代码的旧 overlay。
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const lab=resolve(process.argv[2]),out=join(lab,'gameplay')
const ext=resolve('extension'),src=join(ext,'qa-gameplay-r8')
process.env.REMAKE_B_PACK=join(lab,'packs/regular')
process.env.REMAKE_B_FIXTURES=join(lab,'fixtures/extension/qa-gameplay')
globalThis.fetch=()=>assert.fail('offline only')
const pin=JSON.parse(readFileSync(join(lab,'packages.json')))
const old=JSON.parse(readFileSync(join(lab,'fixtures/extension/qa-rc-candidate-r4/packages.json')))
assert.equal(pin.packages.regular.sha256,old.packages.regular.sha256)
const read=(p,file)=>readFileSync(join(p,file),'utf8').replaceAll('\r','')
mkdirSync(out,{recursive:true})
const file=p=>pathToFileURL(p).href
const run=async(name,s,...args)=>{
 const path=join(out,name+'.mjs')
 writeFileSync(path,s.replaceAll("'../qa-gameplay-r7/cases.mjs'","'"+file(join(ext,'qa-gameplay-r7/cases.mjs'))+"'"))
 process.argv.splice(2,Infinity,...args)
 await import(file(path))
}
const original=join(ext,'qa-rc-state-facts-r9')
const changed=['turn-facts','status-claims','slice-session','action-intent','gu-receipts','relic-actions']
for(const m of changed){
 const path='cultivation-remake/src/'+m+'.mjs'
 assert.equal(read(ext,path),read(process.env.REMAKE_B_PACK,path))
}
// 原版观察器核对六份模块使用情况。这里直接核实由实际包加载六份模块。
let overlay=read(original,'overlay.mjs')
const pos=overlay.indexOf('  resolve('),end=overlay.indexOf('    used.add(name)')
assert.ok(pos>0&&end>pos)
overlay=overlay.slice(0,pos)+`  load(url,ctx,next){
    if(url.startsWith(root)&&changed.includes(url.slice(root.length)))used.add(url.slice(root.length))
    return next(url,ctx)
  }
})
export const check=()=>assert.deepEqual(used,new Set(changed))
`
writeFileSync(join(out,'overlay.mjs'),overlay)
for(const name of ['replay','command'])await run(name,read(original,name+'.mjs'),src)
const body=read(src,'review.mjs').replaceAll("from './","from '"+file(src)+"/")
const start=body.indexOf('for(const event of events)'),endFixed=body.indexOf('const tool=(name,')
assert.ok(start>0&&endFixed>start)
// 原始六条轨迹。与旧版并列记录，另验 R9 的提前拒绝和不相关路径的旧结果。
// 原 review 固定八项独立对照的全部断言原样保留。
const runs=`const {play}=await import('${file(join(ext,'qa-gameplay-r7/cases.mjs'))}')
async function untilRejected(c,chunks){
 const r=await play({...c.b,order:c.order},async({provider})=>response(chunks.shift(),provider))
 assert.equal(chunks.length,4)
 assert.ok(chunks[0].prose&&!r.prose&&!r.brief&&!r.step&&!r.committed)
 assert.match(JSON.stringify([r.result.conflicts,r.result.result?.errors,facts(c,r).rejects]),/并未结束主角的「凝神」/)
 return r
}
for(const event of events){
 const {id,order,outcome}=event
 const c=await setup(outcome.id,id==='command'?base:undefined)
 if(id!=='forgeSeconds')assert.equal(c.order,order)
 c.order=order
 const chunks=group(event)
 const r=id==='resume'?await resume(c,source('change'),async({provider})=>response(chunks.shift(),provider)):id==='same'?await untilRejected(c,chunks):await replay(c,chunks)
 const proof=evidence(c,r)
 const current=facts(c,r)
 console.log('R8-record',id,outcome.status,proof.status,'unused',chunks.length,'saved',proof.saves)
 if(id==='same'){
   assert.equal(proof.status,'PAUSED_VALIDATION_FAILED')
   assert.ok(!r.committed&&!proof.saves&&!r.prose)
   assert.ok(JSON.stringify([proof.conflicts,proof.toolErrors]).includes('凝神'))
 }else{
   assert.equal(chunks.length,0)
   assert.equal(proof.status,outcome.status)
   assert.equal(proof.saves,outcome.saves)
   if(id==='resume'){
     assert.equal(proof.loaded.gu,li)
     assert.equal(current.tools.filter(x=>x==='use_relic').length,1)
     assert.deepEqual(proof.loaded.events.map(e=>[e.who[han],e.who[li]]),[[false,true],[true,true]])
   }
   if(id==='command'){
     assert.equal(proof.loaded.gu,han)
     assert.equal(proof.seconds,60)
     assert.deepEqual(proof.loaded.focus,[])
   }
   if(id.startsWith('forge'))assert.ok(!r.committed&&!proof.saves&&JSON.stringify(proof.conflicts).includes('7200 秒'))
   if(id==='change')assert.ok(!r.committed&&JSON.stringify(proof.toolErrors).includes('知情范围'))
 }
 recent.push({id,old:outcome.status,status:proof.status,saves:proof.saves,committed:proof.committed,seconds:proof.seconds,unused:chunks.length})
}
`
const fixed=body.slice(endFixed).replace('const r=await replay(c,chunks)',"const r=name.startsWith('unexecuted-')?await untilRejected(c,chunks):await replay(c,chunks)")
await run('review',body.slice(0,start)+runs+fixed,join(out,'details.json'))
