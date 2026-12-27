import test from 'node:test'
import assert from 'node:assert/strict'
import { 境界历程 } from './cultivation.mjs'
import { 人物气血上限 } from '../combat/rules.mjs'
import { 突破预览, 突破结算 } from './breakthrough.mjs'

function sample(大境界='元婴',小境界='前期') {
  return {
    时间:{年:7217,月:12,日:6,时辰:'申时',秒:6600},
    人物:{甲:{
      灵根:{品阶:'双灵根',五行:['水','木']},
      属性:{悟性:10,根骨:10,气感:10,机敏:10,神魂:10},
      修炼进度:{大境界,小境界,修炼进度:100,丹毒:0,天谴:0},
      寿元:{年龄:42,寿命:97,年内已过秒:2000},
      资源池:{气血损失:1,灵气损失:3,常规状态:[{名称:'回春',层数:7}]},
      技艺:{御物:5531},持有:{装备:{剑:{物品ID:'青霜剑',完整度:17}}}
    }}
  }
}
const attempt=s=>突破结算(s,'甲',{step:1})

test('化神起，凡界强冲下一大境界固定失败，损寿五年和上限八成气血，重伤留一点',()=>{
  for (const stage of ['化神','炼虚','合体']) {
    const s=sample(stage,'后期'),p=s.人物.甲
    s.地点={世界:'凡界',灵气浓度:9999}
    const max=人物气血上限(p)
    p.资源池.气血损失=0
    const old=structuredClone(s)
    const check=突破预览(s,'甲')
    assert.equal(check.可尝试,true)
    assert.equal(check.达标,false)
    assert.match(check.原因,/凡界.*必败/)
    const out=attempt(s)
    assert.equal(out.突破.成功,false)
    assert.deepEqual(out.变化,{寿命:-5,气血:-Math.floor(max*0.8)})
    assert.equal(out.save.人物.甲.寿元.寿命,p.寿元.寿命-5)
    assert.deepEqual(out.save.人物.甲.修炼进度,p.修炼进度)
    assert.deepEqual(s,old)
    p.资源池.气血损失=max-3
    const hurt=attempt(s)
    assert.equal(hurt.变化.气血,-2)
    assert.equal(hurt.save.人物.甲.资源池.气血损失,max-1)
    assert.equal(attempt(hurt.save).变化.气血,0)
    p.寿元.寿命=p.寿元.年龄+5
    assert.equal(attempt(s).reason,'寿尽')
    assert.throws(()=>attempt(attempt(s).save),/寿尽/)
    p.修炼进度.修炼进度=99
    assert.throws(()=>attempt(s),/未满/)
    p.修炼进度.修炼进度=100
    s.地点.世界='灵界'
    assert.equal(突破预览(s,'甲').凡界反噬,undefined)
    assert.throws(()=>attempt(s),/未开放/)
    s.地点.世界='凡界'
    p.修炼进度.小境界='中期'
    p.资源池.气血损失=0
    assert.equal(attempt(s).突破.成功,true)
  }
  const s=sample('元婴','后期')
  s.地点={世界:'凡界'}
  assert.equal(突破预览(s,'甲').凡界反噬,undefined)
})

test('十六个小境界各有难度，五灵根与双灵根同强度，四灵根无阻力时悟性十点足够',()=>{
  let count=0
  for(const r of 境界历程.filter(x=>['前期','中期'].includes(x.小境界))) {
    const s=sample(r.大境界,r.小境界)
    const offset=Math.floor(count/2)*2+(count%2)*5
    const points=[...'单双三四五'].map(key=>{
      s.人物.甲.灵根.品阶=key+'灵根'
      const preview=突破预览(s,'甲')
      assert.equal(preview.难度,63+offset)
      assert.equal(preview.达标,true)
      assert.equal(preview.成功率,undefined)
      return preview.强度
    })
    assert.deepEqual(points,[94,90,86,82,90])
    count++
  }
  assert.equal(count,16)
})

test('强度不受百分比限制，丹毒与天谴提高难度，非数值不允许结算',()=>{
  const s=sample(),p=s.人物.甲
  p.属性.悟性=50
  Object.assign(p.修炼进度,{丹毒:25.4,天谴:15})
  assert.equal(突破预览(s,'甲').强度,130)
  assert.equal(突破预览(s,'甲').难度,79.1)
  p.修炼进度.天谴=NaN
  assert.throws(()=>attempt(s),/天谴/)
})

