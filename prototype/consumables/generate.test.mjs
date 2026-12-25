import test from 'node:test';
import assert from 'node:assert/strict';
import { 生成消耗品, 登记消耗品, 消耗品回执, 消耗品工具定义 } from './generate.mjs';
import { 战斗词池, 形式表 } from './catalog.mjs';
import { 主五行 } from '../combat/rules.mjs';
import { 精华总量, 五行表 } from '../equipment/essence.mjs';
import { 物品定义 } from '../combat/items.mjs';
import { 功法定价 } from '../combat/arts.mjs';

const gen = (input, r=0.25) => 生成消耗品({ L:2, Q:3, ...input },{随机:()=>r});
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
test('固定主效可跨形式生成，DS 不能指定强度、第二主效或修炼和剧情行为',()=>{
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
  for (const 关键词 of [['恢复气血','伤害'],['100%'],['突破'],['修为'],['立刻逃离'],['自身中毒','自身灼烧']])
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
