import assert from 'node:assert/strict';
import test from 'node:test';
import sample from './example.json' with { type: 'json' };
import { resolveRound } from './round.mjs';
import { 结算战斗, 连续战斗 } from './session.mjs';

const skip = { 类型:'跳过' };
const idle = { 主要:skip, 额外:skip };
const opts = { 自动战斗:true, 自动用物:'关闭', 玩家名:'沈砚', 骰序:[1,6,1,9,1,5,1,4] };
const 冠 = r => r.战况.参战.秦烈.装备栏.头部;
const 施术 = 功法 => ({ 沈砚:{ 主要:{ 类型:'攻击', 方式:'咒术', 功法, 目标:'秦烈' } } });
const 防守 = r => r.战报.filter(e => e.名称 === '被保护').map(e => [e.行动者, e.目标]);
function duel() {
  const s = structuredClone(sample.战况);
  delete s.参战.顾青;
  delete s.参战.陆衡;
  s.人物.沈砚.资源池.气血损失 = 0;
  s.功法库.水诀 = { ...s.功法库.art_003, 名称:'水诀', 五行:'水' };
  s.人物.沈砚.持有.功法.push('水诀');
  s.人物.秦烈.持有.装备.水冠 = { 类型:'头部', 完整度:100, 五行精华:{ 金:0, 木:30, 水:35, 火:0, 土:1 } };
  return s;
}

test('同一战局首轮不预知火攻或水攻。落空仍可目击，次轮变招能骗过对手', () => {
  const s = duel();
  const 火 = resolveRound(s, 施术('art_003'), opts);
  const 水 = resolveRound(s, 施术('水诀'), opts);
  assert.deepEqual(火.战况.参战.秦烈.装备栏, 水.战况.参战.秦烈.装备栏);
  assert.equal(冠(火), '赤金冠');
  assert.equal(火.战报.find(x => x.行动者 === '沈砚' && x.事件 === '命中').结果, '未命中');
  assert.equal(火.战况.参战.沈砚.上次出招.五行, '火');
  assert.equal(冠(resolveRound(JSON.parse(JSON.stringify(火.战况)), 施术('水诀'), opts)), '水冠');
  assert.equal(冠(resolveRound(水.战况, 施术('art_003'), opts)), '赤金冠');
  assert.deepEqual(s, duel());
});

test('未施展的功法、背包、悟性与登记顺序不改变对方的准备，付不起的招式不公开', () => {
  for (const 悟性 of [1,100]) {
    const s = duel();
    s.人物.沈砚.资源池.灵气损失 = 19;
    s.人物.秦烈.属性.悟性 = 悟性;
    if (悟性 === 100) {
      s.参战 = Object.fromEntries(Object.entries(s.参战).reverse());
      s.人物.沈砚.持有.功法.push('art_005');
      s.人物.沈砚.持有.物品 = structuredClone(s.人物.秦烈.持有.物品);
    }
    const r = resolveRound(s, 施术('art_003'), opts);
    assert.equal(冠(r), '赤金冠');
    assert.equal(r.战况.参战.沈砚.上次出招.方式, '咒术');
    assert.equal(r.战况.参战.沈砚.上次出招.五行, undefined);
    assert.equal(冠(resolveRound(r.战况, {}, opts)), '赤金冠');
    s.人物.沈砚.资源池.灵气损失 = 0;
    const fire = resolveRound(s, 施术('art_003'), opts);
    assert.equal(冠(resolveRound(fire.战况, {}, opts)), '水冠');
  }
});

test('双方同时准备，对方本轮才换上的增益不能提前改变护卫决定', () => {
  const s = duel();
  s.参战.顾青 = { ...structuredClone(sample.战况.参战.顾青), 战斗意愿:'死战' };
  s.人物.秦烈.持有.装备.灵戒 = {
    类型:'饰品', 五行精华:{ 金:0, 木:1, 水:0, 火:0, 土:0 }, 效果:{ 炼体:'+100000' },
  };
  const 准备 = { 装备栏:{ 饰品一:'灵戒' } };
  const r = resolveRound(s, { 沈砚:idle, 秦烈:{ ...idle, 准备 } }, opts);
  assert.equal(r.战况.参战.秦烈.装备栏.饰品一,'灵戒');
  assert.deepEqual(防守(r), []);
  const b = resolveRound(r.战况, { 沈砚:idle, 秦烈:idle }, opts);
  assert.deepEqual(防守(b), [['顾青','沈砚']]);
});

