import test from 'node:test';
import assert from 'node:assert/strict';
import sample from './example.json' with { type:'json' };
import { resolveRound } from './round.mjs';
import { 结算战斗, 连续战斗 } from './session.mjs';

const skip = { 类型:'跳过' }, idle = { 主要:skip, 额外:skip };
const options = { 自动战斗:true, 自动用物:'关闭', 玩家名:'顾青', 骰序:[20,1,20,1,20,1] };
const events = (r,key) => r.战报.filter(e => e.事件 === key);
const first = (r,key) => events(r,key)[0];
function scene(...ids) {
  const s = structuredClone(sample.战况);
  s.参战 = Object.fromEntries(ids.map(id => [id,s.参战[id]]));
  for (const id of ids) s.人物[id].资源池.气血损失 = 0;
  return s;
}
function act(s, who='秦烈', plan={}, extra={}) {
  const orders = Object.fromEntries(Object.keys(s.参战).map(id => [id,id === who ? { 额外:skip } : idle]));
  return resolveRound(s, { ...orders, ...plan }, { ...options, ...extra });
}
function art(s,id,name,类型,效果) {
  s.功法库[name] = { 名称:name, 描述:name, 五行:'混沌', 大境界:'炼气', 品质:'凡', 类型,
    特殊效果:[{ 触发:类型 === '辅助' ? '施术时' : '命中后', ...效果 }] };
  s.人物[id].持有.功法.push(name);
}
const target = { 类型:'俘获', 目标:'顾青' };

test('集火可击败的低血单位，不随敌方登记顺序变化。显式命令仍优先', () => {
  for (const team of [['顾青','沈砚'],['沈砚','顾青']]) {
    const s = scene('秦烈',...team);
    s.人物.沈砚.资源池.气血损失 = 15;
    assert.equal(first(act(s),'命中').目标,'沈砚');
    const r = act(s,'秦烈',{ 秦烈:{ 主要:{ 类型:'攻击', 方式:'近身', 目标:'顾青' } } });
    assert.equal(first(r,'命中').目标,'顾青');
  }
});

test('随从能被优先击败时允许打随从，两者相仿时优先打主人', () => {
  for (const 结构损失 of [0,19]) {
    const s = scene('秦烈','顾青'), p = s.人物.顾青;
    s.参战.顾青.装备栏 = {};
    p.运转功法.护体 = null;
    p.出战配置 = { 类别:'傀儡', 名称:'青卫' };
    p.持有.傀儡 = { 青卫:{ 数量:1, 品质:'凡', 大境界:'炼气', 体型:'中型', 灵气容量:10,
      五行精华:{ 金:0, 木:10, 水:0, 火:0, 土:0 }, 资源池:{ 结构损失, 灵气损失:0 } } };
    assert.equal(first(act(s,'秦烈',{ 青卫:idle }),'命中').目标,结构损失 ? '青卫' : '顾青');
  }
});

test('自动选武器，三面重甲才瞄准未设防的下身，防守相当时保留普通命中率', () => {
  const s = scene('秦烈','顾青');
  s.参战.顾青.装备栏 = {};
  s.人物.秦烈.持有.装备.重刀 = { 类型:'武器', 五行精华:{ 金:15, 木:2, 水:0, 火:0, 土:0 }, 攻击动作:{ 近身:'劈' } };
  s.参战.秦烈.装备栏.武器二 = '重刀';
  const a = first(act(s),'命中');
  assert.equal(a.装备,'重刀');
  assert.equal(a.难度,0);
  for (const 类型 of ['头部','上装','足部']) {
    s.人物.顾青.持有.装备[类型] = { 类型, 五行精华:{ 金:0, 木:200, 水:0, 火:0, 土:100 } };
    s.参战.顾青.装备栏[类型] = 类型;
  }
  const b = act(s);
  assert.equal(first(b,'命中').难度,4);
  assert.equal(first(b,'伤害').部位,'下身');
});

