import { test } from 'node:test';
import assert from 'node:assert/strict';
import example from './example.json' with { type: 'json' };
import { 层级, 修正, 主五行, 命中 } from './rules.mjs';
import { resolveRound } from './round.mjs';
import { 结算战斗, 读取战斗状态 } from './session.mjs';

const sample = () => structuredClone(example.战况);
const run = (s, orders = example.指令, 骰序 = example.骰序) => resolveRound(s, orders, { 种子: 42, 骰序 });
const events = (r, type) => r.战报.filter(e => e.事件 === type);
const status = 名称 => ({ 名称, 来源: '测试', 效果: {}, 层数: 1 });
const slash = { ...example.指令.秦烈.主要, 目标: '顾青' };

test('四人回合可重放，原存档和指令不变，未出场人物不参与计时', () => {
  const s = sample(), orders = structuredClone(example.指令);
  s.人物.旁观者 = { 备注: '未参战' };
  const original = structuredClone(s);
  const r = run(s, orders);
  assert.deepEqual(r, run(s));
  assert.deepEqual(s, original);
  assert.deepEqual(orders, example.指令);
  assert.deepEqual(r.顺序, ['顾青', '秦烈', '沈砚', '陆衡']);
  assert.equal(r.战况.已过轮数, 1);
  assert.equal(r.耗时秒, 1);
  assert.deepEqual(r.战况.人物.旁观者, s.人物.旁观者);
  assert.equal(r.轮后.秦烈.气血, 6);
  assert.equal(r.轮后.秦烈.灵气, 10);
  assert.equal(r.轮后.陆衡.灵气, 14);
  assert.equal(events(r, '伤害')[2].生克, 1.5);
});

test('保护重定向，破甲只结算一次，背包内备用头盔不生效', () => {
  const r = run(sample());
  assert.equal(events(r, '保护').length, 3);
  assert.equal(events(r, '破甲')[0].试算.总伤, 12);
  const hit = events(r, '伤害')[0];
  assert.deepEqual([hit.总伤, hit.偏转, hit.实扣气血], [13, 2, 11]);
  assert.equal(r.轮后.顾青.气血, 5);
  assert.equal(r.轮后.顾青.灵气, 16);
  assert.equal(r.战况.参战.顾青.装备栏.头部, '旧藤盔');
  const 原装备 = example.战况.人物.顾青.持有.装备;
  assert.deepEqual(r.战况.人物.顾青.持有.装备, { ...原装备, 旧藤盔: { ...原装备.旧藤盔, 完整度: 75 } });
  assert.equal(r.战况.人物.秦烈.持有.物品.火星符, undefined);
});

test('同骰换盔，伤害等于耐久不破甲，灵气不足则整次偏转失败', () => {
  const s = sample();
  s.参战.顾青.装备栏.头部 = '玄铁盔';
  const r = run(s);
  assert.deepEqual([r.轮后.顾青.气血, r.轮后.顾青.灵气], [13, 14]);
  assert.equal(events(r, '破甲').length, 0);
  s.人物.顾青.持有.装备.玄铁盔.五行精华.木 = 7;
  s.人物.顾青.资源池.灵气损失 = 16;
  const low = run(s, { 秦烈: { 主要: slash } });
  const hit = events(low, '伤害')[0];
  assert.deepEqual([hit.耐久, hit.总伤, hit.应偏转, hit.偏转, hit.实扣气血], [7, 7, 4, 0, 7]);
  assert.equal(low.轮后.顾青.灵气, 2);
  s.人物.顾青.资源池.灵气损失 = 14;
  const exact = run(s, { 秦烈: { 主要: slash } });
  assert.equal(events(exact, '伤害')[0].偏转, 4);
  assert.equal(exact.轮后.顾青.灵气, 0);
});

