import test from 'node:test';
import assert from 'node:assert/strict';
import { 生成装备, 登记装备, 装备回执, 创建装备生成器 } from './generate.mjs';
import { 子类模板, 词条偏好 } from './types.mjs';
import { 外形, 穿戴外形, 特有外形, 常规兵器 } from './appearances.mjs';
import { 模板, 类型表 } from '../effects/catalog.mjs';
import { 读取配装 } from '../combat/equipment.mjs';
import { 试招场景 } from '../balance/lineups.mjs';
import { resolveRound } from '../combat/round.mjs';

const 生成 = spec => 生成装备({ L: 1, Q: 4, ...spec }, { 随机: () => 0 });
const 鞋 = { 位置: '足部', 子类: '刀剑', 攻击动作: { 近身: '以鞋跟踢刺' }, 五行: '金' };

test('武器描述分类可独立指定，暗器沿用射器，御剑沿用刀剑', () => {
  const 归类 = {
    刀剑:'重剑 双剑 软剑 匕首', 长兵:'长棍 长戟 三尖两刃刀 长柄镰刀',
    重器:'宝塔 大钟 巨尺 山岳 石碑 金砖', 软兵:'拂尘 长绫 飞索 锁魂链 流星锤',
    射器:'飞针 飞刀 飞镖 袖箭', 乐器:'古筝 铜铃 唢呐 战鼓 埙',
    术器:'莲灯 法杖 宝瓶 铜钱 念珠 画卷 玉简 符笔 法铃', 阵器:'棋盘 阵柱 阵图 罗盘 棋子',
    幡类:'万魂幡 驭兽幡 引魂幡 镇灵幡', 奇门:'五行刺 飞环 双环 双节棍 判官笔',
  };
  for (const [子类,器型] of Object.entries(归类)) for (const 描述分类 of 器型.split(' ')) {
    const {装备}=生成装备({L:2,Q:3},{描述分类,随机:()=>0});
    assert.deepEqual([装备.类型,装备.子类],['武器',子类],描述分类);
    assert.ok(装备.名称.endsWith(描述分类));
    assert.deepEqual(装备.攻击动作,子类模板[子类].动作);
  }
  assert.equal(生成装备({L:1,Q:1},{描述分类:'环'}).装备.子类,'奇门');
  assert.ok(!Object.hasOwn(子类模板,'暗器') && !Object.hasOwn(子类模板,'飞剑'));
  assert.ok(!Object.values(外形).flat().some(([形])=>形==='飞剑'));
  assert.ok(生成({子类:'刀剑'}).装备.攻击动作.御物);
});

test('初版 35 种武器均可随机出现，混合子类先按 2∶1 分池，批量避重只在池内进行', () => {
  const 形态=装备=>外形[装备.子类].find(([形])=>装备.名称.endsWith(形))?.[0];
  assert.equal(常规兵器.size,35);
  const seen=new Set();
  let seed=174;
  const 随机=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32;
  const 抽=创建装备生成器({随机});
  const req={L:2,Q:2,位置:'武器'};
  let n=0;
  for (let i=0;i<600;i++) {
    const 形=形态(抽(req).装备);
    if (常规兵器.has(形)) { seen.add(形); n++; }
  }
  assert.deepEqual(seen,常规兵器);
  assert.ok(n>600*0.6 && n<600*0.8,n);
  for (const [子类,t] of Object.entries(子类模板)) {
    if (t.默认!=='武器') continue;
    const 原有=外形[子类].filter(([k])=>常规兵器.has(k)).length;
    if (!原有 || 原有===外形[子类].length) continue;
    let r;
    const 货架=创建装备生成器({随机:()=>r});
    for (let i=0;i<30;i++) {
      r=(i+0.5)/30;
      const 形=形态(货架({...req,子类,关键词:['命中']}).装备);
      assert.equal(常规兵器.has(形), i<20, 子类+' · '+形);
    }
  }
  assert.match(抽({...req,子类:'射器'},{描述分类:'飞针'}).装备.名称,/飞针$/);
});

