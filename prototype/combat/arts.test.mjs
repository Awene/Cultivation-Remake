import { test } from 'node:test';
import assert from 'node:assert/strict';
import example from './example.json' with { type: 'json' };
import { 生成功法, 校验功法, 建立功法索引 } from './arts.mjs';
import { resolveRound } from './round.mjs';

const sample = () => structuredClone(example.战况);
const plan = { 名称: '试作', 描述: '测试功法', 五行: '水', 大境界: '炼气', 品质: '凡' };
const build = (类型, 分配) => 生成功法({ ...plan, 类型, 分配 });
const hit = (r, key) => r.战报.find(e => e.事件 === key);
const sword = { 类型: '攻击', 目标: '顾青', 方式: '近身', 功法: 'art_002', 装备: '斩岩剑' };
const attack = (s, change = {}, 骰序 = [16, 9]) =>
  resolveRound(s, { 秦烈: { 主要: { ...sword, ...change } } }, { 骰序 });
const maintained = (s,n='顾青') => Object.values(s.阵法 ?? {}).find(f=>f.维持者.includes(n));
const field = (灵气 = 20) => ({ 功法: 'art_006', 已结阵: true, 灵气 });

test('新主动功法默认有标价，无消耗须点名，寿命按大境界逐年增加', () => {
  const make = (extra = {}) => 生成功法({ ...plan, 类型: '近身', 分配: { 伤害: 100 }, ...extra });
  assert.equal(make().消耗, '灵气: 2');
  assert.equal(make({ 关键词: ['消耗气血'] }).消耗, '气血: 2');
  assert.equal(make({ 关键词: ['无消耗'] }).消耗, undefined);
  assert.equal(make({ 消耗: '灵气: 4' }).消耗, '灵气: 4');
  for (const [大境界, 年数] of [['凡人', 1], ['炼气', 1], ['筑基', 2], ['金丹', 3], ['大乘', 8]]) {
    const art = make({ 大境界, 关键词: ['燃寿'] });
    assert.equal(art.消耗, '寿命: ' + 年数);
    assert.equal(Object.hasOwn(art, '关键词'), false);
  }
  for (const 关键词 of [['燃寿', '消耗气血'], ['无消耗', '燃寿']])
    assert.throws(() => make({ 关键词 }), /一种消耗/);
  assert.throws(() => make({ 消耗: '气血: 5', 关键词: ['燃寿'] }), /一种消耗/);
  assert.throws(() => make({ 消耗: '寿命: 0' }), /正整数/);
  assert.equal(校验功法(example.战况.功法库.art_007).消耗, undefined);
});

test('燃寿在生成时获得双倍预算，只用功法不启动通用燃血，明确燃血则两笔寿命叠加', () => {
  const s = sample();
  const spec = { ...plan, 类型: '近身', 分配: { 伤害: 100 } };
  const art = 生成功法({ ...spec, 关键词: ['燃寿'] });
  assert.equal(art.基础数值.伤害, 生成功法(spec).基础数值.伤害 * 2);
  assert.throws(() => 校验功法({ ...art, 消耗: '灵气: 2' }), /预算/);
  s.功法库.art_002 = art;
  const only = attack(s);
  const both = attack(s, { 燃血: true });
  assert.equal(only.轮后.秦烈.寿命, 128);
  assert.equal(both.轮后.秦烈.寿命, 127);
  assert.equal(hit(only, '消耗').燃血年数, undefined);
  assert.equal(hit(both, '消耗').燃血年数, 1);
  assert.equal(hit(both, '消耗').消耗.寿命, 2);
  assert.equal(hit(only, '命中').攻加值, 11);
  assert.equal(hit(both, '命中').攻加值, 13);
  assert.equal(hit(only, '伤害').攻击, 15);
  assert.equal(hit(both, '伤害').攻击, 22);
  assert.deepEqual(both.战况.功法库.art_002, art);
});

