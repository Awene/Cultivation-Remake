import { test } from 'node:test';
import assert from 'node:assert/strict';
import inventory from './inventory.json' with { type: 'json' };
import example from './example.json' with { type: 'json' };
import cards from './effect-examples.json' with { type: 'json' };
import { resolveRound } from './round.mjs';
import { 本物品售价 } from './rules.mjs';
import { 校验触发效果 } from './triggers.mjs';
import { 校验功法 } from './arts.mjs';
import { 生成装备, 登记装备 } from '../equipment/generate.mjs';

const sample = () => structuredClone(example.战况);
const src = n => structuredClone(cards['T' + String(n).padStart(2, '0')]);
const spec = n => src(n).触发效果[0];
const events = (r, name) => r.战报.filter(x => x.事件 === name);
const triggered = r => events(r, '触发').map(e => e.时机);
const states = (r, n = '顾青') => r.战况.人物[n].资源池.战斗状态;
const status = (名称, 层数 = 1) => ({ 名称, 层数, 来源: '测试', 效果: {} });
const strike = { 类型: '攻击', 方式: '近身', 装备: '斩岩剑', 功法: 'art_002', 目标: '顾青' };
const run = (s, changes = {}, 骰序 = [17, 2], others = {}) =>
  resolveRound(s, { 秦烈: { 主要: { ...strike, ...changes } }, ...others }, { 骰序, 种子: 1 });
function wear(s, owner, ...effects) {
  s.人物[owner].持有.装备.玉佩 = { 类型: '饰品', 五行精华: { 金: 0, 木: 1, 水: 1, 火: 0, 土: 0 },
    完整度: 100, 触发效果: effects.map(e => typeof e === 'number' ? spec(e) : e) };
  s.参战[owner].装备栏.饰品一 = '玉佩';
}
function weapon(s, ...ids) {
  s.人物.秦烈.持有.装备.斩岩剑.触发效果 = ids.map(spec);
}
function use(s, effects, target, n = '顾青') {
  s.人物[n].持有.物品.符 = { 类型: '消耗品', 形式: effects.驱散 ? '丹药' : '符箓', 数量: 1, 效果: effects };
  return resolveRound(s, { [n]: { 额外: { 类型: '使用', 物品: '符', 目标: target } } });
}
const reject = { 类型: '跳过' };
const guard = { 类型: '保护', 目标: '沈砚' };

test('40 个词条示例可以直接读入，未知事件或错误的操作组合被拒绝', () => {
  assert.equal(Object.keys(cards).length, 40);
  for (const [id, d] of Object.entries(cards)) {
    校验触发效果(d.触发效果);
    if (d.特殊效果) {
      const slot = id === 'T12' || id === 'T29' ? 'art_001' : 'art_002';
      校验功法({ ...sample().功法库[slot], 品质: '地', ...d });
    }
  }
  assert.throws(() => 校验触发效果([{ 触发: '失效', 获得护盾: 1 }]), /无效/);
  assert.throws(() => 校验触发效果([{ 触发: '轮末', 引爆: {} }]), /无效/);
});

test('T06、T07、T08 条件判断只在真正使用本件和对应意图时生效', () => {
  const s = sample();
  weapon(s, 6, 7, 8);
  assert.deepEqual(triggered(run(s)), []);
  s.人物.秦烈.资源池.气血损失 = 14;
  const head = run(s, { 类型: '精准', 部位: '头部' });
  assert.equal(events(head, '命中')[0].攻加值, 13);
  assert.equal(events(head, '伤害')[0].攻击, 16);
  assert.deepEqual(triggered(head), ['出招时', '命中判定前']);
  const broken = run(s, { 类型: '破甲', 目标装备: '旧藤盔' });
  assert.ok(triggered(broken).includes('扣完整度前'));
  weapon(s, 6);
  assert.ok(events(broken, '破甲')[0].损失 > events(run(s, { 类型: '破甲', 目标装备: '旧藤盔' }), '破甲')[0].损失);
  assert.deepEqual(triggered(run(s, { 装备: null })), []);
});

