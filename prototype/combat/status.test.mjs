import { test } from 'node:test';
import assert from 'node:assert/strict';
import { 修正 } from './rules.mjs';
import { 控制抵抗率, 强控上限, 合入状态, 每次消耗 } from './status.mjs';
import example from './example.json' with { type: 'json' };
import { resolveRound } from './round.mjs';

function sample(大境界 = '炼气') {
  const s = structuredClone(example.战况);
  const p = s.人物.沈砚;
  p.持有.功法.push('art_005');
  p.属性.机敏 = 100;
  p.修炼进度 = { 大境界, 小境界: '后期' };
  s.状态库.眩晕 = { 类别: '战斗状态', 层数: 8, 效果: {} };
  s.功法库.art_005.特殊效果 = [{ 触发: '命中后', 施加状态: '眩晕' }];
  return s;
}
const cast = { 主要: { 类型: '攻击', 方式: '幻术', 功法: 'art_005', 目标: '秦烈' } };
const strike = { 主要: { 类型: '攻击', 方式: '近身', 目标: '顾青', 装备: null } };
const play = (s, orders = { 沈砚: cast, 秦烈: strike }, options = {}) =>
  resolveRound(s, orders, { 骰序: [20, 2, 1, 20], ...options });

const reload = x => JSON.parse(JSON.stringify(x));
const count = r => r.战况.参战.秦烈.连续受控 ?? 0;
const target = r => r.战况.人物.秦烈.资源池.战斗状态;
const event = (r, name) => r.战报.find(e => e.事件 === name);

test('强化与弱化每次强度固定，按行动耗层，效果同向取强', () => {
  const s = sample();
  const boost = { 名称: '战意', 来源: '甲', 类型: '强化', 效果: { 伤害: '+20%', 动作消耗: '-10%' }, 层数: 3 };
  const less = { ...boost, 类型: '弱化', 名称: '虚弱', 效果: { 伤害: '-5%' }, 层数: 2 };
  const list = s.人物.秦烈.资源池.战斗状态;
  list.push(boost, less, { ...boost, 来源: '乙', 效果: { 伤害: '+10%' } });
  assert.equal(修正(100, '伤害', list), 115);
  assert.equal(修正(10, '动作消耗', list), 9);
  const a = play(s, {});
  assert.deepEqual(target(a).map(x => x.层数), [2, 1, 2]);
  const b = play(a.战况, {});
  assert.equal(修正(100, '伤害', target(b)), 120);
  assert.deepEqual(target(play(b.战况, {})), []);
});

test('同源重复强化取剩余次数较大值，后手施加保留完整次数', () => {
  const s = sample();
  s.人物.沈砚.资源池.战斗状态.push({ 名称: '致残', 来源: '测试', 效果: {}, 层数: 2 });
  s.状态库.虚弱 = { 类别: '战斗状态', 类型: '弱化', 层数: 2, 效果: { 伤害: '-10%' } };
  s.功法库.art_005.特殊效果[0].施加状态 = '虚弱';
  const a = play(s, { 沈砚: cast });
  assert.deepEqual(target(a).map(x => x.层数), [2]);
  const b = play(a.战况, { 沈砚: cast });
  assert.deepEqual(target(b).map(x => x.层数), [2]);
  assert.deepEqual(target(play(b.战况, {})).map(x => x.层数), [1]);
});

test('强控按大境界限制连续次数，增加层数、负抗、反复读档均不能越过上限', () => {
  assert.equal(强控上限(1.4, 2), 1);
  for (const [realm, n] of [['炼气', 1], ['筑基', 2], ['金丹', 3], ['元婴', 3]]) {
    let s = sample(realm);
    s.人物.秦烈.体质 = { 效果: { 控制抵抗: '-100%' } };
    s.人物.沈砚.体质 = { 效果: { 待施加层数: '+99' } };
    for (let i = 1; i <= n; i++) {
      const r = play(reload(s));
      assert.equal(count(r), i);
      assert.equal(target(r)[0]?.层数 ?? 0, n - i);
      s = r.战况;
    }
    const free = play(reload(s));
    assert.equal(event(free, '控制抵抗').原因, '连续强控达到上限');
    assert.equal(count(free), 0);
    assert.ok(free.战报.some(e => e.行动者 === '秦烈' && e.事件 === '命中'));
  }
});

test('眩晕、冻结、失能共享保护，换施加者、跳过与无效指令都不能解除', () => {
  const s = sample();
  s.人物.顾青.持有.功法.push('art_005');
  s.人物.顾青.属性.机敏 = 100;
  const a = play(s);
  const t = a.战况;
  t.功法库.art_005.特殊效果[0].施加状态 = '冻结';
  t.状态库.冻结 = { 类别: '战斗状态', 层数: 1 };
  const b = play(t, { 顾青: cast });
  assert.equal(event(b, '控制抵抗').名称, '冻结');
  assert.equal(count(b), 1);
  const c = play(b.战况, { 秦烈: { 主要: { 类型: '未知' } }, 沈砚: { 主要: { 类型: '干扰', 目标: '秦烈' } } });
  assert.equal(event(c, '控制抵抗').名称, '失能');
  assert.equal(count(c), 1);
  const d = play(c.战况, { 秦烈: strike }, { 骰序: [1, 20] });
  assert.equal(count(d), 0);
  assert.equal(count(play(d.战况)), 1);
});

