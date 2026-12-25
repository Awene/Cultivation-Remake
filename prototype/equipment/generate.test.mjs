import test from 'node:test';
import assert from 'node:assert/strict';
import { 创建装备生成器, 生成装备, 装备工具定义, 登记装备, 装备回执 } from './generate.mjs';
import { 五行表, 精华总量, 分配精华 } from './essence.mjs';
import { 类型表, 模板 } from '../effects/catalog.mjs';
import { 读取配装 } from '../combat/equipment.mjs';
import { 主五行, 伤害 } from '../combat/rules.mjs';
import { resolveRound } from '../combat/round.mjs';
import { 试招场景 } from '../balance/lineups.mjs';

const 默认 = { L: 1, Q: 3 };
const 出一件 = (input, r = 0) => 生成装备({ ...默认, ...input }, { 随机: () => r });
const 往返 = x => JSON.parse(JSON.stringify(x));

test('未点名条件时同一格挡回血可为普通、同五行灵根或低血，预算与条数不变', () => {
  const make = (r, 五行='木') => 出一件({位置:'武器',五行,关键词:['格挡','气血']}, r);
  const results = Array.from({length:100},(_,i)=>make(i/100));
  assert.equal(results.filter(x=>x.词条[0].条件?.灵根==='木').length,10);
  assert.equal(results.filter(x=>x.词条[0].条件?.自身气血低于===30).length,10);
  assert.equal(results.filter(x=>!x.词条[0].条件).length,80);
  assert.equal(make(0.85,'混沌').词条[0].条件,undefined);
  assert.ok(results.every(x=>x.词条.length===1 && x.预算.总额===25));
  assert.equal(results[0].装备.触发效果[0].恢复气血,7);
  assert.equal(results[85].装备.触发效果[0].恢复气血,9);
});

test('格挡蓄力原本受限，附加灵根后仍能提高这一条的可兑换强度', () => {
  const make = 关键词 => 出一件({位置:'武器',五行:'火',Q:2,关键词});
  const a = make(['格挡蓄力']), b = make(['格挡蓄力','火灵根']);
  assert.equal(a.预算.总额,b.预算.总额);
  assert.equal(a.装备.触发效果[0].获得蓄力,1);
  assert.equal(b.装备.触发效果[0].获得蓄力,2);
});

test('装备可按灵根限定出招与格挡效果，保留条件、文案和预算', () => {
  for (const [关键词,时机] of [[['土灵根','格挡','蓄力'],'格挡成功后'],[['土灵根','增伤'],'出招时']]) {
    const r = 出一件({ 位置:'武器',关键词 });
    assert.deepEqual(r.装备.触发效果[0].条件,{灵根:'土'});
    assert.equal(r.装备.触发效果[0].触发,时机);
    assert.deepEqual(r.未匹配,[]);
    assert.match(r.词条[0].描述,/使用者拥有土灵根/);
    assert.ok(r.预算.已用 <= r.预算.总额 + 1e-8);
  }
});

test('DS 统一入口只暴露十一个字段，随机、定向与关键词共用 L 和 Q', () => {
  const { name, parameters: p } = 往返(装备工具定义).function;
  assert.equal(name, 'generate_equipment');
  assert.deepEqual(p.required, ['L', 'Q']);
  assert.equal(p.additionalProperties, false);
  assert.deepEqual(Object.keys(p.properties), ['L', 'Q', '名称', '描述', '五行', '位置', '子类', '倾向', '关键词', '适配对象', '攻击动作']);
  assert.equal(出一件({}).模式, '随机');
  assert.deepEqual(出一件({ 关键词: [] }), 出一件({}));
  assert.equal(出一件({ 倾向: '防御' }).模式, '定向');
  const r = 出一件({ 五行: '火', 子类: '刀剑', 关键词: ['吸血'] });
  assert.equal(r.模式, '精确');
  assert.equal(r.装备.类型, '武器');
  assert.equal(r.装备.子类, '刀剑');
  assert.equal(r.装备.品质, '地');
  assert.equal(r.装备.大境界, '炼气');
  assert.equal(r.五行, '火');
  assert.deepEqual(r.词条.map(x => x.名称), ['吸血']);
  const mixed = 出一件({ 关键词: ['吸血'], 倾向: '进攻', 位置: '武器' });
  assert.equal(mixed.词条.length, 2);
  assert.ok(mixed.词条.some(x => x.名称 === '吸血'));
  assert.ok(mixed.预算.已用 <= mixed.预算.总额);
});

