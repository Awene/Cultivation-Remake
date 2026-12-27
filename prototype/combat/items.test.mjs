import { test } from 'node:test';
import assert from 'node:assert/strict';
import sample from './inventory.json' with { type: 'json' };
import { 物品定义, 读取物品 } from './items.mjs';
import { resolveRound } from './round.mjs';
import { 结算战斗 } from './session.mjs';
import { 生成装备 } from '../equipment/generate.mjs';

const scene = () => structuredClone(sample.战况);
const run = (s, orders) => resolveRound(s, orders, { 骰序: [20, 1] });
const event = (r, key) => r.战报.find(e => e.事件 === key);
const use = 物品 => ({ 顾青: { 额外: { 类型: '使用', 物品 } } });
const hit = target => ({ 秦烈: { 主要: { 类型: '破甲', 目标: '顾青', ...target } } });

test('突破专用丹药不能按战斗丹药消耗，拒绝混入战斗主效', () => {
  for (const 效果 of [{突破强度:10},{突破门槛:'筑基'},{突破辅助:30}]) {
    const s = scene();
    s.物品库.pill = {名称:'试算丹',描述:'',类型:'消耗品',形式:'丹药',大境界:'筑基',品质:'凡',效果};
    assert.doesNotThrow(()=>物品定义(s.物品库,'pill'));
    const before = s.人物.顾青.持有.物品.pill;
    const r = run(s, use('pill'));
    assert.equal(r.战况.人物.顾青.持有.物品.pill,before);
    s.物品库.pill.效果.恢复气血 = 1;
    assert.throws(()=>物品定义(s.物品库,'pill'),/突破丹药/);
  }
});

test('下身只结算最外一件，裙子损坏后下一击才轮到袜装', () => {
  const first = run(sample.战况, sample.指令);
  const { 顾青, 秦烈 } = first.战况.人物;
  assert.equal(顾青.持有.装备.eq_03.完整度, 0);
  assert.equal(顾青.持有.装备.eq_04.完整度, 100);
  assert.match(event(first, '破甲').文本, /青罗裙/);
  assert.equal(first.战况.参战.顾青.装备栏.下装, undefined);
  assert.equal(顾青.资源池.气血损失, 2);
  assert.equal(顾青.持有.物品.pill, 1);
  assert.equal(秦烈.持有.物品.pill, 1);
  const next = run(first.战况, hit({ 目标位置: '下身' }));
  assert.equal(event(next, '破甲').防具, 'eq_04');
  assert.equal(next.战况.人物.顾青.持有.装备.eq_04.完整度, 0);
  assert.deepEqual(next.战况.物品库, sample.战况.物品库);
  assert.equal(sample.战况.人物.顾青.持有.装备.eq_03.完整度, 100);
});

test('普通下身受击不叠算袜装，指定袜装破甲可跳过下装', () => {
  const s = scene();
  const r = run(s, { 秦烈: { 主要: { 类型: '精准', 方式: '近身', 部位: '下身', 目标: '顾青' } } });
  assert.deepEqual(r.战报.filter(x => x.事件 === '破甲').map(x => x.防具), ['eq_03']);
  assert.equal(event(r, '伤害').防具, null);
  const targeted = run(s, hit({ 目标位置: '袜装' }));
  assert.equal(event(targeted, '破甲').防具, 'eq_04');
  assert.equal(targeted.战况.人物.顾青.持有.装备.eq_03.完整度, 100);
});

test('同一模板的三把剑独立磨损，传递保留实例和完整度', () => {
  const r = run(scene(), hit({ 目标装备: 'eq_01' }));
  assert.equal(r.战况.人物.顾青.持有.装备.eq_01.完整度, 0);
  const { 战况 } = run(r.战况, { 顾青: { 额外: { 类型: '传递', 目标: '秦烈', 装备: 'eq_02' } } });
  assert.equal(战况.参战.顾青.装备栏.武器二, undefined);
  assert.equal(战况.人物.顾青.持有.装备.eq_02, undefined);
  assert.deepEqual(战况.人物.秦烈.持有.装备.eq_02, { 物品ID: 'sword', 完整度: 75 });
  assert.equal(战况.人物.秦烈.持有.装备.eq_05.完整度, 100);
  assert.deepEqual(战况.物品库, sample.战况.物品库);
});

test('跨轮存档只保留一份物品库，先手传递与后手消耗按 ID 扣账', () => {
  const { 人物, 功法库, 物品库, ...开战 } = scene();
  const 存档 = { 人物, 功法库, 物品库 };
  人物.顾青.战斗配装 = { 装备栏: 开战.参战.顾青.装备栏 };
  delete 开战.参战.顾青.装备栏;
  const r = 结算战斗(存档, { 秦烈: { 额外: { 类型: '传递', 目标: '顾青', 物品: 'pill' } }, ...use('pill') }, { 开战 });
  assert.equal(r.存档.人物.秦烈.持有.物品.pill, undefined);
  assert.equal(r.存档.人物.顾青.持有.物品.pill, 2);
  assert.equal(r.存档.战况.参战.顾青.装备栏.袜装, 'eq_04');
  assert.equal(Object.hasOwn(r.存档.战况, '物品库'), false);
  const next = 结算战斗(JSON.parse(JSON.stringify(r.存档)), use('pill'));
  assert.equal(next.存档.人物.顾青.持有.物品.pill, 1);
  assert.deepEqual(next.存档.物品库, 物品库);
  assert.equal(存档.人物.秦烈.持有.物品.pill, 1);
});