test('T09 徒手暴击，T10 只提高微型集群的范围', () => {
  const s = sample(), art = s.功法库.art_002;
  Object.assign(art, src(9));
  assert.ok(Math.abs(events(run(s, { 装备: null }, [20, 2]), '伤害')[0].暴击倍率 - 1.8) < 1e-9);
  assert.deepEqual(triggered(run(s, {}, [20, 2])), []);
  Object.assign(art, src(10));
  art.基础数值 = { 伤害: 1, 穿透: 0, 灵穿: 0, 攻击范围: 2 };
  const { 资源池, ...人物模板 } = s.人物.顾青;
  人物模板.体型 = '微型';
  s.集群 = { 飞虫: { 数量: 4, 人物模板, 参战模板: s.参战.顾青, 资源池: { 气血损失: 0, 灵气损失: 0 } } };
  assert.equal(events(run(s, { 目标: '飞虫' }), '范围')[0].攻击范围, 3);
  assert.equal(events(run(s), '范围')[0].攻击范围, 2);
});

test('T14 格挡未被穿透才蓄力，T15 只奖励有效闪避', () => {
  const s = sample(), g = s.人物.顾青;
  g.持有.装备.盾 = { 类型: '武器', 攻击动作: { 近身: '盾击' },
    五行精华: { 金: 1, 木: 18, 水: 10, 火: 0, 土: 8 }, ...src(14) };
  s.参战.顾青.装备栏.武器一 = { 名称: '盾', 参与防守: true };
  assert.equal(run(s, {}, [17, 2, 20]).轮后.顾青.蓄力, 1);
  g.持有.装备.盾.五行精华.木 = 0;
  s.参战.顾青.格挡策略 = '优先武器一';
  assert.equal(run(s, {}, [17, 2, 20]).轮后.顾青.蓄力, 0);
  wear(s, '顾青', 15);
  assert.ok(triggered(run(s, {}, [2, 20])).includes('闪避后'));
  assert.deepEqual(triggered(run(s, {}, [1, 20])), []);
});

test('T17 续命玉按场次计，存读档和换轮不补次数，切磋和留手不耗次数', () => {
  const s = sample();
  wear(s, '顾青', 17);
  s.人物.顾青.资源池.气血损失 = 18;
  const a = run(s);
  assert.equal(a.轮后.顾青.气血, 1);
  assert.equal(a.轮后.顾青.离场, undefined);
  assert.equal(run(JSON.parse(JSON.stringify(a.战况))).轮后.顾青.离场, '死亡');
  assert.equal(run(s, { 类型: '留手' }).轮后.顾青.离场, '落败');
  s.类型 = '切磋';
  assert.equal(events(run(s), '保命').length, 0);
});

test('T18 反伤与吸血均按穿过护盾的实扣气血算，反伤不会相互触发', () => {
  const s = sample(), pool = s.人物.顾青.资源池;
  wear(s, '顾青', 18);
  wear(s, '秦烈', 18, { 触发: '造成气血伤害后', 吸血: '50%' });
  pool.战斗状态 = [status('护盾', 7)];
  const r = run(s);
  assert.equal(events(r, '护盾')[0].吸收, 7);
  assert.equal(events(r, '伤害')[0].实扣气血, 4);
  assert.deepEqual(events(r, '反伤').map(e => e.实扣), [1]);
  pool.战斗状态[0].层数 = 100;
  const b = run(s);
  assert.deepEqual(triggered(b), []);
  assert.equal(states(b)[0].层数, 89);
});

test('T19 替人承伤后才获护盾，T20 装备归零后能读取损坏前的词条', () => {
  const s = sample();
  wear(s, '顾青', 19);
  const a = run(s, { 目标: '沈砚' }, [17, 2], { 顾青: { 主要: guard } });
  assert.equal(states(a).find(x => x.名称 === '护盾').层数, 5);
  assert.equal(events(a, '护盾').length, 0);
  Object.assign(s.人物.顾青.持有.装备.旧藤盔, src(20), { 完整度: 1 });
  const b = run(s, { 类型: '精准', 部位: '头部' });
  assert.ok(states(b, '秦烈').some(x => x.名称 === '眩晕'));
  assert.equal(b.战况.人物.顾青.持有.装备.旧藤盔.完整度, 0);
  s.人物.顾青.资源池.气血损失 = b.轮前.顾青.气血 - 1;
  const c = run(s, { 类型: '精准', 部位: '头部' });
  assert.ok(c.战况.参战.顾青.离场);
  assert.ok(states(c, '秦烈').some(x => x.名称 === '眩晕'));
});

