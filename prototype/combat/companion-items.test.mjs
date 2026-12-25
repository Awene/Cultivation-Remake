import assert from 'node:assert/strict';
import { test } from 'node:test';
import inventory from './inventory.json' with { type: 'json' };
import { 编入战况 } from './companions.mjs';
import { resolveRound } from './round.mjs';
import { 结算战斗 } from './session.mjs';

const 五行精华 = { 金: 1, 木: 3, 水: 0, 火: 0, 土: 1 };
const 进攻 = { 类型: '攻击', 方式: '近身', 目标: '秦烈' };
const 跳过 = { 类型: '跳过' };
const use = (物品, 目标) => ({ 类型: '使用', 物品, 目标 });
const order = 额外 => ({ 小青: { 额外 } });
const events = (r, key) => r.战报.filter(e => e.事件 === key);
const run = (s, 指令, options = {}) => resolveRound(s, 指令, { 玩家名: '顾青', 骰序: [20, 1], ...options });

function scene(类别 = '灵兽') {
  const s = structuredClone(inventory.战况);
  const p = s.人物.顾青;
  p.出战配置 = { 类别, 名称: '小青' };
  const part = { 名称: '天然', 五行精华 };
  const data = 类别 === '灵兽' ? {
    种族: '灵猿', 寿元: { 年龄: 8, 寿命: 100 }, 属性: { ...p.属性, 机敏: 20 },
    修炼进度: { ...p.修炼进度 }, 天然攻击: part, 天然防御: part,
    资源池: { 气血损失: 0, 灵气损失: 0 },
  } : {
    大境界: '炼气', 灵气容量: 10, 五行精华, 资源池: { 结构损失: 0, 灵气损失: 0 },
  };
  p.持有[类别] = { 小青: { 数量: 1, 品质: '凡', 体型: '中型', ...data } };
  s.物品库.medicine = { ...s.物品库.pill, 效果: { 恢复气血: 5 } };
  s.物品库.bomb = { ...s.物品库.pill, 名称: '爆炸符', 形式: '符箓', 消耗: '灵气: 3', 效果: { 直接伤害: 7 } };
  Object.assign(p.持有.物品, { medicine: 1, bomb: 1 });
  return s;
}

test('灵兽用主人库存喂药，主要动作和主人本人的额外动作照常执行', () => {
  const s = scene();
  const r = run(s, {
    小青: { 主要: 进攻, 额外: use('medicine') },
    顾青: { 额外: { 类型: '传递', 物品: 'pill', 目标: '秦烈' } },
  });
  assert.equal(r.轮后.顾青.气血 - r.轮前.顾青.气血, 5);
  assert.equal(events(r, '命中')[0].行动者, '小青');
  assert.equal(events(r, '物品')[0].持有者, '顾青');
  assert.equal(events(r, '物品')[0].行动者, '小青');
  assert.equal(r.战况.人物.顾青.持有.物品.medicine, undefined);
  assert.deepEqual(r.战况.人物.小青.持有.物品, {});
  assert.equal(r.战况.人物.秦烈.持有.物品.pill, 2);
  assert.equal(s.人物.顾青.持有.物品.medicine, 1);
});

test('主人眩晕不妨碍灵兽代喂旧版丹药，傀儡断控期间不取用物品', () => {
  for (const k of ['灵兽', '傀儡']) {
    const s = scene(k);
    s.人物.顾青.资源池.战斗状态.push({ 名称: '眩晕', 层数: 1, 来源: '秦烈', 效果: {} });
    const r = run(s, order(use('pill', '顾青')));
    assert.equal(r.战况.人物.顾青.持有.物品.pill, k === '灵兽' ? 1 : 2);
    assert.equal(r.轮后.顾青.气血 - r.轮前.顾青.气血, k === '灵兽' ? 4 : 0);
  }
});

