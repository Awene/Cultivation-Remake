import test from 'node:test';
import assert from 'node:assert/strict';
import { 大境界 } from '../balance/prices.mjs';
import { 生成装备, 登记装备 } from '../equipment/generate.mjs';
import { 生成功法 } from '../arts/generate.mjs';
import { 读数, 命中, 伤害, 实战熟练度, 灵兽技艺, 傀儡参数, 阵法伤害 } from '../combat/rules.mjs';
import { 托管攻击 } from '../combat/autoplay.mjs';
import { resolveRound } from '../combat/round.mjs';
import example from '../combat/example.json' with { type: 'json' };
import { 判定取整, 技艺换算 } from './scales.mjs';

const event = (r, name) => r.战报.find(e => e.事件 === name);

test('同境专精从炼气到大乘保持相同相对命中分，徒手和破阵只放大一次', () => {
  for (let L = 1; L <= 8; L++) {
    const B = 10 ** L, T = B * 40, W = Math.round(B * Math.log(1.4));
    const 攻 = { L, 技艺: { 炼体: T, 阵法: T } }, 守 = { L, 遁速: B * 1.2, 常驻: [], 灵气: B };
    const hit = 命中(攻, 守, '近身', 0, 11, 10);
    assert.equal(hit.攻加值, L * 5 + 5);
    assert.equal(hit.守加值, L * 5 + 6);
    assert.equal(hit.结果, '未命中');
    const damage = 伤害({ 攻, 守, 方式: '近身' });
    assert.equal(damage.基础, Math.floor(B * 0.35) + W + Math.round(W * 0.3));
    assert.equal(阵法伤害({ 攻, 方式: '破阵' }, 99).结算伤害, B + W);
  }
});

test('六种技艺装备按物品境界定值，按穿戴者当前境界换算，不写回永久熟练度', () => {
  const p = structuredClone(example.战况.人物.秦烈);
  const 库 = {};
  for (const [k, ratio] of Object.entries({ 炼体: 10, 御物: 10, 咒法: 10, 神识: 10, 阵法: 12, 幻术: 20 })) {
    for (const L of [0, 1, 3, 8]) {
      const item = 生成装备({ L, Q: 0, 位置: '饰品', 关键词: [k] }, { 随机: () => 0.55 });
      const id = k + L, amount = 10 ** L * ratio;
      assert.equal(item.装备.效果[k], '+' + amount);
      assert.equal(item.词条[0].描述, k + '熟练度提高 ' + amount.toLocaleString('zh-CN') + ' 点。');
      p.持有.装备[id] = 登记装备(库, id, item);
      p.技艺.战斗类[k] = 25;
      p.修炼进度.大境界 = 大境界[L];
      const read = slot => 读数(p, { 装备栏: slot }, new Map(), 库).技艺[k];
      assert.equal(read({ 饰品一: id }), 25 + amount);
      p.修炼进度.大境界 = '大乘';
      assert.equal(read({ 饰品一: id }), 25 + amount);
      assert.equal(read({}), 25);
      assert.equal(p.技艺.战斗类[k], 25);
    }
  }
});

test('炼气期装备与心法对同一技艺取更强的固定加成，卸下装备后心法接替生效', () => {
  const p = structuredClone(example.战况.人物.秦烈);
  p.技艺.战斗类.炼体 = 400;
  const 库 = {}, 配置 = { 随机: () => 0.5 };
  const 饰品 = 生成装备({ L: 1, Q: 0, 位置: '饰品', 关键词: ['炼体'] }, 配置);
  p.持有.装备.腕串 = 登记装备(库, '腕串', 饰品);
  const { 功法 } = 生成功法({ L: 1, Q: 2, 类型: '心法', 关键词: ['炼体'] }, 配置);
  const 索引 = new Map([['心法甲', 功法]]);
  const 读取 = 装备栏 => 读数(p, { 装备栏 }, 索引, 库).技艺.炼体;
  p.运转功法 = { 心法: '心法甲' };
  assert.equal(读取({ 饰品一: '腕串' }), 500);
  assert.equal(读取({}), 475);
  p.运转功法 = {};
  assert.equal(读取({ 饰品一: '腕串' }), 500);
  assert.equal(读取({}), 400);
  assert.equal(p.技艺.战斗类.炼体, 400);
  p.技艺.战斗类.炼体 = 15;
  assert.equal(实战熟练度(p, '炼体', [{ 效果: { 炼体: '+12.5%' } }]), 17);
});

