import { test } from 'node:test';
import assert from 'node:assert/strict';
import example from './example.json' with { type: 'json' };
import { 生成功法, 校验功法 } from './arts.mjs';
import { resolveRound } from './round.mjs';
import { 结算战斗, 连续战斗 } from './session.mjs';

const events = (r, name) => r.战报.filter(x => x.事件 === name);
const reload = data => JSON.parse(JSON.stringify(data));
const duel = () => {
  const s = structuredClone(example.战况);
  s.参战 = { 顾青: s.参战.顾青, 秦烈: s.参战.秦烈 };
  s.类型 = '死斗';
  return s;
};
const session = (s = duel()) => {
  const { 人物, 功法库, ...开战 } = s;
  return { 存档: { 人物, 功法库 }, 开战 };
};
const strike = { 类型: '攻击', 方式: '近身', 目标: '顾青', 功法: 'art_002' };
const move = (change = {}) => ({ 秦烈: { 主要: { ...strike, ...change } } });
const trade = { 玩家名: '秦烈', 玩家声明以伤换伤: true };
const charge = { 触发: '动作后', 施加状态: '蓄力' };
const stack = (层数 = 2) => ({ 名称: '蓄力', 层数, 来源: '自身', 效果: {} });
const storm = { 名称: '落雷', 目标: '随机一人', 大境界: '炼气', 五行: '木', 部位: '下身', 剩余轮数: 3 };
const rock = { 名称: '断柱落石', 目标: ['秦烈', '顾青'], 大境界: '炼气', 小境界: '后期', 部位: '头部' };
const topple = { 顾青: { 额外: { 类型: '使用', 描述: '斩断支柱', 环境伤害: rock } } };
const scale = (修正, 数值) => ({ 触发: '出招时', 修正, 数值 });
const spender = (消耗蓄力 = '全部', 特殊效果 = [scale('伤害', '+15%×n')]) => 生成功法({
  名称: '叠浪', 类型: '近身', 五行: '水', 大境界: '炼气', 品质: '地', 描述: '层层劲力叠加。',
  分配: { 伤害: 100 }, 消耗: '灵气: 2', 消耗蓄力, 特殊效果,
});

test('蓄力同场读档持续累加，未命中也叠，全部消耗按实际层数增伤，中断后重开归零', () => {
  const s = duel();
  s.功法库.art_002.特殊效果 = [charge];
  const { 存档, 开战 } = session(s);
  let cur = 存档;
  for (let i = 1; i <= 4; i++) {
    const r = 结算战斗(cur, move(), { 开战: i === 1 ? 开战 : undefined, 骰序: [1, 10] });
    assert.equal(r.轮后.秦烈.蓄力, i);
    cur = reload(r.存档);
  }
  const end = 结算战斗(cur, {}, { 战斗事件: { 类型: '剧情中断', 原因: '坍塌' } });
  assert.equal(end.轮后.秦烈.蓄力, 0);
  assert.deepEqual(end.存档.人物.秦烈.资源池.常规状态, []);
  assert.equal(结算战斗(end.存档, {}, { 开战 }).轮前.秦烈.蓄力, 0);
  cur.功法库.art_002 = spender();
  const r = 结算战斗(cur, move(), { 骰序: [18, 5] });
  const hit = events(r, '伤害')[0];
  assert.equal(hit.攻击, Math.floor(hit.基础 * 1.6));
  assert.equal(r.轮后.秦烈.蓄力, 0);
  assert.equal(events(r, '蓄力')[0].消耗层数, 4);
});

test('固定消耗 1、2、3 层或更多，命中和穿透共用 n，动作指令不能改写功法', () => {
  const s = duel();
  s.人物.秦烈.资源池.战斗状态 = [stack(12)];
  const normal = resolveRound(s, move({ 消耗蓄力: '全部' }), { 骰序: [18, 5] });
  assert.equal(normal.轮后.秦烈.蓄力, 12);
  for (const n of [1, 2, 3, 8]) {
    const art = spender(n, [scale('命中', '+1×n'), scale('穿透', '+2×n')]);
    s.功法库.art_002 = art;
    const r = resolveRound(s, move({ 消耗蓄力: '全部' }), { 骰序: [18, 5] });
    assert.equal(events(r, '蓄力').length, 1);
    assert.equal(events(r, '命中')[0].攻分, events(normal, '命中')[0].攻分 + n);
    assert.equal(events(r, '伤害')[0].穿透, events(normal, '伤害')[0].穿透 + 2 * n);
    assert.equal(r.轮后.秦烈.蓄力, 12 - n);
    assert.deepEqual(r.战况.功法库.art_002, art);
  }
});

