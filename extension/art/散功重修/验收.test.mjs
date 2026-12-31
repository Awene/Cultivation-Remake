import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const window={}
for(const file of ['样例.js','重修.js']){
  runInNewContext(readFileSync(new URL(file,import.meta.url),'utf8'),{window})
}
const {RetrainSamples:s,RetrainUI:{parse}}=window
const read=id=>parse(s[id].data)
test('散功保留五维与化神三项奖励撤回',()=>{
  const d=read('breakdown')
  assert.equal(d.realm.join(),'沈青舟,化神前期,0%,炼气前期,0%')
  assert.equal(d.stats.length,5)
  assert.equal(d.skills.join(),'医术 −25119,炼丹 −50238,神识 −100476')
  assert.equal(d.life.join(),'228,1000,328,100')
  assert.ok(d.notes.some(s=>s.startsWith('卸回背包')))
})
test('换根保留原主结局和前后五行',()=>{
  const d=read('roots')
  assert.equal(d.roots.join(),'双灵根（水、土）,三灵根（火、土、木）')
  assert.equal(d.death,'厉无常被摘取灵根，当场死亡')
  assert.equal(d.first,undefined)
})
test('凡人换根入道不生成五维损失',()=>{
  const d=read('first')
  assert.ok(d.first.includes('增寿 10 年'))
  assert.equal(d.stats.length,0)
  assert.equal(d.realm[1],'凡人')
  assert.equal(d.life[2],'110')
})
test('余寿与未分配点数按回执展示',()=>{
  const d=read('short')
  assert.equal(d.life.join(),'300,305,305,5')
  assert.ok(d.notes.includes('待分配 3 → 0'))
})
test('旧楼和陌生明细不反推',()=>{
  assert.equal(read('old').realm,undefined)
  assert.equal(parse({变化:[]}),null)
  assert.ok(parse({变化:[...s.roots.data.变化,'另有变化']}).notes.includes('另有变化'))
})
