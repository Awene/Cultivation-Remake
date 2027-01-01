// Aggregate bounded, sanitized measurements, preserving known red assertions separately.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
const base=process.argv[2],pkg=JSON.parse(readFileSync(join(base,'packages.json')))
const read=f=>readFileSync(join(base,f),'utf8').replace(/^\uFEFF/,'').replaceAll('\r\n','\n')
const json=k=>JSON.parse(read(k+'.json'))
const log=k=>read('logs/'+k+'.log')
const records=k=>log(k).trim().split('\n').filter(l=>l.startsWith('{')).map(JSON.parse)
const hash=f=>createHash('sha256').update(readFileSync(join(base,f))).digest('hex')
const out={runtime:pkg.runtime,release:pkg.release,mode:'fixed-only',cost:{GeminiUSD:0,DeepSeekCNY:0,providerRequests:0,reserved:0},tests:{}}
for(const [name,count] of Object.entries({all:2339,preview:8,'modules-tt':482,'modules-regular':482,'modules-full':482,
 story:14,gameplay:33,A629:629,B719:719,core5:26,d4:9})){
 const l=log(name)
 for(const [key,n] of Object.entries({tests:count,pass:count,fail:0,skipped:0,cancelled:0,todo:0}))
  assert.ok(l.split('\n').includes('ℹ '+key+' '+n),name+' '+key)
 out.tests[name]={passed:count,total:count,durationMs:Number(l.match(/duration_ms ([\d.]+)/)[1])}
}
const ui=records('delete-browser').at(-1)
assert.deepEqual(ui.errors,[])
out.browser=ui
assert.match(log('b4'),/正确提交 17 /)
assert.match(log('b4'),/正确拒绝 17 /)
out.B4={committed:17,refused:17}
for(const [name,n] of [['negative',13],['retarget',12],['controls',29]]){
 const list=json(name)
 assert.equal(list.length,n)
 if(name!=='controls')assert.ok(list.every(x=>x.match===true))
 else assert.match(log('controls'),/checked 29/)
 out.tests[name]={passed:n,total:n}
}
assert.match(log('r6cross'),/pass 21/)
assert.match(log('r6cross'),/fail 2/)
assert.match(log('r6cross'),/✖ B5 原工具分组 command/)
assert.match(log('old209'),/matching: 206/)
assert.match(log('K'),/33 \/ 36/)
for(const id of ['K6','K8','K9']){
 assert.ok(log('old209').includes(id+' 中断 应为 拒绝'))
 assert.ok(log('K').includes(id+' {\n  attempts: 2,\n  refused: 1,\n  committed: false,\n  pending: true,\n  newListener: false'))
}
for(const l of ['合法收件人','空白正文删除错误记忆','正确拒绝台词'])assert.ok(log('K').includes(l+' { committed: true'))
const failed=json('fixed-a5').filter(r=>!r.ok)
assert.equal(json('fixed-a5').length,32)
assert.deepEqual(failed.map(r=>r.id),['prose-field','ordinary-盗取'])
assert.ok(failed[0].detail.unchanged&&failed[0].detail.disk.saved.committed)
assert.match(log('authorization'),/unrelated action rejected.*\nexplicit action accepted/)
assert.match(log('original-d7'),/本轮没有行动面板/)
assert.equal(log('original-a6').match(/real receipts replayed/g)?.length,5)
assert.match(log('original-a6'),/replay.mjs:30/)
assert.match(log('original-b6-replay'),/replay.mjs:56/)
assert.match(log('original-b6-variants'),/assert.ok\(e.briefCorpse\)/)
assert.equal(log('original-b6-variants').match(/^OK /gm)?.length,11)
out.original={A3:{matching:206,total:209,subset:[33,36],pendingNoNewListener:['K6','K8','K9'],positiveControls:3},
 R6:{matching:21,total:23,stopped:['command','change']},A5:{matching:30,total:32,misses:failed.map(r=>r.id),unchangedCharacterFields:true},
 A6:'5 prior paths then furnace',B6:'after spar2 / 11 variants then briefCorpse',D7:'invalidated theft panel'}
const pair=json('pair'),id=json('identity')
assert.equal(pair.cases.length,13)
assert.equal(pair.later.length,3)
assert.ok(pair.reselected&&id.ring.corrected.disk.committed&&id.reveal.current.known&&!id.reveal.other.known)
out.joint={source:pair.source,action:'no theft of empty tray, explicit theft accepted with or without ring',
 cases:pair.cases.map(({key,retry,knownBy})=>({key,retry,knownBy})),later:pair.later.map(x=>x.mode),
 siblings:pair.siblings,shortAnswer:{prior:id.reveal.early.known,now:id.reveal.current.known,other:id.reveal.other.known}}
