import fs from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const folder=process.argv[2]
const read=f=>fs.readFileSync(join(folder,f),'utf8')
const records=f=>JSON.parse(read(f+'.json'))
const packs=records('packages')
const proof={base:'1e4dd6f7ca3097c94f3a6ea89598dbbea89e96c5',packs}
const expected=['R4-debut','new-debut','R4-reveal','R4-cold-gesture','R4-cold-skip','continue-reveal','continue-alias']
for(const key of ['tt','regular','full']){
  const unit=read(key+'.unit.log'),rows=records(key),cases=rows.filter(x=>!x.key.startsWith('old-'))
  assert.match(unit,/^# pass 52\s*$/m)
  assert.match(unit,/^# fail 0\s*$/m)
  assert.equal(rows.length,key==='tt'?109:7)
  assert.deepEqual(cases.map(row=>row.key),expected)
  assert.ok(rows.every(row=>row.pass))
  const main=cases.map(({key,detail:{disk,trace,rejections,consoleView}})=>{
    const {label,kind,known,at}=disk.current
    assert.equal(rejections.length,0)
    assert.ok(disk.saved.committed&&!disk.saved.pending)
    return {key,kind,label,known,at,away:disk.away,nameFields:disk.nameFields,
      firstRaw:trace.firstRaw,firstVisible:trace.firstVisible,visible:trace.finalScreen,
      onDisk:disk.saved.mesName,onSwipe:disk.saved.candidateName,consoleView}
  })
  if(key==='tt'){
    proof.samples=main
    proof.prior=rows.filter(x=>x.key.startsWith('old-')).map(x=>({id:x.key.slice(4),...x.detail}))
    assert.equal(proof.prior.filter(x=>x.originallyFailed).length,31)
  }else assert.deepEqual(main,proof.samples)
  packs[key].unit=52
  packs[key].scenarios=cases.length
}
const old=records('old-r4')
proof.r4=old.outcomes.map(({id,ok,failure})=>({id,ok,failure}))
proof.legacy=old.prior.filter(x=>!x.ok).map(({id,expected,actual,detail})=>({id,expected,actual,failure:detail.failure}))
assert.equal(proof.r4.length,28)
assert.equal(old.prior.length,58)
assert.deepEqual(proof.r4.filter(x=>!x.ok).map(x=>x.id),['secret-false','denial-if','denial-lead'])
assert.deepEqual(proof.legacy.map(x=>x.id),['K6','K8','K9'])
assert.ok(proof.legacy.every(x=>x.failure==='PAUSED_HARD_CONFLICT'))
fs.writeFileSync(join(folder,'results.json'),JSON.stringify(proof,null,2)+'\n')
console.log('三包各 52 专项与 7 条回放一致。历史 102 项全过，原 31 项均覆盖。R4 其余未通过项保留。')
