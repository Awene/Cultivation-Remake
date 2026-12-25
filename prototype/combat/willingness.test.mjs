import test from 'node:test';
import assert from 'node:assert/strict';
import sample from './example.json' with { type:'json' };
import { resolveRound } from './round.mjs';
import { 连续战斗, 结算战斗 } from './session.mjs';

const skip = {类型:'跳过'}, idle = {主要:skip,额外:skip};
const attack = {顾青:{主要:{类型:'攻击',目标:'秦烈',方式:'近身'},额外:skip}};
const auto = {自动战斗:true,骰序:[16,3,4,10]};
const strike = (s,options) => resolveRound(s,{顾青:idle,秦烈:{额外:skip}},{...auto,...options});
const first = (r,event) => r.战报.find(x=>x.事件===event);
function scene(战斗意愿='正常', hp=50) {
  const s = structuredClone(sample.战况);
  s.参战 = {顾青:{阵营:'青岚'},秦烈:{阵营:'赤霄',战斗意愿}};
  for (const id of Object.keys(s.参战)) {
    const p = s.人物[id];
    p.持有 = {功法:[],装备:{},物品:{}};
    p.运转功法 = {};
    p.技艺.战斗类 = {炼体:600};
    p.资源池 = {气血损失:0,灵气损失:0,战斗状态:[],常规状态:[]};
    p.属性.机敏 = id === '顾青' ? 40 : 5;
    p.属性.根骨 = id === '顾青' ? 40 : 10;
  }
  s.人物.顾青.资源池.气血损失 = 50-hp;
  return s;
}
function wounded(致残=true) {
  const s=scene('惜命');
  s.人物.秦烈.资源池.气血损失=6;
  if (致残) s.人物.秦烈.资源池.战斗状态.push({名称:'致残',层数:3,效果:{}});
  return s;
}

test('仅死战 NPC 才能主动花完余寿，出手后寿尽，双方均亡时无胜方',()=>{
  for (const 意愿 of ['惜命','正常','好战','死战']) {
    const s=scene(意愿,12);
    s.人物.秦烈.寿元={年龄:31,寿命:32};
    s.人物.秦烈.资源池.气血损失=16;
    const r=strike(s);
    if (意愿==='死战') {
      assert.equal(first(r,'消耗').燃血年数,1);
      assert.equal(r.轮后.顾青.离场,'死亡');
      assert.equal(r.轮后.秦烈.离场,'寿尽');
      assert.equal(r.战况.胜方,null);
      assert.equal(strike(s,{玩家名:'秦烈'}).轮后.秦烈.寿命,32);
      assert.equal(strike({...s,类型:'切磋'}).轮后.秦烈.寿命,32);
    } else assert.equal(r.轮后.秦烈.寿命,32);
  }
});

test('能普攻击败就不耗寿，燃寿能击败就不叠燃血，关键时允许双重消耗',()=>{
  const s=scene('死战',8);
  s.人物.秦烈.持有.功法.push('绝命');
  s.功法库.绝命={名称:'绝命',描述:'一击',大境界:'炼气',品质:'地',五行:'土',类型:'近身',
    基础数值:{伤害:9,穿透:0,灵穿:0},特殊效果:[],消耗:'寿命: 1'};
  assert.equal(first(strike(s),'消耗'),undefined);
  s.人物.顾青.资源池.气血损失=31;
  assert.equal(first(strike(s),'消耗').消耗.寿命,1);
  s.人物.顾青.资源池.气血损失=24;
  const a=first(strike(s),'消耗');
  assert.equal(a.燃血年数,1);
  assert.equal(a.消耗.寿命,2);
  s.人物.秦烈.寿元={年龄:31,寿命:32};
  assert.equal(first(strike(s),'消耗'),undefined);
});

test('满血或仅带旧伤不主动避战，受创后下轮才逃，逃跑失败只求饶一次',()=>{
  const s=wounded(false);
  const firstRound=resolveRound(s,attack,auto);
  assert.ok(first(firstRound,'命中'));
  assert.equal(first(firstRound,'逃跑'),undefined);
  assert.equal(firstRound.交涉,undefined);
  const run = state => resolveRound(state,{顾青:idle},{...auto,骰序:[2,16,1,17]});
  const second=run(firstRound.战况);
  assert.ok(first(second,'逃跑'));
  assert.equal(second.交涉.求饶者,'秦烈');
  const denied=run(second.战况);
  assert.ok(first(denied,'逃跑'));
  assert.equal(denied.交涉,undefined);
  const saved=firstRound.战况;
  saved.参战.秦烈.战斗意愿='死战';
  assert.equal(first(run(saved),'逃跑'),undefined);
  saved.参战.秦烈.战斗意愿='惜命';
  saved.人物.秦烈.资源池.气血损失=0;
  assert.equal(first(run(saved),'逃跑'),undefined);
  delete saved.参战.秦烈.已受创;
  saved.人物.秦烈.资源池.气血损失=17;
  assert.equal(first(run(saved),'逃跑'),undefined);
});

