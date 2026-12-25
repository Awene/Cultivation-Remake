import assert from 'node:assert/strict';
import { test } from 'node:test';
import example from './example.json' with { type: 'json' };
import { resolveRound } from './round.mjs';
import { 连续战斗, 结算战斗 } from './session.mjs';

const events = (r, type) => r.战报.filter(x => x.事件 === type);
const talisman = { 类型: '符箓', 物品: '火星符', 目标: '顾青' };
const strike = { 类型: '攻击', 方式: '近身', 目标: '顾青', 功法: 'art_002' };
const skip = { 类型: '跳过' };
const auto = { 自动战斗: true, 骰序: [1, 11, 1, 9] };
function duel() {
  const s = structuredClone(example.战况);
  s.参战 = { 顾青: s.参战.顾青, 秦烈: s.参战.秦烈 };
  return s;
}

test('连续使用最后一张火星符，下一轮改用斩岩剑，保留对手原骰和实际伤害', () => {
  const { 人物, 功法库, ...开战 } = duel();
  const plan = { 秦烈: { 额外: talisman }, 顾青: { 主要: { 类型: '攻击', 方式: '近身', 目标: '秦烈' } } };
  const options = { 开战, 玩家名: '秦烈', 轮数: 5, 种子: 1 };
  const r = 连续战斗({ 人物, 功法库 }, plan, options);
  const [first, second] = r.逐轮;
  assert.equal(r.耗时秒, 2);
  assert.equal(r.停止原因, '玩家重伤');
  assert.equal(events(first, '物品')[0].剩余, 0);
  assert.equal(events(second, '物品').length, 0);
  assert.equal(events(second, '无效').length, 0);
  assert.equal(events(second, '命中')[1].装备, '斩岩剑');
  assert.equal(events(second, '聚气').length, 1);
  assert.equal(second.轮后.秦烈.气血, 3);
  const manual = 连续战斗({ 人物, 功法库 }, plan, { ...options, 自动战斗: false });
  assert.equal(events(manual.逐轮[1], '无效').length, 1);
  assert.deepEqual(events(manual.逐轮[1], '命中')[0], events(second, '命中')[0]);
  assert.equal(人物.秦烈.持有.物品.火星符.数量, 1);
});

test('托管填补空动作，优先使用拿手的可支付招式，显式跳过仍生效', () => {
  const s = duel();
  const r = resolveRound(s, {}, auto);
  assert.equal(events(r, '命中').length, 2);
  assert.match(events(r, '命中')[1].文本, /五岳剑法/);
  assert.equal(events(r, '聚气').length, 1);
  assert.equal(events(r, '以伤换伤').length, 0);
  const plan = { 顾青: { 主要: skip }, 秦烈: { 额外: skip } };
  const b = resolveRound(s, plan, auto);
  assert.equal(events(b, '命中').length, 1);
  assert.equal(events(b, '聚气').length, 0);
  assert.equal(b.轮前.秦烈.灵气 - b.轮后.秦烈.灵气, 2);
  assert.equal(events(resolveRound(s, {}, { 自动战斗: '改令' }), '命中').length, 0);
});

test('付不起原招先选同类可用功法，只支付替代招式的代价', () => {
  const s = duel();
  s.人物.秦烈.资源池.灵气损失 = 13;
  s.功法库.轻剑 = { ...s.功法库.art_002, 名称: '轻剑诀', 消耗: '灵气: 1' };
  s.人物.秦烈.持有.功法.push('轻剑');
  const r = resolveRound(s, { 秦烈: { 主要: strike } }, { 骰序: [1, 1, 0] });
  assert.equal(events(r, '改令')[0].动作.功法, '轻剑');
  assert.match(events(r, '命中')[0].文本, /轻剑诀/);
  assert.deepEqual(events(r, '消耗').map(e => e.消耗.灵气), [1]);
});