test('层数不足不扣灵气、寿命和蓄力，全部消耗允许零层出招', () => {
  const s = duel();
  s.功法库.art_002 = spender(3);
  s.人物.秦烈.资源池.战斗状态 = [stack(2)];
  const failed = resolveRound(s, move({ 燃血: true }), { 骰序: [0] });
  assert.match(events(failed, '无效')[0].文本, /蓄力不足/);
  assert.deepEqual(failed.轮前, failed.轮后);
  s.功法库.art_002 = spender();
  s.人物.秦烈.资源池.战斗状态 = [];
  const r = resolveRound(s, move(), { 骰序: [18, 5] });
  const hit = events(r, '伤害')[0];
  assert.equal(hit.攻击, hit.基础);
  assert.equal(events(r, '命中')[0].消耗层数, 0);
});

test('只接受攻击功法的正整数或全部消耗与线性 n 特效', () => {
  for (const value of [0, -1, 1.5, '1', '若干', null]) assert.throws(() => spender(value), /消耗蓄力/);
  assert.throws(() => spender('全部', [scale('伤害', '+20%')]), /消耗蓄力/);
  assert.throws(() => spender(2, [scale('伤害', '+2×n×n')]), /修正/);
  const { 消耗蓄力, ...plain } = spender();
  assert.throws(() => 校验功法(plain), /消耗蓄力/);
  assert.throws(() => 生成功法({ 名称: '试作', 类型: '心法', 五行: '水', 大境界: '炼气',
    品质: '凡', 描述: '试作', 消耗蓄力, 特殊效果: [{ 触发: '运转时', 修正: '伤害', 数值: '+2×n' }] }), /攻击功法/);
});

test('支付失败保留蓄力，释放型功法出手即扣，落空仍消耗', () => {
  const s = duel();
  s.人物.秦烈.资源池.战斗状态 = [stack()];
  s.功法库.art_002 = spender();
  s.人物.秦烈.资源池.灵气损失 = 14;
  const failed = resolveRound(s, move());
  assert.equal(failed.轮后.秦烈.蓄力, 2);
  s.人物.秦烈.资源池.灵气损失 = 0;
  assert.equal(resolveRound(s, move(), { 骰序: [1, 20] }).轮后.秦烈.蓄力, 0);
});

test('失能、眩晕、疯狂和破蓄功法清空蓄力，沉默、缴械保留', () => {
  for (const name of ['失能', '眩晕', '疯狂', '沉默', '缴械', '破蓄']) {
    const s = duel();
    s.人物.顾青.资源池.战斗状态 = [stack()];
    s.状态库[name] = { 类别: '战斗状态', 层数: 1, 效果: {} };
    s.功法库.art_002.特殊效果 = [name === '破蓄'
      ? { 触发: '命中后', 清空状态: '蓄力' } : { 触发: '命中后', 施加状态: name }];
    const r = resolveRound(s, move(), { 骰序: [18, 5] });
    assert.equal(r.轮后.顾青.蓄力, ['沉默', '缴械'].includes(name) ? 2 : 0, name);
    assert.equal(resolveRound(s, move(), { 骰序: [1, 20] }).轮后.顾青.蓄力, 2);
  }
});

test('范围出招只释放一次，伤害覆盖全群，完成后只获得一层', () => {
  const s = duel();
  const { 资源池, ...人物模板 } = s.人物.顾青;
  s.集群 = { 弟子: { 数量: 4, 人物模板, 参战模板: s.参战.顾青, 资源池: { 气血损失: 0, 灵气损失: 0 } } };
  s.人物.秦烈.资源池.战斗状态 = [stack()];
  s.功法库.art_002 = spender('全部', [scale('伤害', '+20%×n'), charge]);
  s.功法库.art_002.基础数值 = { 伤害: 1, 穿透: 0, 灵穿: 0, 攻击范围: 4 };
  const r = resolveRound(s, move({ 目标: '弟子' }), { 骰序: Array(4).fill([18, 5]).flat() });
  const hits = events(r, '伤害');
  assert.equal(hits.length, 4);
  assert.ok(hits.every(x => x.攻击 === Math.floor(x.基础 * 1.4)));
  assert.equal(events(r, '蓄力').length, 2);
  assert.equal(r.轮后.秦烈.蓄力, 1);
});

