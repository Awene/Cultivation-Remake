// 由 story.mjs 在隔离的小型副本中拼接原回放器的两个函数。
const history=read('evidence'),names=[...new Set(read('ledger').requests.map(t=>t.name))]
assert.equal(names.length,23)
assert.equal(history.visibility.length,34)
let stop
for(const name of names){
 const old=read(name)
 stop={rejections:[]}
 const {next,evidence:e}=await replay(name)
 const measured={name,prior:old.row.committed,stored:!!next,stage:e.row.stage,reason:e.row.failure,requests:e.requests.length,
   writerRequested:e.requests.some(t=>t.stage==='write'),textReplayed:!!old.raw&&e.raw===old.raw,
   pending:e.disk?.saved?.pending??false,...stop}
 console.log(name,!!next,e.row.failure,stop.boundary,JSON.stringify(stop.rejections.at(-1))?.slice(0,112))
 if(next){
   assert.ok(e.row.committed&&e.oldTextUnchanged&&e.oldHashesUnchanged&&e.row.checks.reloaded&&e.row.checks.meow,name)
   assert.equal(e.raw,old.raw)
   const slot=next.chat.at(-1).variables[next.chat.at(-1).swipe_id??0]
   assert.ok(slot.remake_meta&&!slot.remake_pending)
   if(name==='whisper'){
     assert.equal(e.row.metrics.settlementAttempts,1)
     assert.ok(slot.stat_data.presentNpcIds.includes('npc_enemy_li'))
     assert.deepEqual(e.cold.archive.at(-1).knownBy,['player','npc_fj_04_002'])
   }
   if(name==='share'||name==='check')assert.equal(e.cold.people.许砚.nickname,undefined)
   if(old.cold&&!['share','check'].includes(name))assert.deepEqual(plain(e.cold),old.cold,name)
   restored[name]=next
 }else assert.ok(!e.row.committed&&!e.disk?.saved?.committed)
 report.originals.push(measured)
}
const control=await replay('start',{order:E.authorized})
assert.ok(control.next)
assert.equal(H.snapshot(control.next).战况.已过轮数,1)
assert.deepEqual(H.snapshot(control.next).时间,read('start').cold.time)
assert.deepEqual(plain(readMemoryBranch(control.next.chat).archive.events.map(x=>[x.id,x.knownBy])),
  read('start').cold.archive.map(x=>[x.id,x.knownBy]))
restored.start=control.next
for(const prev of history.visibility){
 const {name,who,actor,id,allowed}=prev
 const f=restored[name]
 assert.ok(f,name)
 assert.equal(H.snapshot(f).人物[who].人物ID,actor)
 const event=readMemoryBranch(f.chat).archive.events.find(e=>e.id===id)
 assert.ok(event,id)
 await probe(name,who,actor,event)
 const measured=report.visibility.at(-1)
 assert.equal(measured.allowed,allowed)
 delete measured.planner
 measured.inBrief=!!measured.writer.length
 delete measured.writer
 if(name==='start')measured.authorizedControl=true
}
assert.equal(report.visibility.length,34)
console.log('audiences',report.visibility.length)
fs.writeFileSync(join(E.source,'../../../trajectories.json'),JSON.stringify({originals:report.originals,visibility:report.visibility},null,2)+'\n')
