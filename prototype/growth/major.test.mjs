import test from 'node:test';
import assert from 'node:assert/strict';
import { 大境界试算, 道基质量, 金丹质量, 化神质量, 试算药力, 大境难度, 回灵药力 } from './preview/major.mjs';
import { 大境界 } from '../balance/prices.mjs';
import { 突破预览, 突破结算 } from './breakthrough.mjs';
import { 分配结算, 分配预览 } from './attributes.mjs';

const pill=(大境界,效果)=>({大境界,效果,品质:'天',类型:'消耗品',形式:'丹药',名称:'试算',描述:''});
const all={gatePillId:'gate',pillId:'bonus',assistPillId:'assist'};
function sample(大境界='炼气') {
  const p={
    属性:{悟性:0,根骨:6,气感:6,机敏:6,神魂:7},灵根:{品阶:'四灵根'},
    修炼进度:{大境界,小境界:'后期',修炼进度:100,丹毒:0,天谴:0},
    资源池:{气血损失:0,灵气损失:0},寿元:{年龄:35,寿命:120},
    持有:{物品:{gate:1,bonus:1,assist:1,jin:1}},
    技艺:{战斗类:{幻术:0,神识:0},生产类:{医术:0}}
  };
  if (大境界!=='炼气') Object.assign(p.属性,{悟性:20,气感:10});
  return {人物:{甲:p},地点:{世界:'凡界',灵气浓度:2},物品库:{
    gate:pill('筑基',{突破门槛:'筑基'}),bonus:pill('筑基',{突破强度:试算药力.加成.at(-1)}),
    assist:pill('筑基',{突破辅助:试算药力.筑基.at(-1)}),jin:pill('金丹',{突破辅助:试算药力.金丹.at(-1)})
  }};
}

test('四灵根、悟性零、五维合计 25 能以最佳准备成天道，预演没有存档副作用',()=>{
  const s=sample(), before=structuredClone(s);
  const r=大境界试算(s,'甲',all);
  assert.equal(r.判定阶段.强度,84);
  assert.equal(r.判定阶段.难度,83);
  assert.equal(r.质量阶段.计分,55);
  assert.equal(r.质量阶段.品质,'天道筑基');
  assert.equal(r.结算阶段.五维点数,7);
  assert.equal(r.结算阶段.增寿,50);
  const weak=大境界试算(s,'甲',{assistPillId:'assist'});
  assert.equal(weak.判定阶段.还差,11);
  assert.equal(weak.质量阶段,undefined);
  assert.equal(weak.结算阶段,undefined);
  assert.equal(突破预览(s,'甲',all).可尝试,true);
  const out=突破结算(s,'甲',{step:1,...all});
  assert.deepEqual(out.突破.质量阶段,r.质量阶段);
  assert.equal(out.save.人物.甲.待分配,7);
  assert.deepEqual(out.save.人物.甲.属性,s.人物.甲.属性);
  assert.equal(out.save.人物.甲.寿元.寿命,170);
  assert.deepEqual(out.save.人物.甲.持有.物品,{jin:1});
  assert.deepEqual(s,before);
  delete s.人物.甲.持有.物品.gate;
  assert.match(大境界试算(s,'甲',{pillId:'bonus'}).原因,/缺少筑基丹/);
});

test('先计分分档，再独立合计地点、丹毒、天谴，最后只截断一次',()=>{
  const p=sample().人物.甲;
  const tier=(灵气浓度,n=30)=>道基质量(p,{世界:'凡界',灵气浓度},n).档;
  assert.deepEqual([0,0.49,0.5,undefined,1.99,2,100].map(x=>tier(x)),[0,0,1,1,1,2,2]);
  assert.deepEqual([29,30,49,50].map(n=>tier(1,n)),[0,1,1,2]);
  p.修炼进度.丹毒=30;
  assert.equal(tier(2),1);
  assert.equal(tier(2,50),2);
  p.修炼进度.天谴=30;
  assert.equal(tier(2),0);
  assert.equal(tier(1,50),0);
});

