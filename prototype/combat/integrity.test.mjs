import { test } from 'node:test';
import assert from 'node:assert/strict';
import example from './example.json' with { type: 'json' };
import { resolveRound } from './round.mjs';
import { 实际精华, 完整度损失, 完整度状态 } from './equipment.mjs';

const sample = () => structuredClone(example.战况);
const events = (r, kind) => r.战报.filter(e => e.事件 === kind);
const action = { 类型: '破甲', 目标: '顾青', 装备: '斩岩剑', 功法: 'art_002' };
const strike = (s, target, 骰序 = [17, 7]) =>
  resolveRound(s, { 秦烈: { 主要: { ...action, ...target } } }, { 骰序 });
function wear(s, slot, name, extra = {}) {
  const 类型 = slot.startsWith('武器') ? '武器' : slot.startsWith('饰品') ? '饰品' : slot;
  s.人物.顾青.持有.装备[name] = { 类型, 五行精华: { 金: 0, 木: 6, 水: 4, 火: 0, 土: 3 }, ...extra };
  s.参战.顾青.装备栏[slot] = name;
}
function unharmed(s, r) {
  assert.deepEqual(r.战况.人物.顾青.资源池, s.人物.顾青.资源池);
  assert.equal(r.战报.some(e => ['伤害', '偏转后', '偏转失败', '状态'].includes(e.事件)), false);
}

test('完整度只在严格超过耐久时损失，精华按原值缩放，临界状态可供叙事', () => {
  assert.equal(完整度损失(0, 0), 0);
  assert.equal(完整度损失(12, 12), 0);
  assert.equal(完整度损失(101, 100), 1);
  assert.equal(完整度损失(12, 6), 25);
  assert.equal(完整度损失(12, 6, 2), 50);
  assert.equal(完整度损失(12, 0, 2), 100);
  assert.deepEqual([100, 80, 50, 20, 1, 0].map(完整度状态), ['完好', '轻损', '破损', '严重破损', '濒毁', '损坏']);
  const 五行精华 = { 金: 100, 木: 80, 水: 60, 火: 40, 土: 20 };
  assert.deepEqual(实际精华({ 完整度: 50, 五行精华 }), { 金: 75, 木: 60, 水: 45, 火: 30, 土: 15 });
  assert.deepEqual(实际精华({ 五行精华 }), 五行精华);
});

test('划烂青云道袍，名称与具体槽位等效，伤害、偏转和命中附加状态均不触发', () => {
  const s = sample();
  wear(s, '外套', '青云道袍');
  wear(s, '上装', '里衫');
  s.人物.秦烈.持有.装备.斩岩剑.效果 = { 附加状态: '灼烧' };
  s.功法库.art_002.特殊效果 = [{ 触发: '命中后', 施加状态: '灼烧' }];
  const original = structuredClone(s);
  const r = strike(s, { 目标装备: '青云道袍' });
  assert.deepEqual(s, original);
  assert.deepEqual(r, strike(s, { 目标位置: '外套' }));
  assert.deepEqual(r, strike(s, { 目标位置: '上身' }));
  assert.equal(events(r, '命中')[0].难度, 4);
  const [change] = events(r, '破甲');
  assert.equal(change.防具, '青云道袍');
  assert.equal(change.完整度, 50);
  assert.equal(change.卸下, false);
  assert.equal(r.战况.人物.秦烈.资源池.灵气损失, 2);
  assert.deepEqual(r.战况.人物.顾青.持有.装备.里衫, s.人物.顾青.持有.装备.里衫);
  unharmed(s, r);
});

test('挑开面具后卸下并留在原主背包，无法再按名称击中它', () => {
  const s = sample();
  wear(s, '头部', '银面具');
  const r = strike(s, { 目标位置: '头部', 破甲目的: '挑落' });
  assert.equal(r.战况.参战.顾青.装备栏.头部, undefined);
  assert.equal(r.战况.人物.顾青.持有.装备.银面具.完整度, 75);
  assert.equal(events(r, '破甲')[0].卸下, true);
  unharmed(s, r);
  const retry = strike(r.战况, { 目标装备: '银面具' }, [0]);
  assert.equal(events(retry, '无效').length, 1);
  assert.equal(events(retry, '消耗').length, 0);
});

