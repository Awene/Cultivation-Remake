import assert from 'node:assert/strict';
import { test } from 'node:test';
import example from './example.json' with { type: 'json' };
import { 编入战况, 单位集群, 战后单位, 转移归属, 匹配生产特长 } from './companions.mjs';
import { 拆分集群, 提取个体, 合并集群, 展开集群 } from './groups.mjs';
import { 生成功法 } from './arts.mjs';
import { resolveRound } from './round.mjs';
import { 结算战斗 } from './session.mjs';
import { 灵兽技艺 } from './rules.mjs';

const reload = x => JSON.parse(JSON.stringify(x));
const events = (r, e) => r.战报.filter(x => x.事件 === e);
const essence = (金, 木, 水, 火, 土) => ({ 金, 木, 水, 火, 土 });
const beast = (数量 = 1) => ({
  数量, 种族: '灵猿', 体型: '中型', 寿元: { 年龄: 7, 寿命: 120 },
  修炼进度: { 大境界: '炼气', 小境界: '前期', 修炼进度: 21 },
  属性: { 悟性: 5, 根骨: 10, 气感: 8, 机敏: 5, 神魂: 4 }, 特长: ['御物', '炼体'],
  天然攻击: { 名称: '爪击', 五行精华: essence(2, 0, 0, 0, 1) },
  天然防御: { 名称: '皮毛', 五行精华: essence(0, 0, 0, 0, 4) },
  技能: ['art_002'], 资源池: { 气血损失: 0, 灵气损失: 0 },
});
const puppet = (数量 = 1) => ({
  数量, 大境界: '炼气', 品质: '凡', 体型: '中型', 五行精华: essence(4, 10, 0, 1, 0),
  灵气容量: 10, 技能: ['art_002'], 资源池: { 结构损失: 0, 灵气损失: 0 },
});
const unit = (类别, 单位, 名称 = '青卫') => ({ 类别, 单位, 名称, 阵营: '青岚' });
function scene(entry) {
  const s = structuredClone(example.战况);
  s.参战 = { 秦烈: s.参战.秦烈 };
  s.状态库.眩晕 = { 效果: {}, 剩余轮数: 1 };
  s.功法库.横扫 = 生成功法({ 名称: '横扫', 描述: '横扫前方。', 类型: '近身', 五行: '土',
    大境界: '炼气', 品质: '凡', 分配: { 攻击范围: 50, 伤害: 50 },
    特殊效果: [{ 触发: '命中后', 施加状态: '眩晕' }] });
  s.人物.秦烈.持有.功法.push('横扫');
  return 编入战况(s, entry);
}
const swing = { 类型: '攻击', 目标: '青卫', 方式: '近身', 功法: '横扫' };
const escape = { 秦烈: { 额外: { 类型: '逃跑' } } };
function finish(s) {
  const r = resolveRound(reload(s), escape, { 骰序: [20, 1] });
  assert.equal(r.战况.结束, true);
  return r;
}

test('特长只影响技艺，境界分另计，已学技能由功法 ID 限定', () => {
  const b = beast();
  const v = 灵兽技艺(b.修炼进度, b.特长);
  assert.deepEqual([v.御物, v.炼体, v.咒法], [5, 4, 3]);
  assert.equal(灵兽技艺({ 大境界: '筑基', 小境界: '后期' }, ['御物']).御物, 6);
  assert.throws(() => 灵兽技艺(b.修炼进度, ['御物', '御物']), /特长/);
  const r = resolveRound(scene(unit('灵兽', b)), { 青卫: { 主要: { 类型: '攻击', 目标: '秦烈', 方式: '咒术', 功法: 'art_003' } } });
  assert.equal(events(r, '无效').length, 1);
});

