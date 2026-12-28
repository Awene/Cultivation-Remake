import test from 'node:test';
import assert from 'node:assert/strict';
import { 技艺成长, 典籍倍率, 成长途径 } from './proficiency.mjs';
import { 技艺基数, 技艺换算 } from './scales.mjs';
import { 大境界 } from '../balance/prices.mjs';

const 书={人物L:2,来源L:2,原值:0,途径:'典籍参悟',品质:'凡'};
const 练={人物L:2,来源L:2,原值:0,途径:'非战斗实践'};
const levels=大境界.flatMap((_,i)=>i?[i,i+.2,i+.4]:[0]);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b);

test('普通同阶典籍逐册递减，悟性和品质改变获益，超出大师仍可累计',()=>{
  for(const L of levels){
    const base=技艺基数(L);
    const r=技艺成长({...书,人物L:L,来源L:L});
    assert.equal(r.实得,base*.1);
    let t=0;
    for(let i=1;i<=5;i++){
      t=技艺成长({...书,人物L:L,来源L:L,原值:t}).新值;
      assert.equal(t>=base*.4,i===5);
    }
    assert.equal(技艺换算(L,0).判定分,Math.round(5*L));
  }
  assert.deepEqual(Object.keys(典籍倍率).map(品质=>技艺成长({...书,品质}).实得),[1000,1250,1500,2000,2500]);
  assert.ok(技艺成长({...书,悟性:20}).实得>1000);
  assert.equal(技艺成长({...书,原值:100000,余量:.7}).新值,100091);
  assert.equal(技艺成长({...书,余量:.7}).余量,.7);
});

test('逐一检查 25 个阶段的所有人物与来源组合，旧书和越阶传承均按低者取值',()=>{
  for(const 人物L of levels) for(const 来源L of levels){
    const G=Math.min(技艺基数(人物L),技艺基数(来源L));
    assert.equal(技艺成长({...书,人物L,来源L}).实得,G/10);
    const g=技艺成长({...练,人物L,来源L,原值:技艺基数(来源L)});
    assert.equal(g.效率,.5);
    near(g.本次,G/2000);
  }
});

test('不同途径共用同一永久值，递减影响实践和典籍，倍率只计一次',()=>{
  for(const [途径,r] of Object.entries(成长途径)){
    const q={...练,途径,...(途径==='典籍参悟'?{品质:'凡'}:{})};
    const a=技艺成长(q),b=技艺成长({...q,原值:10000,倍率:2});
    assert.equal(a.本次,10000*r.系数);
    assert.equal(b.本次,a.本次);
    if(r.范围) for(const 系数 of r.范围) assert.equal(技艺成长({...q,系数}).实得,10000*系数);
  }
  for(const 原值 of [0,2000,4000,8000,10000,20000,50000]){
    const g=技艺成长({...练,原值});
    near(g.效率,1/(1+原值/10000));
    near(g.实得+g.余量,10*g.效率);
  }
});

test('混合成长和突破后不重估旧点数，低于一点的实践可跨次累计',()=>{
  let q={原值:0,余量:0};
  for(let i=0;i<10;i++){
    const g=技艺成长({...练,...q,来源L:0});
    assert.equal(g.新值,i===9?1:0);
    q={原值:g.新值,余量:g.余量};
  }
  assert.equal(q.余量,0);
  const a=技艺成长({...书,...q});
  const b=技艺成长({...练,原值:a.新值,人物L:3,来源L:3});
  assert.equal(b.原值,1001);
  assert.equal(b.新值,1100);
  assert.equal(技艺成长({...练,原值:120000,倍率:0,余量:.95}).余量,.95);
});

test('不接受错误阶段、伪造系数、越界余量或不安全的整数',()=>{
  for(const x of [{原值:-1},{原值:.5},{余量:1},{余量:-1},{余量:NaN},{来源L:1.1},
    {人物L:0.2},{途径:'toString'},{途径:'特殊传承'},{倍率:-1},{倍率:Infinity},{系数:1},{品质:'凡'},
    {途径:'战斗实践',系数:.021},{途径:'典籍参悟',品质:'仙'},{途径:'典籍参悟',品质:'凡',悟性:-1}]){
    assert.throws(()=>技艺成长({...练,...x}),RangeError);
  }
  assert.throws(()=>技艺成长({...书,人物L:8,来源L:8,原值:Number.MAX_SAFE_INTEGER}),RangeError);
});
