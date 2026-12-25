import { test } from 'node:test';
import assert from 'node:assert/strict';
import example from './example.json' with { type: 'json' };
import { 生成功法, 校验功法 } from './arts.mjs';
import { 展开集群, 汇总集群, 提取个体, 拆分集群, 合并集群 } from './groups.mjs';
import { resolveRound } from './round.mjs';

const events = (r, name) => r.战报.filter(e => e.事件 === name);
const reload = x => JSON.parse(JSON.stringify(x));
const attack = { 类型: '攻击', 方式: '近身', 目标: '弟子', 功法: '横扫', 装备: null };
const run = (s, change = {}, 骰序 = [18, 5, 1, 5, 18, 5, 18, 5]) =>
  resolveRound(s, { 秦烈: { 主要: { ...attack, ...change } } }, { 骰序 });
function sample(数量 = 100, 体型 = '中型') {
  const s = structuredClone(example.战况);
  const { 资源池, ...人物模板 } = structuredClone(s.人物.顾青);
  人物模板.体型 = 体型;
  s.集群 = { 弟子: { 数量, 人物模板, 参战模板: structuredClone(s.参战.顾青), 资源池: { 气血损失: 0, 灵气损失: 0 } } };
  s.状态库.眩晕 = { 类别: '战斗状态', 层数: 1, 效果: {} };
  s.功法库.art_002.特殊效果 = [{ 触发: '命中后', 施加状态: '眩晕' }];
  const { 基础数值, ...plan } = s.功法库.art_002;
  s.功法库.横扫 = 生成功法({ ...plan, 名称: '横扫', 分配: { 伤害: 50, 攻击范围: 50 } });
  s.人物.秦烈.持有.功法.push('横扫');
  return s;
}

test('范围与伤害共享生成和读档预算，特效及行动参数不能绕过预算', () => {
  const s = sample(3);
  const a = s.功法库.横扫;
  assert.deepEqual(a.基础数值, { 伤害: 1, 穿透: 0, 灵穿: 0, 攻击范围: 4 });
  assert.throws(() => 校验功法({ ...a, 基础数值: { ...a.基础数值, 伤害: 2 } }), /预算/);
  assert.throws(() => 校验功法({ ...a, 特殊效果: [{ 触发: '出招时', 修正: '攻击范围', 数值: '+3' }] }), /特效/);
  assert.equal(events(run(s, { 功法: 'art_002', 攻击范围: 5 }), '命中').length, 1);
  const { 基础数值, ...plan } = a;
  assert.throws(() => 生成功法({ ...plan, 分配: { 伤害: 99, 攻击范围: 1 } }), /取整/);
});

test('燃血施展燃寿横扫，逐人获得加成，整招只扣两笔寿命', () => {
  const s = sample(3);
  const { 基础数值, 消耗, ...plan } = s.功法库.横扫;
  s.功法库.横扫 = 生成功法({ ...plan, 关键词: ['燃寿'], 分配: { 伤害: 50, 攻击范围: 50 } });
  const dice = [18, 5, 18, 5, 18, 5];
  const only = run(s, {}, dice);
  const both = run(s, { 燃血: true }, dice);
  assert.equal(events(both, '消耗').length, 1);
  assert.equal(only.轮后.秦烈.寿命, 128);
  assert.equal(both.轮后.秦烈.寿命, 127);
  assert.equal(events(both, '伤害').length, 3);
  for (const [i, e] of events(both, '伤害').entries()) {
    assert.equal(e.攻击, Math.floor(events(only, '伤害')[i].攻击 * 1.5));
    assert.equal(events(both, '命中')[i].攻加值, events(only, '命中')[i].攻加值 + 2);
  }
});

test('攻击范围修正仅扩大已有范围，精准和单体仍只打一个目标', () => {
  const s = sample(8);
  s.人物.秦烈.体质 = { 效果: { 攻击范围: '+50%' } };
  assert.equal(events(run(s), '范围')[0].覆盖数量, 6);
  assert.equal(events(run(s, { 类型: '精准', 部位: '头部' }), '命中').length, 1);
  assert.equal(events(run(s, { 功法: 'art_002' }), '命中').length, 1);
});

