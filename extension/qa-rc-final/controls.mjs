// 只重放历史数据。B8 已由 command.mjs 验过的施蛊命令不重复，B9 的错档由 before 与 audience 单验。
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import {registerHooks} from 'node:module'
import {pathToFileURL} from 'node:url'
globalThis.fetch=()=>assert.fail('offline')
const lab=resolve(process.argv[2]),ext=join(lab,'audience/extension')
const get=f=>readFileSync(f,'utf8').replaceAll('\r','')
const b8=get('extension/qa-rc-candidate-r9/gameplay.mjs')
 .replaceAll('fixtures/extension/','audience/extension/').replace("['replay','command']","['replay']")
 .replace("join(lab,'gameplay')","join(lab,'prior')")
const script=join(lab,'prior.mjs')
writeFileSync(script,b8,{flag:'wx'})
const log=execFileSync(process.execPath,[script,lab],{encoding:'utf8'})
assert.match(log,/passed 12/)
const old=JSON.parse(get(join(lab,'prior/details.json')))
assert.equal(old.fixed.length,8)
assert.ok(old.fixed.every(x=>x.ok))
assert.equal(old.recent.length,6)
assert.equal(old.recent.find(x=>x.id==='same').saves,0)
console.log('B8 prior controls OK',old.recent.length,old.fixed.length)
process.env.REMAKE_B_PACK=join(lab,'packs/regular')
process.env.REMAKE_B_FIXTURES=join(ext,'qa-gameplay')
const url=pathToFileURL(resolve('extension/qa-gameplay-r9/review.mjs')).href
const check=JSON.parse(get(join(lab,'logs/audience.log')).trim().split('\n').at(-1))
assert.deepEqual([check.wrongCommitted,check.split,check.corrected],[false,true,true])
registerHooks({resolve(s,c,next){
 if(s==='../qa-gameplay-r7/cases.mjs')return {url:pathToFileURL(join(ext,'qa-gameplay-r7/cases.mjs')).href,shortCircuit:true}
 return next(s,c)
},load(u,c,next){
 if(u!==url)return next(u,c)
 const source=get(resolve('extension/qa-gameplay-r9/review.mjs'))
  .replace('for(const q of events){',"for(const q of events){if(q.id==='command')continue")
  .replace('else assert.deepEqual(copy(report),JSON.parse(readFileSync(file)))',`else {
   const prior=JSON.parse(readFileSync(file))
   assert.deepEqual(copy(report),{...prior,original:prior.original.filter(x=>x.id!=='command')})
   assert.equal(report.original.length,4)
   assert.equal(report.offline.length,2)
   console.log('B9 prior controls OK',report.original.length,report.offline.length)
  }`)
 return {format:'module',source,shortCircuit:true}
}})
process.argv.splice(2)
await import(url)
