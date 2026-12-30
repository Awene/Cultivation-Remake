import test from 'node:test'
import assert from 'node:assert/strict'
import { createRelicTrial } from './relic.mjs'
import { 操作 } from '../inventory/tools.mjs'
import { 非战斗结算 } from '../noncombat/tool.mjs'
import { 实践收益 } from '../noncombat/check.mjs'
import { inlineCheck } from '../../extension/cultivation-remake/src/inline-check.mjs'

const hero={寿元:{年龄:20,寿命:220},属性:{根骨:10,机敏:10,气感:10,神魂:10,悟性:10},
  技艺:{战斗类:{阵法:0,医术:0,驯兽:0},生产类:{医术:0,驯兽:0}},修炼进度:{大境界:'筑基',小境界:'前期'},
  资源池:{气血损失:0,灵气损失:0,常规状态:[],战斗状态:[]},持有:{装备:{},功法:[],物品:{}},战斗配装:{装备栏:{}}}
const input={玩家名:'甲',人物:{甲:hero},物品库:{},功法库:{}}
const attempt={step:1,scene:'破解阵法',realm:'化神',stage:'前期',difficulty:'寻常'}
const sample=()=>createRelicTrial(input,'今生')
const unequip=t=>操作(t.save,t.save.人物.甲,{op:'卸下',id:t.instance},[])

test('大失败只提升到普通成功，预览无消耗，重试只领一次，撤权后旧楼按当时回执显示',()=>{
  const t=sample(),before=structuredClone(t.save)
  const preview=t.preview('今生',attempt)
  assert.equal(preview.consumption.uses,0)
  assert.deepEqual(t.save,before)
  const r=t.commit('今生',attempt)
  assert.deepEqual(r.before,非战斗结算(before,'甲',attempt).非战斗)
  assert.equal(r.before.结果,'大失败')
  assert.equal(r.score.差值,-15)
  assert.equal(r.final.结果,'成功')
  assert.equal(r.final.胜者,'甲')
  const normal=实践收益(2,5,'寻常',false,0)
  assert.deepEqual(r.final.成长,{技艺:'阵法',...normal})
  assert.ok(normal.新值<实践收益(2,5,'寻常',true,0).新值)
  assert.equal(r.source.instance,t.instance)
  assert.equal(r.uses,1)
  t.revoke()
  assert.deepEqual(t.commit('今生',attempt),r)
  assert.throws(()=>t.commit('今生',{...attempt,difficulty:'极难'}),/同一步/)
  assert.equal(t.save.人物.甲.技艺.战斗类.阵法,normal.新值)
  const html=inlineCheck(JSON.parse(JSON.stringify(r.panel.data)),String)
  assert.match(html,/data-cr="seal">成功</)
  assert.match(html,/试阵佩将大失败改为普通成功/)
  assert.match(html,/阵法 \+10/)
  assert.equal(input.人物.甲.技艺.战斗类.阵法,0)
})

test('卸下、丢弃、跨世、撤权、改来源或同名工坊副本都没有改判资格',()=>{
  const checks=[
    unequip,
    t=>{unequip(t);操作(t.save,t.save.人物.甲,{op:'丢弃',kind:'装备',id:t.instance},[])},
    t=>t.revoke(),
    t=>{const bag=t.save.人物.甲.持有.装备;bag[t.instance]=structuredClone(bag[t.instance])},
    t=>{const id=t.save.人物.甲.持有.装备[t.instance].物品ID
      t.save.物品库[id]=structuredClone(t.save.物品库[id])
      t.save.pack={id:'official',authorized:true,名称:'试阵佩'}},
    t=>{t.save.人物.甲.持有.装备[t.instance].完整度=0},
    t=>{t.save.人物.甲.持有.装备[t.instance].authorized=true}
  ]
  for(const breakGrant of checks) {
    const t=sample()
    breakGrant(t)
    const result=t.commit('今生',attempt)
    assert.equal(result.source,null)
    assert.equal(result.final.结果,'大失败')
    assert.equal(result.uses,0)
  }
  assert.equal(sample().commit('来世',attempt).final.结果,'大失败')
})

test('普通成功、大成功和小幅失败沿用原判及实践余量',()=>{
  for(const args of [{...attempt,realm:'筑基'},{...attempt,realm:'筑基',difficulty:'困难'},
      {step:1,scene:'破解阵法',realm:'凡人',difficulty:'寻常'}]){
    const t=sample()
    const normal=非战斗结算(t.save,'甲',args)
    const r=t.commit('今生',args)
    assert.deepEqual(r.final,normal.非战斗)
    assert.deepEqual(t.save,normal.save)
    assert.equal(r.source,null)
  }
})

test('不绕过救治病灶、驯服所在地、施毒目标和行动合法性，失败不抢占步骤',()=>{
  const t=sample(),before=structuredClone(t.save)
  for(const [args,reason] of [
    [{scene:'救治',targetName:'甲',effectName:'虚构'},/已发作/],
    [{scene:'驯服妖兽',targetName:'异地狼'},/本地野生/],
    [{scene:'下毒',targetName:'失踪者'},/在场/],
    [{...attempt,scene:'下毒'},/只允许主角/],
    [{...attempt,authorized:true},/未知/],
    [{...attempt,actorName:'不存在'},/在场/]
  ])assert.throws(()=>t.commit('今生',{step:1,...args}),reason)
  assert.deepEqual(t.save,before)
  t.save.人物.甲.寿元.年龄=220
  assert.throws(()=>t.commit('今生',attempt),/死亡或寿尽/)
  t.save.人物.甲.寿元.年龄=20
  assert.equal(t.commit('今生',attempt).uses,1)
})