test('单体拳击只眩晕一名弟子，重载后仅该成员跳过一次行动', () => {
  const s = sample();
  const original = structuredClone(s);
  const r = run(s, { 功法: 'art_002' });
  assert.deepEqual(s, original);
  const g = r.战况.集群.弟子;
  assert.deepEqual(g.个体分布.map(x => x.数量), [1, 99]);
  assert.equal(g.个体分布[0].战斗状态[0].名称, '眩晕');
  assert.equal(g.个体分布[1].气血损失, 0);
  assert.equal(g.个体分布[0].气血损失, g.资源池.气血损失);
  assert.equal(g.个体分布[1].战斗状态, undefined);
  assert.equal(Object.keys(r.战况.人物).length, Object.keys(s.人物).length);
  const orders = { 弟子: { 额外: { 类型: '聚气' } } };
  const second = resolveRound(reload(r.战况), orders);
  assert.deepEqual(events(second, '改令').map(e => e.行动者), ['弟子#1']);
  assert.equal(events(second, '聚气').length, 99);
  assert.equal(events(resolveRound(reload(second.战况), orders), '聚气').length, 100);
});

test('同次横扫只付费一次，分别判定命中与眩晕，不波及同阵营的独立角色和另一群', () => {
  const s = sample();
  s.集群.护卫 = structuredClone(s.集群.弟子);
  const r = run(s);
  assert.deepEqual(events(r, '命中').map(e => e.目标), ['弟子#1', '弟子#2', '弟子#3', '弟子#4']);
  assert.equal(events(r, '消耗').length, 1);
  assert.equal(r.轮前.秦烈.灵气 - r.轮后.秦烈.灵气, 2);
  const [summary] = events(r, '范围');
  assert.equal(summary.覆盖数量, 4);
  assert.equal(summary.命中数量, 3);
  assert.deepEqual(summary.状态人数, { 眩晕: 3 });
  assert.deepEqual(r.轮前.顾青, r.轮后.顾青);
  assert.deepEqual(r.战况.集群.护卫.资源池, s.集群.护卫.资源池);
  const next = resolveRound(reload(r.战况), {});
  assert.deepEqual(events(next, '改令').map(e => e.行动者), ['弟子#1', '弟子#3', '弟子#4']);
  assert.deepEqual(next.轮前, r.轮后);
});

test('独立目标只判一次，范围对微小体型加命中，对大体型加伤害', () => {
  const s = sample(2);
  s.参战.顾青.装备栏 = {};
  for (const [size, bonus, factor] of [['微型', 4, 1], ['小型', 2, 1], ['中型', 0, 1], ['大型', 0, 1.1], ['巨型', 0, 1.25]]) {
    s.人物.顾青.体型 = size;
    const r = run(s, { 目标: '顾青', 装备: '斩岩剑' }, [18, 5, 0]);
    assert.equal(events(r, '命中')[0].攻加值, 11 + bonus);
    assert.equal(events(r, '范围')[0].覆盖数量, 1);
    const [d] = events(r, '伤害');
    assert.equal(d.总伤, Math.floor(d.攻击 * factor));
  }
});

test('小型集群按空间覆盖，精准与主动破甲始终锁定一人，装备损伤保留到重载后', () => {
  const s = sample(20, '小型');
  const r = run(s, {}, Array(32).fill(1));
  assert.equal(events(r, '范围')[0].覆盖数量, 16);
  for (const aim of [{ 类型: '精准', 部位: '头部' }, { 类型: '破甲', 目标位置: '头部' }]) {
    const a = run(s, { ...aim, 目标: '弟子#7', 装备: '斩岩剑' }, [18, 5, 0]);
    assert.equal(events(a, '命中').length, 1);
    assert.equal(events(a, '命中')[0].攻加值, 11);
    assert.equal(events(a, '破甲').length, 1);
    const items = 展开集群(reload(a.战况.集群.弟子)).map(m => m.人物.持有.装备.旧藤盔);
    assert.equal(items.filter(x => x.完整度 < 100).length, 1);
    assert.ok(items[6].完整度 < 100);
  }
});

