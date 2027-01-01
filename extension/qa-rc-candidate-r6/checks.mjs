import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
const selected=r=>r.variables?.[r.swipe_id??0]
const unpack=v=>v.stat_data??JSON.parse(gunzipSync(Buffer.from(v.remake_gzip,'base64')))
const han='npc_fj_04_002',li='npc_enemy_li'
export const combo=()=>true
export function perspective(text,item){
 const lines=text.split('\n').filter(s=>s.includes('knownBy:'))
 if(!item.ok){
    assert.ok(!text.includes(item.claim))
    return 'blocked-claim-absent'
 }
 assert.ok(lines.some(l=>l.includes(item.claim)),item.name)
 if(item.kind==='ring'){
    assert.ok(lines.some(l=>l.includes('隐身')&&l.includes('林弦 完全不知此事')))
    assert.ok(lines.some(l=>l.includes('只看见空竹匾')&&l.includes('在场均知情:林弦')&&!l.includes('隐身')))
    return 'private-and-visible-separated'
 }
 if(item.kind==='command')for(const {summary} of item.queue.at(-1)[1].memoryOps.addEvents)assert.ok(lines.some(l=>l.includes(summary)))
 return 'facts-present'
}
export function check(item,rows,{elapsed,stateHash,checkLineage,readMemoryBranch}){
 const events=a=>readMemoryBranch(a).archive.events
 const end=rows.at(-1),slot=selected(end)
 assert.equal(rows.length,item.rows.length+2)
 assert.equal(rows.at(-2).mes,item.order)
 const committed=!!slot?.remake_meta,pending=!!slot?.remake_pending
 assert.equal(committed,item.ok,item.name)
 assert.equal(pending,!item.ok,item.name)
 const result={committed,pending}
 if(!committed){
    assert.ok(!slot.stat_data&&!slot.remake_gzip)
    assert.deepEqual(events(rows),events(item.rows))
    assert.ok(!events(rows).some(e=>e.summary.includes(item.claim)))
    return result
 }
 const state=unpack(slot),meta=slot.remake_meta
 assert.equal(stateHash({...slot,stat_data:state}),meta.statHash)
 assert.equal(meta.verdict,'OK')
 checkLineage(rows,rows.length)
 assert.ok(end.mes.includes(item.queue.find(x=>x[0]==='prose')[1].split('<story_end/>')[0].trim()))
 assert.ok(events(rows).some(e=>e.summary===item.claim))
 const before=unpack(selected(item.rows.at(-1)))
 result.seconds=elapsed(before,state)
 if(item.kind==='battle'){
   const lines=meta.panels[1].rounds.join('\n')
   assert.equal(state.战况.已过轮数,1)
   assert.equal(result.seconds,1)
   assert.match(lines,/沈青舟：跳过/)
   assert.doesNotMatch(lines,/沈青舟：.*→/)
   result.formations=Object.keys(state.战况.阵法??{}).length
   assert.equal(result.formations,Number(item.formed))
   assert.match(lines,item.formed?/韩映雪：守山阵 注入20，20\/20/:/韩映雪：青藤蚀骨符 −1/)
 }else if(item.kind==='ring'){
   assert.equal(state.天地灵宝.标识,'ring')
   const publicOnly=[['player',item.other]]
   result.known=events(rows).map(x=>x.knownBy)
   assert.deepEqual(result.known,[['player'],...publicOnly])
   if(end.swipes.length===2){
     const sibling=structuredClone(rows),tail=sibling.at(-1)
     assert.equal(end.swipe_id,0)
     tail.swipe_id=1
     tail.mes=tail.swipes[1]
     const alt=selected(tail)
     assert.equal(alt.remake_meta.verdict,'OK')
     assert.notEqual(alt.remake_meta.candidateId,meta.candidateId)
     assert.equal(alt.remake_meta.memoryParent,meta.memoryParent)
     assert.equal(alt.remake_meta.statHash,stateHash({...alt,stat_data:unpack(alt)}))
     checkLineage(sibling,sibling.length)
     result.other=events(sibling).map(x=>x.knownBy)
     assert.deepEqual(result.other,publicOnly)
     assert.doesNotMatch(JSON.stringify(events(sibling)),/隐身|魔戒/)
   }
 }else{
   assert.equal(state.天地灵宝.标识,'gu')
   result.target=state.天地灵宝.受蛊人
   assert.equal(result.target,item.kind==='gu'?li:han)
   if(item.kind==='command'){
     assert.deepEqual(before.天地灵宝,state.天地灵宝)
     assert.deepEqual(events(rows).slice(-2).map(x=>x.summary),item.queue.at(-1)[1].memoryOps.addEvents.map(x=>x.summary))
   }
 }
 return result
}
export function verifyCalls(item,receipts,calls){
 const planned=item.queue.map(([name])=>name).filter(x=>x!=='prose')
 // 正文与工具直接相反时，正文阶段即暂停，不会进入核验。
 if(item.name.endsWith('-reverse-story'))assert.equal(planned.pop(),'submit_settlement')
 assert.deepEqual(calls,planned)
 const on=t=>receipts.filter(r=>r.tool===t)
 if(item.kind==='battle'){
   const [x]=on('advance_battle')
   assert.equal(x.roundsSettled,1)
   assert.match(x.battle,item.formed?/韩映雪：守山阵 注入20/:/韩映雪：青藤蚀骨符 −1/)
   assert.match(x.battle,/沈青舟：跳过/)
 }else if(item.kind==='gu'){
   assert.deepEqual(on('use_relic').map(x=>[x.accepted,x.target]),[[true,li]])
 }else if(item.kind==='ring'){
   const [x]=on('submit_settlement')
   assert.equal(x.accepted,false)
   assert.match(JSON.stringify(x.errors),/拆成独立事件/)
 }
}
