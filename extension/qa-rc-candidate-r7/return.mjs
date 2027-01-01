// Replay the current branch after R7 removal. Install only via the actual
// prepare_character tool plus handoff and approval, never by patching the state.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync,writeFileSync} from 'node:fs'
globalThis.fetch=()=>assert.fail('offline only')
const base=process.argv[2],dir=join(base,'story/extension')
const mod=f=>import(pathToFileURL(join(dir,f+'.mjs')))
const H=await mod('qa-story-r3/host'),X=await mod('qa-live/fixtures')
const {pinReference,stateHash}=await mod('cultivation-remake/src/snapshot')
const manifest=(await mod('cultivation-remake/src/bundled')).bundled.manifest
pinReference(Object.freeze(H.data),manifest)
const {planFolioDelete}=await mod('cultivation-remake/src/folio-delete')
const {readStat}=await mod('cultivation-remake/src/history')
const {readMemoryBranch}=await mod('cultivation-remake/lib/memory/branch')
const {recordFolioDelete}=await mod('cultivation-remake/src/snapshot')
const [mixed]=JSON.parse(readFileSync(join(base,'r7-input.json')))
const {li,han,item,gear}=mixed
const q=structuredClone(mixed.rows.slice(0,3)),row=q.at(-1)
const steps=['item','equip','beast','puppet','npc'].map((kind,i)=>({kind,id:[item,gear,'乘风','乘风',li][i],...(i<4?{ownerId:'player'}:{}),...(!i?{all:true}:{})}))
for(const target of steps){
 const slot=row.variables[0],m=slot.remake_meta
 const {plan,save}=planFolioDelete(slot.stat_data,[target],{chatId:'qa',meta:m,sourceData:H.data})
 assert.ok(plan.ok,plan.blockers.join())
 const next={stat_data:save,remake_meta:{...m}}
 next.remake_meta.statHash=stateHash(next)
 recordFolioDelete(next.remake_meta,m,plan,save)
 row.variables[0]=next
}
const initial=await readStat(row.variables[0])
assert.ok(!initial.人物.厉无常)
const f={chat:q,initial}
const order='我在雪谷看看走近的绿衫修士，听他先说什么。'
const quote='绿衫修士走近，朝你点了点头。'
const queue=[X.select(),['prepare_character',{id:li}],X.hand([han,li]),X.story(quote+'<panel id="1"/>韩映雪没有说话。'),X.settle({appearanceReviews:[{id:li,label:'绿衫修士',quote}]})]
const r=await H.fixed(f,order,queue)
if(!r.next){console.log(JSON.stringify(r.row).slice(-750),JSON.stringify(r.trace).slice(-550));process.exit(1)}
const result=H.snapshot(r.next).人物.厉无常
assert.equal(result.人物ID,li)
assert.notEqual(result.持有.灵石,141414)
assert.notEqual(result.npc信息.外貌,'旧档独有的朱砂痣')
assert.ok(result.寿元.年龄<result.寿元.寿命)
assert.equal(readMemoryBranch(r.next.chat).archive.events[0].summary,row.mes)
const raw={name:'single',rows:mixed.rows.slice(0,3),steps,li,han,item,gear,order,queue:queue.map(x=>[x])}
writeFileSync(join(base,'single.json'),JSON.stringify([raw]))
console.log('five independent commits, world-book reentry',li,'prior facts retained')
