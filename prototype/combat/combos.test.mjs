import test from 'node:test';
import assert from 'node:assert/strict';
import sample from './example.json' with { type:'json' };
import { resolveRound } from './round.mjs';
import { 生成功法 } from '../arts/generate.mjs';

const skip = { 类型:'跳过' }, idle = { 主要:skip, 额外:skip }, auto = { 额外:skip };
const events = (r,k) => r.战报.filter(x=>x.事件===k);
const strike = (功法,目标='顾青') => ({ 主要:{类型:'攻击',方式:'近身',功法,目标},额外:skip });
const status = (名称,层数=1) => ({ 名称,层数,效果:{},来源:'自身' });
const act = (s,plan={},骰序=[16,2,16,2,16,2]) => resolveRound(s,{顾青:idle,秦烈:auto,...plan},
  { 自动战斗:true,自动用物:'关闭',骰序 });
const gather = { 触发:'动作后',施加状态:'蓄力',层数:1 };
const release = { 触发:'出招时',修正:'伤害',数值:'+100%×n' };
const mark = { 触发:'命中后',施加状态:'印记',层数:1 };
const cash = { 触发:'命中后',消耗印记:'全部',每层增伤:100 };
const clear = { 触发:'命中后',清空状态:'蓄力' };

function scene(team=false) {
  const s = structuredClone(sample.战况);
  delete s.参战.沈砚;
  if (!team) delete s.参战.陆衡;
  for (const id in s.参战) {
    const p=s.人物[id];
    p.持有 = { 功法:[],装备:{},物品:{} };
    p.运转功法 = {};
    p.资源池 = { 气血损失:0,灵气损失:0,战斗状态:[],常规状态:[] };
    p.技艺.战斗类 = { 炼体:600 };
    p.属性.机敏 = { 秦烈:30,陆衡:20,顾青:10 }[id];
    s.参战[id].装备栏 = {};
  }
  s.人物.顾青.属性.根骨=40;
  return s;
}
function art(s,who,名称,伤害,e,extra={}) {
  const spell = { 名称,描述:名称,大境界:'炼气',品质:'地',五行:'土',类型:'近身',
    基础数值:{伤害,穿透:0,灵穿:0},特殊效果:e?[e]:[],消耗:'灵气: 1',...extra };
  if (spell.类型==='辅助') delete spell.基础数值;
  s.功法库[名称]=spell;
  s.人物[who].持有.功法.push(名称);
  return spell;
}
function basic(s) {
  art(s,'秦烈','直击',2);
  art(s,'秦烈','凝劲',1,gather);
  return art(s,'秦烈','叠浪',1,release,{消耗蓄力:'全部'});
}

test('普攻一击足够就省灵气，两击可胜时直接出伤，明确要求蓄力仍照办',()=>{
  const s=scene();
  basic(s);
  s.人物.顾青.资源池.气血损失=40;
  const a=act(s);
  assert.equal(a.战况.结束,true);
  assert.equal(events(a,'消耗').length,0);
  assert.equal(events(a,'蓄力').length,0);
  s.人物.顾青.资源池.气血损失=31;
  assert.match(events(act(s),'命中')[0].文本,/直击/);
  assert.equal(act(s,{秦烈:strike('凝劲')}).轮后.秦烈.蓄力,1);
});

test('固定消耗可提前两轮积累，出招时一次实付，费用不足不押注后续',()=>{
  const s=scene();
  basic(s).消耗蓄力=2;
  const r1=act(s), r2=act(r1.战况), r3=act(r2.战况);
  assert.deepEqual([r1,r2,r3].map(r=>r.轮后.秦烈.蓄力),[1,2,0]);
  assert.equal(events(r3,'命中')[0].消耗层数,2);
  assert.equal(events(r3,'伤害')[0].攻击,33);
  assert.equal(events(r3,'消耗').length,1);
  assert.equal(r3.战况.结束,true);
  assert.equal(r3.战况.参战.秦烈.已见释放层数,undefined);
  s.人物.秦烈.资源池.灵气损失=12;
  assert.match(events(act(s),'命中')[0].文本,/直击/);
});

test('消耗全部按实时层数计费，预估不消耗骰值或触发次数',()=>{
  const s=scene();
  const spell=basic(s);
  spell.消耗='灵气: 4';
  spell.特殊效果.push({触发:'出招时',修正:'动作消耗',数值:'-25%×n'});
  const p=s.人物.秦烈;
  p.资源池.战斗状态=[status('蓄力',2)];
  p.资源池.灵气损失=12;
  const r=act(s);
  assert.equal(r.轮后.秦烈.灵气,0);
  assert.equal(events(r,'蓄力')[0].消耗层数,2);
  assert.equal(events(r,'命中')[0].攻骰,16);
  assert.deepEqual(r.战报,act(s,{秦烈:strike('叠浪')}).战报);
});

