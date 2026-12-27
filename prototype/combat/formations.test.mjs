import test from 'node:test';
import assert from 'node:assert/strict';
import example from './example.json' with {type:'json'};
import { resolveRound } from './round.mjs';
import { 结算战斗 } from './session.mjs';
import { 展开集群 } from './groups.mjs';
import { 生成功法 } from '../arts/generate.mjs';
import { 功法词池 } from '../arts/effects.mjs';

const scene = () => structuredClone(example.战况);
const join = {额外:{类型:'结阵',功法:'art_006'}};
const quit = {额外:{类型:'撤阵'}};
const breach = {主要:{类型:'攻击',方式:'破阵',目标:'山门'}};
const event = (r,k) => r.战报.filter(e=>e.事件 === k);
const foes = data => ({触发:'阵法轮初',目标:'敌方',...data});
const boon = data => ({触发:'阵法轮初',目标:'友方',...data});
const aura = (修正,数值) => ({触发:'阵法光环',目标:'友方',修正,数值});
function preset(...effects) {
  const s=scene(), a=s.功法库.art_006;
  a.基础数值.作用范围=2;
  a.品质='地';
  a.特殊效果=effects;
  s.阵法={山门:{功法:'art_006',阵营:'青岚',维持者:['顾青']}};
  return s;
}
const make = (关键词,r=0.6) => 生成功法({类型:'阵法',L:3,Q:4,关键词},{随机:()=>r});

const skip={类型:'跳过'}, idle={主要:skip,额外:skip};
function autoplay(s,orders) {
  const plan={沈砚:idle,顾青:idle,秦烈:idle,陆衡:idle,...orders};
  return resolveRound(s,plan,{自动战斗:true,记录决策:true,骰序:[18,2,18,2,18,2]});
}
const decide=(s,orders)=>autoplay(s,orders).决策.find(d=>d.来源==='托管' && ['主要','额外'].includes(d.阶段));

test('托管按实战命中和坚韧在打人、普通攻阵与专门破阵之间取舍',()=>{
  const s=preset(aura('减免','+8')), f=s.阵法.山门;
  const order={秦烈:{额外:skip}};
  f.已结阵=true;
  assert.notEqual(decide(s,order).动作.目标,'山门');
  f.灵气=10;
  assert.equal(decide(s,order).动作.方式,'破阵');
  f.灵气=4;
  const attack=decide(s,order).动作;
  assert.equal(attack.方式,'近身');
  assert.equal(attack.目标类型,'阵法');
  assert.equal(event(autoplay(s,order),'攻阵')[0].目标,'山门');
  s.人物.顾青.资源池.气血损失=19;
  assert.equal(decide(s,order).动作.目标,'顾青');
  s.人物.沈砚.持有.功法.push(f.功法);
  f.维持者.push('沈砚');
  assert.ok(!decide(s,order).候选.some(x=>x.理由?.includes('唯一维持者')));
});

test('托管跳过到期的轮初伤害阵，尊重指定击杀目标和友方阵营',()=>{
  const s=preset(foes({施加状态:'中毒',层数:1})),f=s.阵法.山门;
  const order={秦烈:{额外:skip}};
  f.已结阵=true;
  f.灵气=2;
  assert.ok(!decide(s,order).候选.some(x=>x.动作.目标==='山门'));
  f.灵气=4;
  s.参战.秦烈.战斗目标={类型:'击杀',目标:'沈砚'};
  assert.equal(decide(s,order).动作.目标,'沈砚');
  delete s.参战.秦烈.战斗目标;
  f.阵营='赤霄'; f.维持者=[];
  assert.ok(!decide(s,order).候选.some(x=>x.动作.目标==='山门'));
});

test('先手已破阵时后手托管重新选招，不吞掉错误目标',()=>{
  const s=preset(aura('减免','+3'));
  Object.assign(s.阵法.山门,{已结阵:true,灵气:1});
  const action={...breach,额外:skip};
  const r=autoplay(s,{秦烈:action,陆衡:action});
  assert.equal(event(r,'破阵').length,1);
  assert.equal(event(r,'无效').length,0);
  assert.ok(event(r,'改令').some(e=>e.原因==='原目标阵法已消散'));
  assert.ok(event(r,'命中').some(e=>['沈砚','顾青'].includes(e.目标)));
  assert.equal(event(autoplay(s,{顾青:action}),'无效').length,1);
  assert.equal(event(autoplay(s,{秦烈:{主要:{...breach.主要,目标:'不存在'},额外:skip}}),'无效').length,1);
});