test('T24 满足条件直接追加层数，T25 取本招之前的灼烧，T30 减免周期损失', () => {
  const s = sample(), p = s.人物.顾青;
  p.属性.根骨 = 100;
  p.运转功法.护体 = null;
  p.资源池.战斗状态.push(status('灼烧', 3));
  Object.assign(s.人物.秦烈.持有.装备.斩岩剑, src(2));
  Object.assign(s.功法库.art_002, src(25));
  wear(s, '秦烈', 24);
  wear(s, '顾青', 30);
  const a = run(s);
  assert.equal(events(a, '伤害')[0].攻击, 14);
  assert.equal(events(a, '状态')[0].层数, 5);
  assert.equal(events(a, '周期')[0].变化, -10);
  wear(s, '秦烈', { ...spec(24), 条件: { 状态: '中毒' } });
  const b = run(s);
  assert.equal(events(b, '状态')[0].层数, 4);
  assert.ok(!triggered(b).includes('施加状态前'));
  assert.throws(() => 校验触发效果([{ ...spec(24), 概率: 50 }]), /无效/);
  assert.throws(() => 校验触发效果([{ 触发: '格挡成功后', 获得蓄力: 1, 恢复气血: 3 }]), /无效/);
});

test('T24 同一招的武器和功法都附灼烧，只强化第一份附效，范围内各命中者共享该结果', () => {
  const s = sample();
  s.人物.顾青.属性.根骨 = 100;
  s.人物.顾青.运转功法.护体 = null;
  Object.assign(s.人物.秦烈.持有.装备.斩岩剑, src(2));
  const art = s.功法库.art_002;
  art.特殊效果 = [{ 触发: '命中后', 施加状态: '灼烧' }];
  wear(s, '秦烈', 24);
  const single = run(s);
  assert.deepEqual(events(single, '状态').map(x => x.层数), [2, 3]);
  assert.deepEqual(triggered(single), ['施加状态前']);
  art.基础数值 = { 伤害: 1, 穿透: 0, 灵穿: 0, 攻击范围: 2 };
  s.参战.顾青.集群 = s.参战.沈砚.集群 = '守卫';
  s.人物.沈砚 = structuredClone(s.人物.顾青);
  s.参战.沈砚.装备栏 = {};
  const multiple = run(s, {}, [17, 2, 17, 2]);
  assert.deepEqual(events(multiple, '状态').map(x => x.层数), [2, 3, 2, 3]);
  assert.deepEqual(triggered(multiple), ['施加状态前']);
});

test('T26 只返还真实消耗的蓄力，T27 阻止中毒不会撤销伤害', () => {
  const s = sample(), p = s.人物.秦烈;
  wear(s, '秦烈', 26);
  wear(s, '顾青', 27);
  Object.assign(s.功法库.art_002, src(3));
  p.资源池.战斗状态.push(status('蓄力', 2));
  p.持有.装备.斩岩剑.效果 = { 附加状态: '中毒' };
  Object.assign(s.状态库, src(23).状态库);
  const a = run(s);
  assert.equal(events(a, '恢复')[0].实回, 2);
  assert.equal(events(a, '伤害').length, 1);
  assert.deepEqual(a.轮后.顾青.状态, []);
  assert.equal(events(a, '周期').length, 0);
});

test('T28 达到阈值后消耗实际层数引爆一次，T29 只有驱散才转化为蓄力', () => {
  const s = sample(), p = s.人物.顾青;
  Object.assign(s.功法库.art_002, src(28), { 品质: '地' });
  p.运转功法.护体 = null;
  p.资源池.战斗状态.push(status('灼烧', 2));
  const a = run(s);
  assert.equal(events(a, '引爆消耗')[0].层数, 3);
  assert.deepEqual(events(a, '追加伤害').map(e => e.攻击), [6]);
  assert.equal(events(a, '周期').length, 0);
  p.运转功法.护体 = 'art_001';
  Object.assign(s.功法库.art_001, src(29));
  p.资源池.常规状态.push(status('中毒', 6));
  wear(s, '顾青', { 触发: '轮末', 驱散: { 等级: '弱', 状态: '中毒', 层数: 2 } });
  const b = run(s, reject);
  assert.equal(b.轮后.顾青.蓄力, 2);
  assert.equal(b.战况.人物.顾青.资源池.常规状态.find(x => x.名称 === '中毒').层数, 3);
});

