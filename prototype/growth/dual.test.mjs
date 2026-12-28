import test from 'node:test'
import assert from 'node:assert/strict'
import { 双修试算, 双修结算 } from './dual.mjs'
import { 每年秒数 as 年, 打坐试算 } from './cultivation.mjs'
import { 时间戳 } from './clock.mjs'
import { 生成功法 } from '../arts/generate.mjs'
import { 生成装备 } from '../equipment/generate.mjs'
import { 物品定义 } from '../combat/items.mjs'
import { 校验功法 } from '../combat/arts.mjs'
import { 人物气血上限 } from '../combat/rules.mjs'
const 近似=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b)
const names=['甲','乙']
const 请求={step:1,npcName:'乙',mode:'single'}
const 一次=s=>双修结算(s,'甲',请求)
const 长期=(s,value,unit='年')=>双修结算(s,'甲',{...请求,mode:'long',duration:{value,unit}})
const 分配=s=>双修试算(s,names).map(x=>x.最终份额)
const 生成=(位置,词)=>生成装备({L:1,Q:3,位置,子类:位置==='饰品'?'佩饰':'常服',五行:'水',关键词:[词]},{随机:()=>.22}).装备
const 经={类型:'心法',名称:'归真经',描述:'吐纳。',五行:'混沌',大境界:'炼气',品质:'凡',基础数值:{修炼速度:1}}
function 样例(){
  const save={时间:{年:20,月:1,日:1,时辰:'子时',秒:0},地点:{世界:'凡界'},物品库:{},功法库:{},人物:{}}
  for (const n of names) {
    save.功法库[n]=structuredClone(经)
    save.人物[n]={
      寿元:{年龄:20,寿命:110},灵根:{品阶:'四灵根',五行:['金','木','水','火']},
      属性:{根骨:10,气感:10,悟性:10,神魂:10,机敏:10},技艺:{战斗类:{}},体质:{元阴:null,元阳:null},
      修炼进度:{大境界:'炼气',小境界:'前期',修炼进度:0,丹毒:0,天谴:0},
      持有:{装备:{},物品:{},功法:[n]},运转功法:{心法:n},战斗配装:{装备栏:{}},
      资源池:{气血损失:0,灵气损失:0,常规状态:[],战斗状态:[]}
    }
  }
  return save
}
test('单次折七日不计时，长期双方实际计时，基础各为本人打坐的 1.1 倍，打坐加成和排毒不生效',()=>{
  const s=样例()
  const 进度=打坐试算(s,{人物:'甲',时长秒:年}).正常进度
  s.人物.甲.体质.效果={修炼速度:'+50%'}
  s.人物.甲.修炼进度.丹毒=50
  const old=structuredClone(s),a=一次(s),b=长期(s,1)
  assert.deepEqual(s,old)
  assert.equal(a.elapsedSeconds,0)
  assert.deepEqual(a.save.时间,s.时间)
  assert.equal(时间戳(b.save.时间)-时间戳(s.时间),年)
  for (const [i,n] of names.entries()) {
    近似(a.双修.双方[i].普通入账,进度*1.1*7/365)
    近似(b.双修.双方[i].普通入账,进度*1.1)
    assert.equal(b.save.人物[n].寿元.年龄,21)
  }
  assert.equal(b.save.人物.甲.修炼进度.丹毒,50)
  s.人物.甲.运转功法={}
  assert.ok(一次(s).双修.双方[0].修为>0)
})
test('心法各自生效，同向取高，差值折半，利他让渡和份额上下限',()=>{
  const s=样例()
  const share=数值=>[{触发:'运转时',修正:'双修分配比例',数值}]
  s.功法库.甲.特殊效果=share('+20%')
  s.功法库.乙.特殊效果=share('+10%')
  s.人物.甲.体质.效果={双修分配比例:'+15%'}
  assert.deepEqual(分配(s),[55,45])
  s.功法库.甲.特殊效果=share('+30%')
  s.功法库.乙.特殊效果=share('-30%')
  assert.deepEqual(分配(s),[80,20])
  s.人物.甲.体质.效果.双修分配比例='-10%'
  assert.deepEqual(分配(s),[75,25])
  s.人物.乙.灵根.品阶='五灵根'
  s.人物.甲.体质.效果.双修分配比例='+50%'
  assert.deepEqual(分配(s),[100,0])
  assert.equal(一次(s).双修.双方[1].修为,0)
  assert.deepEqual(双修试算(s,['乙','甲']).map(x=>x.最终份额),[0,100])
})
test('双修装备只读取在用的饰品、内衣和袜装，四槽同类只取最强',()=>{
  const s=样例(),p=s.人物.甲
  for (const slot of ['饰品一','饰品二','内衣','袜装']) {
    const pos=slot.startsWith('饰品')?'饰品':slot
    const x=生成(pos,slot==='袜装'?'双修分配比例':'双修速度')
    s.物品库[slot]=x
    p.持有.装备[slot]={物品ID:slot,完整度:100}
    p.战斗配装.装备栏[slot]=slot
  }
  const [a]=双修试算(s,names)
  近似(a.贡献,1+parseFloat(s.物品库.内衣.效果.双修速度)/100)
  近似(a.分配修正,parseFloat(s.物品库.袜装.效果.双修分配比例))
  p.持有.装备.袜装.完整度=0
  assert.equal(双修试算(s,names)[0].分配修正,0)
  assert.equal(打坐试算(s,{人物:'甲',时长秒:年}).效果,1)
  assert.ok(长期(s,1).双修.双方[0].修为>100/12*1.1)
  for (const key of ['修炼速度','排毒效率','双修速度','双修分配比例','夺灵效率','传功效率','参悟减难','参悟所得']) {
    const item=生成('饰品',key)
    assert.ok(parseFloat(item.效果[key])>0)
    assert.throws(()=>物品定义({x:{...item,类型:'上装'}},'x'),/饰品/)
    for(const 位置 of ['内衣','袜装']) {
      if (key.startsWith('双修')) assert.ok(生成(位置,key).效果[key])
      else assert.throws(()=>生成(位置,key))
    }
    const art=生成功法({L:1,Q:3,类型:'心法',关键词:[key]},{随机:()=>.22}).功法
    assert.equal(art.特殊效果[0].修正,key)
    assert.throws(()=>校验功法({...art,类型:'身法',基础数值:{遁速:1}}),/心法/)
  }
  const 让=生成功法({L:2,Q:3,类型:'心法',关键词:['双修让利']},{随机:()=>.22}).功法
  assert.ok(parseFloat(让.特殊效果[0].数值)<0)
})
test('商店随机饰品可出现全部八项，内衣和袜装只抽到双修的两项',()=>{
  let seed=324
  const 随机=()=>((seed=(seed*1664525+1013904223)>>>0)/2**32)
  for(const 位置 of ['饰品','内衣','袜装']) {
    const seen=new Set()
    for(let i=0;i<500;i++) {
      const {装备}=生成装备({L:2,Q:3,位置,子类:位置==='饰品'?'佩饰':'常服'},{随机})
      for(const k of Object.keys(装备.效果??{})) seen.add(k)
    }
    for(const k of ['双修速度','双修分配比例']) assert.ok(seen.has(k),位置+k)
    for(const k of ['修炼速度','排毒效率','传功效率','夺灵效率','参悟减难','参悟所得']) assert.equal(seen.has(k),位置==='饰品',位置+k)
  }
})
test('高境界贡献按标准年数折算前计算，首次额外收益直给对方，达到上限后仅自动小突破一次',()=>{
  const s=样例()
  s.人物.乙.修炼进度.大境界='筑基'
  s.功法库.乙.大境界='筑基'
  s.功法库.乙.基础数值.修炼速度=10
  s.人物.甲.体质.元阳=true
  s.人物.乙.体质.元阴=true
  const [a,b]=双修试算(s,names)
  近似(b.基础份额,100*2.4/3.4)
  const out=一次(s)
  assert.equal(out.双修.双方[0].额外入账,100)
  assert.equal(out.双修.双方[0].当前境界,'炼气中期')
  assert.equal(out.双修.双方[0].修炼进度,0)
  assert.equal(out.双修.双方[1].额外入账,4)
  assert.equal(out.save.人物.甲.体质.元阳,false)
  assert.equal(out.save.人物.乙.体质.元阴,false)
  assert.deepEqual(一次(out.save).双修.双方.map(x=>x.额外入账),[0,0])
  s.功法库.甲.特殊效果=[{触发:'运转时',修正:'双修分配比例',数值:'+30%'}]
  s.功法库.乙.特殊效果=[{触发:'运转时',修正:'双修分配比例',数值:'-30%'}]
  assert.ok(双修试算(s,names)[0].每秒>a.每秒*2)
})
test('同时修满先各判一次，再一起停，成功方不被失败方回滚，未用时间不扣',()=>{
  const s=样例()
  for (const n of names) s.人物[n].修炼进度.修炼进度=99
  s.人物.甲.修炼进度.丹毒=80
  const r=长期(s,30)
  assert.equal(r.elapsedSeconds,Math.ceil(年*12/110))
  assert.match(r.reason,/甲.*未能自动晋升/)
  assert.deepEqual(r.双修.双方.map(x=>x.自动突破.map(b=>b.成功)),[[false],[true]])
  assert.equal(r.save.人物.甲.修炼进度.修炼进度,100)
  assert.equal(r.save.人物.乙.修炼进度.小境界,'中期')
  assert.equal(r.save.人物.乙.寿元.年内已过秒,r.elapsedSeconds)
  const t=长期(样例(),70)
  assert.equal(t.elapsedSeconds,[12,16,24].reduce((sum,y)=>sum+Math.ceil(年*y/1.1),0))
  assert.match(t.reason,/大境界突破/)
  for(const x of t.双修.双方) {
    assert.equal(x.当前境界,'炼气后期')
    assert.equal(x.自动突破.length,2)
    近似(x.修为,300)
  }
  const first=样例()
  first.人物.甲.修炼进度={...first.人物.甲.修炼进度,小境界:'后期',修炼进度:100}
  first.人物.乙.体质.元阴=true
  const stopped=长期(first,2)
  assert.equal(stopped.elapsedSeconds,0)
  assert.equal(stopped.save.人物.乙.体质.元阴,true)
})
test('短效状态到期时两人同时改用新贡献，寿尽、伤亡优先于同秒突破，世界只计一次',()=>{
  const s=样例()
  s.人物.甲.资源池.常规状态=[{名称:'强化',类型:'强化',层数:10,效果:{双修速度:'+50%'}}]
  const out=长期(s,20,'秒')
  assert.deepEqual(out.双修.分段.map(x=>x.秒数),[10,10])
  近似(out.双修.双方[0].修为/out.双修.双方[1].修为,1.25)
  s.人物.乙.寿元={年龄:109,寿命:110,年内已过秒:年-5}
  s.人物.乙.修炼进度.修炼进度=100-双修试算(s,names)[1].每秒*4.5
  const r=长期(s,5)
  assert.equal(r.elapsedSeconds,5)
  assert.equal(r.reason,'乙寿尽')
  assert.equal(r.双修.双方[1].修炼进度,100)
  assert.equal(r.双修.双方[1].自动突破.length,0)
  const t=样例()
  t.人物.乙.资源池.常规状态=[{名称:'中毒',层数:1}]
  t.人物.乙.资源池.气血损失=人物气血上限(t.人物.乙)-1
  const end=长期(t,1)
  assert.equal(end.reason,'乙气血耗尽')
  assert.equal(end.elapsedSeconds,1)
})
test('凡人有灵根先引气，无灵根或未检测不获修为，标记独立变化，空值不发奖',()=>{
  const s=样例(),p=s.人物.乙
  p.修炼进度.大境界=p.修炼进度.小境界='凡人'
  p.运转功法={}
  p.寿元.寿命=100
  for (const r of [一次(s),长期(s,1)]) {
    assert.equal(r.双修.双方[1].当前境界,'炼气前期')
    assert.ok(r.双修.双方[1].修为>0)
    assert.deepEqual(r.双修.双方.map(x=>x.额外入账),[0,0])
  }
  p.资源池.常规状态=[{名称:'弱化',类型:'弱化',层数:10,效果:{双修速度:'-100%'}}]
  const 等待=长期(s,20,'秒').双修.双方[1]
  assert.equal(等待.自动突破[0].经过秒数,10)
  assert.equal(等待.当前境界,'炼气前期')
  assert.ok(等待.修为>0)
  p.资源池.常规状态=[]
  s.人物.甲.体质.元阳=true
  for (const 品阶 of ['无灵根','未检测']) {
    p.灵根.品阶=品阶
    const r=一次(s)
    assert.equal(r.双修.双方[1].修为,0)
    assert.equal(r.save.人物.甲.体质.元阳,false)
    近似(r.双修.双方[0].修为,110/12*7/365)
    assert.equal(长期(s,1).save.人物.乙.寿元.年龄,21)
  }
})
test('拒绝战内、同名、无效时长与直接指定收益，全程不改原档',()=>{
  const s=样例(),before=structuredClone(s)
  for(const extra of [{npcName:'甲'},{npcName:'丙'},{duration:{value:1,unit:'年'}},{mode:'long'},{share:1},{step:0}])
    assert.throws(()=>双修结算(s,'甲',{...请求,...extra}))
  assert.throws(()=>一次({...s,战况:{}}),/战斗/)
  assert.deepEqual(s,before)
})
