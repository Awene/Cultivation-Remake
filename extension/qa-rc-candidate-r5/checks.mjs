import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {han,li} from '../qa-live/fixtures.mjs'
const selected=row=>row.variables?.[row.swipe_id??0]
const unpack=v=>v.stat_data??JSON.parse(gunzipSync(Buffer.from(v.remake_gzip,'base64')))
export const combo=name=>['joint','mix-retry'].includes(name)
export function perspective(text){
 const lines=text.split('\n').filter(s=>s.includes('knownBy:'))
 const find=part=>lines.find(s=>s.includes(part))??''
 const show=find('韩映雪结成守山阵。'),privateLine=find('暗号是月落孤舟。'),hidden=find('墨玉扳指藏在竹亭下。')
 assert.match(show,/在场均知情:韩映雪、厉无常/)
 assert.match(privateLine,/知情:韩映雪.*不知情:厉无常/)
 assert.match(hidden,/韩映雪、厉无常 完全不知/)
 return ['visible-both','private-han','withheld-neither']
}
export function check(item,rows,api){
 const {name,expected}=item
 const {readMemoryBranch,elapsed,stateHash,checkLineage}=api
 const previous=selected(item.rows.at(-1)),before=previous&&unpack(previous)
 const tail=rows.at(-1),slot=selected(tail)
 const extra=rows.length-item.rows.length
 const committed=extra===2&&!!slot?.remake_meta,pending=extra===2&&!!slot?.remake_pending
 assert.equal(committed,expected==='OK',name)
 const result={name,committed,pending,extra}
 const branch=rows=>readMemoryBranch(rows).archive.events
 if(!committed){
   assert.equal(extra,expected==='PAUSED_HARD_CONFLICT'?2:0)
   assert.equal(pending,expected==='PAUSED_HARD_CONFLICT')
   assert.deepEqual(branch(rows),branch(item.rows))
   if(pending)assert.ok(!slot.remake_meta&&!slot.stat_data&&!slot.remake_gzip)
   return result
 }
 assert.ok(!pending)
 assert.equal(rows.at(-2).mes,item.order)
 const prose=item.queue.find(x=>x[0]==='prose')[1].split('<story_end/>')[0].trim()
 assert.ok(tail.mes.includes(prose),name+'正文')
 const meta=slot.remake_meta,panels=meta.panels,after=unpack(slot)
 assert.equal(meta.verdict,'OK')
 assert.equal(meta.statHash,stateHash({...slot,stat_data:after}))
 assert.ok(meta.candidateId)
 assert.equal(meta.swipe,tail.swipe_id??0)
 checkLineage(rows,rows.length)
 const events=branch(rows)
 result.panels=Object.keys(panels).filter(id=>/^\d+$/.test(id))
 const seconds=before?elapsed(before,after):null
 result.seconds=seconds
 if(combo(name)||name==='holdyes'){
   assert.equal(seconds,1)
   assert.equal(after.战况.已过轮数,1)
   const lines=panels[1].rounds.join('\n')
   assert.equal(panels[1].type,'battle')
   if(combo(name)){
     assert.equal(Object.keys(after.战况.阵法).length,1)
     assert.match(lines,/\[主要\] 沈青舟：跳过/)
     assert.match(lines,/\[额外\] 沈青舟：跳过/)
     assert.doesNotMatch(lines,/沈青舟：.*→/)
     assert.match(lines,/韩映雪：守山阵 注入20，20\/20/)
     result.battle=['player-skip','han-formation-20']
     result.knowledge=events.map(e=>e.knownBy)
     assert.deepEqual(result.knowledge,[['player',han],['player'],['player',han,li]])
     assert.deepEqual(events.map(e=>e.summary),['暗号是月落孤舟。','墨玉扳指藏在竹亭下。','韩映雪结成守山阵。'])
   }else{
     assert.match(lines,/沈青舟：赤霞玉折扇.*→ 韩映雪/)
     result.battle=['player-attack']
   }
 }else if(['revise','drop','pay-time'].includes(name)){
   const amounts={revise:[5],drop:[3],'pay-time':[3,5]}[name]
   const total=amounts.reduce((a,b)=>a+b)
   result.balances=['沈青舟','韩映雪','厉无常'].map(k=>after.人物[k].持有.灵石-before.人物[k].持有.灵石)
   assert.deepEqual(result.balances,[-total,total,0])
   assert.deepEqual(Object.values(panels).flatMap(p=>p.payment?[p.payment]:[]),amounts.map(amount=>({id:han,amount})))
   assert.equal(seconds,name==='pay-time'?30:0)
   assert.deepEqual(result.panels,name==='pay-time'?['1','2','3']:['1'])
 }else if(name==='relic'){
   assert.equal(after.天地灵宝.受蛊人,li)
   assert.equal(panels[1].type,'field_use')
   result.target=li
 }else{
   const who=after.人物.白秋禾.npc信息
   assert.equal(who.离场.状态,name==='debut'?'离场':'重逢')
   assert.equal(who.姓名已公开,name==='reveal')
   assert.equal(after.presentNpcIds.includes('npc_fj_04_004'),name!=='debut')
   assert.equal(panels[1].type,'character')
   assert.equal(tail.mes.includes('白秋禾'),name==='reveal')
   result.publicName=who.姓名已公开
   result.presence=who.离场.状态
 }
 return result
}
export function verifyCalls(item,receipts,calls){
 const name=item.name
 const on=tool=>receipts.filter(r=>r.tool===tool)
 if(combo(name)||['leak','bad-memory','bad-story'].includes(name)){
   const [bad,ok]=on('advance_battle')
   assert.equal(bad.accepted,false)
   assert.match(bad.error,/观察|出手|防守/)
   assert.equal(ok.roundsSettled,1)
   assert.equal(on('advance_battle').length,2)
 }
 if(name==='mix-retry'){
   assert.equal(calls.filter(x=>x==='submit_settlement').length,2)
   assert.match(JSON.stringify(on('submit_settlement')),/私语原话与旁观动作/)
 }
 if(name==='relic')assert.deepEqual(on('use_relic').map(x=>x.accepted),[false,true])
 if(name.startsWith('pay-')){
    const [first]=on('submit_plan_handoff')
    assert.equal(first.accepted,false)
    assert.match(first.error,/尚未计时/)
    assert.deepEqual(first.panelIds,['1','2'])
    assert.deepEqual(first.advance_scene,{step:3,mode:'wait',duration:{value:30,unit:'秒'}})
    const [wait]=on('advance_scene')
    assert.equal(wait.accepted,true)
    assert.deepEqual(wait.panelIds,['1','2','3'])
    assert.equal(calls.filter(x=>x==='submit_plan_handoff').length,2)
 }
}