test('T34 估价只取本件，T36 对方半血以下才增加俘获分', () => {
  assert.equal(本物品售价(100, { ...src(34), 完整度: 0 }), 125);
  assert.equal(本物品售价(100, {}), 100);
  const s = sample();
  weapon(s, 36);
  s.人物.顾青.资源池.气血损失 = 10;
  assert.deepEqual(triggered(run(s, { 类型: '俘获' })), []);
  s.人物.顾青.资源池.气血损失++;
  const a = run(s, { 类型: '俘获' });
  weapon(s);
  const b = run(s, { 类型: '俘获' });
  assert.equal(events(a, '俘获')[0].攻分 - events(b, '俘获')[0].攻分, 5);
});

function petScene() {
  const s = sample(), p = s.人物.顾青;
  p.出战配置 = { 类别: '灵兽', 名称: '小青' };
  p.持有.灵兽 = { 小青: {
    数量: 1, 种族: '灵猿', 体型: '中型', 寿元: { 年龄: 7, 寿命: 120 },
    修炼进度: { 大境界: '炼气', 小境界: '前期', 修炼进度: 21 },
    属性: { 悟性: 5, 根骨: 10, 气感: 8, 机敏: 5, 神魂: 4 }, 特长: ['御物', '炼体'],
    天然攻击: { 名称: '爪击', 五行精华: { 金: 2, 木: 0, 水: 0, 火: 0, 土: 1 } },
    天然防御: { 名称: '皮毛', 五行精华: { 金: 0, 木: 0, 水: 0, 火: 0, 土: 4 } },
    技能: ['art_002'], 资源池: { 气血损失: 0, 灵气损失: 0 },
  } };
  p.持有.傀儡 = { 战傀: {
    数量: 1, 大境界: '炼气', 品质: '凡', 体型: '中型', 五行精华: { 金: 4, 木: 10, 水: 0, 火: 1, 土: 0 },
    灵气容量: 10, 技能: ['art_002'], 资源池: { 结构损失: 6, 灵气损失: 0 },
  } };
  return s;
}

test('生成的幡装备后强化出战灵兽，鬼魂和炼尸共用灵兽结算，傀儡和未装备的幡不触发', () => {
  function 试幡(种族,关键词,装备=true) {
    const s=petScene(), p=s.人物.顾青;
    const 幡=生成装备({L:1,Q:3,子类:'幡类',名称:'万魂幡',关键词},{随机:()=>0.13});
    p.持有.装备.幡=登记装备(s.物品库??={},'试验幡',幡);
    if (装备) s.参战.顾青.装备栏.武器一='幡';
    p.资源池.灵气损失=6;
    if (种族==='傀儡') {
      p.出战配置={类别:'傀儡',名称:'战傀'};
      return resolveRound(s,{});
    }
    p.持有.灵兽.小青.种族=种族;
    return resolveRound(s,{小青:{主要:{类型:'攻击',方式:'近身',目标:'秦烈'}}},{骰序:[17,2]});
  }
  const 进攻=['灵宠增伤','灵兽加速'], 对照=试幡('鬼魂',进攻,false), a=试幡('鬼魂',进攻);
  assert.deepEqual(triggered(对照),[]);
  assert.ok(events(a,'伤害')[0].实扣气血>events(对照,'伤害')[0].实扣气血);
  assert.ok(a.轮前.小青.遁速>对照.轮前.小青.遁速);
  assert.deepEqual(states(a,'小青').map(x=>x.层数),[1,1]);
  assert.deepEqual(states(a),[]);
  const b=试幡('炼尸',['灵兽减伤','灵宠回灵']);
  assert.match(states(b,'小青')[0].效果.受伤倍率,/^-/);
  assert.ok(b.轮后.顾青.灵气>b.轮前.顾青.灵气);
  assert.deepEqual(triggered(试幡('傀儡',进攻)),[]);
});

test('T37、T38 出战只加速灵兽，灵兽造成伤害为主人回灵，收回触发一次', () => {
  const s = petScene();
  s.人物.顾青.资源池.灵气损失 = 6;
  wear(s, '顾青', 37, 38, { 触发: '收回后', 恢复灵气: 1 });
  const r = resolveRound(s, { 小青: { 主要: { 类型: '攻击', 方式: '近身', 目标: '秦烈' } } }, { 骰序: [17, 2] });
  assert.equal(states(r, '小青')[0].显示名, '疾驰');
  assert.deepEqual(states(r), []);
  assert.equal(r.轮后.顾青.灵气 - r.轮前.顾青.灵气, 3);
  const b = resolveRound(r.战况, { 顾青: { 额外: { 类型: '收回' } } });
  assert.deepEqual(triggered(b), ['收回后']);
});

