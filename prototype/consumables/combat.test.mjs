import test from 'node:test';
import assert from 'node:assert/strict';
import { 生成消耗品, 登记消耗品 } from './generate.mjs';
import { resolveRound } from '../combat/round.mjs';
import sample from '../combat/inventory.json' with {type:'json'};

const scene = () => structuredClone(sample.战况);
function add(s,关键词,params={},name='顾青',id='符') {
  const x=生成消耗品({L:1,Q:2,形式:'符箓',关键词,...params},{随机:()=>.35});
  登记消耗品(s.物品库,id,x);
  s.人物[name].持有.物品[id]=1;
  return x.物品;
}
const use=(s,目标,骰序=[15,2])=>resolveRound(s,{顾青:{额外:{类型:'使用',目标,物品:'符'}}},{骰序});
const find=(r,k)=>r.战报.find(e=>e.事件===k);
test('跨入战斗的潜伏按已过轮数发作，当轮不提前扣血，永久叙述不衰减',()=>{
  const s=scene(),p=s.人物.顾青.资源池;
  p.潜伏=[{剩余秒数:1,状态:{名称:'中毒',层数:3,来源:'秦烈',效果:{}}}];
  p.常规状态=[{名称:'叙述',显示名:'烙印',叙述:'记得来路。',层数:1,永久:true,来源:'秦烈',效果:{}}];
  const a=resolveRound(s,{}),q=a.战况.人物.顾青.资源池;
  assert.equal(q.潜伏,undefined);
  assert.deepEqual(q.常规状态.map(x=>x.层数),[1,3]);
  assert.ok(!a.轮前.顾青.状态.includes('中毒'));
  assert.equal(a.轮后.顾青.气血,a.轮前.顾青.气血);
  const b=resolveRound(a.战况,{});
  assert.equal(b.轮后.顾青.气血,a.轮后.顾青.气血-3);
  assert.equal(b.战况.人物.顾青.资源池.常规状态[0].永久,true);
});
test('战中延时毒物命中后进入潜伏，叙述蛊禁止用战斗动作绕开下毒判定',()=>{
  const s=scene();
  add(s,['中毒','迟发'],{形式:'毒物',L:2});
  const r=use(s,'秦烈'),pool=r.战况.人物.秦烈.资源池;
  assert.equal(pool.潜伏[0].剩余秒数,7199);
  assert.ok(!r.轮后.秦烈.状态.includes('中毒'));
  const t=scene();
  add(t,[],{形式:'蛊虫',叙述:'不许说出山门方位。'});
  const fail=use(t,'秦烈');
  assert.equal(fail.战况.人物.顾青.持有.物品.符,1);
  assert.match(JSON.stringify(fail.战报),/只在战外/);
});
test('战斗使用修炼丹不生效，保留库存',()=>{
  for(const 词 of ['修为丹','降谴丹','根骨洗髓丹']){
    const s=scene();
    add(s,[词],{形式:'丹药',L:2});
    const r=use(s,'顾青');
    assert.equal(r.战况.人物.顾青.持有.物品.符,1);
    assert.match(JSON.stringify(r.战报),/战外服用/);
  }
});

