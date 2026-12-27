import test from 'node:test';
import assert from 'node:assert/strict';
import { 调整器灵 } from './spirits.mjs';
import { 生成人物 } from './generate.mjs';
import { 读取配装 } from '../combat/equipment.mjs';
import { 结算战斗, 连续战斗, 读取战斗状态 } from '../combat/session.mjs';
import { resolveRound } from '../combat/round.mjs';
import example from '../combat/example.json' with {type:'json'};

const call=(存档,操作,extra)=>调整器灵({器灵:'凝霜',操作,...extra},{存档});
function fixture(装备ID='斩岩剑'){
  const {人物,功法库,物品库,...开战}=structuredClone(example.战况);
  const s=结算战斗({人物,功法库,物品库},{},{开战}).存档;
  s.人物.凝霜={...structuredClone(s.人物.沈砚),种族:'物化生灵',原身:'剑灵'};
  s.人物.秦烈.持有.装备.斩岩剑.完整度=78;
  call(s,'绑定',{持有者:'秦烈',装备ID});
  return s;
}
test('离体移除持有实例及战内外配装，跨轮归器保留完整度与原配置',()=>{
  const s=fixture(),p=s.人物.秦烈;
  const old=structuredClone(p.战斗配装.装备栏.武器一);
  call(s,'离体');
  assert.equal(p.战斗配装.装备栏.武器一,undefined);
  assert.equal(p.持有.装备.斩岩剑,undefined);
  assert.equal(s.战况.参战.秦烈.装备栏.武器一,undefined);
  assert.throws(()=>读取配装(p.持有.装备,{装备栏:{武器一:old}}),/未持有/);
  assert.throws(()=>call(s,'离体'),/已经/);
  const next=结算战斗(JSON.parse(JSON.stringify(s)),{}).存档;
  assert.equal(call(next,'归器').已归位,true);
  assert.deepEqual(next.战况.参战.秦烈.装备栏.武器一,old);
  assert.equal(next.人物.秦烈.持有.装备.斩岩剑.完整度,78);
  assert.equal(next.人物.凝霜.离体本源,undefined);
  assert.throws(()=>call(next,'归器'),/不符/);
  assert.doesNotThrow(()=>结算战斗(next,{}));
});
test('归器时同名实例和被占槽位均保留',()=>{
  const s=fixture(),p=s.人物.秦烈;
  const copy=structuredClone(p.持有.装备.斩岩剑);
  delete copy.本源ID;
  call(s,'离体');
  p.持有.装备.斩岩剑=copy;
  p.战斗配装.装备栏.武器一='斩岩剑';
  const r=call(s,'归器');
  assert.equal(r.已归位,false);
  assert.equal(p.战斗配装.装备栏.武器一,'斩岩剑');
  assert.notEqual(r.装备ID,'斩岩剑');
  assert.equal(p.持有.装备[r.装备ID].本源ID,s.人物.凝霜.本源ID);
  assert.equal(call(s,'离体').装备ID,r.装备ID);
  assert.equal(p.持有.装备.斩岩剑,copy);
});
test('绑定跟随正式实例转移，共用定义的另一件装备保持可用',()=>{
  const {人物:p,物品库}=生成人物({姓名:'甲',L:2},{随机:()=>.3});
  const s={人物:{甲:p,乙:{持有:{装备:{}}},凝霜:{种族:'物化生灵'}},物品库};
  const [id,item]=Object.entries(p.持有.装备)[0];
  const old=structuredClone(物品库);
  s.人物.乙.持有.装备.同款=structuredClone(item);
  call(s,'绑定',{持有者:'甲',装备ID:id});
  s.人物.乙.持有.装备.收下=item;
  delete p.持有.装备[id];
  assert.equal(call(s,'离体').持有者,'乙');
  assert.ok(s.人物.乙.持有.装备.同款);
  assert.equal(s.人物.乙.持有.装备.收下,undefined);
  assert.deepEqual(物品库,old);
});

const cast={凝霜:{主要:{类型:'攻击',方式:'咒术',目标:'顾青',功法:'art_003'}}};
test('绑定限正式装备且一对一，失败不影响原实例和其他人物',()=>{
  const s=fixture(),bag=s.人物.秦烈.持有.装备;
  s.人物.镜灵={种族:'物化生灵'};
  bag.临时剑={...bag.斩岩剑,来源:'临时'};
  delete bag.临时剑.本源ID;
  const old=structuredClone(s);
  const bind=(器灵,装备ID)=>call(s,'绑定',{器灵,装备ID,持有者:'秦烈'});
  assert.throws(()=>bind('镜灵','临时剑'),/正式装备/);
  assert.throws(()=>bind('镜灵','斩岩剑'),/已有绑定/);
  assert.throws(()=>bind('凝霜','赤金冠'),/已有绑定/);
  assert.throws(()=>bind('陆衡','赤金冠'),/物化生灵/);
  assert.deepEqual(s,old);
});