test('自动调整身法和护体，显式配装优先，换装不耗动作，战后保留配装并清除目击', () => {
  const s = duel(), p = s.人物.秦烈;
  s.功法库.流云 = { ...s.功法库.art_001, 名称:'流云', 类型:'身法', 品质:'天', 基础数值:{ 遁速:5 }, 特殊效果:[] };
  s.功法库.护甲 = { ...s.功法库.art_001, 名称:'护甲', 品质:'天', 基础数值:{ 减免:5, 灵防:0 }, 特殊效果:[] };
  p.持有.功法.push('流云','护甲');
  const r = resolveRound(s, 施术('art_003'), opts);
  assert.equal(r.战况.人物.秦烈.运转功法.护体,'护甲');
  assert.equal(r.战况.人物.秦烈.运转功法.身法,'流云');
  assert.ok(r.战报.some(x => x.事件 === '命中' && x.行动者 === '秦烈'));
  const 准备 = { 装备栏:{ 头部:'水冠' }, 运转功法:{ 身法:null, 护体:null }, 格挡策略:'禁止' };
  const b = resolveRound(r.战况, { 秦烈:{ 准备 } }, opts);
  assert.equal(冠(b), '水冠');
  assert.equal(b.战况.人物.秦烈.运转功法.身法,null);
  assert.equal(b.战况.参战.秦烈.格挡策略, '禁止');
  const c = resolveRound(b.战况, {}, { ...opts, 战斗事件:{ 类型:'剧情中断', 原因:'离开秘境' } });
  assert.equal(c.耗时秒,0);
  assert.equal(c.战况.参战.秦烈.上次出招,undefined);
  assert.equal(冠(c),'水冠');
});

test('不碰已损坏或越阶装备，显式准备校验最终组合，错误不污染输入', () => {
  const s = duel();
  const p = s.人物.秦烈;
  p.持有.装备.水冠.完整度 = 0;
  p.持有.装备.仙冠 = { ...p.持有.装备.水冠, 完整度:100, 大境界:'元婴' };
  const first = resolveRound(s, 施术('art_003'), opts);
  assert.equal(冠(resolveRound(first.战况, {}, opts)), '赤金冠');
  for (const 头部 of ['水冠', '仙冠', '不存在']) {
    assert.throws(() => resolveRound(s, { 秦烈:{ 准备:{ 装备栏:{ 头部 } } } }, opts), /已损坏|越阶|未持有/);
  }
  assert.equal(s.参战.秦烈.装备栏.头部,'赤金冠');
});

function 危局(类别) {
  const s = duel(), p = s.人物.沈砚;
  p.资源池.气血损失 = 15;
  const 五行精华 = { 金:1, 木:1, 水:0, 火:0, 土:0 };
  const part = { 名称:'天然', 五行精华 };
  const u = 类别 === '傀儡' ? {
    大境界:'炼气', 五行精华, 灵气容量:10, 资源池:{ 结构损失:10, 灵气损失:0 },
  } : {
    种族:'灵猿', 修炼进度:p.修炼进度, 属性:p.属性, 寿元:p.寿元,
    天然攻击:part, 天然防御:part, 资源池:{ 气血损失:0, 灵气损失:0 },
  };
  p.持有[类别] = { 青卫:{ 数量:1, 体型:'中型', 品质:'凡', ...u } };
  p.出战配置 = { 类别, 名称:'青卫' };
  return s;
}