test('炼气至大乘共十六个小境界按表增寿，保留既有寿命差额、五维、技艺和物品',()=>{
  let checked=0
  for (const [i,from] of 境界历程.entries()) {
    if (!['前期','中期'].includes(from.小境界)) continue
    const s=sample(from.大境界,from.小境界), to=境界历程[i+1]
    const p=s.人物.甲
    Object.assign(p.修炼进度,{丹毒:8.5,天谴:11})
    p.种族='物化生灵'
    p.本源ID='器灵/甲'
    p.持有.装备.剑.本源ID=p.本源ID
    const old=structuredClone(s), expected=structuredClone(s)
    const q=expected.人物.甲
    Object.assign(q.修炼进度,{小境界:to.小境界,修炼进度:0})
    q.寿元.寿命+=to.增寿
    q.资源池.气血损失=q.资源池.灵气损失=0
    const r=attempt(s)
    assert.deepEqual(s,old)
    assert.deepEqual(r.save,expected)
    assert.equal(r.突破.增寿,to.增寿)
    assert.equal(r.elapsedSeconds,0)
    checked++
  }
  assert.equal(checked,16)
})

test('强度等于难度时成功，差一点时失败，保持满修为且存档原样，再次尝试结果一致',()=>{
  const s=sample('元婴','中期'),p=s.人物.甲
  p.灵根.品阶='四灵根'
  p.修炼进度.丹毒=36
  const old=structuredClone(s), f=attempt(s)
  assert.equal(f.突破.成功,false)
  assert.equal(f.突破.还差,1)
  assert.equal(f.突破.增寿,0)
  assert.equal(f.修炼进度,100)
  assert.deepEqual(f.变化,{})
  assert.deepEqual(f.save,old)
  assert.deepEqual(attempt(f.save),f)
  p.修炼进度.丹毒=32
  const a=attempt(s)
  assert.equal(a.突破.强度,82)
  assert.equal(a.突破.难度,82)
  assert.equal(a.突破.差额,0)
  assert.equal(a.突破.成功,true)
  assert.equal(a.突破.当前境界,'元婴后期')
})

test('凡人确认有灵根即可引气入体，不看修为和强度，不服药，只获一次阶段增寿',()=>{
  const s=sample('凡人','凡人'), p=s.人物.甲
  p.资源池.气血损失=0
  p.资源池.常规状态=[{名称:'弱化',层数:1,效果:{突破强度:'-100'}}]
  Object.assign(p.修炼进度,{修炼进度:0,丹毒:100,天谴:100})
  for (const 品阶 of ['未检测','无灵根','未知']) {
    p.灵根.品阶=品阶
    assert.equal(突破预览(s,'甲').可尝试,false)
    assert.throws(()=>attempt(s),品阶==='无灵根'?/无灵根/:/检测灵根/)
  }
  for (const key of '单双三四五') {
    p.灵根.品阶=key+'灵根'
    const before=structuredClone(s)
    const next=突破预览(s,'甲')
    assert.equal(next.成功率,100)
    assert.equal(next.强度,undefined)
    assert.throws(()=>突破预览(s,'甲',{gatePillId:'a'}),/引气入体/)
    assert.throws(()=>突破结算(s,'甲',{step:1,pillId:'b'}),/引气入体/)
    const out=attempt(s)
    assert.equal(out.突破.引气入体,true)
    assert.equal(out.突破.成功,true)
    assert.equal(out.突破.当前境界,'炼气前期')
    assert.equal(out.突破.增寿,10)
    assert.equal(out.突破.寿命,107)
    assert.deepEqual(out.save.人物.甲.修炼进度,{...p.修炼进度,大境界:'炼气',小境界:'前期'})
    assert.equal(out.save.人物.甲.资源池.灵气损失,0)
    assert.throws(()=>attempt(out.save),/天谴/)
    assert.deepEqual(s,before)
  }
})

test('各后期检查专属条件，无法行动时拒绝，禁止指定强度、难度、胜负或目标',()=>{
  function reject(s,re,params={step:1}) {
    const before=structuredClone(s)
    assert.throws(()=>突破结算(s,'甲',params),re)
    assert.deepEqual(s,before)
  }
  for (const [i,r] of 境界历程.entries()) {
    if (r.小境界!=='后期') continue
    const s=sample(r.大境界,r.小境界)
    s.人物.甲.技艺={战斗类:{幻术:0,神识:0}}
    const next=境界历程[i+1]
    assert.equal(突破预览(s,'甲').目标境界,next && next.大境界+next.小境界)
    if (['筑基','金丹'].includes(r.大境界)) assert.equal(attempt(s).突破.成功,true)
    else reject(s,r.大境界==='炼气'?/筑基丹/:r.大境界==='元婴'?/三门不同技艺/:next?/专属条件/:/上限/)
  }
  reject({...sample(),战况:{}},/战斗/)
  const s=sample(), p=s.人物.甲
  for (const key of ['强度','难度','目标境界','骰值','成功率','成功','人物','时长秒']) reject(s,/step/,{step:1,[key]:1})
  p.修炼进度.修炼进度=99.999
  reject(s,/未满/)
  p.修炼进度.修炼进度=100
  p.修炼进度.天谴=100
  reject(s,/天谴/)
  p.修炼进度.天谴=0
  p.资源池.气血损失=999999
  reject(s,/死亡/)
  p.资源池.气血损失=1
  p.寿元.年龄=p.寿元.寿命
  reject(s,/寿尽/)
})