test('后手抵抗骰跨轮共用，压制期间每次受限后重新抵抗', () => {
  const s = sample();
  s.人物.沈砚.资源池.战斗状态.push({ 名称: '致残', 来源: '测试', 层数: 2, 效果: {} });
  s.人物.秦烈.体质 = { 效果: { 控制抵抗: '+10%' } };
  const a = play(s, { 沈砚: cast }, { 种子: 1 });
  assert.equal(a.战况.参战.秦烈.抵抗骰, 24);
  const b = play(reload(a.战况), {}, { 种子: 2000 });
  assert.equal(count(b), 1);
  assert.equal(b.战况.参战.秦烈.抵抗骰, undefined);
  const c = play(sample('金丹'));
  const d = play(c.战况, { 秦烈: strike }, { 种子: 1 });
  assert.equal(event(d, '控制抵抗').名称, '眩晕');
  assert.equal(count(d), 0);
  assert.deepEqual(target(d), []);
});

test('控制抵抗取同向最强，霸体及满抗免控，普通弱化照常施加', () => {
  const rates = ['+20%', '+10%', '-5%'].map(控制抵抗 => ({ 效果: { 控制抵抗 } }));
  assert.equal(控制抵抗率(rates, 2), 65);
  for (const name of ['霸体', '凝神']) {
    const s = sample();
    s.人物.秦烈.资源池.战斗状态.push({ 名称: name, 层数: 1, 来源: '自身', 效果: name === '霸体' ? {} : { 控制抵抗: '+100%' } });
    assert.ok(event(play(s), '控制抵抗'));
    s.状态库.虚弱 = { 类别: '战斗状态', 层数: 2, 类型: '弱化', 效果: { 伤害: '-20%' } };
    s.功法库.art_005.特殊效果[0].施加状态 = '虚弱';
    assert.equal(target(play(s))[0].名称, '虚弱');
  }
});

test('软控每次最多两层，能自主完成合法动作便重置连续受控', () => {
  const s = sample();
  s.状态库.沉默 = { 类别: '战斗状态', 层数: 100 };
  s.参战.秦烈.连续受控 = 1;
  s.人物.秦烈.体质 = { 效果: { 控制抵抗: '-100%' } };
  s.功法库.art_005.特殊效果[0].施加状态 = '沉默';
  const a = play(s);
  assert.equal(count(a), 0);
  assert.deepEqual(target(a).map(x => x.层数), [1]);
  assert.deepEqual(target(play(a.战况, {})), []);
});

test('封灵时付费招式改为挣脱，成功也计一次受控，零消耗招式可自由施展', () => {
  const s = sample();
  s.人物.沈砚.资源池.战斗状态.push({ 名称: '封灵', 来源: '秦烈', 层数: 2, 效果: {} });
  const a = play(s, { 沈砚: cast });
  assert.equal(event(a, '挣脱').成功, true);
  assert.equal(a.战况.参战.沈砚.连续受控, 1);
  assert.equal(a.战况.人物.沈砚.资源池.灵气损失, 0);
  s.人物.沈砚.体质 = { 效果: { 动作消耗: '-100%' } };
  const b = play(s, { 沈砚: cast });
  assert.equal(event(b, '挣脱'), undefined);
  assert.equal(count(b), 1);
});

test('嘲讽改写主要攻击和额外符箓，两次改令只记一次受控', () => {
  const s = sample();
  s.人物.秦烈.资源池.战斗状态.push({ 名称: '嘲讽', 来源: '顾青', 层数: 2, 效果: {} });
  const r = play(s, { 秦烈: example.指令.秦烈 }, { 骰序: [3, 18, 3, 18] });
  assert.deepEqual(r.战报.filter(e => e.原因 === '嘲讽').map(e => e.动作.目标), ['顾青', '顾青']);
  assert.equal(count(r), 1);
  assert.equal(target(r)[0].层数, 1);
});

test('按量叠加跨来源合并，先结算后四舍五入衰减，蓄力、印记和拘禁另行消耗', () => {
  const list = [];
  for (const 来源 of ['甲', '乙']) 合入状态(list, { 来源, 名称: '中毒', 层数: 8 }, new Set());
  assert.deepEqual(list.map(x => x.层数), [16]);
  assert.equal(每次消耗(list[0]), 2);
  assert.equal(每次消耗({ 名称: '中毒', 层数: 1 }), 1);
  for (const 名称 of ['印记', '蓄力', '被拘禁']) assert.equal(每次消耗({ 名称, 层数: 1 }), 0);
});

test('状态仅以类别和层数计时，常规状态按轮扣层', () => {
  const s = sample();
  s.状态库.回春 = { 类别: '常规状态', 层数: 3, 效果: { 每秒气血: '+2' } };
  s.状态库.眩晕 = { 类别: '战斗状态', 层数: 4, 效果: {} };
  s.人物.秦烈.资源池.常规状态.push({ 名称: '回春', 层数: 3, 效果: {}, 来源: '测试' });
  const r = play(s, {});
  assert.equal(r.战况.状态库.回春.类别, '常规状态');
  assert.equal(r.战况.状态库.眩晕.类别, '战斗状态');
  assert.equal(r.战况.人物.秦烈.资源池.常规状态[0].层数, 2);
  assert.doesNotMatch(JSON.stringify(r.战况), /剩余时间|剩余轮数/);
});
