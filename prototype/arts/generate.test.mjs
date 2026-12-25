import { test } from 'node:test';
import assert from 'node:assert/strict';
import { 功法工具定义, 生成功法, 登记功法, 功法回执 } from './generate.mjs';
import { 大境界, 品质系数 } from '../balance/prices.mjs';
import { 功法类型, 功法定价, 校验功法 } from '../combat/arts.mjs';
import { resolveRound } from '../combat/round.mjs';
import example from '../combat/example.json' with { type: 'json' };

const fixed = (input, r = 0) => 生成功法({ L: 1, Q: 0, ...input }, { 随机: () => r });
const build = (input, r) => {
  const state = structuredClone(example.战况);
  const result = fixed(input, r);
  state.人物.秦烈.持有.功法.push(登记功法(state.功法库, 'test', result));
  return state;
};
const strike = { 类型: '攻击', 方式: '近身', 装备: '斩岩剑', 功法: 'test', 目标: '顾青' };
const cast = { 类型: '辅助', 目标: '陆衡', 功法: 'test' };
const run = (s, 主要 = strike, others = {}) =>
  resolveRound(s, { 秦烈: { 主要 }, ...others }, { 骰序: [17, 6, 2, 4, 15, 5], 种子: 17 });
const event = (r, key) => r.战报.find(x => x.事件 === key);

test('同预算的灵根增伤比普通增伤强，未指定条件时普通功法和限定功法都能生成', () => {
  const make = (关键词,r) => fixed({类型:'近身',五行:'火',关键词},r);
  const a=make(['增伤']), b=make(['增伤','火灵根']);
  assert.equal(a.预算.特效,b.预算.特效);
  assert.ok(parseFloat(a.功法.特殊效果[0].数值)<parseFloat(b.功法.特殊效果[0].数值));
  const samples=Array.from({length:200},(_,i)=>make(undefined,i/200).功法.特殊效果[0]);
  assert.ok(samples.some(x=>x.修正==='伤害' && !x.条件));
  assert.ok(samples.some(x=>x.修正==='伤害' && x.条件?.灵根==='火'));
});

test('条件增伤只看使用者实际灵根，目标灵根与招式五行不代替使用者', () => {
  const input = { 类型:'近身', 五行:'火', Q:4, 关键词:['火灵根','增伤'] };
  assert.deepEqual(fixed(input).未匹配, []);
  const fire = { 品阶:'双灵根', 五行:['木','火'] };
  const water = { 品阶:'单灵根', 五行:['水'] };
  function 比试(主动, 被动, 条件 = true) {
    const s = build(input);
    s.人物.秦烈.灵根 = 主动;
    s.人物.顾青.灵根 = 被动;
    if (!条件) s.功法库.test.特殊效果 = [];
    return run(s);
  }
  const hit = 比试(fire, water), miss = 比试(water, fire);
  assert.equal(event(hit,'触发').来源,'test');
  assert.equal(event(miss,'触发'),undefined);
  assert.ok(event(hit,'伤害').总伤 > event(miss,'伤害').总伤);
  assert.equal(event(miss,'伤害').总伤,event(比试(fire,water,false),'伤害').总伤);
  assert.equal(event(比试(undefined,fire),'伤害').总伤,event(miss,'伤害').总伤);
});

test('运转联动、主动吸血都能附灵根条件，混沌条件也按实际五行检查', () => {
  for (const [类型,词] of [['心法','格挡蓄力'],['咒法','吸血']]) {
    const r = fixed({类型,关键词:['混沌灵根',词],Q:3});
    assert.deepEqual(r.功法.特殊效果[0].条件,{灵根:'混沌'});
    assert.match(r.词条[0].描述,/使用者拥有混沌灵根/);
    assert.deepEqual(r.未匹配,[]);
  }
  assert.throws(()=>fixed({类型:'幻术',关键词:['火灵根']}),/灵根/);
});

test('工具仅需 L、Q，强度与配比由程序决定，回执和登记分离', () => {
  assert.deepEqual(功法工具定义.function.parameters.required, ['L','Q']);
  for (const key of ['倍率','消耗','分配','特殊效果','额外百分比'])
    assert.throws(() => fixed({[key]: 2}), /不接受/);
  assert.throws(() => fixed({关键词:['吸血1000%']}), /文字/);
  const r = fixed({类型:'近身', 关键词:['增伤'], 名称:'试剑', 描述:'一剑直刺。'});
  const lib = {};
  登记功法(lib, 'a', r);
  assert.deepEqual(lib.a, r.功法);
  assert.equal(功法回执(r).预算, undefined);
  assert.throws(() => 登记功法(lib, 'a', r), /已存在/);
  assert.throws(() => fixed({适配对象:'甲'}), /找不到/);
  assert.equal(fixed({关键词:['治疗']}).功法.类型, '辅助');
});

test('品质共用装备Q，均衡和简朴都保留特效，燃寿与免耗按总池计价', () => {
  for (const [Q, q] of Object.values(品质系数).entries()) {
    const common = { L:2, Q, 类型:'近身' };
    const normal = fixed(common);
    const simple = fixed({...common, 关键词:['简朴']});
    assert.equal(normal.预算.总额, 100*q);
    assert.equal(normal.预算.特效, 50*q);
    assert.equal(simple.预算.特效, 25*q);
    assert.ok(simple.功法.基础数值.伤害 > normal.功法.基础数值.伤害);
    for (const [key,k] of [['燃寿',2],['无消耗',0.7],['消耗气血',1],['消耗灵气',1]]) {
      const result = fixed({...common, 关键词:[key]});
      assert.equal(result.预算.总额, 100*q*k);
      assert.equal(result.预算.基础数值, 50*q*k);
    }
  }
  for (const 类型 of ['辅助','幻术']) {
    assert.equal(fixed({类型}).预算.基础数值, 0);
    assert.throws(() => fixed({类型, 关键词:['简朴']}), /不兼容/);
  }
});

