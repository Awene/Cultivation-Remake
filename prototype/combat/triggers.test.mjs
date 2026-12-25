import { test } from 'node:test';
import assert from 'node:assert/strict';
import example from './example.json' with { type: 'json' };
import { resolveRound } from './round.mjs';
import { 修正 } from './rules.mjs';

const sample = () => structuredClone(example.战况);
const strike = { 类型: '攻击', 方式: '近身', 功法: 'art_002', 装备: '斩岩剑', 目标: '顾青' };
const play = (s, 主要 = strike, 额外, 骰序 = [17, 2, 16, 2]) =>
  resolveRound(s, { 秦烈: { 主要, 额外 } }, { 骰序, 种子: 42 });
const events = (r, type) => r.战报.filter(e => e.事件 === type);
const status = (名称, 层数 = 1, 效果 = {}) => ({ 名称, 层数, 来源: '样例', 效果 });
const boost = (数值, 层数, 显示名 = '战意') => ({ 类型: '强化', 参数: '伤害', 数值, 层数, 显示名 });
function gear(s, id, slot, ...触发效果) {
  s.人物.秦烈.持有.装备[id] = { 类型: '饰品', 五行精华: { 金: 1, 木: 1, 水: 1, 火: 1, 土: 1 }, 完整度: 100, 触发效果 };
  s.参战.秦烈.装备栏[slot] = id;
}
const bolt = { 触发: '获得蓄力后', 追加伤害: { 名称: '落雷', 五行: '木', 伤害: 3 } };
const heal = { 触发: '造成气血伤害后', 吸血: '50%' };
const charge = { 触发: '恢复气血后', 获得蓄力: 1 };
const chargeArt = { 触发: '动作后', 施加状态: '蓄力' };
function combo() {
  const s = sample();
  gear(s, '回天玉', '饰品一', charge, heal);
  gear(s, '雷鸣戒', '饰品二', bolt);
  s.人物.秦烈.资源池.气血损失 = 12;
  s.人物.顾青.修炼进度.大境界 = '筑基';
  s.功法库.art_002.特殊效果 = [chargeArt];
  return s;
}

test('同一功法直接施加两种战意，先后次序不影响 130、110、110、100', () => {
  for (const reverse of [false, true]) {
    const s = sample(), art = s.功法库.art_002;
    art.品质 = '地';
    art.特殊效果 = [boost('+10%', 3), boost('+30%', 1)].map(施加状态 => ({ 触发: '动作后', 施加状态 }));
    if (reverse) art.特殊效果.reverse();
    let next = play(s).战况;
    const result = [];
    for (let i = 0; i < 4; i++) {
      const list = next.人物.秦烈.资源池.战斗状态;
      result.push(修正(100, '伤害', list));
      next = resolveRound(JSON.parse(JSON.stringify(next)), {}).战况;
    }
    assert.deepEqual(result, [130, 110, 110, 100]);
    assert.equal(s.状态库.战意, undefined);
  }
});

test('功法和物品的同值强化合并，显示名、格式和来源无关，点数与百分比分开', () => {
  const s = sample(), art = s.功法库.art_002;
  art.品质 = '地';
  art.特殊效果 = [boost('+10%', 3), boost('+10', 2)].map(施加状态 => ({ 触发: '动作后', 施加状态 }));
  s.人物.秦烈.持有.物品.战丹 = { 类型: '消耗品', 形式: '丹药', 数量: 1, 效果: { 附加状态: boost('+10.0%', 5, '昂扬') } };
  const r = play(s, strike, { 类型: '使用', 物品: '战丹' });
  const list = r.战况.人物.秦烈.资源池.战斗状态;
  assert.deepEqual(list.map(x => x.层数).sort(), [2, 5]);
  assert.equal(修正(100, '伤害', list), 120);
  art.特殊效果[0].施加状态.层数 = -2;
  assert.throws(() => play(s), /强化或弱化/);
});

test('显示名不能变成控制机制，命中附加弱化可省略状态库', () => {
  const s = sample();
  const 施加状态 = { 类型: '弱化', 参数: '伤害', 数值: '-10%', 层数: 3, 显示名: '眩晕' };
  s.功法库.art_002.特殊效果 = [{ 触发: '命中后', 施加状态 }];
  s.人物.秦烈.属性.机敏 = 100;
  const r = play(s);
  const [x] = r.战况.人物.顾青.资源池.战斗状态;
  assert.deepEqual([x.类型, x.层数, x.显示名], ['弱化', 2, '眩晕']);
  assert.equal(r.战况.参战.顾青.连续受控, undefined);
  assert.equal(修正(100, '伤害', [x]), 90);
});

test('同轮两次获得蓄力仅落雷一次，吸血按实扣气血计算，下一轮重新开放', () => {
  const s = combo();
  const a = play(s, strike, example.指令.秦烈.额外);
  assert.equal(events(a, '蓄力').length, 2);
  assert.equal(events(a, '追加伤害').length, 1);
  assert.deepEqual(events(a, '触发').map(e => e.时机), ['造成气血伤害后', '恢复气血后', '获得蓄力后']);
  assert.equal(events(a, '吸血')[0].实回气血, Math.floor(events(a, '伤害')[0].实扣气血 / 2));
  const b = play(JSON.parse(JSON.stringify(a.战况)));
  assert.equal(events(b, '追加伤害').length, 1);
});