test('可明确指定灵兽自身、主人或其他在场目标，费用和副作用由行动者承担', () => {
  const s = scene();
  s.人物.顾青.持有.灵兽.小青.资源池.气血损失 = 8;
  s.物品库.medicine.消耗 = '灵气: 2';
  s.物品库.medicine.副作用 = { 名称: '流血', 层数: 5 };
  for (const target of ['小青', '顾青']) {
    const r = run(s, order(use('medicine', target)));
    assert.equal(r.轮后[target].气血 - r.轮前[target].气血, 5);
    assert.equal(r.轮前.小青.灵气 - r.轮后.小青.灵气, 2);
    assert.equal(r.轮前.顾青.灵气, r.轮后.顾青.灵气);
    assert.ok(r.轮后.小青.状态.includes('流血'));
    assert.ok(!r.轮后.顾青.状态.includes('流血'));
  }
});

test('傀儡代发符箓用自己的灵气，命中或落空都只扣主人一张符', () => {
  const s = scene('傀儡');
  for (const 骰序 of [[20, 1], [1, 20]]) {
    const r = run(s, order(use('bomb', '秦烈')), { 骰序 });
    assert.equal(events(r, '命中')[0].行动者, '小青');
    assert.equal(events(r, '伤害').length, Number(骰序[0] === 20));
    assert.equal(r.轮前.小青.灵气 - r.轮后.小青.灵气, 3);
    assert.equal(r.轮前.顾青.灵气, r.轮后.顾青.灵气);
    assert.equal(r.战况.人物.顾青.持有.物品.bomb, undefined);
  }
});

test('傀儡主动支出只向主人借差额，机体空时可全额借灵', () => {
  for (const 自有 of [0, 1, 2]) {
    const s = scene('傀儡');
    s.人物.顾青.持有.傀儡.小青.资源池.灵气损失 = 10 - 自有;
    const r = run(s, order(use('bomb', '秦烈')));
    assert.equal(r.轮后.小青.灵气, 0);
    assert.equal(r.轮前.顾青.灵气 - r.轮后.顾青.灵气, 3 - 自有);
    assert.equal(events(r, '借灵')[0].主人支付, 3 - 自有);
    assert.equal(r.战况.人物.顾青.持有.物品.bomb, undefined);
  }
});

test('傀儡无法代付寿命、气血及超过双方总量的费用，不扣库存和灵气', () => {
  const s = scene('傀儡');
  for (const cost of ['寿命: 1', '气血: 1', '灵气: 999']) {
    s.物品库.bomb.消耗 = cost;
    const r = run(s, order(use('bomb', '秦烈')));
    assert.equal(events(r, '无效').length, 1);
    assert.equal(r.战况.人物.顾青.持有.物品.bomb, 1);
    assert.equal(r.轮前.顾青.寿命, r.轮后.顾青.寿命);
    for (const n of ['顾青', '小青']) assert.equal(r.轮前[n].灵气, r.轮后[n].灵气);
  }
});

test('主人封灵时不能借灵，仍可动用机体自有储备', () => {
  const s = scene('傀儡');
  s.人物.顾青.资源池.战斗状态=[{ 名称:'封灵', 层数:3, 来源:'秦烈', 效果:{} }];
  for (const 灵气损失 of [9,7]) {
    s.人物.顾青.持有.傀儡.小青.资源池.灵气损失=灵气损失;
    const r = run(s,order(use('bomb','秦烈')));
    assert.equal(events(r,'借灵').length,0);
    assert.equal(r.战况.人物.顾青.持有.物品.bomb,灵气损失===9?1:undefined);
  }
});

