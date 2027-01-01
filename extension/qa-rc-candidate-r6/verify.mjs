// Recompute the evidence from this run. No external requests, profile access or TauriTavern launch.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {readFileSync,readdirSync,realpathSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {continueCopy} from './continue.mjs'
import {check,verifyCalls} from './checks.mjs'
const [,,root,mode='all',dest]=process.argv
assert.ok(['offline','native','all'].includes(mode))
const dir=realpathSync(root)
assert.ok(dir.startsWith('F:\\Cultivation-Remake-ReleaseQA\\candidate-r6-'))
const text=p=>readFileSync(join(dir,p),'utf8').replaceAll('\r\n','\n')
const log=id=>text('logs/'+id+'.log')
const json=p=>JSON.parse(text(p+'.json'))
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const pin=JSON.parse(readFileSync(new URL('./packages.json',import.meta.url)))
const {runtime,release,packages}=pin
assert.deepEqual(json('packages'),pin)
const {baseline,changed,refs}=json('core-r6')
const result={runtime,release,baseline,changed,refs:{...refs,D5:'7d14483fbf91a703960a680b1985642cc0bef259',C5:'5c7ab6a3ef78a6d0a3d03926a8dbdf1615ed50a4'},cost:{liveCalls:0,deepseekCNY:0,geminiUSD:0,reserved:0}}
function totals(raw,n){
 for(const [key,value] of Object.entries({tests:n,pass:n,fail:0,skipped:0,cancelled:0,todo:0})){
    assert.match(raw,new RegExp('^[ℹ#] '+key+' '+value+'$','m'))
 }
 return n
}
function offline(){
 const data={}
 for(const [key,n] of Object.entries({all:2251,preview:8,combined2:265,core23:23,d5:7,'life-fixture':1}))
   data[key]=totals(log(key),n)
 data.b5={}
 for(const [id,n] of [['negative',13],['retarget',12]]){
   const rows=json(id)
   assert.equal(rows.length,n)
   for(const x of rows){
     assert.ok(x.match)
     assert.equal(x.status,x.committed?'COMMITTED':'PAUSED_HARD_CONFLICT')
     if(!x.committed)assert.ok(!x.nextPlanRepeats)
   }
   data.b5[id]={total:n,committed:rows.filter(x=>x.committed).length,pending:rows.filter(x=>!x.committed).length}
 }
 const controls=json('controls')
 assert.equal(new Set(controls.map(x=>x.id)).size,29)
 assert.match(log('controls'),/checked 29/)
 assert.match(log('original-b5'),/spar2 status[\s\S]+\+ 'COMMITTED'\s+- 'PAUSED_HARD_CONFLICT'/)
 data.b5.controls=controls.length
 data.b5.history=json('history')
 const {command,social}=data.b5.history
 assert.equal(command.verdict,'SOFT_DRIFT')
 assert.ok(command.alive&&command.wrongInBrief&&!command.wrongInRecord&&!command.wrongInMemory&&!command.wrongInPlan)
 assert.deepEqual([social.original,social.saves,social.scriptedCorrection,social.seconds],['PAUSED_VALIDATION_FAILED',0,'COMMITTED',15])
 data.pack={}
 for(const key of Object.keys(packages)){
   const p='vis/run-'+key+'/'
   const got=json('vis/packages')[key],core=json('core-r6').packages[key]
   const e=packages[key]
   assert.deepEqual([got.count,got.sha256,got.release],[e.files,e.sha256,release])
   assert.deepEqual(core,{files:e.files,sha256:e.sha256})
   const r=json(p+'result')
   assert.match(text('vis/'+key+'.original.log'),/AssertionError.*ds-ring.*"committed":false.*"rule":"memory"/)
   assert.equal(r.fixed.length,32)
   assert.deepEqual(r.fixed.filter(x=>!x.ok).map(x=>x.id),['prose-field'])
   assert.equal(r.replay.length,11)
   assert.ok(r.replay.every(x=>x.ok))
   assert.deepEqual(r.replay.filter(x=>!x.before).map(x=>x.id),['ds-ring'])
   const field=json(p+'fixed').find(x=>x.id==='prose-field').detail
   assert.ok(field.unchanged&&field.row.committed&&!field.event.length)
   const person=x=>[x.crowd[1].relation,x.crowd[1].affinity]
   assert.deepEqual(person(field.before),person(field.saved))
   assert.deepEqual(person(field.saved),['陌生人',20])
   assert.equal(r.receipt.accepted,false)
   assert.match(JSON.stringify(r.receipt.errors),/拆成独立事件/)
   assert.deepEqual(json('joint-'+key),json('joint-tt'))
   const entry=[13,19,5,13,9,8,4].map((n,i)=>{
     assert.ok(log('Cstatus').split('\n').includes(key+' '+i+' 0'),'browser '+key+' #'+i)
     assert.equal((log('C-'+key+'-'+i).match(/^PASS /gm)??[]).length,n)
     return n
   })
   data.pack[key]={event:totals(log('event-'+key),10),tests:totals(text('vis/'+key+'.unit.log'),228),originalFixed:31,originalFixedTotal:r.fixed.length,
       replayCorrected:r.replay.length,joint:json('joint-'+key).length,entry}
 }
 const hist=json('historical/audit'),old=hist.filter(x=>!x.match)
 assert.equal(hist.length,209)
 assert.deepEqual(old.map(x=>x.id),['K6','K8','K9'])
 assert.match(log('k'),/33 \/ 36/)
 for(const {id,failure} of old){
   assert.equal(failure,'PAUSED_HARD_CONFLICT')
   const row=log('k').split('\n'+id+' {')[1].split('}')[0]
   assert.match(row,/committed: false,\s+pending: true,\s+newListener: false/)
 }
 data.history={matched:hist.length-old.length,total:hist.length,pendingNoDisclosure:old.map(x=>x.id)}
 return data
}

