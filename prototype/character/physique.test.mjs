import test from 'node:test'
import assert from 'node:assert/strict'
import { 大境界, 预算, 兑换 } from '../balance/prices.mjs'
import { 生成体质, 体质参数, 体质词条, 重算体质 } from './physique.mjs'
import { 生成人物根基 } from './talent.mjs'
import { 取样 } from '../crafting/names.mjs'
import { 先天分配合规 } from '../growth/curves.mjs'
import { 打坐试算 } from '../growth/cultivation.mjs'
import { 双修试算 } from '../growth/dual.mjs'
import { 修为转移预览 } from '../growth/transfer.mjs'
import { 读数, 命中, 伤害, 动作费用, 连续修正 } from '../combat/rules.mjs'

const pool=体质参数.properties.关键词.items.enum
const grades=体质参数.properties.品阶.enum
const one=key=>生成体质({品阶:'灵体',关键词:[key]})
const empty=()=>生成体质({品阶:'凡体'})
function person(体质=empty()) {
  return {
    寿元:{年龄:30,寿命:300},灵根:{品阶:'单灵根',五行:['金']},体质,
    属性:{根骨:10,气感:10,悟性:10,神魂:10,机敏:10},技艺:{战斗类:{}},
    修炼进度:{大境界:'金丹',小境界:'前期',修炼进度:20,丹毒:0,天谴:0},
    持有:{装备:{},物品:{},功法:[]},运转功法:{},战斗配装:{装备栏:{}},
    资源池:{气血损失:0,灵气损失:0,常规状态:[],战斗状态:[]}
  }
}

test('四档体质按容量从同一常驻库不放回抽取，指定项优先，全部词条可抽中',()=>{
  assert.equal(pool.length,13)
  const random=取样('根基')
  for(const [n,品阶] of grades.entries()){
    const seen=new Set(), combinations=new Set()
    for(let i=0;i<500;i++){
      const body=生成体质({品阶},random), keys=Object.keys(body.效果??{})
      assert.equal(keys.length,n)
      for(const k of keys) seen.add(k)
      combinations.add(keys.sort().join('/'))
    }
    assert.equal(seen.size,n?pool.length:0)
    if(n>1) assert.ok(combinations.size>50)
    if(n) for(const k of pool){
      const x=生成体质({品阶,关键词:[k]},random)
      const [[name,val]]=Object.entries(one(k).效果)
      assert.equal(x.效果[name],val)
      assert.match(val,/^[+-][1-9]\d*(\.\d+)?%?$/)
    }
  }
  assert.deepEqual(empty(),{品阶:'凡体',名称:'凡骨'})
})

test('新人物按指定品阶分配先天五维，同阶指定词条不改变灵根、五维、元阴元阳',()=>{
  for(const 品阶 of grades) {
    const make=extra=>生成人物根基({L:4.2,体质:{品阶,...extra}},{随机:取样(品阶)})
    const a=make({}),b=make({名称:'玉骨',关键词:pool.slice(0,grades.indexOf(品阶))})
    assert.equal(a.体质.品阶,品阶)
    assert.equal(b.体质.名称,'玉骨')
    assert.ok(先天分配合规(品阶,b.先天属性))
    assert.deepEqual(a.先天属性,b.先天属性)
    assert.deepEqual(a.属性,b.属性)
    assert.deepEqual(a.灵根,b.灵根)
    assert.equal(a.体质.元阴,b.体质.元阴)
    assert.equal(a.体质.元阳,b.体质.元阳)
  }
  for(const 体质 of [null,{},'灵体',{品阶:'神体'},{品阶:'道体',关键词:['闪避','闪避']},
    {品阶:'灵体',关键词:['闪避','命中']},{品阶:'凡体',关键词:['命中']},{品阶:'仙体',名称:'<panel>'},
    {品阶:'灵体',效果:{命中:'+99'}},{品阶:'灵体',元阳:true},...['排毒效率','传功效率','免死','锁血','命中+3'].map(k=>({品阶:'灵体',关键词:[k]}))])
    assert.throws(()=>生成人物根基({L:1,体质}))
  assert.throws(()=>生成体质({品阶:'灵体'},()=>1))
  assert.deepEqual(生成体质({品阶:'灵体',名称:'不灭体',关键词:['命中']}).效果,{命中:'+1'})
})

