import test from 'node:test'
import assert from 'node:assert/strict'
import { 打坐结算, 修为入账, 切换心法 } from './practice.mjs'
import { 每年秒数 as 年, 打坐试算 } from './cultivation.mjs'
import { 时空面板 } from './scene.mjs'
import { 突破预览, 突破结算 } from './breakthrough.mjs'
import { 生成功法 } from '../arts/generate.mjs'
import { 人物气血上限 } from '../combat/rules.mjs'
import { 校验功法 } from '../combat/arts.mjs'
import { 生成装备 } from '../equipment/generate.mjs'
import { 生成消耗品, 登记消耗品 } from '../consumables/generate.mjs'
import { 服药结算 } from './medicine.mjs'

const 经={类型:'心法',名称:'归真经',描述:'吐纳。',五行:'混沌',大境界:'炼气',品质:'凡',基础数值:{修炼速度:1}}
const 样例=(进度={})=>({
  时间:{年:20,月:1,日:1,时辰:'子时',秒:0},地点:{世界:'凡界'},功法库:{经:structuredClone(经)},
  人物:{甲:{
    寿元:{年龄:20,寿命:110},灵根:{品阶:'四灵根',五行:['金','木','水','火']},
    属性:{根骨:10,气感:10,悟性:10,神魂:10,机敏:10},技艺:{战斗类:{}},
    修炼进度:{大境界:'炼气',小境界:'前期',修炼进度:0,丹毒:0,天谴:0,...进度},
    持有:{装备:{},物品:{},功法:['经']},运转功法:{心法:'经'},
    资源池:{气血损失:0,灵气损失:0,常规状态:[],战斗状态:[]}
  }}
})
const 坐=(s,value,mode='train',unit='年')=>打坐结算(s,'甲',{step:1,duration:{value,unit},mode})
const 试=(s,时长秒)=>打坐试算(s,{人物:'甲',时长秒})
const 近似=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b)

test('聚灵阵只改善当次打坐的实际浓度，需已学、境界足够，绝灵地不生灵气',()=>{
  const s=样例(), p=s.人物.甲
  const 阵=L=>生成功法({L,Q:3,类型:'阵法',五行:'水',关键词:['聚灵']},{随机:()=>.22}).功法
  const 布阵=()=>打坐结算(s,'甲',{step:1,duration:{value:1,unit:'年'},formationId:'阵'})
  s.功法库.阵=阵(1)
  assert.throws(布阵,/聚灵阵/)
  p.持有.功法.push('阵')
  const out=布阵(), x=1+out.修炼.阵法.聚灵/100
  assert.ok(x>1)
  近似(out.变化.修为,坐(s,1).变化.修为*2*x/(1+x))
  assert.deepEqual(out.save.地点,s.地点)
  近似(坐(out.save,1).变化.修为,坐(s,1).变化.修为)
  s.地点.灵气浓度=0
  近似(布阵().变化.修为,0)
  s.功法库.阵=阵(3)
  assert.throws(布阵,/聚灵阵/)
})

test('打坐只读佩戴中的饰品，同名修速取高，排毒效率可来自饰品或心法',()=>{
  const s=样例(),p=s.人物.甲
  const 生成=(位置,子类,词)=>生成装备({L:1,Q:3,五行:'水',位置,子类,关键词:[词]},{随机:()=>.22}).装备
  const 玉=生成('饰品','佩饰','修炼速度')
  s.物品库={玉}
  p.持有.装备={甲玉:{物品ID:'玉',完整度:100},乙玉:{物品ID:'玉',完整度:100}}
  近似(试(s,年).效果,1)
  p.战斗配装={装备栏:{饰品一:'甲玉',饰品二:'乙玉'}}
  近似(试(s,年).效果,1+parseFloat(玉.效果.修炼速度)/100)
  p.持有.装备.甲玉.完整度=p.持有.装备.乙玉.完整度=0
  近似(试(s,年).效果,1)
  assert.throws(()=>生成('武器','刀剑','修炼速度'))
  const 佩=生成('饰品','佩饰','排毒效率')
  s.物品库.玉=佩
  p.持有.装备.甲玉.完整度=100
  p.修炼进度.丹毒=80
  const 提高=parseFloat(佩.效果.排毒效率)
  assert.ok(提高>0)
  近似(试(s,年).排毒效率,1+提高/100)
  s.功法库.经.特殊效果=[{触发:'运转时',修正:'排毒效率',数值:'+50%'}]
  近似(试(s,年).排毒效率,1.5)
  近似(坐(s,1,'detox').变化.丹毒,-25)
  assert.throws(()=>生成('内衣','常服','排毒效率'))
})

