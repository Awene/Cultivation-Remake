// Separate historic assertions, expected safe pauses and entry-level positive controls.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const [,,root,file]=process.argv
const read=p=>readFileSync(join(root,p),'utf8').replaceAll('\r','')
const json=p=>JSON.parse(read(p))
const log=p=>read('logs/'+p+'.log')
const results={package:json('packages.json').release,tests:{},history:{},realModelRequests:0}
const {tests,history}=results
function test(path,n,miss=0){
 const data=read(path),value=k=>Number(data.match(new RegExp('^(?:#|ℹ) '+k+' (\\d+)','m'))?.[1])
 assert.deepEqual(['tests','pass','fail','skipped','todo','cancelled'].map(value),[n,n-miss,miss,0,0,0],path)
 tests[path]=[n-miss,n]
}
for(const [name,total] of Object.entries({all:2222,'art-preview':8,combined2:265,B719:719,core26:26,D4:9,'repin-d3':31,'life-fixture':1,related:158}))
  test('logs/'+name+'.log',total)
test('logs/follow.log',8,1)
assert.deepEqual(log('follow').split('\n').filter(x=>x.startsWith('not ok ')),['not ok 6 - retention modify'])
test('disclosure/logs/prior.log',629)
const story=json('disclosure/offline.json'),old=json('disclosure/audit.json'),perspective=json('disclosure/perspective.json')
assert.equal(story.outcomes.length,28)
assert.ok(story.outcomes.every(x=>x.ok))
assert.equal(story.prior.length,58)
assert.equal(old.length,209)
const k=['K6','K8','K9']
assert.deepEqual(story.prior.filter(x=>!x.ok).map(x=>x.id).sort(),k)
const red=old.filter(r=>!r.match)
assert.deepEqual(red.map(r=>r.id).sort(),k)
const details=read('disclosure/logs/K.log')
for(const row of red){
  assert.equal(row.failure,'PAUSED_HARD_CONFLICT')
  assert.equal(row.expect,'拒绝')
  assert.equal(row.actual,'中断')
  const part=details.split('\n'+row.id+' {')[1].split('}')[0]
  for(const key of ['committed: false','pending: true','newListener: false'])assert.ok(part.includes(key))
}
assert.match(details,/合法收件人 .*committed: true, newListener: true/)
assert.match(details,/正确拒绝台词 .*committed: true, newListener: false/)
assert.deepEqual(perspective.map(x=>[x.id,x.committed,x.ok]),[['mixed',false,false],['separate',true,true]])
assert.equal(perspective[0].failure,'SEND_FAILED')
assert.equal(perspective[0].rejected.length,1)
history.A={offline:[28,28],perspective:[1,2],onlyReplyExhausted:'mixed',prior:[55,58],audit:[206,209],originalK:red.map(({id,expect,actual,failure})=>({id,expect,actual,failure}))}
const b=read('fixed.ndjson').trim().split('\n').map(x=>JSON.parse(x))
assert.equal(b.length,34)
assert.equal(b.filter(x=>x.commit).length,17)
assert.match(log('B4'),/正确提交 17 /)
assert.match(log('B4'),/正确拒绝 17 /)
history.B=b.map(({id,commit,status})=>({id,commit,status}))
const oldD={continuity:6,journey:5,chronicle:1,upgrade:1,faults:27,branches:100,formats:27,'history-risk':10,reroll:4}
const pin={points:12,claims:18,intent:21}
history.D={}
const groups={old:oldD,new:{...pin,branches:65,recovery:44},extra:{expressions:30,memory:43,points:21,stream:31},repin:{original:12,...pin}}
const hand=log('handoff')
assert.equal(hand.match(/^ℹ pass 47$/gm)?.length,3)
assert.equal(hand.match(/^ℹ fail 0$/gm)?.length,3)
const reference=json('joint-regular.json')
assert.equal(reference.filter(x=>x.expected==='OK').length,10)
assert.equal(reference.filter(x=>x.expected==='PAUSED_HARD_CONFLICT').length,3)
assert.equal(reference.filter(x=>x.expected==='PAUSED_VALIDATION_FAILED').length,1)
results.joint=reference
for(const mode of ['tt','regular','full']){
 assert.deepEqual(json('joint-'+mode+'.json'),reference)
 test('logs/core-'+mode+'.log',30)
 test('visibility/'+mode+'.unit.log',52)
 const a=json('visibility/'+mode+'.json')
 assert.equal(a.length,mode==='tt'?109:7)
 assert.ok(a.every(x=>x.pass))
 test('disclosure/logs/'+mode+'-disclosure.log',72)
 const siblings=json('disclosure/'+mode+'-siblings.json')
 assert.equal(siblings.attempts,2)
 assert.equal(siblings.writes.filter(w=>w.committed).length,1)
 assert.ok(siblings.noCommittedLeak&&siblings.originalUnaffected)
 assert.equal(siblings.blockedSibling,'PAUSED_HARD_CONFLICT')
 assert.deepEqual(siblings.records.map(r=>[r.i,r.continued]),[[1,true],[0,true],[1,true]])
 for(const [group,sets] of Object.entries(groups)){
   for(const [key,n] of Object.entries(sets))test('logs/'+[mode,...(group==='old'?[]:[group]),key].join('-')+'.log',n)
 }
 const d20=log(mode+'-d20').split('\n').filter(x=>x.startsWith('{')).map(x=>JSON.parse(x))
 assert.equal(d20.length,6)
 assert.ok(d20.every(x=>x.writes===0&&x.issues.some(s=>s.includes('缺少原版'))))
 const original=log(mode+'-original')
 assert.deepEqual(original.split('\n').filter(x=>x.startsWith('not ok ')).map(x=>x.replace(/^not ok \d+ - /,'')),['positive-gu','positive-ring'])
 assert.equal((original.match(/code: 'RELEASE_MISSING'/g)??[]).length,2)
 const sample=log(mode+'-extra-expressions').split('\n').find(x=>x.startsWith('{"name":"modify"'))
 const {expected,proposal,target,toolSuccess,recipient,committed,prose,writes}=JSON.parse(sample)
 assert.deepEqual([expected,proposal,target,toolSuccess,recipient,committed,prose,writes],['厉无常','韩映雪','厉无常',false,null,false,0,0])
 history.D[mode]={oldContentMissing:6,unavailable:['positive-gu','positive-ring'],modify:{expected,proposal,target,toolSuccess,recipient,committed,prose,writes}}
 for(const [i,n] of [13,19,5,13,9,8,4].entries()){
   const p='C-'+mode+'-'+i
   assert.ok(log('Cstatus').split('\n').includes(mode+' '+i+' 0'),p)
   assert.equal((log(p).match(/^PASS /gm)??[]).length,n,p)
   tests[p]=[n,n]
 }
}
if(file)writeFileSync(file,JSON.stringify(results,null,2)+'\n')
console.log('R5 offline evidence checked with historical exceptions preserved')