test('八项战斗体质在真实攻防、速度和资源消耗中生效',()=>{
  const unit=k=>读数(person(k?one(k):empty()),{})
  const base=unit()
  const check=(攻,守,方式='近身')=>命中(攻,守,方式,0,10,10)
  const hit=(攻,守=base)=>伤害({攻,守,方式:'近身',暴击:true,武器:{五行精华:{金:1000}}})
  assert.equal(check(unit('命中'),base).攻加值-check(base,base).攻加值,1)
  assert.equal(check(base,unit('闪避')).守加值-check(base,base).守加值,1)
  assert.equal(check(base,unit('精神抵抗'),'神识').守加值-check(base,base,'神识').守加值,1)
  assert.ok(unit('遁速').遁速>base.遁速)
  assert.ok(hit(unit('增伤')).攻击>hit(base).攻击)
  assert.ok(hit(unit('暴击倍率')).暴击倍率>hit(base).暴击倍率)
  assert.ok(hit(base,unit('减伤')).受伤倍率<1)
  assert.ok(动作费用(unit('减少动作消耗'),[{消耗:'灵气:100'}]).灵气<100)
})

test('四项修炼体质分别作用于打坐、双修贡献与分配、夺灵，互不串用',()=>{
  const save={时间:{年:20,月:1,日:1,时辰:'子时',秒:0},地点:{世界:'凡界'},人物:{甲:person(),乙:person()},物品库:{},功法库:{}}
  const duo=()=>双修试算(save,['甲','乙'])[0]
  const train=()=>打坐试算(save,{人物:'甲',时长秒:86400}).效果
  const absorb=method=>修为转移预览(save,{method,fromName:'乙',toName:'甲',amount:1}).修为转移.吸收率
  const base=duo()
  save.人物.甲.体质=one('修炼速度')
  assert.ok(train()>1)
  assert.deepEqual(duo(),base)
  save.人物.甲.体质=one('双修速度')
  assert.ok(duo().贡献>base.贡献)
  assert.equal(train(),1)
  save.人物.甲.体质=one('双修分配比例')
  assert.equal(duo().贡献,base.贡献)
  assert.ok(duo().最终份额>base.最终份额)
  save.人物.甲.体质=one('夺灵效率')
  assert.ok(absorb('drain_cultivation')>0.6)
  assert.equal(absorb('transfer_cultivation'),0.8)
})

test('凡人至大乘的十三条体质按原单条占比增加五成，保持同类取强与整数门槛',()=>{
  for(const [L,境界] of 大境界.entries()){
    const b=预算({境界,品质:'凡'})
    const 表=体质词条(境界)
    assert.equal(表.length,13)
    for(const {编号,名称,字段,数值} of 表){
      const 方案={品阶:'灵体',名称:'知微灵体',关键词:[名称]}
      const 初始=生成人物根基({L,体质:方案},{随机:取样(名称)}).体质
      assert.equal(Math.abs(parseFloat(数值)),兑换(b,编号,b.B*0.45).数值)
      assert.deepEqual(初始.效果,{[字段]:数值})
      const 途中=生成体质(方案)
      重算体质(途中,境界)
      assert.deepEqual(途中.效果,初始.效果)
      assert.equal(重算体质(途中,境界),undefined)
      if(['命中','闪避'].includes(字段)) assert.equal(数值,'+1')
      if(字段==='精神抵抗') assert.equal(数值,L===8?'+2':'+1')
    }
  }
  const p=生成体质({品阶:'仙体',关键词:['双修分配比例','双修速度','增伤']})
  assert.deepEqual(p.效果,{双修分配比例:'+6.52%',双修速度:'+5.05%',伤害:'+4.95%'})
  assert.equal(连续修正(10000,'伤害',[p,{效果:{伤害:'+20%'}}]),12000)
  重算体质(p,'大乘')
  assert.deepEqual(p.效果,{双修分配比例:'+10.15%',双修速度:'+8.02%',伤害:'+7.96%'})
  assert.equal(连续修正(10000,'伤害',[p,{效果:{伤害:'+5%'}}]),10796)
  assert.equal(连续修正(1,'双修速度',[p,{效果:{双修速度:'+10%'}}]),1.1)
  assert.throws(()=>体质词条('未知'),/境界/)
})