test('濒危主人由傀儡优先保护，机体仅余一点仍可代受，队友不重复保护', () => {
  const s = 危局('傀儡');
  s.人物.秦烈.属性.机敏 = 50;
  s.参战.顾青 = structuredClone(sample.战况.参战.顾青);
  const 指令 = { 沈砚:idle, 秦烈:{ 主要:{ 类型:'攻击', 方式:'近身', 目标:'沈砚' } } };
  const r = resolveRound(s, 指令, { ...opts, 骰序:[20,1,1,5] });
  assert.deepEqual(防守(r), [['青卫','沈砚']]);
  assert.equal(r.轮后.青卫.离场,'损坏');
  assert.equal(r.轮后.沈砚.气血,1);
  assert.deepEqual(防守(resolveRound(s, { ...指令, 青卫:idle, 顾青:idle }, opts)), []);
  s.人物.沈砚.资源池.战斗状态 = [{ 名称:'眩晕', 来源:'秦烈', 层数:1, 效果:{} }];
  assert.ok(!防守(resolveRound(s, 指令, opts)).some(([id]) => id === '青卫'));
});

test('灵兽和人物依照意愿与护卫目标承担风险，保护决定不依赖敌方是否要求攻击', () => {
  const s = 危局('灵兽');
  const r = resolveRound(s, { 秦烈:idle, 沈砚:idle }, opts);
  assert.deepEqual(防守(r), [['青卫','沈砚']]);
  r.战况.人物.青卫.资源池.气血损失 = 15;
  r.战况.参战.青卫.战斗意愿 = '惜命';
  assert.deepEqual(防守(resolveRound(r.战况, { 沈砚:idle, 秦烈:idle }, opts)), []);
  const b = duel();
  b.参战.顾青 = structuredClone(sample.战况.参战.顾青);
  b.人物.顾青.资源池.气血损失 = 19;
  b.人物.沈砚.资源池.气血损失 = 15;
  b.参战.顾青.战斗意愿 = '死战';
  const 指令 = { 沈砚:idle, 秦烈:idle, 顾青:{ 战斗目标:{ 类型:'护卫', 目标:'沈砚' } } };
  assert.deepEqual(防守(resolveRound(b, 指令, { ...opts, 玩家名:undefined })), [['顾青','沈砚']]);
  assert.deepEqual(防守(resolveRound(b, 指令, { ...opts, 玩家名:'顾青' })), []);
});

test('只改令时不托管换装，显式准备仍能通过会话保存', () => {
  const { 人物, 功法库, ...开战 } = duel();
  const 指令 = { 秦烈:{ 准备:{ 装备栏:{ 头部:'水冠' } } } };
  const r = 结算战斗({ 人物, 功法库 }, 指令, { 开战, 自动战斗:'改令' });
  assert.equal(r.存档.人物.秦烈.战斗配装.装备栏.头部,'水冠');
  assert.equal(r.战报.filter(e => e.事件 === '命中').length,0);
  const b = 连续战斗({ 人物, 功法库 }, 指令, { 开战, 轮数:3 });
  assert.equal(b.耗时秒,3);
  assert.equal(b.逐轮.flatMap(x => x.战报).filter(e => e.事件 === '换装').length,1);
  assert.equal(b.存档.人物.秦烈.战斗配装.装备栏.头部,'水冠');
  assert.equal(指令.秦烈.准备.装备栏.头部,'水冠');
});

test('托管见到傀儡已保护主人就换招，显式神识攻击仍被拦截并免疫', () => {
  const s = 危局('傀儡');
  s.人物.秦烈.持有.功法.push('art_004','art_005');
  s.人物.秦烈.技艺.战斗类.神识 = 100000;
  for (const 战斗倾向 of [['幻术'],['神识']]) {
    s.人物.秦烈.战斗倾向 = 战斗倾向;
    const r = resolveRound(s, { 沈砚:idle }, opts);
    const hit = r.战报.find(x => x.事件 === '命中' && x.行动者 === '秦烈');
    assert.equal(hit.方式, '近身');
    assert.equal(hit.目标, '青卫');
    assert.equal(r.战报.filter(x => x.事件 === '保护').length, 1);
    assert.ok(!r.战报.some(x => x.事件 === '免疫'));
  }
  const 主要 = { 类型:'攻击', 目标:'沈砚', 方式:'神识', 功法:'art_004' };
  const manual = resolveRound(s, { 沈砚:idle, 秦烈:{ 主要 } }, opts);
  assert.equal(manual.战报.find(x => x.事件 === '免疫').目标, '青卫');
});
