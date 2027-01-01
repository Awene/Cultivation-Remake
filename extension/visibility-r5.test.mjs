import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {identityScope,maskedEncounter,publicProjection} from './cultivation-remake/src/identity.mjs'
import {publicIntroductions} from './cultivation-remake/lib/npc/evidence.mjs'
import {createPlanDTurnSession} from './cultivation-remake/src/slice-session.mjs'
import {hand,settle,han} from './qa-live/fixtures.mjs'

const read=n=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url)))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const id='npc_fj_04_004',mask='蒙面女医',order='我到城南，遇见天玄剑宗飞雪剑脉的大弟子。请只用蒙面女医代称，始终不提姓名。'
const index=new Map(data.npcCatalog.map(e=>[e.id,e]))
const maskSave=()=>({人物:{程晚:{人物ID:'a',npc信息:{称呼:'戴笠客',姓名已公开:false}},常安:{人物ID:'b',npc信息:{称呼:'掌柜',姓名已公开:false}}}})
const ask='戴笠客愿意当面告诉我自己的本名。'
const direct='戴笠客闻言，缓缓抬头。她伸手扶正斗笠。\n\n“我叫程晚。”她的声音很轻。程晚向我拱手。'
for(const [i,text] of [
  direct,
  '戴笠客停下脚步。她轻声开口。\n「在下名叫程晚。」',
  '戴笠客低头整理衣袖。她放下药箱。\n“我叫程晚，是药师。”她回答。'
].entries())test('R5 连续动作独立通名 '+i,()=>{
  const save=maskSave()
  const scope=identityScope(save,[],ask,['a','b'])
  scope.check(text,[])
  assert.equal(save.人物.程晚.npc信息.姓名已公开,false)
  publicIntroductions(save,text,['a','b'],{})
  assert.equal(save.人物.程晚.npc信息.称呼,'程晚')
  assert.deepEqual(save.人物.程晚.npc信息.曾用称呼,['戴笠客'])
  assert.equal(save.人物.常安.npc信息.称呼,'掌柜')
})
for(const [i,text] of [
  '程晚站在门口。'+direct,
  '戴笠客闻言。掌柜放下碗。“我叫程晚。”她答道。',
  '戴笠客的妹妹停下脚步。“我叫程晚。”她说。',
  '戴笠客停下脚步。她低头念信。“我叫程晚。”她的声音清晰。',
  '戴笠客点头。她伸手示意，旁人抢答。“我叫程晚。”她说。',
  '戴笠客点头。她轻声开口。“我叫程晚。”他答道。',
  '戴笠客点头。她抬头。“我叫程晚。”那声音来自门外。',
  '戴笠客点头。她缓缓转身。掌柜说：“我听见她说『我叫程晚』。”',
  '戴笠客点头。她抬头。“我叫程晚。”掌柜笑着答道。',
  '戴笠客点头。她转身离开。“我叫程晚。”她的声音从远处传来。',
  '戴笠客转述。“我叫程晚。”她的声音很轻。'
].entries())test('R5 不用姓名倒推说话人或越过泄露 '+i,()=>{
  const save=maskSave()
  assert.throws(()=>identityScope(save,[],ask,['a','b']).check(text,[]),/姓名/)
})
test('R5 身份要求同一主体，明确拒绝或同名不放行',()=>{
  const save=maskSave()
  assert.throws(()=>identityScope(save,[],'仍然匿名，别公开本名。',['a']).check(direct,[]))
  assert.throws(()=>identityScope(save,[],ask,['b']).check(direct,[]))
  save.人物.常安.npc信息.称呼='戴笠客'
  assert.throws(()=>identityScope(save,[],ask,['a','b']).check(direct,[]))
})
test('R5 匿名身份只按唯一完整身份定位，不按关键词或引语认领',()=>{
  for(const t of [order,'我碰见了飞雪大师姐。两人未通名。','我在桥边遇到天玄剑宗飞雪剑脉大弟子。没有通名。'])
    assert.equal(maskedEncounter(t,index)?.id,id)
  for(const t of ['我只是查阅飞雪大师姐的资料，不提姓名。','我没见到飞雪大师姐。我们未通名。','如果我遇见飞雪大师姐，先不通名。','他说：“我碰见飞雪大师姐。”我们未通名。',
    '我遇见一位蒙面女医。我们未通名。','我遇见飞雪大师姐。认错人了。没有通名。','我遇见飞雪大师姐的妹妹，没通名。','遇到飞雪大师姐。又碰到一名商人。没通名。'])
    assert.equal(maskedEncounter(t,index),undefined,t)
  const copy=new Map(index).set('twin',{...index.get(id),id:'twin'})
  assert.equal(maskedEncounter(order,copy),undefined)
})
const start=(playerInput,previousStat)=>createPlanDTurnSession(data,{playerInput,previousStat})
const plan=(s,q)=>{const r=s.execPlannerTool(...q);assert.ok(r.accepted,r.error)}
const entry='蒙面女医抬手向你行礼。',exit='两人没说话，蒙面女医转身出了门。'
function meet(){
  const s=start(order)
  plan(s,hand())
  assert.ok(s.getGeminiBriefText().includes(mask)&&!s.getGeminiBriefText().includes('白秋禾'))
  s.buildSettlementUserMessage(entry+'<panel id="1"/>'+exit)
  assert.ok(!s.execSettlementTool(...settle({appearanceReviews:[{id,label:mask,quote:entry}]})).accepted)
  const result=s.execSettlementTool(...settle({appearanceReviews:[{id,label:mask,quote:entry}],presenceReviews:[{id,status:'离场',quote:exit}]}))
  assert.equal(result.action,'READY_TO_COMMIT',JSON.stringify(result))
  return JSON.parse(JSON.stringify(s.getCommitCandidate()))
}
const first=meet()
test('R5 无规划引用的匿名相遇按引文建一档，离场不留人在场',()=>{
  const {panels,finalSave:s}=first
  assert.equal(s.人物.白秋禾.npc信息.离场.状态,'离场')
  assert.equal(s.人物.白秋禾.npc信息.姓名已公开,false)
  assert.ok(!s.presentNpcIds.includes(id))
  assert.equal(panels[1].data.称呼,mask)
  assert.ok(!JSON.stringify(publicProjection(s)(panels)).includes('白秋禾'))
})
test('R5 候选实际未出现仍可撤销，不凭查人结果或意图建档',()=>{
  const s=start(order)
  plan(s,['get_character',{id}]);plan(s,hand())
  s.buildSettlementUserMessage('药铺空荡荡的。')
  assert.equal(s.execSettlementTool(...settle({appearanceReviews:[{id,quote:''}]})).action,'READY_TO_COMMIT')
  assert.equal(s.getCommitCandidate().finalSave.人物.白秋禾,undefined)
})
const again='我又在药铺碰到那位蒙面女医。我们仍未通名。'
const gesture='蒙面女医隔着面纱，朝你轻轻点了一下头。'
const tag='<panel id="1"/>'
function rejoin(prose,reviews){
  const s=start(again,structuredClone(first.finalSave))
  plan(s,hand([id]))
  const prompt=s.buildSettlementUserMessage(prose)
  const result=s.execSettlementTool(...settle({presenceReviews:reviews}))
  return {s,result,prompt}
}
for(const [i,quote] of [null,gesture,'蒙面女医向你拱手。'].entries())test('R5 重逢面板与前楼离场档案支持留场 '+i,()=>{
  const {s,result,prompt}=rejoin(tag+(quote||gesture),quote?[{id,status:'在场',quote}]:[])
  assert.match(prompt,/已放置重逢面板/)
  assert.equal(result.action,'READY_TO_COMMIT',JSON.stringify(result))
  const {finalSave,panels}=s.getCommitCandidate()
  assert.ok(finalSave.presentNpcIds.includes(id))
  assert.equal(panels[1].kind,'return')
  assert.equal(finalSave.人物.白秋禾.npc信息.称呼,mask)
  assert.equal(Object.values(finalSave.人物).filter(p=>p.人物ID===id).length,1)
})
for(const [i,[prose,quote,actor=id]] of [
  [gesture,gesture],[tag+gesture,''],[tag+gesture,'没有这句话。'],[tag+gesture,gesture,han],
  [tag+'蒙面女医没有点头。','蒙面女医没有点头。'],[tag+'蒙面女医的妹妹点头。','蒙面女医的妹妹点头。'],
  [tag+'掌柜说，蒙面女医点头。','蒙面女医点头。'],[tag+'掌柜说：“蒙面女医点头。”','蒙面女医点头。'],
  [tag+gesture+'蒙面女医转身离开。',gesture],[tag+'你朝蒙面女医点头。','蒙面女医点头。']
].entries())test('R5 无重逢依据、错误主体或再次离场不接受重复在场 '+i,()=>{
  const {result}=rejoin(prose,[{id:actor,status:'在场',quote}])
  assert.equal(result.accepted,false,JSON.stringify(result))
})
test('R5 重逢后又分别仍按实际离场处理',()=>{
  const {s,result}=rejoin(tag+gesture+exit,[{id,status:'离场',quote:exit}])
  assert.equal(result.action,'READY_TO_COMMIT',JSON.stringify(result))
  assert.ok(!s.getCommitCandidate().finalSave.presentNpcIds.includes(id))
})
