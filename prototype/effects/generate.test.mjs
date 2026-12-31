import test from 'node:test';
import assert from 'node:assert/strict';
import { 创建装备效果工具, 原装词条, 重算原装效果 } from './generate.mjs';
import { 模板, 查询效果, 附条件 } from './catalog.mjs';
import { 读取联动, 抽取权重 } from './profile.mjs';
import { 大境界 } from '../balance/prices.mjs';
import { 试招场景 } from '../balance/lineups.mjs';
import sample from '../combat/example.json' with { type: 'json' };
import { resolveRound } from '../combat/round.mjs';
import { 物品定义 } from '../combat/items.mjs';

const 环境 = { 类型: '武器', 境界: '炼气', 品质: '天', 随机: () => 0 };
const 工具 = extra => 创建装备效果工具({ ...环境, ...extra }).生成装备效果;
const 获取 = 名称 => 模板.find(x => x.名称 === 名称);
const 意图 = ['格挡', '气血', '蓄力'];
const 存档 = {
  人物: {
    林月: { 持有: { 功法: ['赤炎诀'] } },
    王五: { 持有: { 功法: ['藏锋'] }, 出战配置: { 类别: '灵兽', 名称: '小虎' } },
  },
  功法库: {
    赤炎诀: { 特殊效果: [{ 触发: '命中后', 施加状态: '灼烧' }] },
    藏锋: { 消耗蓄力: '全部' },
  },
};

test('精确生成只接受语义，拒绝直接、嵌套和文本内的强度', () => {
  const g = 工具();
  for (const key of ['数值', '预算', '投入', '概率', '限制', '层数', '次数', '额外百分比', '境界', '品质', '权重']) {
    assert.throws(() => g({ 效果: ['吸血'], [key]: 1000 }), /不接受字段/);
    assert.throws(() => g({ 效果: [{ 触发: '造成气血伤害后', 操作: '吸血', [key]: '1000%' }] }), /文字关键词/);
  }
  for (const value of ['吸血1000%', '1000％吸血', '吸血一千倍', '吸血+1', { 吸血: '1000%' }, 1000]) {
    assert.throws(() => g({ 效果: [value] }));
    assert.throws(() => g({ 核心效果: value }));
  }
  assert.throws(() => g({ 关键词: [{ 触发: '造成气血伤害后', 操作: '吸血' }] }), /文字关键词/);
  assert.throws(() => g({ 效果: ['吸血'], 倾向: '进攻' }), /精确生成/);
});

test('明确点名吸血就独享预算，不补词条', () => {
  const g = 工具({ 随机: () => assert.fail('精确模式调用了随机源'), 存档, 玩家名: '林月' });
  const r = g({ 效果: ['吸血'] });
  assert.equal(r.模式, '精确');
  assert.deepEqual(r.装备, { 触发效果: [{ 触发: '造成气血伤害后', 吸血: '21.42%' }] });
  assert.deepEqual(r, g({ 关键词: ['吸血'], 适配对象: '玩家' }));
  assert.deepEqual(r, g({ 效果: ['饮血'], 适配对象: '王五' }));
  assert.equal(工具({ 品质: '凡' })({ 效果: ['吸血'] }).装备.触发效果[0].吸血, '10%');
});

test('直接点名两个效果时顺序不影响强度', () => {
  assert.ok(查询效果({ 关键词: '落雷' }).some(x => x.名称 === '蓄力落雷'));
  const g = 工具();
  const r = g({ 关键词: ['格挡蓄力', '蓄力落雷'] });
  assert.deepEqual(r, g({ 效果: ['蓄力落雷', '格挡蓄力'] }));
  assert.equal(r.装备.触发效果[0].获得蓄力, 2);
  assert.equal(r.装备.触发效果[1].追加伤害.伤害, 3);
  assert.deepEqual(r.需外部提供, []);
  assert.deepEqual(g({ 效果: ['蓄力落雷'] }).需外部提供, ['蓄力']);
});