test('托管在多门阵法间按队友伤势选择，不给满血队伍建纯治疗阵',()=>{
  const s=preset(aura('命中','+1')), order={顾青:{主要:skip}};
  delete s.阵法;
  s.功法库.辅阵={...s.功法库.art_006,特殊效果:[boon({恢复气血:8})]};
  s.人物.顾青.持有.功法.push('辅阵');
  s.人物.沈砚.资源池.气血损失=14;
  assert.equal(decide(s,order).动作.功法,'辅阵');
  s.人物.沈砚.资源池.气血损失=0;
  assert.equal(decide(s,order).动作.功法,'art_006');
  s.功法库.art_006.特殊效果=[];
  assert.notEqual(decide(s,order).动作.类型,'结阵');
});

test('托管预计来不及成阵时聚气，已有同门阵时合阵，低灵才补阵',()=>{
  const s=preset(aura('减免','+8')), order={顾青:{主要:skip}};
  const f=s.阵法.山门;
  delete s.阵法;
  s.人物.顾青.资源池.灵气损失=17;
  assert.equal(decide(s,order).动作.类型,'聚气');
  s.人物.顾青.资源池.灵气损失=0;
  s.人物.沈砚.持有.功法.push(f.功法);
  s.阵法={山门:{...f,已结阵:false,灵气:12,维持者:['沈砚']}};
  const r=autoplay(s,order);
  assert.deepEqual(r.战况.阵法.山门.维持者,['沈砚','顾青']);
  assert.equal(event(r,'结阵')[0].注灵,8);
  s.阵法.山门={...f,已结阵:true,灵气:17};
  assert.notEqual(decide(s,order).动作.类型,'结阵');
  s.阵法.山门.灵气=3;
  assert.equal(decide(s,order).动作.类型,'结阵');
});

test('阵法复用关键词，区分维持者代价、敌方弱化和友方光环',()=>{
  const r=make(['减伤','治疗']);
  assert.deepEqual(new Set(r.功法.特殊效果.map(e=>e.触发)),new Set(['阵法轮初','阵法光环']));
  assert.deepEqual(r.未匹配,[]);
  const costly=make(['降低命中','护盾']);
  assert.equal(costly.功法.代价.参数,'命中');
  assert.equal(costly.词条.length,4);
  const weak=make(['削弱命中']).功法;
  assert.equal(weak.代价,undefined);
  assert.equal(weak.特殊效果[0].目标,'敌方');
  const small=make(['伤害'],0), wide=make(['范围','伤害'],0);
  assert.equal(small.功法.基础数值.作用范围,1);
  assert.equal(wide.功法.基础数值.作用范围,5);
  assert.ok(wide.功法.特殊效果[0].伤害 < small.功法.特殊效果[0].伤害);
  assert.ok(wide.预算.特效已用<=wide.预算.特效+1e-8);
});

test('逐条生成并运行阵法词池，预算不足时缩小范围',()=>{
  for(const {名称} of 功法词池('阵法')) {
    const r=make([名称]);
    assert.equal(r.词条[0].名称,名称);
    assert.ok(r.预算.特效已用 <= r.预算.特效+1e-8,名称);
    const s=preset();
    s.功法库.art_006=r.功法;
    s.人物.顾青.修炼进度.大境界=r.功法.大境界;
    const x=resolveRound(s,{});
    assert.equal(event(x,'无效').length,0,名称);
    assert.equal(event(x,'阵法消散').filter(e=>e.原因==='境界不足').length,0,名称);
  }
});

test('同阵营同功法合阵，下一轮起效，跨楼补灵不重触发，撤阵释放位置',()=>{
  const s=preset(boon({获得护盾:6}));
  delete s.阵法;
  s.人物.沈砚.持有.功法.push('art_006');
  const {人物,功法库,...开战}=s;
  const a=结算战斗({人物,功法库},{沈砚:join,顾青:join},{开战});
  assert.equal(event(a,'护盾').length,0);
  const list=Object.values(a.存档.战况.阵法);
  assert.equal(list.length,1);
  assert.equal(list[0].灵气,20);
  assert.equal(list[0].已结阵,true);
  assert.deepEqual(new Set(list[0].维持者),new Set(['沈砚','顾青']));
  assert.equal(event(a,'结阵').reduce((v,x)=>v+x.注灵,0),20);
  assert.equal(event(a,'结阵').filter(x=>x.结成).length,1);
  const b=结算战斗(JSON.parse(JSON.stringify(a.存档)));
  assert.equal(event(b,'护盾').length,2);
  assert.equal(Object.values(b.存档.战况.阵法)[0].灵气,18);
  const c=结算战斗(b.存档,{顾青:join,沈砚:quit});
  assert.equal(event(c,'结阵')[0].注灵,2);
  assert.equal(event(c,'结阵')[0].结成,false);
  assert.deepEqual(Object.values(c.存档.战况.阵法)[0].维持者,['顾青']);
  const d=结算战斗(c.存档,{顾青:quit});
  assert.equal(d.存档.战况.阵法,undefined);
});

