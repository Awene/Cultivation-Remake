import { test } from 'node:test';
import assert from 'node:assert/strict';
import { 功法类型 } from '../combat/arts.mjs';
import { 创建功法生成器, 生成功法, 功法回执 } from './generate.mjs';

const spec = { L:3, Q:3, 类型:'咒法', 五行:'火', 关键词:['灼烧','引爆'] };
const fixed = { 随机:()=>0.64, 文案随机:()=>0 };
function numeric({功法:{名称,描述,...术},...其他}) { return {术,...其他}; }

test('同一类型同一五行连抽二十门，成品名、完整段落不重复，前八门起笔各异', () => {
  for (const 类型 of 功法类型) {
    const make=创建功法生成器(fixed);
    const batch=Array.from({length:20},()=>make({L:2,Q:3,类型,五行:'金'}).功法);
    assert.equal(new Set(batch.map(a=>a.名称)).size,20,类型);
    assert.equal(new Set(batch.map(a=>a.描述)).size,20,类型);
    assert.equal(new Set(batch.slice(0,8).map(a=>a.描述.split('。')[0])).size,8,类型);
    for(const a of batch) {
      assert.match(a.描述,/。$/);
      assert.doesNotMatch(a.描述,/undefined|NaN|\[object|。。/);
    }
  }
});

test('自定义名称或描述不消耗额外的战斗随机数，名称和描述可分别固定', () => {
  const sequence = () => {
    let n=0;
    return 创建功法生成器({随机:()=>((++n*71)%127)/127,文案随机:()=>0.2});
  };
  const a=sequence(), b=sequence();
  for(const x of [{名称:'朝阳令'}, {描述:'纸上留着几枚朱砂指印。'}, {名称:'天风',描述:'风起。'}]){
    const r=a({...spec,...x});
    assert.deepEqual(numeric(r),numeric(b(spec)));
    const copy=structuredClone(r);
    const other=a.更换文案(r,x);
    assert.deepEqual(copy,r);
    assert.deepEqual(numeric(r),numeric(other));
    for(const k of ['名称','描述']){
      if(x[k])assert.equal(功法回执(other)[k],x[k]);
      else assert.notEqual(r.功法[k],other.功法[k]);
    }
  }
});

test('成品文案取实际效果，换文案保留外部样例的数值与原文',()=>{
  const healing=生成功法({L:2,Q:2,类型:'辅助',关键词:['治疗']},fixed);
  assert.match(healing.功法.描述,/伤处|暖流/);
  const charge=生成功法({L:2,Q:2,类型:'辅助',关键词:['获得蓄力']},fixed);
  assert.match(charge.功法.描述,/受术者/);
  const initial=生成功法(spec,fixed);
  const 近期文案=[initial.功法];
  const next=创建功法生成器({...fixed,近期文案})(spec);
  assert.notEqual(next.功法.名称,initial.功法.名称);
  assert.notEqual(next.功法.描述,initial.功法.描述);
  assert.equal(近期文案.length,1);
  const r=创建功法生成器({...fixed,存档:{功法库:{a:initial.功法}}});
  const first=r(spec);
  assert.notEqual(first.功法.名称,initial.功法.名称);
  const revised=r.更换文案(initial);
  assert.deepEqual(numeric(revised),numeric(initial));
  assert.notEqual(initial.功法.名称,revised.功法.名称);
  assert.notEqual(initial.功法.描述,revised.功法.描述);
});