test('使用符箓走咒术结算，未指定有效目标时保留符箓和灵气', () => {
  const cast = 目标 => run(scene(), { 秦烈: { 额外: { 类型: '使用', 物品: 'fire', 目标 } } });
  const invalid = cast('路人').战况.人物.秦烈;
  assert.equal(invalid.持有.物品.fire, 1);
  assert.equal(invalid.资源池.灵气损失, 0);
  const r = cast('顾青');
  assert.equal(event(r, '命中').方式, '咒术');
  assert.equal(r.战况.人物.秦烈.持有.物品.fire, undefined);
  assert.equal(r.战况.人物.秦烈.资源池.灵气损失, 1);
});

test('用单轮样例开战后物品库保留，耗尽符箓的使用指令可在下轮自动改令', () => {
  const { 人物, 功法库, ...开战 } = scene();
  const orders = { 秦烈: { 额外: { 类型: '使用', 物品: 'fire', 目标: '顾青' } } };
  const first = 结算战斗({ 人物, 功法库 }, orders, { 开战, 骰序: [1, 20] });
  assert.deepEqual(first.存档.物品库, 开战.物品库);
  assert.equal(Object.hasOwn(first.存档.战况, '物品库'), false);
  const next = 结算战斗(first.存档, orders, { 自动战斗: '改令', 骰序: [1, 20] });
  assert.equal(event(next, '命中').装备, 'eq_05');
  assert.equal(event(next, '物品'), undefined);
  assert.equal(event(next, '无效'), undefined);
});

test('结阵拒绝附带背包物品，不扣灵气或库存', () => {
  const s = scene();
  const r = run(s, { 顾青: { 额外: { 类型: '结阵', 功法: 'art_006', 物品: 'pill' } } });
  assert.ok(event(r, '无效'));
  assert.equal(r.战况.阵法, undefined);
  assert.equal(r.战况.人物.顾青.资源池.灵气损失, 0);
  assert.deepEqual(r.战况.人物.顾青.持有, s.人物.顾青.持有);
});

test('阵器仅在装备后加强已学阵法，持有或卸下均不加成', () => {
  const s = scene();
  const cast = () => run(s, { 顾青: { 额外: { 类型: '结阵', 功法: 'art_006' } } }).战况;
  const amount = () => Object.values(cast().阵法)[0].灵气;
  const slot = s.参战.顾青.装备栏;
  s.人物.顾青.持有.装备.disk = { 物品ID: 'disk', 完整度: 100 };
  for (const key of ['阵法', '结阵注灵量']) {
    s.物品库.disk = 生成装备({ L: 1, Q: 4, 子类: '阵器', 关键词: [key] }, { 随机: () => 0 }).装备;
    assert.equal(amount(), 13);
    slot.武器二 = 'disk';
    assert.ok(amount() > 13, key);
    delete slot.武器二;
    assert.equal(amount(), 13);
  }
  slot.武器二 = 'disk';
  s.人物.顾青.持有.功法 = [];
  assert.equal(cast().阵法, undefined);
});

test('杂物、素材和典籍均不可直接使用，素材武器破甲只损失一份素材', () => {
  const s = scene();
  for (const key of ['note', 'ore', 'book']) {
    const r = run(s, use(key));
    assert.ok(event(r, '无效'));
    assert.deepEqual(r.战况.人物.顾青.持有, s.人物.顾青.持有);
  }
  s.物品库.stone = { ...s.物品库.sword, 名称: '矿石', 攻击动作: { 近身: '砸击' } };
  s.人物.顾青.持有.装备.rock = { 物品ID: 'stone', 来源: '素材', 素材ID: 'ore' };
  s.参战.顾青.装备栏.武器一 = 'rock';
  const p = run(s, hit({ 目标装备: 'rock' })).战况.人物.顾青;
  assert.equal(p.持有.装备.rock, undefined);
  assert.equal(p.持有.物品.ore, 1);
});

test('物品定义按类别收窄，功法、配方、纯文字典籍共用一种结构', () => {
  const { 物品库 } = scene();
  for (const key of Object.keys(物品库)) 物品定义(物品库, key);
  const check = (key, extra) => 物品定义({ [key]: { ...物品库[key], ...extra } }, key);
  assert.throws(() => check('pill', { 类型: '器物' }), /物品定义无效/);
  assert.throws(() => 读取物品({x:{类型:'器物',数量:1}}, 'x', {}), /物品定义无效/);
  assert.throws(() => check('pill', { 效果: { 突破成功率: 10 } }), /未知的丹药主效/);
  assert.throws(() => check('note', { 标签: ['信物'] }), /标签/);
  assert.throws(() => check('note', { 品质: '凡' }), /品质/);
  assert.throws(() => check('ore', { 效果: { 恢复气血: '3' } }), /效果/);
  assert.throws(() => check('sword', { 附带功法: 'art_006' }), /附带功法/);
  assert.throws(() => check('sword', { 完整度: 0 }), /完整度/);
  assert.throws(() => check('book', { 内容: { 功法ID: 'art_006', 配方ID: 'p' } }), /典籍/);
  assert.equal(check('book', { 内容: { 配方ID: 'p' } }).内容.配方ID, 'p');
  assert.throws(() => check('book', { 技艺值: 20 }), /技艺值/);
  delete 物品库.book.内容;
  assert.equal(物品定义(物品库, 'book').内容, undefined);
});
