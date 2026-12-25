import test from 'node:test';
import assert from 'node:assert/strict';
import { 创建装备效果工具 } from './generate.mjs';
import { 负面表 } from './drawbacks.mjs';
import { 分配, 预算, 生成代价, 词条容量 } from '../balance/prices.mjs';
import { 试招场景 } from '../balance/lineups.mjs';
import { 物品定义 } from '../combat/items.mjs';
import { 修正, 动作费用, 读数 } from '../combat/rules.mjs';
import { resolveRound } from '../combat/round.mjs';

const tools = (extra = {}) => 创建装备效果工具({ 类型: '武器', 品质: '天', 境界: '炼气', 随机: () => 0.5, ...extra });
const gen = (关键词, extra) => tools(extra).生成装备效果({ 关键词 });
const item = r => ({ 名称: '测试', 描述: '', 大境界: '炼气', 品质: '天', 类型: '武器', ...r.装备 });

test('负面额外开放一正一负，五个品质都能补满，普通精确生成不补位', () => {
  for (const 品质 of ['凡', '黄', '玄', '地', '天']) {
    const base = ['地', '天'].includes(品质) ? 2 : 1;
    for (const 类型 of ['武器', '饰品', '上装']) {
      const r = gen(['负面'], { 品质, 类型 });
      assert.equal(r.词条.length, base + 2);
      assert.equal(r.词条.filter(t => t.类别 === '负面').length, 1);
      assert.ok(r.预算.返还 > 0 && r.预算.返还 <= r.预算.基础 / 4);
      assert.ok(r.预算.已用 <= r.预算.总额);
      物品定义({ x: { ...item(r), 类型, 品质 } }, 'x');
    }
    assert.equal(gen(['吸血'], { 品质 }).词条.length, 1);
    assert.equal(gen(['吸血', '负面'], { 品质 }).词条.length, base + 2);
    assert.equal(tools({ 品质, 随机: () => 0.95 }).生成装备效果({}).词条.length, base + 2);
    assert.equal(gen(['吸血'], { 品质, 随机: () => 0.95 }).装备.代价, undefined);
  }
});

test('八项代价可点名、可查询、写入物品库，DS 无权指定代价值或返还额', () => {
  for (const x of 负面表) {
    const r = gen(['负面', x.名称, '灵穿']);
    assert.equal(r.装备.代价.参数, x.参数);
    assert.ok(r.装备.代价.数值 > 0);
    const text = r.词条.find(t => t.类别 === '负面').描述;
    assert.ok(text.includes(String(r.装备.代价.数值)));
    assert.match(text, x.使用时 ? /每次用此武器.*落空也会消耗。$/ : /^佩戴期间，.*。$/);
    assert.equal(tools().查询效果({ 关键词: x.名称 })[0].类别, '负面');
    物品定义({ x: item(r) }, 'x');
  }
  assert.throws(() => gen(['耗血', '耗灵']), /一项/);
  assert.throws(() => gen(['增伤', '降伤']), /冲突/);
  assert.throws(() => gen(['负面', '耗血'], { 类型: '饰品' }), /武器/);
  assert.throws(() => gen(['格挡判定', '格挡蓄力', '格挡回血', '耗灵']), /用途/);
  assert.throws(() => gen(['耗血', '吸血'], { 境界: '凡人', 品质: '凡' }), /预算不足/);
  assert.throws(() => gen(['负面', '耗血3']), /未识别/);
  for (const key of ['代价', '负面', '代价值', '返还', '额外百分比'])
    assert.throws(() => tools().生成装备效果({ 关键词: ['负面'], [key]: 1 }), /不接受/);
});

test('报价按落地的实际强度返还，超出可用预算或词条上限仍拒绝', () => {
  const b = 预算({ 品质: '天', 境界: '炼气' });
  const cost = 生成代价(b, 'P07', 100);
  assert.deepEqual(词条容量(b, true), { 正面: 3, 负面: 1, 合计: 4 });
  assert.equal(cost.代价值, 20);
  assert.equal(cost.返还, 7.5);
  const rows = ['P01', 'P19', 'P08'].map(编号 => ({ 编号, 投入: 12.5 }));
  const bill = 分配(b, [...rows, cost]);
  assert.equal(bill.可用预算, 37.5);
  assert.throws(() => 分配(b, rows), /数量/);
  assert.throws(() => 分配(b, [...rows, cost, { 编号: 'P17', 投入: 0 }]), /数量/);
  assert.throws(() => 分配(b, [...rows, { ...cost, 代价值: 10 }]), /超出/);
  assert.throws(() => 分配(b, [rows[0], cost, cost]), /一项/);
  assert.equal(生成代价(b, 'P08', 9.5).返还, 4.5);
});

function 出招(装备, 损失 = 0, 副手 = false) {
  const { 战况, 指令 } = 试招场景({ 武器: 装备 }, {});
  const p = 战况.人物.试招者;
  p.资源池.气血损失 = 损失;
  if (副手) {
    p.持有.装备.副剑 = p.持有.装备.剑;
    const { 类型, 完整度, 攻击动作, 五行精华 } = p.持有.装备.剑;
    p.持有.装备.剑 = { 类型, 完整度, 攻击动作, 五行精华 };
    战况.参战.试招者.装备栏.武器二 = '副剑';
  }
  const plan = 指令(战况);
  plan.对手 = { 主要: { 类型: '跳过' } };
  return resolveRound(战况, plan, { 骰序: [1, 5] });
}

test('低血增伤与武器代价共存，未命中仍付费，未出招的副武器不收费', () => {
  const make = key => gen(['低血', '增伤', '灵穿', '吸血', key]).装备;
  const blood = make('耗血');
  assert.equal(blood.代价.数值, 2);
  assert.deepEqual(blood.触发效果[0].条件, { 自身气血低于: 30 });
  const low = 出招(blood, 14);
  assert.equal(low.轮后.试招者.气血, 4);
  assert.ok(low.战报.some(e => e.时机 === '出招时'));
  assert.equal(出招(blood).轮后.试招者.气血, 18);
  assert.equal(出招(blood, 0, true).轮后.试招者.气血, 20);
  const mana = make('耗灵');
  assert.equal(出招(mana).轮后.试招者.灵气, 13);
  assert.equal(出招(mana, 0, true).轮后.试招者.灵气, 16);
});

test('多件装备代价独立叠加，临时状态仍同类取强，卸下后解除', () => {
  for (const [参数, 数值, expected] of [['伤害', 10, 80], ['遁速', 10, 80], ['命中', 1, 98], ['闪避', 1, 98],
    ['受伤倍率', 10, 120], ['动作消耗', 10, 120]]) {
    const { 战况: s } = 试招场景({ 武器: { 代价: { 参数, 数值 } }, 饰品: { 代价: { 参数, 数值 } } }, {});
    const read = () => 读数(s.人物.试招者, s.参战.试招者, new Map());
    const v = read();
    assert.equal(修正(100, 参数, v.修正源), expected);
    if (参数 === '动作消耗') assert.equal(动作费用(v, [{ 消耗: '灵气: 5' }]).灵气, 6);
    if (参数 === '遁速') assert.equal(修正(100, 参数, [...v.修正源,
      { 效果: { 遁速: '-8%' } }, { 效果: { 遁速: '-5%' } }]), 72);
    delete s.参战.试招者.装备栏.饰品一;
    assert.equal(修正(100, 参数, read().修正源), (expected + 100) / 2);
  }
});