test('附器时不能作为独立人物开战，单轮、自动战斗及续战均检查',()=>{
  const s=fixture(),开战=s.战况;
  delete s.战况;
  开战.参战.凝霜={阵营:'赤霄'};
  const raw={...开战,人物:s.人物,功法库:s.功法库};
  assert.throws(()=>resolveRound(raw,cast),/附器中/);
  assert.throws(()=>连续战斗(s,{}, {开战,轮数:2,自动战斗:true}),/附器中/);
  s.战况=开战;
  assert.equal(读取战斗状态(s,'凝霜').玩家参战中,false);
  assert.throws(()=>结算战斗(s,cast),/附器中/);
  delete 开战.参战.凝霜;
  assert.throws(()=>结算战斗(s,cast),/非参战者/);
});

test('战中离体随持有者入场并施法，归器不再行动、受击或被托管，重复离体保留记录',()=>{
  const s=fixture();
  assert.equal(call(s,'离体').已参战,true);
  assert.equal(读取战斗状态(s,'凝霜').玩家参战中,true);
  assert.equal(s.战况.参战.凝霜.阵营,'赤霄');
  assert.equal(s.战况.参战.秦烈.当前出战,undefined);
  const r=结算战斗(JSON.parse(JSON.stringify(s)),cast,{骰序:[18,2]});
  assert.ok(r.顺序.includes('凝霜'));
  assert.ok(r.轮后.凝霜.灵气<r.轮前.凝霜.灵气);
  const next=r.存档;
  next.战况.参战.凝霜.已用保命=['续命'];
  next.战况.环境伤害=[{名称:'火雨',大境界:'炼气',目标:['凝霜']}];
  call(next,'归器');
  assert.equal(读取战斗状态(next,'凝霜').玩家参战中,false);
  assert.throws(()=>结算战斗(next,cast),/附器中/);
  const out=结算战斗(next,{}, {自动战斗:true,记录决策:true,种子:1});
  assert.ok(读取战斗状态(out.存档,'秦烈').玩家参战中);
  assert.ok(!out.顺序.includes('凝霜'));
  assert.ok(!out.决策.some(x=>x.行动者==='凝霜'));
  assert.ok(!out.战报.some(x=>x.目标==='凝霜'));
  assert.equal(out.轮后.凝霜.气血,r.轮后.凝霜.气血);
  assert.equal(call(out.存档,'离体').已参战,true);
  assert.deepEqual(out.存档.战况.参战.凝霜.已用保命,['续命']);
  assert.equal(out.存档.战况.参战.凝霜.待入场,undefined);
});

test('损坏的本体不阻止离体或扣减气血，归器后仍损坏且不自动穿戴',()=>{
  const s=fixture(),p=s.人物.秦烈;
  p.持有.装备.斩岩剑.完整度=0;
  const before=structuredClone(s.人物.凝霜.资源池);
  assert.equal(call(s,'离体').已参战,true);
  assert.deepEqual(s.人物.凝霜.资源池,before);
  assert.equal(call(s,'归器').已归位,false);
  assert.equal(p.持有.装备.斩岩剑.完整度,0);
  assert.equal(p.战斗配装.装备栏.武器一,undefined);
  assert.doesNotThrow(()=>结算战斗(s,{}));
});

test('死亡不破坏本体，切换不复活、不覆盖原离场原因',()=>{
  const s=fixture();
  call(s,'离体');
  s.人物.凝霜.资源池.气血损失=9999;
  s.战况.参战.凝霜.离场='死亡';
  call(s,'归器');
  assert.equal(s.人物.秦烈.持有.装备.斩岩剑.完整度,78);
  assert.equal(call(s,'离体').已参战,false);
  assert.equal(s.战况.参战.凝霜.离场,'死亡');
  assert.equal(s.人物.凝霜.资源池.气血损失,9999);
});

