// Consume the existing R2 summary with its failing assertions intact, plus the actual Edge downloads.
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
const [,,run,logs,qa,dest]=process.argv
const read=path=>readFileSync(path,'utf8')
const e=JSON.parse(read(join(run,'evidence.json')))
const reference=JSON.parse(read(join(qa,'tt-evidence.json')))
assert.equal(reference.head,e.head)
assert.equal(reference.release,e.release)
const log=n=>read(join(logs,n+'.log')).trim()
const json=n=>log(n).split(/\r?\n/).map(x=>JSON.parse(x))
const tally=(rows,field)=>rows.reduce((n,row)=>n+row[field],0)
const sources=json('stage1')
const out={base:e.head,release:e.release,qa:'925bf1b19de7393c4e9f56ea01132e370c806488',
  test:'offline Node and simulated host in Edge',native:false,modelCalls:0,cost:{CNY:0,USD:0},
  packages:sources,related:e.related,expanded:e.expanded,history:e.original,cold:e.cold,pressure:e.pressure,
  old:e.packages,points:e.samples.points,inputDigest:reference.groups.points.inputDigest,ui:{},scope:{passed:0,total:0},remaining:[]}
assert.match(log('backup-plus'),/ℹ tests 163[\s\S]*ℹ pass 163[\s\S]*ℹ fail 0/)
assert.match(log('points-before'),/# pass 5[\s\S]*# fail 7/)
assert.equal(e.related.pass,158)
assert.equal(e.original.length,12)
assert.equal(e.pressure.long.pass,1)
assert.equal(e.pressure.oldFiles.find(x=>x.name==='edits').seen,600)
assert.deepEqual(e.pressure.bytes.map(x=>x.writes),[1,1,0])
assert.equal(e.pressure.fiveThousand.snapshots,600)
assert.match(log('check-backup-ui-src'),/通过/)
out.backupSuite={before:158,after:163,failed:0}
out.ids=reference.groups.points.cases.filter(x=>x.outcome==='mislabelled').map(x=>x.name)
for(const group of ['claims','intent']){
 const names=reference.groups[group].cases.filter(x=>['contradiction','wrong-debit'].includes(x.outcome)).map(x=>x.name)
 out.remaining.push(...names)
 assert.deepEqual(e.samples[group].filter(x=>x.outcome==='wrong').map(x=>x.name),names)
}
for(const pack of ['tt','regular','full']){
  const {old,original,newTests:s,oldFilesRejected}=e.packages[pack]
  assert.equal(tally(Object.values(old),'pass'),181)
  assert.equal(original.pass,pack==='tt'?13:12)
  assert.equal(oldFilesRejected,6)
  assert.ok(pack==='tt'||e.packages[pack].sameSamples)
  const ours=[s.branches,s.recovery,s.points]
  out.scope.total+=tally(ours,'tests')
  out.scope.passed+=tally(ours,'pass')
  const ui=json('ui01-'+pack),summary=ui.pop()
  assert.match(log('check-control-ui-'+pack),/通过/)
  assert.match(log('check-recovery-ui-'+pack),/通过/)
  assert.deepEqual(summary,{pack,total:24,cancelled:4,downloads:24,saves:0,calls:0,errors:[]})
  for(const ref of reference.groups.points.cases)for(const surface of ['session','control']){
    const matches=ui.filter(x=>x.name===ref.name&&x.surface===surface)
    assert.equal(matches.length,1)
    const x=matches[0]
    assert.equal(x.canImport,ref.valid)
    assert.equal(x.writes,Number(ref.valid))
    assert.equal(x.kind,ref.valid?'remake-backup':'remake-point')
  }
  out.ui[pack]={...summary,accepted:tally(ui,'writes'),readOnly:ui.length-tally(ui,'writes'),
    digest:createHash('sha256').update(log('ui01-'+pack)).digest('hex')}
}
assert.equal(out.scope.total,363)
assert.equal(out.scope.passed,363)
assert.equal(out.remaining.length,15)
assert.equal(out.expanded.fail,45)
writeFileSync(dest,JSON.stringify(out,null,2)+'\n',{flag:'wx'})
console.log(out.scope,out.expanded,out.remaining)
if(out.expanded.fail)process.exitCode=1