test('未完成的阵法也占位置，拒绝第二阵法，不额外扣灵',()=>{
  const s=scene();
  s.功法库.other=structuredClone(s.功法库.art_006);
  s.人物.顾青.持有.功法.push('other');
  const first=resolveRound(s,{顾青:join});
  const next=resolveRound(first.战况,{顾青:{额外:{类型:'结阵',功法:'other'}}});
  assert.equal(event(next,'无效').length,1);
  assert.deepEqual(next.战况.阵法,first.战况.阵法);
  assert.equal(next.轮后.顾青.灵气,first.轮后.顾青.灵气);
  assert.equal(event(next,'维持阵法').length,0);
  assert.throws(()=>resolveRound({...s,阵法:{a:{功法:'art_006',阵营:'青岚',维持者:['顾青']},b:{功法:'other',阵营:'青岚',维持者:['顾青']}}},{}),/维持/);
});

test('满阵可加入维持，原维持者离场不断阵，最后一人离场时消散',()=>{
  const s=preset(boon({获得护盾:1}));
  delete s.阵法;
  s.功法库.art_006.基础数值.灵气容量=10;
  s.人物.沈砚.持有.功法.push('art_006');
  const a=resolveRound(s,{顾青:join,沈砚:join});
  assert.deepEqual(event(a,'结阵').map(x=>x.注灵),[10,0]);
  const [f]=Object.values(a.战况.阵法);
  assert.equal(f.维持者.length,2);
  const kill = (state,n) => {
    state.环境伤害=[{名称:'劫雷',目标:[n],大境界:'元婴',剩余轮数:1}];
    return resolveRound(state,{});
  };
  const b=kill(a.战况,f.维持者[0]);
  assert.deepEqual(Object.values(b.战况.阵法)[0].维持者,[f.维持者[1]]);
  const c=kill(b.战况,f.维持者[1]);
  assert.equal(c.战况.阵法,undefined);
  assert.equal(event(c,'阵法消散').length,1);
});

test('集群按实际覆盖人数分配阵法效果，压缩重载后保留个体状态',()=>{
  const s=preset(foes({施加状态:'印记',层数:1}));
  const {资源池,...人物模板}=structuredClone(s.人物.秦烈);
  s.集群={弟子:{数量:12,人物模板,参战模板:s.参战.秦烈,资源池:{气血损失:0,灵气损失:0}}};
  delete s.参战.陆衡;
  delete s.参战.秦烈;
  const r=resolveRound(s,{});
  const after=展开集群(JSON.parse(JSON.stringify(r.战况.集群.弟子)));
  assert.equal(after.filter(x=>x.人物.资源池.战斗状态.some(y=>y.名称==='印记')).length,2);
  assert.equal(event(r,'状态').length,2);
});

test('同阵营合阵，敌对阵营同功法独立，读档后仅扣一次维持费',()=>{
  const s=scene();
  s.人物.沈砚.持有.功法.push('art_006');
  s.阵法={
    山门:{功法:'art_006',阵营:'青岚',维持者:['顾青','沈砚'],灵气:20,已结阵:true},
    敌阵:{功法:'art_006',阵营:'赤霄',维持者:['陆衡'],灵气:11,已结阵:false},
  };
  const a=resolveRound(s,{});
  const arr=Object.values(a.战况.阵法);
  assert.equal(arr.length,2);
  assert.equal(arr.find(x=>x.阵营==='青岚').灵气,18);
  assert.equal(arr.find(x=>x.阵营==='赤霄').灵气,11);
  assert.ok(Object.values(a.战况.参战).every(x=>!x.阵法));
  const b=resolveRound(JSON.parse(JSON.stringify(a.战况)),{});
  assert.equal(event(b,'维持阵法').length,1);
});

test('无主阵法不占行动和胜负，按容量耗灵，可直接指定实例破阵',()=>{
  const s=preset(foes({伤害:3}));
  s.阵法.山门={功法:'art_006'};
  const a=resolveRound(s,{秦烈:breach},{骰序:[20,1]});
  assert.equal(a.顺序.includes('山门'),false);
  assert.equal(event(a,'阵法伤害').length,2);
  assert.equal(event(a,'格挡').length,0);
  assert.equal(event(a,'命中').length,1);
  assert.equal(event(a,'命中')[0].守分,10);
  assert.equal(event(a,'破阵')[0].实扣灵气,10);
  assert.equal(a.战况.阵法.山门.灵气,8);
  const b=resolveRound(s,{},{战斗事件:{类型:'剧情中断',原因:'离开秘境'}});
  assert.equal(b.战况.阵法,undefined);
  assert.equal(event(b,'阵法伤害').length,0);
  s.阵法.山门.阵营='青岚';
  s.功法库.art_006.特殊效果=[foes({伤害:1000})];
  const c=resolveRound(s,{});
  assert.equal(c.战况.胜方,'青岚');
  assert.equal(c.战况.阵法,undefined);
  assert.deepEqual(c.顺序,[]);
});

