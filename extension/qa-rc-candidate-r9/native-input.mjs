// 在已比对过的 TT 包轻量副本上生成三份合成聊天，仅供本地便携测试。
import assert from 'node:assert/strict'
import {join,resolve} from 'node:path'
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
globalThis.fetch=()=>assert.fail('offline only')
const root=resolve(process.argv[2])
const load=name=>import(pathToFileURL(join(root,'story/extension',name+'.mjs')))
const E=await load('qa-story-r8/cases'),H=await load('qa-story-r3/host'),X=await load('qa-live/fixtures')
const {bundled}=await load('cultivation-remake/src/bundled')
const {stateHash,contentReference,bindSnapshot,checkLineage}=await load('cultivation-remake/src/snapshot')
const {projectChat}=await load('cultivation-remake/src/backup')
const {validateBackupChat}=await load('cultivation-remake/src/backup-graph')
const {readStat}=await load('cultivation-remake/src/history')
const raw=n=>JSON.parse(readFileSync(join(E.source,n+'.json')))
const packet=(sample,n)=>sample.requests.slice(0,n).map(r=>{
  if(r.stage==='write')return [['prose',sample.raw]]
  assert.ok(r.calls.length&&r.calls.every(c=>!c.invalidArguments))
  return r.calls.map(({tool,args})=>[tool,args])
})
const list=[]
async function put(name,f,steps){
 const rows=structuredClone(f.chat)
 const ref=contentReference(H.data,bundled.manifest.rulesVersion)
 assert.equal(ref.releaseId,bundled.manifest.releaseId)
 let parent=null
 for(let i=0;i<rows.length;i+=2){
   const row=rows[i]
   if(!row.variables&&i===0)continue
   assert.equal(row.variables.length,1)
   const slot=row.variables[0],m=slot.remake_meta
   assert.equal(stateHash({...slot,stat_data:await readStat(slot)}),m.statHash)
   if(m.releaseId!==ref.releaseId||m.parentRevision!==(parent?.bindingHash??null)){
     const key='QA9-'+name+'-'+i
     bindSnapshot(m,{...ref,source:i?'turn':'opening',candidateId:key,parentCandidateId:parent?.candidateId??null,
       parentRevision:parent?.bindingHash??null},'op-'+key)
   }
   parent=m
 }
 checkLineage(rows,rows.length)
 await validateBackupChat(projectChat(rows).chat,{load:async()=>H.data})
 console.log(name,rows.length,steps.length)
 list.push({name,rows,steps})
}
const seed=await H.seed()
const turns=[
 ['我又在药铺见到蒙面女医，向她报了自己的本名沈青舟，不问她的名字。',H.back('你对蒙面女医说：“我叫沈青舟。”蒙面女医点了点头。')],
 ['我向蒙面女医请教：“你叫什么名字？”她愿意当面告诉我自己的本名，只简短答了姓名。',
  [X.select(),X.hand([H.id]),X.story('你问蒙面女医怎么称呼。蒙面女医答道：“白秋禾。”'),X.settle()]]]
await put('identity',seed,turns.map(([order,q])=>({order,queue:q.map(x=>[x])})))
async function before(chain){
 let f=await E.frame(chain[0])
 for(const k of chain){
   const t=raw(k),q=packet(t)
   const {next,evidence:e}=await E.run(k,f,req=>{
     const batch=q.shift()
     if(batch[0][0]==='prose'){
       assert.equal(req.provider,'gemini')
       return {choices:[{finish_reason:'stop',message:{role:'assistant',content:batch[0][1]}}]}
     }
     const tool_calls=batch.map(([name,args],i)=>({type:'function',id:'qa-'+q.length+'-'+i,function:{name,arguments:JSON.stringify(args)}}))
     return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls}}]}
   })
   assert.ok(next&&e.row.committed,k+' '+e.row.failure)
   f=next
 }
 return f
}
const privateLine=raw('whisper')
await put('whisper',await before(['quiet','reply']),[{order:privateLine.order,queue:packet(privateLine,6)}])
const f=await before(['ring','explain','spar']),start=raw('start'),lin=start.initial.people.林弦.id
const {firstAttack}=JSON.parse(readFileSync(join(root,'battle.json')))
const h=X.hand([lin])
h[1].beats[0].summary='两人摆好架势，互相观察，暂未交手。'
const attack=[X.select('战斗搜刮'),['create_battle',start.requests[3].calls[0].args],['advance_battle',firstAttack.args],
 X.hand([lin],1),X.story('谢云桥近身出招，林弦看向他的手。<panel id="1"/>'),X.settle()]
await put('duel',f,[{order:start.order,queue:[...packet(start,6),[h],[X.story('双方相互观察，暂未交手。')],[X.settle()]]},
 {order:firstAttack.order,queue:attack.map(x=>[x])}])
writeFileSync(join(root,'native-cases.json'),JSON.stringify(list),{flag:'wx'})