test('生成瞳术用功法特效增加命中和闪避，阵法和遁速不变', () => {
  const s = duel();
  const before = resolveRound(s, move(), { 骰序: [15, 10] });
  s.功法库.瞳术 = 生成功法({ 名称: '明光瞳', 类型: '心法', 描述: '辨识虚实', 大境界: '炼气',
    五行: '金', 品质: '地', 特殊效果: [
      { 触发: '运转时', 修正: '命中', 数值: '+2' }, { 触发: '运转时', 修正: '闪避', 数值: '+3' },
    ] });
  for (const n of ['秦烈', '顾青']) {
    s.人物[n].持有.功法.push('瞳术');
    s.人物[n].运转功法.心法 = '瞳术';
  }
  const after = resolveRound(s, move(), { 骰序: [15, 10] });
  const [x, y] = [before, after].map(r => events(r, '命中')[0]);
  assert.deepEqual([y.攻分 - x.攻分, y.守分 - x.守分], [2, 3]);
  assert.equal(before.轮前.顾青.遁速, after.轮前.顾青.遁速);
});

test('以伤换伤只允许玩家明示，少四点命中，18 起大成功，次轮恢复', () => {
  const s = duel(), order = move({ 类型: '以伤换伤' });
  assert.throws(() => resolveRound(s, order), /明确声明/);
  assert.throws(() => resolveRound(s, order, { ...trade, 玩家名: '顾青' }), /明确声明/);
  const a = resolveRound(s, order, { ...trade, 骰序: [18, 15] });
  const b = resolveRound(s, move(), { 骰序: [18, 15] });
  const [x, y] = [a, b].map(r => events(r, '命中')[0]);
  assert.equal(x.攻分, y.攻分 - 4);
  assert.equal(x.结果, '暴击');
  assert.equal(y.结果, '命中');
  assert.equal(events(resolveRound(s, order, { ...trade, 骰序: [17, 15] }), '命中')[0].结果, '未命中');
});

test('换伤者后手也放弃闪避和格挡，仍有防具，敌人自然 1 仍落空', () => {
  const s = duel();
  s.参战.秦烈.格挡策略 = '优先武器一';
  const orders = { ...move({ 类型: '以伤换伤' }), 顾青: { 主要: { 类型: '精准', 部位: '头部', 方式: '近身', 目标: '秦烈' } } };
  const r = resolveRound(s, orders, { ...trade, 骰序: [2, 1, 10, 0] });
  assert.equal(events(r, '命中')[0].守骰, null);
  assert.equal(events(r, '伤害')[0].防具, '赤金冠');
  assert.equal(events(r, '格挡').length, 0);
  assert.equal(events(resolveRound(s, orders, { ...trade, 骰序: [1, 1, 10] }), '命中')[0].结果, '未命中');
  const again = resolveRound(r.战况, { 顾青: orders.顾青 }, { 骰序: [2, 20] });
  assert.equal(events(again, '命中')[0].守骰, 20);
});

test('一次性断柱伤害结算防具与偏转，下一轮不重复，眩晕时无法触发', () => {
  const s = duel();
  const r = resolveRound(s, topple);
  const hits = events(r, '环境伤害');
  assert.deepEqual(hits.map(x => x.目标), ['秦烈', '顾青']);
  assert.equal(hits[0].防具, '赤金冠');
  assert.deepEqual([hits[1].总伤, hits[1].偏转, hits[1].实扣气血], [5, 1, 4]);
  assert.equal(events(resolveRound(r.战况, {}), '环境伤害').length, 0);
  s.人物.顾青.资源池.战斗状态 = [{ 名称: '眩晕', 来源: '秦烈', 层数: 1, 效果: {} }];
  assert.equal(events(resolveRound(s, topple), '环境伤害').length, 0);
});

test('集群共用的断柱动作仅触发一次，选中集群与成员时去重', () => {
  const s = duel();
  const { 资源池, ...人物模板 } = s.人物.顾青;
  s.集群 = { 弟子: { 数量: 3, 人物模板, 参战模板: s.参战.顾青, 资源池: { 气血损失: 0, 灵气损失: 0 } } };
  const r = resolveRound(s, { 弟子: { 额外: { 类型: '使用',
    环境伤害: { ...rock, 目标: ['弟子', '弟子#1', '秦烈'] } } } });
  assert.equal(events(r, '使用').length, 1);
  assert.deepEqual(events(r, '环境伤害').map(x => x.目标), ['弟子#1', '弟子#2', '弟子#3', '秦烈']);
  assert.equal(r.战况.集群.弟子.资源池.气血损失, 12);
});

