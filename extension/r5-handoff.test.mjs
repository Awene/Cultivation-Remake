import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createValleyState,createPlanDTurnSession} from './cultivation-remake/src/slice-session.mjs'
import {时间戳} from './cultivation-remake/lib/growth/clock.mjs'
import {han,li,debit,hand} from './qa-live/fixtures.mjs'

const read=k=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+k+'.json',import.meta.url)))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const player='沈青舟',to='韩映雪'
const input='我先付给韩映雪三枚灵石作茶钱，再另付给韩映雪五枚灵石作路费，两笔她都当面收下。'
const amt=s=>[s.人物[player].持有.灵石,s.人物[to].持有.灵石,时间戳(s.时间)]
const start=()=>{
 const before=createValleyState(data)
 Object.assign(before,{玩家名:player,开局:{故事:'演武',雪谷同行:true},presentNpcIds:[han,li]})
 before.人物[player].资源池.常规状态.push({名称:'强化',类型:'强化',显示名:'凝神',层数:8,效果:{命中:'+100'}})
 const s=createPlanDTurnSession(data,{previousStat:before,playerInput:input})
 const call=(name,args)=>s.execPlannerTool(name,args)
 const submit=(seconds,ids)=>{
  const h=hand([han,li],ids.length)
  h[1].elapsedSeconds=seconds
  ids.forEach((id,i)=>h[1].beats[i].panelId=id)
  return call(...h)
 }
 const [a,b,t]=amt(before)
 const check=(paid,seconds)=>assert.deepEqual(amt(s.exportRecoveryDraft().stagedSave),[a-paid,b+paid,t+seconds])
 return {s,call,submit,check}
}
const pay1=debit(1,-3,to),pay2=debit(2,-5,to)
const wait=step=>({step,mode:'wait',duration:{value:30,unit:'秒'}})
const ids=['1','2'],all=['1','2','3']
function pair(){
 const c=start()
 for(const args of [pay1,pay2]){
  const r=c.call(...args)
  assert.equal(r.accepted,true,r.error)
  assert.equal(r.panelIds,undefined)
 }
 c.check(8,0)
 return c
}
test('试算未扣时，首次反馈只列实际面板。无付款时也不会虚构面板',()=>{
 const {submit,check,call}=start()
 const r=submit(30,['7'])
 assert.equal(r.accepted,false)
 assert.deepEqual(r.panelIds,[])
 assert.deepEqual(r.advance_scene,wait(1))
 check(0,0)
 assert.deepEqual(call('advance_scene',r.advance_scene).panelIds,['1'])
 check(0,30)
 assert.equal(submit(0,['1']).accepted,true)
})
test('退回不重复付款，错误步号、跨轮编号和修改反馈不能污染本轮，补时只计一次',()=>{
 const {s,call,submit,check}=pair()
 const prior=s.exportRecoveryDraft()
 const r=submit(30,['2','999'])
 assert.equal(r.accepted,false)
 assert.match(r.error,/尚未计时/)
 assert.deepEqual(r.panelIds,ids)
 assert.deepEqual(r.advance_scene,wait(3))
 assert.match(r.下一步,/按序/)
 assert.deepEqual(s.exportRecoveryDraft().panelsById,prior.panelsById)
 r.panelIds.push('4')
 assert.equal(call('advance_scene',wait(2)).accepted,false)
 assert.equal(call(...pay1).panelId,'1')
 assert.equal(call(...pay2).panelId,'2')
 check(8,0)
 const after=call('advance_scene',r.advance_scene)
 assert.equal(after.panelId,'3')
 assert.deepEqual(after.panelIds,all)
 assert.match(after.下一步,/elapsedSeconds 填 0/)
 assert.deepEqual(call('advance_scene',wait(3)),after)
 after.panelIds.reverse()
 assert.deepEqual(call('advance_scene',wait(3)).panelIds,all)
 check(8,30)
 assert.equal(submit(0,all).accepted,true)
 assert.ok(!JSON.stringify(s.exportRecoveryDraft()).includes('已执行的 panelIds'))
 assert.ok(!s.getGeminiBriefText().includes('已执行的 panelIds'))
 check(8,30)
})
for(const omission of [['3'],['2','1','3'],['1','2','3','3'],['1','2','999']]){
 test('原交接仍拒绝漏引、乱序、重复或虚构面板 '+omission.join(','),()=>{
  const {call,submit,check}=pair()
  const r=submit(30,ids)
  assert.equal(call('advance_scene',r.advance_scene).accepted,true)
  const bad=submit(0,omission)
  assert.equal(bad.accepted,false)
  assert.deepEqual(bad.panelIds,all)
  assert.match(bad.error,/panelId/)
  assert.equal(bad.advance_scene,undefined)
  check(8,30)
 })
}
test('正常等待不附恢复提示，已计时再次填时长只要求归零',()=>{
 const {call,submit,check}=pair()
 assert.equal(call('advance_scene',wait(3)).panelIds,undefined)
 const bad=submit(30,['3'])
 assert.equal(bad.accepted,false)
 assert.deepEqual(bad.panelIds,all)
 assert.equal(bad.advance_scene,undefined)
 assert.match(bad.error,/已计时/)
 check(8,30)
 assert.equal(submit(0,all).accepted,true)
 check(8,30)
})
test('保留原付款，放弃额外时间时重提 0 秒不执行建议里的等待',()=>{
 const {submit,check}=pair()
 assert.deepEqual(submit(30,ids).advance_scene,wait(3))
 assert.equal(submit(0,ids).accepted,true)
 check(8,0)
})