test('生产特长可省略、限一项，独立于两项战斗特长，战后保留', () => {
  const b = beast();
  assert.equal(匹配生产特长(b, '炼丹'), false);
  const helper = { ...b, 生产特长: '炼丹' };
  assert.equal(匹配生产特长(helper, '炼丹'), true);
  assert.equal(匹配生产特长(helper, '炼器'), false);
  const entry = unit('灵兽', helper);
  const s = scene(entry);
  assert.deepEqual(s.人物.青卫.技艺, scene(unit('灵兽', b)).人物.青卫.技艺);
  assert.equal(战后单位(finish(s), entry).生产特长, '炼丹');
  for (const 生产特长 of ['炼体', ['炼丹', '炼器']]) {
    assert.throws(() => scene(unit('灵兽', { ...b, 生产特长 })), /生产特长/);
  }
  const group = u => 单位集群('灵兽', u, '甲');
  assert.throws(() => 合并集群(group(b), group(helper)), /同模板/);
  assert.throws(() => 合并集群(group(helper), group({ ...helper, 种族: '火鸦' })), /同模板/);
  const { 分群, 剩余 } = 拆分集群(group({ ...helper, 数量: 5 }), 2);
  assert.equal(合并集群(分群, 剩余).人物模板.生产特长, '炼丹');
});

test('灵猿可以开枪，天然攻击只在未使用武器时生效，集群不能复制单件外装', () => {
  const b = beast();
  b.外装 = { 武器: { 名称: '灵铳', 类型: '武器', 完整度: 100, 攻击动作: { 御物: '瞄准射击' },
    五行精华: essence(5, 6, 0, 2, 0), 消耗: '灵气: 1' } };
  const s = scene(unit('灵兽', b));
  const act = (方式, 装备) => resolveRound(s,
    { 青卫: { 主要: { 类型: '攻击', 目标: '秦烈', 方式, 装备 } } }, { 骰序: [17, 5] });
  const shot = act('御物', '灵铳');
  const claw = act('近身', null);
  assert.equal(events(shot, '命中')[0].攻击动作, '瞄准射击');
  assert.equal(events(shot, '伤害')[0].基础, 3 + 5 + 5);
  assert.equal(shot.轮前.青卫.灵气 - shot.轮后.青卫.灵气, 1);
  assert.equal(events(claw, '命中')[0].攻击动作, '爪击');
  assert.equal(events(claw, '伤害')[0].基础, 3 + 4 + 2);
  b.数量 = 3;
  assert.throws(() => scene(unit('灵兽', b)), /提取/);
});

test('马铠覆盖各部位，被穿透后回退至天然防御，战后保留损坏的实物', () => {
  const horse = beast();
  horse.种族 = '战马';
  horse.体型 = '大型';
  horse.外装 = { 护甲: { 名称: '玄铁马铠', 类型: '外套', 五行精华: essence(0, 30, 0, 0, 8), 完整度: 100 } };
  const rider = unit('灵兽', horse);
  const hit = 部位 => resolveRound(scene(rider), { 秦烈: { 主要: { ...swing, 类型: '精准', 部位, 功法: 'art_002' } } },
    { 骰序: [18, 5] });
  for (const pos of ['头部', '上身', '下身', '足部']) {
    const [e] = events(hit(pos), '伤害');
    assert.equal(e.防具, '玄铁马铠');
    assert.equal(e.减免, 8);
  }
  horse.外装.护甲.五行精华.木 = 0;
  const r = hit('头部');
  assert.equal(events(r, '伤害')[0].防具, '皮毛');
  assert.equal(events(r, '伤害')[0].减免, 4);
  assert.deepEqual(events(r, '破甲').map(e => e.防具), ['玄铁马铠']);
  const saved = 战后单位(finish(r.战况), rider);
  assert.equal(saved.外装.护甲.完整度, 0);
  assert.equal(saved.外装.护甲.已卸下, true);
  assert.deepEqual(saved.天然防御, horse.天然防御);
  assert.equal(scene(unit('灵兽', saved)).参战.青卫.装备栏.外套, undefined);
});

