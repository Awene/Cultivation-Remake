import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const code=['样例.js','补充样例.js','补充.js'].map(f=>readFileSync(new URL(f,import.meta.url),'utf8')).join('\n')
const {s,r,e}=runInNewContext(code+'\n;({s:specialReceipts,r:cultivationReceipts,e:cultivationExamples})')
test('降谴按实际余量显示，清零与丹毒空间不足分别停服',()=>{
  assert.match(r.clear.变化[0],/× 2，剩余 3 枚/)
  assert.equal(r.clear.变化.at(-1),'天谴已清')
  assert.equal(r.room.变化.at(-1),'丹毒空间不足')
  for(const key of ['karma','clear','room']){
    const [poison,karma]=r[key].变化.slice(1,3).map(x=>Number(x.split(' ')[1]))
    assert.equal(poison*2,-karma)
    assert.ok(!e[key].entries)
  }
})
test('主动引气无强度对抗，按实际回执列寿命',()=>{
  for(const key of ['init','pair','pure']){
    const {major,entries:[row]}=e[key]
    assert.equal(major.强度,undefined)
    assert.equal(row.previous.realm,'凡人')
    assert.equal(row.current.progress,0)
    assert.match(major.结果[0],/^寿命 \+10 年$/)
  }
})
test('限时排毒与纯排尽不增加修为，兼修有实际进益',()=>{
  assert.ok(!e.detox.entries&&!e.clean.entries)
  assert.equal(e.trainClean.entries[0].delta,1)
  assert.equal(r.clean.变化.at(-1),'丹毒已排尽')
})
test('长期双修各自晋升，共用时钟，中止保留实际所得',()=>{
  assert.ok(e.split.entries[0].note.includes('未成'))
  assert.equal(e.split.entries[1].steps.length,1)
  assert.ok(e.chainDual.entries.every(x=>x.steps.length===2))
  assert.equal(r.endDual.经过时间,'365日')
  assert.ok(e.endDual.entries.every(x=>x.delta>0))
  assert.equal(e.endDual.notes.at(-1)[0],'韩映雪寿尽')
})
test('NPC 自动分配与玩家待分配互斥，试阅可追溯',()=>{
  const {奖励,人物}=e.npc.major
  assert.equal(人物,'韩映雪')
  assert.equal(Object.values(奖励.自动分配).reduce((a,b)=>a+b),奖励.五维点数)
  assert.ok(e.god.major.奖励.待分配>0)
  for(const k of Object.keys(s))assert.ok(e[k]&&r[k])
})