test('目标错误或不唯一，不掷骰、不扣费、不回退成人物攻击', () => {
  const s = sample();
  for (const target of [{}, { 目标装备: '旧藤盔', 目标位置: '头部' }, { 目标位置: '上身' },
    { 目标装备: '玄铁盔' }, { 目标位置: '左手' }, { 目标位置: '头部', 破甲目的: '夺取' },
    { 目标位置: '头部', 方式: '神识' }, { 目标位置: '头部', 类型: '攻击', 方式: '近身' }]) {
    const r = strike(s, target, [0]);
    assert.equal(events(r, '无效').length, 1);
    assert.equal(events(r, '消耗').length, 0);
    assert.deepEqual(r.战况.人物, s.人物);
  }
});

test('未命中和命中但未穿透都会消耗出招资源，装备留在原位且不受损', () => {
  const s = sample();
  s.参战.顾青.装备栏.头部 = '玄铁盔';
  for (const roll of [1, 17]) {
    const r = strike(s, { 目标位置: '头部', 破甲目的: '挑落' }, [roll, 7]);
    assert.equal(events(r, '未破甲').length, roll === 1 ? 0 : 1);
    assert.equal(events(r, '破甲').length, 0);
    assert.equal(r.战况.人物.秦烈.资源池.灵气损失, 2);
    assert.deepEqual(r.战况.人物.顾青, s.人物.顾青);
    assert.deepEqual(r.战况.参战.顾青.装备栏, s.参战.顾青.装备栏);
  }
});

test('武器不能格挡对自身的破甲，另一件武器可以拦截，失败时只伤指定目标', () => {
  const s = sample();
  wear(s, '武器一', '短剑');
  const target = { 目标位置: '武器一' };
  const a = strike(s, target, [17, 7, 0]);
  assert.equal(events(a, '格挡').length, 0);
  assert.equal(events(a, '破甲')[0].防具, '短剑');
  wear(s, '武器二', '玄武盾', { 五行精华: { 金: 1, 木: 18, 水: 10, 火: 0, 土: 8 } });
  for (const roll of [17, 2]) {
    const r = strike(s, target, [17, 7, roll]);
    assert.equal(events(r, '格挡')[0].装备, '玄武盾');
    assert.deepEqual(events(r, '破甲').map(e => e.防具), roll === 17 ? [] : ['短剑']);
    assert.deepEqual(r.战况.人物.顾青.持有.装备.玄武盾, s.人物.顾青.持有.装备.玄武盾);
    unharmed(s, r);
  }
});

test('保护者拦下破甲，不把目标换成保护者的同槽装备', () => {
  const s = sample();
  s.人物.沈砚.持有.装备.面具 = structuredClone(s.人物.顾青.持有.装备.旧藤盔);
  s.参战.沈砚.装备栏.头部 = '面具';
  const r = resolveRound(s, { 顾青: { 主要: example.指令.顾青.主要 },
    秦烈: { 主要: { ...action, 目标: '沈砚', 目标位置: '头部' } } }, { 骰序: [0] });
  assert.equal(events(r, '保护')[0].保护者, '顾青');
  assert.equal(events(r, '破甲').length, 0);
  for (const n of ['沈砚', '顾青']) assert.deepEqual(r.战况.人物[n].持有, s.人物[n].持有);
});

test('完整度归零只卸下，存档重载后保留物品和原始数据，下一击按上身定位下一层', () => {
  const s = sample();
  wear(s, '外套', '青云道袍', { 完整度: 1, 来源: '正式', 效果: { 遁速: '+1' }, 描述: '青云纹' });
  wear(s, '上装', '里衫');
  const r = strike(s, { 目标位置: '上身' });
  const [event] = events(r, '破甲');
  assert.equal(event.损失, 1);
  assert.equal(event.状态, '损坏');
  assert.match(event.文本, /0%，损坏，已卸下并保留/);
  assert.equal(event.试算.甲属性, '木');
  assert.equal(r.战况.参战.顾青.装备栏.外套, undefined);
  const saved = JSON.parse(JSON.stringify(r.战况));
  const next = strike(saved, { 目标位置: '上身' });
  assert.equal(events(next, '破甲')[0].防具, '里衫');
  assert.deepEqual(next.战况.人物.顾青.持有.装备.青云道袍, { ...s.人物.顾青.持有.装备.青云道袍, 完整度: 0 });
  saved.参战.顾青.装备栏.外套 = '青云道袍';
  assert.throws(() => resolveRound(saved, {}), /已损坏/);
});

