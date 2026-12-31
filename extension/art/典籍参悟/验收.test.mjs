import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const window={}
for(const name of ['样例.js','开卷.js'])runInNewContext(readFileSync(new URL(name,import.meta.url),'utf8'),{window})
const {StudySamples:s,StudyUI:{parse}}=window
const read=id=>parse(s[id].panel.data)
test('只有明确掌握功法或配方才展卷，现场保留参悟对象',()=>{
  assert.deepEqual(Object.keys(s).filter(k=>read(k).grand),['art','recipe','site'])
  assert.equal(read('site').name,'照水石壁')
  assert.equal(read('site').unlock.name,'照水心诀')
  assert.equal(read('recipe').unlock.kind,'配方')
  assert.equal(s.art.reward.五行,'水')
})
test('残方完整度、收益比例和所得分别读取',()=>{
  const d=read('partial')
  assert.deepEqual([d.integrity,d.kept,d.locked,d.gain.amount],['65%','42.25%',true,'704'])
  assert.equal(d.unlock,undefined)
})
test('中断保留时间与原因，不列所得',()=>{
  const d=read('stop')
  assert.equal(d.stop,true)
  assert.equal(d.time,'2小时')
  assert.ok(d.notes.includes('寿尽'))
  assert.equal(d.gain,undefined)
  assert.equal(d.unlock,undefined)
})
test('技艺与现场参悟可用短笺，旧楼不推断解锁',()=>{
  assert.equal(read('study').gain.skill,'阵法')
  assert.equal(read('insight').site,true)
  assert.equal(read('old').plain[0],'读罢半卷，略有所悟。')
  assert.equal(parse({变化:[]}),null)
})