test('归器停止维持阵法，持有者已离场时不会留下无法结算的战况',()=>{
  const s=fixture();
  s.人物.凝霜.持有.功法.push('art_006');
  call(s,'离体');
  const r=结算战斗(s,{凝霜:{额外:{类型:'结阵',功法:'art_006'}}});
  const next=r.存档;
  assert.equal(Object.keys(next.战况.阵法).length,1);
  next.战况.参战.秦烈.离场='脱战';
  next.战况.参战.陆衡.离场='脱战';
  call(next,'归器');
  assert.deepEqual(Object.keys(next.战况.阵法),[]);
  const end=结算战斗(next,{});
  assert.equal(end.耗时秒,0);
  assert.equal(end.结局.胜方,'青岚');
  assert.equal(end.存档.战况,undefined);
});

test('附器仅本体词条生效，离体仅人物自身装备生效，重复切换不刷入场',()=>{
  let s=fixture('赤金冠');
  const p=s.人物.凝霜;
  s.人物.秦烈.持有.装备.赤金冠.触发效果=[{触发:'轮初',恢复灵气:1}];
  p.持有.装备.玉佩={类型:'饰品',完整度:100,五行精华:{金:0,木:1,水:1,火:0,土:0},
    触发效果:['入场','战斗开始','轮末'].map(触发=>({触发,恢复灵气:1}))};
  p.战斗配装.装备栏.饰品一='玉佩';
  const ticks=()=>{
    const r=结算战斗(s,{});
    s=r.存档;
    return r.战报.filter(x=>x.事件==='触发').map(x=>x.时机);
  };
  assert.deepEqual(ticks(),['轮初']);
  call(s,'离体');
  assert.deepEqual(ticks(),['入场','轮末']);
  call(s,'归器');
  assert.deepEqual(ticks(),['轮初']);
  call(s,'离体');
  assert.deepEqual(ticks(),['轮末']);
});

test('器灵归器同步收回自己的傀儡，战后可以回写',()=>{
  let s=fixture();
  s.人物.凝霜.持有.傀儡={青卫:{数量:1,大境界:'炼气',品质:'凡',体型:'中型',
    五行精华:{金:4,木:10,水:0,火:1,土:0},灵气容量:10,技能:['art_002'],
    资源池:{结构损失:3,灵气损失:0}}};
  call(s,'离体');
  s=结算战斗(s,{凝霜:{额外:{类型:'放出',类别:'傀儡',名称:'青卫'}}}).存档;
  assert.equal(s.战况.参战.凝霜.当前出战,'青卫');
  call(s,'归器');
  assert.equal(s.战况.参战.青卫.离场,'收回');
  assert.equal(s.战况.参战.凝霜.当前出战,undefined);
  const end=结算战斗(s,{},{战斗事件:{类型:'停战',同意阵营:['赤霄','青岚']}});
  assert.equal(end.存档.人物.凝霜.持有.傀儡.青卫.资源池.结构损失,3);
});

test('在场人物绑定后立即退出，战外或持有者未参战时离体不自动入战',()=>{
  const s=fixture();
  s.人物.顾青.种族='物化生灵';
  const bind={器灵:'顾青',持有者:'秦烈',装备ID:'赤金冠'};
  call(s,'绑定',bind);
  assert.equal(读取战斗状态(s,'顾青').玩家参战中,false);
  assert.ok(!结算战斗(s,{}).顺序.includes('顾青'));
  delete s.战况.参战.秦烈;
  assert.equal(call(s,'离体').已参战,false);
  assert.ok(!s.战况.参战.凝霜);
  delete s.战况;
  assert.equal(call(s,'离体',{器灵:'顾青'}).已参战,false);
  assert.equal(s.战况,undefined);
});

test('实际传递只能交给能保存本体的人物，后续离体和归器跟随新持有者',()=>{
  const s=fixture();
  s.战况.人物.过客=structuredClone(s.人物.沈砚);
  s.战况.参战.过客={阵营:'青岚',装备栏:{}};
  const give=目标=>({秦烈:{额外:{类型:'传递',装备:'斩岩剑',目标}}});
  const fail=结算战斗(s,give('过客'));
  assert.ok(fail.战报.some(x=>x.事件==='无效' && x.文本.includes('器灵本体')));
  assert.ok(fail.存档.人物.秦烈.持有.装备.斩岩剑);
  const next=结算战斗(fail.存档,give('沈砚')).存档;
  assert.equal(next.人物.秦烈.持有.装备.斩岩剑,undefined);
  assert.equal(call(next,'离体').持有者,'沈砚');
  assert.equal(next.战况.参战.凝霜.阵营,'青岚');
  call(next,'归器');
  assert.equal(next.人物.沈砚.持有.装备.斩岩剑.完整度,78);
});
