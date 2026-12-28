import test from 'node:test';
import assert from 'node:assert/strict';
import { 生成伙伴, 进化伙伴, 登记伙伴 } from './generate.mjs';
import { 原型库 } from './catalog.mjs';
import { 生成功法 } from '../arts/generate.mjs';
import { 基数, 傀儡参数, 伤害, 读数 } from '../combat/rules.mjs';
import { 结算战斗 } from '../combat/session.mjs';
import { 单位集群 } from '../combat/companions.mjs';
import { 精华总量 } from '../equipment/essence.mjs';
import inventory from '../combat/inventory.json' with {type:'json'};

const seed = (n=13)=>()=> (n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296;
const total = o=>Object.values(o).reduce((s,x)=>s+x,0);

test('同一原型的姓名、外观和同类技能会变化，手填文案不影响数值和技能',()=>{
  for(const [类别,原型] of [['灵兽','青丘狐'],['傀儡','千机剑匣']]) {
    const req={类别,原型,L:2,Q:3};
    const names=new Set(),texts=new Set(),arts=new Set();
    for(let n=1;n<=32;n++){
      const r=生成伙伴(req,{随机:seed(n)});
      const 术=Object.values(r.功法库);
      names.add(r.名称);texts.add(r.单位.描述);arts.add(术[0].名称);
      assert.equal(r.单位.成长.原型,原型);
      assert.notEqual(术[0].名称,术[1].名称);
      assert.notEqual(术[0].描述.split('。')[0],术[1].描述.split('。')[0]);
    }
    assert.ok(names.size>=6 && texts.size>=5 && arts.size>=8);
    const a=生成伙伴(req,{随机:seed(77)});
    for(const 指定 of [{名称:类别==='傀儡'?'替死傀儡':'重明'},{描述:'守在门边。'},{名称:'重明',描述:'守在门边。'}]){
      const b=生成伙伴({...req,...指定},{随机:seed(77)});
      assert.equal(b.名称,指定.名称??a.名称);
      assert.deepEqual(b.单位,{...a.单位,描述:指定.描述??a.单位.描述,技能:b.单位.技能});
      assert.deepEqual(Object.values(b.功法库),Object.values(a.功法库));
    }
  }
});

test('自动命名避开存档重名，成长保留招名，换形只更新动作并保留原书',()=>{
  const 存档={人物:{甲:{持有:{}}}};
  const req={类别:'灵兽',原型:'青丘狐',L:2,Q:3};
  const a=生成伙伴(req,{存档,随机:seed(77)});
  登记伙伴(存档,a,{主人:'甲'});
  const b=生成伙伴(req,{存档,随机:seed(77)});
  assert.notEqual(b.名称,a.名称);
  const 改=patch=>进化伙伴({目标:a.名称,...patch},{存档,随机:seed()});
  const 初=Object.values(a.功法库);
  const 进=改({L:3});
  assert.deepEqual(Object.values(进.功法库).map(t=>t.名称),初.map(t=>t.名称));
  const 后=改({原型:'寒潭蛟'});
  for (const [i,id] of 后.单位.技能.entries()){
    const 术=存档.功法库[id],原术=存档.功法库[进.单位.技能[i]];
    assert.doesNotMatch(术.描述,/狐耳|尾尖/);
    assert.notEqual(术.描述,原术.描述);
    assert.deepEqual(术,{...原术,描述:术.描述});
  }
});

const 场景 = (n=13)=>{
  const {人物,功法库,物品库,...开战}=structuredClone(inventory.战况);
  const env={存档:{人物,功法库,物品库},随机:seed(n)};
  const add=req=>{
    const r=生成伙伴({类别:'灵兽',L:1,Q:2,原型:'青丘狐',名称:'小白',...req},env);
    return 登记伙伴(env.存档,r,{主人:'顾青'});
  };
  return {env,开战,add,改:req=>进化伙伴({目标:'小白',...req},env).单位};
};

test('原型按类别生成单核心，地天两槽，精华和灵气容量可复算',()=>{
  const 随机=seed();
  for (const item of 原型库) for (let Q=0;Q<=4;Q++) {
    const 类别=item.类别, L=类别==='灵兽'?2.2:2;
    const {单位:u,功法库}=生成伙伴({类别,L,Q,原型:item.形},{随机});
    assert.equal(u.数量,1);
    assert.equal(u.技能.length,Q>=3?2:1);
    assert.equal(new Set(u.技能).size,u.技能.length);
    assert.ok(u.技能.every(id=>功法库[id].品质===u.品质));
    assert.doesNotMatch(JSON.stringify(功法库),/灵根/);
    if (类别==='灵兽') {
      assert.equal(total(u.天然攻击.五行精华),精华总量(L,Q));
      assert.equal(total(u.天然防御.五行精华),精华总量(L,Q));
      assert.ok(u.寿元.年龄<u.寿元.寿命);
    } else {
      assert.equal(u.灵气容量,基数(L)+u.五行精华.水);
      assert.equal(傀儡参数(u).结构上限,Math.floor((100+u.五行精华.木)*(1+Q/4)*
        ({微型:70,小型:85,中型:100,大型:110,巨型:125}[u.体型])/100));
      assert.ok(Object.values(功法库).every(t=>!t.消耗 || t.消耗.startsWith('灵气:')));
    }
  }
});

test('万魂幡魂群按灵兽结算，炼尸按傀儡结算。未知原型沿用传入描述',()=>{
  for (const 原型 of ['鬼魂','剑灵','器灵','草木精怪','万魂幡中的魂群']) {
    assert.throws(()=>生成伙伴({类别:'傀儡',原型,L:1,Q:1}),/应归入灵兽/);
    const r=生成伙伴({类别:'灵兽',原型,L:2,Q:2},{随机:seed()});
    assert.ok(r.单位.寿元);
    if (原型.includes('魂群')) assert.ok(r.功法库[r.单位.技能[0]].基础数值.攻击范围>1);
  }
  for (const 原型 of ['炼尸','机关造物'])
    assert.throws(()=>生成伙伴({类别:'灵兽',原型,L:1,Q:1}),/应归入傀儡/);
  const r=生成伙伴({类别:'灵兽',原型:'枕梦兽',生产特长:'医术',描述:'眠于旧梦。',L:1,Q:1},{随机:seed()});
  assert.equal(r.单位.描述,'眠于旧梦。');
  assert.equal(r.单位.生产特长,'医术');
});

test('灵兽学习凡品功法占用原槽，跨境界、血脉与读档保留效果，原书和同门不变',()=>{
  const {env,add,改}=场景();
  const 书=生成功法({L:1,Q:0,类型:'辅助',名称:'回春',关键词:['治疗']},env).功法;
  env.存档.功法库.book=structuredClone(书);
  const a=add({}), b=add({名称:'小青'});
  const learn={技能改造:[{槽位:1,功法ID:'book'}]};
  const 初=改(learn);
  const 另=改({...learn,目标:'小青'});
  assert.notEqual(初.技能[0],'book');
  assert.equal(初.技能.length,1);
  assert.notEqual(初.技能[0],a.技能[0]);
  assert.notEqual(初.技能[0],另.技能[0]);
  assert.equal(b.技能.length,1);
  const 原术=structuredClone(env.存档.功法库[另.技能[0]]);
  assert.equal(原术.品质,'玄');
  env.存档=JSON.parse(JSON.stringify(env.存档));
  const 中=改({L:1.4});
  assert.deepEqual(中.技能,初.技能);
  assert.equal(total(中.天然防御.五行精华),精华总量(1.4,2));
  const 地=改({Q:3,L:3});
  assert.equal(地.技能.length,2);
  const 天=改({Q:4});
  assert.equal(天.技能.length,2);
  const 术=env.存档.功法库[天.技能[0]];
  assert.equal(术.名称,'回春');
  assert.equal(术.品质,'天');
  assert.equal(术.大境界,'金丹');
  assert.equal(术.消耗,'灵气: 200');
  assert.ok(术.特殊效果[0].恢复气血>原术.特殊效果[0].恢复气血);
  assert.equal(术.特殊效果.length,1);
  assert.deepEqual(env.存档.功法库.book,书);
  assert.deepEqual(env.存档.功法库[另.技能[0]],原术);
});

test('按原模板升阶，蓄力倍率、负面、消耗档位与精华分布不会被重抽',()=>{
  const {env,add,改}=场景();
  const r=add({战斗倾向:['炼体'],关键词:['蓄力增伤','高消耗','降低命中']});
  const before=env.存档.功法库[r.技能[0]];
  assert.equal(before.消耗蓄力,'全部');
  const copy=structuredClone(env.存档);
  改({L:2});改({L:2.4});
  const after=改({L:4});
  const once=进化伙伴({目标:'小白',L:4},{存档:copy,随机:seed(999)}).单位;
  assert.deepEqual(once.天然攻击,after.天然攻击);
  assert.deepEqual(once.天然防御,after.天然防御);
  const spell=env.存档.功法库[after.技能[0]];
  assert.deepEqual(spell,copy.功法库[once.技能[0]]);
  assert.equal(spell.代价.参数,before.代价.参数);
  assert.equal(spell.消耗蓄力,'全部');
  assert.match(spell.消耗,/4500|8000/);
});

test('错误槽位、越阶或无法负担的整组改造不会产生半成品',()=>{
  const {env,add,改}=场景();
  add({});
  env.存档.功法库.bad=生成功法({L:4,Q:1,类型:'近身'},env).功法;
  const before=structuredClone(env.存档);
  for (const 技能改造 of [
    [{槽位:2,功法ID:'book'}],[{功法ID:'book'}],[{槽位:1,关键词:[]}],
    [{槽位:1,功法ID:'bad'}],[{槽位:1,功法ID:'no'}],
    [{槽位:1,关键词:['灼烧']},{槽位:1,关键词:['中毒']}],
  ]) assert.throws(()=>改({技能改造}));
  assert.throws(()=>改({Q:3,技能改造:[{槽位:1,关键词:['灼烧']},{槽位:2,功法ID:'缺失'}]}));
  assert.deepEqual(env.存档,before);
});

test('同阶改装只改指定槽，保留伤势、灵气和另一槽，改名同步出战配置',()=>{
  const {env,add,改}=场景();
  const u=add({类别:'傀儡',原型:'炼尸',Q:3});
  u.资源池={结构损失:4,灵气损失:5};
  env.存档.人物.顾青.出战配置={类别:'傀儡',名称:'小白'};
  const after=改({名称:'黑铁卫',技能改造:[{槽位:2,关键词:['灼烧']}]});
  assert.equal(env.存档.人物.顾青.出战配置.名称,'黑铁卫');
  assert.equal(after.技能[0],u.技能[0]);
  assert.notEqual(after.技能[1],u.技能[1]);
  assert.deepEqual(after.资源池,u.资源池);
  assert.deepEqual(after.五行精华,u.五行精华);
  assert.match(JSON.stringify(env.存档.功法库[after.技能[1]]),/灼烧/);
});

test('学到的被动功法随槽运转，完整开战、读档和回写保留成长模板',()=>{
  const {env,开战,add,改}=场景();
  add({});
  env.存档.功法库.shield=生成功法({L:1,Q:0,类型:'护体',关键词:['减伤']},env).功法;
  const u=改({技能改造:[{槽位:1,功法ID:'shield'}]});
  env.存档.人物.顾青.出战配置={类别:'灵兽',名称:'小白'};
  const a=结算战斗(env.存档,{},{开战});
  assert.equal(a.存档.战况.人物.小白.运转功法.护体,u.技能[0]);
  env.存档=JSON.parse(JSON.stringify(a.存档));
  assert.throws(()=>改({L:2}),/回写/);
  const b=结算战斗(env.存档,{},{战斗事件:{类型:'剧情中断',原因:'离开'}});
  const saved=b.存档.人物.顾青.持有.灵兽.小白;
  assert.deepEqual(saved.成长,u.成长);
  assert.ok(单位集群('灵兽',saved,'甲'));
});

test('傀儡可生成、登记和改换一项生产特长',()=>{
  const 存档={人物:{甲:{持有:{}}}};
  const a=生成伙伴({类别:'傀儡',L:2,Q:2,生产特长:'炼丹',生产词条:'提纯'},{随机:seed()});
  登记伙伴(存档,a,{主人:'甲'});
  assert.equal(存档.人物.甲.持有.傀儡[a.名称].生产特长,'炼丹');
  const b=进化伙伴({目标:a.名称,生产特长:'炼器'},{存档,随机:seed()});
  assert.equal(b.单位.生产特长,'炼器');
  assert.equal(b.单位.生产词条,'提纯');
  for(const 类别 of ['灵兽','傀儡']) {
    const auto=生成伙伴({类别,L:2,Q:2,生产特长:'炼器'},{随机:seed()}).单位;
    assert.ok(auto.生产词条 && auto.技能.length);
    assert.throws(()=>生成伙伴({类别,L:2,Q:2,生产词条:'调和'},{随机:seed()}));
    assert.equal(生成伙伴({类别,L:2,Q:2,生产特长:'炼丹',生产词条:'调和'},{随机:seed()}).单位.生产词条,'调和');
  }
  assert.deepEqual(b.单位.技能,a.单位.技能);
});

test('傀儡可选神识和幻术，禁耗寿命气血，随机工具不接受数值或数量',()=>{
  for (const type of ['神识','幻术']) {
    const r=生成伙伴({类别:'傀儡',L:2,Q:2,原型:'铜甲力士',战斗倾向:[type]},{随机:seed()});
    assert.equal(r.功法库[r.单位.技能[0]].类型,type);
  }
  const req={类别:'傀儡',L:2,Q:2};
  for(const patch of [{L:1.2},{数量:2},{生产特长:'御物'},{关键词:['消耗气血']},{关键词:['燃寿']},{关键词:['灼烧1000']},{灵气容量:100}])
    assert.throws(()=>生成伙伴({...req,...patch},{随机:seed()}));
});

test('灵兽天然攻防与傀儡水精华按境界折算灵穿灵防',()=>{
  for (const [类别,L] of [['灵兽',2.4],['傀儡',3]]) {
    const {单位}=生成伙伴({类别,L,Q:2,五行:'水'},{随机:seed()});
    const {人物模板,参战模板,资源池}=单位集群(类别,单位,'甲');
    const v=读数({...人物模板,资源池:{...资源池,战斗状态:[],常规状态:[]}},参战模板,new Map(),{});
    const d=伤害({攻:v,守:v,武器:v.天然攻击,方式:'近身'});
    assert.equal(d.灵穿,Math.round(v.天然攻击.五行精华.水*10/基数(L)));
    assert.equal(d.灵防,Math.round(v.天然防御.五行精华.水*10/基数(L)));
  }
});

test('野生灵兽和无主傀儡按原表进化，互不覆盖。重名需要指定主人',()=>{
  const {env,add,改}=场景();
  for (const [类别,原型,表] of [['灵兽','鬼魂','野生灵兽'],['傀儡','炼尸','无主傀儡']]) {
    const r=生成伙伴({类别,原型,名称:原型,L:1,Q:2},env);
    登记伙伴(env.存档,r,{所在地点:'寒潭'});
    const u=改({目标:原型,L:2,Q:3});
    assert.equal(u.所在地点,'寒潭');
    assert.deepEqual(env.存档[表][原型],u);
  }
  add({名称:'鬼魂'});
  assert.throws(()=>改({目标:'鬼魂',L:3}),/重名/);
  改({目标:'鬼魂',主人:'顾青',L:3});
  assert.equal(env.存档.野生灵兽.鬼魂.修炼进度.大境界,'筑基');
});