test('使用者与功法各取自己的大境界，叠加失手也各扣一次', () => {
  const s = sample();
  s.人物.秦烈.修炼进度 = { 大境界: '金丹', 小境界: '中期' };
  s.功法库.art_002 = 生成功法({ ...plan, 类型: '近身', 大境界: '筑基', 关键词: ['燃寿'],
    分配: { 伤害: 50, 穿透: 50 } });
  const r = attack(s, { 燃血: true }, [1, 10]);
  assert.equal(hit(r, '消耗').燃血年数, 3);
  assert.equal(hit(r, '消耗').消耗.寿命, 5);
  assert.equal(r.轮后.秦烈.寿命, 124);
  assert.equal(hit(r, '伤害'), undefined);
});

test('九类功法按类型生成，预算只在生成时分配', () => {
  assert.deepEqual(build('阵法', { 灵气容量: 50, 坚韧度: 50 }).基础数值, { 灵气容量: 20, 坚韧度: 4 });
  assert.deepEqual(build('护体', { 减免: 50, 灵防: 50 }).基础数值, { 减免: 1, 灵防: 10 });
  assert.deepEqual(build('神识', { 伤害: 100 }).基础数值, { 伤害: 2, 灵穿: 0 });
  for (const type of ['近身', '御物', '咒法']) {
    const art = build(type, { 伤害: 50, 灵穿: 50 });
    assert.deepEqual(art.基础数值, { 伤害: 1, 灵穿: 10, 穿透: 0 });
    assert.ok(!('分配' in art));
  }
  assert.deepEqual(build('身法').基础数值, { 遁速: 2 });
  assert.deepEqual(build('心法').基础数值, { 修炼速度: 2 });
  assert.ok(!('基础数值' in build('幻术')));
});

test('生成与读档拦截旧字段、错误预算、无效特效和未知状态', () => {
  const art = build('近身', { 伤害: 100 });
  for (const key of ['标签', '适用方式', '效果', '命中', '闪避']) {
    assert.throws(() => 校验功法({ ...art, [key]: 1 }), /未知功法字段/);
    assert.throws(() => build('近身', { [key]: 100 }), /分配/);
  }
  assert.throws(() => build('攻击', { 伤害: 100 }), /未知功法类型/);
  assert.throws(() => build('护体', { 灵防: 51, 减免: 50 }), /分配/);
  assert.throws(() => build('阵法', { 灵气容量: 100 }), /坚韧度/);
  assert.throws(() => build('幻术', { 控制: 100 }), /省略分配/);
  assert.throws(() => 校验功法({ ...art, 基础数值: { ...art.基础数值, 穿透: 1 } }), /预算/);
  const effects = [{ 触发: '出招时', 修正: '伤害', 数值: '+10%' }, { 触发: '命中后', 施加状态: '灼烧' }];
  for (const 品质 of ['凡', '黄', '玄']) assert.throws(() => 校验功法({ ...art, 品质, 特殊效果: effects }), /数量/);
  for (const 品质 of ['地', '天']) 校验功法({ ...art, 品质, 特殊效果: effects }, example.战况.状态库);
  assert.throws(() => 校验功法({ ...art, 特殊效果: [effects[1]] }, {}), /状态无效/);
  assert.throws(() => 校验功法({ ...build('幻术'), 特殊效果: [effects[0]] }), /特效触发/);
});

test('两名阵主共享同一功法，改名后施法照常，分别扣除灵气', () => {
  const s = sample();
  s.功法库.art_006.名称 = '护山阵';
  const index = 建立功法索引(s);
  assert.equal(index.get('顾青').get('art_006'), index.get('陆衡').get('art_006'));
  const charge = { 额外: { 类型: '结阵', 功法: 'art_006' } };
  const r = resolveRound(s, { 顾青: charge, 陆衡: charge });
  assert.match(hit(r, '结阵').文本, /护山阵/);
  assert.equal(maintained(r.战况).灵气, 13);
  assert.equal(maintained(r.战况,'陆衡').灵气, 11);
  assert.equal(r.轮后.顾青.灵气, 5);
  assert.equal(r.轮后.陆衡.灵气, 0);
  assert.deepEqual(r.战况.功法库, s.功法库);
});