test('先传递后服丹，轮间换装，后手施加的失能留到下次行动', () => {
  const first = run(sample());
  const { 顾青, 沈砚 } = first.战况.人物;
  assert.equal(顾青.持有.物品.回春丹.数量, 1);
  assert.equal(沈砚.持有.物品.回春丹, undefined);
  assert.equal(first.轮后.沈砚.气血, 14);
  assert.equal(沈砚.资源池.常规状态[0].层数, 2);
  assert.deepEqual(first.轮后.顾青.状态, ['失能']);
  first.战况.参战.顾青.装备栏.头部 = '玄铁盔';
  const second = run(first.战况, { 顾青: example.指令.顾青, 秦烈: { 主要: slash } }, [20, 17, 7]);
  assert.equal(second.战况.已过轮数, 2);
  assert.equal(events(second, '挣脱')[0].成功, true);
  assert.equal(events(second, '伤害')[0].防具, '玄铁盔');
  assert.equal(second.战况.人物.顾青.持有.物品.回春丹, undefined);
  assert.equal(second.战况.人物.沈砚.持有.物品.回春丹.数量, 1);
  assert.deepEqual(second.轮后.顾青.状态, []);
  assert.equal(second.轮后.沈砚.气血, 16);
});

test('分期、同向取最强、相反抵消、最高精华并列视作混沌', () => {
  assert.equal(层级('炼气', '后期'), 1.4);
  assert.equal(层级('炼虚', '中期'), 6.2);
  assert.equal(修正(20, '遁速', ['+1', '+2', '+10%', '-20%', '-15%'].map(遁速 => ({ 效果: { 遁速 } }))), 20);
  assert.equal(主五行({ 金: 1, 木: 1 }), '混沌');
  const s = sample();
  s.人物.沈砚.体质 = { 效果: { 机敏: '+99', 气血上限: '+100%', 伤害: '+1' } };
  assert.equal(run(s).轮前.沈砚.气血上限, 16);
  assert.equal(run(s).轮前.沈砚.遁速, 12);
});

test('攻方自然 1 优先，双 20 正常比较，暴击与守方自然 20', () => {
  const unit = { L: 1, 技艺: { 炼体: 1000 }, 遁速: 10 };
  const result = (a, b) => 命中(unit, unit, '近身', 0, a, b).结果;
  assert.equal(result(1, 1), '未命中');
  assert.equal(result(20, 20), '命中');
  assert.equal(result(20, 15), '暴击');
  assert.equal(result(2, 1), '暴击');
  assert.equal(result(19, 20), '未命中');
});

test('无效装备、灵气不足均不消费；合法未命中仍消耗符箓和灵气', () => {
  const s = sample();
  delete s.参战.秦烈.装备栏.武器一;
  s.人物.秦烈.资源池.灵气损失 = 14;
  const orders = { 秦烈: example.指令.秦烈 };
  const r = run(s, orders);
  assert.equal(events(r, '无效').length, 2);
  assert.equal(r.战况.人物.秦烈.持有.物品.火星符.数量, 1);
  const miss = run(sample(), orders, [1, 1, 1, 1]);
  assert.equal(miss.轮后.秦烈.灵气, 11);
  assert.equal(miss.战况.人物.秦烈.持有.物品.火星符, undefined);
  assert.equal(events(miss, '伤害').length, 0);
  assert.throws(() => run(sample(), orders, [21]), /d20/);
});

test('装备传递卸下原槽位，接收者不自动穿戴', () => {
  const r = run(sample(), { 顾青: { 额外: { 类型: '传递', 装备: '踏云履', 目标: '沈砚' } } });
  assert.equal(r.战况.参战.顾青.装备栏.足部, undefined);
  assert.equal(r.战况.人物.沈砚.持有.装备.踏云履.类型, '足部');
  assert.equal(r.轮后.沈砚.遁速, 12);
  assert.equal(r.轮后.顾青.遁速, 12);
});

test('燃血只给主要攻击加2判定、乘1.5攻击，不改变境界，也不强化额外符箓', () => {
  const s = sample();
  const orders = { 秦烈: { 主要: { ...slash, 燃血: true }, 额外: example.指令.秦烈.额外 } };
  const dice = [17, 7, 1, 5];
  const r = run(s, orders, dice);
  const normal = run(s, { 秦烈: { ...orders.秦烈, 主要: slash } }, dice);
  assert.deepEqual(events(r, '命中').map(x => x.L), [1, 1]);
  assert.equal(events(r, '命中')[0].攻加值, events(normal, '命中')[0].攻加值 + 2);
  assert.equal(events(normal, '伤害')[0].攻击, 13);
  assert.equal(events(r, '伤害')[0].攻击, 19);
  assert.deepEqual(events(r, '命中')[1], events(normal, '命中')[1]);
  assert.equal(r.轮后.秦烈.寿命, 128);
});

