import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const window={}
for(const path of ['../非战斗判定/判词.js','样例.js','短笺.js']){
  runInNewContext(readFileSync(new URL(path,import.meta.url),'utf8'),{window})
}
const {FieldSamples:s,FieldUI:{parse},CheckUI}=window
const read=k=>parse(s[k].data)

test('自用只读实得、现值和库存，耗尽仍列零',()=>{
  assert.equal(read('heal').gains[0].value,31)
  assert.equal(read('heal').resources[0].value,81)
  assert.equal(read('mana').resources[0].key,'灵气')
  assert.equal(read('clean').stock,'消耗 1　剩余 0')
  assert.equal(read('boost').costs[0],'消耗灵气 20')
})
test('给他人治疗不补目标数值，自身费用与恢复分别保留',()=>{
  const a=read('assist')
  assert.equal(a.target,'韩映雪')
  assert.equal(a.resources[0].key,'灵气')
  assert.equal(a.gains.length,0)
  const r=read('recoil')
  assert.equal(r.gains[1].value,22)
  assert.equal(r.costs[0],'消耗灵气 20')
  assert.equal(r.resources[1].value,32)
  for(const k of ['side','life','recoil'])assert.ok(read(k).warnings.length)
})
test('成败均扣物，判定不推算目标门槛',()=>{
  for(const k of ['gu','miss']){
    const d=read(k),c=CheckUI.parse(d.check)
    assert.equal(d.stock,'消耗 1　剩余 0')
    assert.equal(c.grade,k==='gu'?'大成功':'大失败')
    assert.equal(c.goal,undefined)
    assert.ok(c.notes.includes('叙述效果难度 +5'))
  }
  assert.equal(read('miss').effect,'主效未生效')
  assert.match(read('gu').effect,/一时辰后发作/)
})
test('旧楼不补库存或品阶，陌生行保留原文',()=>{
  assert.equal(read('old').stock,undefined)
  assert.equal(s.old.def,undefined)
  assert.equal(parse({变化:['仅存一行']}).plain[0],'仅存一行')
  assert.equal(parse({变化:[]}),null)
})
