import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {readFileSync} from 'node:fs'

const window={}
for(const file of ['样例.js','判词.js'])runInNewContext(readFileSync(new URL(file,import.meta.url),'utf8'),{window})
const {checkSamples:s,CheckUI:{parse}}=window
test('分项与差值均取自回执，覆盖四档结果',()=>{
  const a=parse(s.array)
  assert.equal(a.parts.join('，'),'阵法分 10，悟性修正 3.2，功法「辨枢经」+1，装备「分阵佩」+1')
  assert.deepEqual([a.score,a.goal,a.diff,a.gain],['15.2','12','3.2','阵法 +15'])
  assert.deepEqual([a,parse(s.miss),parse(s.fall),parse(s.heal)].map(x=>x.grade),['成功','失败','大失败','大成功'])
})
test('对抗分清行动人与计分人，未公开的分数不补',()=>{
  const d=parse(s.duel)
  assert.deepEqual([d.actor,d.action,d.owner,d.skill],['韩映雪对沈青舟','隐匿','沈青舟','察觉'])
  assert.equal(d.goal,undefined)
})
test('诊疗与驯兽保留结果，不用加难值充当门槛',()=>{
  assert.equal(parse(s.diagnose).effect,'查出潜伏的归潮蛊。')
  assert.equal(parse(s.heal).effect,'解除「归潮蛊」。')
  assert.equal(parse(s.heal).goal,undefined)
  assert.equal(parse(s.tame).goal,'12')
  assert.equal(parse(s.tame).diff,undefined)
})
test('缺项与旧楼不猜结果，未知行可读',()=>{
  assert.equal(parse({}),null)
  assert.equal(parse(s.old).grade,'判定')
  assert.equal(parse(s.old).notes[0],s.old.变化[1])
})
