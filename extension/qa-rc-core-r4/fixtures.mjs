// 仅供离线回放三组已固定摘要的合成资料。任何原绑定或父链不一致都停止。
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'

export function knownFixture(qa,path,expected){
 const bytes=readFileSync(path)
 assert.equal(createHash('sha256').update(bytes).digest('hex'),expected)
 const data=JSON.parse(bytes)
 const ref=qa.chain()[2].variables[0].remake_meta
 const release=Object.fromEntries(['saveSchema','releaseId','rulesVersion','contentSetId','manifestHash','requiredCapabilities','dependencyHash'].map(k=>[k,ref[k]]))
 assert.equal(release.releaseId,qa.f.manifest.releaseId)
 for(const {rows} of data.cases??data)repack(qa,release,rows)
 return data
}

// 不修改原文、stat_data、记忆、操作号和候选编号。保留 write、restore 和拒绝断言。
function repack(qa,release,rows){
 const parents=new Map()
 for(const m of rows.flatMap(x=>(x.variables??[]).map(v=>v?.remake_meta).filter(Boolean))){
  assert.equal(m.releaseId,'official/dd72cea341d5a2b5dfd8e85c8495a36f5d3c6adc6f37b7ebee62039e942abf12')
  assert.equal(m.revision,0)
  assert.deepEqual(m.changes,[])
  const proof=structuredClone(m)
  qa.bindSnapshot(proof,{},m.operationId)
  assert.deepEqual(m,proof)
  const old=m.bindingHash
  if(m.parentCandidateId){
    const prior=parents.get(m.parentCandidateId)
    assert.equal(m.parentRevision,prior?.old)
    m.parentRevision=prior.next
  }
  qa.bindSnapshot(m,release,m.operationId)
  parents.set(m.candidateId,{old,next:m.bindingHash})
 }
}
