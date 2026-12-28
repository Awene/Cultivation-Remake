import test from 'node:test';
import assert from 'node:assert/strict';
import { 取样, 拟名 } from '../crafting/names.mjs';
import { 生成消耗品 } from './generate.mjs';
import { 生成定义 } from '../inventory/generate.mjs';
import { 大境界, 品质系数 } from '../balance/prices.mjs';
import { 生成体质 } from '../character/physique.mjs';
import { nameConnections } from '../npc/connections.mjs';

const 样本=fn=>Array.from({length:120},(_,i)=>fn(取样(['样例',i]),i));
const 不同=xs=>new Set(xs).size;
const 名称=(input,随机)=>生成消耗品(input,{随机}).物品.名称;

test('同一主效的低阶和高阶用字有变化，叙述蛊按自身形式取名',()=>{
  for(const [L,Q] of [[1,0],[3,2]]){
    const 药=样本(r=>名称({L,Q,五行:'水',关键词:['回血'],形式:'丹药'},r));
    assert.ok(不同(药)>40);
    for(const x of 药) assert.match(x,/丹$/u);
  }
  const 蛊=样本(r=>名称({L:3,Q:2,五行:'水',形式:'蛊虫',叙述:'指尖染上青色'},r));
  assert.ok(不同(蛊)>50);
  assert.ok(不同(蛊.map(x=>x.slice(-3)))>=5);
  for(const x of 蛊) assert.match(x,/蛊$/u);
});

test('跨五行、五境、五档登记回血丹、符、酒，重试复用物品且不改变主效',()=>{
  for(const form of ['丹药','符箓','灵酒']){
    const s={物品库:{}},names=[];
    for(const realm of 大境界.slice(1,6)) for(const quality of Object.keys(品质系数)) for(const element of '金木水火土'){
      const spec={form,realm,quality,element,keywords:['回血']};
      const id=生成定义(s,spec),x=s.物品库[id];
      assert.equal(生成定义(s,spec),id);
      assert.ok(x.效果.恢复气血>0);
      assert.doesNotMatch(x.名称,/(.)\1/u);
      names.push(x.名称);
    }
    assert.ok(不同(names)>75);
  }
});

test('炼制与物品生成共用命名，避让同名保留完整药名和原始随机序列',()=>{
  for(const spec of [{关键词:['根骨洗髓丹']},{关键词:['回血']},{叙述:'指尖染上青色'}]){
    const input={L:3,Q:2,形式:'丹药',五行:'水',...spec};
    const run=已用=>{
      const 随机=取样(34),{物品,...rest}=生成消耗品(input,{随机,已用,命名种子:['甲','乙']});
      const {名称,...other}=物品;
      return {名称,detail:[rest,other,随机()]};
    };
    const a=run([]),b=run([a.名称]);
    assert.notEqual(a.名称,b.名称);
    assert.deepEqual(a.detail,b.detail);
    if(spec.关键词?.[0]==='根骨洗髓丹') assert.ok(b.名称.endsWith('根骨洗髓丹'));
    assert.equal(名称({...input,名称:'自题药名'},取样(5)),'自题药名');
  }
});

test('同一主词可有不同体质名，品阶、效果、手定名和凡骨保持不变',()=>{
  for(const 品阶 of ['灵体','道体','仙体']){
    const 结果=样本(r=>生成体质({品阶},r).名称);
    assert.ok(不同(结果)>(品阶==='灵体'?50:80));
    for(const x of 结果) assert.ok(x.endsWith(品阶));
  }
  const 方案={品阶:'灵体',关键词:['命中']};
  const 身=样本(r=>生成体质(方案,r));
  assert.ok(不同(身.map(x=>x.名称))>=6);
  for(const x of 身) assert.deepEqual(x.效果,{命中:'+1'});
  assert.equal(生成体质({...方案,名称:'照世瞳'}).名称,'照世瞳');
  assert.equal(生成体质({品阶:'凡体'}).名称,'凡骨');
});

test('器具与火焰不反复拼入同一字，离场人物有单名、双名与复姓',()=>{
  for(const 形式 of ['器具','火焰']){
    const names=样本((_,种子)=>拟名({形式,技艺:'炼丹',五行:'火',品质:'玄',词条:'驭火',种子}).名称);
    for(const x of names) assert.equal(new Set(x).size,x.length);
  }
  const rows=样本((_,i)=>({id:'npc_enc_'+i,时间:i}));
  nameConnections({人物:{甲:{npc信息:{离场结识:rows}}}},new Map(),x=>x);
  assert.equal(不同(rows.map(x=>x.姓名)),rows.length);
  assert.deepEqual(new Set(rows.map(x=>x.姓名.length)),new Set([2,3,4]));
});
