import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const source=path=>readFileSync(new URL(path,import.meta.url),'utf8')
const {cases,traces,schedule,snapshot,balance}=runInNewContext([
  source('样例.js'),source('炉次.js'),source('../共用/百工回放.js'),
  '({cases:productionCases,traces:productionTrace,...RemakeCraftReplay})'
].join('\n;\n'))

test('每个样例的分炉记录都与结算量一致',()=>{
  assert.deepEqual(Object.keys(cases).sort(),Object.keys(traces).sort())
  for(const [id,d] of Object.entries(cases)){
    const t=traces[id]
    const sum=k=>t.batches.reduce((n,b)=>n+(b[k]??0),0)
    assert.equal(sum('seconds'),t.seconds,id)
    assert.equal(sum('paid'),d.paid,id)
    assert.equal(sum('count'),d.count,id)
    assert.equal(sum('gain'),d.gain??0,id)
    assert.equal(t.batches.some(b=>b.interrupted),!!d.reason,id)
    if(d.rounds!=null)assert.equal(t.batches.filter(b=>!b.interrupted).length,d.rounds,id)
    if(t.quality)assert.equal(t.quality.bonus,d.result.制造加成,id)
  }
})

test('从任意阶段回看不会二次扣料或重复增加熟练度',()=>{
  for(const [id,d] of Object.entries(cases)){
    const trace=traces[id],frames=schedule(d,trace)
    assert.equal(frames.length,trace.batches.length*3+1)
    const end=snapshot(frames.at(-1),1)
    assert.deepEqual({...end},{paid:d.paid,count:d.count,gain:d.gain??0,seconds:trace.seconds,hit:false},id)
    for(const [i,f] of frames.entries()){
      if(i){
        const prev=frames[i-1]
        assert.equal(prev.end,f.start)
        assert.deepEqual({...snapshot(prev,1),hit:false},{...snapshot(f,0)},id)
      }
      const q=snapshot(f,.91)
      snapshot(f,0)
      assert.deepEqual(snapshot(f,.91),q)
    }
    assert.equal(snapshot(frames[0],0).paid,0)
    assert.equal(snapshot(frames[0],.9).paid,trace.batches[0].paid)
    assert.equal(snapshot(frames[2],.15).count,0)
    assert.equal(snapshot(frames[2],.65).count,trace.batches[0].count)
  }
})

test('首件研发、半炉中断、失败降档与未制成分别显示',()=>{
  const read=(id,k)=>snapshot(schedule(cases[id],traces[id])[k],.86)
  assert.equal(read('pill',2).gain,310)
  assert.equal(read('pill',5).gain,396)
  assert.equal(read('stop',3).paid,24)
  assert.equal(read('stop',5).count,12)
  assert.equal(read('stop',5).gain,115)
  assert.equal(read('pause',2).count,0)
  assert.equal(read('pause',2).paid,1)
  for(const id of ['lower','realm','burn','stop','forge']){
    const out=schedule(cases[id],traces[id]).at(-1)
    assert.equal(out.outcome,({lower:'down',realm:'down',burn:'fail',stop:'stop',forge:'ok'})[id])
  }
})

test('判定明细与当次能力、门槛、表现相符',()=>{
  for(const [id,{check:c,math:m}] of Object.entries(traces)){
    const ability=Math.round(5*Math.log10(m.base+20*m.skill/m.divisor))+c.aid
    assert.ok(Math.abs(ability-c.ability)<1e-8,id)
    const required=5*m.realm+m.impurity-c.resonance+c.extra+m.gradeCost-m.discount
    assert.ok(Math.abs(required-c.threshold)<1e-8,id)
    assert.equal(Math.floor(ability-required+1e-9),c.score,id)
    if(m.repeat!=null)assert.equal(Math.floor(ability-required-m.discount+m.repeatDiscount+1e-9),m.repeat,id)
    if(m.transfer){
      const old=cases[id].mats[0].五行精华
      for(const [k,v] of Object.entries(m.transfer))assert.equal(v,Math.max(1,Math.round(old[k]*.4)),id)
    }
  }
})

test('结算画面只补充变化项、配方、工序与损失',()=>{
  const info=id=>balance(cases[id],traces[id]).map(x=>x.text).join(' ')
  assert.equal(info('steel'),'五行精华未变')
  assert.match(info('pure'),/金 25 → 75/)
  assert.match(info('pill'),/碧海续脉丹方.*抱朴丹经.*凝丹阵图.*首次研发 \+300/)
  assert.match(info('pause'),/原定工序.*原装备保留.*年龄 \+1/)
  assert.match(info('stop'),/已耗每种 12 份.*每种剩 6 份未投/)
  assert.match(info('repair'),/结转余量 0.099009/)
})