test('托管和手动攻击共用借灵规则，合计不足时改用普通攻击', () => {
  const s=scene('傀儡'), unit=s.人物.顾青.持有.傀儡.小青;
  unit.资源池.灵气损失=10;
  unit.技能=['smash'];
  s.功法库.smash={名称:'铁掌',描述:'挥掌',类型:'近身',大境界:'炼气',品质:'凡',五行:'金',
    基础数值:{伤害:2,穿透:0,灵穿:0},消耗:'灵气: 2'};
  const wait={主要:跳过,额外:跳过};
  for (const 自动战斗 of [false,true]) {
    const move=自动战斗?{额外:跳过}:{主要:{...进攻,功法:'smash'},额外:跳过};
    const r=run(s,{顾青:wait,秦烈:wait,小青:move},{自动战斗});
    assert.equal(events(r,'借灵')[0].主人支付,2);
    assert.equal(r.轮前.顾青.灵气-r.轮后.顾青.灵气,2);
  }
  s.人物.顾青.资源池.灵气损失=999;
  const r=run(s,{小青:{主要:{...进攻,功法:'smash'}}});
  assert.equal(events(r,'改令').length,1);
  assert.equal(events(r,'借灵').length,0);
  assert.equal(events(r,'命中').length,1);
});

test('机体无灵气时结阵能借灵，受击偏转只查机体余量', () => {
  const s = scene('傀儡'), unit = s.人物.顾青.持有.傀儡.小青;
  unit.资源池.灵气损失 = 10;
  unit.五行精华.水 = 100;
  unit.技能 = ['art_006'];
  const r = run(s, order({ 类型:'结阵', 功法:'art_006' }));
  assert.ok(events(r,'借灵')[0].主人支付 > 0);
  assert.equal(r.轮前.顾青.灵气 - r.轮后.顾青.灵气, Object.values(r.战况.阵法)[0].灵气);
  const hit = run(s, { 秦烈: { 主要: { ...进攻, 目标:'小青' } } });
  assert.ok(events(hit, '偏转失败').length);
  assert.equal(events(hit, '借灵').length, 0);
  assert.equal(hit.轮前.顾青.灵气, hit.轮后.顾青.灵气);
});

for (const k of ['灵兽', '傀儡']) {
  test(k + '代传装备，卸下主人对应槽，保留实例完整度，战后可存档', () => {
    const { 人物, 物品库, 功法库, ...开战 } = scene(k);
    const a = 结算战斗({ 人物, 物品库, 功法库 }, order({ 类型: '传递', 装备: 'eq_02', 目标: '秦烈' }), { 开战 });
    const b = 结算战斗(JSON.parse(JSON.stringify(a.存档)), {}, { 战斗事件: { 类型: '剧情中断', 原因: '离开' } });
    const { 顾青, 秦烈 } = b.存档.人物;
    assert.equal(events(a, '传递')[0].持有者, '顾青');
    assert.equal(顾青.战斗配装.装备栏.武器二, undefined);
    assert.equal(顾青.持有.装备.eq_02, undefined);
    assert.deepEqual(秦烈.持有.装备.eq_02, { 物品ID: 'sword', 完整度: 75 });
    assert.equal(顾青.持有[k].小青.持有, undefined);
  });
  test(k + '代传物品扣一件，不允许重复转给主人或取用主人的器物', () => {
    const s = scene(k);
    const a = run(s, order({ 类型: '传递', 物品: 'pill', 目标: '秦烈' }));
    assert.equal(a.战况.人物.顾青.持有.物品.pill, 1);
    assert.equal(a.战况.人物.秦烈.持有.物品.pill, 2);
    for (const action of [{ 类型: '传递', 物品: 'pill', 目标: '顾青' }, use('flask')]) {
      const b = run(s, order(action));
      assert.equal(events(b, '无效').length, 1);
      assert.deepEqual(b.战况.人物.顾青.持有, s.人物.顾青.持有);
    }
  });
}

test('双方争用同一件物品按行动顺序扣一次，后手不能重复付费', () => {
  const s = scene();
  for (const 机敏 of [1, 30]) {
    s.人物.顾青.属性.机敏 = 机敏;
    const r = run(s, { 顾青: { 额外: use('bomb','秦烈') }, 小青: { 额外: use('bomb','秦烈') } });
    assert.equal(events(r, '物品').length, 1);
    assert.equal(events(r, '物品')[0].行动者, 机敏 === 1 ? '小青' : '顾青');
    assert.equal(events(r, '消耗').length, 1);
    assert.equal(events(r, '无效').length, 1);
  }
});