test('查询名称能直接用作关键词', () => {
  for (const { 名称, 类型 } of 模板) {
    const [result] = 查询效果({ 关键词: 名称 });
    assert.equal(result.名称, 名称);
    const g = 工具({ 类型: 类型[0] });
    assert.equal(g({ 关键词: [result.名称] }).词条[0].名称, 名称);
  }
});

function 试挡(装备, 损失, 种子 = 42) {
  const s = structuredClone(sample.战况), g = s.人物.顾青;
  g.资源池.气血损失 = 损失;
  g.持有.装备.盾 = { 类型: '武器', 攻击动作: { 近身: '盾击' },
    五行精华: { 金: 1, 木: 18, 水: 10, 火: 0, 土: 40 }, ...装备 };
  s.参战.顾青.装备栏.武器一 = { 装备ID: '盾', 参与防守: true };
  const 主要 = { 类型: '攻击', 方式: '近身', 装备: '斩岩剑', 功法: 'art_002', 目标: '顾青' };
  return resolveRound(s, { 秦烈: { 主要 } }, { 骰序: [17, 2, 20], 种子 });
}

test('同一组关键词可分成两条格挡操作，也可把蓄力用作回血的触发条件', () => {
  const g = 工具({ 品质: '地', 随机: () => 0.2 });
  const r = g({ 关键词: 意图 });
  assert.deepEqual(r, g({ 关键词: ['回血', '蓄力', '格挡成功'] }));
  assert.deepEqual(r.未匹配, []);
  assert.deepEqual(r.装备.触发效果, [
    { 触发: '格挡成功后', 获得蓄力: 1 }, { 触发: '格挡成功后', 恢复气血: 5 },
  ]);
  const q = 试挡(r.装备, 10);
  assert.equal(q.轮后.顾青.蓄力, 1);
  assert.equal(q.轮后.顾青.气血, 15);
  const chain = 工具({ 品质: '地', 随机: () => 0.55 })({ 关键词: 意图 });
  assert.deepEqual(试挡(chain.装备, 10).战报.filter(x => x.事件 === '触发').map(x => x.时机),
    ['格挡成功后', '获得蓄力后']);
  const single = 工具({ 品质: '玄', 随机: () => 0.55 })({ 关键词: 意图 });
  assert.deepEqual(single.未匹配, ['格挡']);
  assert.deepEqual(single.装备.触发效果, [{ 触发: '获得蓄力后', 恢复气血: 4 }]);
  assert.deepEqual(single.需外部提供, ['蓄力']);
});

test('低血限定在生成时低频附加，实战检查当前气血，换种子也不重掷', () => {
  const rolls = Array.from({ length: 100 }, (_, i) =>
    工具({ 随机: () => i / 100 })({ 关键词: ['格挡', '气血'] }));
  assert.equal(rolls.filter(r => r.词条.some(x => x.条件)).length, 10);
  const r = 工具({ 品质: '地' })({ 关键词: ['低血', '格挡', '气血'] });
  assert.deepEqual(r.装备.触发效果, [
    { 触发: '格挡成功后', 条件: { 自身气血低于: 30 }, 恢复气血: 12 },
  ]);
  for (const seed of [0, 1, 42, 1000]) {
    assert.equal(试挡(r.装备, 14, seed).轮后.顾青.气血, 6);
    assert.equal(试挡(r.装备, 15, seed).轮后.顾青.气血, 17);
  }
});