test('缺失定义、错槽和阵法灵气越界在结算前报错', () => {
  const s = sample();
  delete s.功法库.art_001;
  assert.throws(() => attack(s), /功法库缺少/);
  const t = sample();
  t.人物.顾青.运转功法.护体 = 'art_006';
  assert.throws(() => attack(t), /运转功法不匹配/);
  const v = sample();
  v.阵法 = { 山门: { ...field(21), 维持者: ['顾青'] } };
  assert.throws(() => attack(v), /剩余灵气无效/);
});

test('近身和御物分别核对已学功法，错用或未学时不扣费', () => {
  const s = sample();
  for (const change of [{ 方式: '御物' }, { 功法: 'art_008' }, { 方式: '咒术', 装备: undefined, 功法: 'art_003' }]) {
    const r = attack(s, change);
    assert.ok(hit(r, '无效'));
    assert.equal(r.轮后.秦烈.灵气, r.轮前.秦烈.灵气);
  }
  const r = attack(s, { 方式: '御物', 功法: 'art_008' });
  assert.equal(hit(r, '伤害').穿透, 3);
  assert.equal(r.轮前.秦烈.灵气 - r.轮后.秦烈.灵气, 2);
});

test('纯叙事易容术只记录描述，无法造成攻击或控制', () => {
  const r = resolveRound(sample(), { 陆衡: {
    主要: { 类型: '攻击', 方式: '幻术', 功法: 'art_007', 目标: '沈砚' },
    额外: { 类型: '使用', 功法: 'art_007' },
  } });
  assert.match(hit(r, '无效').文本, /叙事幻术/);
  assert.match(hit(r, '使用').文本, /易容术.*容貌/);
  assert.equal(hit(r, '命中'), undefined);
  assert.equal(hit(r, '状态'), undefined);
  assert.deepEqual(r.轮后, r.轮前);
});

test('装备与功法基础先相加，同类特效仍只取最强值', () => {
  const s = sample();
  const p = s.人物.顾青;
  s.参战.顾青.装备栏.头部 = '玄铁盔';
  s.功法库.a = 生成功法({ ...plan, 类型: '心法', 特殊效果: [{ 触发: '运转时', 修正: '灵防', 数值: '+12' }] });
  s.功法库.b = build('身法');
  p.持有.功法.push('a', 'b');
  Object.assign(p.运转功法, { 心法: 'a', 身法: 'b' });
  p.体质 = { 效果: { 灵防: '+10' } };
  s.功法库.art_002.特殊效果 = [{ 触发: '出招时', 修正: '伤害', 数值: '+3' }];
  const head = { 类型: '精准', 部位: '头部' };
  assert.equal(hit(attack(s, head, [15, 9]), '命中').结果, '未命中');
  const r = attack(s, head, [16, 9]);
  assert.equal(r.轮前.顾青.遁速, 16);
  assert.equal(hit(r, '伤害').灵防, 40 + 20 + 12);
  assert.equal(hit(r, '伤害').攻击, 13 + 3);
});

test('护体成功偏转才移除一层灼烧，破甲重算不重复触发', () => {
  const s = sample();
  s.人物.顾青.资源池.战斗状态.push({ 名称: '灼烧', 来源: '火符', 层数: 3, 效果: {} });
  const r = attack(s, { 类型: '精准', 部位: '头部' });
  assert.ok(hit(r, '破甲'));
  assert.equal(r.战况.人物.顾青.资源池.战斗状态[0].层数, 1);
  s.人物.顾青.资源池.灵气损失 = 18;
  const failed = attack(s, { 类型: '精准', 部位: '头部' });
  assert.ok(hit(failed, '偏转失败'));
  assert.equal(failed.战况.人物.顾青.资源池.战斗状态[0].层数, 2);
});

