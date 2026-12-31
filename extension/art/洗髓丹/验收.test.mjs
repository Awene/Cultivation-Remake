import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const window={}
for(const file of ['洗髓.js','样例.js'])runInNewContext(readFileSync(new URL(file,import.meta.url),'utf8'),{window})
const {MarrowSamples:s,MarrowUI:{parse}}=window
const lines=k=>s[k].panel.data.变化
test('五维只展示目标维度的实得，保留余量和本境洗髓上限',()=>{
  for(const [key,dim,after,gain,stock] of [['bone','根骨',18,1,4],['mind','悟性',15,4,2],['breath','气感',14,2,1],['speed','机敏',13,3,0],['soul','神魂',17,5,1]]){
    const x=parse(lines(key))
    assert.deepEqual([x.dim,x.after,x.gain,+x.stock],[dim,after,gain,stock])
    assert.equal(x.name,s[key].pill.名称)
    assert.ok(x.after<=x.cap)
  }
})
test('区分药力受限和恰好洗满',()=>{
  const a=parse(lines('bone')),b=parse(lines('breath'))
  assert.equal(a.after,a.cap)
  assert.equal(a.power-a.gain,2)
  assert.equal(b.after,b.cap)
  assert.equal(b.power,b.gain)
})
test('不补全旧楼和不一致的提升值',()=>{
  assert.equal(parse(lines('old')),null)
  const rows=lines('bone').slice()
  rows[1]='根骨 17 → 18（+3）'
  assert.equal(parse(rows),null)
})