test('落空蓄力引出雷击、吸血、回气血、再蓄力，原词条不能自循环', () => {
  const r = play(combo(), strike, undefined, [1, 20]);
  assert.equal(events(r, '伤害').length, 0);
  assert.deepEqual(events(r, '触发').map(e => e.时机), ['获得蓄力后', '造成气血伤害后', '恢复气血后']);
  assert.equal(events(r, '追加伤害').length, 1);
  assert.equal(r.轮后.秦烈.蓄力, 2);
});

test('不同装备各有一次触发机会，回血溢出不产生蓄力，追加伤害遵循留手', () => {
  const s = combo();
  s.人物.秦烈.资源池.气血损失 = 0;
  s.人物.秦烈.持有.装备.回天玉.触发效果.push(bolt);
  const r = play(s);
  assert.equal(events(r, '追加伤害').length, 2);
  assert.equal(r.轮后.秦烈.蓄力, 1);
  s.人物.顾青.资源池.气血损失 = 187;
  const t = play(s, { ...strike, 类型: '留手' }, undefined, [19, 1]);
  assert.equal(t.轮后.顾青.离场, '落败');
  assert.equal(t.轮后.顾青.气血, 1);
});

test('同轮两次偏转均可减伤，护体驱散只发动一次，吸血仅取出招武器', () => {
  const s = sample(), p = s.人物.顾青;
  p.资源池.战斗状态.push(status('灼烧', 5));
  p.属性.根骨 = p.属性.气感 = 100;
  s.人物.秦烈.持有.装备.斩岩剑.触发效果 = [heal];
  s.人物.秦烈.资源池.气血损失 = 8;
  s.人物.秦烈.持有.物品.火星符.效果 = { 伤害: '+8' };
  const talisman = { ...example.指令.秦烈.额外, 目标: '顾青' };
  const a = play(s, strike, talisman);
  assert.deepEqual(events(a, '伤害').map(e => e.偏转), [2, 2]);
  assert.equal(events(a, '偏转后').length, 1);
  assert.equal(events(a, '吸血').length, 1);
  assert.equal(a.战况.人物.顾青.资源池.战斗状态[0].层数, 3);
  const b = play(s, { 类型: '跳过' }, talisman);
  assert.equal(events(b, '吸血').length, 0);
});

function mixed() {
  const s = sample(), p = s.人物.秦烈;
  p.修炼进度.大境界 = '筑基';
  p.属性.根骨 = p.属性.气感 = 10;
  p.资源池.气血损失 = p.资源池.灵气损失 = 100;
  p.资源池.战斗状态.push(status('流血', 10), status('灼烧', 10));
  p.资源池.常规状态.push(status('中毒', 10));
  return s;
}

test('先固定、再上限、再当前、最后恢复，状态写入顺序与战斗内外分类不影响结果', () => {
  for (const reverse of [false, true]) {
    const s = mixed();
    const pool = s.人物.秦烈.资源池;
    pool.常规状态.push(status('调息', 1, { 每秒气血: '+3', 每秒灵气: '+3' }), status('蚀灵', 10));
    pool.战斗状态.push(status('散灵', 1, { 每轮灵气: '-10%' }), status('削灵', 1, { 每轮灵气: '-7.5%上限' }));
    if (reverse) { pool.战斗状态.reverse(); pool.常规状态.reverse(); }
    const r = play(s, { ...strike, 功法: undefined }, undefined, [1, 20]);
    for (const key of ['气血', '灵气']) {
      const seq = events(r, '周期').filter(e => e.资源 === key);
      assert.deepEqual(seq.map(e => e.结算后), [90, 75, 68, 71]);
      assert.deepEqual(seq.map(e => e.变化), [-10, -15, -7, 3]);
    }
  }
});

test('流血只看有效动作，近身落空和主动逃跑同轮只扣一次，成功离场先结清', () => {
  const s = mixed();
  const r = play(s, strike, { 类型: '逃跑' }, [1, 20, 20, 1]);
  assert.deepEqual(events(r, '周期').map(e => e.名称), ['中毒', '灼烧', '流血']);
  assert.equal(r.轮后.秦烈.气血, 68);
  assert.equal(r.轮后.秦烈.离场, '脱战');
  assert.equal(r.战况.人物.秦烈.资源池.常规状态[0].层数, 9);
  for (const action of [{ 类型: '跳过' }, { ...strike, 功法: '不存在' }]) {
    const t = play(s, action);
    assert.equal(t.轮后.秦烈.气血, 75);
    assert.equal(events(t, '周期').length, 2);
  }
});

test('致命中毒先于百分比和恢复，切磋保留一血，死斗离场', () => {
  for (const 类型 of ['切磋', '死斗']) {
    const s = mixed();
    s.类型 = 类型;
    const p = s.人物.秦烈.资源池;
    p.气血损失 = 191;
    p.常规状态.unshift(status('回春', 1, { 每秒气血: '+99' }));
    const r = play(s, strike, undefined, [1, 20]);
    assert.deepEqual(events(r, '周期').map(e => e.名称), ['中毒']);
    assert.equal(r.轮后.秦烈.气血, 类型 === '切磋' ? 1 : 0);
    assert.equal(r.轮后.秦烈.离场, 类型 === '切磋' ? '落败' : '死亡');
  }
});
