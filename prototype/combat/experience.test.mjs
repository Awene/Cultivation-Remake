import { test } from 'node:test';
import assert from 'node:assert/strict';
import example from './example.json' with { type: 'json' };
import { 结算战斗, 连续战斗 } from './session.mjs';
import { 生成功法 } from './arts.mjs';
import { 本轮实践 } from './experience.mjs';
import { 执行典籍 } from '../growth/books.mjs';

const 重载=x=>JSON.parse(JSON.stringify(x));
function 样本(){
  const {人物,功法库,...开战}=structuredClone(example.战况);
  开战.类型='切磋';
  const 存档={人物,功法库,时间:{年:7217,月:12,日:6,时辰:'辰时',秒:0}};
  return {存档,开战};
}
const 剑=(方式='近身',目标='顾青')=>({主要:{类型:'攻击',方式,目标}});
const 轮=(s,指令,骰序=[1,20,1,20,1,20])=>结算战斗(s.存档,指令,{开战:s.开战,骰序});
const 停=s=>结算战斗(s.存档,{},{战斗事件:{类型:'停战',同意阵营:['青岚','赤霄']}});
const 人=(s,n='秦烈')=>s.存档.人物[n];

test('战中不加点，落空也算一次交手，跨轮读档停战只在终局兑现',()=>{
  const s=样本();
  人(s).技艺余量={炼体:.9};
  const a=轮(s,{秦烈:剑()});
  assert.equal(a.战报.find(e=>e.事件==='命中').结果,'未命中');
  assert.deepEqual(a.存档.战况.技艺实践,{秦烈:{炼体:{1:1}}});
  assert.equal(a.技艺成长,undefined);
  assert.equal(人(a).技艺.战斗类.炼体,600);
  assert.deepEqual(人(a).技艺余量,{炼体:.9});
  const b=停(重载(a));
  assert.deepEqual(停(a).技艺成长,b.技艺成长);
  assert.equal(b.耗时秒,0);
  assert.ok(!b.存档.战况);
  assert.equal(人(b).技艺.战斗类.炼体,604);
  assert.ok(Math.abs(人(b).技艺余量.炼体-.025)<1e-9);
  assert.equal(b.技艺成长[0].实得,4);
  assert.throws(()=>停(b),/开战/);
  const c=执行典籍(b.存档,'秦烈','practice_skill',{step:1,skill:'炼体',duration:{unit:'秒',value:1}});
  assert.equal(c.研习.原值,604);
  assert.ok(c.研习.余量>.025);
  assert.equal(人(s).技艺.战斗类.炼体,600);
});

test('按实际改令计入，跳过、无效、仅协防或交涉不产生熟练度',()=>{
  const s=样本();
  const a=轮(s,{顾青:剑('御物','秦烈'),沈砚:剑('幻术','秦烈'),陆衡:{额外:{类型:'聚气'}}});
  assert.ok(a.战报.some(x=>x.事件==='改令'));
  assert.ok(a.战报.some(x=>x.事件==='无效'));
  assert.deepEqual(a.存档.战况.技艺实践,{顾青:{炼体:{1:1}}});
  const b=轮(s,{});
  assert.equal(停(b).技艺成长,undefined);
  assert.throws(()=>轮({...s,开战:{...s.开战,技艺实践:{}}},{}),/预填/);
});

test('多门按次数共分 2% 上限，拖到八轮不会翻倍',()=>{
  const s=样本();
  人(s).技艺.战斗类={炼体:0,御物:0};
  let r=s;
  for(let i=0;i<8;i++){
    r=轮(r,{秦烈:剑(i%4?'近身':'御物')});
    if(i===3||i===7){
      const b=停(r);
      assert.deepEqual(人(b).技艺.战斗类,{炼体:15,御物:5});
      assert.deepEqual(人(r).技艺.战斗类,{炼体:0,御物:0});
      assert.equal(b.技艺成长.reduce((a,x)=>a+x.有效次数,0),i+1);
    }
  }
});

test('同轮范围攻击、集群多人受击只记一笔，临时单位不能带走成长',()=>{
  const s=样本();
  const {资源池,...人物模板}=structuredClone(人(s,'顾青'));
  人物模板.体型='中型';
  s.开战.集群={弟子:{数量:4,人物模板,参战模板:structuredClone(s.开战.参战.顾青),资源池:{气血损失:0,灵气损失:0}}};
  const {基础数值,...plan}=s.存档.功法库.art_002;
  s.存档.功法库.横扫=生成功法({...plan,名称:'横扫',分配:{伤害:50,攻击范围:50}});
  人(s).持有.功法.push('横扫');
  const a=轮(s,{秦烈:{主要:{...剑('近身','弟子').主要,装备:null,功法:'横扫'}}});
  assert.equal(a.战报.filter(e=>e.事件==='命中').length,4);
  assert.deepEqual(a.存档.战况.技艺实践,{秦烈:{炼体:{1:1}}});
  assert.equal(停(a).技艺成长[0].有效次数,1);
});