test('死斗正面无效时可挑落有威胁的武器，切磋和可以直接取胜时不主动破甲', () => {
  const s = scene('顾青','秦烈');
  const p = s.人物.顾青;
  p.持有.装备.长刀 = { 类型:'武器', 五行精华:{ 金:10, 木:1, 水:0, 火:0, 土:0 }, 攻击动作:{ 近身:'劈' } };
  s.参战.顾青.装备栏 = { 武器一:'长刀' };
  assert.equal(first(act(s),'命中').目标类型,'人物');
  for (const 类型 of ['头部','上装','下装','足部']) {
    p.持有.装备[类型] = { 类型, 五行精华:{ 金:0, 木:200, 水:0, 火:0, 土:100 } };
    s.参战.顾青.装备栏[类型] = 类型;
  }
  const b = act(s);
  assert.equal(first(b,'命中').目标装备,'长刀');
  assert.equal(first(b,'破甲').破甲目的,'挑落');
  assert.equal(b.轮后.顾青.气血,b.轮前.顾青.气血);
  s.类型 = '切磋';
  assert.equal(first(act(s),'命中').目标类型,'人物');
});

test('敌方能按目标俘获玩家，保留离场、俘虏和原气血，终局解除战斗拘禁', () => {
  const s = scene('顾青','秦烈');
  s.人物.顾青.资源池.气血损失 = 19;
  s.参战.秦烈.战斗目标 = target;
  const { 人物, 功法库, ...开战 } = s;
  const r = 结算战斗({ 人物, 功法库 }, { 顾青:idle }, { ...options, 开战 });
  assert.equal(first(r,'俘获').成功,true);
  assert.equal(r.轮后.顾青.离场,'被俘获');
  assert.equal(r.轮后.顾青.气血,1);
  assert.equal(r.存档.人物.顾青.资源池.常规状态.some(x => x.名称 === '被拘禁'),false);
  assert.equal(r.结局.俘虏[0].俘获者,'秦烈');
  assert.equal(r.存档.战况,undefined);
  assert.equal(first(act({ ...s, 类型:'切磋' }),'俘获'),undefined);
});

test('俘获目标充足时先削弱，低血时失败不接伤害符，己方也不补刀', () => {
  const s = scene('顾青','秦烈');
  s.参战.秦烈.战斗目标 = target;
  const a = act(s);
  assert.equal(first(a,'命中').难度,2);
  assert.ok(a.轮后.顾青.气血 > 0 && a.轮后.顾青.气血 < a.轮前.顾青.气血);
  s.参战.陆衡 = structuredClone(sample.战况.参战.陆衡);
  s.人物.顾青.资源池.气血损失 = 19;
  for (const id of ['陆衡','秦烈']) s.人物[id].持有.物品.杀符 = {
    形式:'符箓', 类型:'消耗品', 数量:1, 大境界:'炼气', 效果:{ 直接伤害:20 },
  };
  const b = resolveRound(s,{ 顾青:idle },{ ...options, 自动用物:'全部', 骰序:[1,20,1,20] });
  assert.equal(first(b,'俘获').成功,false);
  assert.equal(b.轮后.顾青.气血,1);
  assert.equal(events(b,'物品').length,0);
  assert.equal(events(b,'伤害').length,0);
});

test('连续托管在被俘轮之前暂停，不提交试算战报或资源，同种子单轮仍会被俘', () => {
  const s = scene('顾青','秦烈');
  s.人物.顾青.资源池.气血损失 = 19;
  s.参战.秦烈.战斗目标 = target;
  const { 人物, 功法库, ...开战 } = s;
  const 存档 = { 人物, 功法库 }, 指令 = { 顾青:idle };
  const opt = { 开战, 玩家名:'顾青', 自动战斗:true, 自动用物:'关闭', 种子:8 };
  const before = structuredClone(存档);
  const a = 连续战斗(存档,指令,{ ...opt, 轮数:3 });
  assert.equal(a.停止原因,'玩家遇险');
  assert.equal(a.耗时秒,0);
  assert.deepEqual(a.逐轮,[]);
  assert.deepEqual(a.存档,before);
  assert.equal(结算战斗(存档,指令,opt).轮后.顾青.离场,'被俘获');
  const b = 连续战斗(存档,指令,{ ...opt, 轮数:3, 玩家名:undefined });
  assert.equal(b.停止原因,'战斗结束');
  assert.equal(b.逐轮[0].轮后.顾青.离场,'被俘获');
});