function 给药(s,词='修为丹',L=1,Q=2,数量=2,id='丹') {
  const x=生成消耗品({L,Q,形式:'丹药',关键词:[词]},{随机:()=>.22})
  登记消耗品(s.物品库??={},id,x)
  s.人物.甲.持有.物品[id]=数量
  return s
}
const 服=(s,quantity=1,pillId='丹')=>服药结算(s,'甲',{step:1,pillId,quantity})
test('天谴满时锁定突破，服降谴丹后恢复判定资格且不代为突破',()=>{
  const s=给药(样例({修炼进度:100,天谴:100}),'降谴丹',1,4)
  const locked=突破预览(s,'甲')
  assert.equal(locked.可尝试,false)
  assert.match(locked.原因,/先降谴/)
  const out=服(s)
  assert.deepEqual(out.服药.自动突破,[])
  assert.equal(突破预览(out.save,'甲').可尝试,true)
})
test('洗髓只补成品指定的一项，封顶截断，五维同享本境一次，不触发修炼或突破',()=>{
  const s=给药(样例({大境界:'筑基',修炼进度:100}),'根骨洗髓丹',2,4)
  const p=s.人物.甲
  p.属性.根骨=12
  p.先天属性={...p.属性}
  const before=structuredClone(s)
  const out=服(s),after=out.save.人物.甲
  assert.deepEqual(s,before)
  assert.equal(out.elapsedSeconds,0)
  assert.deepEqual(after.属性,{...p.属性,根骨:14})
  assert.deepEqual(after.先天属性,p.先天属性)
  assert.deepEqual(after.修炼进度,{...p.修炼进度,已洗髓:true})
  assert.equal(after.持有.物品.丹,1)
  assert.match(时空面板(out.save,'1',out).data.变化.join(''),/根骨 12 → 14.*上限 14/)
  给药(out.save,'悟性洗髓丹',2,2,1,'悟')
  assert.throws(()=>服(out.save,1,'悟'),/已洗髓/)
  assert.throws(()=>服(s,2),/一枚/)
  assert.throws(()=>服药结算(s,'甲',{step:1,pillId:'丹',维度:'神魂'}))
  assert.throws(()=>服({...s,战况:{}}),/战斗/)
  for (const n of [14,17]) {
    p.属性.根骨=n
    assert.throws(()=>服(s),/上限/)
    assert.equal(p.持有.物品.丹,2)
    assert.ok(!p.修炼进度.已洗髓)
  }
  for (const 大境界 of ['凡人','炼气','金丹']) {
    p.修炼进度.大境界=大境界
    assert.throws(()=>服(s),/筑基|大境界/)
  }
})
test('小突破和失败保留洗髓次数，成功进入新大境界才刷新',()=>{
  const s=给药(样例({大境界:'筑基',修炼进度:100}),'根骨洗髓丹',2,2)
  const p=s.人物.甲
  p.灵根={品阶:'单灵根',五行:['水']}
  const up=save=>突破结算(save,'甲',{step:1}).save
  const mid=up(服(s).save)
  assert.equal(mid.人物.甲.修炼进度.小境界,'中期')
  assert.throws(()=>服(mid),/已洗髓/)
  const r=mid.人物.甲.修炼进度
  Object.assign(r,{小境界:'后期',修炼进度:100,丹毒:100})
  mid.人物.甲.资源池.常规状态=[{名称:'弱化',层数:1,效果:{突破强度:'-100'}}]
  assert.equal(up(mid).人物.甲.修炼进度.已洗髓,true)
  mid.人物.甲.资源池.常规状态=[{名称:'强化',层数:1,效果:{突破强度:'+100'}}]
  const gold=up(mid)
  assert.equal(gold.人物.甲.修炼进度.大境界,'金丹')
  assert.ok(!gold.人物.甲.修炼进度.已洗髓)
  assert.throws(()=>服(gold),/大境界/)
  给药(gold,'根骨洗髓丹',3,4,1,'新丹')
  assert.equal(服(gold,1,'新丹').save.人物.甲.属性.根骨,16)
})
test('小数药力在修满、丹毒上限与天谴归零时不多扣一枚，批量与逐枚一致',()=>{
  const s=给药(样例({小境界:'后期',修炼进度:90.1}),'修为丹',1,2,5)
  s.物品库.丹.效果.增加修为=3.3
  const out=服(s,5)
  assert.equal(out.修炼进度,100)
  assert.equal(out.服药.已服,3)
  const t=给药(样例({天谴:6.6}),'降谴丹',1,2,5)
  t.物品库.丹.效果.降低天谴=2.2
  assert.equal(服(t,5).服药.已服,3)
  t.人物.甲.修炼进度.丹毒=97.8
  const limited=服(t,5)
  assert.equal(limited.服药.已服,2)
  assert.equal(limited.服药.丹毒,100)
  const u=给药(样例({修炼进度:95}),'修为丹',1,4,5)
  assert.deepEqual(服(u,5).save,Array.from({length:5}).reduce(x=>服(x).save,u))
  const high=给药(样例({大境界:'大乘'}),'修为丹',1,0,9999)
  近似(服(high,9999).变化.修为,9999/5**7)
})
test('修为丹先计实际丹毒再判小突破，失败保留满进度，余药不扣，余效不跨阶段',()=>{
  const s=给药(样例({修炼进度:98,丹毒:74})),old=structuredClone(s)
  const out=服(s,2)
  assert.deepEqual(s,old)
  assert.equal(out.elapsedSeconds,0)
  assert.equal(out.变化.修为,2)
  assert.equal(out.服药.丹毒,78)
  assert.equal(out.服药.自动突破.length,1)
  assert.equal(out.修炼进度,100)
  assert.equal(out.save.人物.甲.持有.物品.丹,1)
  assert.throws(()=>服(out.save),/修为已满/)
  s.人物.甲.修炼进度.丹毒=0
  const ok=服(s,2)
  assert.equal(ok.服药.当前境界,'炼气中期')
  assert.equal(ok.修炼进度,3)
  assert.equal(ok.变化.修为,5)
  assert.equal(ok.服药.剩余,0)
})
test('服丹不乘修速或灵根，低一境药力五分之一，越阶和战斗不可用，有灵根的凡人先引气',()=>{
  const s=给药(样例())
  s.人物.甲.体质={效果:{修炼速度:'+100%'}}
  s.人物.甲.灵根={品阶:'单灵根',五行:['水']}
  assert.equal(服(s).变化.修为,3)
  近似(服(给药(样例({大境界:'筑基'}))).变化.修为,.6)
  assert.throws(()=>服(给药(样例(),'修为丹',2)),/越阶/)
  assert.throws(()=>服({...s,战况:{}}),/战斗/)
  const f=给药(样例({大境界:'凡人',小境界:'凡人'}))
  f.人物.甲.运转功法={}
  assert.equal(服(f).服药.当前境界,'炼气前期')
  assert.equal(服(f).修炼进度,3)
  f.人物.甲.灵根.品阶='未检测'
  assert.throws(()=>服(f),/灵根/)
})
test('丹毒空间限制修为吸收，降谴丹按实际降谴计毒，无收益不扣药',()=>{
  const out=服(给药(样例({丹毒:99})),2)
  assert.equal(out.变化.修为,.5)
  assert.equal(out.服药.丹毒,100)
  assert.equal(out.服药.剩余,1)
  const s=给药(样例({天谴:1}),'降谴丹')
  const r=服(s,2)
  assert.equal(r.变化.天谴,-1)
  assert.equal(r.变化.丹毒,.5)
  assert.equal(r.服药.剩余,1)
  assert.throws(()=>服(r.save),/天谴已清/)
  s.人物.甲.修炼进度.丹毒=100
  assert.throws(()=>服(s),/丹毒空间/)
  assert.throws(()=>服(给药(样例({大境界:'筑基',天谴:50}),'降谴丹')),/大境界一致/)
})

