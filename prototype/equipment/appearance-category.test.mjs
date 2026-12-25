import test from 'node:test';
import assert from 'node:assert/strict';
import { 装备工具定义, 生成装备, 创建装备生成器, 装备回执 } from './generate.mjs';
import { 衣橱 } from '../character/wardrobe.mjs';
import { 生成人物 } from '../character/generate.mjs';

const rng = seed=>()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32;
const 裙 = { L:4, Q:4, 位置:'下装', 子类:'法衣' };

test('描述分类仅由宿主提供，不进 DS 工具定义、工具回执或正式物品',()=>{
  assert.ok(!('描述分类' in 装备工具定义.function.parameters.properties));
  assert.throws(()=>生成装备({...裙,描述分类:'短裙'}),/不接受/);
  const r=生成装备(裙,{描述分类:'短裙',随机:rng(12)});
  for(const x of [r.装备,装备回执(r)]) {
    assert.match(x.描述,/短裙/);
    assert.doesNotMatch(JSON.stringify(x),/原款|描述分类|取样/);
  }
  assert.throws(()=>生成装备(裙,{描述分类:'不存在'}),/未知描述分类/);
  assert.throws(()=>生成装备(裙,{描述分类:'高跟鞋'}),/不适用/);
  assert.throws(()=>生成装备(裙,{描述分类:'短裙',穿戴者:{体质:{元阳:true,元阴:null}}}),/没有可用/);
});

test('同批次短裙只取短裙，遍历整组外形后继续拟新名，不影响下一件的分类',()=>{
  const 生成=创建装备生成器({随机:rng(9)});
  const 样本=Array.from({length:24},()=>生成(裙,{描述分类:'短裙'}));
  const 短裙=衣橱.下装.filter(x=>x.分类==='短裙');
  assert.equal(new Set(样本.slice(0,短裙.length).map(x=>x.原款)).size,短裙.length);
  for(const x of 样本) {
    assert.match(x.装备.描述,/短裙/);
    const 款 = 短裙.find(k=>k.名称===x.原款);
    assert.ok(款);
    if (x.装备.描述.startsWith(款.灵材)) assert.ok(x.装备.名称.endsWith(款.尾字[2]));
    else assert.ok(x.装备.名称.endsWith('短裙') && x.装备.描述.startsWith('短裙'));
  }
  assert.equal(new Set(样本.map(x=>x.装备.名称)).size,24);
  assert.equal(new Set(样本.map(x=>x.装备.描述)).size,24);
  assert.match(生成(裙,{描述分类:'长裙'}).装备.名称,/裙$/);
  assert.ok(!生成(裙).原款);
  const 手填=生成({...裙,名称:'夜雨',描述:'一件旧物。'},{描述分类:'短裙'}).装备;
  assert.deepEqual([手填.名称,手填.描述],['夜雨','一件旧物。']);
});

test('位置与子类相同，限定外形不改数值、词条或攻击动作',()=>{
  for (const [请求,分类] of [[裙,['短裙','长裙']],[{L:3,Q:3,位置:'武器',子类:'乐器'},['琴','笛子']]]) {
    const 生成=描述分类=>生成装备(请求,{随机:rng(412),描述分类}).装备;
    const 数值=({名称,描述,...其余})=>其余;
    for(const k of 分类) {
      const 物=生成(k);
      assert.deepEqual(数值(物),数值(生成()));
      if(k==='琴') assert.match(物.名称,/古琴$/);
      if(k==='笛子') assert.match(物.名称,/竹笛$/);
    }
  }
});

test('同一素色短衫按单件境界、品质换材质和工艺，作者定制原样保留',()=>{
  const 衣样={风格:'朴素',衣物:{上装:{分类:'短衫',取样:0}}};
  const 生成=(L,Q)=>生成装备({L,Q,五行:'木'},{衣样,描述分类:'短衫',随机:rng(10)});
  const [凡,灵,宝,高]=[[0,0],[2,2],[4,4],[4,0]].map(([l,q])=>生成(l,q));
  for (const r of [凡,灵,宝,高]) assert.equal(r.原款,'本色麻衫');
  assert.match(凡.装备.名称,/麻衫$/);
  assert.match(灵.装备.名称,/苎丝衫$/);
  assert.match(宝.装备.名称,/云绡衫$/);
  assert.match(宝.装备.描述,/云海/);
  assert.doesNotMatch(宝.装备.描述,/麻衫|皂角/);
  assert.notEqual(高.装备.描述,宝.装备.描述);
  const a=生成人物({姓名:'甲',L:4,元阴:true,生平:[]},{随机:rng(10),款式:{下装:'短裙'},穿戴计划:{下装:{子类:'法衣',Q:4},上装:{名称:'本色麻衫',描述:'一件旧衣。'}}});
  assert.match(a.物品库['甲/下装'].描述,/短裙/);
  assert.equal(a.物品库['甲/上装'].名称,'本色麻衫');
  assert.equal(a.物品库['甲/上装'].描述,'一件旧衣。');
});

test('衣物和饰品的每个描述分类均能选中相应衣样，各档文案完整',()=>{
  for (const [位置,款式] of Object.entries(衣橱)) {
    for (const 款 of 款式) {
      assert.equal(款.尾字.length,3);
      assert.ok(款.尾字.every(Boolean));
      assert.match(款.灵材+款.珍品,/^[^。]+。[^。]+。$/);
    }
    for (const 描述分类 of new Set(款式.map(x=>x.分类))) {
      const r=生成装备({L:4,Q:4,位置},{描述分类,随机:rng(42)});
      assert.ok(款式.some(x=>x.名称===r.原款 && x.分类===描述分类));
    }
  }
});