test('幡类偏向灵兽联动，精确指定仍可生成其他效果', () => {
  function 命中量(子类) {
    let seed=3137, n=0;
    const 随机=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32;
    for(let i=0;i<160;i++) {
      const r=生成装备({L:2,Q:2,子类},{随机});
      if(r.词条.some(t=>t.触发==='放出后')) n++;
    }
    return n;
  }
  assert.ok(命中量('幡类')>命中量('刀剑')+40);
  const 幡=生成({子类:'幡类',关键词:['灵宠']});
  assert.deepEqual(幡.需外部提供,['灵兽']);
  assert.equal(生成({子类:'幡类',关键词:['穿透']}).词条[0].名称,'穿透');
});

test('整件装备保留自定义名称、描述和动作，名称与动作文本不修改预算或数据', () => {
  const 原件 = 生成({ ...鞋, 关键词: ['穿透', '暴击倍率'] });
  const 定制 = { 名称: '踏雪穿云', 描述: '一双黑色高跟鞋，鞋跟由玄铁锻成。', 攻击动作: { 近身: '以鞋跟踢刺' } };
  const r = 生成({ ...鞋, 关键词: ['穿透', '暴击倍率'], ...定制 });
  for (const k of Object.keys(定制)) assert.deepEqual(装备回执(r)[k], 定制[k]);
  assert.deepEqual(r.预算, 原件.预算);
  assert.deepEqual(r.词条, 原件.词条);
  assert.deepEqual(r.装备.五行精华, 原件.装备.五行精华);
  const 柜 = 生成({ 位置: '武器', 子类: '重器', 名称: '乾坤百纳柜', 攻击动作: { 御物: '驱使衣柜凌空砸落' } });
  assert.deepEqual(柜.装备.攻击动作, { 御物: '驱使衣柜凌空砸落' });
  assert.doesNotMatch(柜.装备.描述, /锤|斧|鼎/);
  assert.ok(生成(鞋).装备.名称.endsWith('刃跟鞋'));
});

test('器物名只影响文案，琴笛共用同一模板，两个文本字段可独立指定', () => {
  const a = 生成({ 子类: '乐器', 名称: '春归古琴' });
  const b = 生成({ 子类: '乐器', 名称: '长青竹笛' });
  assert.match(a.装备.描述, /琴/);
  assert.match(b.装备.描述, /竹/);
  const 数值 = ({ 装备: { 名称, 描述, ...rest }, ...r }) => ({ ...rest, ...r });
  assert.deepEqual(数值(a), 数值(b));
  const 描述 = '一管竹笛，笛尾系着半截褪色的红线。';
  const c = 生成({ 子类: '乐器', 描述 });
  assert.ok(c.装备.名称.endsWith('竹笛'));
  assert.equal(c.装备.描述, 描述);
});

test('所有子类和位置都可以独立组合，默认动作、格挡资格由位置决定', () => {
  const ids = new Set(模板.map(t => t.编号));
  for (const [子类, 预设] of Object.entries(子类模板)) {
    for (const id of Object.keys(预设.偏好)) assert.ok(ids.has(id), id);
    for (const 位置 of 类型表) {
      const r = 生成({ 位置, 子类 });
      assert.equal(r.装备.类型, 位置);
      assert.equal(r.装备.子类, 子类);
      assert.equal(!!r.装备.攻击动作, 位置 === '武器');
      const 库 = {}, 件 = 登记装备(库, 'id', r);
      const 槽 = ['武器', '饰品'].includes(位置) ? 位置 + '一' : 位置;
      const 装 = 读取配装({ 件 }, { 装备栏: { [槽]: '件' } }, {}, 库);
      assert.equal(装.格挡.length, Number(位置 === '武器'));
    }
  }
  assert.equal(词条偏好({ 子类: '扇类', 类型: '头部' }, 'P15'), 7.5);
  assert.equal(词条偏好({ 子类: '扇类', 类型: '足部' }, 'P15'), 5);
  assert.equal(词条偏好({ 子类: '其他', 类型: '足部' }, 'P07'), 1.5);
});

