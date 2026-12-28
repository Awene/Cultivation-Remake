import test from 'node:test'
import assert from 'node:assert/strict'
import { 参照,阶段,加难方案,样本,修士,对照,试收服 } from './preview/taming/model.mjs'

test('驯兽试算使用同批个体比较门槛，成功只转移原兽，不更换出战者',async()=>{
  const pack=await 样本(2),p=修士(阶段[3],10,'专精')
  p.出战配置={类别:'傀儡',名称:'旧战傀'}
  const before=structuredClone(p)
  const counts=Object.keys(参照).map(k=>对照(pack,修士(阶段[3],10,k),加难方案.按血脉加分))
  for(let i=1;i<counts.length;i++) assert.ok(counts[i].every((n,j)=>n>=counts[i-1][j]))
  const n=counts[3][4]
  assert.ok(n>0&&n<200)
  const beast=pack[4].个体[n-1]
  const r=试收服(p,beast,4)
  assert.equal(r.归属,'随行')
  assert.ok(r.判定.成长.实得>0)
  assert.deepEqual(r.试算存档.人物.修士.持有.灵兽[beast.名称],beast.单位)
  assert.deepEqual(r.试算存档.人物.修士.出战配置,p.出战配置)
  assert.equal(r.试算存档.野生灵兽[beast.名称],undefined)
  const next=试收服(p,pack[4].个体[n],4)
  assert.equal(next.归属,'野外')
  assert.equal(next.判定.成长,null)
  assert.deepEqual(p,before)
})
