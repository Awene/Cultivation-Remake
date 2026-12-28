import test from 'node:test';
import assert from 'node:assert/strict';
import { 生成体质 } from '../character/physique.mjs';
import { 生成人物 } from '../character/generate.mjs';
import { 取样 } from '../crafting/names.mjs';
import { 执行生产 } from '../crafting/tools.mjs';
import { 功法类型, 校验功法 } from '../combat/arts.mjs';
import { 生成装备 } from '../equipment/generate.mjs';
import { 生成功法 } from '../arts/generate.mjs';
import { 执行典籍 } from './books.mjs';
import { 时间戳 } from './clock.mjs';

const {人物,物品库,功法库}=生成人物({姓名:'甲',L:2,生平:[]},{随机:取样('研习')});
人物.属性.悟性=10;
人物.持有.灵石=1000000;
人物.运转功法={};
人物.战斗配装.装备栏={};
人物.技艺.生产类.炼丹=0;
人物.技艺.战斗类.阵法=0;
人物.寿元={年龄:20,寿命:180,年内已过秒:0};
const 师=structuredClone(人物);
师.人物ID='b';
师.npc信息={};
师.技艺.生产类.炼丹=6500;
const base={人物:{甲:人物,乙:师},物品库,功法库,时间:{年:7320,月:1,日:1,时辰:'辰时',秒:0}};
const 调=(s,name,args)=>执行典籍(s,'甲',name,{step:1,...args},['b']);
const 练=(s,n,params={})=>调(s,'practice_skill',{skill:'炼丹',duration:{unit:'日',value:n},...params});
const 读=(s,bookId)=>调(s,'study_book',{bookId});
const 抄=(s,args)=>调(s,'scribe_book',args);
const 书={realm:'筑基',name:'照影',quality:'凡',skill:'阵法'};
function 取书(args=书,s=base){
  const {save,书目:{bookId}}=调(s,'generate_book',args);
  save.人物.甲.持有.物品[bookId]=1;
  return {save,bookId};
}
function 余寿(p,秒){
  p.寿元.年龄=p.寿元.寿命-1;
  p.寿元.年内已过秒=365*86400-秒;
}

test('按 8% 时间标尺练至专精，零基础可练，重复拆分保持余量并保留旧值',()=>{
  const sec=Math.round(.96*365*86400);
  const r=练(base,0,{duration:{value:sec,unit:'秒'}});
  assert.equal(r.研习.实得,4000);
  assert.equal(r.研习.余量,0);
  assert.equal(r.elapsedSeconds,sec);
  const tiny=练(base,0,{duration:{value:1,unit:'秒'}});
  assert.equal(tiny.研习.实得,0);
  assert.ok(tiny.save.人物.甲.技艺余量.炼丹>0);
  const rest=练(tiny.save,0,{duration:{value:sec-1,unit:'秒'}});
  assert.equal(rest.save.人物.甲.技艺.生产类.炼丹,4000);
  assert.equal(base.人物.甲.技艺.生产类.炼丹,0);
  assert.equal(r.save.人物.甲.修炼进度.修炼进度,人物.修炼进度.修炼进度);
});

test('师徒同走一个时钟，指导从两倍逐渐降到自练，跨越多个区间仍等价',()=>{
  const opts={npcName:'乙'};
  const a=练(base,150,opts),b=练(a.save,350,opts),r=练(base,500,opts);
  assert.equal(a.研习.初始效率,2);
  assert.ok(a.研习.最终效率>1&&a.研习.最终效率<2);
  assert.equal(b.研习.最终效率,1);
  assert.equal(r.研习.新值,b.研习.新值);
  assert.ok(Math.abs(r.研习.余量-b.研习.余量)<1e-7);
  assert.ok(r.研习.新值>练(base,500).研习.新值);
  assert.equal(时间戳(r.save.时间)-时间戳(base.时间),500*86400);
  for(const p of Object.values(r.save.人物)) assert.deepEqual([p.寿元.年龄,p.寿元.年内已过秒],[21,135*86400]);
  assert.equal(r.save.人物.乙.技艺.生产类.炼丹,6500);
  const t=练(base,90,{npcName:'乙',mode:'teach'});
  assert.equal(t.研习.初始效率,1);
  assert.ok(t.save.人物.乙.技艺.生产类.炼丹>6500);
  assert.equal(t.save.人物.甲.技艺.生产类.炼丹,0);
});

