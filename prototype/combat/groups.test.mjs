import { test } from 'node:test';
import assert from 'node:assert/strict';
import example from './example.json' with { type: 'json' };
import { 有效攻击次数, 覆盖数量 } from './rules.mjs';
import { resolveRound } from './round.mjs';

// 展开同一模板，固定攻骰为 1，确保目标始终在场，便于比较扣费和次数。
function prepare(count) {
  const s = structuredClone(example.战况);
  const orders = {};
  for (let i = 0; i < count; i++) {
    const name = '弟子' + i;
    s.人物[name] = structuredClone(s.人物.秦烈);
    s.参战[name] = { ...structuredClone(s.参战.秦烈), 集群: '剑队' };
    orders[name] = { 主要: { ...example.指令.秦烈.主要, 类型: '攻击' } };
  }
  const run = () => resolveRound(s, orders, { 骰序: Array(4 * count + 4).fill(1) });
  return { s, orders, run };
}

test('一百人集火只有十次出手，拆队、混用近身和御物次数不变', () => {
  const { s, orders, run } = prepare(100);
  assert.deepEqual([0, 1, 3, 10, 100, 1000].map(有效攻击次数), [0, 1, 2, 4, 10, 32]);
  const first = run();
  for (const [i, name] of Object.keys(orders).entries()) {
    s.参战[name].集群 = '小队' + (i % 4);
    if (i % 2) Object.assign(orders[name].主要, { 方式: '御物', 功法: 'art_008' });
  }
  const r = run();
  assert.deepEqual(r.集火, first.集火);
  assert.equal(r.集火[0].出手数, 10);
  assert.equal(r.战报.filter(e => e.事件 === '命中').length, 10);
  assert.equal(Object.keys(orders).reduce((v, n) => v + r.轮前[n].灵气 - r.轮后[n].灵气, 0), 20);
});

test('25 名弟子无论攻击、干扰、俘获或混用都共用五次主要出手，未出手不燃血', () => {
  for (const types of [['攻击'], ['干扰'], ['俘获'], ['攻击', '干扰', '俘获']]) {
    const { s, orders } = prepare(25);
    for (const [i, order] of Object.values(orders).entries()) {
      order.主要 = { 类型: types[i % types.length], 目标: '沈砚', 方式: '近身', 燃血: true };
    }
    // 每次实际出手都失败，第六次投骰就会抛错。
    const r = resolveRound(s, orders, { 骰序: [...Array(5).fill([1, 20]).flat(), 0] });
    assert.deepEqual(r.集火.map(x => [x.参与数, x.出手数]), [[25, 5]]);
    assert.equal(r.战报.filter(e => ['命中', '干扰', '俘获'].includes(e.事件)).length, 5);
    assert.equal(Object.keys(orders).filter(n => r.轮后[n].寿命 < r.轮前[n].寿命).length, 5);
  }
});

test('保护转移后的干扰、俘获和攻击共用实际承受者的集火次数，符箓仍单计', () => {
  const { orders, run } = prepare(9);
  for (const [i, order] of Object.values(orders).entries()) {
    order.主要 = { 类型: ['干扰', '俘获', '攻击'][i % 3], 目标: i % 2 ? '顾青' : '沈砚', 方式: '近身' };
    order.额外 = example.指令.秦烈.额外;
  }
  orders.顾青 = { 主要: { 类型: '保护', 目标: '沈砚' } };
  const r = run();
  assert.deepEqual(r.集火.map(x => [x.阶段, x.目标, x.参与数, x.出手数]),
    [['主要', '顾青', 9, 3], ['额外', '顾青', 9, 3]]);
});

test('分散攻击分别计算，保护转移后合并，独立角色照常行动', () => {
  const { orders, run } = prepare(8);
  for (let i = 0; i < 4; i++) orders['弟子' + i].主要.目标 = '顾青';
  assert.deepEqual(run().集火.map(x => x.出手数), [2, 2]);
  orders.顾青 = { 主要: { 类型: '保护', 目标: '沈砚' } };
  orders.秦烈 = { 主要: example.指令.秦烈.主要 };
  const r = run();
  assert.deepEqual(r.集火.map(x => [x.目标, x.参与数, x.出手数]), [['顾青', 8, 3]]);
  assert.equal(r.战报.filter(e => e.事件 === '命中').length, 4);
  assert.equal(r.战报.filter(e => e.事件 === '保护').length, 2);
});

test('灵气不足的成员可用普攻参与集火，付不起的符箓不占额外出手次数', () => {
  const { s, orders, run } = prepare(5);
  s.人物.弟子0.资源池.灵气损失 = 14;
  for (const o of Object.values(orders)) o.额外 = example.指令.秦烈.额外;
  const r = run();
  assert.deepEqual(r.集火.map(x => [x.阶段, x.参与数, x.出手数]), [['主要', 5, 3], ['额外', 4, 2]]);
  const first = r.战报.filter(e => e.行动者 === '弟子0');
  assert.equal(first.find(e => e.事件 === '命中').方式, '近身');
  assert.equal(first.find(e => e.事件 === '改令').动作.功法, undefined);
  assert.equal(first.some(e => e.事件 === '消耗'), false);
  assert.equal(r.战况.人物.弟子0.持有.物品.火星符.数量, 1);
  assert.equal(r.战况.人物.弟子1.持有.物品.火星符, undefined);
  assert.equal(r.战况.人物.弟子3.持有.物品.火星符.数量, 1);
});

test('体型影响气血与范围，遁速、灵气和围攻次数相同', () => {
  const { s, run } = prepare(9);
  const a = run();
  s.人物.沈砚.体型 = '巨型';
  const b = run();
  assert.equal(a.轮前.沈砚.气血上限, 16);
  assert.equal(b.轮前.沈砚.气血上限, 20);
  assert.equal(b.轮前.沈砚.灵气上限, a.轮前.沈砚.灵气上限);
  assert.equal(b.轮前.沈砚.遁速, a.轮前.沈砚.遁速);
  assert.deepEqual(b.集火, a.集火);
  assert.equal(覆盖数量(0, 1000, '微型'), 1);
  assert.equal(覆盖数量(10, 1000, '微型'), 1000);
  assert.equal(覆盖数量(10, 1000), 10);
  assert.equal(覆盖数量(10, 1000, '巨型'), 1);
});
