import test from 'node:test'
import assert from 'node:assert/strict'
import { 时空面板 } from './scene.mjs'
import { 重修结算, 重修预览 } from './retraining.mjs'
import { 突破结算 } from './breakthrough.mjs'
import { 分配结算 } from './attributes.mjs'
import { 行动者, 修为入账 } from './practice.mjs'
import { 人物气血上限, 层级 } from '../combat/rules.mjs'
import { 战外读数 } from './clock.mjs'
import { 境界历程 } from './cultivation.mjs'
import { 技艺基数 } from './scales.mjs'
import { 生成人物根基 } from '../character/talent.mjs'

const 散='disperse_cultivation',换='replace_spiritual_root'
const args={step:1,toName:'甲'},both={...args,fromName:'乙'}
const 散功=s=>重修结算(s,散,args),换根=s=>重修结算(s,换,both)
function 样例() {
  const s={人物:{},时间:{年:300,月:1,日:1,时辰:'辰时',秒:20},地点:{世界:'凡界'},物品库:{},功法库:{}}
  for(const n of ['甲','乙']){
    s.人物[n]={
      先天属性:{悟性:15,根骨:12,气感:12,机敏:10,神魂:10},属性:{悟性:20,根骨:15,气感:15,机敏:12,神魂:12},
      灵根:n==='甲'?{品阶:'单灵根',五行:['水'],变异名:'冰'}:{品阶:'双灵根',五行:['金','火']},
      体质:{元阳:false},寿元:{年龄:300,寿命:500,年内已过秒:328},
      技艺:{战斗类:{幻术:技艺基数(4.4),神识:技艺基数(4.4)},生产类:{医术:技艺基数(4.4)}},
      修炼进度:{大境界:'元婴',小境界:'前期',修炼进度:68,丹毒:10,天谴:4},
      资源池:{气血损失:0,灵气损失:0,常规状态:[],战斗状态:[]},
      战斗配装:{装备栏:{}},持有:{物品:{},功法:[],装备:{}},运转功法:{}
    }
  }
  return s
}
test('散功回到原有先天五维，寿命最多留百年，不动年龄、年内时间和代价。新突破正常增寿',()=>{
  const s=样例(),p=s.人物.甲
  p.资源池.气血损失=人物气血上限(p)-1
  p.资源池.灵气损失=战外读数(s,'甲')().灵气上限/2
  const before=structuredClone(s)
  const preview=重修预览(s,{toName:'甲'})
  assert.ok(!('save' in preview))
  const out=散功(s),a=out.save.人物.甲
  assert.deepEqual(preview.重修,out.重修)
  assert.equal(out.elapsedSeconds,0)
  assert.deepEqual(out.save.时间,s.时间)
  assert.deepEqual(s,before)
  assert.deepEqual(a.修炼进度,{大境界:'炼气',小境界:'前期',修炼进度:0,丹毒:10,天谴:4})
  assert.deepEqual(a.属性,p.先天属性)
  assert.deepEqual(a.寿元,{年龄:300,寿命:400,年内已过秒:328})
  for(const k of ['灵根','体质','持有','技艺']) assert.deepEqual(a[k],p[k])
  assert.equal(out.重修.气血,1)
  assert.equal(out.重修.灵气,11)
  assert.equal(散功(out.save).重修.寿命,400)
  const up=修为入账(out.save,'甲',100)
  assert.equal(up.当前境界,'炼气中期')
  assert.equal(up.save.人物.甲.寿元.寿命,410)
  p.寿元.寿命=305
  assert.equal(散功(s).重修.余寿,5)
})
test('洗髓增益只计入当前五维，散功和修士换灵根均清除，重修不再带回',()=>{
  const 生成=曾经洗髓=>生成人物根基({L:4},{随机:()=>.32,曾经洗髓})
  const 原=生成(false),洗髓后=生成(true)
  assert.deepEqual(洗髓后.先天属性,原.先天属性)
  assert.notDeepEqual(洗髓后.属性,原.属性)
  const s=样例()
  Object.assign(s.人物.甲,洗髓后,{生平:['曾经洗髓']})
  s.人物.甲.修炼进度.已洗髓=true
  for (const run of [散功,换根]) {
    const out=run(s),p=out.save.人物.甲
    assert.deepEqual(p.属性,原.先天属性)
    assert.deepEqual(p.先天属性,原.先天属性)
    assert.deepEqual(p.生平,['曾经洗髓'])
    assert.ok(!p.修炼进度.已洗髓)
    assert.deepEqual(散功(out.save).重修.属性,原.先天属性)
  }
})
test('所有已入道境界均固定归炼气前期，不能指定层数、终点、灵根数值或散功为凡人',()=>{
  const s=样例()
  for(const {大境界,小境界} of 境界历程.slice(1)){
    const born=生成人物根基({L:层级(大境界,小境界)},{随机:()=>.32})
    Object.assign(s.人物.甲,born)
    Object.assign(s.人物.甲.修炼进度,{大境界,小境界})
    const out=散功(s)
    assert.equal(out.重修.当前境界,'炼气前期')
    assert.deepEqual(out.重修.属性,born.先天属性)
    assert.deepEqual(out.save.人物.甲.技艺,s.人物.甲.技艺)
  }
  for(const patch of [{stage:'筑基'},{toRealm:'凡人'},{amount:5},{root:'单灵根'},{step:0},{fromName:'乙'}])
    assert.throws(()=>重修结算(s,散,{...args,...patch}))
  assert.throws(()=>重修结算(s,'lower_cultivation',args))
  assert.throws(()=>重修预览(s,args))
  assert.throws(()=>重修结算(s,换,args))
})
test('化神真实奖励仅撤回一次，保留后续技艺练习，清除已分与待分，再筑基按新质量发放',()=>{
  let s=样例()
  const p=s.人物.甲
  Object.assign(p.修炼进度,{小境界:'后期',修炼进度:100,天谴:0,丹毒:0})
  p.资源池.常规状态.push({名称:'强化',层数:5,效果:{突破强度:'+100'}})
  s=突破结算(s,'甲',{step:1,intentSkills:['医术','幻术','神识']}).save
  const bonus=s.人物.甲.突破记录.化神.技艺奖励
  assert.equal(Object.keys(bonus).length,3)
  s=分配结算(s,'甲',{step:2,points:{悟性:2}}).save
  s.人物.甲.技艺.生产类.医术+=27
  const out=散功(s)
  assert.deepEqual(out.重修.撤回技艺,bonus)
  const a=out.save.人物.甲
  assert.equal(a.技艺.生产类.医术,p.技艺.生产类.医术+27)
  assert.deepEqual(a.技艺.战斗类,p.技艺.战斗类)
  assert.equal(a.待分配,0)
  assert.deepEqual(a.属性,p.先天属性)
  assert.deepEqual(a.突破记录,{})
  assert.deepEqual(散功(out.save).save.人物.甲.技艺,a.技艺)
  s=out.save
  for(const name of ['炼气中期','炼气后期']){
    s=修为入账(s,'甲',100).save
    assert.equal('炼气'+s.人物.甲.修炼进度.小境界,name)
  }
  s.人物.甲.修炼进度.修炼进度=100
  s.物品库.g={名称:'筑基丹',效果:{突破门槛:'筑基'},类型:'消耗品',形式:'丹药',大境界:'筑基',品质:'黄',描述:'试用'}
  s.人物.甲.持有.物品.g=1
  const reborn=突破结算(s,'甲',{step:1,gatePillId:'g'}).save.人物.甲
  assert.equal(reborn.待分配,reborn.突破记录.筑基.五维点数)
  assert.deepEqual(Object.keys(reborn.突破记录),['筑基'])
})
test('化神三考的八种通过组合均按记录回退，零项通过也保留空记录，练习不被撤销',()=>{
  for (let mask=0;mask<8;mask++) {
    const s=样例(),p=s.人物.甲
    Object.assign(p.修炼进度,{小境界:'后期',修炼进度:100})
    p.资源池.常规状态.push({名称:'强化',层数:5,效果:{突破强度:'+100'}})
    const 组合=[['生产类','医术'],['战斗类','幻术'],['战斗类','神识']]
    组合.forEach(([类,k],i)=>{if(!(mask&(1<<i)))p.技艺[类][k]=7})
    const out=突破结算(s,'甲',{step:1,intentSkills:组合.map(([,k])=>k)})
    const save=JSON.parse(JSON.stringify(out.save)),a=save.人物.甲
    const 发奖=a.突破记录.化神.技艺奖励
    assert.deepEqual(Object.keys(发奖),组合.filter((_,i)=>mask&(1<<i)).map(([,k])=>k))
    const expected=structuredClone(p.技艺)
    for(const [类,k] of 组合) {
      a.技艺[类][k]+=27
      expected[类][k]+=27
    }
    const back=散功(save).save.人物.甲
    assert.deepEqual(back.技艺,expected)
    assert.deepEqual(散功(散功(save).save).save.人物.甲.技艺,expected)
  }
})
test('换根只继承灵根，摘取者失根并死亡。修士重修，变异名按新灵根替换',()=>{
  const s=样例(),before=structuredClone(s)
  const check=重修预览(s,{fromName:'乙',toName:'甲'})
  const out=换根(s),{甲,乙}=out.save.人物
  assert.deepEqual(out.重修,check.重修)
  assert.deepEqual(s,before)
  assert.deepEqual(甲.灵根,s.人物.乙.灵根)
  assert.equal(甲.寿元.寿命,400)
  assert.equal(甲.修炼进度.大境界,'炼气')
  assert.deepEqual(乙.灵根,{品阶:'无灵根',五行:['无']})
  assert.throws(()=>行动者(out.save,'乙'),/死亡/)
  assert.throws(()=>换根(out.save),/死亡/)
  const rev=重修结算(s,换,{step:1,fromName:'甲',toName:'乙'})
  assert.equal(rev.save.人物.乙.灵根.变异名,'冰')
})
test('无灵根或未测的凡人换根即引气，只领一次首次入道增寿，不走散功扣寿',()=>{
  for(const 品阶 of ['无灵根','未检测']){
    const s=样例(),a=s.人物.甲
    Object.assign(a.修炼进度,{大境界:'凡人',小境界:'凡人',修炼进度:0})
    a.灵根={品阶,五行:[品阶==='无灵根'?'无':'未知']}
    a.寿元={年龄:15,寿命:100}
    assert.throws(()=>散功(s),/凡人/)
    const out=换根(s)
    assert.equal(out.重修.引气入体,true)
    assert.equal(out.重修.寿命,110)
    assert.equal(out.重修.当前境界,'炼气前期')
    assert.equal(out.重修.修炼进度,0)
    assert.deepEqual(out.重修.属性,a.属性)
    assert.equal(out.save.人物.甲.修炼进度.天谴,4)
  }
})
test('战中、同名、死人、来源灵根无效、接收者缺失先天值或突破奖励损坏时不改变双方',()=>{
  const s=样例()
  assert.throws(()=>重修结算(s,换,{...both,fromName:'甲'}))
  for(const fn of [s=>s.战况={},s=>s.人物.乙.寿元.寿命=300,s=>delete s.人物.甲.先天属性,
    s=>s.人物.甲.突破记录={化神:{五维点数:5,已分配:{气感:2,神魂:2,悟性:1}}},
    s=>s.人物.乙.灵根.品阶='未检测',s=>s.人物.乙.灵根.五行=['火','火'],
    s=>s.人物.乙.灵根.变异名='冰',s=>s.人物.乙.灵根.五行=['未知','金']]){
    const old=structuredClone(s)
    fn(old)
    const before=structuredClone(old)
    assert.throws(()=>换根(old))
    assert.deepEqual(old,before)
  }
})

