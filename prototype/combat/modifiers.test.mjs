import { test } from 'node:test';
import assert from 'node:assert/strict';
import example from './example.json' with { type: 'json' };
import { 动作费用, 修正, 伤害 } from './rules.mjs';
import { 校验功法 } from './arts.mjs';
import { resolveRound } from './round.mjs';

const sample = () => structuredClone(example.战况);
const first = (r, type) => r.战报.find(e => e.事件 === type);
const act = (s, 主要, 骰序 = [18, 3], options = {}) =>
  resolveRound(s, { 秦烈: { 主要 } }, { 骰序, ...options });
const extra = (s, 额外) => resolveRound(s, { 顾青: { 额外 } }, { 骰序: [10, 10] });
const slash = { ...example.指令.秦烈.主要, 目标: '顾青' };
const mod = (修正, 数值) => ({ 触发: '出招时', 修正, 数值 });
const rate = (动作消耗, 层数 = 1) => ({ 效果: { 动作消耗 }, 层数 });

test('动作消耗只接受百分比，正支出向上取整，其他修正保留向下取整', () => {
  const fee = (n, ...mods) => 修正(n, '动作消耗', mods.map(x => rate(x)));
  assert.equal(fee(1, '-99.99%'), 1);
  assert.equal(fee(2, '-100%'), 0);
  assert.equal(fee(3, '-120%'), 0);
  assert.equal(fee(0, '+20%'), 0);
  assert.equal(fee(1, '+1%'), 2);
  assert.equal(fee(100, '+10%'), 110);
  assert.equal(fee(1000, '+2.1%', '-1.20%'), 1009);
  assert.equal(fee(10, '-50%', '-100%', '+20%', '+30%'), 3);
  assert.equal(修正(1, '偏转灵气代价', [{ 效果: { 偏转灵气代价: '-1%' } }]), 0);
  assert.throws(() => fee(1, '-2'), /百分比/);
  const art = sample().功法库.art_002;
  assert.throws(() => 校验功法({ ...art, 特殊效果: [mod('动作消耗', '-1')] }), /百分比/);
  assert.throws(() => 校验功法({ ...art, 特殊效果: [mod('暴击门槛', '-5%')] }), /整数点/);
});

test('武器与功法的同类费用先合计，三种资源分别取整，状态层数参与相抵', () => {
  const v = { 常驻: [rate('-25%', 2)] };
  const sources = ['灵气: 1', '灵气：1', '寿命: 3', '气血: 1'].map(消耗 => ({ 消耗 }));
  assert.deepEqual(动作费用(v, sources), { 灵气: 1, 寿命: 2, 气血: 1 });
  assert.deepEqual(动作费用(v, []), { 灵气: 0, 寿命: 0, 气血: 0 });
});

test('寿命费用可免，燃血仍扣寿命，失手不免单', () => {
  const s = sample(), p = s.人物.秦烈;
  p.持有.装备.斩岩剑.消耗 = '气血: 3';
  s.功法库.art_002.消耗 = '寿命: 3';
  for (const [percent, hp, years] of [['-50%', 2, 3], ['-100%', 0, 1], ['+50%', 5, 6]]) {
    p.体质 = rate(percent);
    const r = act(s, { ...slash, 燃血: true }, [1, 5]);
    assert.equal(r.轮后.秦烈.气血, 18 - hp);
    assert.equal(r.轮后.秦烈.寿命, 129 - years);
    assert.deepEqual(first(r, '消耗').消耗, { 气血: hp, 寿命: years, 灵气: 0 });
  }
});