test('攻阵减伤，破阵加守分，成功后只扣阵法灵气', () => {
  const s = sample();
  s.阵法 = { 山门: { ...field(), 维持者: ['顾青'] } };
  const r = attack(s, { 目标类型: '阵法' });
  assert.equal(hit(r, '攻阵').原伤, 13);
  assert.equal(hit(r, '攻阵').实扣灵气, 2);
  assert.equal(maintained(r.战况).灵气, 16);
  assert.deepEqual(r.战况.人物.顾青, s.人物.顾青);
  const 主要 = { 类型: '攻击', 方式: '破阵', 目标: '顾青' };
  const attempt = die => resolveRound(s, { 秦烈: { 主要 } }, { 骰序: [die, 9] });
  const miss = attempt(17);
  assert.equal(hit(miss, '命中').守分, 22);
  assert.equal(maintained(miss.战况).灵气, 18);
  assert.equal(hit(attempt(18), '破阵').实扣灵气, 10);
  const burn = resolveRound(s, { 秦烈: { 主要: { ...主要, 燃血: true } } }, { 骰序: [17, 9] });
  assert.equal(hit(burn, '命中').攻分, hit(miss, '命中').攻分 + 2);
  assert.equal(hit(burn, '破阵').实扣灵气, 15);
  assert.equal(hit(attack(s, { 目标类型: '阵法', 燃血: true }), '攻阵').原伤, 19);
  s.功法库.art_006.基础数值.坚韧度 = 1;
  assert.equal(hit(attempt(16), '破阵').实扣灵气, 10);
  assert.equal(hit(attack(s, { 目标类型: '阵法' }), '攻阵').实扣灵气, 6);
});

test('符箓攻阵绕过保护，阵破无溢伤、无附加状态，缺阵不消耗物品', () => {
  const s = sample();
  const orders = { 顾青: { 主要: { 类型: '保护', 目标: '沈砚' } },
    秦烈: { 额外: { 类型: '符箓', 目标: '沈砚', 目标类型: '阵法', 物品: '火星符' } } };
  const run = () => resolveRound(s, orders, { 骰序: [20, 9] });
  assert.equal(run().战况.人物.秦烈.持有.物品.火星符.数量, 1);
  s.人物.沈砚.持有.功法.push('art_006');
  s.阵法 = { 山门: { ...field(1), 维持者: ['沈砚'] } };
  const r = run();
  assert.equal(hit(r, '保护'), undefined);
  assert.equal(hit(r, '攻阵').实扣灵气, 1);
  assert.equal(r.战况.阵法, undefined);
  assert.deepEqual(r.轮后.沈砚, r.轮前.沈砚);
  assert.equal(r.战况.人物.秦烈.持有.物品.火星符, undefined);
});

test('结阵依功法容量充满生效，受损后运转至阵破', () => {
  const s = sample();
  s.功法库.art_006.基础数值.灵气容量 = 15;
  const charge = { 顾青: { 额外: { 类型: '结阵', 功法: 'art_006' } } };
  const partial = resolveRound(s, charge).战况;
  const full = resolveRound(partial, charge).战况;
  assert.deepEqual(maintained(full), {...field(15),阵营:'青岚',维持者:['顾青']});
  const damage = state => hit(attack(state, { 类型: '精准', 部位: '头部' }), '伤害').减免;
  assert.equal(damage(partial), 0);
  assert.equal(damage(full), 3);
  const dented = attack(full, { 目标类型: '阵法' }).战况;
  assert.deepEqual(maintained(dented), {...field(11),阵营:'青岚',维持者:['顾青']});
  assert.equal(damage(dented), 3);
  maintained(dented).灵气 = 1;
  const broken = attack(dented, { 目标类型: '阵法' }).战况;
  assert.equal(damage(broken), 0);
});