test('四种攻击耗尽灵气后与直接攻击数值一致，不继承功法加值和特效', () => {
  for (const [方式, 功法] of [['近身','art_002'], ['御物','art_008'], ['咒术','art_003'], ['神识','art_004']]) {
    const s = duel(), p = s.人物.秦烈;
    p.持有.功法 = [功法];
    p.资源池.灵气损失 = 14;
    s.功法库[功法].特殊效果 = [{ 触发: '动作后', 施加状态: '蓄力' }];
    const 主要 = { ...strike, 方式, 功法, 燃血: true };
    const r = resolveRound(s, { 秦烈: { 主要 } }, { 骰序: [17, 4, 0] });
    const [hit] = events(r, '命中');
    const direct = resolveRound(s, { 秦烈: { 主要: { 类型: '攻击', 方式, 目标: '顾青' } } }, { 骰序: [17, 4, 0] });
    assert.equal(hit.方式, 方式);
    assert.deepEqual(hit, events(direct, '命中')[0]);
    assert.equal(events(r, '伤害').length, 1);
    assert.deepEqual(events(r, '伤害'), events(direct, '伤害'));
    assert.equal(events(r, '改令')[0].动作.功法, undefined);
    assert.equal(hit.L, 1);
    assert.equal(events(r, '改令').length, 1);
    assert.equal(events(r, '消耗').length, 0);
    assert.equal(r.轮后.秦烈.蓄力, 0);
    assert.equal(r.轮后.秦烈.寿命, r.轮前.秦烈.寿命);
    assert.deepEqual(r.战况.人物.秦烈.持有.功法, [功法]);
    assert.deepEqual(r.战况.功法库, s.功法库);
  }
});

test('未学咒法或神识不能凭空施放，近身省略功法时只用装备与自身数值', () => {
  const s = duel();
  for (const 方式 of ['咒术', '神识', '幻术']) {
    const r = resolveRound(s, { 秦烈: { 主要: { 类型: '攻击', 方式, 目标: '顾青' } } });
    assert.match(events(r, '无效')[0].文本, /缺少攻击功法/);
  }
  const r = resolveRound(s, { 秦烈: { 主要: { 类型: '攻击', 方式: '近身', 目标: '顾青' } } }, { 骰序: [17, 4] });
  assert.equal(events(r, '伤害')[0].基础, 3 + 3 + 5);
  assert.equal(events(r, '消耗').length, 0);
});

test('付不起战斗幻术时改用干扰，沿用保护者，失能代替原有迷惑', () => {
  const s = structuredClone(example.战况);
  s.人物.陆衡.资源池.灵气损失 = 100;
  const r = resolveRound(s, {
    顾青: { 主要: { 类型: '保护', 目标: '沈砚' } },
    陆衡: { 主要: { 类型: '攻击', 方式: '幻术', 目标: '沈砚', 功法: 'art_005', 燃血: true } },
  }, { 骰序: [20, 1, 0] });
  assert.equal(events(r, '改令')[0].动作.类型, '干扰');
  assert.equal(events(r, '干扰')[0].目标, '顾青');
  assert.equal(events(r, '保护').filter(x => x.文本.includes('承受')).length, 1);
  assert.deepEqual(events(r, '状态').filter(e => e.行动者 === '陆衡').map(e => e.名称), ['失能']);
  for (const key of ['消耗','命中','伤害']) assert.equal(events(r, key).length, 0);
});

test('灵气不足只改招一次，保留留手，未发生的燃血和技能均不扣费', () => {
  const s = duel();
  s.人物.秦烈.资源池.灵气损失 = 14;
  s.人物.顾青.资源池.气血损失 = 17;
  const plan = { 秦烈: { 主要: { ...strike, 类型: '留手', 燃血: true } } };
  const r = resolveRound(s, plan, { 自动战斗: '改令', 骰序: [20, 1] });
  assert.equal(events(r, '命中').length, 1);
  assert.equal(events(r, '改令').length, 1);
  assert.equal(events(r, '消耗').length, 0);
  assert.deepEqual([r.轮后.顾青.气血, r.轮后.顾青.离场], [1, '落败']);
  assert.equal(r.轮前.秦烈.寿命, r.轮后.秦烈.寿命);
  assert.equal(plan.秦烈.主要.燃血, true);
});