test('随从从主人库存代喂回灵丹，撤退时可提前为主人施用缩地符', () => {
  const s=scene();
  const p=s.人物.顾青;
  p.属性.机敏=5;
  p.资源池.灵气损失=18;
  p.持有.物品={medicine:1};
  s.物品库.medicine.效果={恢复灵气:12};
  const idle={主要:跳过,额外:跳过};
  const orders={顾青:idle,秦烈:idle,小青:{主要:跳过}};
  const opt={自动战斗:true,自动用物:'全部'};
  const a=run(s,orders,opt);
  assert.equal(events(a,'物品')[0].行动者,'小青');
  assert.equal(events(a,'恢复')[0].目标,'顾青');
  s.物品库.medicine.效果={施加状态:{类型:'强化',参数:'逃跑速度',数值:'+60%',层数:1}};
  s.物品库.medicine.形式='符箓';
  orders.顾青={战斗目标:{类型:'撤退'},主要:跳过};
  const b=run(s,orders,opt);
  assert.equal(events(b,'物品生效')[0].目标,'顾青');
  assert.equal(events(b,'逃跑')[0].行动者,'顾青');
  assert.equal(b.轮后.小青.离场,'收回');
});

test('托管按主人身份判断自动用物权限，不能让玩家宠物绕过仅 NPC', () => {
  for (const 类别 of ['灵兽', '傀儡']) {
    const s = scene(类别);
    s.人物.顾青.资源池.气血损失 = 13;
    const 指令 = { 顾青: { 主要: 跳过, 额外: 跳过 }, 秦烈: { 主要: 跳过, 额外: 跳过 }, 小青: { 主要: 跳过 } };
    for (const [玩家名, 自动用物, used] of [['顾青','仅NPC',false], ['秦烈','仅NPC',true], ['顾青','全部',true], ['秦烈','关闭',false]]) {
      const r = run(s, 指令, { 自动战斗: true, 玩家名, 自动用物 });
      assert.equal(events(r, '物品').length, Number(used));
      if (used) assert.equal(events(r, '物品生效')[0].目标, '顾青');
    }
  }
});

test('先手托管为后手明确指定代用或传递的最后一件预留库存', () => {
  const s = scene();
  s.人物.顾青.持有.物品 = { medicine: 1 };
  s.人物.顾青.资源池.气血损失 = 13;
  for (const [慢, 快] of [['顾青', '小青'], ['小青', '顾青']]) {
    s.人物.顾青.属性.机敏 = 慢 === '顾青' ? 1 : 30;
    const r = run(s, {
      [慢]: { 主要: 跳过, 额外: { 类型: '传递', 物品: 'medicine', 目标: '秦烈' } },
      [快]: { 主要: 跳过 }, 秦烈: { 主要: 跳过, 额外: 跳过 },
    }, { 自动战斗: true, 自动用物: '全部' });
    assert.equal(r.战况.人物.秦烈.持有.物品.medicine, 1);
    assert.equal(events(r,'物品')[0].行动者, 慢);
  }
});

test('野外单位无权借用参战者库存', () => {
  const s = scene();
  const 单位 = s.人物.顾青.持有.灵兽.小青;
  const wild = 编入战况(s, { 名称: '野猿', 单位, 类别: '灵兽', 阵营: '青岚' });
  for (const action of [use('medicine', '顾青'), { 类型: '传递', 装备: 'eq_02', 目标: '秦烈' }]) {
    const r = run(wild, { 野猿: { 额外: action } });
    assert.equal(events(r, '无效').length, 1);
    assert.deepEqual(r.战况.人物.顾青.持有, s.人物.顾青.持有);
  }
});