test('52 年依次修满三期，闭关到大突破处实际停下，增寿两次，无丹药消耗',()=>{
  const s=样例(),old=structuredClone(s)
  const out=坐(s,90)
  assert.equal(out.elapsedSeconds,52*年)
  assert.deepEqual(out.修炼.自动突破.map(x=>[x.当前境界,x.经过秒数]),[['炼气中期',12*年],['炼气后期',28*年]])
  assert.equal(out.变化.修为,300)
  assert.deepEqual(out.save.人物.甲.寿元,{年龄:72,寿命:130,年内已过秒:0})
  assert.equal(out.修炼进度,100)
  assert.equal(out.突破预览.大境突破,'筑基')
  assert.match(out.reason,/大境界/)
  assert.deepEqual(s,old)
  const repeat=坐(out.save,1)
  assert.equal(repeat.elapsedSeconds,0)
  assert.deepEqual(repeat.save,out.save)
  const split=坐(坐(s,12).save,78)
  assert.deepEqual(split.save,out.save)
})

test('小突破失败时在修满的首秒中断。允许继续排毒时在强度首次足够的那一秒再判，排尽即停',()=>{
  const s=样例({修炼进度:99,丹毒:80})
  const first=坐(s,30)
  assert.equal(first.elapsedSeconds,0.12*年)
  assert.equal(first.修炼进度,100)
  assert.equal(first.修炼.自动突破[0].成功,false)
  assert.equal(first.save.人物.甲.寿元.寿命,110)
  assert.match(first.reason,/失败/)
  const out=坐(s,30,'untilDetox')
  assert.deepEqual(out.修炼.自动突破.map(b=>b.成功),[false,true])
  assert.ok(out.修炼.排毒完成)
  assert.equal(out.修炼.丹毒,0)
  assert.equal(out.修炼进度,0)
  assert.equal(out.修炼.当前境界,'炼气中期')
  const t=out.修炼.自动突破[1].经过秒数-first.elapsedSeconds
  const before=坐(first.save,t-1,'detox','秒')
  assert.equal(突破预览(before.save,'甲').达标,false)
  const at=坐(first.save,t,'detox','秒')
  assert.equal(at.修炼.当前境界,'炼气中期')
  const second=坐(first.save,30,'detox')
  assert.deepEqual(second.save,out.save)
  assert.equal(first.elapsedSeconds+second.elapsedSeconds,out.elapsedSeconds)
  assert.match(时空面板(out.save,'1',out).data.变化.join(' '),/失败.*成功.*排尽/)
})