test('拒绝不在场、伪造数值与非法练习；双方因最早寿限而中断',()=>{
  for(const q of [{npcName:'丙'},{npcName:'甲'},{mode:'teach'},{skill:'伪技艺'},{boost:2},{duration:{value:0,unit:'日'}},{duration:'三年'}])
    assert.throws(()=>练(base,1,q));
  assert.throws(()=>执行典籍(base,'甲','practice_skill',{step:1,npcName:'乙',skill:'炼丹',duration:{value:1,unit:'日'}}),/在场/);
  for(const q of [{在途:{}},{战况:{}}]) assert.throws(()=>练({...base,...q},1));
  const s=structuredClone(base);
  余寿(s.人物.乙,86400);
  const r=练(s,30,{npcName:'乙'});
  assert.match(r.reason,/乙.*寿尽/);
  assert.equal(r.elapsedSeconds,86400);
  assert.equal(r.研习.新值,练(base,1,{npcName:'乙'}).研习.新值);
});

test('残本独立登记，70% 完整度给 49% 技艺，副本不重发，整本与残本各只能学一次',()=>{
  for(const completeness of [0,1.5,101,'70']) assert.throws(()=>取书({...书,completeness}));
  const {save,bookId}=取书({...书,completeness:70});
  const r=读(save,bookId);
  assert.equal(r.研读.实得,490);
  const more=抄(r.save,{bookId,quantity:2});
  assert.equal(more.抄录.完整度,70);
  assert.throws(()=>读(more.save,bookId),/已经读完/);
  assert.throws(()=>取书({...书,completeness:65},save),/同名/);
  const full=取书(书,r.save);
  assert.notEqual(full.bookId,bookId);
  assert.equal(读(full.save,full.bookId).研读.实得,Math.round(1000*10000/10490));
});

test('十种功法在生成时缩减预算，默写残式沿用原定义，整册不会覆盖残式',()=>{
  for(const artType of 功法类型){
    const q={L:2,Q:3,类型:artType};
    const gen=n=>生成功法(q,{随机:取样(artType),完整度:n});
    const a=gen(100),b=gen(70);
    校验功法(b.功法);
    for(const k of ['基础数值','特效']) assert.ok(Math.abs(b.预算[k]-.7*a.预算[k])<1e-8);
  }
  const q={name:'秋水',artType:'心法',quality:'凡',realm:'炼气',element:'水'};
  const {save,bookId}=取书({...q,completeness:70});
  const r=读(save,bookId);
  delete r.save.人物.甲.持有.物品[bookId];
  const copy=抄(r.save,{artId:bookId});
  assert.equal(copy.抄录.bookId,bookId);
  assert.equal(copy.抄录.完整度,70);
  const full=取书(q,copy.save);
  assert.ok(读(full.save,full.bookId).save.人物.甲.持有.功法.includes(bookId));
  assert.deepEqual(full.save.功法库[bookId],save.功法库[bookId]);
});

test('抄录按册收费、同物堆叠，灵石不足与伪造来源整单拒绝；中断只落完整册',()=>{
  const {save,bookId}=取书();
  const r=抄(save,{bookId,quantity:3});
  assert.equal(r.elapsedSeconds,3*7200);
  assert.equal(r.抄录.支出,60);
  assert.equal(r.抄录.现有,4);
  assert.deepEqual(r.save.物品库,save.物品库);
  assert.equal(save.人物.甲.持有.物品[bookId],1);
  for(const args of [{},{bookId,quantity:0},{bookId,quantity:10000},{bookId,fee:0},{artId:'无'},{recipeId:'无'},{bookId,artId:bookId}])
    assert.throws(()=>抄(save,args));
  余寿(save.人物.甲,7205);
  const stop=抄(save,{bookId,quantity:2});
  assert.equal(stop.抄录.完成册数,1);
  assert.equal(stop.抄录.支出,20);
  save.人物.甲.持有.灵石=19;
  assert.throws(()=>抄(save,{bookId}),/灵石/);
  assert.equal(save.人物.甲.持有.灵石,19);
  assert.throws(()=>抄(base,{bookId}));
});

test('默写没有书的已学功法只登记一次，同一功法不得通过新物品重新领悟',()=>{
  const artId=人物.持有.功法[0];
  const r=抄(base,{artId}),t=抄(r.save,{artId,quantity:2});
  assert.equal(r.抄录.bookId,t.抄录.bookId);
  assert.equal(t.抄录.现有,3);
  assert.deepEqual(t.save.功法库,base.功法库);
  assert.throws(()=>读(t.save,t.抄录.bookId),/已掌握/);
});