test('蓄力不足与武器失效均能回退，保留精准部位，未命中不触发重试', () => {
  const s = duel();
  const art = s.功法库.art_002;
  art.消耗蓄力 = 2;
  art.特殊效果 = [{ 触发: '出招时', 修正: '伤害', 数值: '+1×n' }];
  const plan = { 秦烈: { 主要: { ...strike, 类型: '精准', 部位: '下身', 装备: '斩岩剑' } } };
  const r = resolveRound(s, plan, { 自动战斗: '改令', 骰序: [20, 1] });
  assert.equal(events(r, '伤害')[0].部位, '下身');
  assert.equal(events(r, '消耗').length, 0);
  delete s.参战.秦烈.装备栏.武器一;
  const b = resolveRound(s, plan, { 自动战斗: '改令', 骰序: [1, 1] });
  assert.equal(events(b, '命中').length, 1);
  assert.equal(events(b, '命中')[0].攻击动作, '徒手');
  assert.equal(events(b, '命中')[0].结果, '未命中');
  assert.equal(events(b, '改令').length, 1);
});

test('前一人打倒原目标，后手同阵营改攻在场敌人，未知目标和友军仍报错', () => {
  const s = structuredClone(example.战况);
  s.人物.陆衡.属性.机敏 = 200;
  s.人物.顾青.资源池.气血损失 = 19;
  const plan = { 陆衡: { 主要: { 类型: '精准', 方式: '近身', 目标: '顾青', 部位: '下身' } }, 秦烈: { 主要: strike } };
  const r = resolveRound(s, plan, { 自动战斗: '改令', 骰序: [20, 1, 1, 5] });
  assert.equal(r.轮后.顾青.离场, '死亡');
  assert.equal(events(r, '命中')[1].目标, '沈砚');
  assert.equal(events(r, '无效').length, 0);
  for (const 目标 of ['陆衡', '路人']) {
    const b = resolveRound(s, { 秦烈: { 主要: { ...strike, 目标 } } }, { 自动战斗: '改令' });
    assert.equal(events(b, '无效').length, 1);
    assert.equal(events(b, '命中').length, 0);
  }
});

test('失能、眩晕和强制逃跑优先于托管，沉默期间不选择咒术', () => {
  for (const 名称 of ['失能', '眩晕', '恐惧', '沉默']) {
    const s = duel();
    const p = s.人物.秦烈;
    p.技艺.战斗类.咒法 = 10000;
    p.持有.功法.push('art_003');
    p.资源池.战斗状态 = [{ 名称, 来源: '测试', 层数: 1, 效果: {} }];
    const r = resolveRound(s, { 顾青: { 主要: skip } }, auto);
    if (名称 === '失能' || 名称 === '眩晕') assert.equal(events(r, '命中').length, 0);
    if (名称 === '恐惧') assert.equal(events(r, '逃跑').length, 1);
    if (名称 === '沉默') assert.equal(events(r, '命中')[0].方式, '近身');
  }
});

test('自动托管可按相同种子逐轮重放，单轮入口默认不托管', () => {
  const { 人物, 功法库, ...开战 } = duel();
  const save = { 人物, 功法库 };
  const options = { 开战, 轮数: 3, 自动战斗: true };
  const a = 连续战斗(save, {}, options);
  let cur = save;
  for (let i = 0; i < a.耗时秒; i++) {
    cur = 结算战斗(JSON.parse(JSON.stringify(cur)), {}, { 开战: i ? undefined : 开战, 自动战斗: true }).存档;
  }
  assert.deepEqual(cur, a.存档);
  assert.equal(events(结算战斗(save, {}, { 开战 }), '命中').length, 0);
});

test('托管合并武器与招式的灵气开销，不主动扣气血和寿命', () => {
  const s = duel(), p = s.人物.秦烈;
  const plan = { 顾青: { 主要: skip }, 秦烈: { 额外: skip } };
  p.持有.装备.斩岩剑.消耗 = '灵气：2';
  p.资源池.灵气损失 = 11;
  const r = resolveRound(s, plan, auto);
  assert.equal(events(r, '命中')[0].装备, '斩岩剑');
  assert.equal(events(r, '消耗')[0].消耗.灵气, 2);
  assert.equal(events(r, '无效').length + events(r, '改令').length, 0);
  p.持有.装备.斩岩剑.消耗 = '气血: 1';
  s.功法库.art_002.消耗 = '寿命: 1';
  const b = resolveRound(s, plan, auto);
  assert.equal(events(b, '命中')[0].攻击动作, '徒手');
  assert.equal(events(b, '消耗').length, 0);
});
