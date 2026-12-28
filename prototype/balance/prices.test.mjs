import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { 大境界, 品质系数, 价目, 预算, 分配, 兑换, 报价, 代价返还 } from './prices.mjs';
import { 同价方案, 同价快检 } from './price-check.mjs';
import { 层级, 基数 } from '../combat/rules.mjs';

const setup = (品质 = '天', 境界 = '炼气', 额外百分比 = 0) => ({ 境界, 品质, 额外百分比 });
const b = 预算(setup());
const buy = (编号, 投入) => ({ 编号, 投入 });

test('战斗与修炼参数均有对应价格，合并项与售价排除，重复编号会被发现', () => {
  const md = readFileSync(new URL('../../doc/变量/效果组件库草案.md', import.meta.url), 'utf8');
  const ids = [...md.matchAll(/^\| (P\d\d) \|/gm)].map(x => x[1]).filter(id => id !== 'P33' && id !== 'P40');
  assert.deepEqual(价目.filter(x => /^P\d\d$/.test(x.编号)).map(x => x.编号), ids);
  assert.equal(new Set(价目.map(x => x.编号)).size, 价目.length);
  assert.throws(() => 兑换(b, 'P40', 1), /未定价/);
});

test('境界基数与战斗一致，地品等于两件黄品，天品等于两件玄品', () => {
  for (const tier of 大境界) {
    const amount = q => 预算(setup(q, tier)).总额;
    assert.equal(amount('凡'), 基数(层级(tier)));
    assert.equal(amount('地'), 2 * amount('黄'));
    assert.equal(amount('天'), 2 * amount('玄'));
  }
  assert.equal(预算(setup('黄')).总额, 12.5);
  assert.equal(预算(setup('地', '筑基', 20)).总额, 300);
  assert.equal(预算(setup('天', '炼气', -50)).总额, 15);
});

test('单条全额无附加费，双条允许任意分配、闲置或留下阶梯余量', () => {
  const one = 分配(setup(), [buy('P01值', 30)]);
  assert.equal(one.正面[0].数值, 3);
  assert.equal(one.已用, 30);
  const two = 分配(setup(), [buy('P01值', 10), buy('P08', 15)]);
  assert.equal(two.已用, 19);
  assert.equal(two.剩余, 11);
  assert.equal(分配(setup(), [buy('P01值', 10), buy('P01', 20)]).正面.length, 2);
  assert.equal(分配(setup(), []).剩余, 30);
  assert.equal(分配(setup('天', '炼气', -100), []).剩余, 0);
  assert.equal(兑换(b, 'P01值', 9.99).可用, false);
  assert.equal(兑换(b, 'A07全', 24).可用, false);
  assert.equal(兑换(b, 'A07全', 30).实价, 25);
});

test('比例与递减保留两位小数，百分点、点数与倍率分别计量', () => {
  assert.equal(兑换(b, 'P01', 30).文本, '伤害 +22.5%');
  assert.equal(兑换(b, 'P19', 15).文本, '受伤倍率 -13.04%');
  assert.equal(兑换(b, 'P05', 10).文本, '灵防 +12 个百分点');
  assert.equal(兑换(b, 'P17', 10).文本, '暴击门槛 -1');
  assert.equal(兑换(b, 'P08', 9).数值, 2);
  assert.equal(兑换(b, 'P08', 8.99).数值, 1);
  assert.equal(兑换(b, 'A02吸', 10).数值, 10);
  assert.ok(兑换(b, 'P29', 1e10).数值 < 100);
  assert.throws(() => 报价(b, 'A02吸', 50), /上限/);
  assert.throws(() => 报价(b, 'P29', 100), /100%/);
});

test('状态层数按物品境界成长，引爆单层伤害与蓄力次数不重复放大', () => {
  for (const tier of 大境界.slice(1)) {
    const ctx = 预算(setup('天', tier));
    assert.equal(兑换(ctx, 'A03火', ctx.B).数值, ctx.B / 10);
    assert.equal(兑换(ctx, 'A08爆', ctx.B * 1.5).数值, 2);
    assert.equal(兑换(ctx, 'A05蓄', ctx.B).数值, 1);
    assert.equal(兑换(ctx, 'A05晕', ctx.B * 100).数值, 3);
  }
});

test('条件与数值状态共用折扣下限，词条不按概率打折', () => {
  assert.equal(报价(b, 'P01', 10, { 限制: '受限' }), 8);
  assert.equal(报价(b, 'P01', 10, { 强弱层数: 2 }), 6.5);
  assert.equal(报价(b, 'P01', 10, { 强弱层数: 2, 限制: '苛刻' }), 5);
  assert.throws(() => 兑换(b, 'A16', 10, { 概率: 30 }), /不能使用概率/);
  assert.throws(() => 兑换(b, 'A05晕', 10, { 强弱层数: 3 }), /强化/);
});

test('负面独立占位且只按原价返还，最多提高基础预算的四分之一', () => {
  const result = 分配(setup(), [{ 编号: 'P07', 代价值: 15 }, buy('P04', 35)]);
  assert.equal(result.代价.文本, '遁速 -15%');
  assert.equal(result.可用预算, 35);
  assert.equal(result.剩余, 5);
  assert.equal(代价返还(b, 'A04血', 100).返还, 7.5);
  assert.throws(() => 代价返还(b, 'A07全', 1), /负面/);
  assert.throws(() => 分配(setup(), [buy('P01', 10), { 编号: 'P01', 代价值: 10 }]), /合并/);
});

test('每个境界和品质的所有可购买词条，反查价格都能买回原值', () => {
  for (const tier of 大境界) for (const q of Object.keys(品质系数)) {
    const ctx = 预算(setup(q, tier));
    for (const row of 价目) {
      if (row.编号.startsWith('A04')) continue;
      for (const options of [{}, { 限制: '受限' }, { 限制: '苛刻' }]) {
        const buy = n => 兑换(ctx, row.编号, n, options).数值;
        const v = buy(ctx.总额);
        const price = 报价(ctx, row.编号, v, options);
        assert.equal(buy(price), v, [tier, q, row.编号].join('/'));
        assert.ok(price >= 0 && price <= ctx.总额 * (1 + 1e-12));
        assert.ok(buy(ctx.总额 / 2) <= v);
      }
    }
  }
});

test('非法档位、预算、词条数、分配和概率不能通过', () => {
  assert.throws(() => 预算(setup('灵')), /品质/);
  assert.throws(() => 预算(setup('天', '金丹', -101)), /最低/);
  assert.throws(() => 分配(setup('玄'), [buy('P01', 8), buy('P08', 7)]), /词条数量/);
  assert.throws(() => 分配(setup(), [buy('P01', 30.01)]), /超出/);
  for (const n of [-1, NaN, Infinity]) assert.throws(() => 兑换(b, 'P01', n), /非负数/);
  assert.throws(() => 兑换(b, 'P01', 10, { 概率: 0 }), /概率/);
});

test('同价快检用实际预算生成配置，覆盖三种对手且无无效指令', () => {
  assert.equal(同价方案('筑基', '天').rows.find(x => x.名称 === '偏重叠层').成品.层数, 22);
  for (const row of 同价快检('金丹', '地', { pairs: 1 })) {
    assert.ok(row.已用 <= row.总额);
    assert.equal(Object.keys(row.分组).length, 3);
    for (const group of Object.values(row.分组)) assert.equal(group.无效指令局, 0);
  }
});