test('仅 L、Q 可覆盖所有品阶，结果能通过物品库与配装校验', () => {
  const 位置集 = new Set();
  for (let L = 0; L <= 8; L++) for (let Q = 0; Q <= 4; Q++) {
    for (let i = 0; i < 类型表.length; i++) {
      const result = 往返(出一件({ L, Q }, (i + 0.5) / 类型表.length));
      const { 装备, 词条, 五行 } = result;
      位置集.add(装备.类型);
      assert.ok(装备.名称 && 装备.描述 && 装备.子类 && 词条.length);
      assert.equal(主五行(装备.五行精华), 五行);
      assert.equal(装备.五行, undefined);
      const 库 = {};
      const 件 = 登记装备(库, '货品', result);
      assert.deepEqual(件, { 物品ID: '货品', 来源: '正式', 完整度: 100 });
      const 槽 = ['武器', '饰品'].includes(装备.类型) ? 装备.类型 + '一' : 装备.类型;
      const 配装 = 读取配装({ 件 }, { 装备栏: { [槽]: '件' } }, {}, 往返(库));
      assert.equal(配装.按槽.get(槽).装备.子类, 装备.子类);
      assert.equal(配装.饰品.length, Number(装备.类型 === '饰品'));
    }
  }
  assert.deepEqual(位置集, new Set(类型表));
});

test('所有品阶及主五行在抖动两端和中间值均守恒，混沌只并列最高两项', () => {
  for (let L = 0; L <= 8; L++) for (let Q = 0; Q <= 4; Q++) {
    for (const 五行 of 五行表) for (const r of [0, 0.5, 0.999999]) {
      const e = 分配精华({ L, Q, 五行, 倾向: '进攻' }, { 类型: '武器', 子类: '刀剑' }, () => r);
      const 数值 = Object.values(e);
      assert.equal(数值.length, 5);
      assert.ok(数值.every(n => Number.isSafeInteger(n) && n >= 0));
      assert.equal(数值.reduce((a, b) => a + b), 精华总量(L, Q));
      assert.equal(主五行(e), 五行);
      assert.equal(数值.filter(n => n === Math.max(...数值)).length, 五行 === '混沌' ? 2 : 1);
    }
  }
  const req = { L: 2, Q: 3, 五行: '水', 子类: '戒指' };
  const a = 出一件(req, 0.1), b = 出一件(req, 0.8);
  assert.notDeepEqual(a.装备.五行精华, b.装备.五行精华);
  assert.equal(a.五行, '水');
  assert.equal(a.装备.攻击动作, undefined);
});

test('不指定五行时同一器型仍能抽到全部五种单属性', () => {
  const 抽样 = Array.from({ length: 40 }, (_, i) => 出一件({ 子类: '刀剑', 关键词: ['吸血'] }, i / 40).五行);
  assert.deepEqual(new Set(抽样), new Set(['金', '木', '水', '火', '土']));
});

test('单层子类有默认位置，显式位置覆盖默认，只有武器默认提供出招动作', () => {
  for (const 子类 of ['刀剑', '长兵', '重器', '盾牌']) {
    const x = 出一件({ 子类 }).装备;
    assert.equal(x.类型, '武器');
    assert.ok(x.攻击动作.近身 && x.攻击动作.御物);
  }
  assert.deepEqual(出一件({ 子类: '拳套' }).装备.攻击动作, { 近身: '挥拳击打' });
  assert.equal(出一件({ 子类: '法衣' }).装备.攻击动作, undefined);
  assert.equal(出一件({ 子类: '刀剑', 位置: '袜装' }).装备.类型, '袜装');
  assert.equal(出一件({ 位置: '足部' }).装备.攻击动作, undefined);
  assert.equal(出一件({ 子类: '其他', 位置: '武器', 名称: '莲灯' }).装备.名称, '莲灯');
  assert.throws(() => 出一件({ 子类: '古琴' }), /子类可选/);
  assert.throws(() => 出一件({ 子类: '莲灯' }), /子类可选/);
});