test('临时装备受损消失，素材武器只扣一件并清除映射', () => {
  for (const count of [0, 1, 3]) {
    const s = sample();
    wear(s, '武器二', '投石', count ? { 来源: '素材', 素材名: '碎石' } : { 来源: '临时' });
    if (count) s.人物.顾青.持有.物品.碎石 = { 类型: '素材', 数量: count };
    const r = strike(s, { 目标装备: '投石' });
    assert.equal(events(r, '破甲')[0].状态, '消失');
    assert.equal(r.战况.参战.顾青.装备栏.武器二, undefined);
    assert.equal(r.战况.人物.顾青.持有.装备.投石, undefined);
    assert.equal(r.战况.人物.顾青.持有.物品.碎石?.数量, count > 1 ? count - 1 : undefined);
    unharmed(s, r);
  }
});

test('同一素材不能重复装备，传递最后一件时只交付原物并移除武器映射', () => {
  const s = sample();
  const source = { 来源: '素材', 素材名: '碎石' };
  s.人物.顾青.持有.物品.碎石 = { 类型: '素材', 数量: 1 };
  wear(s, '武器一', '投石', source);
  for (const what of [{ 装备: '投石' }, { 物品: '碎石' }]) {
    const r = resolveRound(s, { 顾青: { 额外: { 类型: '传递', 目标: '沈砚', ...what } } });
    assert.equal(r.战况.参战.顾青.装备栏.武器一, undefined);
    assert.equal(r.战况.人物.顾青.持有.物品.碎石, undefined);
    assert.equal(r.战况.人物.顾青.持有.装备.投石, undefined);
    assert.equal(r.战况.人物.沈砚.持有.装备.投石, undefined);
    assert.equal(r.战况.人物.沈砚.持有.物品.碎石.数量, 1);
  }
  wear(s, '武器二', '投石二', source);
  assert.throws(() => resolveRound(s, {}), /素材不足/);
});

test('普通攻击穿透武器导致完整度归零，仍保留装备，后续无法点名用它攻击', () => {
  const s = sample();
  wear(s, '武器一', '断剑', { 完整度: 1, 攻击动作: { 近身: '斩' } });
  s.参战.顾青.格挡策略 = '优先武器一';
  const r = resolveRound(s, { 秦烈: { 主要: { ...example.指令.秦烈.主要, 目标: '顾青' } } }, { 骰序: [17, 7, 17] });
  assert.equal(events(r, '伤害').length, 1);
  assert.equal(r.战况.参战.顾青.装备栏.武器一, undefined);
  assert.equal(r.战况.人物.顾青.持有.装备.断剑.完整度, 0);
  const next = resolveRound(r.战况, { 顾青: { 主要: { 类型: '攻击', 方式: '近身', 目标: '秦烈', 装备: '断剑' } } });
  assert.equal(events(next, '无效').length, 1);
  assert.equal(events(next, '伤害').length, 0);
});

test('咒术与御物可以破甲，咒术命中饰品也不会造成角色伤害', () => {
  const s = sample();
  wear(s, '饰品一', '玉佩');
  s.人物.秦烈.持有.功法.push('art_003');
  s.人物.秦烈.技艺.战斗类.咒法 = 500;
  for (const method of [{ 方式: '咒术', 功法: 'art_003', 装备: undefined }, { 方式: '御物', 功法: 'art_008' }]) {
    const r = strike(s, { ...method, 目标位置: '饰品一' }, [20, 7]);
    assert.equal(events(r, '命中')[0].目标类型, '装备');
    assert.equal(events(r, '破甲')[0].防具, '玉佩');
    unharmed(s, r);
  }
});