test('七关大境界难度递增且高于各自小境界，炼虚以后只预演判定',()=>{
  assert.deepEqual(Object.keys(大境难度),大境界.slice(2));
  for (const [i,目标] of 大境界.slice(2).entries()) {
    const s=sample(大境界[i+1]),p=s.人物.甲;
    p.灵根.品阶='单灵根';
    for (const 小境界 of ['前期','中期']) {
      p.修炼进度.小境界=小境界;
      assert.ok(大境难度[目标]>突破预览(s,'甲').难度);
    }
    if (i) assert.ok(大境难度[目标]>大境难度[大境界[i+1]]);
    if (i>=4) {
      p.修炼进度.小境界='后期';
      assert.ok(大境界试算(s,'甲').凡界反噬);
      s.地点.世界='灵界';
      const r=大境界试算(s,'甲');
      assert.equal(r.判定阶段.难度,大境难度[目标]);
      assert.equal(r.仅判定,true);
      assert.equal(r.结算阶段,undefined);
    }
  }
});

test('普通灵地按注入量计算，九转需 1000 点，不重复叠加辅助丹',()=>{
  const s=sample('筑基'),p=s.人物.甲;
  const r=大境界试算(s,'甲',{assistPillId:'jin'},{补气:[84,84]});
  assert.equal(r.质量阶段.上限,502);
  assert.deepEqual(r.质量阶段.轮次.map(x=>x.注入),[301,285,84]);
  assert.equal(r.质量阶段.总量,850);
  assert.equal(r.质量阶段.转数,8);
  assert.equal(r.结算阶段.五维点数,7);
  assert.equal(金丹质量(p).转数,5);
  assert.equal(金丹质量(p,0,[84,84]).转数,6);
  assert.equal(金丹质量(p,0,[99999,99999]).总量,903);
  assert.equal(金丹质量(p,0,[99999,99999]).轮次[0].回复,301);
  for (const x of [[1,2,3],[[1,2],0],[-1,0]]) assert.throws(()=>金丹质量(p,0,x),/只能一枚/);
  p.属性.气感=16;
  assert.equal(金丹质量(p,180,[84,84]).总量,1000);
  assert.equal(金丹质量(p,180,[84,84]).转数,9);
  assert.equal(金丹质量(p,180,[84,83]).转数,8);
  p.属性.悟性=0;
  assert.equal(大境界试算(s,'甲',{assistPillId:'jin'}).质量阶段,undefined);
});

test('气感悟性皆零也可在浓郁灵地九转，缺一枚天品回灵丹或消耗灵气后不再保底',()=>{
  assert.deepEqual(回灵药力,[28,35,42,70,84]);
  const s=sample('筑基'),p=s.人物.甲;
  p.属性={悟性:0,气感:0,根骨:10,神魂:10,机敏:10};
  s.物品库.bonus.大境界='金丹';
  s.地点.灵气浓度=3;
  const run=(补气=[84,84])=>大境界试算(s,'甲',{pillId:'bonus',assistPillId:'jin'},{补气});
  const before=structuredClone(s),r=run();
  assert.equal(r.判定阶段.差额,0);
  assert.deepEqual(r.质量阶段.轮次.map(x=>x.注入),[150,150,119]);
  assert.equal(r.质量阶段.借灵,401);
  assert.equal(r.质量阶段.总量,1000);
  assert.equal(r.结算阶段.五维点数,8);
  assert.deepEqual(before,s);
  assert.equal(run([84,70]).质量阶段.转数,8);
  p.资源池.灵气损失=1;
  assert.equal(run().质量阶段.总量,999);
  p.资源池.灵气损失=0;
  for (let 气感=0;气感<=35;气感++) {
    p.属性.气感=气感;
    assert.equal(run().质量阶段.转数,9);
  }
  p.属性.气感=0;
  s.物品库.jin.品质='地';
  assert.equal(run().质量阶段.借灵,0);
  s.物品库.jin.品质='天';
  s.地点.灵气浓度=2.99;
  assert.deepEqual(run().判定阶段,r.判定阶段);
  assert.equal(run().质量阶段.总量,599);
});