for (const [kind, make] of [['灵兽', beast], ['傀儡', puppet]]) {
  test(kind + '群百员集火，出手十次，战后只扣实际出手者灵气', () => {
    const entry = unit(kind, make(100));
    const s = scene(entry);
    const r = resolveRound(s, { 青卫: { 主要: { 类型: '攻击', 目标: '秦烈', 方式: '近身', 功法: 'art_002' } } },
      { 骰序: Array(20).fill(1) });
    assert.equal(r.集火[0].出手数, 10);
    assert.equal(events(r, '命中').length, 10);
    assert.equal(r.战况.集群.青卫.资源池.灵气损失, 20);
    const saved = 战后单位(finish(r.战况), entry);
    assert.equal(saved.资源池.灵气损失, 20);
    assert.equal(saved.数量, 100);
    assert.equal(saved.个体分布, undefined);
    assert.equal(saved.人物模板, undefined);
  });

  test(kind + '群只控制实际命中的成员，重载后不扩散，离战后清空战斗状态', () => {
    const entry = unit(kind, make(100));
    const s = scene(entry);
    const early = runSweep(s);
    assert.deepEqual(events(early, '改令').map(e => e.行动者), ['青卫#1', '青卫#3', '青卫#4']);
    assert.equal(events(resolveRound(reload(early.战况), {}), '改令').length, 0);
    // 令施术者后手，被控者本轮已经行动，眩晕应延续到重载后的第一轮。
    s.人物.秦烈.资源池.战斗状态.push({ 名称: '致残', 层数: 1, 剩余轮数: 1, 效果: {}, 来源: '测试' });
    const r = runSweep(s);
    function runSweep(state) {
      return resolveRound(state, { 秦烈: { 主要: swing } }, { 骰序: [17, 5, 1, 2, 17, 5, 17, 5] });
    }
    assert.equal(events(r, '范围')[0].覆盖数量, 4);
    assert.deepEqual(events(r, '范围')[0].状态人数, { 眩晕: 3 });
    const again = resolveRound(reload(r.战况), { 青卫: { 主要: { 类型: '攻击', 目标: '秦烈', 方式: '近身' } } },
      { 骰序: Array(20).fill(1) });
    assert.deepEqual(events(again, '改令').map(x => x.行动者), ['青卫#1', '青卫#3', '青卫#4']);
    assert.equal(again.集火[0].参与数, 97);
    const saved = 战后单位(finish(again.战况), entry);
    assert.equal(saved.个体分布, undefined);
    assert.equal(saved.数量, 100);
    assert.equal(JSON.stringify(saved).includes('眩晕'), false);
  });

  test(kind + '群拆分、合并、抽取守恒', () => {
    const u = make(12);
    u.资源池.灵气损失 = 17;
    const g = 单位集群(kind, u, '甲');
    const { 分群, 剩余 } = 拆分集群(g, 5);
    assert.deepEqual(合并集群(分群, 剩余), g);
    const { 个体, 剩余: rest } = 提取个体(g);
    assert.deepEqual(合并集群(rest, 个体), g);
  });
}

test('群中归零的傀儡停机并保留，战后不会均摊复活，下一战只有完好成员出手', () => {
  const entry = unit('傀儡', puppet(6));
  entry.单位.资源池.结构损失 = 114;
  const r = resolveRound(scene(entry), { 秦烈: { 主要: swing } }, { 骰序: [17, 5, 1, 5, 17, 5, 17, 5] });
  const [area] = events(r, '范围');
  assert.deepEqual([area.击杀数量, area.损坏数量, area.剩余在场], [0, 3, 3]);
  assert.equal(r.轮后['青卫#1'].完整度, 0);
  const saved = 战后单位(finish(r.战况), entry);
  assert.equal(saved.数量, 6);
  assert.equal(saved.资源池.结构损失, 117);
  const group = 单位集群('傀儡', saved, '青岚');
  const { 分群, 剩余 } = 拆分集群(group, 1);
  const merged = 合并集群(分群, 剩余);
  assert.deepEqual(展开集群(merged), 展开集群(group));
  const next = resolveRound(scene(unit('傀儡', reload(saved))), {});
  assert.deepEqual(next.顺序.filter(x => x.startsWith('青卫')), ['青卫#2', '青卫#5', '青卫#6']);
  assert.equal(next.轮后['青卫#1'].离场, '损坏');
  assert.equal(next.轮后['青卫#2'].结构, 1);
});