test('关键词约束可选位置，保留负面、附加限制和空位规则', () => {
  assert.equal(出一件({ 关键词: ['五行克制倍率'] }).装备.类型, '饰品');
  assert.notEqual(出一件({ 关键词: ['反伤'] }).装备.类型, '武器');
  assert.throws(() => 出一件({ 子类: '刀剑', 关键词: ['反伤'] }), /不适用/);
  assert.throws(() => 出一件({ 关键词: ['加剧破损', '反伤'] }), /共同适用/);
  for (let Q = 0; Q <= 4; Q++) {
    const r = 出一件({ Q, 关键词: ['低血', '增伤', '耗血'] }, 0.6);
    assert.equal(r.装备.类型, '武器');
    assert.equal(r.装备.代价.参数, '额外耗血');
    assert.equal(r.词条.length, Q <= 2 ? 3 : 4);
    assert.ok(r.词条.some(x => x.条件?.自身气血低于 === 30));
    const 摘要 = 装备回执(r).词条;
    assert.match(摘要.find(x => x.名称 === '低血增伤').描述, /气血低于 30%.*每轮首次/);
    assert.ok(摘要.find(x => x.类别 === '负面').描述.includes('额外消耗 ' + r.装备.代价.数值 + ' 点气血'));
    assert.ok(r.预算.返还 > 0 && r.预算.返还 <= r.预算.基础 / 4);
  }
  assert.equal(出一件({ 关键词: ['格挡', '负面'], 子类: '盾牌' }).词条.length, 4);
});

test('成品说明区分每轮免疫与每场保命，保留原战斗字段', () => {
  const r = 出一件({ 位置: '饰品', 关键词: ['避毒'] });
  assert.equal(装备回执(r).词条[0].描述, '每轮首次被施加中毒时，免疫本次中毒。');
  assert.deepEqual(r.装备.触发效果, [{ 触发: '受到状态前', 条件: { 状态: '中毒' }, 阻止: true }]);
  assert.equal(出一件({ 关键词: ['阻止眩晕'] }).词条[0].描述, '每轮首次被施加眩晕时，免疫本次眩晕。');
  assert.equal(出一件({ 关键词: ['保命'] }).词条[0].描述, '每场战斗首次受到致命伤害时，保留 1 点气血。');
});

test('点名模板时省略位置也能选中适用类型，DS 只接收成品摘要', () => {
  for (const t of 模板) {
    const r = 出一件({ L: 2, Q: 4, 关键词: [t.名称] });
    assert.ok(t.类型.includes(r.装备.类型), t.名称);
    assert.equal(r.词条[0].名称, t.名称);
    const 摘要 = 往返(装备回执(r));
    assert.equal(摘要.名称, r.装备.名称);
    assert.deepEqual(摘要.词条, r.词条.map(({ 名称, 描述 }) => ({ 名称, 描述 })));
    assert.match(摘要.词条[0].描述, /。$/);
    assert.doesNotMatch(摘要.词条[0].描述, /undefined|NaN|受到状态前|待施加层数|本件出招/);
    assert.equal(摘要.预算, undefined);
    assert.equal(摘要.装备, undefined);
  }
  const 摘要 = 装备回执(出一件({ 子类: '刀剑', Q: 2, 关键词: ['蓄力回血', '格挡'] }));
  assert.deepEqual(摘要.需外部提供, ['蓄力']);
  assert.deepEqual(摘要.未匹配, ['格挡']);
});

test('适配对象只读，指定玩家与解析后的姓名等价', () => {
  const 存档 = { 人物: { 凌云: { 持有: { 功法: ['功'] } } }, 功法库: { 功: { 消耗蓄力: 1 } } };
  const 快照 = 往返(存档);
  const env = { 存档, 玩家名: '凌云', 随机: () => 0.33 };
  const 请求 = { ...默认, 倾向: '辅助', 关键词: ['格挡', '气血', '蓄力'], 子类: '盾牌', 五行: '混沌' };
  const 执行 = 适配对象 => 生成装备({ ...请求, 适配对象 }, env);
  assert.deepEqual(执行('玩家'), 执行('凌云'));
  assert.throws(() => 执行('旁人'), /找不到适配对象/);
  assert.deepEqual(存档, 快照);
});