out.gu=records('gu')
assert.deepEqual(out.gu.map(x=>x.pack),['tt','regular','full'])
for(const g of out.gu)assert.ok(g.outcome[0].action.includes('跳过')&&g.outcome[1].action.includes('斩击')&&g.guard[0].includes('问心蛊'))
const history=log('repaired-history')
assert.match(history,/pass 22/)
assert.match(history,/fail 1/)
assert.match(history,/✖ B5 原工具分组 change/)
assert.match(log('r6cross'),/✖ B5 原工具分组 change/)
assert.match(log('r6cross'),/TRANSPORT_ERROR/)
assert.match(log('audience-check'),/面板 1 的手段与可见结果知情范围不同/)
const audience=log('audience-check').trim().split('\n').filter(x=>!x.startsWith('拒绝 ')).map(x=>{
 const i=x.indexOf(' ')
 return {key:x.slice(0,i),...JSON.parse(x.slice(i+1))}
})
assert.deepEqual(audience.map(x=>x.key),['original','disk','repeat','disk','corrected','clean'])
assert.deepEqual(audience.filter(x=>x.status).map(x=>x.status),['TRANSPORT_ERROR','PAUSED_VALIDATION_FAILED','COMMITTED','COMMITTED'])
for(const x of audience.filter(x=>x.key==='disk'))assert.ok(x.pending&&!x.committed&&x.prior&&x.unchanged)
out.original.audience=audience
out.original.repairedHistory={matching:22,total:23,stopped:['change']}
assert.match(log('identity'),/原七次回包/)
assert.match(log('identity'),/明确短答提交/)
assert.match(log('all'),/✔ 不从问句、戏言、代报、昵称/)
assert.match(log('replay-facts'),/18 checks passed/)
assert.match(log('replay-facts'),/R7-original-repeat PAUSED_VALIDATION_FAILED/)
assert.match(log('replay-facts'),/R7-corrected COMMITTED/)
out.replay={identity:log('identity').trim().split('\n'),facts:log('replay-facts').trim().split('\n').map(x=>x.trim())}
const art=out.art=json('opening').map(({kind,id,missing,images,icons,screens,saved})=>{
 assert.equal(saved.release,pkg.release)
 assert.equal(saved.models,0)
 assert.ok(saved.persisted&&icons.length===5)
 return {kind,id,missing,images:Object.keys(images).length,screens:screens.length,grant:saved.relic}
})
assert.deepEqual(art.map(x=>x.id),['','gu','furnace','ring','field','ring','gu','field'])
for(const x of art)assert.equal(x.grant?.标识??'',x.id)
assert.deepEqual(art.map(x=>x.images),[9,1,1,1,1,9,0,9])
assert.ok(art.some(x=>x.missing&&x.images===0))
assert.match(log('relic-browser'),/七状态/)
assert.match(log('folio'),/校录已通过/)
const rows=records('relic-2')
assert.equal(rows[0].inputDigest,hash('art-input.json'))
assert.equal(rows[0].checked,pkg.packages.regular.files-1)
assert.equal(rows.filter(x=>x.step==='failed').length,0)
out.native={relic:rows}
for(const pass of [1,2]){
 const by=step=>rows.filter(x=>x.pass===pass&&x.step===step)
 assert.deepEqual(by('read').map(x=>x.k),['gu','gu','bound','gu','none','furnace','ring','field','old','field'])
 assert.deepEqual(by('swipe').map(x=>x.target),[1,0])
 assert.deepEqual(by('disk').map(x=>[x.name,x.intact]),['gu','none','furnace','ring','field'].map(k=>[k,true]))
 assert.deepEqual(by('done').map(x=>x.calls),[0])
 assert.equal(by('closed').length,1)
}
out.prompt=json('prompt')
for(const k of ['tt','regular','full']){
 assert.equal(hash(k+'.sha256'),pkg.packages[k].sha256)
 assert.equal(pkg.packages[k].changed.length,11)
}

for(const [key,file] of [['life','life'],['joint','joint'],['single','single']]){
 const rows=records(file),get=k=>rows.filter(x=>x.step===k),one=k=>get(k)[0]
 assert.deepEqual(get('closed').map(x=>x.pass),[1,2])
 assert.deepEqual(get('done').map(x=>x.pass),[1,2])
 assert.equal(get('failed').length,0)
 assert.equal(one('portable').checked,pkg.packages.tt.files-22)
 assert.equal(one('portable').inputDigest,hash(({life:'tt-reroll',joint:'r7-input',single:'single'})[key]+'.json'))
 if(key==='life'){
  assert.equal(one('death-panel').cause,'寿尽')
  assert.equal(one('button').blocked,'LIFE_ENDED')
  assert.equal(one('done').digest,get('done')[1].digest)
  assert.equal(one('done').continued,'committed')
  out.native.life=rows
  continue
 }
 const cold=get('cold')
 assert.equal(cold.length,key==='joint'?10:1)
 for(const event of cold){
  const before=rows.find(x=>x.name===event.name&&['saved','copy','blocked'].includes(x.step))
  assert.equal(before.sha256,event.sha256)
  assert.ok(event.displayed)
 }
 for(const row of get('trace'))assert.ok(row.remaining===0&&row.prose===1&&row.status.includes('已落盘'))
 if(key==='joint'){
  assert.equal(one('confirm').layout.overflow,0)
  assert.ok(one('confirm').layout.width<=335)
  assert.match(one('sibling').stale,/已改变/)
  assert.deepEqual(get('blocked').map(x=>x.name),['contract','travel','task','battle','pending'])
  const denied=n=>get('trace').find(x=>x.name===n).denied.join(' ')
  assert.match(denied('ring'),/盗取.+隐蔽行为/)
  assert.match(denied('quiet'),/私语/)
  assert.equal(one('continued').rows,7)
 }else{
  assert.deepEqual(get('one').map(x=>x.kind),['item','equip','beast','puppet','npc'])
  assert.equal(one('continued').rebuilt,true)
 }
 out.native[key]=rows.filter(x=>!['start','welcome','staged'].includes(x.step)).map(({mode,status,notice,events,...x})=>x)
}
console.log(JSON.stringify(out,null,2))