test('托管与手动同价，出招时减费可令原本付不起的组合可用', () => {
  const s = sample(), p = s.人物.秦烈;
  delete s.参战.陆衡;
  delete s.参战.沈砚;
  p.持有.装备.斩岩剑.消耗 = '灵气: 2';
  p.资源池.灵气损失 = 13;
  s.功法库.art_002.特殊效果 = [mod('动作消耗', '-75%')];
  const skip = { 类型: '跳过' };
  const auto = resolveRound(s, { 秦烈: { 额外: skip }, 顾青: { 主要: skip, 额外: skip } }, { 自动战斗: true, 骰序: [1, 5] });
  for (const r of [auto, act(s, slash)]) {
    assert.equal(first(r, '命中').装备, '斩岩剑');
    assert.equal(first(r, '消耗').消耗.灵气, 1);
    assert.equal(r.轮后.秦烈.灵气, 0);
    assert.equal(first(r, '改令'), undefined);
  }
  p.体质 = rate('+5%');
  assert.equal(first(act(s, slash), '消耗'), undefined);
});

test('符箓标价可免，物品数量照扣。未出招的武器不参与费用', () => {
  const s = sample(), p = s.人物.秦烈;
  p.持有.装备.斩岩剑.效果 = { 动作消耗: '-100%' };
  const use = () => resolveRound(s, { 秦烈: { 额外: example.指令.秦烈.额外 } }, { 骰序: [1, 5] });
  assert.equal(use().轮后.秦烈.灵气, 13);
  p.体质 = rate('-100%');
  const r = use();
  assert.equal(r.轮后.秦烈.灵气, 14);
  assert.equal(r.战况.人物.秦烈.持有.物品.火星符, undefined);
});

test('按实际蓄力层数减费，层数不足时不扣费也不燃血', () => {
  const s = sample();
  const art = s.功法库.art_002;
  art.消耗蓄力 = 2;
  art.特殊效果 = [mod('动作消耗', '-25%×n')];
  assert.equal(first(act(s, { ...slash, 燃血: true }), '消耗'), undefined);
  s.人物.秦烈.资源池.战斗状态.push({ 名称: '蓄力', 来源: '自身', 层数: 2, 效果: {} });
  const r = act(s, slash);
  assert.equal(first(r, '消耗').消耗.灵气, 1);
  assert.equal(r.轮后.秦烈.蓄力, 0);
});

test('暴击门槛只影响攻骰，保留自然 1 与守方 20，以伤换伤在 18 上叠加', () => {
  const s = sample();
  s.功法库.art_002.特殊效果 = [mod('暴击门槛', '-2')];
  s.人物.秦烈.持有.装备.斩岩剑.效果 = { 暴击倍率: '+20%' };
  assert.equal(first(act(s, slash), '命中').暴击门槛, 18);
  assert.equal(first(act(s, slash), '伤害').暴击倍率, 1.8);
  assert.equal(first(act(s, slash, [17, 3]), '伤害').暴击倍率, 1);
  assert.equal(first(act(s, slash, [18, 20]), '命中').结果, '未命中');
  const r = act(s, { ...slash, 类型: '以伤换伤' }, [16, 3], { 玩家名: '秦烈', 玩家声明以伤换伤: true });
  assert.equal(first(r, '命中').暴击门槛, 16);
  assert.equal(first(r, '命中').结果, '暴击');
  s.人物.秦烈.体质 = { 效果: { 暴击门槛: '-30' } };
  assert.equal(first(act(s, slash, [1, 1]), '命中').结果, '未命中');
  assert.equal(first(act(s, slash), '命中').暴击门槛, 2);
});

test('格挡读实际盾牌，减伤后判穿透，偏转灵气代价独立计费', () => {
  const s = sample(), p = s.人物.顾青;
  p.持有.装备.盾 = { 类型: '武器', 五行精华: { 金: 1, 木: 10, 水: 30, 火: 0, 土: 0 },
    效果: { 格挡判定: '+3', 受伤倍率: '-50%', 偏转灵气代价: '-50%' } };
  s.参战.顾青.装备栏.武器一 = { 名称: '盾', 进攻设置: '禁止使用', 参与防守: true };
  s.参战.顾青.格挡策略 = '优先武器一';
  p.体质 = rate('-100%');
  p.资源池.灵气损失 = 17;
  const run = () => act(s, slash, [18, 3, 15]);
  const r = run(), d = first(r, '伤害');
  assert.equal(first(r, '格挡').格挡分, 29);
  assert.deepEqual([d.防具, d.总伤, d.偏转, d.实扣灵气, r.轮后.顾青.灵气], ['盾', 6, 3, 1, 0]);
  assert.equal(first(r, '破甲'), undefined);
  p.持有.装备.盾.效果.偏转灵气代价 = '+50%';
  const b = run();
  assert.deepEqual([first(b, '伤害').偏转, first(b, '伤害').偏转代价, b.轮后.顾青.灵气], [0, 4, 1]);
});

