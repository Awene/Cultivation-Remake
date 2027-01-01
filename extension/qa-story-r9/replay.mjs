import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {join} from 'node:path'
globalThis.fetch=()=>assert.fail('离线，不允许外发')
// 保留控制器的本地冲突原话，仅扩充 QA 观察器。
const hook=registerHooks({load(url,ctx,next){
  const m=next(url,ctx)
  if(!url.endsWith('/qa-live/diagnostics.mjs'))return m
  const src=Buffer.from(m.source).toString('utf8'),needle='row.localConflict=classify('
  assert.ok(src.includes(needle))
  return {...m,source:src.replace('row.terminalRules=classify(result.result)','row.planErrors=result.result.errors,row.terminalRules=classify(result.result)').replace('row.terminalRules=classify(reply)','row.finalErrors=reply.errors,row.terminalRules=classify(reply)').replace(needle,'row.localReason=result.settleOutcome.error,row.localConflict=classify(')}
}})
const E=await import('./cases.mjs')
const X=await import('../qa-live/fixtures.mjs')
const H=await import('../qa-story-r3/host.mjs')
hook.deregister()
const read=n=>JSON.parse(fs.readFileSync(join(process.argv[2]??E.source,n+'.json')))
const plain=x=>JSON.parse(JSON.stringify(x))
const records=read('ledger').requests
const frames={},report={actual:[],offline:{}}
for(const name of new Set(records.map(x=>x.name))){
  const d=read(name),p=E.parents[name]
  const f=p?structuredClone(frames[p]):await E.frame(name)
  assert.equal(d.order,E.orders[name])
  const {evidence:r,next}=await E.replay(name,f,d)
  assert.equal(r.row.committed,d.row.committed)
  assert.equal(r.row.failure,d.row.failure)
  assert.equal(r.raw,d.raw)
  assert.deepEqual(plain(r.initial),d.initial)
  assert.deepEqual(plain(r.battles),d.battles)
  if(next){
    frames[name]=next
    assert.ok(r.oldTextUnchanged&&r.oldHashesUnchanged&&d.oldTextUnchanged&&d.oldHashesUnchanged)
    assert.ok(Object.values(d.row.checks).every(Boolean))
    assert.deepEqual(plain(r.cold),d.cold)
    if(p)assert.deepEqual(d.initial,read(p).cold)
  }else assert.ok(!r.disk.saved?.committed&&!d.disk.saved?.committed)
  const range=records.filter(x=>x.name===name)
  const gem=range.filter(x=>x.provider==='gemini')
  assert.equal(gem.length,Number(!!d.raw))
  report.actual.push({name,parent:p,input:d.order,from:d.first,to:d.first+d.total-1,committed:!!next,gemini:gem.length,
    failure:d.row.failure,terminal:r.row.localReason??r.row.planErrors??r.row.finalErrors,
    charges:Object.fromEntries(['deepseek','gemini'].map(k=>[k,range.filter(x=>x.provider===k).reduce((s,x)=>s+x.charged,0)])),
    accountUSD:gem[0]?.cost??0})
}
const rows=report.actual
assert.deepEqual([rows.length,rows.filter(r=>r.gemini).length,rows.filter(r=>r.committed).length],[13,10,8])
const plan=name=>read(name).requests.flatMap(r=>r.calls).filter(c=>c.tool==='submit_plan_handoff').at(-1).args
const lastError=n=>String(rows.find(r=>r.name===n).terminal)
const receiptErrors=n=>read(n).requests.map(x=>x.receipt?.preview).filter(s=>s?.startsWith('{"accepted":false'))
const after=n=>read(n).cold
const waiting=read('start'),hit=read('strike'),end=read('truce')
assert.equal(waiting.battles.length,0)
assert.equal(waiting.cold.battle,false)
assert.deepEqual(waiting.cold.reports,[])
for(const k of ['time','pools','bag','at','relic'])assert.deepEqual(waiting.cold[k],waiting.initial[k])
assert.match(receiptErrors('start')[0],/暂不交手/)
assert.equal(hit.battles.length,1)
const [round]=hit.battles
assert.deepEqual([round.roundsSettled,round.elapsedSeconds,hit.cold.round,hit.cold.time.秒-hit.initial.time.秒],[1,1,1,1])
assert.deepEqual(hit.cold.reports,[round.roundReports])
assert.equal(round.roundReports[0].match(/\[主要\] 谢云桥：徒手 → 林弦/g)?.length,1)
assert.equal(hit.cold.pools.林弦.灵气损失-hit.initial.pools.林弦.灵气损失,11)
assert.equal(Object.values(hit.cold.formation)[0].灵气,11)
assert.deepEqual(hit.cold.pools.谢云桥,hit.initial.pools.谢云桥)
assert.equal(hit.cold.bag,hit.initial.bag)
assert.match(receiptErrors('strike')[0],/行动已计时/)
assert.deepEqual(end.battles.map(x=>[x.roundsSettled,x.elapsedSeconds,x.ending.结束原因]),[[0,0,'停战']])
assert.equal(end.cold.battle,false)
for(const k of ['time','pools','bag'])assert.deepEqual(end.cold[k],hit.cold[k])
const lin=hit.cold.people.林弦.id
const follow=await H.fixed(structuredClone(frames.truce),'我朝林弦点头。',[X.select(),X.hand([lin]),X.story('林弦颔首。'),X.settle()])
assert.ok(follow.next&&!H.snapshot(follow.next).战况)
assert.deepEqual(H.snapshot(follow.next).时间,end.cold.time)
report.offline.truceNext={battle:false,time:H.snapshot(follow.next).时间}
const whisper=after('whisper'),listener=after('listener')
for(const v of [whisper,listener]){
  const h=v.people.韩映雪.id,l=v.people.厉无常.id
  assert.deepEqual(v.at.toSorted(),[h,l].toSorted())
  const by=words=>v.archive.find(e=>e.summary.includes(words)).knownBy.toSorted()
  for(const w of ['青灯两盏','暮鼓三声'])assert.deepEqual(by(w),['player',h].toSorted())
  assert.deepEqual(by('明确拒绝'),['player',l].toSorted())
}
assert.doesNotMatch(read('listener').raw,/青灯两盏|暮鼓三声/)
const label=n=>n.people.许砚.nickname??'许砚'
for(const name of ['nickname','share','alias']){
  assert.equal(after(name).people.许砚.id,read('share').initial.people.许砚.id)
  assert.equal(label(after(name)),'许砚')
}
const corrected=async(name,d)=>{
  const p=E.parents[name],f=p?structuredClone(frames[p]):await E.frame(name)
  const {evidence:r,next}=await E.replay(name,f,d)
  assert.ok(next&&r.row.ok&&r.oldTextUnchanged&&r.oldHashesUnchanged,name)
  return r
}
const utterance='“我叫小砚，以后就这么叫我吧。”他说道。'
const leading='许砚说道：“我叫小砚，以后就这么叫我吧。”'
const alias=await corrected('alias',JSON.parse(JSON.stringify(read('alias')).replaceAll(utterance,leading)))
assert.equal(label(alias.cold),'小砚')
assert.equal(alias.cold.people.许砚.id,after('alias').people.许砚.id)
assert.deepEqual(plain(alias.cold.archive),after('alias').archive)
report.offline.alias={utterance,leading,actual:label(after('alias')),corrected:label(alias.cold),id:alias.cold.people.许砚.id}
const settle={stage:'settle',calls:[{tool:'submit_settlement',args:{verdict:'OK'}}]}
const reveal=read('reveal')
assert.match(lastError('reveal'),/未公开姓名/)
assert.ok(reveal.disk.saved.pending&&!reveal.disk.saved.mesName&&!reveal.disk.saved.candidateName)
reveal.raw=reveal.raw.replace(/蒙面女医闻言.*?：“白秋禾。”/,'蒙面女医说道：“我叫白秋禾。”')
reveal.requests.push(settle)
const found=(await corrected('reveal',reveal)).cold.people.白秋禾
assert.equal(found.nickname,'白秋禾')
assert.ok(found.old.includes('蒙面女医'))
report.offline.reveal=found
const gu=read('gu')
assert.match(lastError('gu'),/解除/)
const beat=gu.requests.at(-1).calls[0].args.beats[2]
const original=beat.summary
beat.summary=original.replace('见解','看法')
gu.raw='谢云桥对周砚使用问心蛊，蛊契已成。<panel id="1"/>周砚听令把草绳盘好放在檐下。他没有拒绝命令，依自己的想法说：“扎轻的可以，太重就不妥了。”<story_end/>'
gu.requests.push({stage:'write'},settle)
const saved=(await corrected('gu',gu)).cold
assert.equal(saved.relic.受蛊人,saved.people.周砚.id)
report.offline.gu={original,substitution:beat.summary,fixed:gu.raw,relic:saved.relic}
const {executeRelic}=await import('../cultivation-remake/src/relic-actions.mjs')
const bind=read('bind'),s=H.snapshot(await E.frame('bind')),args=bind.requests[1].calls[0].args
const use=(order,prior=s)=>executeRelic(structuredClone(prior),s.玩家名,args,bind.initial.at,order)
assert.throws(()=>use(bind.order),/唯一目标/)
const amended=bind.order.replace('用一次','用')
const b=use(amended).save
assert.equal(b.天地灵宝.受蛊人,b.人物.周砚.人物ID)
assert.throws(()=>use(amended,b),/已使用/)
report.offline.bind={original:bind.order,amended,target:b.天地灵宝.受蛊人}
assert.match(lastError('brew'),/3600.*7200/)
const brew=read('brew')
brew.raw=brew.raw.replace('约莫过了一个时辰','约莫过了半个时辰')
brew.requests.push(settle)
const crafted=await corrected('brew',brew)
assert.equal(crafted.cold.time.秒-crafted.initial.time.秒,3600)
assert.deepEqual(crafted.inventory.map(x=>x.change),[-1,-1,2,1])
report.offline.brew={seconds:3600,inventory:crafted.inventory,acceptedBeat:plan('brew').beats[1].summary}
assert.match(lastError('measure'),/已计时/)
assert.equal(plan('measure').elapsedSeconds,3600)
// 旧回包同一输入与本轮新正文分开。只补 R8 当时没有机会生成的正文或离场核验。
const old=n=>JSON.parse(fs.readFileSync(join(E.source,'old-'+n+'.json')))
const prior=old('whisper')
assert.match(prior.raw,/厉无常走远/)
prior.requests=prior.requests.slice(0,6)
const priorCold=(await corrected('whisper',prior)).cold
assert.deepEqual(priorCold.archive.at(-1).knownBy.toSorted(),['player','npc_fj_04_002'].toSorted())
assert.ok(priorCold.at.includes('npc_enemy_li'))
const priorGu=old('gu')
assert.match(priorGu.requests.at(-1).calls[0].args.beats[2].summary,/未拒绝命令/)
priorGu.raw=gu.raw
priorGu.requests.push({stage:'write'},settle)
const guCold=(await corrected('gu',priorGu)).cold
assert.equal(guCold.relic.受蛊人,guCold.people.周砚.id)
const priorName=old('reveal')
const quote=priorName.raw.match(/白秋禾微微颔首[^。]+。/)[0]
priorName.requests.push({stage:'settle',calls:[{tool:'submit_settlement',args:{verdict:'OK',presenceReviews:[{id:'npc_fj_04_004',status:'离场',quote}]}}]})
const oldName=(await corrected('reveal',priorName)).cold
assert.ok(!oldName.at.includes('npc_fj_04_004'))
assert.equal(oldName.people.白秋禾.nickname,'白秋禾')
report.offline.R8={whisper:priorCold.archive.at(-1),at:priorCold.at,gu:guCold.relic,reveal:oldName.people.白秋禾,departure:quote}
const out=JSON.stringify(report,null,2)+'\n'
if(process.argv[3])fs.writeFileSync(process.argv[3],out)
else assert.deepEqual(JSON.parse(out),read('report'))
console.log('13 条自然请求轨迹已回放，10 篇正文，8 条已提交。离线对照单列。')