test('治疗符能给自己、队友和敌人恢复，不附赠攻击，库存和费用只向使用者收取',()=>{
  const s=scene();
  s.人物.同伴=structuredClone(s.人物.秦烈);
  s.参战.同伴={阵营:'青岚'};
  s.人物.同伴.资源池.气血损失=6;
  s.人物.秦烈.资源池.气血损失=6;
  const {效果}=add(s,['治疗']);
  for (const n of ['顾青','同伴','秦烈']) {
    const r=use(s,n);
    assert.equal(find(r,'伤害'),undefined);
    assert.equal(Boolean(find(r,'命中')),n==='秦烈');
    assert.equal(r.战况.人物[n].资源池.气血损失,6-效果.恢复气血);
    assert.equal(r.战况.人物.顾青.资源池.灵气损失,2);
    assert.equal(r.战况.人物.顾青.持有.物品.符,undefined);
  }
  assert.equal(s.人物.顾青.持有.物品.符,1);
});
test('爆珠可自伤，控制丹命中只施加控制，无效目标保留库存',()=>{
  const s=scene();
  add(s,['伤害'],{形式:'爆珠'});
  assert.equal(find(use(s,'顾青'),'伤害').目标,'顾青');
  assert.equal(use(s,'已离场').战况.人物.顾青.持有.物品.符,1);
  assert.equal(use(s).战况.人物.顾青.持有.物品.符,1);
  const t=scene();
  add(t,['眩晕'],{形式:'丹药',Q:4});
  const r=use(t,'秦烈');
  assert.equal(find(r,'状态').名称,'眩晕');
  assert.equal(find(r,'伤害'),undefined);
  assert.equal(find(r,'消耗'),undefined);
});
test('筑基可用尽 200 灵气发动金丹符，未命中照扣副作用，差一点不支付',()=>{
  const s=scene(), p=s.人物.顾青;
  p.修炼进度.大境界='筑基';
  p.属性.气感=10;
  add(s,['伤害','自身中毒'],{L:3,Q:0});
  const r=use(s,'秦烈',[1,8]);
  assert.equal(find(r,'命中').L,3);
  assert.equal(find(r,'命中').结果,'未命中');
  assert.equal(r.战况.人物.顾青.资源池.灵气损失,200);
  assert.equal(find(r,'物品').剩余,0);
  assert.equal(find(r,'状态').目标,'顾青');
  assert.equal(find(r,'状态').名称,'中毒');
  p.资源池.灵气损失=1;
  const b=use(s,'秦烈');
  assert.equal(b.战况.人物.顾青.持有.物品.符,1);
  assert.equal(find(b,'消耗'),undefined);
  assert.equal(find(b,'状态'),undefined);
});
test('燃寿缩地符强化下一轮逃跑，仍需追逃对骰，未逃脱后强化耗尽',()=>{
  const s=scene();
  add(s,['燃寿','逃跑'],{L:3});
  const a=use(s);
  assert.equal(a.战况.人物.顾青.寿元.寿命,117);
  assert.equal(find(a,'逃跑'),undefined);
  const b=resolveRound(a.战况,{顾青:{额外:{类型:'逃跑'}}},{骰序:[2,20]});
  assert.ok(find(b,'逃跑').逃跑分>2*a.轮后.顾青.遁速);
  assert.ok(!b.战况.参战.顾青.离场);
  assert.ok(!b.战况.人物.顾青.资源池.战斗状态.some(x=>x.效果.逃跑速度));
});
test('高阶控制跨轮仍按物品境界限制层数，未借用使用者的低境界',()=>{
  const s=scene();
  add(s,['眩晕','燃寿'],{L:3,Q:4});
  const r=use(s,'秦烈');
  const x=r.战况.人物.秦烈.资源池.战斗状态.find(x=>x.名称==='眩晕');
  assert.equal(x.物品层级,3);
  assert.equal(x.层数,2);
  const next=resolveRound(structuredClone(r.战况),{});
  assert.equal(next.战况.人物.秦烈.资源池.战斗状态.find(x=>x.名称==='眩晕').层数,1);
});
test('只有直接伤害能攻阵，不能把控制或治疗用在阵法上',()=>{
  const cast=主效=>{
    const s=scene();
    s.阵法={山门:{功法:'art_006',灵气:4}};
    add(s,[主效]);
    return resolveRound(s,{顾青:{额外:{类型:'使用',物品:'符',目标:'山门',目标类型:'阵法'}}},{骰序:[20,2]});
  };
  assert.ok(find(cast('伤害'),'攻阵'));
  for(const k of ['回血','眩晕'])assert.equal(cast(k).战况.人物.顾青.持有.物品.符,1);
});
test('护盾取较大值，解毒只减中毒，控制抵抗仍有效',()=>{
  const a=scene();
  a.人物.顾青.资源池.战斗状态.push({名称:'护盾',层数:20,效果:{}});
  add(a,['护盾']);
  assert.equal(find(use(a),'护盾').剩余,20);
  const b=scene();
  b.人物.顾青.资源池.常规状态.push({名称:'中毒',层数:3,效果:{}});
  add(b,['解毒']);
  assert.equal(find(use(b),'驱散').层数,3);
  const c=scene();
  c.人物.秦烈.资源池.战斗状态.push({名称:'霸体',层数:2,效果:{}});
  add(c,['冻结']);
  assert.ok(find(use(c,'秦烈'),'控制抵抗'));
});