test('归零的独立傀儡可留下待修，无法燃血，战报不出现虚构寿元', () => {
  const entry = unit('傀儡', puppet());
  entry.单位.资源池.结构损失 = 19;
  const s = scene(entry);
  const start = resolveRound(s, { 青卫: { 主要: { 类型: '攻击', 目标: '秦烈', 方式: '近身', 燃血: true } } });
  assert.equal(events(start, '无效').length, 1);
  const r = resolveRound(s, { 秦烈: { 主要: swing } }, { 骰序: [18, 5] });
  assert.equal(r.战况.结束, true);
  assert.equal(r.轮后.青卫.离场, '损坏');
  assert.equal(r.轮后.青卫.寿命, undefined);
  const saved = 战后单位(r, entry);
  assert.equal(saved.资源池.结构损失, 20);
  assert.throws(() => scene(unit('傀儡', saved)), /维修/);
});

test('灵兽群阵亡扣数，存活者可以进入下一战', () => {
  const entry = unit('灵兽', beast(5));
  entry.单位.资源池.气血损失 = 95;
  const r = resolveRound(scene(entry), { 秦烈: { 主要: swing } }, { 骰序: [17, 5, 1, 5, 17, 5, 17, 5] });
  assert.equal(events(r, '范围')[0].击杀数量, 3);
  const saved = 战后单位(finish(r.战况), entry);
  assert.equal(saved.数量, 2);
  assert.equal(saved.资源池.气血损失, 38);
  assert.equal(展开集群(单位集群('灵兽', saved, '青岚')).length, 2);
});

test('千只灵蜂与千具机关蜂互攻，范围控制只压制被命中的成员，重载后恢复出手', () => {
  const bees = unit('灵兽', { ...beast(1000), 种族: '灵蜂', 体型: '微型', 技能: ['横扫'] }, '灵蜂');
  const machines = { ...unit('傀儡', { ...puppet(1000), 体型: '微型' }, '机关蜂'), 阵营: '赤霄' };
  const s = 编入战况(scene(bees), machines);
  s.参战 = {};
  s.人物 = {};
  const strike = { 类型: '攻击', 方式: '近身' };
  const r = resolveRound(s, {
    '灵蜂#1': { 主要: { ...swing, 目标: '机关蜂' } },
    机关蜂: { 主要: { ...strike, 目标: '灵蜂' } },
  }, { 骰序: [...Array(400).fill([17, 5]).flat(), ...Array(50).fill(1)] });
  const [area] = events(r, '范围');
  assert.equal(area.覆盖数量, 400);
  assert.equal(area.状态人数.眩晕, 400);
  assert.equal(area.损坏数量, 0);
  assert.equal(events(r, '改令').length, 400);
  assert.deepEqual(r.集火.map(x => [x.参与数, x.出手数]), [[1, 1], [600, 25]]);
  const next = resolveRound(reload(r.战况), {
    灵蜂: { 主要: { ...strike, 目标: '机关蜂' } },
    机关蜂: { 主要: { ...strike, 目标: '灵蜂' } },
  }, { 骰序: Array(128).fill(1) });
  assert.deepEqual(next.集火.map(x => [x.参与数, x.出手数]), [[1000, 32], [1000, 32]]);
  assert.deepEqual(next.轮前, r.轮后);
});

test('收服、转赠和放归共用一条记录，保留原有进度、数量与损失，重名不覆盖', () => {
  const make = () => ({ 持有: { 灵兽: {}, 傀儡: {} } });
  const save = { 人物: { 甲: make(), 乙: make() }, 野生灵兽: { 蜂群: { ...beast(100), 所在地点: '山谷', 亲近度: 30 } },
    无主傀儡: { 战傀: { ...puppet(), 所在地点: '洞府', 炼化进度: 60 } } };
  save.无主傀儡.战傀.资源池.结构损失 = 4;
  for (const [类别, 名称, wild] of [['灵兽', '蜂群', '野生灵兽'], ['傀儡', '战傀', '无主傀儡']]) {
    const entry = { 类别, 名称 };
    const a = 转移归属(save, { ...entry, 新主: '甲' });
    assert.equal(a[wild][名称], undefined);
    assert.equal(a.人物.甲.持有[类别][名称].所在地点, undefined);
    const b = 转移归属(a, { ...entry, 原主: '甲', 新主: '乙' });
    const c = 转移归属(b, { ...entry, 原主: '乙', 所在地点: save[wild][名称].所在地点 });
    assert.deepEqual(c, save);
    b[wild][名称] = {};
    assert.throws(() => 转移归属(b, { ...entry, 新主: '乙' }), /同名/);
  }
});