test('六击只读命中，脱装不削弱攻势，同样条件重试一致，重创只在结算阶段体现',()=>{
  const s=sample('金丹'),p=s.人物.甲;
  const old=structuredClone(s);
  const r=大境界试算(s,'甲');
  assert.deepEqual(s,old);
  assert.deepEqual(大境界试算(s,'甲'),r);
  assert.equal(r.质量阶段.命中数,6);
  for (const 方式 of ['幻术','神识']) {
    const chain=r.质量阶段.记录.filter(x=>x.方式===方式);
    assert.deepEqual(chain.map(x=>x.强度),['弱','中','强']);
    assert.ok(chain[0].攻分<chain[1].攻分 && chain[1].攻分<chain[2].攻分);
  }
  assert.equal(r.结算阶段.气血百分比,25);
  const 助力=[{效果:{精神抵抗:'+6'}}];
  const equipped=大境界试算(s,'甲',{},{修正源:助力});
  assert.deepEqual(equipped.质量阶段.记录.map(x=>x.攻分),r.质量阶段.记录.map(x=>x.攻分));
  assert.ok(equipped.质量阶段.命中数<r.质量阶段.命中数);
  assert.equal(equipped.结算阶段.气血百分比,100);
});

test('元婴辅助丹逐击减攻，降低最高 5 点，不更改判定强度',()=>{
  const s=sample('金丹'),p=s.人物.甲;
  s.物品库.h=pill('元婴',{突破辅助:1});
  p.持有.物品.h=1;
  const base=大境界试算(s,'甲');
  for(const n of 试算药力.元婴){
    s.物品库.h.效果.突破辅助=n;
    const r=大境界试算(s,'甲',{assistPillId:'h'});
    assert.deepEqual(r.判定阶段,base.判定阶段);
    for(const [i,x] of r.质量阶段.记录.entries()){
      assert.equal(x.原攻分,base.质量阶段.记录[i].攻分);
      assert.equal(x.攻分,x.原攻分-n);
      assert.equal(x.守分,base.质量阶段.记录[i].守分);
    }
  }
  s.物品库.h.效果.突破辅助=6;
  assert.throws(()=>突破预览(s,'甲',{assistPillId:'h'}),/突破丹药/);
});

test('化神三考按固定顺序独立判定，失败不阻断，奖励只给通过的技艺',()=>{
  const s=sample('元婴'),p=s.人物.甲;
  const 意境=['医术','炼丹','神识'];
  p.技艺.生产类.炼丹=0;
  for (const list of [[],['医术','医术','神识'],['医术','炼丹','未知'],['神识','炼丹'],[0,1,2]]) {
    assert.throws(()=>化神质量(p,list),/三门不同/);
  }
  for (let mask=0;mask<8;mask++) {
    p.技艺.生产类.医术=200951+Number(!!(mask&1));
    p.技艺.生产类.炼丹=602855+Number(!!(mask&2));
    p.技艺.战斗类.神识=1607615+Number(!!(mask&4));
    const old=structuredClone(s);
    const r=大境界试算(s,'甲',{},{意境,修正源:[{效果:{医术:'+200%'}}]});
    const passed=意境.filter((_,i)=>mask&(1<<i));
    assert.equal(r.结算阶段.五维点数,5+passed.length);
    assert.deepEqual(Object.keys(r.结算阶段.技艺奖励),passed);
    assert.deepEqual(r.质量阶段.记录.map(x=>x.奖励),[25119,50238,100476].map((v,i)=>mask&(1<<i)?v:0));
    assert.deepEqual(s,old);
  }
});

