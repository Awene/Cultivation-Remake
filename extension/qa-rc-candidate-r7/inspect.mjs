// Appended to the verification copy of the portable TT runner. Read only the
// freshly created profile. No mutation of the supplied pack or installed TT.
const life=false,cases=JSON.parse(readFileSync(join(base,mode==='single'?'single.json':'r7-input.json')))
const {readMemoryBranch}=await mod('lib/memory/branch')
let folder
const file=name=>join(folder,'D7-'+mode+'-'+name+'.jsonl')
const saved=new Map(),staged=new Map(),seen=new Set()
const snap=rows=>rows.map(x=>[x.mes,x.swipe_id??0,(x.variables??[]).map(v=>v?.remake_meta?.bindingHash).filter(Boolean)])
const mixed=cases.find(x=>x.name==='mixed')
function checkDeleted(rows){
 const {gear,item}=mixed
 const [a,b]=rows[4].variables
 const prior=mixed.rows[4].variables
 assert.equal(rows[4].swipe_id,1)
 assert.deepEqual(a.remake_meta,prior[0].remake_meta)
 assert.deepEqual(unpack(a),unpack(prior[0]))
 assert.deepEqual(unpack(selected(rows[2])),unpack(selected(mixed.rows[2])))
 assert.equal(rows[2].mes,mixed.rows[2].mes)
 assert.equal(b.remake_meta.revision,1)
 assert.equal(b.remake_meta.changes.length,1)
 assert.equal(b.remake_meta.changes[0].kind,'folio-delete')
 assertParent(b.remake_meta,selected(rows[2]).remake_meta)
 const s=unpack(b),hero=s.人物.沈青舟
 assert.deepEqual(Object.keys(s.人物).sort(),['沈青舟','韩映雪'].sort())
 assert.equal(s.人物表模式,'本局')
 assert.equal(hero.持有.物品[item],4)
 assert.equal(hero.持有.装备[gear],undefined)
 assert.equal(hero.战斗配装.装备栏.武器一,undefined)
 assert.equal(hero.持有.灵兽.乘风,undefined)
 assert.equal(hero.持有.傀儡.乘风,undefined)
 assert.equal(hero.出战配置,undefined)
 assert.deepEqual(s.人物.韩映雪,unpack(a).人物.韩映雪)
 assert.ok(!JSON.stringify(s).includes('旧档独有的朱砂痣'))
 assert.deepEqual(readMemoryBranch(rows.slice(0,5)).archive.events,readMemoryBranch(mixed.rows).archive.events)
 if(rows.length===7){
  const next=selected(rows[6])
  assertParent(next.remake_meta,b.remake_meta)
  const n=unpack(next)
  assert.equal(n.人物.厉无常,undefined)
  assert.equal(n.人物.沈青舟.持有.物品[item],4)
 }
}
function inspect(step,info,pass){
 if(step==='welcome'){
  const current=list().filter(x=>loadRows(readFileSync(x)).length===1)
  assert.equal(current.length,1)
  folder=realpathSync(dirname(current[0]))
  assert.ok(folder.startsWith(realpathSync(root)+sep))
  for(const {name} of cases){
   assert.match(name,/^[a-z0-9-]+$/)
   writeFileSync(file(name),readFileSync(current[0]),{flag:'wx'})
  }
  return
 }
 if(step==='done'){
  assert.equal(seen.size,pass===1?cases.length:cases.length*2+1)
  return
 }
 if(!['one','staged','blocked','deleted','copy','saved','cold','continued'].includes(step))return
 const {name}=info
 const item=cases.find(x=>x.name===name)
 assert.ok(item)
 const bytes=readFileSync(file(name)),rows=loadRows(bytes),tail=selected(rows.at(-1))
 if(step==='staged'){
  assert.equal(rows.length,item.rows.length)
  staged.set(name,snap(rows))
  return
 }
 for(const row of rows)for(const slot of row.variables??[]){
  if(!slot?.remake_meta)continue
  assert.equal(stateHash({...slot,stat_data:unpack(slot)}),slot.remake_meta.statHash)
 }
 info.sha256=digest(bytes)
 if(name==='single'){
  const first=selected(rows[2]),v=unpack(first),p=v.人物.沈青舟
  const count=step==='one'?info.revision:5
  assert.equal(first.remake_meta.revision,count)
  assert.equal(first.remake_meta.changes.length,count)
  assert.ok(first.remake_meta.changes.every(x=>x.kind==='folio-delete'))
  assert.equal(p.持有.物品[item.item],undefined)
  assert.equal(!!p.持有.装备[item.gear],count<2)
  assert.equal(!!p.持有.灵兽.乘风,count<3)
  assert.equal(!!p.持有.傀儡.乘风,count<4)
  assert.equal(!!v.人物.厉无常,count<5)
  assert.equal(rows[2].mes,item.rows[2].mes)
  assert.deepEqual(v.人物.韩映雪,unpack(selected(item.rows[2])).人物.韩映雪)
  assert.equal(readMemoryBranch(rows).archive.events[0].summary,rows[2].mes)
  checkLineage(rows,rows.length)
  if(step==='one')return
  assert.ok(!JSON.stringify(v).includes('旧档独有的朱砂痣'))
  if(step==='continued'){
   const n=unpack(tail).人物.厉无常
   assert.equal(rows.length,5)
   assertParent(tail.remake_meta,first.remake_meta)
   assert.equal(n.人物ID,item.li)
   assert.notEqual(n.持有.灵石,141414)
   assert.notEqual(n.npc信息.外貌,'旧档独有的朱砂痣')
   assert.ok(n.寿元.年龄<n.寿元.寿命)
   info.rebuilt=true
  }else assert.equal(rows.length,3)
 }else if(item.block){
  assert.deepEqual(snap(rows),staged.get(name))
  assert.equal(tail.remake_meta.revision,0)
 }else{
  checkLineage(rows,rows.length)
  if(['mixed','restored'].includes(name)){
   assert.equal(rows.length,step==='continued'?7:5)
   checkDeleted(rows)
   if(name==='restored')assert.deepEqual(snap(rows),saved.get('mixed'))
  }else{
   assert.equal(rows.length,item.rows.length+2)
   assert.equal(tail.remake_meta.verdict,'OK')
   assert.equal(rows.at(-2).mes,item.order)
   assert.ok(info.displayed)
   const events=readMemoryBranch(rows).archive.events
   assert.deepEqual(events.map(({summary,knownBy})=>({summary,knownBy})),info.events)
   if(name==='ring'){
    assert.deepEqual(events.map(e=>e.knownBy),[['player'],['player',item.id]])
    assert.deepEqual(Object.keys(tail.remake_meta.panels),['start'])
    assert.ok(info.hidden&&!rows.at(-1).mes.includes('盗取'))
   }
   if(name==='quiet'){
    assert.deepEqual(events.map(e=>e.knownBy),[['player',item.han],['player',item.li]])
    assert.equal(events.filter(e=>e.summary.includes('暮鼓三声')).length,1)
   }
   if(name==='reveal'){
    assert.ok(info.shortAnswer&&rows.at(-1).mes.includes('白秋禾'))
    assert.ok(!rows[2].mes.includes('白秋禾'))
   }
  }
 }
 if(pass===1)saved.set(name,snap(rows))
 if(step==='cold')assert.deepEqual(snap(rows),saved.get(name))
 if(step!=='deleted')seen.add(step+name)
}