test('普通生成按 L、Q 核定预算，内部批次可独立增减效果预算', () => {
  const 请求 = { L: 2, Q: 3, 子类: '刀剑', 关键词: ['吸血'] };
  const 随机 = () => 0.3;
  const 普通生成 = 创建装备生成器({ 随机 });
  const 普通 = 普通生成(请求);
  assert.equal(普通.预算.基础, 250);
  for (const key of ['预算', '额外百分比', '预算使用比例', '预留预算'])
    assert.throws(() => 普通生成({ ...请求, [key]: 50 }), /不接受字段/);
  for (const 额外百分比 of [-40, 20]) {
    const 内部 = 创建装备生成器({ 随机, 额外百分比 })(请求);
    assert.equal(内部.预算.基础, 250 * (1 + 额外百分比 / 100));
    assert.deepEqual(内部.装备.五行精华, 普通.装备.五行精华);
    const 吸血 = r => parseFloat(r.装备.触发效果[0].吸血);
    assert.equal(Math.sign(吸血(内部) - 吸血(普通)), Math.sign(额外百分比));
  }
  assert.deepEqual(普通生成(请求).预算, 普通.预算);
});

test('禁止通过旧模式、额外参数、文本或嵌套对象提交数值', () => {
  for (const key of ['模式', '效果', '核心效果', '品质', '境界', '额外百分比', '五行精华', '数值', '随机'])
    assert.throws(() => 出一件({ [key]: 1 }), /不接受字段/);
  for (const bad of [null, {}, { L: 0 }, { Q: 0 }, { L: 1.5, Q: 2 }, { L: 9, Q: 0 }, { L: '1', Q: 0 }, { L: 1, Q: 5 }])
    assert.throws(() => 生成装备(bad));
  for (const bad of [{ 关键词: '吸血' }, { 关键词: ['吸血1000%'] }, { 关键词: [{ 吸血: 1 }] }, { 五行: '雷' },
    { 子类: '剑+50' }, { 倾向: '破甲' }, { 位置: '武器一' }]) assert.throws(() => 出一件(bad));
});

test('高阶水精华按装备境界折为百分点，受损先扣精华，低阶与天生攻防保持原值', () => {
  const 试算 = (武器, 防具) => 伤害({ 方式: '近身', 攻: { L: 1, 技艺: { 炼体: 100 } }, 守: { 常驻: [], 灵气: 20 }, 武器, 防具 });
  const 大乘 = 出一件({ L: 8, Q: 4, 子类: '刀剑', 五行: '水', 关键词: ['吸血'] }).装备;
  const n = Math.round(大乘.五行精华.水 / 1e7);
  assert.ok(n > 0 && n < 100);
  const r = 试算(大乘, { ...大乘, 完整度: 50 });
  assert.equal(r.灵穿, n);
  assert.equal(r.灵防, Math.round(大乘.五行精华.水 * 0.75 / 1e7));
  const 无品阶 = { 五行精华: { 水: 18 } };
  assert.equal(试算(无品阶).灵穿, 18);
  assert.equal(试算({ ...无品阶, 大境界: '金丹' }).灵穿, 18);
  assert.equal(试算({ ...无品阶, 类型: '武器', 大境界: '炼气' }).灵穿, 18);
});

test('生成、登记、读档、实际出招与吸血结算使用同一件成品', () => {
  const { 战况, 指令 } = 试招场景({}, {});
  const r = 出一件({ 子类: '刀剑', 五行: '金', 关键词: ['吸血'] });
  战况.物品库 = {};
  战况.人物.试招者.持有.装备.剑 = 登记装备(战况.物品库, 'eq', r);
  assert.throws(() => 登记装备(战况.物品库, 'eq', r), /已存在/);
  r.装备.五行精华.金 = 0;
  assert.ok(战况.物品库.eq.五行精华.金 > 0);
  战况.人物.试招者.资源池.气血损失 = 6;
  const plan = 指令(战况);
  plan.对手 = { 主要: { 类型: '跳过' } };
  const { 战报 } = resolveRound(往返(战况), plan, { 骰序: [14, 6] });
  assert.equal(战报.find(x => x.事件 === '命中').攻击动作, '挥刃斩击');
  assert.equal(战报.find(x => x.事件 === '吸血').实回气血, 2);
});