test('燃血寿尽后跳过额外行动', () => {
  const s = sample();
  const orders = { 秦烈: { 主要: { ...slash, 燃血: true }, 额外: example.指令.秦烈.额外 } };
  s.人物.秦烈.寿元.年龄 = 128;
  const dead = run(s, orders);
  assert.equal(dead.轮后.秦烈.离场, '寿尽');
  assert.equal(dead.战况.人物.秦烈.持有.物品.火星符.数量, 1);
});

test('燃血干扰、俘获与挣脱只加2分，寿命按大境界收取', () => {
  const s = sample();
  s.人物.秦烈.修炼进度 = { 大境界: '筑基', 小境界: '后期' };
  s.人物.秦烈.资源池.战斗状态.push(status('缴械'));
  for (const 类型 of ['干扰', '俘获', '挣脱']) {
    const score = 燃血 => {
      const 主要 = 类型 === '挣脱' ? { 类型, 状态: '缴械', 燃血 } : { 类型, 目标: '顾青', 燃血 };
      const r = run(s, { 秦烈: { 主要 } }, [10, 10]);
      assert.equal(r.轮后.秦烈.寿命, 燃血 ? 127 : 129);
      const e = events(r, 类型)[0];
      return e.攻分 ?? e.总分;
    };
    assert.equal(score(true), score(false) + 2);
  }
});

test('神识只看头部灵防，幻术命中只施加状态', () => {
  const s = sample();
  const helm = s.人物.顾青.持有.装备.旧藤盔.五行精华;
  Object.assign(helm, { 木: 0, 土: 100, 水: 50 });
  s.人物.秦烈.持有.功法.push('art_004');
  const r = run(s, { 秦烈: { 主要: { 类型: '攻击', 方式: '神识', 功法: 'art_004', 目标: '顾青' } },
    陆衡: { 主要: { 类型: '攻击', 方式: '幻术', 功法: 'art_005', 目标: '沈砚' } } }, [20, 1, 20, 1]);
  const [hit] = events(r, '伤害');
  assert.deepEqual([hit.部位, hit.减免, hit.耐久, hit.偏转率], ['头部', 0, null, 70]);
  assert.equal(events(r, '伤害').length, 1);
  assert.deepEqual(r.轮后.沈砚.状态, ['迷惑']);
});

test('俘获直接移出战斗，保留气血，取消本轮及下轮行动', () => {
  const s = sample();
  s.人物.沈砚.资源池.战斗状态.push(status('灼烧'));
  const first = run(s, { 秦烈: { 主要: { 类型: '俘获', 目标: '沈砚' } }, 沈砚: example.指令.沈砚 }, [20, 1]);
  assert.equal(first.战况.结束, false);
  assert.equal(first.轮后.沈砚.离场, '被俘获');
  assert.equal(first.轮后.沈砚.气血, first.轮前.沈砚.气血);
  assert.deepEqual(first.轮后.沈砚.状态, ['被拘禁']);
  assert.equal(first.战报.some(e => e.行动者 === '沈砚'), false);
  const second = run(first.战况, { 沈砚: example.指令.沈砚 });
  assert.equal(second.顺序.includes('沈砚'), false);
  assert.equal(events(second, '挣脱').length, 0);
});

test('俘获最后一名敌人后立即胜利，俘获失败则仍可行动', () => {
  const s = sample();
  delete s.参战.顾青;
  delete s.参战.陆衡;
  const orders = { 秦烈: { 主要: { 类型: '俘获', 目标: '沈砚' }, 额外: example.指令.秦烈.额外 }, 沈砚: example.指令.沈砚 };
  const won = run(s, orders, [20, 1]);
  assert.equal(won.战况.胜方, '赤霄');
  assert.equal(won.战况.人物.秦烈.持有.物品.火星符.数量, 1);
  const failed = run(s, orders, [1, 20, 1, 8, 1, 8]);
  assert.equal(failed.战况.结束, false);
  assert.equal(failed.轮后.沈砚.离场, undefined);
  assert.equal(events(failed, '命中').at(-1).行动者, '沈砚');
});