test('穿透后改变完整度损失，普通破甲和主动破甲均生效', () => {
  const s = sample(), armor = s.人物.顾青.持有.装备.旧藤盔;
  for (const order of [slash, { ...slash, 类型: '破甲', 目标装备: '旧藤盔' }]) {
    armor.效果 = {};
    const base = first(act(s, order), '破甲').损失;
    armor.效果 = { 完整度损失: '-50%' };
    assert.equal(first(act(s, order), '破甲').损失, Math.floor(base / 2));
  }
});

test('环境伤害只强化实际克制，傀儡结构和人物共用一次普通减伤', () => {
  const 守 = { 常驻: [{ 效果: { 五行克制倍率: '+100%', 结构损失: '-50%' } }], 灵气: 0 };
  const strike = 五行 => 伤害({ 方式: '环境', 招式: { 五行 }, 攻: { L: 1 }, 守,
    防具: { 五行精华: { 金: 20, 木: 10, 水: 0, 火: 0, 土: 0 } } });
  assert.equal(strike('火').气血伤害, 9);
  assert.equal(strike('木').气血伤害, 3);
  守.结构上限 = 20;
  assert.equal(strike('火').气血伤害, 9);
  守.常驻.push({效果:{受伤倍率:'-50%'}});
  assert.equal(strike('火').气血伤害, 4);
  delete 守.结构上限;
  assert.equal(strike('火').气血伤害, 4);
});

test('干扰、俘获与挣脱分别修正对抗加值，守方可反制', () => {
  for (const 类型 of ['干扰', '俘获']) {
    const s = sample();
    const attempt = () => first(act(s, { 类型, 目标: '顾青' }, [9, 9]), 类型).成功;
    assert.equal(attempt(), false);
    s.人物.秦烈.体质 = { 效果: { [类型 + '判定']: '+15' } };
    assert.equal(attempt(), true);
    s.人物.顾青.体质 = { 效果: { [类型 + '判定']: '+15' } };
    assert.equal(attempt(), false);
  }
  const s = sample();
  s.人物.秦烈.资源池.战斗状态.push({ 名称: '失能', 来源: '顾青', 层数: 1, 效果: {} });
  const escape = () => first(act(s, { 类型: '挣脱', 状态: '失能' }, [7]), '挣脱').成功;
  s.人物.秦烈.体质 = { 效果: { 挣脱判定: '-5' } };
  assert.equal(escape(), false);
  s.人物.秦烈.体质.效果.挣脱判定 = '+5';
  assert.equal(escape(), true);
});

test('按修正后的追击速度选追兵，逃跑速度不改变行动顺序', () => {
  const s = sample(), run = () => extra(s, { 类型: '逃跑' });
  const before = run();
  s.人物.顾青.体质 = { 效果: { 逃跑速度: '+100%' } };
  s.人物.陆衡.体质 = { 效果: { 追击速度: '+100' } };
  const r = run();
  assert.deepEqual(r.顺序, before.顺序);
  assert.equal(first(r, '逃跑').追击者, '陆衡');
  assert.equal(first(r, '逃跑').逃跑分, 2 * first(before, '逃跑').逃跑分);
});

test('精神抵抗只修正神识与幻术的守分', () => {
  const s = sample();
  const guard = (方式, 功法) => first(resolveRound(s, {
    沈砚: { 主要: { 类型: '攻击', 目标: '秦烈', 方式, 功法 } },
  }, { 骰序: [1, 7] }), '命中').守分;
  s.人物.沈砚.持有.功法.push('art_005');
  const read = () => [guard('神识', 'art_004'), guard('幻术', 'art_005'), guard('咒术', 'art_003')];
  const base = read();
  s.人物.秦烈.体质 = { 效果: { 精神抵抗: '+5' } };
  assert.deepEqual(read(), [base[0] + 5, base[1] + 5, base[2]]);
});