test('灵兽主副特长与傀儡品质影响熟练度，傀儡属性保持个位至十余点', () => {
  for (const L of [1, 3, 8]) {
    const 大 = 大境界[L], B = 10 ** L;
    const v = 灵兽技艺({ 大境界: 大 }, ['御物', '神识']);
    assert.deepEqual([v.御物, v.神识, v.炼体], [40 * B, 15 * B, 5 * B]);
    const values = [...'凡黄玄地天'].map(品质 => 傀儡参数({ 大境界: 大, 品质, 五行精华: { 木: B }, 灵气容量: B }));
    assert.deepEqual(values.map(x => x.技艺 / B), [15, 20, 25, 32, 40]);
    assert.deepEqual(values.map(x => x.属性值), [8, 9, 10, 11, 12]);
  }
});

test('对抗只进位净差，等量小数互相抵消，攻守原骰仍决定暴击与大失败', () => {
  assert.deepEqual(判定取整(10.4, 12.4, () => assert.fail()), [10, 12]);
  assert.deepEqual(判定取整(10.4, 12.6, () => 0.19), [10, 13]);
  assert.deepEqual(判定取整(10.4, 12.6, () => 0.21), [10, 12]);
  const actor = { L: 2, 技艺: { 炼体: 4000 } }, defender = { L: 2, 遁速: 122 };
  const attempt = (die, x) => 命中(actor, defender, '近身', 0, die, 10, undefined, undefined, () => x).结果;
  assert.equal(attempt(12, 0.09), '未命中');
  assert.equal(attempt(12, 0.11), '命中');
  assert.equal(attempt(20, 0.09), '暴击');
  assert.equal(attempt(1, 0.11), '未命中');
});

test('挣脱难度读取控制来源境界和伤势，来源丢失按同境结算', () => {
  const attempt = (source, hp, die) => {
    const s = structuredClone(example.战况);
    const p = s.人物.顾青;
    p.属性.神魂 = 10;
    p.资源池.气血损失 = 20 - hp;
    p.资源池.战斗状态.push({ 名称: '失能', 层数: 1, 来源: source, 效果: {} });
    s.人物.秦烈.修炼进度.大境界 = '筑基';
    return event(resolveRound(s, {}, { 骰序: [die] }), '挣脱');
  };
  assert.equal(attempt('顾青', 20, 8).成功, false);
  assert.equal(attempt('已离开', 20, 9).成功, true);
  assert.equal(attempt('秦烈', 20, 13).成功, false);
  assert.equal(attempt('秦烈', 20, 14).成功, true);
  assert.equal(attempt('秦烈', 10, 14).难度, 21);
  assert.equal(attempt('秦烈', 10, 14).成功, false);
});

test('托管用技艺威力比较招式，完整战斗相同种子可重放', () => {
  const v = { L: 3, 技艺: { 炼体: 100000, 咒法: 40000 }, 配装: { 进攻: [] }, 灵气: 2000, 常驻: [] };
  const 已学 = new Map([['火球', { 类型: '咒法', 基础数值: { 伤害: 500 } }]]);
  assert.equal(技艺换算(3, 40000).威力加值 + 500, 836);
  assert.equal(托管攻击('敌', v, 已学, {}).方式, '咒术');
  const s = structuredClone(example.战况);
  s.人物.秦烈.属性.机敏 = 11;
  const play = () => resolveRound(s, example.指令, { 种子: 513 });
  assert.deepEqual(play(), play());
});