test('显式空动作关闭攻击，穿戴件获得出招词条须有动作，饰品只能提供效果', () => {
  assert.equal(生成({ 子类: '盾牌', 攻击动作: {} }).装备.攻击动作, undefined);
  assert.throws(() => 生成({ 位置: '足部', 关键词: ['穿透'] }), /不适用/);
  assert.throws(() => 生成({ 子类: '刀剑', 攻击动作: {}, 关键词: ['穿透'] }), /不适用/);
  assert.throws(() => 生成({ ...鞋, 位置: '饰品' }), /饰品/);
  assert.throws(() => 生成({ ...鞋, 关键词: ['格挡判定'] }), /不适用/);
  assert.equal(生成({ 位置: '饰品', 关键词: ['穿透'] }).词条[0].名称, '穿透');
  for (const 攻击动作 of [null, [], '近身', { 咒法: '火球' }, { 近身: ' ' }, { 御物: 10 }, { 近身: '踢', 伤害: 1000 }])
    assert.throws(() => 生成({ ...鞋, 攻击动作 }), /攻击动作/);
  for (const bad of [{ 名称: 123 }, { 描述: {} }, { 描述: '  ' }]) assert.throws(() => 生成(bad), /文本/);
});

test('鞋跟踢刺能穿透和吸血，换回剑后这两种收益均不转移', () => {
  const r = 生成({ ...鞋, 关键词: ['吸血', '穿透'] });
  const { 战况, 指令 } = 试招场景({}, {});
  战况.物品库 = {};
  战况.人物.试招者.持有.装备.鞋 = 登记装备(战况.物品库, 'shoe', r);
  战况.参战.试招者.装备栏.足部 = '鞋';
  战况.人物.试招者.资源池.气血损失 = 6;
  function 打(装备) {
    const plan = 指令(战况);
    plan.试招者.主要.装备 = 装备;
    plan.对手 = { 主要: { 类型: '跳过' } };
    const { 战报 } = resolveRound(战况, plan, { 骰序: [14, 6] });
    return 事件 => 战报.find(x => x.事件 === 事件);
  }
  const 踢 = 打('鞋'), 斩 = 打('剑');
  assert.equal(踢('命中').攻击动作, '以鞋跟踢刺');
  assert.equal(踢('伤害').穿透, r.装备.五行精华.火 + Number(r.装备.效果.穿透));
  assert.ok(踢('吸血').实回气血 > 0);
  assert.equal(斩('伤害').穿透, 0);
  assert.equal(斩('吸血'), undefined);
});

test('每条器物专属文案都是独立完整段落，批量生成先避开近期用过的名字和描写', () => {
  const rows = Object.values({ ...外形, ...穿戴外形, ...特有外形 }).flat();
  const texts = rows.flatMap(x => x.slice(1));
  assert.equal(new Set(texts).size, texts.length);
  for (const s of texts) assert.match(s, /^[^。]+。[^。]+。$/);
  for (const 子类 of ['乐器', '盾牌', '刀剑', '扇类', '轻甲', '重甲']) {
    const 批次 = 创建装备生成器({ 随机: () => 0 });
    const 货架 = Array.from({ length: 20 }, () => 批次({ L: 2, Q: 3, 五行: '金', 子类 }).装备);
    assert.equal(new Set(货架.map(x => x.名称.slice(0, 2))).size, 20, 子类);
    assert.equal(new Set(货架.map(x => x.描述)).size, 20, 子类);
  }
  const spec = { L: 1, Q: 4, 子类: '乐器' };
  const 甲 = 生成(spec).装备;
  const 乙 = 生成装备(spec, { 存档: { 物品库: { 甲 } }, 随机: () => 0 }).装备;
  assert.notEqual(甲.名称, 乙.名称);
  assert.notEqual(甲.描述, 乙.描述);
});