test('共享破阵守分取功法境界和最高技艺，攻阵绕过人物，破阵立即撤销光环',()=>{
  const s=preset(aura('减免','+20'));
  s.人物.沈砚.持有.功法.push('art_006');
  s.人物.沈砚.技艺.战斗类.阵法=800;
  s.阵法.山门.维持者.push('沈砚');
  s.功法库.art_006.大境界='筑基';
  for (const n of s.阵法.山门.维持者) s.人物[n].修炼进度.大境界='筑基';
  s.阵法.山门.灵气=4;
  s.阵法.山门.已结阵=true;
  s.人物.陆衡.属性.机敏=80;
  const strike={主要:{类型:'攻击',方式:'近身',目标:'顾青',装备:'斩岩剑',功法:'art_002'}};
  const a=resolveRound(s,{秦烈:strike},{骰序:[20,1]});
  assert.ok(event(a,'伤害')[0].减免>=20);
  const b=resolveRound(s,{陆衡:breach,秦烈:strike},{骰序:[20,1,20,1]});
  assert.equal(event(b,'命中')[0].守分,1+12+4);
  assert.equal(event(b,'阵法消散').length,1);
  assert.ok(event(b,'伤害')[0].减免<20);
});

test('轮初改变出手顺序，撤阵不清除已有状态，持续控制遵循抵抗',()=>{
  const s=preset(aura('遁速','+100%'),foes({施加状态:'灼烧',层数:5}));
  const a=resolveRound(s,{顾青:quit});
  assert.equal(a.顺序.indexOf('顾青') < a.顺序.indexOf('秦烈'),true);
  assert.equal(a.战况.阵法,undefined);
  assert.ok(a.轮后.秦烈.状态.includes('灼烧'));
  const t=preset(foes({施加状态:'眩晕',层数:1}));
  t.人物.秦烈.资源池.战斗状态.push({名称:'霸体',层数:2,效果:{}});
  const b=resolveRound(t,{});
  assert.ok(event(b,'控制抵抗').some(x=>x.目标==='秦烈'));
  assert.equal(b.战况.参战.陆衡.连续受控,1);
  const c=resolveRound(b.战况,{});
  assert.ok(event(c,'控制抵抗').some(x=>x.目标==='陆衡'));
});

test('同批敌方词条选同一目标，先灼烧后引爆，灵尽停阵',()=>{
  const s=preset(foes({引爆灼烧:1}),foes({施加状态:'灼烧',层数:4}));
  s.功法库.art_006.基础数值.作用范围=1;
  Object.assign(s.阵法.山门,{灵气:1,已结阵:true});
  const a=resolveRound(s,{});
  assert.equal(event(a,'状态').length,1);
  assert.equal(event(a,'阵法伤害')[0].目标,event(a,'状态')[0].目标);
  assert.equal(event(a,'引爆消耗')[0].层数,4);
  assert.equal(a.战况.阵法,undefined);
  assert.equal(event(a,'维持阵法')[0].实扣灵气,1);
});

test('环境阵法受击按实扣灵气反震，不把溢出伤害返给攻方',()=>{
  const s=preset({触发:'阵法自身',目标:'本阵',反伤:50});
  s.阵法.山门={功法:'art_006',灵气:4};
  const r=resolveRound(s,{秦烈:breach},{骰序:[20,1]});
  assert.equal(event(r,'反伤')[0].实扣,2);
  assert.equal(r.战况.阵法,undefined);
  assert.equal(r.轮前.秦烈.气血-r.轮后.秦烈.气血,2);
});

test('阵法伤害经过护盾，范围治疗优先受伤者，最后一轮仍生效',()=>{
  const s=preset(foes({伤害:3}),boon({恢复气血:4}));
  s.功法库.art_006.基础数值.作用范围=1;
  for(const n of ['秦烈','陆衡']) s.人物[n].资源池.战斗状态.push({名称:'护盾',层数:6,效果:{}});
  s.人物.顾青.资源池.气血损失=0;
  s.人物.沈砚.资源池.气血损失=6;
  const r=resolveRound(s,{});
  assert.equal(event(r,'恢复')[0].目标,'沈砚');
  assert.equal(event(r,'恢复')[0].实回,4);
  assert.equal(event(r,'阵法伤害')[0].实扣气血,0);
  assert.ok(event(r,'护盾').some(e=>e.吸收>0));
  let state=r.战况;
  for(let i=2;i<=10;i++) {
    const next=resolveRound(state,{});
    assert.equal(event(next,'维持阵法').length,1);
    assert.equal(event(next,'阵法伤害').length,1);
    state=next.战况;
  }
  assert.equal(state.阵法,undefined);
});