test('同时塌方可同归于尽，受击目标去重，破甲照扣完整度', () => {
  const s = duel();
  s.环境伤害 = [{ ...rock, 大境界: '元婴', 小境界: '前期', 目标: ['秦烈', '顾青', '秦烈'] }];
  const r = resolveRound(s, {});
  assert.equal(events(r, '环境伤害').length, 2);
  assert.ok(events(r, '环境伤害').every(x => x.L === 4 && x.基础 === 3500));
  assert.equal(events(r, '破甲').length, 2);
  assert.equal(r.战况.胜方, null);
  assert.ok(r.战况.结束);
  assert.deepEqual([r.轮后.秦烈.气血, r.轮后.顾青.气血], [0, 0]);
});

test('天气按轮抽取在场目标，跨读档到期，轮间停战不触发', () => {
  const s = duel();
  s.环境伤害 = [storm];
  let cur = s;
  for (let i = 0; i < 4; i++) {
    const r = resolveRound(reload(cur), {}, { 种子: 11 + i });
    assert.equal(events(r, '环境伤害').length, Number(i < 3));
    cur = r.战况;
  }
  assert.ok(!('环境伤害' in cur));
  const end = resolveRound(s, {}, { 战斗事件: { 类型: '剧情中断', 原因: '双方离开雷区' } });
  assert.equal(events(end, '环境伤害').length, 0);
  assert.throws(() => resolveRound({ ...s, 环境伤害: [{ ...storm, 剩余轮数: -1 }] }, {}), /环境伤害/);
});

test('开战及战中触发相同的三轮落石，计入当轮、存档只保留参数，部位不指定时重抽', () => {
  const { 存档, 开战 } = session();
  const event = { 名称: '落石', 大境界: '炼气', 目标: ['顾青'], 剩余轮数: 3 };
  const use = { 秦烈: { 额外: { 类型: '使用', 环境伤害: event } } };
  let a = 结算战斗(存档, {}, { 开战: { ...开战, 环境伤害: [event] } });
  let b = 结算战斗(存档, use, { 开战 });
  const positions = new Set();
  for (let i = 0; i < 3; i++) {
    const hits = events(a, '环境伤害');
    assert.equal(hits.length, 1);
    assert.deepEqual(hits, events(b, '环境伤害'));
    assert.deepEqual(a.存档, b.存档);
    assert.equal(hits[0].基础, 3);
    assert.equal(hits[0].阶段, '环境');
    positions.add(hits[0].部位);
    assert.deepEqual(a.存档.战况.环境伤害, i < 2 ? [{ ...event, 剩余轮数: 2 - i }] : undefined);
    a = 结算战斗(reload(a.存档));
    b = 结算战斗(reload(b.存档));
  }
  assert.ok(positions.size > 1);
  assert.equal(event.剩余轮数, 3);
  assert.equal(events(b, '环境伤害').length, 0);
});

test('落雷也可只触发一次并锁定部位，拒绝直接指定数值和非法境界', () => {
  const s = duel();
  const event = { 名称: '落雷', 大境界: '炼气', 小境界: '中期', 目标: ['秦烈'], 部位: '足部', 剩余轮数: 1 };
  const r = resolveRound({ ...s, 环境伤害: [event] }, {});
  const hit = events(r, '环境伤害')[0];
  assert.deepEqual([hit.部位, hit.L, hit.基础], ['足部', 1.2, 5]);
  assert.ok(!('环境伤害' in r.战况));
  for (const patch of [{ 伤害: 99 }, { 穿透: 1 }, { 灵穿: 2 }, { L: 4 }, { 大境界: undefined },
    { 大境界: '虚构' }, { 小境界: '中阶' }, { 部位: '手部' }]) {
    const bad = { ...event, ...patch };
    assert.throws(() => resolveRound({ ...s, 环境伤害: [bad] }, {}), /环境伤害|境界/);
    assert.throws(() => resolveRound(s, { 顾青: { 额外: { 类型: '使用', 环境伤害: bad } } }), /环境伤害|境界/);
  }
});

