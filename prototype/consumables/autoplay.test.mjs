import test from 'node:test';
import assert from 'node:assert/strict';
import { 生成消耗品, 登记消耗品 } from './generate.mjs';
import { 生成功法 } from '../arts/generate.mjs';
import { 生成人物 } from '../character/generate.mjs';
import { resolveRound } from '../combat/round.mjs';
import { 连续战斗 } from '../combat/session.mjs';
import sample from '../combat/inventory.json' with {type:'json'};

const skip={类型:'跳过'},idle={主要:skip,额外:skip};
const scene=()=>structuredClone(sample.战况);
const find=(r,k)=>r.战报.find(e=>e.事件===k);
function add(s,关键词,extra={}){
  const x=生成消耗品({L:1,Q:3,形式:'符箓',关键词,...extra},{随机:()=>.4});
  登记消耗品(s.物品库,'试用',x);
  s.人物.顾青.持有.物品.试用=1;
}
const run=(s,options={},plan={主要:skip})=>resolveRound(s,{顾青:plan,秦烈:idle},{自动战斗:true,骰序:[16,3],...options});

test('托管看当前伤势用药，保留玩家库存，显式跳过、关闭和改令模式均优先',()=>{
  const s=scene();
  add(s,['回血'],{形式:'丹药'});
  assert.ok(!find(run(s),'物品'));
  s.人物.顾青.资源池.气血损失=12;
  assert.equal(find(run(s),'恢复').目标,'顾青');
  for(const opt of [{玩家名:'顾青'},{自动用物:'关闭'},{自动战斗:'改令'}])
    assert.equal(run(s,opt).战况.人物.顾青.持有.物品.试用,1);
  assert.equal(run(s,{},idle).战况.人物.顾青.持有.物品.试用,1);
  assert.ok(find(run(s,{玩家名:'顾青',自动用物:'全部'}),'物品'));
});
test('常态不主动用有副作用、燃寿、耗血、灵气不足或被封灵的符',()=>{
  for(const word of ['自身流血','燃寿','消耗气血','消耗灵气','封灵']){
    const s=scene();
    add(s,word==='封灵'?['伤害']:['伤害',word]);
    if(word==='消耗灵气')s.人物.顾青.资源池.灵气损失=18;
    if(word==='封灵')s.人物.顾青.资源池.战斗状态.push({名称:'封灵',层数:1,来源:'秦烈',效果:{}});
    assert.equal(find(run(s),'物品'),undefined,word);
  }
});
test('攻击符保留高品底牌，能击败时实扣库存，护盾足以吸收时留到以后',()=>{
  const s=scene();
  add(s,['伤害'],{Q:4});
  const item=s.物品库.试用;
  delete item.消耗;
  item.效果.直接伤害=3;
  assert.equal(find(run(s),'物品'),undefined);
  item.效果.直接伤害=40;
  const a=run(s);
  assert.equal(find(a,'物品').物品,'试用');
  assert.equal(a.战况.人物.顾青.持有.物品.试用,undefined);
  s.人物.秦烈.资源池.战斗状态.push({名称:'护盾',层数:500,效果:{}});
  assert.equal(find(run(s),'物品'),undefined);
});
test('危急时 NPC 能用耗血符，预留两轮毒伤，玩家托管即使开用物也不代付',()=>{
  const s={...scene(),类型:'死斗'};
  add(s,['伤害','消耗气血']);
  const item=s.物品库.试用;
  item.消耗='气血: 2';
  item.效果.直接伤害=50;
  s.人物.顾青.资源池.气血损失=14;
  assert.equal(find(run(s),'消耗').消耗.气血,2);
  assert.equal(find(run({...s,类型:'切磋'}),'物品'),undefined);
  assert.equal(find(run(s,{玩家名:'顾青',自动用物:'全部'}),'物品'),undefined);
  item.副作用={名称:'中毒',层数:3};
  assert.equal(find(run(s),'物品'),undefined);
});
test('死战可用最后一年催动致命符箓，其他意愿和切磋均保留余寿',()=>{
  const s={...scene(),类型:'死斗'};
  add(s,['伤害','燃寿']);
  s.物品库.试用.效果.直接伤害=60;
  s.人物.顾青.寿元={年龄:39,寿命:40};
  s.人物.顾青.资源池.气血损失=16;
  s.参战.顾青.战斗意愿='好战';
  assert.equal(find(run(s),'物品'),undefined);
  s.参战.顾青.战斗意愿='死战';
  assert.equal(run(s).轮后.顾青.离场,'寿尽');
  assert.equal(find(run({...s,类型:'切磋'}),'物品'),undefined);
});
test('治疗符耗尽不会触发改攻，攻击物品只有在原目标是敌人时才改攻',()=>{
  for(const [关键词,形式,目标,攻击] of [['回血','符箓','秦烈',false],['伤害','符箓','顾青',false],['伤害','爆珠','秦烈',true]]){
    const s=scene();
    add(s,[关键词],{形式});
    delete s.人物.顾青.持有.物品.试用;
    const r=run(s,{自动战斗:'改令'},{额外:{类型:'使用',物品:'试用',目标}});
    assert.equal(!!find(r,'命中'),攻击);
    assert.equal(find(r,'无效'),undefined);
  }
});
test('填补主要行动时为指定的符预留灵气',()=>{
  const s=scene(),p=s.人物.顾青;
  s.功法库.甲=生成功法({L:1,Q:2,类型:'咒法',关键词:['消耗灵气']},{随机:()=>.4}).功法;
  p.持有.功法.push('甲');
  p.技艺.战斗类.咒法=2000;
  p.资源池.灵气损失=16;
  add(s,['伤害']);
  const r=run(s,{}, {额外:{类型:'使用',物品:'试用',目标:'秦烈'}});
  assert.equal(find(r,'物品')?.物品,'试用');
  assert.equal(r.轮后.顾青.灵气,0);
});
test('阵修自动结阵，幻修发起幻术，辅助优先救治受伤队友',()=>{
  const s=scene(),p=s.人物.顾青;
  p.战斗倾向=['阵法'];
  s.功法库.art_006.特殊效果=[{触发:'阵法光环',目标:'友方',修正:'减免',数值:'+4'}];
  assert.ok(find(run(s),'结阵'));
  p.战斗倾向=['幻术'];
  s.功法库.惑=生成功法({L:1,Q:3,类型:'幻术',关键词:['迷惑']},{随机:()=>.4}).功法;
  p.持有.功法.push('惑');
  assert.equal(find(run(s,{},{}),'命中').方式,'幻术');
  s.人物.同伴=structuredClone(s.人物.秦烈);
  s.人物.同伴.资源池.气血损失=13;
  s.参战.同伴={阵营:'青岚'};
  s.功法库.疗=生成功法({L:1,Q:3,类型:'辅助',关键词:['恢复气血']},{随机:()=>.4}).功法;
  p.持有.功法.push('疗');
  const result=resolveRound(s,{同伴:idle,秦烈:idle},{自动战斗:true});
  assert.equal(find(result,'辅助').目标,'同伴');
});
test('人物行囊中的消耗品可直接用于连续战斗，种子相同可重放',()=>{
  const 存档={人物:{},物品库:{},功法库:{}};
  for(const 姓名 of ['甲','乙']){
    const r=生成人物({姓名,L:2,同阶实力:'致命',生平:[],战斗倾向:['御物']},{随机:()=>.35});
    存档.人物[姓名]=r.人物;
    Object.assign(存档.物品库,r.物品库);
    Object.assign(存档.功法库,r.功法库);
    assert.ok(Object.values(r.物品库).some(x=>x.类型==='消耗品'));
  }
  const options={轮数:5,自动战斗:true,种子:187,开战:{类型:'死斗',参战:{甲:{阵营:'甲'},乙:{阵营:'乙'}}}};
  const a=连续战斗(存档,{},options);
  assert.deepEqual(a,连续战斗(存档,{},options));
  assert.ok(a.逐轮.some(r=>find(r,'物品')));
  assert.ok(!a.逐轮.some(r=>find(r,'无效')));
});
