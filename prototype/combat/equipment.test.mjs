import { test } from 'node:test';
import assert from 'node:assert/strict';
import example from './example.json' with { type: 'json' };
import { resolveRound } from './round.mjs';
import { 主五行 } from './rules.mjs';

const sample = () => structuredClone(example.战况);
const slash = { ...example.指令.秦烈.主要, 目标: '顾青' };
const hit = (r, event) => r.战报.filter(e => e.事件 === event);
const strike = (s, change = {}, 骰序 = [17, 7, 17], 种子 = 1) =>
  resolveRound(s, { 秦烈: { 主要: { ...slash, ...change } } }, { 骰序, 种子 });
const shield = () => ({ 类型: '武器', 攻击动作: { 近身: '持盾撞击', 御物: '御盾轰砸' },
  五行精华: { 金: 1, 木: 18, 水: 10, 火: 0, 土: 8 } });
function ready() {
  const s = sample();
  s.人物.顾青.持有.装备.玄武盾 = shield();
  s.参战.顾青.装备栏.武器一 = { 名称: '玄武盾', 进攻设置: '禁止使用', 参与防守: true };
  return s;
}

test('两件武器与身体装备共用进攻候选，指定装备按名称取，随机选装可重放', () => {
  const s = sample();
  const slots = s.参战.秦烈.装备栏;
  s.人物.秦烈.持有.装备.玄武盾 = shield();
  slots.武器二 = { 名称: '玄武盾', 进攻设置: '自动使用', 参与防守: false };
  assert.equal(hit(strike(s, { 装备: '玄武盾' }), '伤害')[0].攻击, 11);
  const random = seed => hit(strike(s, { 装备: undefined }, [1, 2], seed), '命中')[0].装备;
  assert.equal(random(1), random(1));
  assert.deepEqual(new Set([random(1), random(1000)]), new Set(['斩岩剑', '玄武盾']));
  slots.武器一.进攻设置 = slots.武器二.进攻设置 = '禁止使用';
  assert.equal(random(1), null);
  assert.equal(hit(strike(s), '无效').length, 1);
  slots.足部 = { 名称: '踏云履', 进攻设置: '自动使用' };
  s.人物.秦烈.持有.装备.踏云履 = s.人物.顾青.持有.装备.踏云履;
  assert.equal(random(1), '踏云履');
  assert.equal(hit(strike(s, { 装备: '踏云履' }), '伤害')[0].灵穿, 2);
  assert.equal(hit(strike(s, { 装备: null }), '命中')[0].装备, null);
});

test('饰品只提供效果，两件均生效，精华不参与攻防，不能主动使用', () => {
  const s = sample();
  const slots = s.参战.秦烈.装备栏;
  const bag = s.人物.秦烈.持有.装备;
  const 五行精华 = { 金: 99, 木: 99, 水: 99, 火: 99, 土: 99 };
  bag.指环 = { 类型: '饰品', 五行精华, 效果: { 伤害: '+2' } };
  bag.玉佩 = { 类型: '饰品', 五行精华, 效果: { 灵穿: '+7' } };
  Object.assign(slots, { 饰品一: '指环', 饰品二: '玉佩' });
  const result = hit(strike(s), '伤害')[0];
  assert.deepEqual([result.攻击, result.穿透, result.灵穿], [15, 2, 7]);
  assert.equal(hit(strike(s, { 装备: '指环' }), '无效').length, 1);
  slots.饰品二 = '指环';
  assert.throws(() => strike(s), /重复装备/);
  slots.饰品二 = '玉佩';
  slots.饰品三 = '指环';
  assert.throws(() => strike(s), /未知装备槽/);
});

test('按出招方式筛选，穿戴装备默认只接受指定，无动作的衣物无法参战进攻', () => {
  const s = sample(), slots = s.参战.秦烈.装备栏, bag = s.人物.秦烈.持有.装备;
  bag.踏云履 = s.人物.顾青.持有.装备.踏云履;
  slots.足部 = '踏云履';
  slots.头部 = { 名称: '赤金冠', 进攻设置: '自动使用' };
  slots.武器一.进攻设置 = '指定使用';
  const bare = strike(s, { 装备: undefined, 功法: undefined });
  assert.equal(hit(bare, '命中')[0].攻击动作, '徒手');
  assert.equal(hit(strike(s, { 装备: '赤金冠' }), '无效').length, 1);
  assert.equal(hit(strike(s, { 装备: '踏云履', 功法: undefined }), '命中')[0].攻击动作, '踢击');
  const wrong = strike(s, { 装备: '踏云履', 方式: '御物', 功法: 'art_008' });
  assert.equal(hit(wrong, '无效').length, 1);
  assert.equal(wrong.轮前.秦烈.灵气, wrong.轮后.秦烈.灵气);
  const flying = strike(s, { 方式: '御物', 功法: 'art_008' });
  assert.equal(hit(flying, '命中')[0].攻击动作, '驱剑飞刺');
  slots.武器一.进攻设置 = '禁止使用';
  assert.equal(hit(strike(s), '无效').length, 1);
});