test('大境界修满后可单独排毒，凡界不触发强冲反噬，丹毒为零后不再耗时',()=>{
  const s=样例({大境界:'化神',小境界:'后期',修炼进度:100,丹毒:0.001})
  const p=s.人物.甲
  p.寿元.寿命=1480
  const out=坐(s,100,'untilDetox')
  assert.ok(out.elapsedSeconds<100*年)
  assert.equal(out.修炼.丹毒,0)
  assert.equal(out.修炼.自动突破.length,0)
  assert.equal(out.修炼进度,100)
  assert.equal(out.save.人物.甲.寿元.寿命,1480)
  assert.equal(out.save.人物.甲.资源池.气血损失,0)
  assert.throws(()=>坐(out.save,1,'detox'),/无丹毒/)
})

test('纯排毒不增长修为，普通修炼仍有基础排毒。排毒不读取体质和状态的同名效果',()=>{
  const s=样例({丹毒:75}),p=s.人物.甲
  const base=试(s,年)
  p.体质={效果:{排毒效率:'+100%'}}
  p.资源池.常规状态=[{名称:'强化',类型:'强化',层数:2,效果:{排毒效率:'+120%'}}]
  近似(试(s,年).排毒,base.排毒)
  s.功法库.丹经={...经,特殊效果:[{触发:'运转时',修正:'排毒效率',数值:'+50%'}]}
  p.持有.功法.push('丹经')
  const switched=切换心法(s,'甲',{step:1,artId:'丹经'}).save
  近似(试(switched,年).排毒,base.排毒*1.5)
  近似(试(switched,年).正常进度,base.正常进度)
  const out=坐(switched,1,'detox')
  近似(out.修炼.丹毒,50)
  assert.equal(out.变化.修为,0)
  assert.equal(p.运转功法.心法,'经')
  assert.throws(()=>切换心法({...s,战况:{}},'甲',{step:1,artId:'丹经'}),/战斗/)
  assert.throws(()=>坐(s,1,'错误'),/模式/)
  assert.throws(()=>打坐结算(s,'甲',{duration:{unit:'日',value:1},收益:99}),/参数/)
})