test('T38 灵兽本招落空，蓄力引发的追加伤害仍给主人回灵', () => {
  const s = petScene();
  const p = s.人物.顾青;
  p.资源池.灵气损失 = 6;
  wear(s, '顾青', 38);
  p.持有.灵兽.小青.外装 = { 护甲: {
    名称: '雷甲', 类型: '外套', 完整度: 100, 五行精华: { 金: 0, 木: 0, 水: 1, 火: 0, 土: 0 },
    触发效果: [{ 触发: '获得蓄力后', 追加伤害: { 名称: '落雷', 五行: '木', 伤害: 5 } }],
  } };
  Object.assign(s.功法库.art_002, src(21));
  const r = resolveRound(s, { 小青: { 主要: { 类型: '攻击', 方式: '近身', 功法: 'art_002', 目标: '秦烈' } } }, { 骰序: [1, 20] });
  assert.equal(events(r, '命中')[0].结果, '未命中');
  assert.equal(events(r, '追加伤害').length, 1);
  assert.equal(r.轮后.顾青.灵气 - r.轮前.顾青.灵气, 3);
});

test('T39 修复实际出战的傀儡，未出战时不扣道具，不能修复其他单位', () => {
  const s = petScene();
  assert.equal(events(use(s, src(39).效果), '物品').length, 0);
  s.人物.顾青.出战配置 = { 类别: '傀儡', 名称: '战傀' };
  assert.equal(events(use(s, src(39).效果, '秦烈'), '物品').length, 0);
  const r = use(s, src(39).效果);
  assert.equal(events(r, '修复结构')[0].修复, 5);
  assert.equal(r.战况.人物.战傀.资源池.气血损失, 1);
  assert.equal(r.战况.人物.顾青.持有.物品.符, undefined);
});

test('T40 只减免对应的环境，轮内第二次用完次数，环境伤害后可以触发回灵', () => {
  const s = sample();
  wear(s, '顾青', 40, { 触发: '环境伤害后', 恢复灵气: 2 });
  s.环境伤害 = ['落石', '雷暴', '雷暴'].map(名称 => ({ 名称, 大境界: '炼气', 目标: ['顾青'], 部位: '上身' }));
  const r = resolveRound(s, {});
  assert.deepEqual(events(r, '环境伤害').map(x => x.总伤), [3, 1, 3]);
  assert.equal(events(r, '恢复').length, 1);
});

test('A10 补充同强度的剩余次数，强驱散清除控制，弱驱散保留控制和专用状态', () => {
  const s = sample(), pool = s.人物.顾青.资源池;
  pool.战斗状态.push({ ...status('强化', 2, { 伤害: '+20%' }), 类型: '强化', 显示名: '战意' }, status('缴械', 2), status('护盾', 4));
  pool.常规状态.push(status('中毒', 5));
  const cleanse = { 触发: '轮末', 驱散: { 等级: '弱', 状态: '全部', 层数: '全部' } };
  wear(s, '顾青', { 触发: '轮末', 补充状态: { 状态: '战意', 层数: 2 } }, cleanse);
  const r = resolveRound(s, {});
  assert.deepEqual(states(r).map(e => e.层数), [3, 1, 4]);
  assert.deepEqual(r.战况.人物.顾青.资源池.常规状态, []);
  cleanse.驱散.等级 = '强';
  assert.deepEqual(states(resolveRound(s, {})).map(e => e.名称), ['强化', '护盾']);
});

test('A15 队友转毒只转移实际层数，避免重复扣除或触发驱散', () => {
  const s = sample();
  s.人物.沈砚.资源池.常规状态.push(status('中毒', 4));
  const item = { 代受状态: { 状态: '中毒', 层数: 3 } };
  assert.equal(events(use(s, item, '秦烈'), '物品').length, 0);
  const r = use(s, item, '沈砚');
  assert.equal(r.轮前.沈砚.气血 - r.轮后.沈砚.气血, 1);
  assert.equal(r.轮前.顾青.气血 - r.轮后.顾青.气血, 3);
  assert.equal(events(r, '驱散').length, 0);
});