test('战斗中保留死亡序号，后续范围排除死者，结束后从存活数量中扣除', () => {
  const s = sample(3);
  const g = s.集群.弟子;
  g.资源池.气血损失 = 57;
  g.参战模板.装备栏 = {};
  const r = run(s, {}, [18, 5, 1, 2, 1, 2]);
  assert.equal(r.战况.集群.弟子.在场数量, 2);
  assert.equal(events(r, '范围')[0].击杀数量, 1);
  const next = run(reload(r.战况), {}, [18, 5, 18, 5]);
  assert.deepEqual(events(next, '命中').map(e => e.目标), ['弟子#2', '弟子#3']);
  const last = resolveRound(reload(next.战况), { 秦烈: { 额外: { 类型: '逃跑' } }, 陆衡: { 额外: { 类型: '逃跑' } } },
    { 骰序: [20, 1, 20, 1] });
  assert.equal(last.战况.结束, true);
  assert.equal(last.战况.集群.弟子, undefined);
  assert.equal(last.离群.length, 3);
});

test('战后均摊保留整数余数，拆群、抽取个体、合并均守恒，异类不能合并', () => {
  const group = sample(10).集群.弟子;
  group.资源池 = { 气血损失: 23, 灵气损失: 7 };
  const members = 展开集群(group);
  assert.deepEqual(members.map(x => x.人物.资源池.气血损失), [3, 3, 3, 2, 2, 2, 2, 2, 2, 2]);
  assert.deepEqual(汇总集群(members), group);
  const { 分群, 剩余 } = 拆分集群(group, 4);
  assert.deepEqual(合并集群(分群, 剩余), group);
  const split = 提取个体(group, 9);
  assert.equal(split.个体.参战.计入集火, true);
  assert.deepEqual(合并集群(split.剩余, split.个体), group);
  split.个体.人物.属性.根骨++;
  assert.throws(() => 合并集群(split.剩余, split.个体), /同模板/);
  const mid = 汇总集群(members, true);
  assert.throws(() => 拆分集群(mid, 3), /战斗中/);
  mid.资源池.气血损失++;
  assert.throws(() => 展开集群(mid), /总量/);
});

test('持续中毒只跟随原成员，战后既不扩散也不被合并抹掉', () => {
  const members = 展开集群(sample(5).集群.弟子);
  members[2].人物.资源池.常规状态.push({ 名称: '中毒', 来源: '毒蜂', 层数: 1, 效果: { 每秒气血: '-1' } });
  members[2].人物.资源池.气血损失 = 9;
  members[3].人物.资源池.气血损失 = 8;
  const group = 汇总集群(members);
  const after = 展开集群(reload(group));
  assert.deepEqual(after.map(x => x.人物.资源池.常规状态.length), [0, 0, 1, 0, 0]);
  assert.deepEqual(after.map(x => x.人物.资源池.气血损失), [2, 2, 9, 2, 2]);
});

test('相同状态跨序号合并，重载逐人一致，拒绝重复序号', () => {
  const members = 展开集群(sample(100).集群.弟子);
  for (const i of [0, 2, 42, 70]) {
    members[i].人物.资源池.战斗状态.push({ 名称: '眩晕', 来源: '秦烈', 层数: 1, 效果: {} });
    members[i].人物.持有.装备.旧藤盔.完整度 = 50;
  }
  const g = reload(汇总集群(members, true));
  assert.equal(g.个体分布.length, 2);
  assert.deepEqual(g.个体分布[0].序号, [1, 3, 43, 71]);
  assert.equal(g.人物模板.持有.装备.旧藤盔.完整度, 100);
  assert.deepEqual(展开集群(g), members);
  g.个体分布[0].序号[0] = 3;
  assert.throws(() => 展开集群(g), /序号重复/);
});
