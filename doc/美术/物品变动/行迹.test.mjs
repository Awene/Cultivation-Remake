import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8')
const {samples,rows,continuous}=runInNewContext(read('样例.js')+'\n'+read('行迹.js')+'\n;({samples:行囊样例,...行囊变动})')
const get=id=>structuredClone(samples.find(s=>s.id===id))

test('连续增减按同一叠的即时库存核对，不将本次净增当作余量',()=>{
  const list=rows(get('share'))
  assert.ok(continuous(list))
  assert.deepEqual(Array.from(list,r=>r.op),['获得','交给','丢弃'])
  assert.deepEqual(Array.from(list,r=>r.delta),[6n,-2n,-1n])
  assert.deepEqual(Array.from(list,r=>[r.before,r.after]),[[2,8],[8,6],[6,5]])
  assert.equal(list[1].who,'韩映雪')
  const single=rows(get('single'))
  assert.ok(!continuous(single))
  assert.equal(single[0].source,'探索')
  assert.equal(single[0].before,0)
})
test('两柄同名佩剑各自保留交接方向和完整度',()=>{
  const list=rows(get('handover'))
  assert.equal(list[0].name,list[1].name)
  assert.deepEqual(Array.from(list,r=>[r.op,r.delta,r.item.info.完整度]),[['收取',1n,100],['交给',-1n,43]])
  assert.ok(!continuous(list))
  assert.equal(list[0].after,undefined)
})
test('同槽替换保留两份图鉴，卸下不算失去物品',()=>{
  const [r]=rows(get('swap'))
  assert.equal(r.slot,'武器一')
  assert.ok(r.replaced)
  assert.equal(r.previous.def.名称,'照溪剑')
  assert.equal(r.item.def.名称,'寒渊剑')
  const [off]=rows(get('off'))
  assert.deepEqual([off.op,off.slot,off.name,off.delta],['卸下','武器一','照溪剑',undefined])
})
test('装备损坏仍保留零完整度，回炉精粹与原剑分开显示',()=>{
  const [r]=rows(get('salvage'))
  assert.equal(r.item.info.完整度,0)
  assert.equal(r.item.def.名称,'折雪剑')
  assert.equal(r.product.def.名称,'回炉精粹')
  assert.equal(r.grade,'筑基玄品')
  assert.equal(r.product.def.品质,r.item.def.品质)
})
test('20 项依原序保留不同品阶的同名物品，后续收取只用本人库存',()=>{
  const list=rows(get('many'))
  assert.equal(list.length,20)
  assert.deepEqual(Array.from(list,r=>r.index),Array.from({length:20},(_,i)=>i))
  assert.equal(list[0].name,list[12].name)
  assert.notEqual(list[0].stack,list[12].stack)
  assert.equal(list[0].stack,list[16].stack)
  assert.deepEqual([list[16].before,list[16].after],[6,4])
  assert.deepEqual([list[19].op,list[19].before,list[19].after],['收取',0,2])
})
test('附件不符、同名不同叠、库存断档和旧回执均不合并或补算',()=>{
  const s=get('share')
  s.details[0].stack+=10
  assert.ok(!continuous(rows(s)))
  s.details[1].line='其他'
  assert.equal(rows(s)[1].item,undefined)
  s.details[2].before=109
  assert.equal(rows(s)[2].after,undefined)
  const missing=rows(get('old'))
  assert.ok(!continuous(missing))
  assert.ok(missing.every(r=>!r.item&&r.before==null&&r.after==null))
  assert.deepEqual(Array.from(missing,r=>r.delta),[6n,-2n,-1n])
})
test('旧楼保留换装与拆解文字，不取新实例，不把登记或交易回执当行囊动作',()=>{
  const s=get('old')
  s.panel.data.变化=['武器一穿戴「寒渊剑」，原装备留在背包','拆解「旧剑」，回收筑基玄品回炉精粹一份','转交药匣，旧账有缺。']
  const [wear,r,note]=rows(s)
  assert.ok(wear.replaced&&!wear.previous)
  assert.equal(r.result,'回炉精粹')
  assert.equal(r.grade,'筑基玄品')
  assert.equal(note.text,s.panel.data.变化[2])
  assert.equal(note.op,'原文')
  for(const title of ['物品登记','资产变动','战后搜刮','快捷维修']){
    s.panel.data.标题=title
    assert.equal(rows(s).length,0)
  }
  assert.equal(rows({}).length,0)
})
test('反复回看不修改任何样例或面板',()=>{
  for(const s of samples){
    const original=JSON.stringify(s)
    assert.ok(rows(s).every(r=>r.op!=='原文'))
    assert.equal(rows(s).length,s.panel.data.变化.length)
    assert.equal(JSON.stringify(s),original)
  }
})