const pill=(名称,效果,大境界='筑基')=>({名称,效果,类型:'消耗品',形式:'丹药',大境界,品质:'黄',描述:'试用'})
test('常规状态同向取强，增减同算，忽略层数倍率、过期及战斗状态',()=>{
  const s=sample(),pool=s.人物.甲.资源池
  const effect=(v,层数=1)=>({名称:v.startsWith('-')?'弱化':'强化',层数,效果:{突破强度:v}})
  pool.常规状态=[effect('+8%',60),effect('+3'),effect('-20'),effect('-4'),effect('+90',0)]
  pool.战斗状态=[effect('+50')]
  const r=突破预览(s,'甲')
  assert.equal(r.强度,78)
  assert.equal(r.难度,69)
  assert.equal(attempt(s).突破.成功,true)
  s.人物.甲.灵根.品阶='未检测'
  assert.equal(突破预览(s,'甲').可尝试,false)
})

test('没筑基丹为零，持有后也须明确选药才能冲关',()=>{
  const s=sample('炼气','后期'),p=s.人物.甲
  s.物品库={a:pill('筑基丹',{突破门槛:'筑基'}),b:pill('筑基丹',{突破强度:100})}
  p.持有.物品={a:0,b:1}
  s.人物.乙={持有:{物品:{a:2}}}
  p.资源池.常规状态=[{名称:'强化',层数:5,效果:{突破强度:'+100'}}]
  assert.equal(突破预览(s,'甲').成功率,0)
  assert.throws(()=>突破结算(s,'甲',{step:1,pillId:'b'}),/缺少筑基丹/)
  p.持有.物品.a=1
  const old=structuredClone(s)
  const r=突破预览(s,'甲')
  assert.equal(r.筑基丹数量,1)
  assert.equal(r.可尝试,false)
  assert.equal(r.成功率,undefined)
  assert.throws(()=>attempt(s),/指定一枚筑基丹/)
  assert.equal(突破结算(s,'甲',{step:1,gatePillId:'a'}).突破.成功,true)
  assert.deepEqual(s,old)
})

test('门槛与加成分列，不能互换或叠加。强药排在前，按选定的单枚药力结算',()=>{
  const s=sample('炼气','后期'),p=s.人物.甲
  s.物品库={g:pill('筑基丹',{突破门槛:'筑基'}),a:pill('通脉丹',{突破强度:5}),b:pill('破障丹',{突破强度:10})}
  p.持有.物品={a:3,b:2,g:1}
  const before=structuredClone(s)
  const plan=突破预览(s,'甲',{gatePillId:'g',pillId:'b'})
  assert.deepEqual(plan.可用丹药.map(x=>x.pillId),['b','a'])
  assert.deepEqual(plan.门槛丹药,[{gatePillId:'g',名称:'筑基丹',数量:1}])
  assert.equal(plan.选用门槛丹.gatePillId,'g')
  assert.equal(plan.选用加成丹.突破强度,10)
  assert.equal(plan.选用加成丹.服用后.强度,100)
  assert.equal(plan.可尝试,true)
  for (const pair of [{gatePillId:'a',pillId:'b'},{pillId:'g'},{gatePillId:'g',pillId:'g'},
      {gatePillId:['g']},{pillId:['a','b']},{pillId:'a',pillId2:'b'},{pillId:'b',数量:2}]) {
    assert.throws(()=>突破预览(s,'甲',pair))
  }
  assert.deepEqual(s,before)
  p.修炼进度.小境界='中期'
  assert.throws(()=>突破结算(s,'甲',{step:1,pillId:'a'}),/境界不符/)
  s.物品库.a.大境界='炼气'
  assert.throws(()=>突破预览(s,'甲',{gatePillId:'g'}),/不接受门槛丹/)
  assert.throws(()=>突破结算(s,'甲',{step:1,gatePillId:'g'}),/门槛丹/)
  assert.throws(()=>突破结算(s,'甲',{step:1,pillId:['a','b']}),/一枚/)
  const out=突破结算(s,'甲',{step:1,pillId:'a'})
  assert.equal(out.突破.强度,95)
  assert.deepEqual(out.save.人物.甲.持有.物品,{a:2,b:2,g:1})
})