function start() {
  const { 人物, 功法库, 状态库, 参战 } = structuredClone(example.战况);
  人物.顾青.属性.机敏 = 30;
  人物.顾青.战斗配装 = { 装备栏: 参战.顾青.装备栏 };
  人物.顾青.出战配置 = { 类别: '灵兽', 名称: '小青' };
  人物.顾青.持有.灵兽 = { 小青: beast() };
  人物.顾青.持有.傀儡 = { 飞蜂: puppet(3) };
  人物.秦烈.持有.灵兽 = {};
  const 开战 = { 类型: '死斗', 参战: { 顾青: { 阵营: '青岚' }, 秦烈: 参战.秦烈 }, 状态库,
    中断机关: { 断龙石: '石门隔开双方' } };
  return { 存档: { 人物, 功法库 }, 开战 };
}
const change = (名称 = '飞蜂', 类别 = '傀儡') => ({ 顾青: { 额外: { 类型: '放出', 名称, 类别 } } });
const recall = { 顾青: { 额外: { 类型: '收回' } } };
const peace = { 战斗事件: { 类型: '停战', 同意阵营: ['青岚', '赤霄'] } };

test('仅战斗中保存战况，轮间换装直接生效，双方停战不再计时', () => {
  const { 存档, 开战 } = start();
  const a = 结算战斗(存档, {}, { 开战 });
  assert.ok(!('战况' in 存档));
  assert.equal(a.存档.战况.人物.顾青, undefined);
  assert.ok(a.顺序.includes('小青'));
  assert.throws(() => 结算战斗(a.存档, {}, { 开战 }), /正在进行/);
  delete a.存档.战况.参战.顾青.装备栏.足部;
  const b = 结算战斗(reload(a.存档), { 顾青: { 额外: { 类型: '聚气' } } });
  assert.equal(b.轮前.顾青.遁速, a.轮前.顾青.遁速 - 2);
  assert.equal(events(b, '聚气').length, 1);
  const c = 结算战斗(reload(b.存档), change(), peace);
  assert.equal(c.耗时秒, 0);
  assert.deepEqual(c.顺序, []);
  assert.deepEqual(c.结局, { 结束原因: '停战', 胜方: null });
  assert.ok(!('战况' in c.存档));
  assert.equal(c.存档.人物.顾青.战斗配装.装备栏.足部, undefined);
  assert.throws(() => 结算战斗(c.存档), /开战/);
});

test('一次额外动作替换整群，旧单位停止行动，新单位下轮行动，伤势与控制跨收放保存', () => {
  const { 存档, 开战 } = start();
  const a = 结算战斗(存档, {}, { 开战 });
  const pool = a.存档.战况.人物.小青.资源池;
  pool.气血损失 = 4;
  pool.战斗状态.push({ 名称: '眩晕', 效果: {}, 层数: 1, 剩余轮数: 1, 来源: '秦烈' },
    { 名称: '灼烧', 效果: { 每轮气血: -1 }, 层数: 1, 剩余轮数: 2, 来源: '秦烈' });
  const b = 结算战斗(reload(a.存档), change());
  assert.equal(b.存档.战况.参战.顾青.当前出战, '飞蜂');
  assert.equal(b.存档.战况.集群.飞蜂.在场数量, 3);
  assert.equal(events(b, '放出')[0].收回, '小青');
  assert.ok(!b.战报.some(x => (x.行动者 === '小青' || x.行动者.startsWith('飞蜂')) && x.阶段 === '主要'));
  const c = 结算战斗(reload(b.存档), change('小青', '灵兽'));
  assert.equal(c.顺序.filter(n => n.startsWith('飞蜂')).length, 3);
  assert.equal(c.存档.战况.集群.飞蜂.在场数量, 0);
  assert.equal(c.存档.战况.人物.小青.资源池.气血损失, 6);
  const d = 结算战斗(reload(c.存档));
  assert.ok(events(d, '改令').some(x => x.行动者 === '小青'));
  const e = 结算战斗(reload(d.存档), recall);
  assert.equal(e.存档.战况.参战.顾青.当前出战, undefined);
  const f = 结算战斗(reload(e.存档), {}, peace);
  assert.equal(f.存档.人物.顾青.持有.灵兽.小青.资源池.气血损失, 6);
  assert.equal(f.存档.人物.顾青.持有.傀儡.飞蜂.数量, 3);
});

