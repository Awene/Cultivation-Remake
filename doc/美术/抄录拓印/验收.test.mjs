import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const window={}
for(const file of ['样例.js','书签.js'])runInNewContext(readFileSync(new URL(file,import.meta.url),'utf8'),{window})
const {ScribeSamples:s,ScribeUI:{parse}}=window
const read=k=>parse(s[k].panel.data)
test('本次册数与现有库存分开',()=>{
  const d=read('copy')
  assert.deepEqual([d.done,d.plan,d.owned,d.spent,d.balance],['3','3','4','60','9940'])
  assert.equal(read('memory').mode,'默写')
})
test('拓印成册后仍是残本',()=>{
  const d=read('rubbing')
  assert.deepEqual([d.mode,d.integrity,d.stopped],['拓印','70',false])
})
test('中断按已成册数收费，零册未扣费',()=>{
  const d=read('stop'),z=read('zero')
  assert.deepEqual([d.stopped,d.done,d.spent,z.done,z.spent,z.owned],[true,'1','20','0','0','1'])
  assert.ok(d.notes.includes('寿尽'))
})
test('旧楼只展示原文，不接管研习',()=>{
  assert.equal(read('old').spent,undefined)
  assert.equal(read('old').notes.length,1)
  assert.equal(parse({标题:'师徒研习',变化:['甲']}),null)
})