test('御物没有可用装备时按徒手近身结算，御物技艺、功法、消耗均不带入', () => {
  const s = sample();
  const q = s.人物.秦烈;
  q.技艺.战斗类.御物 = 3000;
  q.持有.装备.斩岩剑.攻击动作 = { 近身: '挥剑斩击' };
  for (const 装备 of [undefined, null]) {
    const r = strike(s, { 装备, 方式: '御物', 功法: 'art_008' });
    const event = hit(r, '命中')[0];
    assert.deepEqual([event.方式, event.装备, event.攻击动作, event.攻加值], ['近身', null, '徒手', 11]);
    assert.equal(hit(r, '消耗').length, 0);
    assert.deepEqual(hit(r, '伤害'), hit(strike(s, { 装备: null, 功法: undefined }), '伤害'));
  }
});

test('徒手随境界和炼体成长，佩戴低阶拳套按实物结算，允许低于徒手', () => {
  const s = sample(), q = s.人物.秦烈;
  q.修炼进度.大境界 = '筑基';
  q.持有.装备.铁拳套 = { 类型: '武器', 攻击动作: { 近身: '拳击' },
    五行精华: { 金: 5, 木: 10, 水: 0, 火: 0, 土: 0 } };
  s.参战.秦烈.装备栏.武器一 = '铁拳套';
  const power = 装备 => hit(strike(s, { 装备, 功法: undefined }), '伤害')[0].攻击;
  q.技艺.战斗类.炼体 = 0;
  assert.equal(power(null), 35);
  assert.equal(power('铁拳套'), 40);
  q.技艺.战斗类.炼体 = 4000; // 筑基前期专精，W = 34，徒手再加 10
  assert.equal(power(null), 79);
  assert.equal(power(undefined), 74);
  assert.equal(power('铁拳套'), 74);
});

test('戳眼保留意图并按徒手精准判定，扬土走干扰，叙事不凭空添加状态或物品', () => {
  const s = sample();
  const r = strike(s, { 装备: null, 功法: undefined, 描述: '戳眼' });
  const e = hit(r, '命中')[0];
  assert.deepEqual([e.意图, e.攻击动作, e.装备, hit(r, '伤害')[0].部位], ['戳眼', '徒手', null, '头部']);
  assert.deepEqual(r.轮后.顾青.状态, []);
  const sand = resolveRound(s, { 秦烈: { 主要: { 类型: '干扰', 目标: '顾青', 描述: '扬土遮眼' } } },
    { 骰序: [20, 1] });
  assert.equal(hit(sand, '干扰')[0].意图, '扬土遮眼');
  assert.deepEqual(sand.轮后.顾青.状态, ['失能']);
  assert.equal(hit(sand, '伤害').length, 0);
  assert.deepEqual(sand.战况.人物.秦烈.持有, s.人物.秦烈.持有);
});

test('武器槽校验，传递后卸下对应配置，接收人不继承开关', () => {
  const s = sample(), slots = s.参战.秦烈.装备栏;
  slots.武器二 = { ...slots.武器一 };
  assert.throws(() => strike(s), /重复装备/);
  delete slots.武器一;
  const r = resolveRound(s, { 秦烈: { 额外: { 类型: '传递', 目标: '陆衡', 装备: '斩岩剑' } } });
  assert.equal(r.战况.参战.秦烈.装备栏.武器二, undefined);
  assert.equal(r.战况.人物.陆衡.持有.装备.斩岩剑.类型, '武器');
  assert.deepEqual(r.战况.参战.陆衡.装备栏, {});
  slots.武器三 = '赤金冠';
  assert.throws(() => strike(s), /未知装备槽/);
});

test('格挡重投守骰，取更高的御物或炼体，平分挡住，替换防具且只扣一次', () => {
  const s = ready();
  for (const skill of ['御物', '炼体']) {
    s.人物.顾青.技艺.战斗类 = { [skill]: 700 };
    const r = strike(s, {}, [17, 7, 17]);
    const b = hit(r, '格挡')[0], d = hit(r, '伤害')[0];
    assert.deepEqual([b.守骰, b.技艺, b.格挡分, b.攻分, b.成功], [17, 700, 28, 28, true]);
    assert.equal(hit(r, '破甲').length, 0);
    assert.deepEqual([d.防具, d.减免, d.灵防, d.总伤, d.偏转, d.实扣气血], ['玄武盾', 8, 30, 7, 2, 5]);
    assert.deepEqual([r.轮后.顾青.气血, r.轮后.顾青.灵气], [15, 16]);
  }
});

test('自动比较两件武器和部位防具，只为更优结果投骰', () => {
  const s = ready();
  s.人物.顾青.持有.装备.厚土盾 = shield();
  s.人物.顾青.持有.装备.厚土盾.五行精华.土 = 12;
  s.参战.顾青.装备栏.武器二 = { 名称: '厚土盾', 参与防守: true };
  assert.equal(hit(strike(s), '格挡')[0].装备, '厚土盾');
  s.参战.顾青.装备栏.武器二.参与防守 = false;
  s.参战.顾青.装备栏.头部 = { 名称: '玄铁盔', 进攻设置: '自动使用', 参与防守: false };
  const r = strike(s, {}, [17, 7, 0]);
  assert.equal(hit(r, '格挡').length, 0);
  assert.equal(hit(r, '伤害')[0].防具, '玄铁盔');
});