test('续战时保留战斗蓄力，脱战单独清空，其他人继续打',()=>{
  const s=scene(true);
  for (const id of ['秦烈','陆衡']) s.人物[id].资源池.战斗状态.push(status('蓄力',3));
  const plan={秦烈:idle,陆衡:idle};
  const resumed=JSON.parse(JSON.stringify(act(s,plan).战况));
  const a=act(resumed,{...plan,秦烈:{主要:skip,额外:{类型:'逃跑'}}},[20,1]);
  assert.equal(a.轮前.秦烈.蓄力,3);
  assert.equal(a.战况.结束,false);
  assert.equal(a.轮后.秦烈.离场,'脱战');
  assert.equal(a.轮后.秦烈.蓄力,0);
  assert.equal(a.轮后.陆衡.蓄力,3);
  assert.deepEqual(a.战况.人物.陆衡.资源池.常规状态,[]);
  assert.equal(events(a,'蓄力').length,0);
});

test('助蓄给可以接招的队友，队友明确跳过或付不起消耗时改为直接攻击',()=>{
  const s=scene(true);
  art(s,'秦烈','助蓄',0,{触发:'施术时',获得蓄力:2},{类型:'辅助'});
  art(s,'陆衡','叠浪',2,release,{消耗蓄力:2});
  const r=act(s,{陆衡:auto});
  assert.equal(events(r,'辅助')[0].目标,'陆衡');
  assert.equal(events(r,'命中')[0].消耗层数,2);
  assert.equal(events(act(s,{陆衡:idle}),'辅助').length,0);
  s.人物.陆衡.资源池.灵气损失=17;
  assert.equal(events(act(s,{陆衡:auto}),'辅助').length,0);
});

test('同队先施印再破印，不能接招时优先直击，打空不消耗印记',()=>{
  const s=scene(true);
  art(s,'秦烈','直击',2);
  art(s,'秦烈','施印',1,mark);
  art(s,'陆衡','破印',1,cash);
  art(s,'陆衡','重击',2);
  const r=act(s,{陆衡:auto});
  assert.deepEqual(events(r,'伤害').map(x=>x.攻击),[11,22]);
  assert.equal(events(r,'印记消耗')[0].行动者,'陆衡');
  assert.ok(!r.轮后.顾青.状态.includes('印记'));
  assert.match(events(act(s,{陆衡:idle}),'命中')[0].文本,/直击/);
  const miss=act(s,{陆衡:auto},[16,2,1,20]);
  assert.ok(miss.轮后.顾青.状态.includes('印记'));
  const none=act(s,{陆衡:auto},[1,20,16,2]);
  assert.match(events(none,'命中')[1].文本,/重击/);
});

test('破印按实际受击者，固定层数不足不扣，达到层数只扣指定部分',()=>{
  const s=scene();
  art(s,'秦烈','破印',1,{...cash,消耗印记:2});
  s.参战.沈砚={阵营:'青岚',装备栏:{}};
  s.人物.沈砚.属性.根骨=40;
  s.人物.沈砚.资源池.战斗状态=[status('印记')];
  const plan={秦烈:strike('破印'),沈砚:{主要:{类型:'保护',目标:'顾青'},额外:skip}};
  s.人物.顾青.资源池.战斗状态=[status('印记',4)];
  const a=act(s,plan);
  assert.equal(events(a,'伤害')[0].攻击,11);
  assert.equal(events(a,'印记消耗').length,0);
  s.人物.沈砚.资源池.战斗状态=[status('印记',3)];
  const b=act(s,plan);
  assert.equal(events(b,'印记消耗')[0].目标,'沈砚');
  assert.equal(events(b,'伤害')[0].攻击,33);
  const count=id=>b.战况.人物[id].资源池.战斗状态.find(x=>x.名称==='印记').层数;
  assert.deepEqual([count('沈砚'),count('顾青')],[1,4]);
});

