// node extension/check-backup-edits.mjs [包目录]。每个候选只改动同一条世界书的开头和个人余额。
// 真实分块、解压、全图校验、导入和 JSON 重开。源和目标都是隔离的合成聊天。
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {volumeFixture} from './qa-backup-fixture.mjs'
const pack=process.argv[2]
const {bindSnapshot,checkLineage,assertParent}=await import(pathToFileURL(resolve(pack||'extension','cultivation-remake/src/snapshot.mjs')))
const {sample,service,readStat,stateHash,HOT_REPLIES,BACKUP_LIMITS}=await volumeFixture(pack)
const turns=300,{chat}=sample(turns,2,true)
const hash=text=>createHash('sha256').update(text).digest('hex')
const before=performance.now(),expected=[]
const state=structuredClone(chat.at(-1).variables[0].stat_data)
const player=state.人物.沈青舟,entry=player.本局管理.book.entries[0]
const tail=entry.fields.公开概述.slice(10)
let parent,logical=0
for(let n=1;n<=turns;n++){
  const row=chat[2*n]
  for(const [s,v] of row.variables.entries()){
    const serial=n*2+s
    player.持有.灵石=serial
    entry.fields.公开概述='地志'+serial+tail
    const meta=v.remake_meta
    meta.statHash=stateHash({...v,stat_data:state})
    bindSnapshot(meta,{parentRevision:parent?.bindingHash??null},meta.operationId)
    const json=JSON.stringify(state)
    expected.push(hash(json))
    if(turns-n>=HOT_REPLIES){
      v.remake_gzip=gzipSync(json,{level:2}).toString('base64')
      logical+=Buffer.byteLength(json)
    }else v.stat_data=structuredClone(state)
  }
  parent=row.variables[1].remake_meta
}
assert.ok(logical>BACKUP_LIMITS.expanded)
assert.equal(new Set(expected).size,600)
const source=service(chat,'book-source'),dest=service([{mes:'',variables:[{foreign:'目标保留'}]}],'book-copy')
const mark=()=>hash(JSON.stringify(chat)),unchanged=mark()
const built=performance.now()
const {file,issues}=await source.api.exportChat()
assert.deepEqual(issues,[])
assert.equal(file.version,2)
const text=JSON.stringify(file),blocks=file.files.find(f=>f.path==='blocks.json').data.length
const exported=performance.now(),p=await dest.api.inspectFile(text)
assert.equal(p.snapshots,600,p.issues.join(' '))
assert.ok(p.canImport&&p.verified)
assert.equal(dest.writes(),0)
const inspected=performance.now()
await dest.api.importCopy(p.token)
await assert.rejects(dest.api.importCopy(p.token))
assert.equal(dest.writes(),1)
const imported=performance.now()
await dest.st.reloadCurrentChat()
const copy=dest.st.chat
checkLineage(copy,copy.length)
assert.equal(copy[0].variables[0].foreign,'目标保留')
let prev,checked=0
for(let n=1;n<=turns;n++){
  const row=copy[2*n]
  assert.equal(row.swipe_id,1)
  assert.deepEqual(row.swipes,chat[2*n].swipes)
  assert.equal(row.variables.length,2)
  for(const [s,v] of row.variables.entries()){
    const meta=v.remake_meta
    assertParent(meta,prev)
    assert.deepEqual(meta,chat[2*n].variables[s].remake_meta)
    assert.equal(typeof v.remake_gzip,turns-n>=HOT_REPLIES?'string':'undefined')
    const stat=await readStat(v)
    assert.equal(stat.人物.沈青舟.持有.灵石,n*2+s)
    assert.equal(hash(JSON.stringify(stat)),expected[checked++])
    assert.equal(stateHash({...v,stat_data:stat}),meta.statHash)
  }
  prev=row.variables[1].remake_meta
}
assert.equal(checked,600)
for(const row of [copy[2],copy.at(-1)]){
  const [a,b]=await Promise.all(row.variables.map(readStat))
  a.人物.沈青舟.本局管理.book.entries[1].name='只改未选候选'
  assert.notEqual(b.人物.沈青舟.本局管理.book.entries[1].name,'只改未选候选')
}
await dest.st.reloadCurrentChat()
for(const n of [1,turns-HOT_REPLIES,turns-HOT_REPLIES+1,turns]){
  for(const [s,v] of dest.st.chat[n*2].variables.entries())
    assert.equal(hash(JSON.stringify(await readStat(v))),expected[(n-1)*2+s])
}
assert.equal(mark(),unchanged)
assert.equal(source.writes(),0)
const verified=performance.now(),restoreWrites=dest.writes()
const prior=hash(JSON.stringify(dest.st.chat))
await dest.api.saveCurrent()
await dest.st.reloadCurrentChat()
assert.equal(dest.writes(),restoreWrites+1)
assert.equal(hash(JSON.stringify(dest.st.chat)),prior)
assert.equal(mark(),unchanged)
const done=performance.now()
console.log(JSON.stringify({turns,checked,logical,format:file.version,blocks,bytes:Buffer.byteLength(text),
  sourceWrites:source.writes(),restoreWrites,manualWrites:dest.writes()-restoreWrites,
  ms:[built-before,exported-built,inspected-exported,imported-inspected,verified-imported,done-verified].map(Math.round),
  peakMiB:Math.ceil(process.resourceUsage().maxRSS/1024)}))