test('排毒期间弱化到期即重新检查，天谴满值不突破',()=>{
  const s=样例({修炼进度:100,丹毒:6})
  const p=s.人物.甲
  p.资源池.常规状态=[{名称:'弱化',类型:'弱化',层数:4,效果:{突破强度:'-25'}}]
  const out=坐(s,5,'detox','秒')
  assert.deepEqual(out.修炼.自动突破.map(b=>[b.成功,b.经过秒数]),[[false,0],[true,4]])
  assert.deepEqual(out.变化.状态结束,['弱化'])
  assert.deepEqual(out.save.人物.甲.资源池.常规状态,[])
  p.资源池.常规状态=[]
  p.修炼进度.天谴=100
  const blocked=坐(s,1)
  assert.equal(blocked.elapsedSeconds,0)
  assert.match(blocked.reason,/天谴/)
  assert.equal(blocked.修炼.自动突破.length,0)
})

test('专用心法按词条预算生成，修速同向取强，身法不得携带排毒效率',()=>{
  const gen=关键词=>生成功法({L:1,Q:0,五行:'混沌',类型:'心法',关键词},{随机:()=>0.4}).功法
  const 排毒=gen(['炼丹师']).特殊效果[0]
  assert.equal(排毒.修正,'排毒效率')
  assert.ok(parseFloat(排毒.数值)>0 && parseFloat(排毒.数值)<50)
  assert.throws(()=>校验功法({...经,类型:'身法',基础数值:{遁速:1},特殊效果:[排毒]}),/心法/)
  const s=样例(), base=试(s,年)
  s.功法库.经=gen(['打坐'])
  const boost=parseFloat(s.功法库.经.特殊效果[0].数值)
  近似(试(s,年).正常进度,base.正常进度*(1+boost/100))
  s.人物.甲.体质={效果:{修炼速度:'+20%'}}
  近似(试(s,年).正常进度,base.正常进度*1.2)
  assert.ok(!gen([]).特殊效果.some(x=>['修炼速度','排毒效率'].includes(x.修正)))
})

test('寿尽、气血耗尽优先于同秒修满。提前一秒突破则增寿后继续',()=>{
  const s=样例()
  s.人物.甲.寿元.年龄=98
  const dead=坐(s,20)
  assert.equal(dead.reason,'寿尽')
  assert.equal(dead.elapsedSeconds,12*年)
  assert.equal(dead.修炼.自动突破.length,0)
  assert.equal(dead.修炼进度,100)
  s.人物.甲.修炼进度.修炼进度=100/(12*年)
  const live=坐(s,13)
  assert.equal(live.修炼.自动突破[0].经过秒数,12*年-1)
  assert.equal(live.elapsedSeconds,13*年)
  assert.equal(live.save.人物.甲.寿元.寿命,120)
  const sick=样例({修炼进度:99.99999999})
  sick.人物.甲.资源池.常规状态=[{名称:'中毒',层数:1}]
  sick.人物.甲.资源池.气血损失=人物气血上限(sick.人物.甲)-1
  const loss=坐(sick,1)
  assert.equal(loss.reason,'气血耗尽')
  assert.equal(loss.elapsedSeconds,1)
  assert.equal(loss.修炼.自动突破.length,0)
})

test('凡人只在有灵根且有正收益时引气。瞬时入账不跨阶段保留溢出',()=>{
  const s=样例({大境界:'凡人',小境界:'凡人'}),p=s.人物.甲
  p.运转功法={}
  p.寿元.寿命=100
  for (const 品阶 of ['未检测','无灵根']) {
    const no=structuredClone(s)
    no.人物.甲.灵根.品阶=品阶
    assert.deepEqual(修为入账(no,'甲',50).save,no)
    assert.throws(()=>坐(no,1),/灵根/)
  }
  assert.deepEqual(修为入账(s,'甲',0).save,s)
  const out=修为入账(s,'甲',120)
  assert.equal(out.未入账,20)
  assert.equal(out.修炼进度,0)
  assert.equal(out.当前境界,'炼气中期')
  assert.equal(out.save.人物.甲.寿元.寿命,120)
  assert.equal(p.寿元.寿命,100)
  const sit=坐(s,1)
  assert.equal(sit.修炼.自动突破[0].引气入体,true)
  assert.ok(sit.变化.修为>0)
  s.地点.灵气浓度=0
  assert.throws(()=>坐(s,1),/未引气/)
  assert.throws(()=>修为入账(s,'甲',-1),/非负/)
  const big=修为入账(样例({小境界:'后期',修炼进度:99}),'甲',30)
  assert.equal(big.修炼进度,100)
  assert.equal(big.未入账,29)
  assert.equal(big.自动突破.length,0)
})
