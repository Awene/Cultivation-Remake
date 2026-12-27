import test from 'node:test'
import assert from 'node:assert/strict'
import { 修为转移结算, 修为转移预览 } from './transfer.mjs'
import { 人物气血上限 } from '../combat/rules.mjs'
import { 生成装备 } from '../equipment/generate.mjs'
import { 生成功法 } from '../arts/generate.mjs'
import { 行动者 } from './practice.mjs'
import { 时空面板 } from './scene.mjs'

const 传='transfer_cultivation',夺='drain_cultivation'
const 参数={fromName:'甲',toName:'乙',amount:10}
const 转=(s,method=传,amount=10)=>修为转移结算(s,method,{step:1,...参数,amount})
const 近似=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' ≠ '+b)
function 样例() {
  const s={时间:{年:20,月:1,日:1,时辰:'子时',秒:0},地点:{世界:'凡界'},人物:{},物品库:{},功法库:{}}
  for(const n of ['甲','乙']){
    s.人物[n]={
      寿元:{年龄:20,寿命:110},灵根:{品阶:'四灵根',五行:['金','木','水','火']},
      属性:{根骨:10,气感:10,悟性:10,神魂:10,机敏:10},体质:{},技艺:{战斗类:{}},
      修炼进度:{大境界:'炼气',小境界:'前期',修炼进度:n==='甲'?40:0,丹毒:0,天谴:0},
      持有:{装备:{},物品:{},功法:[]},运转功法:{},战斗配装:{装备栏:{}},
      资源池:{气血损失:0,灵气损失:0,常规状态:[],战斗状态:[]}
    }
  }
  return s
}
test('战外按百分点即时转移。试算和结算结果一致，原档不变，仅接收者增天谴',()=>{
  for(const [method,收益,天谴] of [[传,8,.8],[夺,6,1.8]]) {
    const s=样例(),before=structuredClone(s)
    const preview=修为转移预览(s,{method,...参数})
    assert.deepEqual(s,before)
    assert.ok(!('save' in preview))
    const out=转(s,method)
    assert.deepEqual(out.修为转移,preview.修为转移)
    assert.deepEqual(out.save.时间,s.时间)
    assert.equal(out.elapsedSeconds,0)
    const {甲,乙}=out.save.人物
    assert.deepEqual(甲.修炼进度,{...s.人物.甲.修炼进度,修炼进度:30})
    assert.equal(乙.修炼进度.修炼进度,收益)
    近似(乙.修炼进度.天谴,天谴)
    assert.equal(乙.修炼进度.丹毒,0)
    assert.deepEqual(s,before)
    assert.equal(时空面板(out.save,'1',out).type,'transfer')
  }
})
test('前中后期参与层级换算，额外修速、受方天赋、地点浓度不叠加',()=>{
  for (const [甲阶,乙阶,乙期,差] of [['炼气','筑基','前期',-1],['筑基','炼气','后期',.6],['筑基','炼气','前期',1],['金丹','炼气','前期',2]]) {
    const s=样例()
    s.人物.甲.修炼进度.大境界=甲阶
    Object.assign(s.人物.乙.修炼进度,{大境界:乙阶,小境界:乙期})
    s.人物.乙.体质.效果={修炼速度:'+50%',双修速度:'+50%'}
    s.人物.乙.灵根.品阶='单灵根'
    s.地点.灵气浓度=0
    for (const [method,factor] of [[夺,6],[传,8]]) {
      const x=转(s,method).修为转移
      assert.equal(x.层级差,差)
      近似(x.入账,factor*3**差)
    }
  }
})
test('效率取施术者心法与有效饰品最强值，夺灵体质同向取强、反向抵消，吸收率不超过 100%',()=>{
  for (const [method,key,n] of [[传,'传功效率','甲'],[夺,'夺灵效率','乙']]) {
    const s=样例(),p=s.人物[n],other=s.人物[n==='甲'?'乙':'甲']
    const q={L:1,Q:3,五行:'水',关键词:[key]}
    const 物=生成装备({...q,位置:'饰品',子类:'佩饰'},{随机:()=>.22}).装备
    const 经=生成功法({...q,类型:'心法'},{随机:()=>.22}).功法
    s.物品库.佩=物
    s.功法库.法=经
    for (const x of [p,other]) {
      x.持有.装备.佩={物品ID:'佩',完整度:100}
      x.持有.功法.push('法')
    }
    other.运转功法.心法='法'
    other.战斗配装.装备栏.饰品一='佩'
    const 基础=method===传?.8:.6
    近似(转(s,method).修为转移.吸收率,基础)
    p.运转功法.心法='法'
    p.战斗配装.装备栏.饰品一='佩'
    const boost=parseFloat(物.效果[key])/100
    近似(转(s,method).修为转移.吸收率,基础*(1+Math.max(boost,parseFloat(经.特殊效果[0].数值)/100)))
    p.持有.装备.佩.完整度=0
    经.特殊效果[0].数值='+50%'
    if (method===夺) p.体质.效果={夺灵效率:'-20%'}
    const x=转(s,method).修为转移
    近似(x.吸收率,method===传?1:.78)
    assert.equal(x.实际扣除,10)
    assert.equal(x.施术者,n)
  }
})
test('传尽不死。夺尽按原始余量判死并保留境界，原本零进度不能触发死亡',()=>{
  const s=样例()
  s.人物.甲.修炼进度.修炼进度=10.000000001
  const partial=转(s,夺,10)
  assert.ok(partial.修为转移.来源剩余>0)
  assert.equal(partial.修为转移.来源死亡,false)
  const dead=转(partial.save,夺,100)
  assert.equal(dead.修为转移.来源死亡,true)
  assert.equal(dead.save.人物.甲.修炼进度.大境界,'炼气')
  assert.equal(dead.save.人物.甲.资源池.气血损失,人物气血上限(dead.save.人物.甲))
  assert.throws(()=>行动者(dead.save,'甲'),/死亡/)
  assert.match(dead.reason,/当场死亡/)
  const safe=转(s,传,100)
  assert.equal(safe.修为转移.来源死亡,false)
  assert.equal(safe.save.人物.甲.资源池.气血损失,0)
  assert.equal(safe.save.人物.甲.修炼进度.修炼进度,0)
  assert.throws(()=>转(safe.save,夺),/没有可转出/)
})
test('普通夺灵在吸满时反算扣除，自动小突破成功也不续抽，失败不回退',()=>{
  const s=样例(),r=s.人物.乙.修炼进度
  r.修炼进度=97
  const out=转(s,夺,20),x=out.修为转移
  assert.equal(x.实际扣除,5)
  assert.equal(x.入账,3)
  assert.equal(x.溢出,0)
  assert.equal(x.吸满中断,true)
  assert.match(out.reason,/吸满/)
  近似(x.新增天谴,.9)
  assert.equal(x.接收进度,0)
  assert.equal(x.接收境界,'炼气中期')
  assert.equal(x.自动突破.length,1)
  r.丹毒=76
  const fail=转(s,夺).修为转移
  assert.equal(fail.自动突破[0].成功,false)
  assert.equal(fail.接收进度,100)
  assert.equal(fail.来源剩余,35)
  assert.throws(()=>转(转(s,夺).save,传),/修为已满/)
  r.小境界='后期'
  assert.match(转(s,传).reason,/大境界/)
  r.小境界='前期'
  r.天谴=99.9
  const full=转(s,传)
  assert.equal(full.修为转移.天谴已满,true)
  近似(full.修为转移.入账,1)
  近似(full.修为转移.接收进度,98)
  assert.equal(full.修为转移.天谴,100)
  assert.equal(full.修为转移.自动突破.length,0)
  assert.equal(full.reason,undefined)
  assert.match(full.修为转移.天谴提示,/先降谴/)
})
test('夺灵按先到的节点中断，同一刻抽尽并吸满也判死亡，跨境界按实际倍率反算',()=>{
  const s=样例(),a=s.人物.甲.修炼进度,b=s.人物.乙.修炼进度
  b.修炼进度=97
  for(const [剩余,吸满,致死] of [[4,false,true],[5,true,true],[5.000000001,true,false]]){
    a.修炼进度=剩余
    const x=转(s,夺,100).修为转移
    assert.equal(x.吸满中断,吸满)
    assert.equal(x.来源死亡,致死)
  }
  a.大境界='筑基'
  s.人物.乙.体质.效果={夺灵效率:'+20%'}
  const x=转(s,夺,100).修为转移
  近似(x.实际扣除,3/(3*.72))
  assert.equal(x.入账,3)
  assert.equal(x.来源死亡,false)
})
test('明确要求抽死可越过吸满节点。已满主动夺灵可抽尽，溢出仍计谴且不重复突破',()=>{
  const s=样例(),r=s.人物.乙.修炼进度
  r.修炼进度=97
  const args={...参数,amount:100,untilDeath:true}
  const check=修为转移预览(s,{method:夺,...args})
  const x=修为转移结算(s,夺,{step:1,...args}).修为转移
  assert.deepEqual(x,check.修为转移)
  assert.equal(x.实际扣除,40)
  assert.equal(x.来源死亡,true)
  assert.equal(x.吸满中断,false)
  assert.equal(x.入账,3)
  assert.equal(x.溢出,21)
  assert.equal(x.自动突破.length,1)
  assert.equal(x.接收进度,0)
  近似(x.新增天谴,7.2)
  r.修炼进度=100
  const full=转(s,夺,100).修为转移
  assert.equal(full.来源死亡,true)
  assert.equal(full.入账,0)
  assert.equal(full.溢出,24)
  assert.equal(full.接收进度,100)
  assert.equal(full.自动突破.length,0)
  近似(full.新增天谴,7.2)
  assert.equal(转(s,夺,10).修为转移.来源剩余,30)
  s.人物.甲.修炼进度.大境界='金丹'
  assert.equal(转(s,夺,100).修为转移.新增天谴,30)
  assert.throws(()=>修为转移预览(s,{...args,method:传}),/untilDeath/)
  for(const patch of [{amount:10},{untilDeath:'true'},{untilDeath:1}])
    assert.throws(()=>修为转移结算(s,夺,{step:1,...args,...patch}),/untilDeath/)
})
test('传功只计入实际所得的天谴，仍按双方约定支出',()=>{
  const s=样例()
  s.人物.乙.修炼进度.修炼进度=98
  const x=转(s,传,10).修为转移
  assert.equal(x.实际扣除,10)
  assert.equal(x.溢出,6)
  近似(x.新增天谴,.2)
})
test('凡人有灵根按炼气前期换算并自动引气，无灵根及未检测不扣来源',()=>{
  const s=样例(),p=s.人物.乙
  p.修炼进度.大境界=p.修炼进度.小境界='凡人'
  p.寿元.寿命=100
  const result=转(s,传)
  assert.equal(result.修为转移.接收境界,'炼气前期')
  assert.equal(result.修为转移.接收进度,8)
  assert.equal(result.修为转移.自动突破[0].引气入体,true)
  assert.equal(result.save.人物.乙.寿元.寿命,110)
  for(const 品阶 of ['无灵根','未检测']){
    p.灵根.品阶=品阶
    assert.throws(()=>转(s,夺,100),/灵根/)
    assert.equal(s.人物.甲.修炼进度.修炼进度,40)
  }
})
test('拒绝身份、战斗、无效数量、越权字段、已死亡和寿尽，失败不改动原档',()=>{
  const s=样例(),before=structuredClone(s)
  for(const patch of [{step:0},{toName:'甲'},{fromName:'不存在'},{toName:'constructor'},{amount:0},{amount:-1},
    {amount:'10'},{amount:101},{amount:Infinity},{amount:NaN},{gain:10},{kill:true},{amount:1e-30}])
    assert.throws(()=>修为转移结算(s,夺,{...参数,step:1,...patch}))
  assert.throws(()=>修为转移预览(s,{method:传,...参数,step:1}))
  assert.throws(()=>修为转移预览(s,{method:'x',...参数}))
  assert.throws(()=>转({...s,战况:{}}),/战斗/)
  assert.deepEqual(s,before)
  s.人物.甲.寿元.年龄=110
  assert.throws(()=>转(s,传),/寿尽/)
})
test('天谴剩余空间限制收益，单次和分次等效，满值仍扣来源，传尽不死而夺尽致死',()=>{
  for (const [method,限额] of [[传,10],[夺,1/.3]]) {
    const s=样例()
    s.人物.乙.修炼进度.天谴=99
    const before=structuredClone(s)
    const one=转(s,method,30)
    const x=one.修为转移
    assert.equal(x.天谴,100)
    近似(x.入账,限额)
    assert.equal(x.实际扣除,30)
    assert.ok(x.天谴截断>0)
    assert.equal(x.溢出,0)
    const split=转(转(s,method,3).save,method,27)
    近似(split.修为转移.接收进度,限额)
    const preview=修为转移预览(one.save,{...参数,method,amount:100})
    const end=转(one.save,method,100)
    assert.deepEqual(preview.修为转移,end.修为转移)
    assert.deepEqual(end.save.人物.乙,one.save.人物.乙)
    assert.equal(end.修为转移.来源剩余,0)
    assert.equal(end.修为转移.来源死亡,method===夺)
    assert.equal(end.save.人物.甲.资源池.气血损失,method===夺?人物气血上限(s.人物.甲):0)
    assert.doesNotMatch(end.reason??'',/事件|惩罚/)
    assert.match(时空面板(end.save,'1',end).data.变化.join(''),/无法吸收/)
    assert.deepEqual(s,before)
  }
})
test('天谴容量不足时不会误判吸满，正好同时修满也须降谴后才能突破',()=>{
  const s=样例(),r=s.人物.乙.修炼进度
  Object.assign(r,{修炼进度:97,天谴:99.7})
  const limited=转(s,夺,10).修为转移
  assert.equal(limited.吸满中断,false)
  assert.equal(limited.实际扣除,10)
  近似(limited.接收进度,98)
  r.天谴=99.1
  const capped=转(s,夺,10).修为转移
  assert.equal(capped.吸满中断,true)
  assert.equal(capped.天谴,100)
  assert.equal(capped.实际扣除,5)
  assert.equal(capped.接收进度,100)
  assert.deepEqual(capped.自动突破,[])
  Object.assign(r,{修炼进度:99,天谴:99.7})
  const exact=转(s,夺,100).修为转移
  assert.equal(exact.吸满中断,true)
  assert.equal(exact.来源死亡,false)
  assert.equal(exact.接收进度,100)
  assert.equal(exact.天谴,100)
  assert.equal(exact.天谴截断,0)
  r.天谴=r.修炼进度=100
  for(const method of [传,夺]) assert.deepEqual(转(s,method,10).save.人物.乙,s.人物.乙)
})
