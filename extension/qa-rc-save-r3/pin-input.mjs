// Recreate only the synthetic R2 fixture. Every other byte, including the damaged snapshots,
// must match the input used for the earlier TT run before it is accepted for replay.
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const [,,dir]=process.argv
const {bindSnapshot}=await import(pathToFileURL(resolve(dir,'replay/packs/tt/cultivation-remake/src/snapshot.mjs')))
const pins=JSON.parse(readFileSync(new URL('./r2-candidate-ids.json',import.meta.url)))
const inputs=JSON.parse(readFileSync(resolve(dir,'points.json')))
for(const {name,rows} of inputs){
  const ids=pins[name]
  let prior
  for(const row of rows){
    if(!row.variables)continue
    const selected=row.variables[row.swipe_id].remake_meta,oldId=selected.candidateId
    for(const {remake_meta:m} of row.variables){
      assert.equal(m.parentCandidateId,prior?.oldId??null)
      const id=ids.shift()
      assert.ok(id)
      bindSnapshot(m,{candidateId:id,parentCandidateId:prior?.id??null,parentRevision:prior?.revision??null},m.operationId)
    }
    prior={oldId,id:selected.candidateId,revision:selected.bindingHash}
  }
  assert.equal(ids.length,0)
}
const bytes=JSON.stringify(inputs)
const sha=createHash('sha256').update(bytes).digest('hex')
assert.equal(sha,'31a67773f560efe2b9293aafa91567b2d151b541fb92dc34291ae49abcde1d7b')
writeFileSync(resolve(dir,'r2-points.json'),bytes,{flag:'wx'})
console.log(inputs.length,sha)