test('死斗、切磋与留手，战斗结束后战斗状态清空，常规状态保留', () => {
  for (const [类型, 动作, 离场, 气血] of [['死斗', '精准', '死亡', 0], ['切磋', '精准', '落败', 1], ['死斗', '留手', '落败', 1]]) {
    const s = sample();
    s.类型 = 类型;
    delete s.参战.沈砚;
    delete s.参战.陆衡;
    const pool = s.人物.秦烈.资源池;
    pool.战斗状态.push({ ...status('灼烧'), 效果: { 每轮气血: '-100' } });
    pool.常规状态.push({ 名称: '旧伤', 来源: '旧伤', 效果: {}, 层数: 2 });
    const r = run(s, { 秦烈: { 主要: { ...slash, 类型: 动作, 燃血: true }, 额外: example.指令.秦烈.额外 } }, [20, 2]);
    assert.deepEqual([r.战况.胜方, r.轮后.顾青.离场, r.轮后.顾青.气血], ['赤霄', 离场, 气血]);
    assert.deepEqual(r.轮后.秦烈.状态, ['旧伤']);
    assert.equal(r.轮后.秦烈.气血, 18);
    assert.equal(r.战况.人物.秦烈.持有.物品.火星符.数量, 1);
    assert.throws(() => run(r.战况), /已经结束/);
  }
});

test('三方混战中一方出局仍继续，致残、缴械、沉默、恐惧覆盖行动', () => {
  const s = sample();
  s.参战.顾青.阵营 = '独行';
  // 预先负伤，让被缴械后的徒手暴击仍能淘汰第三方。
  s.人物.顾青.资源池.气血损失 = 4;
  s.人物.顾青.资源池.战斗状态.push(status('致残'));
  s.人物.秦烈.资源池.战斗状态.push(status('缴械'));
  s.人物.沈砚.资源池.战斗状态.push(status('沉默'));
  s.人物.陆衡.资源池.战斗状态.push(status('疯狂'), status('恐惧'));
  const r = run(s, { 秦烈: { 主要: { ...slash, 方式: '御物', 燃血: true } }, 沈砚: example.指令.沈砚 }, [20, 5, 20, 20, 1]);
  assert.equal(r.轮前.顾青.遁速, 0);
  assert.equal(r.轮后.顾青.离场, '死亡');
  assert.equal(events(r, '命中')[0].方式, '近身');
  assert.equal(events(r, '挣脱').length, 1);
  assert.equal(r.轮后.陆衡.离场, '脱战');
  assert.equal(r.战况.结束, false);
});

test('结阵占用灵气，破阵只打指定人物的阵法', () => {
  const s = sample();
  const first = run(s, { 陆衡: { 额外: { 类型: '结阵', 功法: 'art_006' } } });
  assert.equal(Object.values(first.战况.阵法)[0].灵气, 11);
  const r = run(first.战况, { 顾青: { 主要: { 类型: '攻击', 方式: '破阵', 目标: '陆衡' } } }, [20, 1]);
  assert.equal(r.战况.阵法, undefined);
  assert.equal(r.轮后.陆衡.气血, r.轮前.陆衡.气血);
});

test('单挑干扰成功不判胜，目标强制挣脱', () => {
  const s = sample();
  delete s.参战.秦烈;
  delete s.参战.顾青;
  const r = run(s, { 沈砚: { 主要: { 类型: '干扰', 目标: '陆衡' }, 额外: { 类型: '使用', 描述: '拉动机关' } } }, [20, 1]);
  assert.equal(r.战况.结束, false);
  assert.equal(r.战况.胜方, undefined);
  assert.equal(events(r, '使用').length, 1);
  assert.equal(events(r, '挣脱')[0].行动者, '陆衡');
  assert.deepEqual(r.轮后.陆衡.状态, []);
});

