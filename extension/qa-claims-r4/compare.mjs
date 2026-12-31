import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'

const dir=process.argv[2]
const read=path=>readFileSync(resolve(dir,path),'utf8')
const baseline=read('extension/qa-gameplay/r3-results.tsv').trim().split(/\r?\n/).slice(1)
const log=read('r3.log').split('ℹ tests')[0]
const cases=new Map([...log.matchAll(/^([✔✖]) (.+) \([\d.]+ms\)\r?$/gm)].map(([,s,n])=>[n,s==='✔']))
assert.equal(cases.size,342)
assert.equal(baseline.length,342)
let fixed=0,unblocked=0
const failed=[],regressed=[]
for(const row of baseline){
  const [area,,prior,name]=row.split('\t')
  const target=/^R3 (?:B01 |B05 |J\d+ |D05 )|^[MD]\d+ /.test(name)
  assert.ok(cases.has(name),name)
  if(!cases.get(name)){
    failed.push(row)
    if(target||['正确提交','合理拒绝'].includes(prior))regressed.push(name)
  }else if(target){
    if(prior==='错档')fixed++
    if(prior==='误拦')unblocked++
  }
}
writeFileSync(resolve(dir,'remaining.tsv'),failed.join('\n')+'\n')
console.log({fixed,unblocked,otherFailures:failed.length})
assert.deepEqual(regressed,[])
assert.equal(fixed,28)
assert.equal(unblocked,3)