test('残方只给技艺，完整方解锁后可默写，不能凭残方生产',()=>{
  const q={step:1,form:'丹药',realm:'筑基',quality:'凡'};
  const a=执行生产(base,'甲','generate_recipe',{...q,completeness:70});
  const {bookId,配方ID}=a.生产;
  a.save.人物.甲.持有.物品[bookId]=1;
  const r=读(a.save,bookId);
  assert.equal(r.研读.配方,undefined);
  assert.equal(r.研读.解锁,undefined);
  assert.equal(r.研读.实得,490);
  assert.ok(!r.save.人物.甲.持有.配方?.includes(配方ID));
  assert.throws(()=>抄(r.save,{recipeId:配方ID}),/尚未掌握/);
  assert.throws(()=>执行生产(r.save,'甲','craft_batch',{step:3,recipeId:配方ID}),/未掌握/);
  const full=执行生产(r.save,'甲','generate_recipe',q);
  assert.equal(full.生产.配方ID,配方ID);
  full.save.人物.甲.持有.物品[full.生产.bookId]=1;
  const learnt=读(full.save,full.生产.bookId);
  assert.equal(learnt.研读.配方.配方ID,配方ID);
  assert.deepEqual(learnt.研读.配方.产物,full.生产.产物);
  assert.equal(抄(learnt.save,{recipeId:配方ID}).抄录.bookId,full.生产.bookId);
});

test('低阶残本优先保留可用的整点，预算不足或同名改五行时不登记',()=>{
  const q={realm:'炼气',quality:'凡',name:'云诀',artType:'御物',completeness:70};
  const {save,bookId}=取书(q);
  const 术=save.功法库[bookId];
  assert.ok(术.基础数值.伤害>=1);
  const full=取书({...q,completeness:100},save);
  assert.equal(full.save.功法库[full.bookId].五行,术.五行);
  assert.throws(()=>取书({...q,completeness:100,element:术.五行==='木'?'水':'木'},save),/原书/);
  assert.throws(()=>取书({...q,artType:'心法',completeness:1}),/预算/);
  assert.ok(!base.物品库[bookId]);
});

test('抄本与全本报价相同，寿尽恰在成书当秒则不扣费、不增库存',()=>{
  const {save,bookId}=取书({...书,completeness:70});
  const b=执行典籍(save,'甲','inspect_books',{bookId});
  assert.deepEqual(b.抄录,{每册时辰:1,每册灵石:20});
  余寿(save.人物.甲,7200);
  const out=抄(save,{bookId});
  assert.match(out.reason,/寿尽/);
  assert.equal(out.抄录.完成册数,0);
  assert.equal(out.抄录.支出,0);
  assert.deepEqual(out.save.人物.甲.持有,save.人物.甲.持有);
});

test('自练与师徒研习按学员取最强，提升有效工作量，读书与时钟不变',()=>{
  const s=structuredClone(base),p=s.人物.甲;
  p.体质=生成体质({品阶:'灵体',关键词:['研习效率']},取样(1));
  const 根=1+parseFloat(p.体质.效果.研习效率)/100;
  assert.ok(根>1);
  assert.equal(练(s,10).研习.研习倍率,根);
  const 心法=生成功法({类型:'心法',L:2,Q:2,关键词:['研习效率']},{随机:取样(2)}).功法;
  s.功法库.练功=心法;
  p.持有.功法.push('练功');
  p.运转功法.心法='练功';
  const 心=1+parseFloat(心法.特殊效果[0].数值)/100;
  assert.ok(心>根);
  assert.ok(Math.abs(练(s,10).研习.研习倍率-心)<1e-10);
  const 玉=生成装备({L:2,Q:4,子类:'佩饰',关键词:['研习效率']},{随机:取样(3)}).装备;
  s.物品库.佩=玉;
  p.持有.装备.佩={物品ID:'佩',完整度:100};
  p.战斗配装.装备栏.饰品一='佩';
  const 倍=1+parseFloat(玉.效果.研习效率)/100;
  assert.ok(倍>心);
  for(const opts of [{},{npcName:'乙'}]){
    const day=练(s,100,opts),split=练(练(s,50,opts).save,50,opts);
    const plain=练(base,0,{...opts,duration:{unit:'秒',value:Math.round(100*86400*倍)}});
    assert.ok(Math.abs(day.研习.研习倍率-倍)<1e-10);
    assert.equal(day.研习.实得,plain.研习.实得);
    assert.equal(day.研习.新值,split.研习.新值);
    assert.ok(Math.abs(day.研习.余量-split.研习.余量)<1e-7);
    assert.equal(day.elapsedSeconds,100*86400);
  }
  assert.equal(练(s,10,{npcName:'乙',mode:'teach'}).研习.研习倍率,1);
  const {save,bookId}=取书(书,s),旧=取书(书,base);
  assert.equal(读(save,bookId).研读.实得,读(旧.save,旧.bookId).研读.实得);
  p.持有.装备.佩.完整度=0;
  delete p.运转功法.心法;
  assert.equal(练(s,10).研习.研习倍率,根);
});