test('两道环境伤害在同一轮全部结算后再判胜负', () => {
  const { 存档, 开战 } = session();
  开战.环境伤害 = ['秦烈', '顾青'].map(目标 => ({ 名称: '天雷', 大境界: '元婴', 目标: [目标] }));
  const r = 结算战斗(存档, {}, { 开战 });
  assert.deepEqual(events(r, '环境伤害').map(x => x.目标), ['秦烈', '顾青']);
  assert.deepEqual(r.结局, { 结束原因: '自然结束', 胜方: null });
  assert.equal(r.耗时秒, 1);
});

test('人物的拘禁交给剧情解除，俘获者当轮死亡也保留来源', () => {
  const { 存档, 开战 } = session();
  开战.参战.沈砚 = { 阵营: '青岚' };
  开战.环境伤害 = [{ 名称: '天雷', 大境界: '元婴', 目标: ['秦烈'] }];
  const r = 结算战斗(存档, move({ 类型: '俘获', 目标: '沈砚' }), { 开战, 骰序: [20, 1] });
  assert.equal(r.轮后.秦烈.离场, '死亡');
  assert.deepEqual(r.结局.俘虏, [{ 名称: '沈砚', 俘获者: '秦烈' }]);
  assert.equal(r.易主, undefined);
  const status = reload(r.存档).人物.沈砚.资源池.常规状态.find(x => x.名称 === '被拘禁');
  assert.equal(status.来源, '秦烈');
  assert.equal(status.层数, 1);
});

test('连续模式与逐轮相同，保留一份最终存档，支持条件行动和临时停战', () => {
  const { 存档, 开战 } = session();
  开战.环境伤害 = [storm];
  const options = { 开战, 玩家名: '顾青', 轮数: 3, 种子: 1234 };
  const a = 连续战斗(存档, {}, options);
  let cur = 存档;
  for (let i = 0; i < 3; i++) {
    cur = 结算战斗(cur, {}, { 开战: i ? undefined : 开战, 种子: (1234 + Math.imul(i, 0x9e3779b9)) >>> 0 }).存档;
  }
  assert.deepEqual(a.存档, cur);
  assert.equal(a.耗时秒, 3);
  assert.ok(a.逐轮.every(r => !('存档' in r)));
  assert.ok(!('战况' in 存档));
  const b = 连续战斗(存档, ({ 上轮 }) => 上轮
    ? { 战斗事件: { 类型: '停战', 同意阵营: ['青岚', '赤霄'] } }
    : { 指令: { 顾青: { 额外: { 类型: '聚气' } } } }, options);
  assert.equal(b.耗时秒, 1);
  assert.equal(b.结局.结束原因, '停战');
  assert.ok(!('战况' in b.存档));
});

test('连续战斗分批读档与一次跑完的随机受击者和部位一致', () => {
  const { 存档, 开战 } = session();
  开战.环境伤害 = [{ 名称: '雷暴', 大境界: '炼气', 目标: '随机一人', 剩余轮数: 3 }];
  const full = 连续战斗(存档, {}, { 开战, 轮数: 3 });
  let cur = 存档;
  for (let i = 0; i < 3; i++) {
    const r = 连续战斗(reload(cur), {}, { 开战: i ? undefined : 开战, 轮数: 1 });
    assert.deepEqual(r.逐轮[0], full.逐轮[i]);
    cur = r.存档;
  }
  assert.deepEqual(cur, full.存档);
});

test('连续模式对危险和一次性指令及时暂停，不能重复玩家的换伤声明', () => {
  const { 存档, 开战 } = session();
  const options = { 开战, 轮数: 5, ...trade };
  const a = 连续战斗(存档, move({ 类型: '以伤换伤' }), options);
  assert.equal(a.耗时秒, 1);
  assert.equal(连续战斗(存档, topple, options).耗时秒, 1);
  assert.equal(连续战斗(存档, move({ 目标: '路人' }), options).停止原因, '指令失效');
  assert.equal(连续战斗(存档, {}, { ...options, 战斗事件: { 类型: '求饶', 求饶方: '赤霄' } }).停止原因, '停战交涉');
  assert.equal(连续战斗(存档, ({ 轮次 }) => 轮次 === 3 ? null : { 指令: {} }, options).耗时秒, 2);
  存档.人物.秦烈.资源池.气血损失 = 10;
  开战.环境伤害 = [{ 名称: '地火', 目标: ['秦烈'], 部位: '足部', 大境界: '炼气', 剩余轮数: null }];
  const b = 连续战斗(存档, {}, options);
  assert.equal(b.耗时秒, 1);
  assert.equal(b.停止原因, '玩家重伤');
  assert.ok(b.存档.战况);
});