test('护卫拦路时先干扰，嘲讽时挣脱，指定对象离场后不转抓别人', () => {
  const s = scene('顾青','秦烈','沈砚');
  s.人物.顾青.资源池.气血损失 = 19;
  s.参战.秦烈.战斗目标 = target;
  const a = act(s,'秦烈',{ 沈砚:{ 主要:{ 类型:'保护', 目标:'顾青' } } });
  assert.equal(first(a,'干扰').目标,'沈砚');
  assert.equal(first(a,'俘获'),undefined);
  s.人物.秦烈.资源池.战斗状态 = [{ 名称:'嘲讽', 来源:'沈砚', 层数:1, 效果:{} }];
  const b = act(s);
  assert.equal(first(b,'挣脱').状态,'嘲讽');
  s.人物.秦烈.资源池.战斗状态 = [];
  s.参战.顾青.离场 = '脱战';
  const c = act(s);
  assert.equal(first(c,'俘获'),undefined);
  assert.equal(first(c,'命中'),undefined);
});

test('辅助优先救治伤员，安全时把增伤给输出更高的队友', () => {
  const s = scene('顾青','秦烈','沈砚');
  s.人物.顾青.技艺.战斗类.炼体 = 8000;
  art(s,'沈砚','增伤','辅助',{ 施加状态:{ 类型:'强化', 参数:'伤害', 数值:'+30%', 层数:1 } });
  art(s,'沈砚','治疗','辅助',{ 恢复气血:6 });
  s.人物.沈砚.属性.机敏 = 30;
  assert.equal(first(act(s,'沈砚'),'辅助').目标,'顾青');
  assert.equal(first(act(s,'沈砚'),'辅助').功法,'增伤');
  s.人物.顾青.资源池.气血损失 = 18;
  const a = act(s,'沈砚');
  assert.equal(first(a,'辅助').功法,'治疗');
  assert.equal(first(a,'辅助').目标,'顾青');
  s.人物.沈砚.属性.机敏 = 1;
  assert.equal(first(act(s,'沈砚'),'状态').名称,'被保护');
});

test('可用嘲讽保护血少的队友，另一名队友可以主动挡刀', () => {
  const s = scene('顾青','秦烈','沈砚');
  art(s,'沈砚','引敌','幻术',{ 施加状态:'嘲讽', 层数:1 });
  s.人物.秦烈.技艺.战斗类.炼体 = 0;
  s.人物.顾青.资源池.气血损失 = 14;
  const r = act(s,'沈砚',{}, { 玩家名:undefined });
  assert.equal(first(r,'状态').名称,'嘲讽');
  assert.equal(first(r,'状态').目标,'秦烈');
  s.人物.顾青.资源池.气血损失 = 19;
  const b = act(s,'沈砚',{}, { 玩家名:undefined });
  assert.equal(first(b,'状态').名称,'被保护');
  assert.equal(first(b,'状态').目标,'顾青');
});

test('两名医修按当前伤势决策，先手已经救回队友，后手转为攻击', () => {
  const s = scene('沈砚','顾青','秦烈');
  s.人物.陆衡.资源池.灵气损失 = 0;
  s.参战.陆衡 = { 阵营:s.参战.顾青.阵营 };
  s.人物.顾青.资源池.气血损失 = 15;
  for (const n of ['沈砚','陆衡']) {
    s.人物[n].属性.机敏 = n === '沈砚' ? 40 : 30;
    art(s,n,'回春','辅助',{ 恢复气血:12 });
  }
  const r = resolveRound(s,{ 顾青:idle, 秦烈:idle },options);
  assert.deepEqual(events(r,'辅助').map(x=>[x.行动者,x.目标]),[['沈砚','顾青']]);
  assert.equal(first(r,'命中').行动者,'陆衡');
});

test('自动强化符可以交给队友，已有增伤时不重复覆盖', () => {
  const s = scene('沈砚','顾青','秦烈');
  s.人物.沈砚.持有.物品.战符 = { 形式:'符箓', 类型:'消耗品', 数量:2, 大境界:'炼气',
    效果:{ 施加状态:{ 类型:'强化', 参数:'伤害', 数值:'+30%', 层数:1 } } };
  s.人物.顾青.技艺.战斗类.炼体 = 8000;
  s.人物.沈砚.属性.机敏 = 1;
  const orders = { 顾青:idle, 秦烈:idle, 沈砚:{ 主要:skip } };
  const a = resolveRound(s,orders,{ ...options, 自动用物:'全部' });
  assert.equal(first(a,'物品生效').目标,'顾青');
  const b = resolveRound(a.战况,orders,{ ...options, 自动用物:'全部' });
  assert.ok(!events(b,'物品生效').some(x => x.目标 === '顾青'));
});