test('散功、换根与再突破只按当前大境界重算原词条，反复升降不叠预算',()=>{
  const s=样例(), p=s.人物.甲
  p.体质=生成人物根基({L:4,体质:{品阶:'仙体',名称:'并蒂仙体',关键词:['双修分配比例','双修速度','增伤']},元阴:false,元阳:null}).体质
  const before=structuredClone(s)
  const 炼气={双修分配比例:'+6.52%',双修速度:'+5.05%',伤害:'+4.95%'}
  assert.deepEqual(p.体质.效果,{双修分配比例:'+8.15%',双修速度:'+6.37%',伤害:'+6.28%'})
  for(const op of [散功,换根]){
    const out=op(s)
    assert.deepEqual(out.save.人物.甲.体质,{...p.体质,效果:炼气})
    assert.deepEqual(out.重修.体质变化.伤害,['+6.28%','+4.95%'])
    assert.match(时空面板(out.save,'1',out).data.变化.join(''),/伤害 \+6\.28% → \+4\.95%/)
  }
  assert.deepEqual(s,before)
  let next=散功(s).save
  next.物品库.g={名称:'筑基丹',效果:{突破门槛:'筑基'},类型:'消耗品',形式:'丹药',大境界:'筑基',品质:'黄',描述:'试用'}
  next.人物.甲.持有.物品.g=2
  for(let round=0;round<2;round++){
    for(let phase=0;phase<3;phase++){
      const a=next.人物.甲
      assert.deepEqual(a.体质.效果,炼气)
      a.修炼进度.修炼进度=100
      const out=突破结算(next,'甲',{step:1,...(phase===2?{gatePillId:'g'}:{})})
      assert.ok(out.突破.成功)
      if(phase!==2) assert.equal(out.突破.体质变化,undefined)
      else {
        assert.deepEqual(out.突破.体质变化.伤害,['+4.95%','+5.4%'])
        assert.match(时空面板(out.save,'2',out).data.变化.join(''),/伤害 \+4\.95% → \+5\.4%/)
      }
      assert.deepEqual(a.体质.效果,炼气)
      next=out.save
    }
    assert.deepEqual(next.人物.甲.体质,{...p.体质,效果:{双修分配比例:'+7.08%',双修速度:'+5.5%',伤害:'+5.4%'}})
    next=散功(next).save
  }
  assert.deepEqual(next.人物.甲.体质.效果,炼气)
})

test('凡人引气只更新实际数值词条，凡界强冲失败保留原体质',()=>{
  const s=样例(),p=s.人物.甲
  p.体质={品阶:'道体',名称:'月隐道体',效果:{伤害:'+4.49%'},叙述效果:'听见草木低语',元阳:false}
  p.修炼进度={大境界:'凡人',小境界:'凡人',修炼进度:0,丹毒:0,天谴:0}
  const after=突破结算(s,'甲',{step:1})
  assert.deepEqual(after.save.人物.甲.体质,{...p.体质,效果:{伤害:'+4.95%'}})
  p.修炼进度={大境界:'化神',小境界:'后期',修炼进度:100,丹毒:0,天谴:0}
  p.体质.效果.伤害='+6.71%'
  const fail=突破结算(s,'甲',{step:1})
  assert.equal(fail.突破.成功,false)
  assert.equal(fail.突破.体质变化,undefined)
  assert.deepEqual(fail.save.人物.甲.体质,p.体质)
})
