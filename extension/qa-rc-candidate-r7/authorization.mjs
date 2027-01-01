// R5's noncombat parity oracle predates action authorization.
// Preserve the original rejection pair and compare legitimate actions independently.
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
globalThis.fetch=()=>assert.fail('offline only')
const root=join(process.argv[2],'story/extension')
const mod=p=>import(pathToFileURL(join(root,p+'.mjs')))
const {opening,orders}=await mod('qa-story-r5/stories')
const {data}=await mod('qa-story-r3/host')
const {createPlanDTurnSession}=await mod('cultivation-remake/src/slice-session')
for(const [action,playerInput] of [[false,orders.ring],[true,'我趁林弦不注意，从她的荷包里偷取一枚灵石。']]){
 const outcomes=['ring',''].map(key=>{
   const previousStat=opening(key).initial
   const s=createPlanDTurnSession(data,{previousStat,playerInput})
   const before=s.exportRecoveryDraft()
   const r=s.execPlannerTool('noncombat_check',{step:1,scene:'盗取',targetName:'林弦'})
   assert.equal(r.accepted,action,r.error)
   if(action){
     assert.ok(r.result.非战斗)
     return r.result.非战斗
   }
   assert.match(r.error,/盗取/)
   assert.deepEqual({...s.exportRecoveryDraft(),updatedAt:before.updatedAt},before)
   return r.error
 })
 assert.deepEqual(...outcomes)
 console.log(action?'explicit action accepted, identical receipt':'unrelated action rejected, both drafts unchanged')
}
