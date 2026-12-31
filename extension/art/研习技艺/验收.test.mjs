import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import '../../../extension/cultivation-remake/ui/item-icons.mjs'
import {技艺表} from '../../../prototype/noncombat/check.mjs'
const window={}
for(const file of ['样例.js','研习.js'])runInNewContext(readFileSync(new URL(file,import.meta.url),'utf8'),{window})
const {TrainingSamples:s,TrainingUI:{parse}}=window
const read=(key,skill='阵法')=>parse(s[skill][key].data)
test('十二艺共用登记，按名和类型取图一致，功法另取图',()=>{
  const skills=RemakeIcons.entries().filter(x=>x.kind==='技艺')
  assert.deepEqual(skills.map(x=>x.name),技艺表)
  assert.equal(new Set(skills.map(x=>RemakeIcons.src(x))).size,12)
  for(const x of skills){
    const a=RemakeIcons.src(x)
    assert.equal(a,RemakeIcons.src(null,{kind:'技艺',type:x.name}))
    assert.notEqual(a,RemakeIcons.src({类型:x.name},{kind:'功法'}))
  }
})
test('每门技艺有五类实际回执，学员、指导者与增长一致',()=>{
  for(const skill of 技艺表){
    for(const key of ['self','learn','teach','tiny','stop']){
      const d=read(key,skill)
      assert.equal(d.skill,skill)
      assert.equal(d.student,key==='teach'?'韩映雪':'沈青舟')
      assert.equal(+d.to-Number(d.from),+d.amount)
    }
    assert.equal(read('learn',skill).teacher,'韩映雪')
    assert.equal(read('teach',skill).teacher,'沈青舟')
    assert.equal(read('tiny',skill).amount,'0')
  }
})
test('中断不抹去已得进益，年龄项明确为增量',()=>{
  const d=read('stop')
  assert.equal(d.stop,'韩映雪寿尽')
  assert.equal(d.time,'10日')
  assert.ok(+d.amount>0)
  assert.equal(d.notes[0],'韩映雪 · 年龄 +1 岁')
})
test('区分研习效率与指导效率，跳过同类型的抄录回执',()=>{
  assert.ok(read('self').bonus)
  assert.ok(+read('learn').start>+read('learn').end)
  assert.equal(parse({标题:'抄录 · 诀',变化:['完成 1 册']}),null)
})
test('同期灵兽寿尽不打断研习，也不覆盖师徒的真实中断原因',()=>{
  const line='乘风寿尽，收得尸体 ×1'
  for(const key of ['self','stop']){
    const d=structuredClone(s.阵法[key].data)
    d.变化.push(line)
    const parsed=parse(d)
    assert.ok(parsed.notes.includes(line))
    assert.equal(parsed.stop,key==='stop'?'韩映雪寿尽':undefined)
  }
})
