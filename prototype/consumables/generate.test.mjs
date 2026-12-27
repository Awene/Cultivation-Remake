import test from 'node:test';
import assert from 'node:assert/strict';
import { 生成消耗品, 登记消耗品, 消耗品回执, 消耗品工具定义 } from './generate.mjs';
import { 战斗词池, 形式表 } from './catalog.mjs';
import { 主五行 } from '../combat/rules.mjs';
import { 精华总量, 五行表 } from '../equipment/essence.mjs';
import { 物品定义 } from '../combat/items.mjs';
import { 功法定价 } from '../combat/arts.mjs';

const gen = (input, r=0.25) => 生成消耗品({ L:2, Q:3, ...input },{随机:()=>r});
test('护体灵盾只生成普通护盾，拒绝替死关键词',()=>{
  const 符=词=>gen({形式:'符箓',关键词:[词]}).物品;
  assert.deepEqual(符('护体灵盾').效果,符('护盾').效果);
  assert.throws(()=>符('替死'),/未收录/);
});
test('洗髓丹由成品固定单项和品质药力，制造预算不能放大药力',()=>{
  for(const 维度 of ['根骨','气感','机敏','神魂','悟性']) for(let L=2;L<=8;L++) for(let Q=0;Q<5;Q++){
    const x=生成消耗品({L,Q,关键词:[维度+'洗髓丹']},{随机:()=>.2,额外百分比:Q%2?-50:50});
    assert.deepEqual(x.物品.效果,{洗髓:{维度,提升值:Q+1}});
    assert.equal(x.物品.制造加成,undefined);
    assert.ok(x.物品.名称.endsWith(维度+'洗髓丹'));
    登记消耗品({},'a',x);
  }
  const x=gen({关键词:['洗髓丹']}).物品;
  assert.equal(gen({名称:'玉清神魂洗髓丹',关键词:['洗髓丹']}).物品.效果.洗髓.维度,'神魂');
  assert.equal(gen({名称:'悟性洗髓丹'}).物品.效果.洗髓.维度,'悟性');
  assert.throws(()=>gen({名称:'机敏洗髓丹',关键词:['根骨洗髓丹']}),/名称与主效不一致/);
  for(const patch of [{L:1},{形式:'符箓'},{关键词:['悟性洗髓丹','气感洗髓丹']},{关键词:['洗髓丹','修为丹']}])
    assert.throws(()=>gen({关键词:['洗髓丹'],...patch}));
  for(const 洗髓 of [{维度:'根骨',提升值:5},{维度:'寿命',提升值:4},{维度:'根骨',提升值:4,机敏:1}])
    assert.throws(()=>物品定义({a:{...x,效果:{洗髓}}},'a'),/洗髓丹/);
});
test('修炼丹药从工艺预算取得单一固定药力，突破丹按原品质表，不接受跨形式或第二主效',()=>{
  for (let L=1;L<=8;L++) for(let Q=0;Q<=4;Q++) for(const 额外百分比 of [-50,0,10,50]){
    for(const [词,key,base] of [['修为丹','增加修为',Q+1],['降谴丹','降低天谴',1+Q*.5]]) {
      const out=生成消耗品({L,Q,关键词:[词]},{随机:()=>.2,额外百分比});
      assert.deepEqual(out.物品.效果,{[key]:base*(100+额外百分比)/100});
      assert.equal(out.物品.形式,'丹药');
      登记消耗品({},'a',out);
    }
  }
  for (const [词,key,n] of [['突破加成丹','突破强度',9],['突破辅助丹','突破辅助',22]]){
    const x=生成消耗品({L:2,Q:3,关键词:[词]},{随机:()=>.22,额外百分比:50});
    assert.deepEqual(x.物品.效果,{[key]:n});
    登记消耗品({},'a',x);
  }
  for (const patch of [{L:0},{形式:'符箓'},{增加修为:100},{关键词:['修为丹','恢复气血']},
    {关键词:['修为丹','降谴丹']},{关键词:['修为丹','自身中毒']},{L:1,关键词:['筑基丹']},{L:6,关键词:['突破辅助丹']}])
    assert.throws(()=>gen({关键词:['修为丹'],...patch}));
  const 固定=gen({Q:0,关键词:['筑基丹']});
  assert.deepEqual(固定.物品.效果,{突破门槛:'筑基'});
  assert.deepEqual(固定,gen({Q:0,关键词:['门槛丹']},0.9));
  assert.throws(()=>gen({关键词:['筑基丹']}),/固定/);
  assert.throws(()=>gen({Q:0,名称:'伪丹',关键词:['突破门槛']}),/固定/);
  const x=gen({关键词:['修为']});
  x.物品.效果.降低天谴=1;
  assert.throws(()=>登记消耗品({},'a',x));
});
test('全境界、品质、五行和形式生成的物品可按 ID 入库，主效只有一个',()=>{
  for (let L=0; L<=8; L++) for (let Q=0; Q<=4; Q++) for(const 五行 of 五行表) for(const 形式 of Object.keys(形式表)){
    const x=gen({L,Q,五行,形式},(L+Q)/13);
    const 库={}, id=登记消耗品(库,'item',x);
    const item=物品定义(库,id), values=Object.values(item.五行精华);
    assert.equal(主五行(item.五行精华),五行);
    assert.ok(values.every(v=>Number.isSafeInteger(v)&&v>=0));
    assert.equal(values.reduce((a,b)=>a+b),精华总量(L,Q));
    assert.equal(Object.keys(item.效果).length,1);
    assert.equal(x.词条.length,1);
    assert.equal(消耗品回执(x).预算,undefined);
    assert.notEqual(item,x.物品);
    assert.throws(()=>登记消耗品(库,id,x),/已存在/);
  }
});
test('战斗主效可跨形式生成，DS 不能指定强度、第二主效或任意行为',()=>{
  assert.deepEqual(消耗品工具定义.function.parameters.required,['L','Q']);
  for (const t of 战斗词池) for (const 形式 of ['丹药','符箓']) {
    if (形式==='丹药' && t.名称==='强驱散') {
      assert.throws(()=>gen({Q:4,形式,关键词:[t.名称]}),/预算不足/);
      assert.equal(gen({Q:4,关键词:[t.名称]}).物品.形式,'符箓');
      continue;
    }
    const x=gen({Q:4,形式,关键词:[t.名称]});
    assert.equal(x.主效,t.名称);
    assert.equal(x.物品.消耗,形式==='丹药'?undefined:'灵气: 20');
    登记消耗品({},'a',x);
  }
  for (const 关键词 of [['恢复气血','伤害'],['100%'],['突破'],['减少丹毒'],['立刻逃离'],['自身中毒','自身灼烧']])
    assert.throws(()=>gen({关键词}));
  assert.throws(()=>gen({形式:'丹药',关键词:['消耗灵气']}));
  assert.throws(()=>gen({伤害:999}));
  assert.throws(()=>gen({L:0,Q:0,关键词:['眩晕']}));
  const x=gen({关键词:['治疗']});
  x.物品.效果.直接伤害=1;
  assert.throws(()=>登记消耗品({},'a',x));
});
test('五档消耗与功法同价，目标负面不返还，代价只强化一个主效',()=>{
  for (const keys of [['消耗灵气'],['消耗气血'],['高消耗'],['燃寿'],['无消耗']]) {
    const x=gen({形式:'符箓',关键词:['中毒',...keys]});
    const p=功法定价('咒法','筑基',keys,()=>.25);
    assert.equal(x.物品.消耗,p.消耗);
    assert.equal(x.预算.倍率,p.倍率);
    assert.equal(x.预算.返还,0);
    const y=gen({形式:'符箓',关键词:['中毒',...keys,'自身流血']});
    assert.equal(y.物品.副作用.名称,'流血');
    assert.ok(y.物品.效果.施加状态.层数>x.物品.效果.施加状态.层数);
    assert.equal(y.词条.length,2);
    assert.ok(y.预算.返还>0 && y.预算.返还<=y.预算.基础/4);
  }
});
