import test from 'node:test';
import assert from 'node:assert/strict';
import { 大境界 } from '../balance/prices.mjs';
import { 境界分 } from '../combat/rules.mjs';
import { 先天总点, 先天单项上限, 先天分配合规, 五维, 突破五维, 技艺读数, 参悟试算, 读完收益, 修炼倍率, 属性修正, 分解修正, 神识命中率 } from './curves.mjs';

const start = Object.freeze({ 悟性: 8, 根骨: 4, 气感: 9, 机敏: 5, 神魂: 8 });
const points = { 根骨: 2, 悟性: 2, 气感: 1 };
const pill = { 维度: '根骨', 提升值: 5 };
const ranks = 大境界.slice(1).flatMap(大 => ['前期','中期','后期'].map(小 => ({ 大境界: 大, 小境界: 小 })));

test('四档先天五维从 25 至 90 连续且互斥', () => {
  for (let sum = 25; sum <= 90; sum++)
    assert.equal(Object.values(先天总点).filter(([lo, hi]) => sum >= lo && sum <= hi).length, 1);
});

test('先天总点和单项限制分别生效，后天可越过单项上限', () => {
  for (const [k, max] of Object.entries(先天单项上限)) {
    const rest = Math.floor((先天总点[k][1] - max) / 4);
    const v = { 悟性: rest, 根骨: max, 气感: rest, 机敏: rest, 神魂: rest };
    assert.equal(先天分配合规(k, v), true);
    assert.equal(先天分配合规(k, { ...v, 根骨: max + 1, 机敏: rest - 1 }), false);
    assert.equal(先天分配合规(k, { ...v, 悟性: max, 神魂: max }), false);
    assert.equal(突破五维(v, '筑基', points).属性.根骨, max + 2);
  }
});

test('参悟直接比较分数，悟性小数不进位，读完收益逐点增长', () => {
  assert.deepEqual(参悟试算(9, 15, 15), { 悟性修正: -0.2, 研读分: 14.8, 门槛: 15, 还差: 0.2, 达标: false });
  assert.equal(参悟试算(10, 15, 15).达标, true);
  assert.equal(参悟试算(1, 2, 0).研读分, 0.2);
  assert.equal(参悟试算(0, 0, -4).达标, true);
  assert.deepEqual(读完收益(10, 10000), { 获取比例: 0.75, 所得: 7500 });
  for (let x = 1; x <= 45; x++) {
    const a = 读完收益(x - 1, 10000), b = 读完收益(x, 10000);
    assert.ok(a.所得 < b.所得 && b.所得 <= 10000);
  }
  assert.throws(() => 参悟试算(10, -1, 10), RangeError);
  assert.throws(() => 读完收益(10, -1), RangeError);
});

test('气感影响打坐，根骨影响单位进度排毒量', () => {
  assert.deepEqual(修炼倍率({ 气感: 10, 根骨: 10 }), { 打坐: 1, 排毒: 1 });
  assert.deepEqual(修炼倍率({ 气感: 11, 根骨: 11 }), { 打坐: 1.01, 排毒: 1.02 });
});

test('净修正按小数进位，倒扣与整分判定保持期望值', () => {
  for (let i = -30; i <= 30; i++) {
    const delta = i / 5;
    const { 整分, 进位概率 } = 分解修正(delta);
    assert.ok(进位概率 >= 0 && 进位概率 < 1);
    assert.ok(Math.abs(整分 + 进位概率 - delta) < 1e-12);
    if (i % 5 === 0) assert.equal(进位概率, 0);
  }
  assert.equal(属性修正(10), 0);
  assert.equal(属性修正(11), 0.2);
});

test('神魂逐点变化在对抗中生效，同等属性时命中率不变', () => {
  for (const [i, p] of [46.65, 47.5, 48.45, 49.4, 50.35, 51.3, 52.25].entries()) {
    assert.ok(Math.abs(神识命中率(i + 9, 10) * 100 - p) < 1e-9);
  }
  assert.equal(神识命中率(14, 14), 神识命中率(10, 10));
});