test('后手干扰带入下轮，双方最后一人失能时也可以开轮', () => {
  const s = sample();
  delete s.参战.秦烈;
  delete s.参战.顾青;
  const first = run(s, { 陆衡: { 主要: { 类型: '干扰', 目标: '沈砚' } } }, [20, 1]);
  assert.equal(first.战况.结束, false);
  assert.deepEqual(first.轮后.沈砚.状态, ['失能']);
  first.战况.人物.陆衡.资源池.战斗状态.push(status('失能'));
  const r = run(first.战况, { 沈砚: example.指令.沈砚 }, [20, 20]);
  assert.equal(events(r, '挣脱').length, 2);
  assert.equal(r.战况.结束, false);
});

test('敌方全部失能时仍可逃跑，无人追击则直接脱战', () => {
  const s = sample();
  delete s.参战.秦烈;
  delete s.参战.顾青;
  const r = run(s, { 沈砚: { 主要: { 类型: '干扰', 目标: '陆衡' }, 额外: { 类型: '逃跑' } } }, [20, 1]);
  assert.equal(r.轮后.沈砚.离场, '脱战');
  assert.equal(r.战况.胜方, '赤霄');
});

test('多人场景同种子可重放，改变种子可改变命中，序列化后可继续', () => {
  const r = resolveRound(sample(), example.指令, { 种子: 12 });
  assert.deepEqual(r, resolveRound(sample(), example.指令, { 种子: 12 }));
  assert.notDeepEqual(events(r, '命中'), events(resolveRound(sample(), example.指令, { 种子: 432 }), '命中'));
  const saved = JSON.parse(JSON.stringify(r.战况));
  assert.deepEqual(run(saved, {}), run(r.战况, {}));
});

test('慢速保护抢在攻击之前，额外动作仍按遁速，保护不重复消耗主要动作', () => {
  const s = sample();
  s.人物.沈砚.属性.机敏 = 0;
  const r = run(s, {
    沈砚: { 主要: { 类型: '保护', 目标: '顾青' }, 额外: { 类型: '聚气' } },
    秦烈: { 主要: slash },
  }, [1, 10]);
  assert.ok(r.顺序.indexOf('秦烈') < r.顺序.indexOf('沈砚'));
  const guard = events(r, '状态').filter(e => e.名称 === '被保护');
  assert.equal(guard.length, 1);
  assert.equal(guard[0].阶段, '优先');
  assert.equal(events(r, '命中')[0].目标, '沈砚');
  assert.ok(r.战报.indexOf(events(r, '命中')[0]) < r.战报.indexOf(events(r, '聚气')[0]));
  assert.ok(!r.轮后.顾青.状态.includes('被保护'));
});

test('失能、眩晕不能先手保护，保护者中途失能无第二次主要动作', () => {
  const s = sample();
  s.人物.沈砚.属性.机敏 = 0;
  const plans = {
    沈砚: { 主要: { 类型: '保护', 目标: '顾青' }, 额外: { 类型: '聚气' } },
    秦烈: { 主要: { 类型: '干扰', 目标: '顾青' } },
  };
  const guarded = run(s, plans, [20, 1]);
  assert.equal(events(guarded, '干扰')[0].目标, '沈砚');
  assert.equal(events(guarded, '挣脱').length, 0);
  assert.equal(events(guarded, '聚气').length, 0);
  for (const kind of ['失能', '眩晕']) {
    s.人物.沈砚.资源池.战斗状态 = [status(kind)];
    const r = run(s, plans, [20, 1, 20]);
    assert.equal(events(r, '干扰')[0].目标, '顾青');
    assert.equal(events(r, '保护').length, 0);
  }
});