test('化神丹降门槛，三道题仍严格递增。记忆不代替技艺，试算不提前发奖',()=>{
  const s=sample('元婴'),p=s.人物.甲,意境=['医术','神识','幻术'];
  p.技艺.生产类.医术=125595;
  p.技艺.战斗类={神识:376785,幻术:1004760};
  p.持有.物品.h=1;
  s.物品库.h=pill('化神',{突破辅助:40});
  const old=structuredClone(s);
  const r=大境界试算(s,'甲',{assistPillId:'h'},{意境});
  assert.equal(r.质量阶段.档,3);
  assert.deepEqual(r.质量阶段.记录.map(x=>x.难度),[120572,361714,964570]);
  assert.equal(大境界试算(s,'甲',{},{意境}).质量阶段.档,0);
  assert.deepEqual(突破预览(s,'甲',{intentSkills:意境,assistPillId:'h'}).质量试算,r.质量阶段);
  assert.deepEqual(s,old);
  p.属性.悟性=0;
  assert.equal(大境界试算(s,'甲',{assistPillId:'h'},{意境}).结算阶段,undefined);
  p.修炼进度.小境界='前期';
  assert.throws(()=>突破预览(s,'甲',{intentSkills:意境}),/仅化神/);
});

test('强度不足只耗门槛丹与加成丹，修为属性不变，不触发质量阶段',()=>{
  const s=sample(),old=structuredClone(s);
  const out=突破结算(s,'甲',{step:1,gatePillId:'gate',assistPillId:'assist'});
  assert.equal(out.突破.成功,false);
  assert.equal(out.突破.质量阶段,undefined);
  assert.equal(out.save.人物.甲.持有.物品.gate,undefined);
  assert.equal(out.save.人物.甲.持有.物品.assist,1);
  assert.equal(out.save.人物.甲.修炼进度.修炼进度,100);
  assert.deepEqual(s,old);
  s.物品库.bonus.效果.突破强度=10;
  const fail=突破结算(s,'甲',{step:1,...all});
  assert.deepEqual(fail.save.人物.甲.持有.物品,{assist:1,jin:1});
  assert.equal(fail.突破.判定阶段.还差,1);
  assert.equal(fail.突破.结算阶段,undefined);
  assert.equal(fail.save.人物.甲.待分配??0,0);
  assert.deepEqual(fail.save.人物.甲.属性,old.人物.甲.属性);
});

test('正式结丹两次轮间回灵核对同一库存，越阶、数量不足和伪造药力均拒绝',()=>{
  const s=sample('筑基'),p=s.人物.甲;
  p.属性.气感=0;
  s.地点.灵气浓度=3;
  s.物品库.q=pill('筑基',{恢复灵气:84});
  const args={step:1,assistPillId:'jin',firstQiPillId:'q',secondQiPillId:'q'};
  p.持有.物品.q=1;
  assert.throws(()=>突破结算(s,'甲',args),/不足两枚/);
  p.持有.物品.q=2;
  for (const 假丹 of [pill('金丹',{恢复灵气:84}),pill('炼气',{恢复灵气:84}),
    {...pill('筑基',{恢复灵气:84}),副作用:{丹毒:2}},pill('筑基',{恢复气血:84})]) {
    assert.throws(()=>突破结算({...s,物品库:{...s.物品库,q:假丹}},'甲',args),/单效回灵丹/);
  }
  assert.throws(()=>突破结算(s,'甲',{...args,补气:[84,84]}),/step/);
  assert.throws(()=>突破结算(s,'甲',{...args,firstQiPillId:['q','q']}),/一枚/);
  const old=structuredClone(s);
  const out=突破结算(s,'甲',args);
  assert.equal(out.突破.质量阶段.总量,1000);
  assert.equal(out.突破.质量阶段.转数,9);
  assert.equal(out.save.人物.甲.待分配,8);
  assert.equal(out.save.人物.甲.持有.物品.q,undefined);
  assert.equal(out.save.人物.甲.持有.物品.jin,undefined);
  assert.deepEqual(out.突破.用药.map(x=>x.剩余),[0,1,0]);
  assert.deepEqual(s,old);
  delete args.firstQiPillId;
  assert.equal(突破结算(s,'甲',args).save.人物.甲.持有.物品.q,1);
  p.属性.悟性=0;
  assert.deepEqual(突破结算(s,'甲',args).save.人物.甲.持有.物品,p.持有.物品);
});

