import test from 'node:test';
import assert from 'node:assert/strict';
import { 判定,场景表,规则,技艺表 } from './check.mjs';
import { 五维 } from '../growth/scales.mjs';
const p=(大境界='筑基',技艺={})=>({修炼进度:{大境界},属性:Object.fromEntries(五维.map(k=>[k,10])),技艺:{生产类:技艺}});
const 目标=(难度='寻常',境='筑基')=>({修炼进度:{大境界:境},难度});
const 隐={scene:'隐匿'},阵={scene:'破解阵法'},幻={scene:'幻术迷惑'};
test('所有固定场景和兜底判据可计算，同分主动胜，重复试算不改输入',()=>{
  const queries=[...Object.keys(场景表).map(scene=>({scene})),...五维.map(attribute=>({scene:'属性判定',attribute})),...技艺表.map(skill=>({scene:'技艺判定',skill}))];
  for(const q of queries){
    const a=p(),d=规则(q).对抗?p():目标();
    const r=判定(q,a,d);
    assert.equal(r.结果,'成功',q.scene);
    assert.deepEqual(判定(q,a,d),r);
    assert.deepEqual(a,p());
    assert.equal(!!r.成长,!!规则(q).技艺);
  }
});
test('固定场景禁止改判据，拒绝非法场景、难度和对手',()=>{
  for(const q of [{...隐,skill:'神识'},{...阵,attribute:'根骨'},{scene:'技艺判定'},{scene:'属性判定',attribute:'神识'},{scene:'未知'}])
    assert.throws(()=>规则(q));
  assert.throws(()=>判定(阵,p(),p()));
  assert.throws(()=>判定(阵,p(),目标('普通')));
  assert.throws(()=>判定(隐,p(),{...p(),难度:'困难'}));
});
test('属性以七三加权，小境界纳入计算',()=>{
  const a=p();a.属性.气感=15;a.属性.机敏=8;a.修炼进度.小境界='后期';
  const r=判定({scene:'追踪'},a,p());
  assert.equal(r.主动方.修正,.58);assert.equal(r.差值,2.58);
});
test('三源各取最强增减，不计未激活、过期、其他场景或第四来源',()=>{
  const a=p(),x=分值=>({场景:'隐匿',分值});
  a.辅助={功法:[x(2),x(3),x(-1),x(-2),{...x(9),生效:false}],装备:[x(1),x(2)],状态:[{...x(6),剩余秒数:0},{...x(8),场景:'察觉'},x(1)],灵兽:[x(99)]};
  assert.deepEqual(判定(隐,a,p()).主动方.辅助,{功法:1,装备:2,状态:1});
});
test('±5 为大成败，纯属性无收益，凡人可胜修士，高两境不自动胜',()=>{
  assert.equal(判定(隐,p('金丹'),p()).结果,'大成功');
  assert.equal(判定(隐,p('炼气'),p()).结果,'大失败');
  const a=p('凡人');a.属性.机敏=36;
  assert.equal(判定(隐,a,p('炼气')).结果,'成功');
  assert.equal(判定(隐,a,p('炼气')).成长,null);
  const d=p('凡人');d.辅助={状态:[{场景:'察觉',分值:11}]};
  assert.equal(判定(隐,p(),d).结果,'失败');
});
test('静态挑战按难度折算，失败无收益，越过原上限后继续递减成长',()=>{
  for(const [n,实得] of [[1995,12],[2000,12],[3100,11]]){
    const g=判定(阵,p('筑基',{阵法:n}),目标('困难')).成长;
    assert.equal(g.理论,15);
    assert.equal(g.实得,实得);
    assert.equal(g.新值,n+实得);
    assert.ok(Math.abs(g.余量+实得-15/(1+n/10000))<1e-10);
  }
  assert.equal(判定(阵,p(),目标('困难')).成长,null);
  assert.equal(判定(阵,p('金丹'),目标()).成长.实得,20);
  assert.equal(判定(阵,p('凡人'),目标('简单','凡人')).成长.余量,.05);
});
test('动态胜者用对手层级计算递减，按较低境界计算收益，纯属性防守无成长',()=>{
  const r=判定(幻,p(),p('金丹'));
  assert.equal(r.胜者,'防守方');
  assert.equal(r.成长.技艺,'神识');assert.equal(r.成长.实得,20);assert.equal(r.成长.来源基数,10000);
  assert.equal(判定(幻,p(),p()).成长.技艺,'幻术');
  assert.equal(判定({scene:'灵识探查'},p(),p('金丹')).成长,null);
});