async function native(){
 const {evidence,failed}=json('native')
 assert.deepEqual(failed,[])
 const [first,last]=evidence.entry
 assert.equal(first.disk,last.disk)
 const imports=first.events.filter(x=>x.step==='imported')
 assert.equal(imports.length,3)
 assert.ok(imports.every(x=>x.same&&x.release&&x.outcome==='verified'))
 const life=evidence.life
 const [a,b]=life.filter(x=>x.step==='done')
 assert.equal(a.digest,b.digest)
 assert.ok(b.cold&&a.continued==='committed')
 assert.equal(life.find(x=>x.step==='button').blocked,'LIFE_ENDED')
 const records=log('native-joint').trim().split('\n').map(JSON.parse)
 const by=kind=>records.filter(x=>x.step===kind)
 assert.equal(sha(text('native-inputs/joint.json')),json('native-inputs/index').joint)
 assert.equal(by('failed').length,0)
 for(const step of ['done','closed'])assert.deepEqual(by(step).map(x=>x.pass),[1,2])
 const header=by('portable')[0]
 assert.equal(header.checked,851)
 assert.equal(header.inputDigest,sha(text('native-inputs/joint.json')))
 for(const step of ['staged','trace','case','readback'])assert.equal(by(step).length,9)
 assert.equal(by('guard').length,4)
 const [sibling]=by('sibling')
 assert.equal(sibling.slots,2)
 assert.ok(sibling.visibleOnly&&sibling.selected===0)
 const mod=f=>import(pathToFileURL(join(dir,'packs/tt/cultivation-remake',f+'.mjs')))
 const {readMemoryBranch}=await mod('lib/memory/branch')
 const {stateHash,checkLineage}=await mod('src/snapshot')
 const {时间戳}=await mod('lib/growth/clock')
 const elapsed=(x,y)=>时间戳(y.时间)-时间戳(x.时间)
 // Only the exact bytes saved by this completed run qualify. Ignore any earlier interrupted QA run.
 const chatFiles=new Map()
 for(const profile of readdirSync(dir).filter(x=>/^r6-joint-\w{6}$/.test(x))){
   const folder=realpathSync(join(dir,profile,'data/default-user/chats'))
   assert.ok(folder.startsWith(join(dir,profile)+'\\'))
   for(const relative of readdirSync(folder,{recursive:true}).filter(s=>s.endsWith('.jsonl'))){
     const target=realpathSync(join(folder,relative))
     assert.ok(target.startsWith(folder+'\\'))
     const buf=readFileSync(target)
     chatFiles.set(sha(buf),buf)
   }
 }
 const rows=[]
 assert.equal(json('native-inputs/joint').length,9)
 for(const item of json('native-inputs/joint')){
    const {name,ok}=item,at=kind=>by(kind).find(x=>x.name===name)
    const disk=at('readback'),before=at('case'),trace=at('trace')
    assert.equal(disk.digest,before.digest)
    assert.equal(disk.committed,ok)
    assert.equal(disk.pending,!ok)
    assert.deepEqual(disk.disk,before.disk)
    assert.deepEqual(disk.knowledge,before.knowledge)
    const raw=chatFiles.get(disk.digest)
    assert.ok(raw,name)
    const chat=raw.toString().trim().split(/\r?\n/).map(JSON.parse).filter(x=>'mes' in x)
    const actual=check(item,chat,{readMemoryBranch,elapsed,stateHash,checkLineage})
    assert.deepEqual(actual,disk.disk)
    verifyCalls(item,trace.receipts,trace.calls)
    assert.equal(trace.prose,1)
    const node=json('joint-tt').find(x=>x.name===name)
    if(ok){
      assert.equal(disk.next,node.preview)
      const {other,...rest}=actual
      assert.deepEqual(rest,node.disk)
      if(item.sibling)assert.deepEqual(other,[['player',item.other]])
    }else{
      assert.equal(disk.recovery,'PAUSED_HARD_CONFLICT')
      assert.equal(disk.recovery,node.status)
      const g=at('guard')
      assert.ok(g.readOnly&&g.blocked&&g.planning===false&&!disk.next)
    }
    rows.push({name,status:node.status,conflicts:node.conflicts,tools:trace.calls,receipts:trace.receipts,
      continued:await continueCopy(dir,item,chat),disk:actual,readback:disk.digest,next:disk.next??'pending-no-planning'})
 }
 assert.equal(rows.filter(r=>r.disk.committed).length,5)
 return {imports:imports.map(x=>x.mode),sameRestart:true,life:{cold:b.cold,rows:b.rows,continued:a.continued},
   joint:rows}
}
if(mode!=='native')result.offline=offline()
if(mode!=='offline')result.native=await native()
if(dest)writeFileSync(dest,JSON.stringify(result,null,2)+'\n',{flag:'wx'})
console.log('Verified',mode,result.runtime)
