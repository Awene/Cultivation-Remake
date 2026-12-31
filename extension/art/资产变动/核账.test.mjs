import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const read=name=>readFileSync(new URL(name,import.meta.url),'utf8')
const {parse,samples}=runInNewContext(read('样例.js')+'\n'+read('核账.js')+'\n;({parse:读取交割,samples:交割样例})')
const sample=id=>structuredClone(samples.find(s=>s.id===id))
const entry=id=>parse(sample(id))

test('入账只采信净结算，不以报价或单件估值填补',()=>{
  const {goods:[g],money}=entry('buy')
  assert.equal(g.name,'寒渊剑')
  assert.equal(g.count,1n)
  assert.ok(g.incoming)
  assert.equal(g.detail.info.完整度,100)
  assert.equal(money.delta,-4000n)
  assert.equal(money.balance,5832n)
  assert.equal(entry('find').money,null)
})
test('NPC 双向交割、移出和纯灵石收支',()=>{
  const {goods:[a,b],money}=entry('trade')
  assert.ok(a.incoming&&!b.incoming)
  assert.deepEqual([a.name,a.count,b.name,b.count],['凝露珠',3n,'青芝叶',2n])
  assert.ok([a,b,money].every(t=>t.who==='韩映雪'))
  assert.equal(money.delta,30n)
  assert.ok(entry('sell').goods.every(g=>!g.incoming))
  assert.equal(entry('income').goods.length,0)
  assert.equal(entry('income').money.delta,60n)
  assert.equal(entry('pay').money.delta,-3n)
})
test('十二项同名异品分开，回看旧楼或附件失配时只保留原名',()=>{
  const s=sample('many')
  const {goods}=parse(s)
  assert.equal(goods.length,12)
  assert.equal(goods[0].name,goods[1].name)
  assert.equal(goods[0].detail.def.品质,'玄')
  assert.equal(goods[1].detail.def.品质,'黄')
  s.details.reverse()
  assert.equal(parse(s).goods[0].detail,null)
  const old=entry('old')
  assert.equal(old.goods[0].detail,null)
  assert.equal(old.money.balance,5832n)
})
test('不把条款、残缺余额或非此类回执算进收支。余额零与没有余额区分',()=>{
  const sample={panel:{type:'scene',data:{标题:'资产变动',变化:['灵石 -5，余额 0','约定报酬 · 灵石 +100','其他变化','灵石 -12']}}}
  const {money,notes}=parse(sample)
  assert.equal(money.balance,0n)
  assert.equal(money.delta,-5n)
  assert.deepEqual([...notes],sample.panel.data.变化.slice(1))
  sample.panel.data.标题='物品变动'
  assert.equal(parse(sample).money,null)
  assert.equal(parse({}).goods.length,0)
})
test('重新展开不改变当楼回执和随附定义',()=>{
  for(const s of samples){
    const before=JSON.stringify(s)
    const parsed=parse(s)
    assert.equal(parsed.notes.length,0)
    assert.equal(parsed.goods.length+Number(!!parsed.money),s.panel.data.变化.length)
    assert.equal(JSON.stringify(s),before)
  }
})
