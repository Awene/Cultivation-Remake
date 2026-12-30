import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {生成伙伴} from '../companions/generate.mjs'
import {时间戳} from '../growth/clock.mjs'
import {createValleyState,decodeStat,encodeStat} from '../../extension/cultivation-remake/src/save-codec.mjs'
import {commitWorldStep,startTimeline,localTime,monthAt,advance,cross,enableWorld,deadline,registerHolding,previewIncome,collectIncome} from './worlds.mjs'

const day=86400,year=365*day
const read=name=>JSON.parse(readFileSync(new URL('../../extension/cultivation-remake/data/'+name+'.json',import.meta.url)))
function fixture(){
  const s=createValleyState({hanPreset:read('preset_han'),hanLore:read('lore_han')})
  s.时间={年:30,月:1,日:1,时辰:'子时',秒:0}
  s.人物.沈青舟.寿元.寿命=900 // 只用于封存百年测试
  const pet=生成伙伴({类别:'灵兽',名称:'小白',原型:'青丘狐',L:2,Q:3},{随机:()=>0.37})
  s.人物.韩映雪.持有.灵兽={小白:pet.单位}
  Object.assign(s.功法库,pet.功法库)
  const save=startTimeline(s,{timelineId:'timeline-1',lifeId:'life-1',start:'base',fallback:'base',
    worlds:[{id:'base',safe:s.地点,residents:[s.人物.厉无常.人物ID]},
      {id:'other',safe:{世界:'试验界',地域:'浅滩',节点:'delta:bank',节点名:'渡口',具体地点:'石阶'},residents:['npc_fj_04_002']}],
    links:[['base','other'],['other','base']]})
  return registerHolding(save,{id:'field',worldId:'other',node:'delta:bank',owner:'life-1',manager:'npc_fj_04_002',
    facilities:['药圃'],amount:10,policy:'clip'})
}
const pet=s=>s.人物.韩映雪.持有.灵兽.小白.寿元
const clock=x=>(x.年龄*365*day+(x.年内已过秒??0))
const money=s=>s.人物.沈青舟.持有.灵石

test('S6 异地按需补算，留守者和灵兽消费相同区间；离开不等于封存',()=>{
  const first=fixture(),a=advance(first,90*day).save
  assert.deepEqual(pet(a),pet(first))
  assert.equal(a.诸界.holdings.field.periods,0)
  assert.equal(previewIncome(a,'field'),30)
  const b=cross(a,'other')
  assert.equal(clock(pet(b))-clock(pet(first)),90*day)
  assert.equal(clock(b.人物.韩映雪.寿元)-clock(first.人物.韩映雪.寿元),90*day)
  assert.equal(clock(b.人物.沈青舟.寿元)-clock(first.人物.沈青舟.寿元),90*day)
  assert.equal(b.诸界.holdings.field.periods,3)
  assert.deepEqual(pet(cross(cross(b,'base'),'other')),pet(b))
  assert.throws(()=>collectIncome(a,'field','absent'),/领取权/)
})

test('S6 领取三个月后封存百年，复启两个月只新增 20。重试、重开和保存失败不改变原件',()=>{
  const a=advance(cross(fixture(),'other'),90*day).save
  const first=collectIncome(a,'field','op1')
  assert.equal(first.receipt.amount,30)
  first.save.诸界.activities.push({id:'travel',worldId:'other',status:'active',spent:5})
  const off=enableWorld(first.save,'other',false)
  assert.equal(off.地点.节点,'loc_fj_04_001')
  assert.equal(off.诸界.activities[0].status,'paused')
  assert.throws(()=>cross(off,'other'),/通道/)
  const later=advance(off,100*year).save
  assert.deepEqual(localTime(later,'other'),first.save.时间)
  const restored=decodeStat(JSON.parse(JSON.stringify(encodeStat(later,1))),null,1)
  const on=enableWorld(restored,'other',true)
  assert.equal(on.诸界.current,'base')
  assert.equal(on.诸界.activities[0].status,'review')
  assert.deepEqual(on.诸界.worlds.other.leftAt,first.save.地点)
  assert.deepEqual(pet(on),pet(first.save))
  const b=cross(advance(on,61*day).save,'other')
  assert.equal(clock(pet(b))-clock(pet(a)),61*day)
  const before=JSON.stringify(b)
  const second=collectIncome(b,'field','op2')
  assert.equal(second.receipt.amount,20)
  assert.deepEqual(collectIncome(second.save,'field','op2'),second)
  assert.equal(collectIncome(second.save,'field','op3').receipt.amount,0)
  assert.equal(money(second.save)-money(a),50)
  assert.equal(JSON.stringify(b),before)
  assert.equal(first.save.诸界.worlds.other.paused,0)
})

test('S6 31 日锚点短月两种试验策略，三月仍按 31 日结算，必须明确给定策略',()=>{
  const t={年:1,月:1,日:31,时辰:'子时',秒:0}
  assert.equal(monthAt(t,1,'clip').日,28)
  assert.equal(monthAt(t,1,'overflow').月,3)
  assert.equal(monthAt(t,2,'clip').日,31)
  assert.equal(monthAt(t,2,'overflow').日,31)
  assert.throws(()=>monthAt(t,1),/未指定/)
})

test('S6 闭关先到其他世界时限，封存只暂停当地截止，全球时限继续',()=>{
  const first=deadline(deadline(fixture(),{id:'b',worldId:'other',after:200}),{id:'a',after:400})
  const step=advance(first,600)
  assert.deepEqual(step.events,['b'])
  assert.equal(step.remaining,400)
  assert.equal(时间戳(step.save.时间)-时间戳(first.时间),200)
  const frozen=advance(enableWorld(first,'other',false),600)
  assert.deepEqual(frozen.events,['a'])
  const resumed=advance(enableWorld(frozen.save,'other',true),600)
  assert.equal(resumed.elapsed,200)
  assert.deepEqual(resumed.events,['b'])
  assert.deepEqual(advance(resumed.save,50).events,[])
})

test('S6 当前位置停用时回退到可用安全点，全部缺失或归属异常时拒绝改变',()=>{
  const a=cross(fixture(),'other')
  a.诸界.visits=[]
  assert.equal(enableWorld(a,'other',false).诸界.current,'base')
  const b=enableWorld(a,'base',false)
  assert.throws(()=>enableWorld(b,'other',false),/安全落点/)
  assert.equal(b.诸界.current,'other')
  assert.equal(b.诸界.worlds.other.frozen,undefined)
  const bad=structuredClone(a)
  bad.诸界.lifeId='life-2'
  assert.throws(()=>collectIncome(bad,'field','op'),/领取权/)
})

test('S6 跨界、计时和领取一起读回，拒写及损坏都不动原位置与余额',async()=>{
  const a=fixture(),before=JSON.stringify(a)
  const step=s=>collectIncome(cross(advance(s,90*day).save,'other'),'field','pay').save
  await assert.rejects(commitWorldStep(a,step,async()=>false),/未确认/)
  await assert.rejects(commitWorldStep(a,step,async s=>{s.诸界.current='base';return s}),/未确认/)
  const b=await commitWorldStep(a,step,async s=>s)
  assert.equal(money(b)-money(a),30)
  assert.equal(JSON.stringify(a),before)
})