test('同境界前期、零根骨零气感的满状态角色能打出两档高消耗，气血保留至少一点', () => {
  for (let L=1; L<=8; L++) for (const 资源 of ['气血','灵气']) for (const [r,n] of [[0,1.5],[0.7,2]]) {
    const req = {L, 类型:'近身', 关键词:['高消耗','消耗'+资源,'增伤']};
    const s = build(req,r);
    s.人物.秦烈.修炼进度.大境界 = 大境界[L];
    Object.assign(s.人物.秦烈.属性, {根骨:0, 气感:0});
    const result = run(s);
    const cost = Math.ceil(10**L/5*n**2);
    assert.equal(event(result,'消耗').消耗[资源], cost);
    assert.equal(result.轮前.秦烈[资源], 10**L);
    assert.equal(result.轮后.秦烈[资源], 10**L-cost);
    assert.ok(result.轮后.秦烈.气血 >= 1);
    assert.equal(event(result,'改令'), undefined);
    assert.equal(fixed(req,r).预算.总额, n*10**L);
  }
  for (const key of ['燃寿','无消耗']) assert.throws(() => fixed({关键词:['高消耗',key]}), /高消耗/);
  assert.throws(() => fixed({L:0, 关键词:['高消耗']}), /高消耗/);
  assert.throws(() => fixed({关键词:['消耗气血','消耗灵气']}), /一种消耗/);
});

test('十类功法覆盖各品质，负面只返还特效额度并补一个正面位置', () => {
  let seed = 48;
  const env = { 随机: () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/2**32 };
  for (const 类型 of 功法类型) for (let Q=0;Q<5;Q++) for(const L of [0,1,5,8]) {
    const r = 生成功法({类型,L,Q,关键词:['负面']},env);
    const b = r.预算;
    assert.ok(b.返还 > 0 && b.返还 <= b.特效/4);
    assert.ok(b.特效已用 <= b.特效+b.返还+1e-8);
    assert.equal(r.功法.特殊效果.length, Q>=3 ? 3 : 2);
    assert.equal(r.词条.length, Q>=3 ? 4 : 3);
    assert.equal(校验功法(r.功法,{}),r.功法);
  }
});

test('心法、身法、护体运转免费，负面只在运转中生效', () => {
  for (const 类型 of ['心法','身法','护体']) {
    assert.deepEqual(功法定价(类型,'金丹'),{倍率:1});
    assert.throws(() => fixed({类型,关键词:['高消耗']}), /不兼容/);
    const s = build({类型,Q:4,关键词:['降低命中','闪避']});
    const a = {...strike, 功法:undefined};
    const normal = run(s,a);
    s.人物.秦烈.运转功法[类型] = 'test';
    const active = run(s,a);
    assert.equal(event(active,'消耗'),undefined);
    assert.equal(event(normal,'命中').攻加值 - event(active,'命中').攻加值,s.功法库.test.代价.数值);
  }
});

test('治疗能选自己或友军，受禁疗和资源限制，敌方目标不扣费', () => {
  const s = build({类型:'辅助',关键词:['恢复气血']});
  s.人物.陆衡.资源池.气血损失 = 7;
  s.人物.秦烈.资源池.气血损失 = 5;
  const r = run(s,cast);
  assert.equal(r.轮后.陆衡.气血,r.轮前.陆衡.气血+3);
  assert.equal(r.轮后.秦烈.灵气,r.轮前.秦烈.灵气-2);
  assert.equal(event(r,'命中'),undefined);
  assert.equal(event(run(s, {...cast,目标:undefined}),'恢复').目标,'秦烈');
  assert.equal(event(run(s, {...cast,目标:'顾青'}),'消耗'),undefined);
  s.人物.陆衡.资源池.战斗状态.push({名称:'禁疗',层数:1,效果:{}});
  assert.equal(event(run(s,cast),'恢复').实回,0);
  s.人物.秦烈.资源池.灵气损失 = 14;
  assert.equal(event(run(s,cast),'恢复'),undefined);
});

test('护盾取高值，解控后队友可行动，主动负面在施术人身上生效', () => {
  const shield = build({类型:'辅助',关键词:['护盾','易伤']});
  shield.人物.陆衡.资源池.战斗状态.push({名称:'护盾', 层数:50, 效果:{}});
  const r = run(shield,cast);
  assert.equal(event(r,'护盾').剩余,50);
  assert.ok(r.轮后.秦烈.状态.includes('反噬易伤'));
  assert.ok(!r.轮后.陆衡.状态.includes('反噬易伤'));
  const release = build({类型:'辅助',关键词:['解控']});
  release.人物.陆衡.资源池.战斗状态.push({名称:'眩晕', 层数:1, 效果:{}});
  const next = run(release,cast,{陆衡:{主要:{类型:'干扰',目标:'顾青'}}});
  assert.equal(event(next,'驱散').名称,'眩晕');
  assert.equal(event(next,'干扰').行动者,'陆衡');
});

test('生成的命中状态按层数结算，幻术不产生直接伤害', () => {
  const s = build({类型:'幻术',关键词:['灼烧'], Q:4, L:1});
  const r = run(s,{...strike, 方式:'幻术', 装备:undefined}, {});
  assert.equal(event(r,'命中').方式, '幻术');
  assert.equal(event(r,'状态').名称, '灼烧');
  assert.equal(event(r,'伤害'),undefined);
  assert.equal(event(r,'状态').层数,s.功法库.test.特殊效果[0].层数);
});