test('敌人的隐藏招式和本轮选择不影响破蓄，真正见过释放后才会主动应对',()=>{
  const s=scene();
  art(s,'秦烈','破蓄',1,clear);
  art(s,'秦烈','直击',2);
  s.人物.顾青.资源池.战斗状态.push(status('蓄力',3));
  const plain=act(s);
  art(s,'顾青','叠浪',1,release,{消耗蓄力:1});
  const plan={顾青:strike('叠浪','秦烈')};
  const first=act(s,plan,[16,2,1,20]);
  assert.deepEqual(events(first,'命中')[0],events(plain,'命中')[0]);
  assert.equal(first.战况.参战.顾青.已见释放层数,1);
  // 后续普通招式覆盖上次出招，保留同场已经目击的释放信息。
  const second=act(first.战况,{秦烈:idle,顾青:strike(undefined,'秦烈')},[1,20]);
  const last=act(JSON.parse(JSON.stringify(second.战况)));
  assert.match(events(last,'命中')[0].文本,/破蓄/);
  assert.equal(last.轮后.顾青.蓄力,0);
  assert.match(events(act(last.战况),'命中')[0].文本,/直击/);
});

test('功法工具能按关键词生成施印、破印和破蓄，DS 无需提供数值',()=>{
  for (const [词,key] of [['印记','施加状态'],['印记增伤','消耗印记'],['破蓄','清空状态']]) {
    const r=生成功法({L:3,Q:3,类型:'近身',关键词:[词]},{随机:()=>0.3});
    assert.ok(r.功法.特殊效果[0][key]);
    assert.deepEqual(r.未匹配,[]);
    if (key==='消耗印记') assert.deepEqual(r.需外部提供,['印记']);
  }
});

test('助蓄、施印物品遵循自动用物权限，无人接招时保留库存',()=>{
  for (const charge of [true,false]) {
    const s=scene(true);
    const 效果=charge ? {获得蓄力:2} : {施加状态:{名称:'印记',层数:2}};
    s.人物.秦烈.持有.物品.符={类型:'消耗品',名称:'符',形式:'符箓',大境界:'炼气',数量:1,效果};
    art(s,'陆衡','爆发',2,charge ? release : cash,charge ? {消耗蓄力:2} : {});
    const run=(陆衡,自动用物)=>resolveRound(s,{顾青:idle,秦烈:{主要:skip},陆衡},
      {自动战斗:true,自动用物,玩家名:'秦烈',骰序:[18,5,18,5]});
    for (const r of [run(idle,'全部'),run(auto,'仅NPC')])
      assert.equal(r.战况.人物.秦烈.持有.物品.符.数量,1);
    const r=run(auto,'全部');
    assert.equal(events(r,'物品生效')[0].目标,charge ? '陆衡' : '顾青');
    assert.equal(events(r,'伤害')[0].攻击,36);
    assert.equal(r.战况.人物.秦烈.持有.物品.符,undefined);
  }
});

test('能靠蓄力触发落雷时，即使没有释放功法也能考虑当次追加伤害',()=>{
  const s=scene();
  art(s,'秦烈','直击',2);
  art(s,'秦烈','凝劲',1,gather);
  const p=s.人物.秦烈;
  p.持有.装备.佩={类型:'饰品',五行精华:{金:1,木:0,水:0,火:0,土:0},
    触发效果:[{触发:'获得蓄力后',追加伤害:{名称:'落雷',五行:'木',伤害:5}}]};
  s.参战.秦烈.装备栏.饰品一='佩';
  const r=act(s,{},[1,20]);
  assert.match(events(r,'命中')[0].文本,/凝劲/);
  assert.equal(events(r,'追加伤害').length,1);
  assert.equal(r.轮前.顾青.气血-r.轮后.顾青.气血,5);
});

test('范围破印逐人结算，先消耗旧印再施加新印',()=>{
  const s=scene();
  const {资源池,...人物模板}=s.人物.顾青;
  s.集群={弟子:{数量:3,人物模板,参战模板:s.参战.顾青,资源池:{气血损失:0,灵气损失:0},
    个体分布:[1,2,3].map(n=>({数量:1,气血损失:0,灵气损失:0,战斗状态:[status('印记',n)]}))}};
  const spell=art(s,'秦烈','横扫',1,cash);
  spell.基础数值.攻击范围=3;
  spell.特殊效果.unshift(mark);
  const r=resolveRound(s,{秦烈:strike('横扫','弟子')},{骰序:[16,2,16,2,16,2]});
  assert.deepEqual(events(r,'印记消耗').map(x=>x.层数),[1,2,3]);
  assert.deepEqual(events(r,'伤害').map(x=>x.攻击),[22,33,44]);
  assert.deepEqual(events(r,'状态').map(x=>[x.名称,x.层数]),Array(3).fill(['印记',1]));
});