test('三类丹各占一位，按将要进入的境界双向限制，质量用药不能混入判定',()=>{
  const s=sample('炼气','后期'),p=s.人物.甲
  s.物品库={
    g:pill('筑基丹',{突破门槛:'筑基'}),b:pill('通脉丹',{突破强度:12}),a:pill('固基丹',{突破辅助:30}),
    low:pill('炼气丹',{突破强度:5},'炼气'),high:pill('破障丹',{突破强度:15},'金丹'),
    highA:pill('凝丹液',{突破辅助:180},'金丹'),old:pill('筑基丹',{突破门槛:'筑基'},'炼气')
  }
  p.持有.物品=Object.fromEntries(Object.keys(s.物品库).map(id=>[id,2]))
  const old=structuredClone(s)
  const check=opts=>突破预览(s,'甲',opts)
  const all={gatePillId:'g',pillId:'b',assistPillId:'a'}
  const r=check(all)
  assert.equal(r.筑基丹数量,2)
  assert.equal(r.选用辅助丹.突破辅助,30)
  assert.deepEqual(r.可用丹药.map(x=>x.pillId),['b'])
  assert.equal(r.选用加成丹.突破强度,12)
  assert.equal(r.可尝试,true)
  for (const pair of [{gatePillId:'old'},{pillId:'low'},{pillId:'high'},{assistPillId:'highA'},
      {assistPillId:['a','a']},{assistPillId:'b'},{pillId:'a'},{gatePillId:'a'},{突破辅助:30}])
    assert.throws(()=>check(pair))
  const out=突破结算(s,'甲',{step:1,...all})
  assert.equal(out.突破.判定阶段.强度,102)
  assert.equal(out.突破.用药.length,3)
  assert.deepEqual(s,old)
  p.修炼进度.大境界='筑基'
  assert.throws(()=>check({gatePillId:'g'}),/不接受门槛丹/)
  assert.throws(()=>check({pillId:'b'}),/境界不符/)
  assert.throws(()=>check({assistPillId:'a'}),/境界不符/)
  assert.equal(check({pillId:'high',assistPillId:'highA'}).选用辅助丹.用途,'初始注灵')
  p.修炼进度.小境界='前期'
  assert.equal(check().辅助丹药,undefined)
  assert.equal(check().门槛丹药,undefined)
  assert.throws(()=>check({assistPillId:'a'}),/不接受突破辅助丹/)
  assert.equal(check({pillId:'b'}).选用加成丹.服用后.强度,102)
})

test('加成丹从正式库存取值，预览和拒绝不耗药，成功失败均扣一枚',()=>{
  const s=sample(),p=s.人物.甲
  s.物品库={a:pill('通脉丹',{突破强度:10},'元婴'),b:pill('筑基丹',{突破门槛:'筑基'})}
  p.持有.物品={a:1,b:1}
  Object.assign(p.修炼进度,{丹毒:100,天谴:24})
  const old=structuredClone(s)
  const r=突破预览(s,'甲')
  assert.equal(r.可用丹药.length,1)
  assert.equal(r.可用丹药[0].服用后.强度,100)
  assert.equal(r.可用丹药[0].服用后.达标,true)
  assert.throws(()=>突破结算(s,'甲',{step:1,pillId:'b'}),/境界不符/)
  assert.throws(()=>突破结算(s,'甲',{step:1,pillId:'不存在'}),/未持有/)
  for (const pillId of [null,'',' ',['a']]) assert.throws(()=>突破结算(s,'甲',{step:1,pillId}),/物品 ID/)
  assert.throws(()=>突破结算(s,'甲',{step:1,pillId:'a',加成:50}),/step/)
  assert.equal(attempt(s).突破.成功,false)
  for (const [天谴,ok] of [[24,true],[28,false]]) {
    const input=structuredClone(s)
    input.人物.甲.修炼进度.天谴=天谴
    const a=突破结算(input,'甲',{step:1,pillId:'a'})
    assert.equal(a.突破.成功,ok)
    assert.equal(a.突破.成功,突破预览(input,'甲').可用丹药[0].服用后.达标)
    assert.equal(a.突破.服用.剩余,0)
    assert.equal(a.修炼进度,ok?0:100)
    assert.deepEqual(a.save.人物.甲.持有.物品,{b:1})
  }
  assert.deepEqual(s,old)
})

test('突破药与状态按强度点数结算，不改写原物品库',()=>{
  const s=sample()
  s.物品库={a:pill('通脉丹',{突破强度:10},'元婴')}
  s.人物.甲.持有.物品={a:1}
  s.人物.甲.资源池.常规状态=[{名称:'弱化',层数:1,效果:{突破强度:'-30'}}]
  const r=突破预览(s,'甲')
  assert.equal(r.强度,60)
  assert.equal(r.可用丹药[0].服用后.强度,70)
  assert.equal(突破结算(s,'甲',{step:1,pillId:'a'}).突破.成功,true)
  assert.deepEqual(s.物品库.a.效果,{突破强度:10})
})