test('先修正聚气再算本次恢复量，物品只吃通用恢复且受缺口限制', () => {
  const s = sample(), p = s.人物.顾青;
  p.体质 = { 效果: { 聚气回复量: '+2', 本次恢复量: '+50%' } };
  p.资源池.灵气损失 = 10;
  assert.equal(extra(s, { 类型: '聚气' }).轮后.顾青.灵气, 15);
  p.持有.物品.回春丹.效果 = { 恢复灵气: '4', 恢复气血: '4' };
  p.资源池.气血损失 = 1;
  const r = extra(s, { 类型: '使用', 物品: '回春丹' });
  assert.deepEqual([r.轮后.顾青.灵气, r.轮后.顾青.气血], [14, 20]);
});

test('待施加层数改变回春次数，周期效果量只修正每次生效的数值', () => {
  const s = sample(), p = s.人物.顾青;
  p.体质 = { 效果: { 待施加层数: '+1', 周期效果量: '-25%' } };
  p.持有.物品.回春丹.效果 = { 附加状态: '回春' };
  p.资源池.气血损失 = 9;
  const use = () => extra(s, { 类型: '使用', 物品: '回春丹' });
  const r = use(), instance = result => result.战况.人物.顾青.资源池.常规状态[0];
  assert.deepEqual([instance(r).层数, r.轮后.顾青.气血], [3, 12]);
  assert.deepEqual(r.战况.状态库.回春, example.战况.状态库.回春);
  s.状态库.回春.效果.每秒气血 = '-2';
  const negative = use();
  assert.equal(instance(negative).层数, 3);
  assert.equal(negative.轮后.顾青.气血, 10);
  p.体质.效果.待施加层数 = '-100%';
  assert.equal(instance(use()), undefined);
});

test('注灵量受可用灵气和容量限制，减耗只影响结阵标价', () => {
  const s = sample(), p = s.人物.顾青;
  const create = () => extra(s, { 类型: '结阵', 功法: 'art_006' });
  s.功法库.art_006.消耗 = '灵气: 5';
  p.体质 = { 效果: { 动作消耗: '-100%', 结阵注灵量: '+100%' } };
  const a = create();
  assert.equal(Object.values(a.战况.阵法)[0].灵气, 18);
  assert.equal(a.轮后.顾青.灵气, 0);
  s.阵法 = { 山门: { 功法: 'art_006', 灵气: 17, 已结阵: false, 维持者: ['顾青'] } };
  assert.equal(create().轮后.顾青.灵气, 15);
  p.体质.效果 = { 结阵注灵量: '-100%' };
  assert.equal(create().轮后.顾青.灵气, 18);
});

test('阵法坚韧度用于抵抗破阵和普通减伤，对阵法伤害在减伤后生效', () => {
  const s = sample();
  s.阵法 = { 山门: { 功法: 'art_006', 灵气: 20, 已结阵: true, 维持者: ['顾青'] } };
  s.人物.顾青.体质 = { 效果: { 阵法坚韧度: '+2' } };
  s.人物.秦烈.体质 = { 效果: { 对阵法伤害: '+50%' } };
  const attack = act(s, { ...slash, 类型: '攻击', 目标类型: '阵法' }, [18, 5]);
  assert.equal(first(attack, '攻阵').坚韧度, 6);
  assert.equal(first(attack, '攻阵').实扣灵气, 1);
  const breach = act(s, { 类型: '攻击', 目标: '顾青', 方式: '破阵' }, [19, 8]);
  assert.equal(first(breach, '命中').守分, 23);
  assert.equal(first(breach, '破阵').实扣灵气, 15);
  assert.equal(breach.战况.功法库.art_006.基础数值.坚韧度, 4);
});