test('失能挣脱成功才执行原额外动作，恐惧和疯狂仍然限制逃跑', () => {
  const s = sample();
  s.人物.秦烈.资源池.气血损失 = 15;
  const plans = {
    顾青: { 主要: { 类型: '干扰', 目标: '秦烈' } },
    秦烈: { 主要: { 类型: '攻击', 方式: '近身', 目标: '顾青' }, 额外: { 类型: '聚气' } },
  };
  for (const [roll, ok] of [[1, false], [20, true]]) {
    const r = run(s, plans, [20, 1, roll]);
    assert.equal(events(r, '挣脱')[0].成功, ok);
    assert.equal(events(r, '命中').length, 0);
    assert.equal(events(r, '聚气').length, Number(ok));
    assert.deepEqual(r.轮后.秦烈.状态, []);
  }
  s.人物.秦烈.资源池.战斗状态 = [status('恐惧')];
  const flee = run(s, plans, [20, 1, 20, 20, 1]);
  assert.equal(flee.轮后.秦烈.离场, '脱战');
  s.人物.秦烈.资源池.战斗状态 = [status('疯狂')];
  plans.秦烈.额外 = { 类型: '逃跑' };
  assert.equal(events(run(s, plans, [20, 1, 20]), '逃跑').length, 0);
});

test('拘禁在战中跨轮保存，停战后仅保留俘虏结局，人物可再次参战', () => {
  const { 人物, 功法库, 类型, 参战, 状态库 } = sample();
  const 开战 = { 类型, 参战, 状态库 };
  const a = 结算战斗({ 人物, 功法库 }, { 秦烈: { 主要: { 类型: '俘获', 目标: '沈砚' } } }, { 开战, 骰序: [20, 1] });
  const during = a.存档.人物.沈砚.资源池.常规状态;
  assert.deepEqual(during, [{ 名称: '被拘禁', 来源: '秦烈', 效果: {}, 层数: 1 }]);
  during.push({ 名称: '禁疗', 来源: '秦烈', 效果: {}, 层数: 2 });
  const b = 结算战斗(JSON.parse(JSON.stringify(a.存档)), {}, { 战斗事件: { 类型: '停战', 同意阵营: ['青岚', '赤霄'] } });
  assert.deepEqual(b.结局.俘虏, [{ 名称: '沈砚', 俘获者: '秦烈' }]);
  assert.ok(!('战况' in b.存档));
  const pool = b.存档.人物.沈砚.资源池;
  assert.equal(pool.气血损失, 人物.沈砚.资源池.气血损失);
  assert.deepEqual(pool.常规状态, [during[1]]);
  assert.equal(b.轮后.沈砚.离场, '被俘获');
  assert.ok(结算战斗(b.存档, {}, { 开战 }).顺序.includes('沈砚'));
});

test('观战无需把玩家编入战斗，玩家中途离场后仍能继续结算其他人', () => {
  const { 人物, 功法库, 类型, 参战, 状态库 } = sample();
  const save = { 人物, 功法库 };
  const view = s => 读取战斗状态(s, '顾青');
  const outside = { 战斗进行中: false, 玩家参战中: false };
  const watching = { 战斗进行中: true, 玩家参战中: false };
  assert.deepEqual(view(save), outside);
  const duel = { 类型, 参战: { 沈砚: 参战.沈砚, 秦烈: 参战.秦烈 }, 状态库 };
  const a = 结算战斗(save, {}, { 开战: duel });
  assert.deepEqual(view(a.存档), watching);
  assert.deepEqual(a.存档.人物.顾青, 人物.顾青);
  assert.ok(!('顾青' in a.轮后));
  const b = 结算战斗(save, {}, { 开战: { 类型, 参战, 状态库 } });
  assert.deepEqual(view(b.存档), { 战斗进行中: true, 玩家参战中: true });
  const c = 结算战斗(b.存档, { 顾青: { 额外: { 类型: '逃跑' } } }, { 骰序: [20, 1] });
  assert.deepEqual(view(c.存档), watching);
  const d = 结算战斗(c.存档, { 秦烈: { 额外: { 类型: '聚气' } } });
  assert.ok(!d.顺序.includes('顾青'));
  assert.equal(events(d, '聚气').length, 1);
  const end = 结算战斗(d.存档, {}, { 战斗事件: { 类型: '剧情中断', 原因: '秘境坍塌' } });
  assert.deepEqual(view(end.存档), outside);
});