test('首轮受创且难逃可提出交涉，连续战斗提交本轮，获准才零耗时结束',()=>{
  const {人物,功法库,...开战}=wounded();
  const a=连续战斗({人物,功法库},attack,{开战,玩家名:'顾青',种子:1,轮数:4,自动战斗:true});
  assert.equal(a.耗时秒,1);
  assert.equal(a.停止原因,'停战交涉');
  assert.deepEqual(a.交涉,{求饶者:'秦烈',求饶方:'赤霄',求饶范围:'全队'});
  assert.equal(a.存档.战况.参战.秦烈.离场,undefined);
  const b=结算战斗(a.存档,{},{战斗事件:{类型:'求饶',...a.交涉,接受方:['青岚']}});
  assert.equal(b.耗时秒,0);
  assert.equal(b.结局.结束原因,'求饶获准');
  assert.equal(b.结局.俘虏,undefined);
});

test('受创后仍能燃血反杀时先出招，不按残血直接逃跑',()=>{
  const s=scene('正常',12);
  s.人物.顾青.属性.机敏=5;
  s.人物.秦烈.资源池.气血损失=16;
  s.参战.秦烈.已受创=true;
  s.已过轮数=1;
  const r=resolveRound(s,{顾青:idle},auto);
  assert.equal(first(r,'消耗').燃血年数,1);
  assert.equal(r.轮后.顾青.离场,'死亡');
  assert.equal(first(r,'逃跑'),undefined);
});

test('有队友时只为本人求饶，接受个人求饶不推进时间、不结束队友战斗',()=>{
  const s=wounded();
  s.参战.陆衡={阵营:'赤霄'};
  s.人物.陆衡=structuredClone(s.人物.秦烈);
  const r=resolveRound(s,{...attack,陆衡:idle},auto);
  assert.equal(r.交涉.求饶范围,'个人');
  const b=resolveRound(r.战况,{},{自动战斗:true,战斗事件:{类型:'求饶',...r.交涉,接受方:['青岚']}});
  assert.equal(b.轮前.秦烈.离场,undefined);
  assert.equal(b.轮后.秦烈.离场,'认输');
  assert.equal(b.轮后.陆衡.离场,undefined);
  assert.equal(b.战况.结束,false);
  assert.equal(b.战况.已过轮数,1);
  assert.equal(b.耗时秒,0);
  assert.equal(first(b,'命中'),undefined);
});

test('撤退目标可在首轮执行，恐惧仍强制脱战，明确动作照常优先',()=>{
  const s=scene('死战');
  const plan={顾青:idle,秦烈:{战斗目标:{类型:'撤退'}}};
  const r=resolveRound(s,plan,{...auto,骰序:[20,1,20,1]});
  assert.ok(first(r,'干扰'));
  assert.equal(r.轮后.秦烈.离场,'脱战');
  assert.equal(first(r,'消耗'),undefined);
  plan.秦烈.额外=skip;
  assert.equal(first(resolveRound(s,plan,auto),'逃跑'),undefined);
  s.人物.秦烈.资源池.战斗状态.push({名称:'恐惧',层数:1,效果:{},来源:'顾青'});
  assert.ok(first(resolveRound(s,{顾青:idle,秦烈:idle},auto),'逃跑'));
});

test('明显劣势仅拦截玩家连续托管，单轮与观战能正常推进',()=>{
  const {人物,功法库,...开战}=scene();
  人物.顾青.属性.根骨=10;
  人物.秦烈.修炼进度.大境界='筑基';
  const opt={开战,玩家名:'顾青',轮数:3,自动战斗:true};
  const save={人物,功法库}, orders={秦烈:idle};
  const r=连续战斗(save,orders,opt);
  assert.equal(r.停止原因,'明显劣势');
  assert.equal(r.耗时秒,0);
  assert.deepEqual(r.逐轮,[]);
  assert.equal(结算战斗(save,orders,opt).耗时秒,1);
  assert.equal(连续战斗(save,orders,{...opt,玩家名:undefined,轮数:1}).耗时秒,1);
});