test('一次先洗髓后加点，参照值只约束丹药所得', () => {
  const before = { ...start, 根骨: 13 };
  const once = 突破五维(before, '筑基', points, pill);
  assert.equal(once.洗髓所得, 1);
  assert.equal(once.属性.根骨, 16);
  assert.equal(before.根骨, 13);
  const ahead = 突破五维({ ...start, 根骨: 20 }, '筑基', points, pill);
  assert.equal(ahead.洗髓所得, 0);
  assert.equal(ahead.属性.根骨, 22);
});

test('突破至大乘累计分配 35 点，弱项追赶和同投入对照', () => {
  let a = start, b = { ...start, 根骨: 16 }, c = b;
  const sum = v => 五维.reduce((s, key) => s + v[key], 0);
  const rows = [];
  for (const k of 大境界.slice(2)) {
    a = 突破五维(a, k, points, pill).属性;
    b = 突破五维(b, k, { ...points, 根骨: 1, 气感: 2 }).属性;
    c = 突破五维(c, k, points, pill).属性;
    rows.push([a.根骨,b.根骨,c.根骨]);
  }
  assert.deepEqual(rows[0], [11, 17, 18]);
  assert.deepEqual(rows[1], [18, 18, 20]);
  assert.deepEqual(rows.at(-1), [28, 23, 30]);
  assert.equal(sum(a) - sum(start), 35 + 10);
  assert.equal(sum(b) - sum(start), 35 + 12);
});

test('加点总数、单项和目标境界均校验', () => {
  for (const p of [{ 根骨: 3, 悟性: 2 }, { 根骨: 1 }, { ...points, 炼体: 0 }, { ...points, 根骨: 1.5, 气感: 1.5 }])
    assert.throws(() => 突破五维(start, '金丹', p), RangeError);
  assert.throws(() => 突破五维(start, '炼气', points), RangeError);
});

test('每本秘籍的所得单独取整，原本的小数熟练度放大后维持判定和威力', () => {
  assert.equal(读完收益(20, 10000).所得, 8333);
  assert.throws(() => 读完收益(20, 1.5), RangeError);
  assert.throws(() => 技艺读数({ 大境界: '凡人' }, 0.15), RangeError);
  for (const [大, t] of [['凡人', 0.15], ['炼气', 10], ['筑基', 100.4], ['金丹', 634]]) {
    const v = 技艺读数({ 大境界: 大 }, Math.round(t * 100));
    const B = 10 ** 大境界.indexOf(大);
    assert.equal(v.判定分, Math.round(5 * Math.log10(B + 20 * t)));
    assert.equal(v.威力加值, Math.round(B * Math.log1p(t / B)));
  }
});

test('同一熟练度从凡人到大乘后期，两个读数均不倒退', () => {
  for (const T of [0, 1, 10, 100, 400, 4000, 20000, 1e5, 5e7, 1e10, 1e14]) {
    let last = 技艺读数({ 大境界: '凡人', 小境界: '凡人' }, T);
    for (const k of ranks) {
      const v = 技艺读数(k, T);
      assert.ok(v.判定分 >= last.判定分 && v.威力加值 >= last.威力加值);
      if (T === 0) assert.equal(v.判定分, 境界分(v.L));
      last = v;
    }
  }
});

test('同等专精的判定加分跨境一致，海量阅读仍有收益', () => {
  for (const k of ranks) {
    const { B, L } = 技艺读数(k, 0);
    assert.equal(技艺读数(k, 40 * B).判定分, 境界分(L) + 5);
    const values = [100, 1000, 3000, 10000, 1e6, 1e7].map(r => 技艺读数(k, r * B));
    for (let i = 1; i < values.length; i++) {
      assert.ok(values[i].判定分 > values[i - 1].判定分);
      assert.ok(values[i].威力加值 > values[i - 1].威力加值);
    }
  }
  assert.deepEqual(技艺读数({ 大境界: '金丹' }, 3000000), { L:3, B:1000, 判定分:29, 威力加值:3434 });
  assert.throws(() => 技艺读数({ 大境界: '金丹' }, -1), RangeError);
});