test('神识与幻术按双方实战对抗记，破阵双方与主动注灵都能练阵法',()=>{
  const s=样本();
  const a=轮(s,{沈砚:剑('神识','秦烈'),陆衡:{主要:{...剑('幻术','顾青').主要,功法:'art_005'}}});
  assert.deepEqual(a.存档.战况.技艺实践,{沈砚:{神识:{1:1}},秦烈:{神识:{1:1}},顾青:{幻术:{1:1}},陆衡:{幻术:{1:1}}});
  const c=轮(s,{顾青:{额外:{类型:'结阵',功法:'art_006'}}});
  assert.deepEqual(c.存档.战况.技艺实践,{顾青:{阵法:{1:1}}});
  s.开战.阵法={山门:{功法:'art_006',阵营:'青岚',维持者:['顾青']}};
  const d=轮(s,{秦烈:剑('破阵','山门')});
  assert.deepEqual(d.存档.战况.技艺实践,{秦烈:{阵法:{1:1}},顾青:{阵法:{1:1}}});
});

test('混合境界分别递减，同轮取最高来源，死亡或寿尽不领收益',()=>{
  const s=样本();
  const 战况={...s.开战,人物:s.存档.人物,已过轮数:2};
  const add=()=>本轮实践(new Set(Object.keys(战况.人物)));
  const a=add();
  a.使用('秦烈','炼体',1);
  a.使用('秦烈','炼体',0);
  a.使用('路人','阵法',2);
  a.使用('顾青','炼体',1);
  a.使用('沈砚','咒法',1);
  a.汇总(战况);
  assert.deepEqual(战况.技艺实践.秦烈,{炼体:{1:1}});
  assert.ok(!战况.技艺实践.路人);
  战况.参战.顾青.离场='死亡';
  战况.参战.沈砚.离场='寿尽';
  战况.结束=true;
  const b=add();
  b.使用('秦烈','炼体',0);
  const gains=b.汇总(战况);
  assert.equal(gains.length,1);
  assert.ok(Math.abs(gains[0].实得+gains[0].余量-(5/1.6+.5/7))<1e-9);
});

test('连续战斗与单轮重放的成长和余量一致，结局不依赖本轮是否耗时',()=>{
  const {存档,开战}=样本();
  const q={秦烈:剑()};
  const 事件={类型:'剧情中断',原因:'山门关闭'};
  const a=连续战斗(存档,({轮次})=>轮次===1?{指令:q}:{战斗事件:事件},{开战,轮数:2,种子:42});
  const b=结算战斗(存档,q,{开战,种子:42});
  const c=结算战斗(b.存档,{},{战斗事件:事件});
  assert.equal(a.耗时秒,1);
  assert.ok(a.技艺成长?.length);
  assert.deepEqual(a.技艺成长,c.技艺成长);
  assert.deepEqual(人(a).技艺余量,人(c).技艺余量);
});

test('格挡按实战较高的一门累计，卸下装备后不再给被动收益',()=>{
  const s=样本();
  人(s).技艺.战斗类.御物=800;
  s.开战.参战.秦烈.格挡策略='优先武器一';
  s.开战.参战.秦烈.装备栏.武器一.参与防守=true;
  const a=轮(s,{顾青:剑('近身','秦烈')},[19,2,18]);
  assert.ok(a.战报.some(x=>x.事件==='格挡'));
  assert.deepEqual(a.存档.战况.技艺实践.秦烈,{御物:{1:1}});
  s.开战.参战.秦烈.装备栏={};
  const b=轮(s,{顾青:剑('近身','秦烈')},[19,2,18]);
  assert.ok(!b.存档.战况.技艺实践.秦烈);
});

test('打远低境界的对手只加余量，永久值和余量来自同一人物',()=>{
  const s=样本();
  人(s).修炼进度={大境界:'金丹',小境界:'前期'};
  人(s).技艺.战斗类.炼体=49000;
  const a=停(轮(s,{秦烈:剑()}));
  assert.equal(a.技艺成长[0].实得,0);
  assert.equal(人(a).技艺.战斗类.炼体,49000);
  assert.equal(人(a).技艺余量.炼体,.1);
});
