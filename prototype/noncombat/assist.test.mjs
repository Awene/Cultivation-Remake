import test from 'node:test';
import assert from 'node:assert/strict';
import { 场景表, 场景词条 } from './scenes.mjs';
import { 读取场景辅助 } from './assist.mjs';
import { 非战斗结算 } from './tool.mjs';
import { 生成装备 } from '../equipment/generate.mjs';
import { 生成功法 } from '../arts/generate.mjs';
import { 预算, 报价, 兑换 } from '../balance/prices.mjs';
import { 原装词条, 重算原装效果 } from '../effects/generate.mjs';
import { 物品定义 } from '../combat/items.mjs';
import { 校验功法, 展开数值状态 } from '../combat/arts.mjs';
import { 推进时间 } from '../growth/clock.mjs';

const 随机=()=>.2;
const 佩=(k,Q=0,名称='分阵佩')=>生成装备({L:2,Q,名称,位置:'饰品',子类:'佩饰',关键词:[k]},{随机}).装备;
const 经=(k,Q=0,名称='辨枢经')=>生成功法({L:2,Q,名称,类型:'心法',关键词:[k]},{随机}).功法;
const 阵='破解阵法判定';
const 破阵=s=>非战斗结算(s,'甲',{step:1,scene:'破解阵法',realm:'筑基',stage:'前期',difficulty:'困难'}).非战斗;
function 样例(){
  const 甲={
    寿元:{年龄:20,寿命:220},属性:{根骨:10,机敏:10,气感:10,神魂:10,悟性:10},
    技艺:{战斗类:{阵法:0}},修炼进度:{大境界:'筑基',小境界:'前期'},
    资源池:{气血损失:0,灵气损失:0,常规状态:[],战斗状态:[]},
    持有:{功法:['经'],装备:{佩:{物品ID:'佩',完整度:100},玉:{物品ID:'玉',完整度:100}},物品:{}},
    运转功法:{心法:'经'},战斗配装:{装备栏:{饰品一:'佩',饰品二:'玉'}}
  };
  return {人物:{甲},功法库:{经:经(阵)},物品库:{佩:佩(阵),玉:佩(阵,1,'分阵玉')},
    时间:{年:7217,月:12,日:6,时辰:'辰时',秒:0}};
}
test('每个固定场景均可定向生成、校验、重算和读取，通用判定不借分',()=>{
  assert.equal(场景词条.length,43);
  const s=样例(),p=s.人物.甲;
  delete p.战斗配装.装备栏.饰品二;
  for(const scene of Object.keys(场景表)){
    const k=scene+'判定';
    s.功法库.经=经(k);
    s.物品库.佩=佩(k,1);
    const t=原装词条(s.物品库.佩);
    assert.equal(t[0].名称,k);
    重算原装效果(s.物品库.佩,t);
    assert.equal(物品定义(s.物品库,'佩').效果[k],'+2');
    assert.equal(校验功法(s.功法库.经).特殊效果[0].数值,'+1');
    const r=读取场景辅助(s,p,scene);
    assert.equal(r.功法[0].分值,1,k);
    assert.equal(r.装备[0].分值,2,k);
  }
  for(const k of ['属性判定','技艺判定','隐匿'])
    assert.deepEqual(读取场景辅助(s,p,k),{功法:[],装备:[],状态:[]});
});
test('场景占用一条阶梯预算，不能以两个场景、低预算残本或无效数值绕过',()=>{
  const b=预算({境界:'炼气',品质:'凡'});
  assert.equal(报价(b,'P51',1),4);
  assert.equal(报价(b,'P51',2),12);
  assert.equal(兑换(b,'P51',100).数值,2);
  assert.throws(()=>报价(b,'P51',3),/上限/);
  const spec={L:2,Q:3,关键词:[阵,'隐匿判定']};
  assert.throws(()=>生成装备({...spec,位置:'外套'},{随机}),/同类/);
  assert.throws(()=>生成功法(spec,{随机}),/只选一个/);
  assert.throws(()=>生成功法({...spec,类型:'身法',关键词:[阵]},{随机}),/仅限心法/);
  assert.throws(()=>生成功法({L:2,Q:0,类型:'心法',关键词:[阵]},{随机,完整度:10}),/预算/);
  const s=样例();
  for(const v of ['+0','+3',1,'-1','+1%']){
    s.物品库.佩.效果[阵]=v;
    s.功法库.经.特殊效果[0].数值=v;
    assert.throws(()=>物品定义(s.物品库,'佩'),/场景判定/);
    assert.throws(()=>校验功法(s.功法库.经),/运转心法/);
  }
  const x={参数:阵,数值:'-1',类型:'弱化'};
  assert.throws(()=>展开数值状态(x),/常规/);
  assert.throws(()=>展开数值状态({...x,类别:'常规状态',数值:'+1'}),/方向/);
});
test('只读生效配装与运转心法，卸下、损毁、未持有或越阶不计入',()=>{
  const s=样例(),p=s.人物.甲;
  const r=破阵(s);
  assert.match(r.明细[0],/功法「辨枢经」\+1，装备「分阵玉」\+2，合计 13/);
  assert.doesNotMatch(r.明细[0],/分阵佩/);
  assert.equal(p.技艺.战斗类.阵法,0);
  for(const change of [
    x=>delete x.人物.甲.战斗配装.装备栏.饰品二,
    x=>x.人物.甲.持有.装备.玉.完整度=0,
    x=>delete x.人物.甲.持有.装备.玉,
    x=>x.物品库.玉.大境界='金丹'
  ]){
    const x=structuredClone(s);
    change(x);
    assert.match(破阵(x).明细[0],/分阵佩」\+1，合计 12/);
  }
  delete p.战斗配装.装备栏.饰品二;
  p.运转功法={};
  assert.equal(破阵(s).结果,'失败');
  p.运转功法.心法='经';
  p.持有.功法=[];
  assert.equal(破阵(s).结果,'失败');
  p.持有.功法=['经'];
  s.功法库.经.大境界='金丹';
  assert.equal(破阵(s).结果,'失败');
});
test('常规状态取最强增减，按游戏时间到期，中毒仅影响四项身体行动',()=>{
  const s=样例(),p=s.人物.甲;
  const 状态=(类型,数值,层数)=>展开数值状态({类型,数值,层数,类别:'常规状态',参数:阵});
  p.资源池.常规状态=[状态('强化','+1',1),状态('强化','+2',1),状态('弱化','-2',2)];
  assert.match(破阵(s).明细[0],/状态「强化破解阵法判定」\+2，状态「弱化破解阵法判定」-2，合计 13/);
  assert.equal(破阵(推进时间(s,'甲',1).save).结果,'失败');
  assert.equal(破阵(推进时间(s,'甲',2).save).结果,'成功');
  p.资源池.常规状态=[{名称:'中毒',层数:200,效果:{}}];
  for(const k of Object.keys(场景表)){
    const v=读取场景辅助(s,p,k).状态;
    assert.deepEqual(v.map(x=>x.分值),['蛮力','耐力','游泳','攀爬'].includes(k)?[-1]:[]);
  }
});
test('隐匿与察觉分别匹配双方词条，玩家面板不泄露另一方来源',()=>{
  const s=样例(),p=s.人物.甲;
  p.战斗配装.装备栏={饰品一:'佩'};
  s.物品库.佩=佩('隐匿判定',0,'藏影佩');
  s.功法库.经=经('察觉判定',3,'灵目经');
  const npc=s.人物.乙={...structuredClone(p),npc信息:{},人物ID:'B'};
  npc.战斗配装.装备栏={};
  const 对抗=(actorName,targetName)=>非战斗结算(s,'甲',{step:1,scene:'隐匿',actorName,targetName},['B']).非战斗;
  const r=对抗('甲','乙');
  assert.equal(r.胜者,'乙');
  assert.match(r.明细[0],/藏影佩/);
  assert.doesNotMatch(JSON.stringify(r),/灵目经/);
  assert.match(对抗('乙','甲').明细[0],/察觉.*灵目经/);
  npc.运转功法={};
  assert.equal(对抗('甲','乙').胜者,'甲');
});
