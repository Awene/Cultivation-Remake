const life=false,cases=JSON.parse(readFileSync(join(base,'native-cases.json')))
const {readMemoryBranch}=await mod('lib/memory/branch')
const {projectFolio}=await mod('src/folio')
const {chapterPosition}=await mod('lib/memory/chapters')
const saved=new Map()
let folder
const file=name=>join(folder,'C9-'+name+'.jsonl')
function inspect(step,info,pass){
 if(step==='welcome'){
   const current=list().filter(x=>loadRows(readFileSync(x)).length===1)
   assert.equal(current.length,1)
   folder=realpathSync(dirname(current[0]))
   assert.ok(folder.startsWith(realpathSync(root)+sep))
   for(const {name} of cases){
     assert.ok(['identity','whisper','duel'].includes(name))
     writeFileSync(file(name),readFileSync(current[0]),{flag:'wx'})
   }
 }
 if(step==='trace'){
   assert.equal(info.remaining,0)
   assert.equal(info.prose,1)
   assert.equal(info.calls.filter(c=>c==='submit_settlement').length,1)
 }
 if(!['saved','read'].includes(step))return
 const item=cases.find(c=>c.name===info.name)
 const bytes=readFileSync(file(item.name)),rows=loadRows(bytes)
 const n=step==='saved'?info.n:item.steps.length-1
 assert.equal(rows.length,item.rows.length+2*(n+1))
 checkLineage(rows,rows.length)
 for(const [i,row] of item.rows.entries()){
   assert.equal(rows[i].mes,row.mes)
   if(row.variables){
     const before=selected(row),actual=selected(rows[i])
     const expected=structuredClone(before.remake_meta)
     // history.archive 为首次压缩的旧开局补分章依据。仍核对完整解压状态和所有绑定字段。
     if(actual.remake_gzip&&!expected.chapterPosition&&before.stat_data){
       expected.chapterPosition=chapterPosition(before.stat_data)
       info.archivedFloor=i
     }
     assert.deepEqual(actual.remake_meta,expected)
     assert.deepEqual(unpack(actual),unpack(before))
   }
 }
 const slot=selected(rows.at(-1)),s=unpack(slot),before=unpack(selected(rows.at(-3)))
 assert.equal(rows.at(-2).mes,item.steps[n].order)
 assert.equal(slot.remake_meta.verdict,'OK')
 assert.equal(slot.remake_meta.releaseId,pinned.release)
 assert.equal(stateHash({...slot,stat_data:s}),slot.remake_meta.statHash)
 assert.ok(!slot.remake_pending)
 if(item.name==='identity'){
   const roster=projectFolio(s).people
   info.listener=roster.find(p=>p.actor==='npc_fj_04_004').name
   assert.equal(roster.find(p=>p.actor==='player').name,'沈青舟')
   assert.equal(info.listener,n?'白秋禾':'蒙面女医')
   if(n)assert.equal(projectFolio(before).people.find(p=>p.actor==='npc_fj_04_004').name,'蒙面女医')
 }else if(item.name==='whisper'){
   const last=readMemoryBranch(rows).archive.events.at(-1)
   info.knownBy=last.knownBy
   assert.deepEqual(last.knownBy,['player','npc_fj_04_002'])
   assert.ok(s.presentNpcIds.includes('npc_enemy_li'))
   info.bystanderPresent=true
 }else{
   assert.equal(info.title??'魔戒','魔戒')
   info.rounds=s.战况?.已过轮数??0
   assert.equal(info.rounds,n)
   const reports=Object.values(slot.remake_meta.panels).flatMap(p=>p.rounds??[])
   assert.equal(reports.filter(x=>x.includes('谢云桥：徒手 → 林弦')).length,n)
   assert.deepEqual(s.时间,{...before.时间,秒:before.时间.秒+n})
   assert.deepEqual(s.人物.谢云桥.持有,before.人物.谢云桥.持有)
   for(const k of ['谢云桥','林弦'])assert.deepEqual(s.人物[k].资源池,before.人物[k].资源池)
   info.elapsed=n
 }
 info.digest=digest(bytes)
 if(step==='read'){
   if(pass===1)saved.set(item.name,info.digest)
   else assert.equal(info.digest,saved.get(item.name))
 }
}
