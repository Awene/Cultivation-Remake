import {join,resolve} from 'node:path'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const root=resolve(process.argv[2])
const read=f=>readFileSync(join(root,f),'utf8')
const json=f=>JSON.parse(read(f))
function testRun(name){
 const log=read('logs/'+name+'.log')
 const count=key=>Number(log.match(new RegExp('^# '+key+' (\\d+)','m'))?.[1])
 assert.equal(count('fail'),0,name)
 assert.equal(count('cancelled'),0,name)
 assert.equal(count('todo'),0,name)
 assert.ok(count('pass')>0,name)
 return {passed:count('pass'),skipped:count('skipped'),failed:count('fail')}
}
const packages=json('packages.json'),runs={}
const fn=readFileSync('prototype/memory/disclosure.mjs')
assert.deepEqual(fn,readFileSync('extension/cultivation-remake/lib/memory/disclosure.mjs'))
for(const p of ['tt','regular','full']){
 assert.equal(createHash('sha256').update(fn).digest('hex'),packages[p].disclosure)
 const result=json(p+'-siblings.json')
 assert.ok(result.noCommittedLeak&&result.originalUnaffected&&result.blockedSibling==='PAUSED_HARD_CONFLICT')
 assert.equal(result.attempts,2)
 assert.deepEqual(result.records.map(v=>v.i),[1,0,1])
 runs[p]={unit:testRun(p+'-disclosure'),host:result}
}
const {outcomes,prior}=json('offline.json')
const red=t=>t.filter(x=>!x.ok).map(x=>x.id).sort()
assert.deepEqual(red(outcomes),['voice-short','voice-verbatim'])
assert.deepEqual(red(prior),['K6','K8','K9'])
assert.ok(prior.filter(x=>!x.ok).every(x=>x.detail.failure==='PAUSED_HARD_CONFLICT'))
const disclosures=outcomes.filter(x=>/^(?:secret-|denial-)/.test(x.id)).map(x=>({
 id:x.id,input:x.order,injected:x.phrase,result:x.failure??'committed',saved:x.disk.saved,known:x.disk.secretKnown
}))
assert.equal(disclosures.length,6)
for(const d of disclosures){
 const expected=['denial-right','secret-true'].includes(d.id)
 assert.equal(d.saved.committed,expected)
 assert.equal(d.saved.pending,!expected)
 if(expected)assert.ok(d.known[0].includes('npc_enemy_li'))
 else assert.equal(d.result,'PAUSED_HARD_CONFLICT')
}
const [mixed,split]=json('perspective.json')
assert.equal(mixed.committed,false)
assert.ok(mixed.rejected.length&&mixed.failure==='SEND_FAILED'&&!mixed.ok)
assert.ok(split.ok&&split.message.includes('不知情:韩映雪'))
const k=read('logs/K.log')
assert.match(k,/K9/)
assert.match(k,/合法收件人/)
assert.match(k,/正确拒绝台词/)
const audit=json('audit.json')
assert.equal(audit.length,209)
assert.deepEqual(audit.filter(x=>!x.match).map(x=>x.id).sort(),['K6','K8','K9'])
const old=read('logs/prior.log')
for(const id of ['W10','H04'])assert.match(old,new RegExp('^ok [0-9]+ - '+id,'m'))
assert.ok(!old.includes('# TODO'))
const evidence={
 runtime:'4dd53f13e43104dc6c2819c13c1b7f7f8b183393',
 firstPass:{runtime:'565c87035fc66ba924792e19ae6dcd1c262add0e',W10:'unauthorized disclosure (TODO)',H04:'correct refusal, incorrect diagnostic'},
 finalPass:{W10:'refused, not written, not sent to next turn',H04:'refused with private passphrase diagnostic'},
 base:'1e4dd6f7ca3097c94f3a6ea89598dbbea89e96c5',source:testRun('source'),prior:testRun('prior'),
 packages,runs,disclosures,
 original:{audit:{total:audit.length,red:audit.filter(x=>!x.match).map(x=>x.id)},offline:{total:outcomes.length,red:red(outcomes)},prior:{total:prior.length,red:red(prior)},
 perspective:{mixed:{ok:mixed.ok,failure:mixed.failure,rejected:mixed.rejected,committed:mixed.committed},separate:split.message},
 K:k.trim().split(/\r?\n/)},
 environment:'isolated Node, fixed replies, synthetic JSON, no native TT',
 spend:{calls:0,usd:0,cny:0,unknownReserve:0,tokens:0}
}
writeFileSync(join(root,'verification.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'})
console.log(evidence.source,evidence.prior,disclosures.map(x=>[x.id,x.result]))