test('结婴重创按晋升后上限留四分之一，重创仍晋升，丹毒天谴不清零',()=>{
  const s=sample('金丹'),p=s.人物.甲;
  Object.assign(p.修炼进度,{丹毒:4,天谴:4});
  const out=突破结算(s,'甲',{step:1}),r=out.突破.结算阶段;
  assert.equal(out.突破.质量阶段.命中数,6);
  assert.equal(r.气血,Math.floor(r.气血上限/4));
  assert.equal(out.save.人物.甲.资源池.气血损失,r.气血上限-r.气血);
  assert.equal(out.save.人物.甲.待分配,5);
  assert.deepEqual(out.save.人物.甲.修炼进度,{大境界:'元婴',小境界:'前期',修炼进度:0,丹毒:4,天谴:4});
});

test('化神实际只奖励过关技艺，重试原档无重复加点',()=>{
  const s=sample('元婴'),p=s.人物.甲;
  p.技艺.生产类.医术=200952;
  p.技艺.战斗类={幻术:0,神识:1607616};
  const args={step:1,intentSkills:['医术','幻术','神识']};
  const out=突破结算(s,'甲',args),next=out.save.人物.甲;
  assert.equal(next.待分配,7);
  assert.equal(next.突破记录.化神.品质,'通明');
  assert.deepEqual(next.突破记录.化神.技艺奖励,{医术:25119,神识:100476});
  assert.equal(next.技艺.生产类.医术,200952+25119);
  assert.deepEqual(next.技艺.战斗类,{幻术:0,神识:1607616+100476});
  assert.deepEqual(突破结算(s,'甲',args),out);
  assert.throws(()=>突破结算(out.save,'甲',{step:2}),/未满/);
});

test('跨境攒点，可按单池分配，累计不能越过每境每项上限或伪造余额',()=>{
  const first=突破结算(sample(),'甲',{step:1,...all}).save;
  const add=(s,points)=>分配结算(s,'甲',{step:2,points}).save;
  const s=add(first,{悟性:2});
  assert.equal(s.人物.甲.待分配,5);
  assert.throws(()=>add(s,{悟性:1}),/至多/);
  for (const x of [{},null,[],{气感:-1},{神魂:0.1},{寿命:1},{机敏:0},{根骨:6}]) assert.throws(()=>add(s,x));
  assert.throws(()=>add({...s,战况:{}},{根骨:1}),/战斗/);
  Object.assign(s.人物.甲.修炼进度,{小境界:'后期',修炼进度:100});
  s.物品库.bonus=pill('金丹',{突破强度:12});
  s.人物.甲.持有.物品.bonus=1;
  const old=structuredClone(s);
  const second=突破结算(s,'甲',{step:3,pillId:'bonus'}).save;
  assert.deepEqual(s,old);
  assert.equal(分配预览(second.人物.甲).单项剩余额度.悟性,2);
  const third=add(second,{根骨:4,悟性:2,机敏:3});
  assert.equal(third.人物.甲.属性.根骨,10);
  assert.equal(third.人物.甲.待分配,second.人物.甲.待分配-9);
  assert.throws(()=>add(third,{根骨:1}),/至多/);
  third.人物.甲.待分配++;
  assert.throws(()=>add(third,{神魂:1}),/不符/);
});