test('不同品质按操作占位，生成器不向战斗提交概率，双向联动需要外部启动', () => {
  for (const 品质 of ['凡', '黄', '玄', '地', '天']) {
    for (let i = 0; i < 100; i++) {
      const r = 工具({ 品质, 随机: () => i / 100 })({ 关键词: 意图 });
      assert.ok(r.预算.已用 <= r.预算.总额);
      assert.equal(r.词条.length, r.装备.触发效果.length);
      assert.ok(r.词条.length <= (['地', '天'].includes(品质) ? 2 : 1));
      for (const { 触发, 条件, ...action } of r.装备.触发效果) {
        assert.equal(Object.keys(action).length, 1);
        assert.ok(!('概率' in action));
      }
    }
  }
  const cycle = 工具()({ 关键词: ['蓄力回血', '回血蓄力'] });
  assert.deepEqual(cycle.需外部提供, ['蓄力或恢复气血']);
});

test('方向只改变随机权重，核心效果锁定，预算不足不替换指定项', () => {
  const g = 工具();
  assert.equal(g({}).模式, '随机');
  const r = g({ 核心效果: '吸血', 倾向: '进攻' });
  assert.equal(r.模式, '定向');
  assert.deepEqual(r.词条.map(x => x.名称), ['增伤', '吸血']);
  assert.equal(抽取权重(获取('增伤'), '进攻'), 3);
  assert.throws(() => 工具({ 品质: '玄' })({ 效果: ['吸血', '灼烧'] }), /最多/);
  assert.throws(() => 工具({ 品质: '凡', 类型: '饰品' })({ 核心效果: '保命' }), /查询效果/);
  assert.throws(() => 工具({ 类型: '饰品' })({ 效果: ['强驱散', '眩晕'] }), /预算不足/);
  assert.throws(() => g({ 效果: ['吸血', '饮血'] }), /重复/);
  assert.throws(() => g({ 效果: ['反伤'] }), /不适用/);
  assert.throws(() => g({ 效果: ['永生'] }), /查询效果/);
});

test('省略适配对象保持基础权重，不依赖存档，也能抽到只有引爆的商品', () => {
  const g = 工具({ 存档: { get 人物() { assert.fail('不应读取人物'); } }, 品质: '玄' });
  assert.equal(g({}).模式, '随机');
  for (const t of 模板) assert.equal(抽取权重(t), 1);
  // 先固定为普通装备，随后单独扫描正面候选的分布。
  const 抽 = (随机, 适配对象) => {
    let first = true;
    return 工具({ 品质: '玄', 存档, 玩家名: '林月', 随机: () => {
      if (!first) return 随机();
      first = false;
      return 0;
    } })({ 适配对象 });
  };
  const 统计 = 人物 => Array.from({ length: 500 }, (_, i) => 抽(() => i / 500, 人物))
    .filter(x => x.词条[0].名称 === '引爆灼烧').length;
  assert.ok(统计() > 0);
  assert.ok(统计('玩家') > 统计());
  assert.equal(统计('林月'), 统计('玩家'));
  assert.throws(() => g({ 适配对象: '' }), /姓名/);
  assert.throws(() => 抽(() => 0, '不存在'), /找不到/);
});

test('仅关联目标人物，联动可以补充来源或利用已有来源', () => {
  const before = structuredClone(存档);
  const 林 = 读取联动('玩家', { 玩家名: '林月', 存档 });
  const 王 = 读取联动('王五', { 存档 });
  const w = (name, profile) => 抽取权重(获取(name), undefined, profile);
  assert.equal(w('引爆灼烧', 林), 3);
  assert.equal(w('引爆灼烧', 王), 1);
  assert.equal(w('格挡蓄力', 王), 3);
  assert.equal(w('消耗蓄力回灵', 王), 3);
  assert.equal(w('灵兽回灵', 王), 3);
  assert.deepEqual(存档, before);
});

test('读取已穿戴的物品库装备，战中优先当前装备栏，忽略未穿戴的物品', () => {
  const p = { 战斗配装: { 装备栏: { 武器一: { 装备ID: '刀' } } },
    持有: { 装备: { 刀: { 物品ID: '血刀', 完整度: 100 }, 盾: 工具()({ 效果: ['格挡蓄力'] }).装备 } } };
  const s = { 人物: { 甲: p }, 物品库: { 血刀: { 名称: '血刀', 描述: '', 大境界: '炼气', 品质: '天', 类型: '武器',
    ...工具()({ 效果: ['吸血'] }).装备 } } };
  const profile = () => 读取联动('甲', { 存档: s }).提供;
  assert.deepEqual([...profile()], ['恢复气血']);
  s.战况 = { 参战: { 甲: { 装备栏: { 武器一: '盾' } } } };
  assert.deepEqual([...profile()], ['蓄力']);
});

