import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const window={}
for(const path of ['样例.js','玉莲.js'])runInNewContext(readFileSync(new URL(path,import.meta.url),'utf8'),{window})
const {PhysiqueSamples:s,PhysiqueUI:{parse}}=window
const read=k=>parse(s[k].data)
test('旧名称与新词条分开，四个品阶保留 0 至 3 项',()=>{
  const d=read('jade')
  assert.deepEqual([d.actor,d.before,d.name,d.grade],['韩映雪','先天剑体','玉髓道体','道体'])
  assert.equal(d.stats.flat().join(),'修炼速度,+6.37%,遁速,+9.79%')
  assert.deepEqual(['mortal','spirit','jade','immortal'].map(k=>read(k).stats.length),[0,1,2,3])
})
test('减伤负号、整数与括号内品阶保留',()=>{
  assert.equal(read('immortal').stats.flat().join(),'受伤倍率,-5.92%,命中,+1,修炼速度,+6.8%')
  assert.equal(read('mortal').grade,'凡体')
  assert.equal(read('long').grade,'仙体')
  assert.equal(read('long').name,'九天玄霄太上紫府长生琉璃身')
})
test('旧楼不猜品阶或词条，陌生行保留',()=>{
  assert.equal(read('old').plain[0],s.old.data.变化[0])
  assert.equal(parse({变化:[]}),null)
  const d=parse({变化:['乙 · 甲 → 乙 · 附加文字','后续']})
  assert.equal(d.grade,undefined)
  assert.equal(d.notes.join(),'附加文字,后续')
})