test('更改开战配置不替换场上单位，无效替补不挤掉原单位', () => {
  const { 存档, 开战 } = start();
  const a = 结算战斗(存档, change('不存在'), { 开战 });
  assert.equal(a.存档.战况.参战.顾青.当前出战, '小青');
  const p = a.存档.人物.顾青;
  p.出战配置 = { 类别: '傀儡', 名称: '飞蜂' };
  p.持有.傀儡.飞蜂.技能.push('缺失技能');
  const b = 结算战斗(a.存档, change());
  assert.equal(b.存档.战况.参战.顾青.当前出战, '小青');
  assert.match(events(b, '无效')[0].文本, /缺失技能/);
  assert.throws(() => 转移归属(b.存档, { 原主: '顾青', 新主: '秦烈', 类别: '灵兽', 名称: '小青' }), /战后转移/);
});

test('主人脱战同时收回出战单位，正常结束移除战况', () => {
  const { 存档, 开战 } = start();
  const r = 结算战斗(存档, { 顾青: { 额外: { 类型: '逃跑' } } }, { 开战, 骰序: [20, 1] });
  assert.equal(r.结局.胜方, '赤霄');
  assert.equal(r.轮后.小青.离场, '收回');
  assert.ok(!('战况' in r.存档));
  assert.ok(r.存档.人物.顾青.持有.灵兽.小青);
});

test('单方提议继续战斗，对方接受求饶才停战，胜方确定且不自动俘获', () => {
  const { 存档, 开战 } = start();
  const a = 结算战斗(存档, {}, { 开战, 战斗事件: { 类型: '停战', 同意阵营: ['青岚'] } });
  const event = { 类型: '求饶', 求饶方: '青岚' };
  const b = 结算战斗(a.存档, {}, { 战斗事件: event });
  assert.equal(b.存档.战况.已过轮数, 2);
  const c = 结算战斗(b.存档, {}, { 战斗事件: { ...event, 接受方: ['赤霄'] } });
  assert.equal(c.耗时秒, 0);
  assert.equal(c.结局.胜方, '赤霄');
  assert.equal(c.轮后.顾青.离场, undefined);
  assert.ok(!('战况' in c.存档));
});

test('剧情可在轮间中断，轮中启动指定机关立即停手，保留已执行的主要动作', () => {
  const { 存档, 开战 } = start();
  const a = 结算战斗(存档, { 顾青: { 额外: { 类型: '使用', 机关: '空门' } } }, { 开战 });
  const b = 结算战斗(a.存档, {}, { 战斗事件: { 类型: '剧情中断', 原因: '长老入场' } });
  assert.equal(b.结局.原因, '长老入场');
  assert.equal(b.耗时秒, 0);
  const c = 结算战斗(a.存档, { 顾青: { 主要: { 类型: '干扰', 目标: '秦烈' }, 额外: { 类型: '使用', 机关: '断龙石' } },
    秦烈: { 额外: { 类型: '聚气' } } }, { 骰序: [20, 1] });
  assert.equal(c.耗时秒, 1);
  assert.equal(c.结局.原因, '石门隔开双方');
  assert.equal(events(c, '干扰').length, 1);
  assert.ok(!c.战报.some(x => x.行动者 === '秦烈'));
  assert.deepEqual(c.存档.人物.秦烈.资源池.战斗状态, []);
  assert.ok(!('战况' in c.存档));
});