test('装备模板在各境界均能按价生成，额外率仅由生成程序传入', () => {
  for (const 境界 of 大境界) for (const t of 模板) {
    const g = 工具({ 境界, 类型: t.类型[0] });
    let r;
    try { r = g({ 效果: [t.名称] }); }
    catch (e) {
      if (境界 === '凡人' && e.message.includes('预算不足')) continue;
      throw e;
    }
    assert.ok(r.预算.已用 > 0 && r.预算.已用 <= r.预算.总额);
    const item = { 名称: '测试', 描述: '', 大境界: 境界, 品质: '天', 类型: t.类型[0], ...r.装备 };
    物品定义({ item }, 'item');
  }
  for (const 额外百分比 of [-25, 0, 30]) {
    const r = 工具({ 额外百分比 })({ 效果: ['吸血', '灼烧'] });
    assert.equal(r.预算.总额, 30 * (1 + 额外百分比 / 100));
    assert.ok(r.预算.已用 <= r.预算.总额);
  }
});

function 试打(效果, extra) {
  const { 装备 } = 工具(extra)({ 效果 });
  const { 战况, 指令 } = 试招场景({ 武器: 装备 }, {});
  战况.人物.试招者.资源池.气血损失 = 8;
  战况.人物.试招者.技艺.战斗类.炼体 = 500; // W = 4，恰好造成 10 点伤害，触发 10% 吸血
  const plan = 指令(战况);
  plan.对手 = { 主要: { 类型: '跳过' } };
  return resolveRound(战况, plan, { 骰序: [14, 6] });
}

test('生成的吸血按实际伤害回血，可再触发蓄力', () => {
  const { 战报 } = 试打(['吸血'], { 品质: '凡' });
  assert.equal(战报.find(x => x.事件 === '伤害').实扣气血, 10);
  assert.equal(战报.find(x => x.事件 === '吸血').实回气血, 1);
  assert.ok(试打(['吸血', '回血蓄力']).战报.some(x => x.事件 === '蓄力'));
});

test('不同命中词条使用本件层数，不改公共状态，能接引爆', () => {
  const { 战报, 战况 } = 试打(['灼烧', '中毒'], { 境界: '筑基' });
  assert.deepEqual(战报.filter(x => x.事件 === '状态').map(x => [x.名称, x.层数]), [['灼烧', 15], ['中毒', 15]]);
  assert.equal(战况.状态库.灼烧.层数, 1);
  const r = 试打(['灼烧', '引爆灼烧'], { 境界: '筑基' });
  assert.ok(r.战报.some(x => x.事件 === '追加伤害' && x.名称 === '爆炎'));
});

test('定制低血、灵根条件在模拟、读档和重算时按内容识别，不能伪造阈值',()=>{
  for(const k of ['低血','金灵根']){
    const t=附条件(模板.find(t=>t.名称==='增伤'),k);
    const x={大境界:'金丹',品质:'地',类型:'足部',攻击动作:{近身:'踢刺'}};
    t.写入(x,16.25);
    const copy=JSON.parse(JSON.stringify(x));
    const list=原装词条(copy);
    assert.equal(list[0].名称,k+'增伤');
    重算原装效果(copy,list);
    assert.deepEqual(copy.触发效果[0].条件,x.触发效果[0].条件);
    const wrong=structuredClone(copy);
    wrong.触发效果[0].条件={自身气血低于:99};
    assert.throws(()=>原装词条(wrong),/特殊词条/);
  }
});