test('格挡失败也消耗本轮机会，下一轮恢复，主要攻击和符箓共用次数', () => {
  const s = ready();
  s.类型 = '切磋';
  const r = resolveRound(s, { 秦烈: { 主要: slash, 额外: { ...example.指令.秦烈.额外, 目标: '顾青' } } },
    { 骰序: [17, 7, 2, 18, 3, 0] });
  assert.equal(hit(r, '格挡').length, 1);
  assert.equal(hit(r, '格挡')[0].成功, false);
  assert.equal(hit(r, '伤害')[0].防具, null);
  assert.equal(hit(r, '命中')[1].攻骰, 18);
  assert.equal(hit(strike(r.战况), '格挡')[0].成功, true);
});

test('普通攻击连续穿透格挡武器和原部位防具，分别扣完整度，只结算一次气血', () => {
  const s = ready();
  s.参战.顾青.格挡策略 = '优先武器一';
  s.人物.顾青.持有.装备.玄武盾.五行精华.木 = 1;
  const r = strike(s);
  assert.deepEqual(hit(r, '破甲').map(e => e.防具), ['玄武盾', '旧藤盔']);
  assert.equal(hit(r, '伤害')[0].实扣气血, 11);
  const { 玄武盾, 旧藤盔 } = r.战况.人物.顾青.持有.装备;
  assert.equal(玄武盾.完整度, 27);
  assert.equal(旧藤盔.完整度, 75);
  assert.deepEqual(r.战况.参战.顾青.装备栏, s.参战.顾青.装备栏);
  s.参战.顾青.装备栏.头部 = '玄铁盔';
  assert.equal(hit(strike(s), '伤害')[0].防具, '玄铁盔');
});

test('原甲被穿透但仍可用，同一轮第二次命中按剩余完整度防守', () => {
  const s = sample();
  const r = resolveRound(s, { 秦烈: { 主要: slash }, 陆衡: { 主要: { ...slash, 功法: undefined, 装备: null } } },
    { 骰序: [17, 7, 18, 4] });
  assert.deepEqual(hit(r, '伤害').map(x => x.防具), [null, '旧藤盔']);
  assert.equal(hit(r, '伤害')[1].总伤, 0);
  assert.equal(hit(strike(r.战况), '破甲')[0].防具, '旧藤盔');
});

test('禁止格挡、失能、缴械和神识攻击均不消耗格挡骰，缴械不会随机补选武器', () => {
  const s = ready();
  s.参战.顾青.格挡策略 = '禁止';
  assert.equal(hit(strike(s, {}, [17, 7, 0]), '格挡').length, 0);
  s.参战.顾青.格挡策略 = '自动';
  s.人物.秦烈.属性.机敏 = 25; // 抢在顾青挣脱前出手。
  for (const 名称 of ['失能', '缴械']) {
    s.人物.顾青.资源池.战斗状态 = [{ 名称, 来源: '测试', 效果: {}, 层数: 1 }];
    const r = strike(s, {}, 名称 === '失能' ? [17, 7, 1, 0] : [17, 7, 0]);
    assert.equal(hit(r, '格挡').length, 0);
    assert.equal(hit(r, '伤害').length, 1);
  }
  s.人物.顾青.资源池.战斗状态 = [];
  s.人物.秦烈.持有.功法.push('art_004');
  assert.equal(hit(strike(s, { 方式: '神识', 功法: 'art_004', 装备: null }, [20, 9, 0]), '格挡').length, 0);
  s.人物.秦烈.资源池.战斗状态 = [{ 名称: '缴械', 来源: '测试', 效果: {}, 层数: 1 }];
  assert.equal(hit(strike(s), '命中')[0].装备, null);
});

test('法术和符箓可挡，五行取实际防具的最高精华，并列时为混沌', () => {
  const s = ready();
  const 精华 = s.人物.顾青.持有.装备.玄武盾.五行精华;
  精华.金 = 18;
  assert.equal(主五行(精华), '混沌');
  s.人物.秦烈.持有.功法.push('art_003');
  const cast = () => strike(s, { 方式: '咒术', 功法: 'art_003', 装备: null }, [19, 2, 19]);
  assert.equal(hit(cast(), '伤害')[0].甲属性, '混沌');
  精华.金 = 19;
  const r = cast();
  assert.equal(hit(r, '格挡')[0].成功, true);
  assert.equal(hit(r, '伤害')[0].生克, 1.5);
  delete s.参战.顾青.装备栏.头部; // 旧藤盔已能挡下符箓时，自动策略会保留格挡。
  const t = resolveRound(s, { 秦烈: { 额外: { ...example.指令.秦烈.额外, 目标: '顾青' } } }, { 骰序: [11, 4, 18] });
  assert.equal(hit(t, '格挡')[0].成功, true);
  assert.equal(hit(t, '伤害')[0].防具, '玄武盾');
});