test('A16 先按标价结算减耗，再转换费用。付不起时不计触发，燃血另扣', () => {
  const s = sample();
  wear(s, '秦烈', { 触发: '支付前', 转耗: { 从: '灵气', 到: '气血', 比例: '50%', 倍率: 2 } });
  const a = run(s, { 燃血: true });
  assert.deepEqual(events(a, '消耗')[0].消耗, { 气血: 2, 灵气: 1, 寿命: 1 });
  s.人物.秦烈.资源池.气血损失 = 16;
  const b = run(s);
  assert.deepEqual(triggered(b), []);
  assert.equal(events(b, '消耗').length, 0);
});

test('共享物品库里的武器按所选实例转耗，驱散参数错误时拒绝结算', () => {
  const s = structuredClone(inventory.战况);
  Object.assign(s.物品库.sword, { 消耗: '灵气: 4', 触发效果: [
    { 触发: '支付前', 转耗: { 从: '灵气', 到: '气血', 比例: '50%', 倍率: 1 } },
  ] });
  const r = run(s, { 装备: 'eq_05', 功法: undefined });
  assert.deepEqual(events(r, '消耗')[0].消耗, { 气血: 2, 灵气: 2, 寿命: 0 });
  const p = sample();
  p.人物.顾青.资源池.常规状态.push(status('中毒', 4));
  const clean = use(p, { 驱散: { 等级: '弱', 状态: '中毒', 层数: '全部' } });
  assert.equal(events(clean, '驱散').length, 1);
  assert.throws(() => use(sample(), { 驱散: { 等级: '弱', 状态: '中毒', 层数: -1 } }), /无效/);
});

test('战斗、轮次、入场及离场事件分开计数，读档不重复触发战斗开始', () => {
  const s = sample();
  wear(s, '沈砚', ...['战斗开始', '入场', '轮初', '轮末', '队友离场后', '战斗结束'].map(触发 => ({ 触发, 恢复灵气: 1 })));
  const a = resolveRound(s, {});
  assert.deepEqual(triggered(a), ['入场', '战斗开始', '轮初', '轮末']);
  const b = run(a.战况, { 类型: '俘获' }, [20, 1]);
  assert.deepEqual(triggered(b), ['轮初', '队友离场后', '轮末']);
  wear(b.战况, '秦烈', { 触发: '战斗结束', 恢复灵气: 1 });
  const c = resolveRound(b.战况, { 沈砚: { 主要: reject, 额外: { 类型: '逃跑' } } }, { 骰序: [20, 1] });
  assert.ok(c.战况.结束);
  assert.ok(triggered(c).includes('战斗结束'));
});

test('阵法结成、被攻击与耗尽，按实际事件触发', () => {
  const s = sample();
  s.阵法 = { 山门: { 功法: 'art_006', 灵气: 19, 已结阵: false, 维持者: ['顾青'] } };
  wear(s, '顾青', ...['阵法结成后', '阵法受击后', '阵法消散后'].map(触发 => ({ 触发, 恢复灵气: 1 })));
  const a = resolveRound(s, { 顾青: { 额外: { 类型: '结阵', 功法: 'art_006' } } });
  assert.deepEqual(triggered(a), ['阵法结成后']);
  Object.values(a.战况.阵法)[0].灵气 = 1;
  const b = run(a.战况, { 目标类型: '阵法' });
  assert.deepEqual(triggered(b), ['阵法受击后', '阵法消散后']);
});

test('特殊对抗仅在成功后触发，护卫拦截主动破甲不会收到代受伤害奖励', () => {
  const s = sample();
  wear(s, '秦烈', { 触发: '干扰成功后', 恢复灵气: 1 });
  wear(s, '顾青', { 触发: '保护拦截后', 获得蓄力: 1 }, 19);
  assert.deepEqual(triggered(run(s, { 类型: '干扰' }, [20, 1])), ['干扰成功后']);
  assert.deepEqual(triggered(run(s, { 类型: '干扰' }, [1, 20])), []);
  s.人物.沈砚.持有.装备.帽 = structuredClone(s.人物.顾青.持有.装备.旧藤盔);
  s.参战.沈砚.装备栏.头部 = '帽';
  const r = run(s, { 类型: '破甲', 目标: '沈砚', 目标装备: '帽' }, [], { 顾青: { 主要: guard } });
  assert.deepEqual(triggered(r), ['保护拦截后']);
});
